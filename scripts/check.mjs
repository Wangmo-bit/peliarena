#!/usr/bin/env node
/* Project gate: validate the single token source, consuming CSS, local asset
   references and JS syntax. It intentionally fails on sample violations so the
   gate cannot pass an empty/broken stylesheet. */

import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { loadCatalog } from "../server/catalog.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const TOKEN_FAMILIES = Object.freeze([
  ["1", "color"],
  ["2", "text"],
  ["3", "weight"],
  ["4", "leading"],
  ["5", "tracking"],
  ["6", "font"],
  ["7", "space"],
  ["8", "radius"],
  ["9", "shadow"],
  ["10", "border"],
  ["11", "motion"],
  ["12", "z"],
  ["13", "size"],
  ["14", "opacity"]
]);

export const CSS_FILES = Object.freeze([
  "web/styles/tokens.css",
  "web/styles/base.css",
  "web/styles/components.css",
  "web/styles/pages.css"
]);

const CONSUMER_FILES = new Set([
  "web/styles/base.css",
  "web/styles/components.css",
  "web/styles/pages.css"
]);

export const JS_FILES = Object.freeze([
  "web/app.mjs",
  "web/api.mjs",
  "web/game.mjs",
  "web/i18n.mjs",
  "web/ui.mjs",
  "server/http.mjs",
  "server/catalog.mjs",
  "server/game.mjs",
  "server/store.mjs",
  "server/share.mjs",
  "web/share.mjs",
  "web/audio.mjs",
  "web/title-fallback.mjs",
  "scripts/check.mjs"
]);

const RAW_COLOR_FUNCTIONS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const HEX_COLOR = /#[0-9a-f]{3,8}\b/i;
const NAMED_COLORS =
  /(?<![\w-])(?:white|black|red|blue|green|yellow|orange|purple|pink|gray|grey|silver|maroon|olive|lime|aqua|teal|navy|fuchsia|magenta|cyan|brown|gold|beige|ivory|khaki|coral|salmon|crimson|indigo|violet|plum|orchid|tan|azure|mint|lavender)(?![\w-])/i;
const TIME_LITERAL = /(?<![\w-])\d+(?:\.\d+)?(?:ms|s)\b/;
const RAW_FONT_SIZE = /^\s*(?!var\()/;
const RAW_FONT_FAMILY = /^\s*(?!var\()/;

export function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

export function collectTokenDefinitions(css) {
  const definitions = new Set();
  for (const match of stripComments(css).matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
    definitions.add(match[1]);
  }
  return definitions;
}

export function collectVarReferences(css) {
  const references = new Set();
  for (const match of stripComments(css).matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
    references.add(match[1]);
  }
  return references;
}

function declarations(css) {
  return [...stripComments(css).matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)].map((match) => ({
    property: match[1],
    value: match[2].trim()
  }));
}

/**
 * Audit one CSS text. `consumer=false` is the token source (raw values allowed);
 * consumer stylesheets must consume roles/scales and must not invent values.
 */
export function auditCssText(text, { file = "<inline>", tokens = new Set(), consumer = true } = {}) {
  const errors = [];
  const css = stripComments(text);

  for (const ref of collectVarReferences(css)) {
    if (!tokens.has(ref)) errors.push(`${file}: undefined custom property ${ref}`);
  }

  if (!consumer) return errors;

  if (/!important/i.test(css)) errors.push(`${file}: !important is not allowed in consumer CSS`);
  if (/@import\b/i.test(css)) errors.push(`${file}: @import is not allowed`);
  if (/url\(\s*['"]?(?:https?:)?\/\//i.test(css)) {
    errors.push(`${file}: external url() is not allowed`);
  }
  if (/@media[^{]*var\(/i.test(css)) {
    errors.push(`${file}: custom properties are not allowed in media-query conditions`);
  }
  if (/(^|[;{]\s*)--[a-z0-9-]+\s*:/i.test(css)) {
    errors.push(`${file}: custom properties may only be defined in tokens.css`);
  }
  if (/transition\s*:\s*all\b/i.test(css)) {
    errors.push(`${file}: transition: all is not allowed`);
  }

  const rawColor = HEX_COLOR.test(css) || RAW_COLOR_FUNCTIONS.test(css) || NAMED_COLORS.test(css);
  if (rawColor) errors.push(`${file}: raw colour value in a consuming stylesheet`);

  for (const { property, value } of declarations(css)) {
    if (property === "font-size" && RAW_FONT_SIZE.test(value)) {
      errors.push(`${file}: raw font-size (${value})`);
    }
    if (property === "font-family" && RAW_FONT_FAMILY.test(value)) {
      errors.push(`${file}: raw font-family (${value})`);
    }
    if (property === "font-weight" && !/^var\(/i.test(value)) {
      errors.push(`${file}: font-weight must use a token`);
    }
    if (property === "line-height" && !/^var\(/i.test(value)) {
      errors.push(`${file}: line-height must use a token`);
    }
    if (property === "letter-spacing" && !/^var\(/i.test(value)) {
      errors.push(`${file}: letter-spacing must use a token`);
    }
    if (property === "border-radius" && !/^var\(/i.test(value)) {
      errors.push(`${file}: raw border-radius (${value})`);
    }
    if (property === "z-index" && !/^var\(/i.test(value)) {
      errors.push(`${file}: raw z-index (${value})`);
    }
    if (property === "box-shadow" && value !== "none" && !/^var\(/i.test(value)) {
      errors.push(`${file}: box-shadow must use a token`);
    }
    if (property === "font" && /\d|\b(?:px|rem|em|pt)\b/i.test(value)) {
      errors.push(`${file}: font shorthand contains a raw size`);
    }
    if (
      ["transition", "transition-duration", "animation", "animation-duration", "animation-delay"].includes(
        property
      ) &&
      TIME_LITERAL.test(value)
    ) {
      errors.push(`${file}: raw motion time in ${property} (${value})`);
    }
  }
  return errors;
}

export async function auditProject({ root = ROOT } = {}) {
  const errors = [];
  const warnings = [];
  const stats = { tokens: 0, cssFiles: 0, htmlRefs: 0, jsFiles: 0, entries: 0 };

  let tokensCss = "";
  try {
    tokensCss = await readFile(path.join(root, "web/styles/tokens.css"), "utf8");
  } catch {
    errors.push("web/styles/tokens.css is missing");
  }
  const tokens = collectTokenDefinitions(tokensCss);
  stats.tokens = tokens.size;

  const familyNumbers = new Set();
  for (const match of tokensCss.matchAll(/\/\*\s*(\d{1,2})\./g)) familyNumbers.add(match[1]);
  for (const [number, prefix] of TOKEN_FAMILIES) {
    if (!familyNumbers.has(number)) errors.push(`tokens.css: missing family ${number} marker`);
    if (!new RegExp(`--${prefix}-`, "i").test(tokensCss)) {
      errors.push(`tokens.css: family ${number} has no --${prefix}-* token`);
    }
  }
  if (familyNumbers.size !== TOKEN_FAMILIES.length) {
    errors.push(`tokens.css: expected 14 family markers, found ${familyNumbers.size}`);
  }

  for (const relative of CSS_FILES) {
    let css;
    try {
      css = await readFile(path.join(root, relative), "utf8");
    } catch {
      errors.push(`${relative} is missing`);
      continue;
    }
    stats.cssFiles += 1;
    const consumer = CONSUMER_FILES.has(relative);
    errors.push(...auditCssText(css, { file: relative, tokens, consumer }));
    for (const match of stripComments(css).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      const url = match[1];
      if (/^(?:data:|#|https?:)/i.test(url)) continue;
      const absolute = url.startsWith("/")
        ? path.join(root, url.slice(1))
        : path.resolve(path.dirname(path.join(root, relative)), url);
      try {
        await access(absolute);
      } catch {
        errors.push(`${relative}: local url() target is missing (${url})`);
      }
    }
  }

  // Font face is an asset declaration, not component CSS, but its file and
  // licence must exist and it must not expose the package directory.
  try {
    const faceCss = await readFile(
      path.join(root, "web/assets/fonts/ma-shan-zheng/face.css"),
      "utf8"
    );
    if (!/font-weight\s*:\s*400\b/.test(faceCss)) {
      errors.push("face.css: only the approved 400-normal weight is allowed");
    }
    if (/\.woff(?!2)/.test(faceCss)) errors.push("face.css: only woff2 may be shipped");
    const fontFile = faceCss.match(/url\(["']?([^"')]+)["']?\)/);
    if (!fontFile) {
      errors.push("face.css: no local font file referenced");
    } else {
      await access(path.resolve(path.join(root, "web/assets/fonts/ma-shan-zheng"), fontFile[1]));
    }
    await access(path.join(root, "web/assets/fonts/ma-shan-zheng/LICENSE"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    errors.push("font face.css or licence is missing");
  }

  try {
    const html = await readFile(path.join(root, "web/index.html"), "utf8");
    if (!/<meta\s+name="viewport"/i.test(html)) errors.push("index.html: viewport meta is missing");
    if (!/<html\s+lang="/i.test(html)) errors.push("index.html: html lang is missing");
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) errors.push("index.html: inline script is not allowed");
    if (/\sstyle="/i.test(html)) errors.push("index.html: inline style attribute is not allowed");
    if (/\son[a-z]+\s*=/i.test(html)) errors.push("index.html: inline event handler is not allowed");
    if (/https?:\/\//i.test(html)) {
      errors.push("index.html: external URL is not allowed");
    }
    for (const match of html.matchAll(/\b(?:src|href)="(\/[^"]+)"/g)) {
      const url = match[1];
      if (url.startsWith("/#")) continue;
      const pathname = url.split(/[?#]/)[0];
      try {
        await access(path.join(root, pathname.slice(1)));
        stats.htmlRefs += 1;
      } catch {
        errors.push(`index.html: local asset is missing (${url})`);
      }
    }
    for (const match of html.matchAll(/\b(?:src|href)="((?:https?:)?\/\/[^"]+)"/gi)) {
      errors.push(`index.html: external resource is not allowed (${match[1]})`);
    }
  } catch {
    errors.push("web/index.html is missing");
  }

  for (const relative of JS_FILES) {
    const result = spawnSync(process.execPath, ["--check", path.join(root, relative)], {
      encoding: "utf8"
    });
    if (result.status !== 0) {
      errors.push(`${relative}: JavaScript syntax check failed: ${result.stderr.trim()}`);
    } else {
      stats.jsFiles += 1;
    }
  }

  try {
    const catalog = await loadCatalog(root);
    stats.entries = catalog.entries.length;
    if (catalog.counts.matchesPerRound !== catalog.entries.length - 1) {
      errors.push("catalog: matchesPerRound must equal entries - 1");
    }
  } catch (error) {
    errors.push(`catalog validation failed: ${error.message}`);
  }

  try {
    const licences = await readFile(path.join(root, "web/assets/LICENSES.md"), "utf8");
    if (!/SIL Open Font License/i.test(licences)) errors.push("LICENSES.md: font licence note is missing");
  } catch {
    errors.push("web/assets/LICENSES.md is missing");
  }

  return { errors, warnings, stats };
}

async function main() {
  const { errors, warnings, stats } = await auditProject();
  for (const warning of warnings) console.warn(`WARN ${warning}`);
  if (errors.length) {
    for (const error of errors) console.error(`FAIL ${error}`);
    console.error(`\nPeliarena check failed: ${errors.length} problem(s)`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `Peliarena check OK · ${stats.tokens} tokens · ${stats.cssFiles} CSS files · ` +
      `${stats.htmlRefs} local HTML refs · ${stats.jsFiles} JS modules · ${stats.entries} demo entries`
  );
  console.log("14 token families present; consuming CSS has no undefined vars or raw roles/colors.");
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error("Peliarena check crashed:", error);
    process.exitCode = 1;
  });
}
