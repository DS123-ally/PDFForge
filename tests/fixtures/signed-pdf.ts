import { Integer, Utf8String, ObjectIdentifier, OctetString } from "asn1js";
import {
  Attribute,
  AttributeTypeAndValue,
  Certificate,
  ContentInfo,
  EncapsulatedContentInfo,
  IssuerAndSerialNumber,
  SignedAndUnsignedAttributes,
  SignedData,
  SignerInfo,
} from "pkijs";
import { PDFDocument, PDFHexString, PDFString } from "pdf-lib";

export async function createSignedPdfFixture() {
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const cert = new Certificate();
  cert.version = 2;
  cert.serialNumber = new Integer({ value: 7 });
  const name = new AttributeTypeAndValue({
    type: "2.5.4.3",
    value: new Utf8String({ value: "PDFForge test signer" }),
  });
  cert.subject.typesAndValues.push(name);
  cert.issuer.typesAndValues.push(name);
  cert.notBefore.value = new Date("2025-01-01T00:00:00Z");
  cert.notAfter.value = new Date("2035-01-01T00:00:00Z");
  await cert.subjectPublicKeyInfo.importKey(keys.publicKey);
  await cert.sign(keys.privateKey, "SHA-256");
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.setTitle("Signed fixture");
  const placeholder = "00".repeat(8192);
  const sig = pdf.context.obj({
    Type: "Sig",
    Filter: "Adobe.PPKLite",
    SubFilter: "adbe.pkcs7.detached",
    ByteRange: [0, 111111111, 222222222, 333333333],
    Contents: PDFHexString.of(placeholder),
  });
  const field = pdf.context.obj({
    FT: "Sig",
    T: PDFString.of("Signature1"),
    V: pdf.context.register(sig),
  });
  pdf.getForm().acroForm.addField(pdf.context.register(field));
  const unsigned = Buffer.from(
    await pdf.save({ useObjectStreams: false, updateFieldAppearances: false }),
  );
  const start = unsigned.indexOf("<" + placeholder + ">");
  const end = start + placeholder.length + 2;
  if (start < 0) throw new Error("Missing signature placeholder");
  const marker = Buffer.from("111111111 222222222 333333333");
  const position = unsigned.indexOf(marker);
  if (position < 0) throw new Error("Missing byte range placeholder");
  const range = [start, end, unsigned.length - end]
    .map((n) => String(n).padStart(9, "0"))
    .join(" ");
  unsigned.write(range, position, marker.length, "ascii");
  const data = Buffer.concat([
    unsigned.subarray(0, start),
    unsigned.subarray(end),
  ]);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const cms = new SignedData({
    encapContentInfo: new EncapsulatedContentInfo({
      eContentType: "1.2.840.113549.1.7.1",
    }),
    certificates: [cert],
    signerInfos: [
      new SignerInfo({
        sid: new IssuerAndSerialNumber({
          issuer: cert.issuer,
          serialNumber: cert.serialNumber,
        }),
        signedAttrs: new SignedAndUnsignedAttributes({
          type: 0,
          attributes: [
            new Attribute({
              type: "1.2.840.113549.1.9.3",
              values: [new ObjectIdentifier({ value: "1.2.840.113549.1.7.1" })],
            }),
            new Attribute({
              type: "1.2.840.113549.1.9.4",
              values: [new OctetString({ valueHex: digest })],
            }),
          ],
        }),
      }),
    ],
  });
  await cms.sign(keys.privateKey, 0, "SHA-256", data);
  const encoded = Buffer.from(
    new ContentInfo({
      contentType: "1.2.840.113549.1.7.2",
      content: cms.toSchema(true),
    })
      .toSchema()
      .toBER(false),
  ).toString("hex");
  if (encoded.length >= placeholder.length)
    throw new Error("Signature exceeds placeholder");
  unsigned.write(encoded, start + 1, encoded.length, "ascii");
  return new Uint8Array(unsigned);
}
