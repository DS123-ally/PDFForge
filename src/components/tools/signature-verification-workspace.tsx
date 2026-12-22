"use client";

import { useState } from "react";
import {
  FileUploader,
  type LocalUploadedFile,
} from "@/components/pdf/file-uploader";
import { PrivacyNotice } from "@/components/pdf/privacy-notice";
import { Button } from "@/components/ui/button";
import { useLocalOperation } from "@/hooks/use-local-operation";
import {
  verifyPdfSignatures,
  type SignatureResult,
} from "@/lib/pdf/verify-signatures";
import { formatFileSize } from "@/lib/files/format-file-size";
import { createDownload } from "@/lib/files/create-download";
import { LocalJobControls } from "./local-job-controls";
import { WorkspaceOptions, WorkspacePreview } from "./workspace-panels";

const labels = {
  verified: "Signed bytes verified",
  invalid: "Signature mismatch",
  unsupported: "Unable to verify",
  unsigned: "Unsigned field",
};

export function SignatureVerificationWorkspace() {
  const [files, setFiles] = useState<LocalUploadedFile[]>([]);
  return (
    <>
      <FileUploader
        acceptedTypes={["pdf"]}
        handoffTool="verify-pdf-signature"
        onFilesChange={setFiles}
      />
      {files[0] && <Review key={files[0].id} file={files[0].file} />}
      <PrivacyNotice />
    </>
  );
}

function Review({ file }: { file: File }) {
  const job = useLocalOperation(file);
  const [results, setResults] = useState<SignatureResult[] | null>(null);
  async function verify() {
    try {
      const result = await job.run(
        [file],
        "pdf",
        async ({ signal, report }) => {
          const bytes = new Uint8Array(await file.arrayBuffer());
          return verifyPdfSignatures(bytes, signal, (done, total) =>
            report(done, total, `Checked ${done} of ${total} signature fields`),
          );
        },
      );
      if (result) setResults(result);
    } catch {
      // Local job controls provide the error and retry.
    }
  }
  return (
    <>
      <WorkspaceOptions>
        <LocalJobControls job={job} onRetry={verify} />
        {!results &&
          !job.busy &&
          !["error", "cancelled"].includes(job.state.phase) && (
            <Button type="button" onClick={verify}>
              Verify signatures
            </Button>
          )}
        {results && (
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              createDownload(
                new Blob(
                  [
                    JSON.stringify(
                      {
                        scope:
                          "Cryptographic integrity only. Certificate trust, revocation, timestamps and permitted changes are unverified.",
                        signatures: results,
                      },
                      null,
                      2,
                    ),
                  ],
                  { type: "application/json" },
                ),
                { filename: "signature-verification.json" },
              )
            }
          >
            Download report (JSON)
          </Button>
        )}
      </WorkspaceOptions>
      {results && (
        <WorkspacePreview>
          <section
            className="mt-5 min-w-0 space-y-4"
            aria-label="Signature verification results"
          >
            <h2 className="text-lg font-bold">
              Signature verification results
            </h2>
            <p className="text-sm text-zinc-700" role="status">
              {results.length
                ? `${results.length} signature ${results.length === 1 ? "field" : "fields"} found.`
                : "No digital signature fields found in the current PDF."}
            </p>
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
              Certificate trust, revocation, trusted signing time and permission
              to make later changes are unverified. Verify the certificate with
              a trusted authority before relying on the signature for legal or
              business decisions.
            </p>
            {results.map((result, index) => (
              <article
                className="min-w-0 space-y-3 rounded-xl border border-zinc-200 bg-white p-4"
                key={index}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold break-words">{result.field}</h3>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-semibold ${result.status === "invalid" ? "bg-red-100 text-red-800" : result.status === "verified" ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-700"}`}
                  >
                    {labels[result.status]}
                  </span>
                </div>
                <p className="text-sm text-zinc-700">{result.detail}</p>
                {result.coverage && (
                  <p className="text-sm text-zinc-700">
                    {result.coverage === "whole-file"
                      ? "Byte range covers the current PDF revision."
                      : `Earlier signed revision; ${formatFileSize(result.laterBytes ?? 0)} of later data exists. Review changes before trusting the current document.`}
                  </p>
                )}
                {result.signers?.map((signer, i) => (
                  <dl
                    className="space-y-2 rounded-lg border border-zinc-200 p-3 text-sm break-words"
                    key={i}
                  >
                    <div>
                      <dt className="font-semibold">Certificate subject</dt>
                      <dd>{signer.subject}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold">Issuer</dt>
                      <dd>{signer.issuer}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold">
                        Certificate validity period
                      </dt>
                      <dd>
                        {signer.validFrom} to {signer.validUntil}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold">
                        Certificate SHA-256 fingerprint
                      </dt>
                      <dd className="font-mono text-xs break-all">
                        {signer.sha256}
                      </dd>
                    </div>
                  </dl>
                ))}
              </article>
            ))}
          </section>
        </WorkspacePreview>
      )}
    </>
  );
}
