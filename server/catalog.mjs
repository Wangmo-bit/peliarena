/* Catalog loading and validation. The catalog is the only model/version/
   entry metadata source; demo entries must be explicitly labelled and cannot
   claim a provider, harness, date or duration that was never recorded.

   SVG artwork is parsed as XML with @xmldom/xmldom. The gate rejects declared
   entities/external DTDs before parsing, then checks the parsed tree instead
   of guessing attributes from the raw text. It never rewrites the artwork. */

import { readFile, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { DOMParser } from "@xmldom/xmldom";

const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;
const SVG_FILE_RE = /^data\/svg\/[a-z0-9][a-z0-9-]*\.svg$/;
const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_SVG_BYTES = 200_000;
const EPSILON = 0.000001;
const CATALOG_MODES = new Set(["demo", "live"]);
const MODE_KINDS = Object.freeze({
  demo: new Set(["self-drawn-demo"]),
  live: new Set(["model-generated"])
});

/* User-approved internal display names for the eight built-in self-drawn
   demos. They are placeholders shown in the internal preview only: the pairing
   is one-to-one by stable id, and provider, harness, generation time and
   duration stay null. Live mode keeps accepting configurable real names. */
const DEMO_PLACEHOLDER_NAMES = Object.freeze({
  "demo-a": "GPT-4.1",
  "demo-b": "Claude 3.7 Sonnet",
  "demo-c": "Gemini 2.5 Pro",
  "demo-d": "DeepSeek V3",
  "demo-e": "Qwen3",
  "demo-f": "Kimi K2",
  "demo-g": "GLM-4.5",
  "demo-h": "Grok 3"
});

const FORBIDDEN_SVG_ELEMENTS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "image",
  "link",
  "audio",
  "video"
]);

/* defs/symbol are deliberately not skipped: a referenced full-canvas white
   rect there still paints the canvas. Skipping it would pass a known regression. */
const NON_RENDERED_SVG_CONTAINERS = new Set([
  "clippath",
  "mask",
  "pattern",
  "marker",
  "lineargradient",
  "radialgradient",
  "filter"
]);

const SMIL_ELEMENTS = new Set([
  "animate",
  "animatetransform",
  "animatemotion",
  "animatecolor",
  "set",
  "discard"
]);

/* The approved built-in is only used when the whole music item is omitted.
   A custom music item must never inherit Fupi's name/author/licence. */
const BUILTIN_MUSIC = Object.freeze({
  status: "ready",
  src: "/web/assets/audio/wacky-wobblings.ogg",
  title: "Wacky Wobblings",
  artist: "Fupi",
  license: "CC0",
  source: "https://opengameart.org/content/wacky-wobblings",
  enabled: false
});

export class CatalogError extends Error {
  constructor(message) {
    super(message);
    this.name = "CatalogError";
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isAllowedDemoName(id, name) {
  if (/^Demo Sample [A-Z]$/.test(name)) return true;
  return Object.hasOwn(DEMO_PLACEHOLDER_NAMES, id) && DEMO_PLACEHOLDER_NAMES[id] === name;
}

function requireString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new CatalogError(`${label} must be a non-empty string`);
  }
  return value;
}

function optionalString(value, label) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new CatalogError(`${label} must be a string or null`);
  }
  return value;
}

function optionalLocalMusicSrc(value, label) {
  const src = optionalString(value, label);
  if (src === null || src === "") return null;
  if (
    !src.startsWith("/") ||
    src.startsWith("//") ||
    src.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(src)
  ) {
    throw new CatalogError(`${label} must be a site-absolute path`);
  }
  return src;
}

function optionalIso(value, label) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw new CatalogError(`${label} must be an ISO date string or null`);
  }
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:(Z)|([+-])(\d{2}):?(\d{2}))?)?$/
  );
  if (!match) {
    throw new CatalogError(`${label} must be an ISO date string or null`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > (month === 2 && leap ? 29 : daysInMonth[month - 1]) ||
    (match[4] !== undefined && Number(match[4]) > 23) ||
    (match[5] !== undefined && Number(match[5]) > 59) ||
    (match[6] !== undefined && Number(match[6]) > 59) ||
    (match[9] !== undefined && Number(match[9]) > 23) ||
    (match[10] !== undefined && Number(match[10]) > 59)
  ) {
    throw new CatalogError(`${label} must be an ISO date string or null`);
  }
  return value;
}

function optionalDuration(value, label) {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 0) {
    throw new CatalogError(`${label} must be a non-negative integer or null`);
  }
  return value;
}

function localNameOf(node) {
  return String(node?.localName ?? node?.nodeName ?? "").toLowerCase();
}

function attributesOf(element) {
  return Array.from(element?.attributes ?? []);
}

function cleanCss(text) {
  return String(text ?? "").replace(/\/\*[\s\S]*?(?:\*\/|$)/g, " ");
}

function matchingBrace(css, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function stripAtRuleBlocks(css, atRulePattern) {
  let output = "";
  let cursor = 0;
  for (const match of css.matchAll(atRulePattern)) {
    if (match.index < cursor) continue;
    const open = css.indexOf("{", match.index + match[0].length);
    if (open < 0) break;
    const close = matchingBrace(css, open);
    if (close < 0) break;
    output += css.slice(cursor, match.index);
    cursor = close + 1;
  }
  return output + css.slice(cursor);
}

function parseCssDeclarations(css) {
  const declarations = [];
  for (const part of cleanCss(css).split(";")) {
    const separator = part.indexOf(":");
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim().toLowerCase();
    const value = part.slice(separator + 1).trim();
    if (name) declarations.push({ name, value });
  }
  return declarations;
}

function lastCssValue(declarations, names) {
  let important = null;
  let normal = null;
  for (const declaration of declarations) {
    if (!names.includes(declaration.name)) continue;
    if (/\s*!important\s*$/i.test(declaration.value)) important = declaration.value;
    else normal = declaration.value;
  }
  return important ?? normal;
}

function isTransparentPaint(value, { cssWide = false } = {}) {
  const paint = String(value ?? "")
    .replace(/\s*!important\s*$/i, "")
    .trim()
    .toLowerCase();
  if (paint === "") return true;
  if (paint === "none" || paint === "transparent") return true;
  if (cssWide && ["initial", "unset", "inherit", "revert"].includes(paint)) return true;

  const hexAlpha = paint.match(/^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/i);
  if (hexAlpha) {
    const digits = paint.slice(1);
    const alpha = digits.slice(-2);
    return digits.length === 4 ? alpha[1] === "0" : alpha === "00";
  }

  const colorWithAlpha = paint.match(/^(?:rgba|hsla)\(([^)]*)\)$/i);
  if (colorWithAlpha) {
    const parts = colorWithAlpha[1].split(",");
    const alpha = parts.at(-1)?.trim();
    return (
      alpha !== undefined &&
      /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?%?$/i.test(alpha) &&
      Number.parseFloat(alpha) === 0
    );
  }
  return false;
}

function parseOpacity(value) {
  if (value === null || value === undefined || String(value).trim() === "") return 1;
  const raw = String(value).trim();
  const number = raw.endsWith("%")
    ? Number.parseFloat(raw.slice(0, -1)) / 100
    : Number.parseFloat(raw);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 1;
}

function parseViewBox(root, label) {
  if (localNameOf(root) !== "svg") {
    throw new CatalogError(`${label} root element must be svg`);
  }
  if (
    root.namespaceURI !== SVG_NS ||
    root.getAttribute("xmlns") !== SVG_NS
  ) {
    throw new CatalogError(`${label} must declare the SVG namespace`);
  }
  const raw = root.getAttribute("viewBox");
  if (raw === null || raw === "") {
    throw new CatalogError(`${label} viewBox is missing`);
  }
  const parts = raw.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((number) => !Number.isFinite(number))) {
    throw new CatalogError(`${label} viewBox must contain four numbers`);
  }
  const [x, y, width, height] = parts;
  if (width <= 0 || height <= 0) {
    throw new CatalogError(`${label} viewBox must have positive size`);
  }
  return { x, y, width, height };
}

function rejectDeclaredEntitiesAndExternalDtd(text, label) {
  /* Reject before DOM parsing so an internal subset cannot expand entities,
     and so an external DTD is never treated as something to strip. */
  const visible = text.replace(/<!--[\s\S]*?-->/g, " ");
  if (/<!ENTITY\b/i.test(visible)) {
    throw new CatalogError(`${label} must not declare entities`);
  }
  for (const match of visible.matchAll(/<!DOCTYPE\b/gi)) {
    const end = visible.indexOf(">", match.index);
    const declaration = visible.slice(match.index, end < 0 ? visible.length : end);
    if (declaration.includes("[") || /\b(?:SYSTEM|PUBLIC)\b/i.test(declaration)) {
      throw new CatalogError(`${label} must not use an external DTD or internal subset`);
    }
  }
}

function parseSvgDocument(text, label) {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  rejectDeclaredEntitiesAndExternalDtd(source, label);

  let diagnostic = null;
  let document;
  try {
    document = new DOMParser({
      onError(level, message) {
        if (diagnostic === null) diagnostic = `${level}: ${message}`;
      }
    }).parseFromString(source, "image/svg+xml");
  } catch (error) {
    throw new CatalogError(`${label} is not valid XML: ${error.message}`);
  }
  if (diagnostic !== null) {
    throw new CatalogError(`${label} is not valid XML: ${diagnostic}`);
  }
  if (!document?.documentElement) {
    throw new CatalogError(`${label} is not valid XML: missing root element`);
  }

  const doctype = document.doctype;
  if (doctype) {
    for (const value of [doctype.publicId, doctype.systemId, doctype.internalSubset]) {
      if (typeof value === "string" && value.trim() !== "") {
        throw new CatalogError(`${label} must not use an external DTD or internal subset`);
      }
    }
  }
  return document;
}

function isLocalReference(value) {
  return typeof value === "string" && value.trim().startsWith("#");
}

function assertNoExternalCss(css, label) {
  const cleaned = cleanCss(css);
  if (/@import\b/i.test(cleaned)) {
    throw new CatalogError(`${label} must not import external CSS`);
  }
  if (/@font-face\b/i.test(cleaned)) {
    throw new CatalogError(`${label} must not embed external fonts`);
  }
  for (const match of cleaned.matchAll(/url\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*?))\s*\)/gi)) {
    const target = (match[1] ?? match[2] ?? match[3] ?? "").trim();
    if (!target.startsWith("#") && !/^data:/i.test(target)) {
      throw new CatalogError(`${label} must not load external resources`);
    }
  }
}

function assertSafeSmil(element, label) {
  const target = String(element.getAttribute("attributeName") ?? "").trim().toLowerCase();
  if (target === "href" || target.endsWith(":href")) {
    throw new CatalogError(`${label} must not animate href references`);
  }
  if (/^on[a-z]/.test(target)) {
    throw new CatalogError(`${label} must not contain event handlers`);
  }
  if (target === "src" || target.endsWith(":src")) {
    throw new CatalogError(`${label} must not reference external sources`);
  }
  for (const name of ["from", "to", "by", "values"]) {
    const value = element.getAttribute(name);
    if (value === null || value.trim() === "") continue;
    assertNoExternalCss(value, label);
    if (/\b(?:https?|ftp|file):\/\//i.test(value) || /^\s*\/\//.test(value)) {
      throw new CatalogError(`${label} must not load external resources`);
    }
  }
}

function assertTransparentRoot(root, label) {
  const declarations = parseCssDeclarations(root.getAttribute("style") ?? "");
  const background = lastCssValue(declarations, ["background", "background-color"]);
  if (background !== null && !isTransparentPaint(background, { cssWide: true })) {
    throw new CatalogError(`${label} must be transparent, not a full-canvas background`);
  }
  const backgroundImage = lastCssValue(declarations, ["background-image"]);
  if (
    backgroundImage !== null &&
    !["none", "initial", "unset", "inherit", "revert"].includes(
      backgroundImage.replace(/\s*!important\s*$/i, "").trim().toLowerCase()
    )
  ) {
    throw new CatalogError(`${label} must be transparent, not a full-canvas background`);
  }
  const backgroundAttribute = root.getAttribute("background");
  if (
    backgroundAttribute !== null &&
    backgroundAttribute !== "" &&
    !isTransparentPaint(backgroundAttribute, { cssWide: true })
  ) {
    throw new CatalogError(`${label} must be transparent, not a full-canvas background`);
  }
}

function insideNonRenderedContainer(element) {
  for (let parent = element.parentNode; parent; parent = parent.parentNode) {
    if (parent.nodeType === 1 && NON_RENDERED_SVG_CONTAINERS.has(localNameOf(parent))) {
      return true;
    }
  }
  return false;
}

function lengthValue(raw, reference) {
  if (raw === null || raw === undefined || raw === "") return 0;
  const value = String(raw)
    .replace(/\s*!important\s*$/i, "")
    .trim();
  if (value.endsWith("%")) {
    const percentage = Number.parseFloat(value.slice(0, -1));
    return Number.isFinite(percentage) ? (reference * percentage) / 100 : Number.NaN;
  }
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : Number.NaN;
}

function geometryValue(element, styles, name) {
  const styleValue = lastCssValue(styles, [name]);
  if (styleValue !== null) return styleValue;
  const attribute = element.getAttribute(name);
  return attribute === null || attribute === "" ? null : attribute;
}

function isFullCanvasRect(element, box, label) {
  const styles = parseCssDeclarations(element.getAttribute("style") ?? "");
  const display = lastCssValue(styles, ["display"]) ?? element.getAttribute("display");
  if (display !== null && /^none\b/i.test(display.trim())) return false;
  const visibility =
    lastCssValue(styles, ["visibility"]) ?? element.getAttribute("visibility");
  if (visibility !== null && /^(?:hidden|collapse)\b/i.test(visibility.trim())) return false;

  const x = lengthValue(geometryValue(element, styles, "x"), box.width);
  const y = lengthValue(geometryValue(element, styles, "y"), box.height);
  const width = lengthValue(geometryValue(element, styles, "width"), box.width);
  const height = lengthValue(geometryValue(element, styles, "height"), box.height);
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    return false;
  }
  if (
    x > box.x + EPSILON ||
    y > box.y + EPSILON ||
    x + width < box.x + box.width - EPSILON ||
    y + height < box.y + box.height - EPSILON
  ) {
    return false;
  }

  const fill = lastCssValue(styles, ["fill"]) ?? element.getAttribute("fill");
  const fillOpacity = parseOpacity(
    lastCssValue(styles, ["fill-opacity"]) ?? element.getAttribute("fill-opacity")
  );
  const opacity = parseOpacity(
    lastCssValue(styles, ["opacity"]) ?? element.getAttribute("opacity")
  );
  if (opacity === 0 || fillOpacity === 0) return false;
  if (fill !== null && fill !== "" && isTransparentPaint(fill)) return false;
  throw new CatalogError(`${label} must be transparent, not a full-canvas background`);
}

function assertTransparentCanvas(document, box, label) {
  const root = document.documentElement;
  assertTransparentRoot(root, label);
  for (const element of document.getElementsByTagName("*")) {
    if (localNameOf(element) !== "rect") continue;
    if (insideNonRenderedContainer(element)) continue;
    isFullCanvasRect(element, box, label);
  }
}

function assertSafeDom(document, label) {
  const styleTexts = [];
  const styleAttributes = [];
  for (const element of document.getElementsByTagName("*")) {
    const name = localNameOf(element);
    if (FORBIDDEN_SVG_ELEMENTS.has(name)) {
      if (name === "script") throw new CatalogError(`${label} must not contain script`);
      if (name === "foreignobject") throw new CatalogError(`${label} must not contain foreignObject`);
      throw new CatalogError(`${label} must not contain external content elements`);
    }

    const attributes = attributesOf(element);
    for (const attribute of attributes) {
      const attributeName = String(attribute.name ?? "");
      const local = String(attribute.localName ?? attributeName).toLowerCase();
      const lowerName = attributeName.toLowerCase();
      if (/^on[a-z]/.test(local)) {
        throw new CatalogError(`${label} must not contain event handlers`);
      }
      if (lowerName === "xml:base" || local === "base") {
        throw new CatalogError(`${label} must not contain a base URL`);
      }
      if (local === "src") {
        throw new CatalogError(`${label} must not reference external sources`);
      }
      if (local === "href" || lowerName.endsWith(":href")) {
        if (!isLocalReference(attribute.value)) {
          throw new CatalogError(`${label} may only use internal fragment references`);
        }
      }
      assertNoExternalCss(attribute.value, label);
    }

    if (name === "style") styleTexts.push(element.textContent ?? "");
    const style = element.getAttribute("style");
    if (style !== null && style !== "") styleAttributes.push(style);
    if (SMIL_ELEMENTS.has(name)) assertSafeSmil(element, label);
  }

  for (const styleText of styleTexts) assertNoExternalCss(styleText, label);

  function assertNoExternalPis(node) {
    for (const child of node.childNodes ?? []) {
      if (child.nodeType === 7) {
        const target = String(child.target ?? child.nodeName ?? "").toLowerCase();
        if (target === "xml-stylesheet" || target === "xml-model") {
          throw new CatalogError(`${label} must not load external resources`);
        }
      }
      assertNoExternalPis(child);
    }
  }
  assertNoExternalPis(document);

  const sheetCss = cleanCss(styleTexts.join("\n"));
  const css = cleanCss([...styleTexts, ...styleAttributes].join("\n"));
  return { css, sheetCss };
}

function stripReducedMotionBlocks(css) {
  let output = "";
  let cursor = 0;
  for (const match of css.matchAll(/@media\b/gi)) {
    if (match.index < cursor) continue;
    const open = css.indexOf("{", match.index + match[0].length);
    if (open < 0) continue;
    const condition = css.slice(match.index + match[0].length, open);
    if (!/prefers-reduced-motion\s*:\s*reduce/i.test(condition)) continue;
    const close = matchingBrace(css, open);
    if (close < 0) continue;
    output += css.slice(cursor, match.index);
    cursor = close + 1;
  }
  return output + css.slice(cursor);
}

function hasCssAnimation(css, sheetCss) {
  const normalCss = stripReducedMotionBlocks(css);
  const normalSheetCss = stripReducedMotionBlocks(sheetCss);
  const keyframes = new Set();
  for (const match of normalSheetCss.matchAll(
    /@(?:-(?:webkit|moz|o)-)?keyframes\s+(?:"([^"]+)"|'([^']+)'|([A-Za-z_][\w-]*))/gi
  )) {
    keyframes.add((match[1] ?? match[2] ?? match[3]).toLowerCase());
  }
  if (keyframes.size === 0) return false;

  const declarations = stripAtRuleBlocks(normalCss, /@(?:-(?:webkit|moz|o)-)?keyframes\b/gi);
  for (const match of declarations.matchAll(/(?:^|[;{])\s*(?:-(?:webkit|moz|o)-)?animation(?:-name)?\s*:\s*([^;}]*)/gi)) {
    const value = match[1].replace(/!important/gi, "").replace(/["']/g, "").trim();
    if (value === "" || value.toLowerCase() === "none") continue;
    const lower = value.toLowerCase();
    for (const name of keyframes) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(?:^|[\\s,])${escaped}(?=$|[\\s,])`, "i").test(lower)) return true;
    }
  }
  return false;
}

function hasReducedMotionMedia(css) {
  for (const match of css.matchAll(/@media\b/gi)) {
    const open = css.indexOf("{", match.index + match[0].length);
    if (open < 0) continue;
    const condition = css.slice(match.index + match[0].length, open);
    const close = matchingBrace(css, open);
    if (close < 0) continue;
    if (!/prefers-reduced-motion\s*:\s*reduce/i.test(condition)) continue;
    if (css.slice(open + 1, close).trim() !== "") return true;
  }
  return false;
}

function hasNativeAnimation(document) {
  for (const element of document.getElementsByTagName("*")) {
    if (SMIL_ELEMENTS.has(localNameOf(element))) return true;
  }
  return false;
}

function hasDemoAttribute(document, names) {
  for (const element of document.getElementsByTagName("*")) {
    for (const name of names) {
      if (element.hasAttribute(name)) return true;
    }
  }
  return false;
}

export function validateSvg(text, label = "SVG", { demo = false } = {}) {
  if (typeof text !== "string" || text.trim() === "") {
    throw new CatalogError(`${label} is empty`);
  }
  if (Buffer.byteLength(text, "utf8") > MAX_SVG_BYTES) {
    throw new CatalogError(`${label} is larger than ${MAX_SVG_BYTES} bytes`);
  }

  const document = parseSvgDocument(text, label);
  const box = parseViewBox(document.documentElement, label);
  const { css, sheetCss } = assertSafeDom(document, label);
  assertTransparentCanvas(document, box, label);

  const hasCss = hasCssAnimation(css, sheetCss);
  const hasNative = hasNativeAnimation(document);
  if (!hasCss && !hasNative) {
    throw new CatalogError(`${label} must contain CSS or native SVG animation`);
  }
  if (!hasReducedMotionMedia(sheetCss)) {
    throw new CatalogError(`${label} must respect prefers-reduced-motion`);
  }
  if (demo) {
    if (!hasCss) throw new CatalogError(`${label} demo artwork must contain CSS animation`);
    if (!hasDemoAttribute(document, ["data-peli-spokes", "data-peli-wheel"])) {
      throw new CatalogError(`${label} must mark rotating wheel artwork`);
    }
    if (!hasDemoAttribute(document, ["data-peli-leg"])) {
      throw new CatalogError(`${label} must mark animated legs`);
    }
  }
  return { viewBox: box, bytes: Buffer.byteLength(text, "utf8") };
}

export function validateCatalogShape(data) {
  if (!isPlainObject(data)) throw new CatalogError("catalog must be an object");
  if (!CATALOG_MODES.has(data.mode)) {
    throw new CatalogError("catalog.mode must be demo or live");
  }
  if (!Array.isArray(data.versions) || data.versions.length === 0) {
    throw new CatalogError("catalog.versions must be a non-empty array");
  }
  if (!Array.isArray(data.entries) || data.entries.length < 2) {
    throw new CatalogError("catalog.entries must contain at least two works");
  }

  const versionIds = new Set();
  const versions = data.versions.map((version, index) => {
    if (!isPlainObject(version)) throw new CatalogError(`versions[${index}] must be an object`);
    const id = requireString(version.id, `versions[${index}].id`);
    if (!ID_RE.test(id)) throw new CatalogError(`versions[${index}].id is invalid`);
    if (versionIds.has(id)) throw new CatalogError(`duplicate version id: ${id}`);
    versionIds.add(id);
    return Object.freeze({
      id,
      prompt: requireString(version.prompt, `versions[${index}].prompt`),
      createdAt: optionalIso(version.createdAt, `versions[${index}].createdAt`)
    });
  });

  const entryIds = new Set();
  const namesByVersion = new Map();
  const svgFiles = new Set();
  const entriesByVersion = new Map(versions.map((version) => [version.id, 0]));
  const allowedKinds = MODE_KINDS[data.mode];
  const entries = data.entries.map((entry, index) => {
    if (!isPlainObject(entry)) throw new CatalogError(`entries[${index}] must be an object`);
    const id = requireString(entry.id, `entries[${index}].id`);
    if (!ID_RE.test(id)) throw new CatalogError(`entries[${index}].id is invalid`);
    if (entryIds.has(id)) throw new CatalogError(`duplicate entry id: ${id}`);
    entryIds.add(id);
    const name = requireString(entry.name, `entries[${index}].name`);
    if (data.mode === "demo" && !isAllowedDemoName(id, name)) {
      throw new CatalogError(
        `entries[${index}].name must be a clear demo label or its approved demo placeholder`
      );
    }
    const versionNames = namesByVersion.get(entry.versionId) ?? new Set();
    if (versionNames.has(name)) {
      throw new CatalogError(`duplicate entry name in version ${entry.versionId}: ${name}`);
    }
    versionNames.add(name);
    namesByVersion.set(entry.versionId, versionNames);
    if (!allowedKinds.has(entry.kind)) {
      throw new CatalogError(
        `entries[${index}].kind must be ${[...allowedKinds].join(" or ")} for mode ${data.mode}`
      );
    }
    if (!versionIds.has(entry.versionId)) {
      throw new CatalogError(`entries[${index}].versionId does not reference a version`);
    }
    const svgFile = requireString(entry.svgFile, `entries[${index}].svgFile`);
    if (!SVG_FILE_RE.test(svgFile)) throw new CatalogError(`entries[${index}].svgFile is invalid`);
    if (svgFiles.has(svgFile)) throw new CatalogError(`duplicate svg file: ${svgFile}`);
    svgFiles.add(svgFile);

    const provider = optionalString(entry.provider, `entries[${index}].provider`);
    const harness = optionalString(entry.harness, `entries[${index}].harness`);
    const harnessVersion = optionalString(
      entry.harnessVersion,
      `entries[${index}].harnessVersion`
    );
    const generatedAt = optionalIso(entry.generatedAt, `entries[${index}].generatedAt`);
    const durationMs = optionalDuration(entry.durationMs, `entries[${index}].durationMs`);

    if (data.mode === "demo") {
      for (const [field, value] of [
        ["provider", provider],
        ["harness", harness],
        ["harnessVersion", harnessVersion]
      ]) {
        if (value !== null) {
          throw new CatalogError(`demo entries must leave ${field}=null`);
        }
      }
      if (generatedAt !== null) {
        throw new CatalogError("demo entries must leave generatedAt=null");
      }
      if (durationMs !== null) {
        throw new CatalogError("demo entries must leave durationMs=null");
      }
    }

    entriesByVersion.set(entry.versionId, (entriesByVersion.get(entry.versionId) ?? 0) + 1);
    return Object.freeze({
      id,
      versionId: entry.versionId,
      name,
      kind: entry.kind,
      provider: data.mode === "live" ? provider : null,
      harness: data.mode === "live" ? harness : null,
      harnessVersion: data.mode === "live" ? harnessVersion : null,
      generatedAt,
      durationMs,
      svgFile
    });
  });

  for (const version of versions) {
    if ((entriesByVersion.get(version.id) ?? 0) < 2) {
      throw new CatalogError(`version ${version.id} must have at least two entries`);
    }
  }

  return {
    mode: data.mode,
    versions: Object.freeze(versions),
    entries: Object.freeze(entries),
    counts: Object.freeze({ entries: entries.length, matchesPerRound: entries.length - 1 }),
    config: validateConfig(data.config)
  };
}

function validateConfig(raw) {
  if (raw === undefined || raw === null) {
    return Object.freeze({ contactEmail: null, banner: null, music: BUILTIN_MUSIC });
  }
  if (!isPlainObject(raw)) throw new CatalogError("catalog.config must be an object");
  const contactEmail = raw.contactEmail ?? null;
  if (
    contactEmail !== null &&
    (typeof contactEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))
  ) {
    throw new CatalogError("config.contactEmail is malformed");
  }
  let banner = null;
  if (raw.banner != null) {
    if (!isPlainObject(raw.banner)) throw new CatalogError("config.banner must be an object");
    const text = requireString(raw.banner.text, "config.banner.text");
    const href =
      raw.banner.href === null || raw.banner.href === undefined
        ? null
        : requireString(raw.banner.href, "config.banner.href");
    if (href !== null && !/^(?:\/|#)/.test(href)) {
      throw new CatalogError("config.banner.href must be a local link");
    }
    banner = Object.freeze({ text, href });
  }
  let music = BUILTIN_MUSIC;
  if (raw.music != null) {
    if (!isPlainObject(raw.music)) throw new CatalogError("config.music must be an object");
    music = Object.freeze({
      status: optionalString(raw.music.status, "config.music.status") ?? "planned",
      src: optionalLocalMusicSrc(raw.music.src, "config.music.src"),
      title: optionalString(raw.music.title, "config.music.title"),
      artist: optionalString(raw.music.artist, "config.music.artist"),
      license: optionalString(raw.music.license, "config.music.license"),
      source: optionalString(raw.music.source, "config.music.source"),
      enabled: raw.music.enabled === true
    });
  }
  return Object.freeze({ contactEmail, banner, music });
}

async function realFilesUnder(root, dir) {
  const base = path.join(root, dir);
  const names = await readdir(base);
  return names.filter((name) => name.endsWith(".svg")).map((name) => `${dir}/${name}`);
}

export async function loadCatalog(root) {
  const catalogPath = path.join(root, "data", "catalog.json");
  let raw;
  try {
    raw = await readFile(catalogPath, "utf8");
  } catch (error) {
    throw new CatalogError(`cannot read data/catalog.json: ${error.code ?? error.message}`);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new CatalogError(`data/catalog.json is not valid JSON: ${error.message}`);
  }
  const normalized = validateCatalogShape(data);
  const files = await realFilesUnder(root, "data/svg");
  const referenced = normalized.entries.map((entry) => entry.svgFile);
  const unreferenced = files.filter((file) => !referenced.includes(file));
  const missing = referenced.filter((file) => !files.includes(file));
  if (missing.length) throw new CatalogError(`missing demo SVG: ${missing.join(", ")}`);
  if (unreferenced.length) {
    throw new CatalogError(`unreferenced demo SVG in data/svg: ${unreferenced.join(", ")}`);
  }

  const svgRoot = path.join(root, "data", "svg");
  const realSvgRoot = await realpath(svgRoot);
  const sizes = {};
  for (const entry of normalized.entries) {
    const absolute = path.join(root, entry.svgFile);
    const resolved = path.resolve(absolute);
    if (!resolved.startsWith(path.resolve(svgRoot) + path.sep)) {
      throw new CatalogError(`entry path escapes data/svg: ${entry.svgFile}`);
    }
    let real;
    try {
      real = await realpath(absolute);
    } catch {
      throw new CatalogError(`missing demo SVG: ${entry.svgFile}`);
    }
    if (real !== realSvgRoot && !real.startsWith(realSvgRoot + path.sep)) {
      throw new CatalogError(`entry path escapes data/svg: ${entry.svgFile}`);
    }
    const info = await stat(real);
    if (!info.isFile()) throw new CatalogError(`not a file: ${entry.svgFile}`);
    const text = await readFile(real, "utf8");
    const checked = validateSvg(text, entry.svgFile, { demo: normalized.mode === "demo" });
    sizes[entry.id] = checked.bytes;
  }

  return Object.freeze({
    ...normalized,
    svgSizes: Object.freeze(sizes)
  });
}

export function buildMeta(catalog) {
  const defaultVersion = catalog.versions[0];
  const defaultEntries = catalog.entries.filter(
    (entry) => entry.versionId === defaultVersion?.id
  );
  return {
    mode: catalog.mode,
    versions: catalog.versions.map(({ id, prompt, createdAt }) => ({ id, prompt, createdAt })),
    counts: {
      entries: defaultEntries.length,
      matchesPerRound: Math.max(0, defaultEntries.length - 1)
    },
    config: {
      contactEmail: catalog.config?.contactEmail ?? null,
      banner: catalog.config?.banner ?? null,
      music: catalog.config?.music ?? BUILTIN_MUSIC
    }
  };
}
