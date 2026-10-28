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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LETTERS = "ABCDEFGH";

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

function shapeCatalog(count = 3) {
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

test("committed catalogue is a labelled 8-entry demo with derived counts", async () => {
  const catalog = await loadCatalog(ROOT);

  assert.equal(catalog.mode, "demo");
  assert.equal(catalog.versions.length, 1);
  assert.equal(catalog.entries.length, 8);
  assert.equal(catalog.counts.entries, 8);
  assert.equal(catalog.counts.matchesPerRound, 7);

  for (const entry of catalog.entries) {
    assert.match(entry.name, /^Demo Sample [A-H]$/);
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
    const data = shapeCatalog(3);
    mutate(data);
    expectCatalogError(() => validateCatalogShape(data), pattern);
  }

  const valid = validateCatalogShape(shapeCatalog(3));
  assert.equal(valid.counts.entries, 3);
  assert.equal(valid.counts.matchesPerRound, 2);
  assert.equal(valid.entries[0].provider, null);

  const crossVersion = shapeCatalog(3);
  crossVersion.entries[1].name = crossVersion.entries[0].name;
  const sharedName = validateCatalogShape(crossVersion);
  assert.equal(sharedName.entries[1].name, crossVersion.entries[0].name);
  const meta = buildMeta(sharedName);
  assert.deepEqual(meta.counts, { entries: 2, matchesPerRound: 1 });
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

test("loadCatalog checks the real SVG files and refuses unreferenced artwork", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "peliarena-catalog-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data", "svg"), { recursive: true });

  const data = shapeCatalog(3);
  const writeSvg = () => writeFile(path.join(root, data.entries[0].svgFile), VALID_SVG);
  const writeAllSvg = async () => {
    for (const entry of data.entries) {
      await writeFile(path.join(root, entry.svgFile), VALID_SVG);
    }
  };

  await writeFile(path.join(root, "data", "catalog.json"), JSON.stringify(data));
  await writeAllSvg();

  const loaded = await loadCatalog(root);
  assert.equal(loaded.counts.entries, 3);
  assert.equal(loaded.counts.matchesPerRound, 2);
  for (const entry of loaded.entries) assert.ok(loaded.svgSizes[entry.id] > 0);

  await rm(path.join(root, data.entries[0].svgFile));
  await expectCatalogRejects(() => loadCatalog(root), /missing demo SVG/);

  await writeSvg();
  await writeFile(path.join(root, "data", "svg", "demo-z.svg"), VALID_SVG);
  await expectCatalogRejects(() => loadCatalog(root), /unreferenced demo SVG/);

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
});

test("SVG artwork gets an inline-style CSP without weakening the page CSP", async (t) => {
  const server = await createPeliarenaServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  assert.equal(typeof address, "object");
  const base = `http://127.0.0.1:${address.port}`;

  const [svgResponse, pageResponse] = await Promise.all([
    fetch(`${base}/data/svg/demo-a.svg`),
    fetch(`${base}/`)
  ]);
  assert.equal(svgResponse.status, 200);
  assert.equal(pageResponse.status, 200);

  const svgCsp = svgResponse.headers.get("content-security-policy") ?? "";
  assert.match(svgCsp, /style-src 'unsafe-inline'/, "SVG needs its own animation CSS");
  assert.match(svgCsp, /script-src 'none'/, "SVG must keep scripts blocked");
  assert.match(svgCsp, /default-src 'none'/, "SVG subresources must stay blocked");
  assert.doesNotMatch(svgCsp, /script-src[^;]*'self'/, "SVG must not inherit the page script policy");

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

  const demoAsLive = shapeCatalog(3);
  demoAsLive.mode = "live";
  expectCatalogError(() => validateCatalogShape(demoAsLive), /must be model-generated/);

  const liveAsDemo = structuredClone(liveData);
  liveAsDemo.mode = "demo";
  expectCatalogError(() => validateCatalogShape(liveAsDemo), /clear demo label|must be self-drawn-demo/);
});
