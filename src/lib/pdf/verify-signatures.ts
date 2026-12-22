import { fromBER, ObjectIdentifier, OctetString } from "asn1js";
import {
  Certificate,
  ContentInfo,
  SignedData,
  SignedDataVerifyError,
} from "pkijs";
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFSignature,
} from "pdf-lib";
import { loadPdf } from "@/lib/pdf/load-pdf";

export type SignatureResult = {
  field: string;
  status: "verified" | "invalid" | "unsupported" | "unsigned";
  detail: string;
  coverage?: "whole-file" | "earlier-revision";
  signedBytes?: number;
  laterBytes?: number;
  signers?: Array<{
    subject: string;
    issuer: string;
    validFrom: string;
    validUntil: string;
    sha256: string;
  }>;
};

function sameBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

// A detached PDF signature must exclude exactly its hexadecimal Contents token.
// Reject extra unsigned gaps, out-of-bounds ranges and mismatched placeholders.
export function readSignedBytes(
  bytes: Uint8Array,
  ranges: number[],
  contents: Uint8Array,
) {
  if (
    ranges.length !== 4 ||
    ranges.some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    throw new Error("Invalid signature byte range.");
  const [start, firstEnd, secondStart, length] = ranges;
  const end = secondStart + length;
  if (
    start !== 0 ||
    firstEnd === 0 ||
    secondStart <= firstEnd ||
    length === 0 ||
    !Number.isSafeInteger(end) ||
    end > bytes.length
  )
    throw new Error("Signature byte ranges do not cover a complete revision.");
  if (secondStart - firstEnd > 4 * 1024 * 1024)
    throw new Error("Signature contents exceed the verification limit.");
  const token = new TextDecoder().decode(bytes.subarray(firstEnd, secondStart));
  if (!/^<[0-9a-fA-F\x00\t\n\f\r ]+>$/.test(token))
    throw new Error(
      "Unsigned gap is not exactly a hexadecimal signature token.",
    );
  const hex = token.slice(1, -1).replace(/[\x00\t\n\f\r ]/g, "");
  if (
    hex.length % 2 ||
    !sameBytes(
      Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16)),
      contents,
    )
  )
    throw new Error(
      "Excluded signature contents do not match the PDF signature field.",
    );
  const preceding = new TextDecoder().decode(
    bytes.subarray(Math.max(0, firstEnd - 256), firstEnd),
  );
  if (!/\/Contents[\x00\t\n\f\r ]*$/.test(preceding))
    throw new Error("The excluded token does not follow the Contents key.");
  const tail = new TextDecoder().decode(
    bytes.subarray(Math.max(0, end - 1024), end),
  );
  if (!/%%EOF[\x00\t\n\f\r ]*$/.test(tail))
    throw new Error(
      "The signed range does not end at a PDF revision boundary.",
    );
  const data = new Uint8Array(firstEnd + length);
  data.set(bytes.subarray(0, firstEnd));
  data.set(bytes.subarray(secondStart, end), firstEnd);
  return { data: data.buffer, end };
}

function readDictionary(dict: PDFDict) {
  const range = dict.lookup(PDFName.of("ByteRange"));
  const contents = dict.lookup(PDFName.of("Contents"));
  if (!(range instanceof PDFArray) || !(contents instanceof PDFHexString))
    throw new Error("Missing or unsupported signature byte range or contents.");
  const ranges = Array.from({ length: range.size() }, (_, i) => {
    const value = range.lookup(i);
    return value instanceof PDFNumber ? value.asNumber() : NaN;
  });
  return {
    ranges,
    contents: contents.asBytes(),
    format: dict.lookup(PDFName.of("SubFilter"))?.toString(),
  };
}

function formatName(name: Certificate["subject"]) {
  return name.typesAndValues
    .map((item) => {
      const value: unknown = item.value.valueBlock.value;
      const labels: Record<string, string> = {
        "2.5.4.3": "CN",
        "2.5.4.10": "O",
        "2.5.4.11": "OU",
        "2.5.4.6": "C",
      };
      return `${labels[item.type] ?? item.type}=${typeof value === "string" ? value.slice(0, 256) : "(unavailable)"}`;
    })
    .join(", ");
}

async function certificateDetails(cert: Certificate) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    cert.toSchema().toBER(false),
  );
  return {
    subject: formatName(cert.subject),
    issuer: formatName(cert.issuer),
    validFrom: cert.notBefore.value.toISOString(),
    validUntil: cert.notAfter.value.toISOString(),
    sha256: Array.from(new Uint8Array(hash), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join(":"),
  };
}

export async function verifyDetachedCms(
  contents: Uint8Array,
  data: ArrayBuffer,
) {
  const parsed = fromBER(contents, { maxDepth: 64, maxNodes: 10000 });
  if (
    parsed.offset < 0 ||
    contents.subarray(parsed.offset).some((byte) => byte !== 0)
  )
    throw new Error("Malformed CMS signature or nonzero trailing data.");
  const info = new ContentInfo({ schema: parsed.result });
  if (info.contentType !== "1.2.840.113549.1.7.2")
    throw new Error("Unsupported CMS content type.");
  const cms = new SignedData({ schema: info.content });
  // PKIjs accepts encapsulated content in place of the supplied bytes.
  // PDF detached signatures must actually bind the external byte ranges.
  if (
    cms.encapContentInfo.eContent ||
    cms.encapContentInfo.eContentType !== "1.2.840.113549.1.7.1" ||
    !cms.signerInfos.length
  )
    throw new Error("Expected detached CMS SignedData.");
  const signers: NonNullable<SignatureResult["signers"]> = [];
  for (let signer = 0; signer < cms.signerInfos.length; signer++) {
    const signerInfo = cms.signerInfos[signer];
    if (
      ![
        "2.16.840.1.101.3.4.2.1",
        "2.16.840.1.101.3.4.2.2",
        "2.16.840.1.101.3.4.2.3",
      ].includes(signerInfo.digestAlgorithm.algorithmId)
    )
      throw new Error(
        "Unsupported digest. Verification requires SHA-256, SHA-384 or SHA-512.",
      );
    if (signerInfo.signedAttrs) {
      const attrs = signerInfo.signedAttrs.attributes;
      const contentTypes = attrs.filter(
        (attr) => attr.type === "1.2.840.113549.1.9.3",
      );
      const digests = attrs.filter(
        (attr) => attr.type === "1.2.840.113549.1.9.4",
      );
      const type = contentTypes[0]?.values[0];
      if (
        contentTypes.length !== 1 ||
        contentTypes[0].values.length !== 1 ||
        !(type instanceof ObjectIdentifier) ||
        type.valueBlock.toString() !== cms.encapContentInfo.eContentType ||
        digests.length !== 1 ||
        digests[0].values.length !== 1 ||
        !(digests[0].values[0] instanceof OctetString)
      )
        throw new Error("Malformed CMS signed attributes.");
    }
    try {
      const result = await cms.verify({
        signer,
        data,
        checkChain: false,
        extendedMode: true,
      });
      if (!result.signatureVerified) return { verified: false, signers };
      if (result.signerCertificate)
        signers.push(await certificateDetails(result.signerCertificate));
    } catch (error) {
      if (
        error instanceof SignedDataVerifyError &&
        (error.signatureVerified === false ||
          (error.code === 15 &&
            error.message.includes("Message digest doesn't match")))
      )
        return { verified: false, signers };
      throw error;
    }
  }
  return { verified: true, signers };
}

export async function verifyPdfSignatures(
  bytes: Uint8Array,
  signal: AbortSignal,
  progress: (done: number, total: number) => void,
) {
  signal.throwIfAborted();
  const pdf = await loadPdf(bytes);
  const fields = pdf
    .getForm()
    .getFields()
    .filter((field): field is PDFSignature => field instanceof PDFSignature);
  const results: SignatureResult[] = [];
  for (const field of fields) {
    signal.throwIfAborted();
    const name = field.getName();
    const dict = field.acroField.dict.lookup(PDFName.of("V"));
    if (!(dict instanceof PDFDict)) {
      results.push({
        field: name,
        status: "unsigned",
        detail: "Signature field is empty.",
      });
      progress(results.length, fields.length);
      continue;
    }
    try {
      const { ranges, contents, format } = readDictionary(dict);
      if (
        format !== "/adbe.pkcs7.detached" &&
        format !== "/ETSI.CAdES.detached"
      )
        throw new Error(
          "Unsupported signature format. Only detached PKCS#7 and CAdES PDF signatures are supported.",
        );
      const { data, end } = readSignedBytes(bytes, ranges, contents);
      if (end !== bytes.length) {
        // Bind the signature field to the revision it claims to have signed.
        const revision = await loadPdf(bytes.slice(0, end));
        const originalField = revision.getForm().getFieldMaybe(name);
        const originalDict =
          originalField instanceof PDFSignature &&
          originalField.acroField.dict.lookup(PDFName.of("V"));
        if (!(originalDict instanceof PDFDict))
          throw new Error(
            "Signature field was not found in the signed revision.",
          );
        const original = readDictionary(originalDict);
        if (
          original.format !== format ||
          original.ranges.join(",") !== ranges.join(",") ||
          !sameBytes(original.contents, contents)
        )
          throw new Error("Signature field differs from the signed revision.");
      }
      const result = await verifyDetachedCms(contents, data);
      signal.throwIfAborted();
      results.push({
        field: name,
        status: result.verified ? "verified" : "invalid",
        detail: result.verified
          ? "Cryptographic signature matches the signed bytes using its embedded certificate."
          : "The signed byte digest or cryptographic signature does not match.",
        coverage: end === bytes.length ? "whole-file" : "earlier-revision",
        signedBytes: end,
        laterBytes: bytes.length - end,
        signers: result.signers,
      });
    } catch (error) {
      signal.throwIfAborted();
      results.push({
        field: name,
        status: "unsupported",
        detail:
          error instanceof Error
            ? error.message
            : "Signature could not be verified.",
      });
    }
    progress(results.length, fields.length);
  }
  return results;
}
