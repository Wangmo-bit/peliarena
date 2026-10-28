/* Catalog loading and validation. The catalog is the only model/version/
   entry metadata source; demo entries must be explicitly labelled and cannot
   claim a provider, harness, date or duration that was never recorded. */

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;
const SVG_FILE_RE = /^data\/svg\/[a-z0-9][a-z0-9-]*\.svg$/;
const MAX_SVG_BYTES = 200_000;
const CATALOG_MODES = new Set(["demo", "live"]);
const MODE_KINDS = Object.freeze({
  demo: new Set(["self-drawn-demo"]),
  live: new Set(["model-generated"])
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

function requireString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new CatalogError(`${label} must be a non-empty string`);
  }
  return value;
}

function optionalString(value, label) {
  if (value !== null && typeof value !== "string") {
    throw new CatalogError(`${label} must be a string or null`);
  }
  return value;
}

function optionalIso(value, label) {
  if (value === null) return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw new CatalogError(`${label} must be an ISO date string or null`);
  }
  return value;
}

function optionalDuration(value, label) {
  if (value === null) return null;
  if (!Number.isInteger(value) || value < 0) {
    throw new CatalogError(`${label} must be a non-negative integer or null`);
  }
  return value;
}

function viewBoxOf(text) {
  const root = text.match(/^<svg\b[^>]*>/i);
  if (!root) throw new CatalogError("SVG root element is missing");
  if (!/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(root[0])) {
    throw new CatalogError("SVG must declare the SVG namespace");
  }
  const match = root[0].match(/\bviewBox="([^"]+)"/);
  if (!match) throw new CatalogError("SVG viewBox is missing");
  const parts = match[1].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    throw new CatalogError("SVG viewBox must contain four numbers");
  }
  const [x, y, width, height] = parts;
  if (width <= 0 || height <= 0) throw new CatalogError("SVG viewBox must have positive size");
  return { x, y, width, height };
}

function assertNoExternalReferences(text) {
  if (/<script\b/i.test(text)) throw new CatalogError("SVG must not contain script");
  if (/<foreignObject\b/i.test(text)) throw new CatalogError("SVG must not contain foreignObject");
  if (/<(iframe|object|embed|image|link|audio|video)\b/i.test(text)) {
    throw new CatalogError("SVG must not contain external content elements");
  }
  if (/\bon[a-z]+\s*=/i.test(text)) throw new CatalogError("SVG must not contain event handlers");
  if (/\bsrc\s*=/i.test(text)) throw new CatalogError("SVG must not reference external sources");
  for (const match of text.matchAll(/\bhref\s*=\s*"([^"]*)"/gi)) {
    if (!match[1].startsWith("#")) {
      throw new CatalogError("SVG may only use internal fragment references");
    }
  }
  if (/url\(\s*['"]?(?:https?:)?\/\//i.test(text)) {
    throw new CatalogError("SVG must not load external resources");
  }
  if (/@import\b/i.test(text)) throw new CatalogError("SVG must not import external CSS");
  if (/@font-face\b/i.test(text)) throw new CatalogError("SVG must not embed external fonts");
}

function assertTransparentCanvas(text, box) {
  for (const match of text.matchAll(/<rect\b[^>]*>/gi)) {
    const tag = match[0];
    const attr = (name, fallback) => {
      const found = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"));
      return found ? found[1] : fallback;
    };
    const x = Number.parseFloat(attr("x", "0"));
    const y = Number.parseFloat(attr("y", "0"));
    const width = Number.parseFloat(attr("width", "0"));
    const height = Number.parseFloat(attr("height", "0"));
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Math.abs(x - box.x) < 0.01 &&
      Math.abs(y - box.y) < 0.01 &&
      Math.abs(width - box.width) < 0.01 &&
      Math.abs(height - box.height) < 0.01
    ) {
      throw new CatalogError("SVG must be transparent, not a full-canvas background");
    }
  }
}

export function validateSvg(text, label = "SVG", { demo = false } = {}) {
  if (typeof text !== "string" || text.trim() === "") {
    throw new CatalogError(`${label} is empty`);
  }
  if (Buffer.byteLength(text, "utf8") > MAX_SVG_BYTES) {
    throw new CatalogError(`${label} is larger than ${MAX_SVG_BYTES} bytes`);
  }
  if (!/<\/svg>\s*$/i.test(text)) throw new CatalogError(`${label} is not closed`);
  const box = viewBoxOf(text);
  assertNoExternalReferences(text);
  assertTransparentCanvas(text, box);
  const hasCss = /@keyframes\b/i.test(text) && /\banimation\s*:/i.test(text);
  const hasNative = /<animate\b/i.test(text);
  if (!hasCss && !hasNative) {
    throw new CatalogError(`${label} must contain CSS or native SVG animation`);
  }
  if (!/prefers-reduced-motion\s*:\s*reduce/i.test(text)) {
    throw new CatalogError(`${label} must respect prefers-reduced-motion`);
  }
  if (demo) {
    if (!hasCss) throw new CatalogError(`${label} demo artwork must contain CSS animation`);
    if (!/(data-peli-spokes|data-peli-wheel)=/.test(text)) {
      throw new CatalogError(`${label} must mark rotating wheel artwork`);
    }
    if (!/data-peli-leg=/.test(text)) {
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
    throw new CatalogError("catalog.entries must contain at least two demo works");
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
  const allowedKinds = MODE_KINDS[data.mode];
  const entries = data.entries.map((entry, index) => {
    if (!isPlainObject(entry)) throw new CatalogError(`entries[${index}] must be an object`);
    const id = requireString(entry.id, `entries[${index}].id`);
    if (!ID_RE.test(id)) throw new CatalogError(`entries[${index}].id is invalid`);
    if (entryIds.has(id)) throw new CatalogError(`duplicate entry id: ${id}`);
    entryIds.add(id);
    const name = requireString(entry.name, `entries[${index}].name`);
    if (data.mode === "demo" && !/^Demo Sample [A-Z]$/.test(name)) {
      throw new CatalogError(`entries[${index}].name must be a clear demo label`);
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
    if (data.mode === "demo") {
      for (const field of ["provider", "harness", "harnessVersion"]) {
        if (entry[field] !== null) {
          throw new CatalogError(`demo entries must leave ${field}=null`);
        }
      }
      if (entry.generatedAt !== null) {
        throw new CatalogError("demo entries must leave generatedAt=null");
      }
      if (entry.durationMs !== null) {
        throw new CatalogError("demo entries must leave durationMs=null");
      }
    }
    const provider = optionalString(entry.provider, `entries[${index}].provider`);
    const harness = optionalString(entry.harness, `entries[${index}].harness`);
    const harnessVersion = optionalString(
      entry.harnessVersion,
      `entries[${index}].harnessVersion`
    );
    return Object.freeze({
      id,
      versionId: entry.versionId,
      name,
      kind: entry.kind,
      provider: data.mode === "live" ? provider : null,
      harness: data.mode === "live" ? harness : null,
      harnessVersion: data.mode === "live" ? harnessVersion : null,
      generatedAt: optionalIso(entry.generatedAt, `entries[${index}].generatedAt`),
      durationMs: optionalDuration(entry.durationMs, `entries[${index}].durationMs`),
      svgFile
    });
  });

  return {
    mode: data.mode,
    versions: Object.freeze(versions),
    entries: Object.freeze(entries),
    counts: Object.freeze({ entries: entries.length, matchesPerRound: entries.length - 1 }),
    config: validateConfig(data.config)
  };
}

function validateConfig(raw) {
  if (raw === undefined) {
    return Object.freeze({ contactEmail: null, banner: null, music: null });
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
  let music = null;
  if (raw.music != null) {
    if (!isPlainObject(raw.music)) throw new CatalogError("config.music must be an object");
    music = Object.freeze({
      status: optionalString(raw.music.status, "config.music.status") ?? "planned",
      src: optionalString(raw.music.src, "config.music.src"),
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

  const sizes = {};
  for (const entry of normalized.entries) {
    const absolute = path.join(root, entry.svgFile);
    if (!path.resolve(absolute).startsWith(path.resolve(root, "data", "svg") + path.sep)) {
      throw new CatalogError(`entry path escapes data/svg: ${entry.svgFile}`);
    }
    const info = await stat(absolute);
    if (!info.isFile()) throw new CatalogError(`not a file: ${entry.svgFile}`);
    const text = await readFile(absolute, "utf8");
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
      music: catalog.config?.music ?? { status: "planned" }
    }
  };
}
