import type { PDFDocumentProxy } from "pdfjs-dist";
import type {
  StructTreeNode,
  TextContent,
} from "pdfjs-dist/types/src/display/api";

export type Finding = {
  status: "present" | "issue" | "review" | "unknown";
  label: string;
  detail: string;
};

export type AccessibilityPage = {
  number: number;
  findings: Finding[];
  readingOrder: string[];
};

function finding(
  status: Finding["status"],
  label: string,
  detail: string,
): Finding {
  return { status, label, detail };
}

type AccessibleNode = StructTreeNode & { alt?: string };

export function inspectPageAccessibility(
  number: number,
  tree: StructTreeNode | null,
  content: TextContent,
): AccessibilityPage {
  const findings: Finding[] = [];
  const readingOrder: string[] = [];
  const textById = new Map<string, string>();
  const stack: (string | undefined)[] = [];
  let hasText = false;
  let unmarkedText = false;
  for (const item of content.items) {
    if ("str" in item) {
      if (!item.str.trim()) continue;
      hasText = true;
      const id = stack.findLast((value) => value !== undefined);
      if (id)
        textById.set(
          id,
          ((textById.get(id) ?? "") + " " + item.str).slice(0, 240),
        );
      else unmarkedText = true;
    } else if (item.type === "endMarkedContent") {
      stack.pop();
    } else {
      stack.push("id" in item ? item.id : undefined);
    }
  }

  findings.push(
    hasText
      ? finding(
          "present",
          "Selectable text",
          "Selectable text was found. Check its accuracy and completeness.",
        )
      : finding(
          "review",
          "Selectable text",
          "No selectable text found. Check whether this is a blank page, scan or image that needs OCR or a text alternative.",
        ),
  );
  if (!tree?.children.length) {
    findings.push(
      finding(
        hasText ? "issue" : "review",
        "Page structure",
        "No readable structure tags found on this page. Check whether meaningful content needs tags.",
      ),
    );
    findings.push(
      finding(
        "review",
        "Reading order",
        "Review the page with a screen reader. Tag order is unavailable.",
      ),
    );
    return { number, findings, readingOrder };
  }
  findings.push(
    finding("present", "Page structure", "Structure tags were found."),
  );
  const referenced = new Set<string>();
  let figures = 0,
    missingAlternatives = 0,
    entries = 0;
  const pending: Array<StructTreeNode | StructTreeNode["children"][number]> = [
    tree,
  ];
  while (pending.length) {
    const node = pending.pop()!;
    if (!("role" in node)) {
      if (node.type === "content") {
        referenced.add(node.id);
        const snippet = textById.get(node.id);
        if (snippet && readingOrder.length < 80)
          readingOrder.push(snippet.trim());
      }
      continue;
    }
    if (node.role === "Figure") {
      figures++;
      if (!(node as AccessibleNode).alt?.trim()) missingAlternatives++;
    }
    if (node.role !== "Root") {
      entries++;
      if (readingOrder.length < 80) readingOrder.push("[" + node.role + "]");
    }
    for (let index = node.children.length - 1; index >= 0; index--)
      pending.push(node.children[index]);
  }
  const unmatched = [...textById.keys()].filter(
    (id) => !referenced.has(id),
  ).length;
  if (unmarkedText || unmatched)
    findings.push(
      finding(
        "review",
        "Text structure coverage",
        "Some selectable text could not be matched to page structure references. It may include decorative content. Review meaningful text for missing tags.",
      ),
    );
  if (missingAlternatives)
    findings.push(
      finding(
        "issue",
        "Figure descriptions",
        `${missingAlternatives} of ${figures} Figure tags have no text alternative exposed by the PDF reader.`,
      ),
    );
  else if (figures)
    findings.push(
      finding(
        "present",
        "Figure descriptions",
        `${figures} Figure tags have text alternatives. Review their meaning and any untagged images.`,
      ),
    );
  else
    findings.push(
      finding(
        "review",
        "Figure descriptions",
        "No Figure tags found. Check whether meaningful images need descriptions.",
      ),
    );
  findings.push(
    finding(
      "review",
      "Reading order",
      `${entries} structure elements found. Compare the tag sequence with the page. Confirm logical reading order, headings, tables and links manually.`,
    ),
  );
  return { number, findings, readingOrder };
}

export async function inspectAccessibility(
  pdf: PDFDocumentProxy,
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  const document: Finding[] = [];
  try {
    const metadata = await pdf.getMetadata();
    const info = metadata.info as { Title?: unknown; Language?: unknown };
    const title = typeof info.Title === "string" && Boolean(info.Title.trim());
    const language =
      typeof info.Language === "string" && Boolean(info.Language.trim());
    document.push(
      finding(
        title ? "present" : "issue",
        "Document title",
        title
          ? "Title metadata found. Check that it accurately identifies the document."
          : "No non-empty document title found in the document information dictionary.",
      ),
    );
    document.push(
      finding(
        language ? "present" : "issue",
        "Document language",
        language
          ? "Default language found. Check that it matches the content."
          : "No default document language found.",
      ),
    );
  } catch {
    signal.throwIfAborted();
    document.push(
      finding(
        "unknown",
        "Document metadata",
        "Could not inspect title or language.",
      ),
    );
  }
  try {
    const marks = await pdf.getMarkInfo();
    document.push(
      finding(
        marks?.Marked ? "present" : "issue",
        "Tagged PDF flag",
        marks?.Marked
          ? "The PDF declares itself tagged. Review the page structure below."
          : "The document does not declare itself a tagged PDF.",
      ),
    );
    if (marks?.Suspects)
      document.push(
        finding(
          "review",
          "Suspect tags",
          "The document flags its tags as potentially suspect.",
        ),
      );
  } catch {
    signal.throwIfAborted();
    document.push(
      finding(
        "unknown",
        "Tagged PDF flag",
        "Could not inspect the document's tagging information.",
      ),
    );
  }
  const pages: AccessibilityPage[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    signal.throwIfAborted();
    let page;
    try {
      page = await pdf.getPage(number);
      const [tree, content] = await Promise.all([
        page.getStructTree(),
        page.getTextContent({ includeMarkedContent: true }),
      ]);
      signal.throwIfAborted();
      pages.push(inspectPageAccessibility(number, tree, content));
    } catch {
      signal.throwIfAborted();
      pages.push({
        number,
        findings: [
          finding(
            "unknown",
            "Page checks",
            "Could not inspect this page. Review it manually.",
          ),
        ],
        readingOrder: [],
      });
    } finally {
      page?.cleanup();
    }
    progress(number);
  }
  signal.throwIfAborted();
  return { document, pages };
}
