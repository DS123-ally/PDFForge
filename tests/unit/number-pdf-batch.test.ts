import JSZip from "jszip";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";

import { editPdfBuffer } from "@/lib/pdf/edit-pdf";
import { numberPdfBatch } from "@/lib/pdf/number-pdf-batch";
import { createPdfBytes, toArrayBuffer } from "../fixtures/pdf";

async function readPageLabels(bytes: ArrayBuffer) {
  const loadingTask = getDocument({ data: new Uint8Array(bytes) });
  const document = await loadingTask.promise;
  try {
    const labels: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      labels.push(
        content.items.map((item) => ("str" in item ? item.str : "")).join(" "),
      );
    }
    return labels;
  } finally {
    await loadingTask.destroy();
  }
}

describe("continuous Bates numbering", () => {
  it("continues the sequence across separate PDFs in ZIP order", async () => {
    const first = toArrayBuffer(await createPdfBytes({ pageCount: 2 }));
    const second = toArrayBuffer(await createPdfBytes({ pageCount: 3 }));
    const result = await numberPdfBatch(
      [
        { bytes: first, name: "evidence.pdf" },
        { bytes: second, name: "evidence.pdf" },
      ],
      {
        format: "bates",
        padWidth: 4,
        position: "bottom-right",
        prefix: "CASE-",
        startNumber: 7,
        type: "page-numbers",
      },
    );

    const zip = await JSZip.loadAsync(result.outputBytes);
    const names = Object.keys(zip.files).sort();
    expect(result.totalPages).toBe(5);
    expect(result.outputMimeType).toBe("application/zip");
    expect(names).toEqual([
      "001-evidence-numbered.pdf",
      "002-evidence-numbered.pdf",
    ]);
    expect(
      await readPageLabels(
        toArrayBuffer(await zip.file(names[0])!.async("uint8array")),
      ),
    ).toEqual(["CASE-0007", "CASE-0008"]);
    expect(
      await readPageLabels(
        toArrayBuffer(await zip.file(names[1])!.async("uint8array")),
      ),
    ).toEqual(["CASE-0009", "CASE-0010", "CASE-0011"]);
  });

  it("keeps single PDF page numbering available", async () => {
    const source = toArrayBuffer(await createPdfBytes({ pageCount: 2 }));
    const result = await editPdfBuffer(source, {
      format: "page",
      position: "bottom-right",
      startNumber: 3,
      type: "page-numbers",
    });
    expect(await readPageLabels(result.outputBytes)).toEqual(["3", "4"]);
  });

  it("rejects unsafe Bates settings", async () => {
    const source = toArrayBuffer(await createPdfBytes({ pageCount: 1 }));
    await expect(
      editPdfBuffer(source, {
        format: "bates",
        padWidth: 13,
        position: "bottom-right",
        prefix: "CASE-",
        startNumber: 1,
        type: "page-numbers",
      }),
    ).rejects.toThrow("Number width");
    await expect(
      editPdfBuffer(source, {
        format: "bates",
        padWidth: 4,
        position: "bottom-right",
        prefix: "é",
        startNumber: 1,
        type: "page-numbers",
      }),
    ).rejects.toThrow("Prefix");
  });
});
