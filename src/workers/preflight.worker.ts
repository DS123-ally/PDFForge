import { inspectFile } from "@/lib/performance/inspect-file";
import type { FilePreflight } from "@/lib/performance/preflight";
import type { ResourceLimits } from "@/lib/performance/resource-limits";

const scope = self as unknown as {
  onmessage:
    | ((
        event: MessageEvent<{
          file: File;
          kind: FilePreflight["kind"];
          limits: ResourceLimits;
          allowProtected: boolean;
        }>,
      ) => void)
    | null;
  postMessage: (message: unknown) => void;
};
scope.onmessage = ({ data }) => {
  void inspectFile(data.file, data.kind, data.limits, data.allowProtected).then(
    (facts) => scope.postMessage({ type: "complete", facts }),
    (error: unknown) => {
      const name = error instanceof Error ? error.name : "Error";
      scope.postMessage({
        type: "error",
        code:
          name === "PdfPasswordProtectedError"
            ? "password_protected_pdf"
            : name === "ResourceLimitError"
              ? "resource_limit"
              : "invalid_pdf",
        message:
          name === "ResourceLimitError" && error instanceof Error
            ? error.message
            : undefined,
      });
    },
  );
};
