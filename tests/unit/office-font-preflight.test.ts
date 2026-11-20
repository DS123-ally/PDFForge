// @vitest-environment node
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { expect, it } from "vitest";
import { inspectOfficeFonts } from "@/lib/convert/office-font-preflight";
import { identifyOfficeFont } from "@/lib/convert/office-fonts";

async function inspect(parts: Record<string, string>) {
  const zip = new JSZip();
  for (const [path, xml] of Object.entries(parts)) zip.file(path, xml);
  return inspectOfficeFonts(await zip.generateAsync({ type: "uint8array" }));
}

it("checks Word runs, inherited styles and headers against actual renderer families", async () => {
  const report = await inspect({
    "word/document.xml":
      '<w:document><w:pStyle w:val="Title"/><w:rFonts w:ascii="cArLiTo"/><w:rFonts w:hAnsi="Calibri"/><w:rFonts w:ascii="Noto Sans Devanagari"/></w:document>',
    "word/styles.xml":
      '<styles><style styleId="Title"><basedOn val="Brand"/></style><style styleId="Brand"><rFonts asciiTheme="majorHAnsi"/></style><style styleId="Unused"><rFonts ascii="Unused family"/></style></styles>',
    "word/theme/theme1.xml":
      '<theme><majorFont><latin typeface="Brand Theme"/><font script="Jpan" typeface="Unused language"/></majorFont></theme>',
    "word/header1.xml": '<hdr><rFonts ascii="Header &amp; Co"/></hdr>',
    "word/footer1.xml": '<ftr><rFonts ascii="calibri"/></ftr>',
    "word/fontTable.xml": '<fonts><font name="Unused declaration"/></fonts>',
  });
  expect(report).toEqual({
    missing: ["Brand Theme", "Calibri", "Header & Co"],
    complete: true,
  });
});

it("recognizes local embedded font relationships and reports a dangling one", async () => {
  const report = await inspect({
    "word/document.xml":
      '<doc><rFonts ascii="Embedded Family"/><rFonts ascii="Missing embed"/></doc>',
    "word/fontTable.xml":
      '<fonts><font name="Embedded Family"><embedRegular r:id="r1"/></font><font name="Missing embed"><embedRegular r:id="r2"/></font></fonts>',
    "word/_rels/fontTable.xml.rels":
      '<Relationships><Relationship Id="r1" Type="office/font" Target="fonts/font1.odttf"/><Relationship Id="r2" Type="office/font" Target="fonts/missing.odttf"/></Relationships>',
    "word/fonts/font1.odttf": "embedded font part",
  });
  expect(report).toEqual({ missing: ["Missing embed"], complete: true });
});

it("resolves a complex-script theme font only when the document uses that script", async () => {
  const report = await inspect({
    "word/document.xml":
      '<doc><rFonts csTheme="minorBidi"/><t>नमस्ते</t></doc>',
    "word/theme/theme1.xml":
      '<theme><minorFont><cs typeface=""/><font script="Deva" typeface="Mangal"/><font script="Arab" typeface="Unused Arabic"/></minorFont></theme>',
  });
  expect(report).toEqual({ missing: ["Mangal"], complete: true });
});

it("resolves a slide's master theme and ignores unused layouts and alternate themes", async () => {
  const report = await inspect({
    "ppt/presentation.xml": "<presentation/>",
    "ppt/slides/slide1.xml":
      '<p:sld><a:latin typeface="Display One"/><a:latin typeface="+mn-lt"/></p:sld>',
    "ppt/slides/_rels/slide1.xml.rels":
      '<rels><Relationship Id="layout" Type="x/slideLayout" Target="../slideLayouts/slideLayout2.xml"/></rels>',
    "ppt/slideLayouts/slideLayout1.xml":
      '<layout><latin typeface="Unused layout"/></layout>',
    "ppt/slideLayouts/slideLayout2.xml":
      '<layout><latin typeface="Liberation Sans"/></layout>',
    "ppt/slideLayouts/_rels/slideLayout2.xml.rels":
      '<rels><Relationship Id="master" Type="x/slideMaster" Target="../slideMasters/slideMaster2.xml"/></rels>',
    "ppt/slideMasters/slideMaster2.xml": "<master/>",
    "ppt/slideMasters/_rels/slideMaster2.xml.rels":
      '<rels><Relationship Id="theme" Type="x/theme" Target="../theme/theme2.xml"/></rels>',
    "ppt/theme/theme1.xml":
      '<theme><minorFont><latin typeface="Unused theme"/></minorFont></theme>',
    "ppt/theme/theme2.xml":
      '<theme><minorFont><latin typeface="Active theme"/></minorFont></theme>',
  });
  expect(report).toEqual({
    missing: ["Active theme", "Display One"],
    complete: true,
  });
});

it("checks workbook cell styles, rich text and print headers", async () => {
  const report = await inspect({
    "xl/workbook.xml": "<workbook/>",
    "xl/styles.xml":
      '<styleSheet><fonts><font><name val="Fallback name"/><scheme val="minor"/></font><font><name val="Ledger"/></font><font><name val="Unused"/></font></fonts><cellXfs><xf fontId="0"/><xf fontId="1"/></cellXfs></styleSheet>',
    "xl/theme/theme1.xml":
      '<theme><minorFont><latin typeface="Carlito"/></minorFont></theme>',
    "xl/sharedStrings.xml":
      '<sst><si><r><rPr><rFont val="Rich Text"/></rPr></r></si></sst>',
    "xl/worksheets/sheet1.xml":
      '<worksheet><c s="1"/><oddHeader>&amp;C&amp;&quot;Print Font,Bold&quot;Quarterly</oddHeader></worksheet>',
  });
  expect(report).toEqual({
    missing: ["Ledger", "Print Font", "Rich Text"],
    complete: true,
  });
});

it("keeps unreadable XML advisory", async () => {
  expect(await inspect({ "word/document.xml": "<broken>" })).toEqual({
    missing: [],
    complete: false,
  });
});

it("recognizes a bundled font by its localized family name", async () => {
  const report = await inspect({
    "word/document.xml": '<doc><rFonts cs="מרים"/></doc>',
  });
  expect(report).toEqual({ missing: [], complete: true });
});

it("marks a bounded inspection as incomplete while keeping the fonts already found", async () => {
  const xml =
    '<doc><rFonts ascii="Header Font"/>' +
    "<p>".repeat(300) +
    "</p>".repeat(300) +
    "</doc>";
  expect(await inspect({ "word/document.xml": xml })).toEqual({
    missing: ["Header Font"],
    complete: false,
  });
});

it("identifies a renamed supplied font from its internal family and rejects invalid bytes", async () => {
  const bytes = Uint8Array.from(
    await readFile(
      "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf",
    ),
  );
  expect(
    await identifyOfficeFont(new File([bytes], "unrelated.ttf")),
  ).toContain("Geist");
  await expect(
    identifyOfficeFont(new File(["invalid"], "Geist.ttf")),
  ).rejects.toThrow(/TrueType/);
});

it.each([
  ["report.docx", "Geist"],
  ["briefing.pptx", "Calibri"],
  ["sales.xlsx", "Calibri"],
])(
  "reads declared font families from the real %s fixture",
  async (fixture, family) => {
    const report = await inspectOfficeFonts(
      await readFile("tests/fixtures/office/" + fixture),
    );
    expect(report.complete).toBe(true);
    expect(report.missing).toContain(family);
  },
);
