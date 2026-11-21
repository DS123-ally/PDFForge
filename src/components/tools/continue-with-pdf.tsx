"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { stageToolFiles } from "@/lib/files/tool-file-handoff";
import { getWorkspaceHref } from "@/lib/privacy/tool-location";

export function ContinueWithPdf({ file }: { file: File }) {
  const router = useRouter();

  function open(tool: "compress-pdf" | "password-protect-pdf") {
    stageToolFiles(tool, [file]);
    if (window.location.pathname === "/workspace") window.location.hash = tool;
    else router.push(getWorkspaceHref(tool));
  }

  return (
    <details className="mt-3 text-sm">
      <summary className="w-fit cursor-pointer py-2 font-semibold text-zinc-800">
        Continue with this PDF
      </summary>
      <div className="mt-1 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() => open("compress-pdf")}
        >
          Compress PDF
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => open("password-protect-pdf")}
        >
          Password Protect PDF
        </Button>
      </div>
    </details>
  );
}
