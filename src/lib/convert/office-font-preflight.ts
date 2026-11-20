import JSZip from "jszip";
import { SaxesParser } from "saxes";
import bundledFamilies from "@/config/office-font-families.json";
import { fontKey, type OfficeFontReport } from "./office-fonts";

type Element = { name: string; attrs: Record<string, string>; group: string };
type Visitor = (node: Element, parents: Element[]) => void;
type Budget = { bytes: number; parts: number };
type Relationship = { type: string; target: string };
type Relationships = Map<string, Map<string, Relationship>>;
type FontGroups = Map<string, Set<string>>;

function add(groups: FontGroups, group: string, value?: string) {
  if (!value?.trim()) return;
  if (!groups.has(group)) groups.set(group, new Set());
  groups.get(group)!.add(value.trim());
}

// The font check is advisory. Spend a bounded amount of work on XML and
// preserve the conversion option for large or unusual Office packages.
async function visitXml(
  entry: JSZip.JSZipObject,
  budget: Budget,
  open: Visitor,
  text?: (value: string, node: Element) => void,
) {
  if (--budget.parts < 0 || budget.bytes <= 0)
    throw new Error("Inspection limit");
  const stack: Element[] = [];
  const parser = new SaxesParser();
  const local = (name: string) => name.slice(name.indexOf(":") + 1);
  parser.on("opentag", (tag) => {
    if (stack.length >= 256) throw new Error("Inspection limit");
    const attrs: Record<string, string> = Object.create(null);
    for (const [key, value] of Object.entries(tag.attributes))
      attrs[local(key)] = value;
    const node = {
      name: local(tag.name),
      attrs,
      group: stack.at(-1)?.group ?? "used",
    };
    open(node, stack);
    stack.push(node);
  });
  parser.on("closetag", () => {
    stack.pop();
  });
  parser.on("text", (value) => {
    if (text && stack.length) text(value, stack[stack.length - 1]);
  });
  parser.on("doctype", () => {
    throw new Error("Unexpected Office XML doctype");
  });

  // JSZip exposes entry.internalStream at runtime but omits it from its types.
  const stream = (
    entry as JSZip.JSZipObject & {
      internalStream(type: "uint8array"): JSZip.JSZipStreamHelper<Uint8Array>;
    }
  ).internalStream("uint8array");
  let decoder: TextDecoder | undefined;
  await new Promise<void>((resolve, reject) => {
    stream
      .on("data", (chunk) => {
        try {
          budget.bytes -= chunk.length;
          if (budget.bytes < 0) throw new Error("Inspection limit");
          decoder ??= new TextDecoder(
            chunk[0] === 0xff
              ? "utf-16le"
              : chunk[0] === 0xfe
                ? "utf-16be"
                : "utf-8",
          );
          parser.write(decoder.decode(chunk, { stream: true }));
        } catch (error) {
          stream.pause();
          reject(error);
        }
      })
      .on("error", reject)
      .on("end", () => {
        try {
          parser.write(decoder?.decode() ?? "").close();
          resolve();
        } catch (error) {
          reject(error);
        }
      })
      .resume();
  });
}

const wordParts =
  /^word\/(?:document|styles|numbering|header\d*|footer\d*|footnotes|endnotes|fontTable)\.xml$/i;
const slideParts =
  /^ppt\/(?:presentation|slides\/slide\d+|slideLayouts\/slideLayout\d+|slideMasters\/slideMaster\d+)\.xml$/i;
const sheetParts =
  /^xl\/(?:workbook|styles|sharedStrings|worksheets\/sheet\d+)\.xml$/i;
const drawingParts =
  /^(?:word|ppt|xl)\/(?:charts\/chart\d+|drawings\/drawing\d+|diagrams\/(?:data|drawing)\d+)\.xml$/i;
const themePart = /\/theme\/theme\d*\.xml$/i;
const primaryParts = [
  "word/document.xml",
  "ppt/presentation.xml",
  "xl/workbook.xml",
];

function related(rels: Relationships, part: string, type: string) {
  return [...(rels.get(part)?.values() ?? [])]
    .filter((rel) => rel.type === type)
    .map((rel) => rel.target);
}

function scriptPattern(script: string) {
  if (!/^[A-Z][a-z]{3}$/.test(script)) return;
  if (script === "Jpan") return /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
  if (script === "Hang" || script === "Kore") return /\p{Script=Hangul}/u;
  if (script === "Hans" || script === "Hant") return /\p{Script=Han}/u;
  try {
    return new RegExp(`\\p{Script=${script}}`, "u");
  } catch {
    return;
  }
}

async function readRelationships(zip: JSZip, parts: string[], budget: Budget) {
  const rels: Relationships = new Map();
  for (const part of parts) {
    const entry = zip.file(part.replace(/([^/]+)$/, "_rels/$1.rels"));
    if (!entry) continue;
    const local = new Map<string, Relationship>();
    await visitXml(entry, budget, ({ name, attrs }) => {
      if (
        name !== "Relationship" ||
        attrs.TargetMode === "External" ||
        !attrs.Target
      )
        return;
      const url = new URL(attrs.Target, "https://package.invalid/" + part);
      const target = decodeURIComponent(url.pathname.slice(1));
      if (url.origin === "https://package.invalid" && zip.file(target)) {
        local.set(attrs.Id, {
          type: attrs.Type?.split("/").at(-1) ?? "",
          target,
        });
      }
    });
    rels.set(part, local);
  }
  return rels;
}

type RecordFont = (group: string, family?: string) => void;

function readWordStyle(
  node: Element,
  font: RecordFont,
  links: FontGroups,
  theme?: string,
) {
  const { name, attrs } = node;
  if (name === "style") {
    node.group = "style:" + attrs.styleId;
    if (attrs.default === "1" || attrs.default === "true")
      add(links, "used", node.group);
  } else if (["pStyle", "rStyle", "tblStyle", "basedOn"].includes(name)) {
    add(links, node.group, "style:" + attrs.val);
  } else if (name === "abstractNum" || name === "num") {
    node.group = name + ":" + attrs[name + "Id"];
  } else if (name === "numId" || name === "abstractNumId") {
    add(links, node.group, name.slice(0, -2) + ":" + attrs.val);
  } else if (name === "rFonts") {
    for (const key of ["ascii", "hAnsi", "eastAsia", "cs"]) {
      const ref = attrs[key + "Theme"] ?? attrs[key + "theme"];
      const match = /^(major|minor)(Ascii|HAnsi|EastAsia|Bidi)$/i.exec(
        ref ?? "",
      );
      if (match && theme) {
        const script = { ascii: "lt", hansi: "lt", eastasia: "ea", bidi: "cs" }[
          match[2].toLowerCase()
        ];
        font(
          node.group,
          (match[1].toLowerCase() === "major" ? "+mj-" : "+mn-") + script,
        );
      } else font(node.group, attrs[key]);
    }
  } else if (name === "sym") font(node.group, attrs.font);
}

function readExcelStyle(
  node: Element,
  parent: Element | undefined,
  font: RecordFont,
  families: FontGroups,
  links: FontGroups,
  indexes: { font: number; xf: number; base: number },
  theme?: string,
) {
  const { name, attrs } = node;
  if (parent?.name === "fonts" && name === "font")
    node.group = "font:" + indexes.font++;
  if (parent?.name === "cellStyleXfs" && name === "xf")
    add(links, "base:" + indexes.base++, "font:" + (attrs.fontId ?? 0));
  if (parent?.name === "cellXfs" && name === "xf") {
    const group = "xf:" + indexes.xf++;
    if (attrs.xfId && (!attrs.fontId || attrs.applyFont === "0"))
      add(links, group, "base:" + attrs.xfId);
    else add(links, group, "font:" + (attrs.fontId ?? 0));
  }
  if (name === "c" || name === "row" || name === "col")
    add(links, "used", "xf:" + (attrs.s ?? attrs.style ?? 0));
  if (name === "name" && parent?.name === "font") font(node.group, attrs.val);
  if (name === "rFont") font(node.group, attrs.val);
  if (name === "scheme" && ["major", "minor"].includes(attrs.val) && theme) {
    if (parent?.name === "font") families.delete(node.group);
    font(node.group, attrs.val === "major" ? "+mj-lt" : "+mn-lt");
  }
}

export async function inspectOfficeFonts(
  bytes: Uint8Array,
): Promise<OfficeFontReport> {
  const families = new Map<string, Set<string>>();
  const links = new Map<string, Set<string>>();
  const available = new Set(bundledFamilies.map(fontKey));
  let complete = true;
  try {
    const zip = await JSZip.loadAsync(bytes);
    const main = primaryParts.find((name) => zip.file(name));
    if (!main) return { missing: [], complete: false };
    const parts = Object.keys(zip.files).filter(
      (name) =>
        name.startsWith(main.split("/")[0] + "/") &&
        (wordParts.test(name) ||
          slideParts.test(name) ||
          sheetParts.test(name) ||
          drawingParts.test(name) ||
          themePart.test(name)),
    );
    // Read theme definitions first so text can select the appropriate script
    // within a theme without warning about every language in an Office template.
    parts.sort((a, b) => Number(themePart.test(b)) - Number(themePart.test(a)));
    const budget = { bytes: 16 * 1024 * 1024, parts: 700 };
    const rels = await readRelationships(zip, parts, budget);
    const fallbackTheme =
      related(rels, main, "theme")[0] ??
      parts.find((name) => themePart.test(name));
    const layouts = new Set(
      parts
        .filter((name) => /\/slides\/slide\d+\.xml$/.test(name))
        .flatMap((name) => related(rels, name, "slideLayout")),
    );
    const masters = new Set(
      [...layouts].flatMap((name) => related(rels, name, "slideMaster")),
    );
    const scripts = new Map<string, RegExp>();
    const usedScripts = new Set<string>();
    const scriptFonts: { role: string; script: string; family: string }[] = [];
    const hanLanguages = new Set<string>();
    add(links, "used", "xf:0");
    for (const part of parts) {
      if (part.includes("/slideLayouts/") && layouts.size && !layouts.has(part))
        continue;
      if (part.includes("/slideMasters/") && masters.size && !masters.has(part))
        continue;
      const layout = related(rels, part, "slideLayout")[0];
      const master = related(rels, layout ?? part, "slideMaster")[0];
      const theme =
        related(rels, part, "theme")[0] ??
        (master && related(rels, master, "theme")[0]) ??
        fallbackTheme;
      const font = (group: string, name?: string) => {
        if (name?.startsWith("+mj-") || name?.startsWith("+mn-")) {
          add(links, group, theme + name);
        } else {
          add(families, group, name);
        }
      };
      const indexes = { font: 0, xf: 0, base: 0 };
      await visitXml(
        zip.file(part)!,
        budget,
        (node, parents) => {
          const { name, attrs } = node;
          const parent = parents.at(-1);
          if (themePart.test(part)) {
            if (
              parent &&
              ["majorFont", "minorFont"].includes(parent.name) &&
              attrs.typeface
            ) {
              const role =
                part + (parent.name === "majorFont" ? "+mj-" : "+mn-");
              if (["latin", "ea", "cs"].includes(name))
                add(
                  families,
                  role + (name === "latin" ? "lt" : name),
                  attrs.typeface,
                );
              if (name === "font" && attrs.script) {
                const pattern = scriptPattern(attrs.script);
                if (pattern) {
                  scripts.set(attrs.script, pattern);
                  scriptFonts.push({
                    role,
                    script: attrs.script,
                    family: attrs.typeface,
                  });
                }
              }
            }
            return;
          }
          const language =
            attrs.lang ??
            (name === "lang" ? (attrs.eastAsia ?? attrs.val) : undefined);
          if (language && /^zh(?:-|$)/i.test(language)) {
            hanLanguages.add(
              /(?:Hant|TW|HK|MO)/i.test(language) ? "Hant" : "Hans",
            );
          }
          // Only an internal font relationship with a packaged target qualifies.
          if (
            part === "word/fontTable.xml" ||
            part === "ppt/presentation.xml"
          ) {
            if (
              /^embed(?:Regular|Bold|Italic|BoldItalic)$/.test(name) ||
              parent?.name === "embeddedFont"
            ) {
              if (name === "font" && parent)
                parent.attrs.typeface = attrs.typeface;
              const family = parent?.attrs.typeface ?? parent?.attrs.name;
              if (family && rels.get(part)?.get(attrs.id)?.type === "font")
                available.add(fontKey(family));
            }
          }
          if (part.startsWith("word/")) readWordStyle(node, font, links, theme);
          if (part.startsWith("xl/"))
            readExcelStyle(node, parent, font, families, links, indexes, theme);
          if (["latin", "ea", "cs", "sym", "buFont"].includes(name))
            font(node.group, attrs.typeface);
          if (name === "fontRef" && ["major", "minor"].includes(attrs.idx))
            font(node.group, attrs.idx === "major" ? "+mj-lt" : "+mn-lt");
        },
        (value, node) => {
          if (node.name === "t" && /[\u0250-\u{10ffff}]/u.test(value)) {
            for (const [script, pattern] of scripts) {
              if (pattern.test(value)) {
                usedScripts.add(script);
                scripts.delete(script);
              }
            }
          }
          if (!/^(odd|even|first)(Header|Footer)$/.test(node.name)) return;
          for (const match of value.matchAll(/&"([^",]+)(?:,[^"]*)?"/g)) {
            if (match[1] !== "-") font(node.group, match[1]);
          }
        },
      );
    }
    for (const { role, script, family } of scriptFonts) {
      if (!usedScripts.has(script)) continue;
      if (
        (script === "Hans" || script === "Hant") &&
        !hanLanguages.has(script)
      ) {
        if (!hanLanguages.size && !usedScripts.has("Jpan")) complete = false;
        continue;
      }
      const eastAsian = ["Hans", "Hant", "Jpan", "Hang", "Kore"].includes(
        script,
      );
      add(families, role + (eastAsian ? "ea" : "cs"), family);
      if (main.startsWith("xl/")) add(families, role + "lt", family);
    }
  } catch {
    complete = false;
  }
  const missing = new Map<string, string>();
  const pending = new Set(["used"]);
  for (const group of pending) {
    for (const name of families.get(group) ?? []) {
      const key = fontKey(name);
      if (!available.has(key) && !missing.has(key)) missing.set(key, name);
    }
    for (const next of links.get(group) ?? []) pending.add(next);
  }
  return {
    missing: [...missing.values()].sort((a, b) => a.localeCompare(b)),
    complete,
  };
}
