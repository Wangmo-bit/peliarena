/* P1 catalogue gate: the committed demo data is loaded for real, while a
   table of malformed/unsafe variants proves the validator actually rejects
   invented metadata and untrusted SVG. */

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import {
  CatalogError,
  buildMeta,
  loadCatalog,
  validateCatalogShape,
  validateSvg
} from "../server/catalog.mjs";
import { createPeliarenaServer } from "../server/http.mjs";
import { openStore } from "../server/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LETTERS = "ABCDEFGH";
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

const VALID_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" role="img" aria-label="demo rider">
  <style>
    @keyframes spin { to { transform: rotate(360deg); } }
    [data-peli-wheel] { animation: spin 2s linear infinite; }
    @media (prefers-reduced-motion: reduce) {
      [data-peli-wheel] { animation: none; }
    }
  </style>
  <circle data-peli-wheel="1" data-peli-spokes="1" cx="40" cy="55" r="16"></circle>
  <path data-peli-leg="1" d="M40 32 L44 48 L40 58"></path>
  <circle data-peli-rider="1" cx="40" cy="20" r="8"></circle>
</svg>`;

function shapeCatalog(count = 4) {
  const versions = [
    { id: "v1", prompt: "Draw a pelican riding a bicycle.", createdAt: null },
    { id: "v2", prompt: "Draw a pelican riding a bicycle, second take.", createdAt: "2026-10-28T00:00:00.000Z" }
  ];
  const entries = Array.from({ length: count }, (_, index) => {
    const letter = LETTERS[index];
    return {
      id: `demo-${letter.toLowerCase()}`,
      versionId: index % 2 === 0 ? "v1" : "v2",
      name: `Demo Sample ${letter}`,
      kind: "self-drawn-demo",
      provider: null,
      harness: null,
      harnessVersion: null,
      generatedAt: null,
      durationMs: null,
      svgFile: `data/svg/demo-${letter.toLowerCase()}.svg`
    };
  });
  return { mode: "demo", versions, entries };
}

function placeholderCatalog() {
  return {
    mode: "demo",
    versions: [{ id: "v1", prompt: "The current approved prompt.", createdAt: null }],
    entries: Object.entries(DEMO_PLACEHOLDER_NAMES).map(([id, name]) => ({
      id,
      versionId: "v1",
      name,
      kind: "self-drawn-demo",
      provider: null,
      harness: null,
      harnessVersion: null,
      generatedAt: null,
      durationMs: null,
      svgFile: `data/svg/${id}.svg`
    }))
  };
}

function expectCatalogError(fn, pattern) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof CatalogError, `expected CatalogError, got ${error?.name}`);
    assert.match(error.message, pattern);
    return true;
  });
}

async function expectCatalogRejects(fn, pattern) {
  await assert.rejects(fn, (error) => {
    assert.ok(error instanceof CatalogError, `expected CatalogError, got ${error?.name}`);
    assert.match(error.message, pattern);
    return true;
  });
}

function liveCatalog({ config } = {}) {
  const data = {
    mode: "live",
    versions: [{ id: "v1", prompt: "A real prompt" }],
    entries: [
      {
        id: "model-a",
        versionId: "v1",
        name: "Real Model A",
        kind: "model-generated",
        svgFile: "data/svg/model-a.svg"
      },
      {
        id: "model-b",
        versionId: "v1",
        name: "Real Model B",
        kind: "model-generated",
        svgFile: "data/svg/model-b.svg"
      }
    ]
  };
  if (config !== undefined) data.config = config;
  return data;
}

test("committed catalogue is a labelled 8-entry demo with derived counts", async () => {
  const catalog = await loadCatalog(ROOT);

  assert.equal(catalog.mode, "demo");
  assert.equal(catalog.versions.length, 1);
  assert.equal(catalog.entries.length, 8);
  assert.equal(catalog.counts.entries, 8);
  assert.equal(catalog.counts.matchesPerRound, 7);

  assert.deepEqual(
    Object.fromEntries(catalog.entries.map((entry) => [entry.id, entry.name])),
    DEMO_PLACEHOLDER_NAMES,
    "every stable id must keep its exact approved internal placeholder name"
  );
  assert.equal(new Set(catalog.entries.map((entry) => entry.name)).size, 8);

  for (const entry of catalog.entries) {
    assert.equal(entry.name, DEMO_PLACEHOLDER_NAMES[entry.id]);
    assert.equal(entry.kind, "self-drawn-demo");
    assert.equal(entry.provider, null);
    assert.equal(entry.harness, null);
    assert.equal(entry.harnessVersion, null);
    assert.equal(entry.generatedAt, null);
    assert.equal(entry.durationMs, null);
    assert.match(entry.svgFile, /^data\/svg\/demo-[a-h]\.svg$/);
    assert.ok(catalog.svgSizes[entry.id] > 0, `${entry.id} should report real SVG bytes`);
    assert.ok(Object.isFrozen(entry));
  }
  assert.ok(Object.isFrozen(catalog.entries));
  assert.ok(Object.isFrozen(catalog.counts));

  const meta = buildMeta(catalog);
  assert.equal(meta.mode, "demo");
  assert.deepEqual(meta.counts, { entries: 8, matchesPerRound: 7 });
  assert.equal(meta.versions[0].prompt, catalog.versions[0].prompt);
  assert.equal(meta.config.contactEmail, null);
  assert.equal(meta.config.banner, null);
  assert.equal(meta.config.music.status, "ready");
  assert.equal(meta.config.music.enabled, false);
  assert.equal(meta.config.music.license, "CC0");

  const publicText = JSON.stringify(meta);
  for (const entry of catalog.entries) {
    assert.ok(!publicText.includes(entry.id), `meta must not expose stable id ${entry.id}`);
    assert.ok(!publicText.includes(entry.name), `meta must not expose entry name ${entry.name}`);
  }
});

test("catalogue shape rejects invented, duplicate and malformed metadata", () => {
  const cases = [
    ["unknown mode", (data) => { data.mode = "production"; }, /mode must be demo or live/],
    ["empty versions", (data) => { data.versions = []; }, /versions must be a non-empty array/],
    ["too few entries", (data) => { data.entries = data.entries.slice(0, 1); }, /at least two/],
    ["duplicate version id", (data) => { data.versions.push({ ...data.versions[0] }); }, /duplicate version id/],
    ["invalid version id", (data) => { data.versions[0].id = "V1"; }, /id is invalid/],
    ["blank prompt", (data) => { data.versions[0].prompt = "   "; }, /prompt must be a non-empty string/],
    ["bad version date", (data) => { data.versions[0].createdAt = "not-a-date"; }, /ISO date string/],
    ["duplicate entry id", (data) => { data.entries[1].id = data.entries[0].id; }, /duplicate entry id/],
    ["duplicate entry name in a version", (data) => { data.entries[2].name = data.entries[0].name; }, /duplicate entry name/],
    ["duplicate SVG file", (data) => { data.entries[1].svgFile = data.entries[0].svgFile; }, /duplicate svg file/],
    ["non-demo entry name", (data) => { data.entries[0].name = "Real Model A"; }, /clear demo label/],
    ["placeholder name on the wrong stable id", (data) => { data.entries[0].name = "Claude 3.7 Sonnet"; }, /clear demo label/],
    ["unapproved model-style demo name", (data) => { data.entries[0].name = "GPT-5"; }, /clear demo label/],
    ["approved placeholder on an unlisted demo id", (data) => { data.entries[0].id = "demo-z"; data.entries[0].name = "GPT-4.1"; }, /clear demo label/],
    ["non-demo kind", (data) => { data.entries[0].kind = "model-output"; }, /self-drawn-demo/],
    ["unknown version", (data) => { data.entries[0].versionId = "v9"; }, /does not reference a version/],
    ["invented provider", (data) => { data.entries[0].provider = "OpenAI"; }, /provider=null/],
    ["invented harness", (data) => { data.entries[0].harness = "harness"; }, /harness=null/],
    ["invented harness version", (data) => { data.entries[0].harnessVersion = "1.0"; }, /harnessVersion=null/],
    ["invented generation date", (data) => { data.entries[0].generatedAt = "2026-10-28"; }, /generatedAt=null/],
    ["invented duration", (data) => { data.entries[0].durationMs = 1200; }, /durationMs=null/],
    ["path traversal SVG", (data) => { data.entries[0].svgFile = "data/svg/../demo-a.svg"; }, /svgFile is invalid/],
    ["absolute SVG path", (data) => { data.entries[0].svgFile = "/data/svg/demo-a.svg"; }, /svgFile is invalid/],
    ["HTML instead of SVG", (data) => { data.entries[0].svgFile = "data/svg/demo-a.png"; }, /svgFile is invalid/]
  ];

  for (const [label, mutate, pattern] of cases) {
    const data = shapeCatalog(4);
    mutate(data);
    expectCatalogError(() => validateCatalogShape(data), pattern);
  }

  const valid = validateCatalogShape(shapeCatalog(4));
  assert.equal(valid.counts.entries, 4);
  assert.equal(valid.counts.matchesPerRound, 3);
  assert.equal(valid.entries[0].provider, null);

  const crossVersion = shapeCatalog(4);
  crossVersion.entries[1].name = crossVersion.entries[0].name;
  const sharedName = validateCatalogShape(crossVersion);
  assert.equal(sharedName.entries[1].name, crossVersion.entries[0].name);
  const meta = buildMeta(sharedName);
  assert.deepEqual(meta.counts, { entries: 2, matchesPerRound: 1 });
});

test("demo placeholder names are restricted to the approved id-to-model pairs", () => {
  const accepted = validateCatalogShape(placeholderCatalog());
  assert.equal(accepted.counts.entries, 8);
  assert.deepEqual(
    Object.fromEntries(accepted.entries.map((entry) => [entry.id, entry.name])),
    DEMO_PLACEHOLDER_NAMES
  );
  for (const entry of accepted.entries) {
    assert.equal(entry.kind, "self-drawn-demo");
    assert.equal(entry.provider, null);
    assert.equal(entry.harness, null);
    assert.equal(entry.harnessVersion, null);
    assert.equal(entry.generatedAt, null);
    assert.equal(entry.durationMs, null);
  }

  const wrongPairs = [
    ["demo-a", "Claude 3.7 Sonnet"],
    ["demo-b", "GPT-4.1"],
    ["demo-c", "Gemini 3 Pro"],
    ["demo-d", "DeepSeek R2"],
    ["demo-e", "Qwen 4"],
    ["demo-f", "Kimi K3"],
    ["demo-g", "GLM-5"],
    ["demo-h", "Grok 4"]
  ];
  for (const [id, name] of wrongPairs) {
    const data = placeholderCatalog();
    data.entries.find((entry) => entry.id === id).name = name;
    expectCatalogError(() => validateCatalogShape(data), /clear demo label/);
  }

  const unlistedId = placeholderCatalog();
  unlistedId.entries[0].id = "demo-z";
  expectCatalogError(() => validateCatalogShape(unlistedId), /clear demo label/);

  for (const name of ["gpt-4.1", " GPT-4.1", "GPT-4.1 ", "GPT‑4.1"]) {
    const data = placeholderCatalog();
    data.entries[0].name = name;
    expectCatalogError(() => validateCatalogShape(data), /clear demo label/);
  }

  for (const [field, value] of [
    ["provider", "OpenAI"],
    ["harness", "internal-harness"],
    ["harnessVersion", "1.0"],
    ["generatedAt", "2026-10-29"],
    ["durationMs", 1200]
  ]) {
    const data = placeholderCatalog();
    data.entries[0][field] = value;
    expectCatalogError(() => validateCatalogShape(data), new RegExp(`${field}=null`));
  }

  const wrongKind = placeholderCatalog();
  wrongKind.entries[0].kind = "model-generated";
  expectCatalogError(() => validateCatalogShape(wrongKind), /self-drawn-demo/);

  const live = liveCatalog();
  live.entries[0].name = "GPT-4.1";
  live.entries[0].provider = "OpenAI";
  live.entries[0].harness = "Harness";
  live.entries[0].harnessVersion = "1.0";
  live.entries[0].generatedAt = "2026-10-29T00:00:00.000Z";
  live.entries[0].durationMs = 9000;
  const liveShape = validateCatalogShape(live);
  assert.equal(liveShape.entries[0].name, "GPT-4.1");
  assert.equal(liveShape.entries[0].provider, "OpenAI");
  assert.equal(liveShape.entries[0].durationMs, 9000);
});

test("every published catalogue version needs at least two entries", () => {
  const underfilled = shapeCatalog(4);
  underfilled.entries = underfilled.entries.filter(
    (entry) => entry.versionId === "v1" || entry.id === "demo-b"
  );
  expectCatalogError(
    () => validateCatalogShape(underfilled),
    /version v2 must have at least two entries/
  );

  const emptyVersion = shapeCatalog(4);
  emptyVersion.entries = emptyVersion.entries.filter((entry) => entry.versionId === "v1");
  expectCatalogError(
    () => validateCatalogShape(emptyVersion),
    /version v2 must have at least two entries/
  );
});

test("live optional metadata normalizes absent fields but keeps zero and rejects bad values", () => {
  const shape = validateCatalogShape(liveCatalog());
  for (const entry of shape.entries) {
    assert.equal(entry.provider, null);
    assert.equal(entry.harness, null);
    assert.equal(entry.harnessVersion, null);
    assert.equal(entry.generatedAt, null);
    assert.equal(entry.durationMs, null);
  }
  assert.equal(shape.versions[0].createdAt, null);

  const withZero = liveCatalog();
  withZero.entries[0].durationMs = 0;
  withZero.entries[0].generatedAt = "2026-10-28T12:00:00.000Z";
  const zero = validateCatalogShape(withZero);
  assert.equal(zero.entries[0].durationMs, 0);
  assert.equal(zero.entries[0].generatedAt, "2026-10-28T12:00:00.000Z");

  const extended = liveCatalog();
  extended.versions[0].createdAt = "2026-10-28T12:00:00.123456789+0800";
  extended.entries[0].generatedAt = "2026-10-28T12:00:00.123456Z";
  extended.entries[1].generatedAt = "2026-10-28T12:00:00.123456+08:00";
  const extendedShape = validateCatalogShape(extended);
  assert.equal(
    extendedShape.versions[0].createdAt,
    "2026-10-28T12:00:00.123456789+0800",
    "valid compact offsets and nanosecond fractions must be preserved verbatim"
  );
  assert.equal(
    extendedShape.entries[0].generatedAt,
    "2026-10-28T12:00:00.123456Z"
  );
  assert.equal(
    extendedShape.entries[1].generatedAt,
    "2026-10-28T12:00:00.123456+08:00"
  );

  const demo = shapeCatalog(4);
  for (const entry of demo.entries) {
    delete entry.provider;
    delete entry.harness;
    delete entry.harnessVersion;
    delete entry.generatedAt;
    delete entry.durationMs;
  }
  const demoNames = validateCatalogShape(demo);
  assert.ok(demoNames.entries.every((entry) => entry.provider === null && entry.durationMs === null));

  const invalid = [
    ["string duration", (data) => { data.entries[0].durationMs = "0"; }, /durationMs must be/],
    ["negative duration", (data) => { data.entries[0].durationMs = -1; }, /durationMs must be/],
    ["fractional duration", (data) => { data.entries[0].durationMs = 1.5; }, /durationMs must be/],
    ["numeric date", (data) => { data.entries[0].generatedAt = 0; }, /ISO date string/],
    ["non-date string", (data) => { data.entries[0].generatedAt = "0"; }, /ISO date string/],
    ["impossible date", (data) => { data.entries[0].generatedAt = "2026-02-30"; }, /ISO date string/],
    [
      "too many fractional digits",
      (data) => { data.entries[0].generatedAt = "2026-10-28T12:00:00.1234567890Z"; },
      /ISO date string/
    ],
    [
      "offset hour out of range",
      (data) => { data.entries[0].generatedAt = "2026-10-28T12:00:00+2400"; },
      /ISO date string/
    ],
    [
      "offset minute out of range",
      (data) => { data.entries[0].generatedAt = "2026-10-28T12:00:00+0860"; },
      /ISO date string/
    ],
    [
      "offset hour out of range with colon",
      (data) => { data.entries[0].generatedAt = "2026-10-28T12:00:00+25:00"; },
      /ISO date string/
    ],
    [
      "incomplete offset",
      (data) => { data.entries[0].generatedAt = "2026-10-28T12:00:00+08"; },
      /ISO date string/
    ],
    ["bad version date", (data) => { data.versions[0].createdAt = "2026-13-01"; }, /ISO date string/],
    ["numeric provider", (data) => { data.entries[0].provider = 7; }, /string or null/],
    ["boolean harness", (data) => { data.entries[0].harness = false; }, /string or null/]
  ];
  for (const [label, mutate, pattern] of invalid) {
    const data = liveCatalog();
    mutate(data);
    expectCatalogError(() => validateCatalogShape(data), pattern);
  }
});

test("music config keeps built-in attribution only for an omitted item", () => {
  const omitted = buildMeta(validateCatalogShape(liveCatalog()));
  assert.equal(omitted.config.music.status, "ready");
  assert.equal(omitted.config.music.src, "/web/assets/audio/wacky-wobblings.ogg");
  assert.equal(omitted.config.music.artist, "Fupi");
  assert.equal(omitted.config.music.title, "Wacky Wobblings");
  assert.equal(omitted.config.music.license, "CC0");
  assert.equal(omitted.config.music.source, "https://opengameart.org/content/wacky-wobblings");

  const nullMusic = liveCatalog({ config: { music: null } });
  const nullMeta = buildMeta(validateCatalogShape(nullMusic));
  assert.equal(nullMeta.config.music.artist, "Fupi");

  const emptyMusic = liveCatalog({ config: { music: {} } });
  const empty = buildMeta(validateCatalogShape(emptyMusic));
  assert.equal(empty.config.music.status, "planned");
  assert.equal(empty.config.music.src, null);
  assert.equal(empty.config.music.title, null);

  const missingStatus = liveCatalog({
    config: { music: { src: "/web/assets/audio/custom.ogg" } }
  });
  const planned = buildMeta(validateCatalogShape(missingStatus));
  assert.equal(planned.config.music.status, "planned");
  assert.equal(planned.config.music.src, "/web/assets/audio/custom.ogg");

  const emptySrc = liveCatalog({ config: { music: { status: "ready", src: "" } } });
  const emptySrcMeta = buildMeta(validateCatalogShape(emptySrc));
  assert.equal(emptySrcMeta.config.music.src, null);

  const custom = liveCatalog({
    config: {
      music: {
        status: "ready",
        src: "/web/assets/audio/custom.ogg",
        source: "https://example.test/licence"
      }
    }
  });
  const customMeta = buildMeta(validateCatalogShape(custom));
  assert.equal(customMeta.config.music.src, "/web/assets/audio/custom.ogg");
  assert.equal(customMeta.config.music.title, null);
  assert.equal(customMeta.config.music.artist, null);
  assert.equal(customMeta.config.music.license, null);
  assert.equal(customMeta.config.music.source, "https://example.test/licence");

  const sameTrack = liveCatalog({
    config: {
      music: { status: "ready", src: "/web/assets/audio/wacky-wobblings.ogg" }
    }
  });
  const sameTrackMeta = buildMeta(validateCatalogShape(sameTrack));
  assert.equal(sameTrackMeta.config.music.artist, null, "a custom item must not borrow Fupi");
  assert.equal(sameTrackMeta.config.music.title, null);
  assert.equal(sameTrackMeta.config.music.license, null);

  for (const src of [
    "https://example.test/audio.ogg",
    "http://example.test/audio.ogg",
    "//example.test/audio.ogg",
    "web/assets/audio/custom.ogg",
    String.raw`\example.test\audio.ogg`,
    String.raw`/web/assets/audio\custom.ogg`,
    "javascript:alert(1)"
  ]) {
    const data = liveCatalog({ config: { music: { status: "ready", src } } });
    expectCatalogError(() => validateCatalogShape(data), /site-absolute path/);
  }

  const badType = liveCatalog({ config: { music: { status: "ready", src: 7 } } });
  expectCatalogError(() => validateCatalogShape(badType), /string or null/);
});

test("catalogue rejects SVGs with scripts, external refs or a fake canvas", () => {
  const invalid = [
    ["script element", VALID_SVG.replace("</svg>", "<script>alert(1)</script></svg>"), /must not contain script/],
    ["foreignObject", VALID_SVG.replace("</svg>", "<foreignObject></foreignObject></svg>"), /foreignObject/],
    ["image element", VALID_SVG.replace("</svg>", '<image href="x.png"></image></svg>'), /external content/],
    ["iframe element", VALID_SVG.replace("</svg>", '<iframe src="x"></iframe></svg>'), /external content/],
    ["event handler", VALID_SVG.replace("<svg ", '<svg onload="alert(1)" '), /event handlers/],
    ["src attribute", VALID_SVG.replace("<svg ", '<svg src="x.svg" '), /external sources/],
    ["external href", VALID_SVG.replace("</svg>", '<use href="https://example.com/x.svg"></use></svg>'), /internal fragment/],
    ["external url()", VALID_SVG.replace("</svg>", "<rect fill=\"url(https://example.com/x)\"></rect></svg>"), /external resources/],
    ["CSS import", VALID_SVG.replace("</style>", '@import "https://example.com/x.css";</style>'), /import external CSS/],
    ["embedded font", VALID_SVG.replace("</style>", "@font-face { font-family: x; }</style>"), /embed external fonts/],
    [
      "full-canvas background",
      VALID_SVG.replace("</svg>", '<rect x="0" y="0" width="120" height="80" fill="#fff"></rect></svg>'),
      /full-canvas background/
    ],
    ["missing namespace", VALID_SVG.replace(' xmlns="http://www.w3.org/2000/svg"', ""), /namespace/],
    ["missing viewBox", VALID_SVG.replace(' viewBox="0 0 120 80"', ""), /viewBox is missing/],
    ["bad viewBox", VALID_SVG.replace('viewBox="0 0 120 80"', 'viewBox="0 0 nope 80"'), /four numbers/],
    ["zero-size viewBox", VALID_SVG.replace('viewBox="0 0 120 80"', 'viewBox="0 0 0 80"'), /positive size/],
    ["no animation", VALID_SVG.replace("@keyframes spin { to { transform: rotate(360deg); } }", ""), /CSS or native SVG animation/],
    [
      "no reduced motion",
      VALID_SVG.replace("prefers-reduced-motion: reduce", "min-width: 999px"),
      /prefers-reduced-motion/
    ],
    [
      "no wheel marker",
      VALID_SVG.replaceAll("data-peli-wheel", "data-wheel").replaceAll("data-peli-spokes", "data-spokes"),
      /rotating wheel/
    ],
    ["no leg marker", VALID_SVG.replaceAll("data-peli-leg", "data-leg"), /animated legs/],
    ["empty text", "", /is empty/],
    ["oversized text", `<svg>${" ".repeat(200_001)}</svg>`, /larger than/]
  ];

  for (const [label, text, pattern] of invalid) {
    expectCatalogError(() => validateSvg(text, label, { demo: true }), pattern);
  }

  const checked = validateSvg(VALID_SVG, "valid-demo.svg", { demo: true });
  assert.deepEqual(checked.viewBox, { x: 0, y: 0, width: 120, height: 80 });
  assert.equal(checked.bytes, Buffer.byteLength(VALID_SVG, "utf8"));

  const live = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
    <style>@media (prefers-reduced-motion: reduce) { * { animation: none; } }</style>
    <circle cx="40" cy="55" r="16"><animate attributeName="r" values="16;18;16" dur="1s" repeatCount="indefinite"/></circle>
  </svg>`;
  assert.doesNotThrow(() => validateSvg(live, "live.svg"));
});

test("SVG XML gate accepts real prologs and rejects disguised references and backgrounds", () => {
  const prologDemo = `\uFEFF<?xml version="1.0" encoding="UTF-8"?>
<!-- this comment must not satisfy any marker or animation check -->
<!DOCTYPE svg>
<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink'
     viewBox='0 0 120 80' style='background: transparent'>
  <style><![CDATA[
    @keyframes spin { to { transform: rotate(360deg); } }
    [data-peli-wheel] { animation: spin 2s linear infinite; }
    @media (prefers-reduced-motion: reduce) { * { animation: none; } }
  ]]></style>
  <rect width='100%' height='100%' fill='none'/>
  <circle data-peli-wheel='1' data-peli-spokes='1' cx='40' cy='55' r='16'/>
  <path id='leg' data-peli-leg='1' d='M40 32 L44 48 L40 58'/>
  <use xlink:href='#leg'/>
</svg>`;
  const checked = validateSvg(prologDemo, "prolog-demo.svg", { demo: true });
  assert.equal(checked.bytes, Buffer.byteLength(prologDemo, "utf8"));
  assert.deepEqual(checked.viewBox, { x: 0, y: 0, width: 120, height: 80 });

  const transparentCanvas = VALID_SVG
    .replace("<svg ", '<svg style="background: transparent" ')
    .replace("</svg>", '<rect width="100%" height="100%" fill="none"></rect></svg>');
  assert.doesNotThrow(() => validateSvg(transparentCanvas, "transparent.svg", { demo: true }));

  const withTail = (tail) => VALID_SVG.replace("</svg>", `${tail}</svg>`);
  const xlinkRoot = VALID_SVG.replace(
    "<svg ",
    '<svg xmlns:xlink="http://www.w3.org/1999/xlink" '
  );
  const invalid = [
    [
      "external SYSTEM DTD",
      `<!DOCTYPE svg SYSTEM "https://example.test/svg.dtd">${VALID_SVG}`,
      /external DTD or internal subset/
    ],
    [
      "external PUBLIC DTD",
      `<!DOCTYPE svg PUBLIC "-//Example//EN" "https://example.test/svg.dtd">${VALID_SVG}`,
      /external DTD or internal subset/
    ],
    [
      "internal subset",
      `<!DOCTYPE svg [<!ELEMENT svg ANY>]>${VALID_SVG}`,
      /external DTD or internal subset/
    ],
    [
      "entity declaration",
      `<!DOCTYPE svg [<!ENTITY x "y">]>${VALID_SVG}`,
      /declare entities/
    ],
    [
      "unquoted attribute",
      VALID_SVG.replace('viewBox="0 0 120 80"', "viewBox=0 0 120 80"),
      /not valid XML/
    ],
    [
      "commented fake animation",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
        <style>/* @keyframes spin { to { opacity: .2 } }
          [data-peli-wheel] { animation: spin 2s infinite; } */
          @media (prefers-reduced-motion: reduce) { * { animation: none; } }
        </style>
        <circle data-peli-wheel="1" data-peli-spokes="1" cx="4" cy="5" r="2"/>
        <path data-peli-leg="1" d="M0 0"/>
      </svg>`,
      /CSS or native SVG animation/
    ],
    [
      "commented fake reduced motion",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
        <style>@keyframes spin { to { opacity: .2 } }
          [data-peli-wheel] { animation: spin 2s infinite; }
          /* @media (prefers-reduced-motion: reduce) { * { animation: none; } } */
        </style>
        <circle data-peli-wheel="1" data-peli-spokes="1" cx="4" cy="5" r="2"/>
        <path data-peli-leg="1" d="M0 0"/>
      </svg>`,
      /prefers-reduced-motion/
    ],
    [
      "commented fake wheel marker",
      VALID_SVG
        .replace('data-peli-wheel="1" data-peli-spokes="1"', "")
        .replace("<circle ", '<!-- data-peli-wheel="1" data-peli-spokes="1" --><circle '),
      /rotating wheel/
    ],
    [
      "animation only inside reduced motion",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
        <style>@keyframes spin { to { opacity: .2 } }
          @media (prefers-reduced-motion: reduce) {
            [data-peli-wheel] { animation: spin 2s infinite; }
          }
        </style>
        <circle data-peli-wheel="1" data-peli-spokes="1" cx="4" cy="5" r="2"/>
        <path data-peli-leg="1" d="M0 0"/>
      </svg>`,
      /CSS or native SVG animation/
    ],
    ["single-quoted external href", withTail("<use href='https://example.test/x.svg'></use>"), /internal fragment/],
    ["double-quoted external href", withTail('<use href="https://example.test/x.svg"></use>'), /internal fragment/],
    [
      "entity-decoded external href",
      withTail('<use href="&#x68;ttps://example.test/x.svg"></use>'),
      /internal fragment/
    ],
    [
      "external xlink href",
      xlinkRoot.replace("</svg>", '<use xlink:href="//example.test/x.svg"></use></svg>'),
      /internal fragment/
    ],
    [
      "SMIL href animation",
      withTail('<animate attributeName="href" to="https://example.test/x.svg"/>'),
      /animate href/
    ],
    [
      "SMIL xlink href animation",
      withTail('<set attributeName="xlink:href" to="#leg"/>'),
      /animate href/
    ],
    [
      "single-quoted CSS url",
      withTail(`<rect fill="url('https://example.test/x.svg')"></rect>`),
      /external resources/
    ],
    [
      "unquoted protocol-relative CSS url",
      withTail('<rect fill="url(//example.test/x.svg)"></rect>'),
      /external resources/
    ],
    [
      "SMIL external values",
      withTail('<animate attributeName="fill" values="red;url(https://example.test/x)"/>'),
      /external resources/
    ],
    [
      "percentage white canvas",
      withTail('<rect width="100%" height="100%" fill="#fff"></rect>'),
      /full-canvas background/
    ],
    [
      "numeric white canvas",
      withTail('<rect width="120" height="80" fill="white"></rect>'),
      /full-canvas background/
    ],
    [
      "default black canvas",
      withTail('<rect width="100%" height="100%"></rect>'),
      /full-canvas background/
    ],
    [
      "root inline background",
      VALID_SVG.replace("<svg ", '<svg style="background: #fff" '),
      /full-canvas background/
    ],
    [
      "root background attribute",
      VALID_SVG.replace("<svg ", '<svg background="#fff" '),
      /full-canvas background/
    ]
  ];

  for (const [label, text, pattern] of invalid) {
    expectCatalogError(() => validateSvg(text, label, { demo: true }), pattern);
  }
});

test("defs/symbol backgrounds and inline !important priority are checked", () => {
  const withTail = (tail) => VALID_SVG.replace("</svg>", `${tail}</svg>`);
  const transparentDefs = withTail(
    '<defs><rect id="bg" width="100%" height="100%" fill="none"></rect></defs>' +
      '<use href="#bg"></use>'
  );
  assert.doesNotThrow(() => validateSvg(transparentDefs, "transparent-defs.svg", { demo: true }));

  const invalid = [
    [
      "referenced defs white background",
      withTail(
        '<defs><rect id="bg" width="100%" height="100%" fill="#fff"></rect></defs>' +
          '<use href="#bg"></use>'
      ),
      /full-canvas background/
    ],
    [
      "referenced symbol white background",
      withTail(
        '<symbol id="bg"><rect width="100%" height="100%" fill="white"></rect></symbol>' +
          '<use href="#bg"></use>'
      ),
      /full-canvas background/
    ],
    [
      "important root background wins over later normal transparent",
      VALID_SVG.replace(
        "<svg ",
        '<svg style="background:#fff!important;background-color:transparent" '
      ),
      /full-canvas background/
    ],
    [
      "important fill wins over later normal none",
      withTail(
        '<rect width="100%" height="100%" style="fill:#fff!important;fill:none"></rect>'
      ),
      /full-canvas background/
    ],
    [
      "important display block wins over later normal none",
      withTail(
        '<rect width="100%" height="100%" fill="#fff" ' +
          'style="display:block!important;display:none"></rect>'
      ),
      /full-canvas background/
    ],
    [
      "important opacity one wins over later normal zero",
      withTail(
        '<rect width="100%" height="100%" fill="#fff" ' +
          'style="opacity:1!important;opacity:0"></rect>'
      ),
      /full-canvas background/
    ]
  ];
  for (const [label, text, pattern] of invalid) {
    expectCatalogError(() => validateSvg(text, label, { demo: true }), pattern);
  }

  const allowed = [
    [
      "important transparent root background",
      VALID_SVG.replace(
        "<svg ",
        '<svg style="background:transparent!important;background-color:#fff" '
      )
    ],
    [
      "important transparent fill",
      withTail(
        '<rect width="100%" height="100%" style="fill:none!important;fill:#fff"></rect>'
      )
    ],
    [
      "important display none",
      withTail(
        '<rect width="100%" height="100%" fill="#fff" ' +
          'style="display:none!important;display:block"></rect>'
      )
    ],
    [
      "important zero opacity",
      withTail(
        '<rect width="100%" height="100%" fill="#fff" ' +
          'style="opacity:0!important;opacity:1"></rect>'
      )
    ]
  ];
  for (const [label, text] of allowed) {
    assert.doesNotThrow(() => validateSvg(text, label, { demo: true }), label);
  }

  const importantReducedMotion = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
    <style>
      @keyframes spin { to { opacity: .2 } }
      [data-peli-wheel] { animation: spin 2s infinite !important; }
      @media (prefers-reduced-motion: reduce) {
        [data-peli-wheel] { animation: none !important; }
      }
    </style>
    <circle data-peli-wheel="1" data-peli-spokes="1" cx="4" cy="5" r="2"/>
    <path data-peli-leg="1" d="M0 0"/>
  </svg>`;
  assert.doesNotThrow(() => validateSvg(importantReducedMotion, "important-motion.svg", {
    demo: true
  }));
});

test("loadCatalog checks the real SVG files and refuses unreferenced artwork", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "peliarena-catalog-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data", "svg"), { recursive: true });

  const data = shapeCatalog(4);
  const writeSvg = () => writeFile(path.join(root, data.entries[0].svgFile), VALID_SVG);
  const writeAllSvg = async () => {
    for (const entry of data.entries) {
      await writeFile(path.join(root, entry.svgFile), VALID_SVG);
    }
  };

  await writeFile(path.join(root, "data", "catalog.json"), JSON.stringify(data));
  await writeAllSvg();

  const loaded = await loadCatalog(root);
  assert.equal(loaded.counts.entries, 4);
  assert.equal(loaded.counts.matchesPerRound, 3);
  for (const entry of loaded.entries) assert.ok(loaded.svgSizes[entry.id] > 0);

  await rm(path.join(root, data.entries[0].svgFile));
  await expectCatalogRejects(() => loadCatalog(root), /missing demo SVG/);

  await writeSvg();
  await writeFile(path.join(root, "data", "svg", "demo-z.svg"), VALID_SVG);
  await expectCatalogRejects(() => loadCatalog(root), /unreferenced demo SVG/);

  await rm(path.join(root, "data", "svg", "demo-z.svg"));
  const underfilled = shapeCatalog(4);
  underfilled.entries = underfilled.entries.filter(
    (entry) => entry.versionId === "v1" || entry.id === "demo-b"
  );
  await writeFile(path.join(root, "data", "catalog.json"), JSON.stringify(underfilled));
  await expectCatalogRejects(
    () => loadCatalog(root),
    /version v2 must have at least two entries/
  );

  await writeFile(path.join(root, "data", "catalog.json"), "{ not json");
  await expectCatalogRejects(() => loadCatalog(root), /not valid JSON/);

  await rm(path.join(root, "data", "catalog.json"));
  await expectCatalogRejects(() => loadCatalog(root), /cannot read data\/catalog\.json/);
});

test("the committed catalogue's SVG files are self-contained animated demos", async () => {
  const catalog = await loadCatalog(ROOT);
  for (const entry of catalog.entries) {
    const text = await readFile(path.join(ROOT, entry.svgFile), "utf8");
    assert.doesNotMatch(text, /<(?:script|foreignObject|iframe|object|embed|image|link|audio|video)\b/i);
    assert.doesNotMatch(text, /\bon[a-z]+\s*=/i);
    assert.doesNotMatch(text, /\b(?:src|href)\s*=\s*"(?!#)[^"]*"/i);
    assert.doesNotMatch(text, /url\(\s*['"]?(?:https?:)?\/\//i);
    assert.doesNotMatch(text, /@import\b/i);
    assert.match(text, /data-peli-(?:wheel|spokes)=/);
    assert.match(text, /data-peli-leg=/);
    assert.match(text, /prefers-reduced-motion\s*:\s*reduce/i);
    assert.match(text, /<animate\b[^>]*\battributeName="d"[^>]*\brepeatCount="indefinite"/i);
    assert.match(text, /data-peli-static-leg="true"/);
    assert.doesNotMatch(text, /@keyframes\s+peliLeg/i, "legs must not rely on CSS d interpolation");
    assert.doesNotMatch(text, /animation\s*:\s*peliLeg/i, "legs must not use CSS d animation");
    assert.match(
      text,
      /\[data-peli-leg\]\{display:\s*none\}/,
      "reduce must hide the SMIL leg"
    );
    assert.match(
      text,
      /\[data-peli-static-leg\]\{display:\s*inline\}/,
      "reduce must show the static replacement leg"
    );
  }

  const demoC = await readFile(path.join(ROOT, "data/svg/demo-c.svg"), "utf8");
  for (const label of [
    "FIG. 03",
    "AVIAN MOBILITY STUDY",
    "r = 66",
    "VECTOR PROTOTYPE",
    "1:1"
  ]) {
    assert.ok(!demoC.includes(label), `demo-c must not show the engineering annotation ${label}`);
  }
  assert.doesNotMatch(demoC, /<text\b/i, "demo-c engineering annotations must be removed");
  assert.match(demoC, /viewBox="0 0 600 440"/);
  assert.match(demoC, /role="img" aria-label="Demo sample C/, "accessible metadata stays");
  assert.equal((demoC.match(/r="66"/g) ?? []).length, 2, "both bicycle wheels must stay");
  assert.match(
    demoC,
    /M165 400H420M165 394v12M420 394v12M479 254h26M479 386h26M499 254v132/,
    "the engineering linework must stay"
  );
  assert.match(demoC, /data-peli-spokes="true"/);
  assert.match(demoC, /<animate\b[^>]*\battributeName="d"[^>]*\brepeatCount="indefinite"/i);
});

test("SVG artwork gets an inline-style CSP without weakening the page CSP", async (t) => {
  /* Inject an isolated in-memory store: starting the server without one would
     open the checkout's .data/peliarena.sqlite, which may be real preview data. */
  const store = openStore({ file: ":memory:" });
  const server = await createPeliarenaServer({ store });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    store.close();
  });

  const address = server.address();
  assert.equal(typeof address, "object");
  const base = `http://127.0.0.1:${address.port}`;

  const catalog = await loadCatalog(ROOT);
  const [pageResponse, ...svgResponses] = await Promise.all([
    fetch(`${base}/`),
    ...catalog.entries.map((entry) => fetch(`${base}/${entry.svgFile}`))
  ]);
  assert.equal(pageResponse.status, 200);
  assert.equal(svgResponses.length, 8, "all eight demo SVGs must be served");
  for (const [index, svgResponse] of svgResponses.entries()) {
    const entry = catalog.entries[index];
    assert.equal(svgResponse.status, 200, entry.svgFile);
    assert.deepEqual(
      Buffer.from(await svgResponse.arrayBuffer()),
      await readFile(path.join(ROOT, entry.svgFile)),
      `${entry.svgFile}: the SVG gate must not rewrite served artwork bytes`
    );

    const svgCsp = svgResponse.headers.get("content-security-policy") ?? "";
    assert.match(svgCsp, /style-src 'unsafe-inline'/, `${entry.svgFile} needs its own animation CSS`);
    assert.match(svgCsp, /script-src 'none'/, `${entry.svgFile} must keep scripts blocked`);
    assert.match(svgCsp, /default-src 'none'/, `${entry.svgFile} subresources must stay blocked`);
    assert.doesNotMatch(
      svgCsp,
      /script-src[^;]*'self'/,
      `${entry.svgFile} must not inherit the page script policy`
    );
  }

  const pageCsp = pageResponse.headers.get("content-security-policy") ?? "";
  assert.match(pageCsp, /style-src 'self'/, "the HTML page must keep the strict style policy");
  assert.doesNotMatch(pageCsp, /'unsafe-inline'/, "the HTML page must not get inline-style permission");
  assert.match(pageCsp, /script-src 'self'/);
});


test("live catalog accepts real metadata and does not require demo SVG markers", () => {
  const liveData = {
    mode: "live",
    versions: [{ id: "v1", prompt: "A real prompt", createdAt: "2026-10-28T00:00:00.000Z" }],
    entries: [
      {
        id: "model-a",
        versionId: "v1",
        name: "Real Model A",
        kind: "model-generated",
        provider: "Vendor",
        harness: "Harness",
        harnessVersion: "1.2.3",
        generatedAt: "2026-10-28T12:00:00.000Z",
        durationMs: 8200,
        svgFile: "data/svg/model-a.svg"
      },
      {
        id: "model-b",
        versionId: "v1",
        name: "Real Model B",
        kind: "model-generated",
        provider: null,
        harness: null,
        harnessVersion: null,
        generatedAt: null,
        durationMs: null,
        svgFile: "data/svg/model-b.svg"
      }
    ],
    config: { contactEmail: null, banner: null, music: null }
  };
  const live = validateCatalogShape(liveData);
  assert.equal(live.mode, "live");
  assert.equal(live.entries[0].provider, "Vendor");
  assert.equal(live.entries[1].provider, null);
  assert.equal(live.entries[1].durationMs, null);
  assert.doesNotThrow(() => validateSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
      <style>@media (prefers-reduced-motion: reduce) { * { animation: none; } }</style>
      <circle cx="5" cy="5" r="2"><animate attributeName="r" values="2;3;2" dur="1s" repeatCount="indefinite"/></circle>
    </svg>`,
    "live.svg"
  ));

  const demoAsLive = shapeCatalog(4);
  demoAsLive.mode = "live";
  expectCatalogError(() => validateCatalogShape(demoAsLive), /must be model-generated/);

  const liveAsDemo = structuredClone(liveData);
  liveAsDemo.mode = "demo";
  expectCatalogError(() => validateCatalogShape(liveAsDemo), /clear demo label|must be self-drawn-demo/);
});
