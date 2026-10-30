/* P1 CSS gate: the production styles must pass, and a matrix of real
   violations must fail through the same audit function. An empty or token-only
   stylesheet is not accepted as evidence. */

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import {
  CSS_FILES,
  JS_FILES,
  ROOT,
  TOKEN_FAMILIES,
  auditCssText,
  auditProject,
  collectTokenDefinitions
} from "../scripts/check.mjs";

const TOKENS_CSS = await readFile(path.join(ROOT, "web/styles/tokens.css"), "utf8");
const TOKENS = collectTokenDefinitions(TOKENS_CSS);

test("project gate passes on the committed P1 tree", async () => {
  const result = await auditProject();
  assert.deepEqual(result.errors, []);
  assert.equal(result.stats.cssFiles, 4);
  assert.equal(result.stats.jsFiles, JS_FILES.length);
  assert.equal(result.stats.entries, 8);
  assert.ok(result.stats.tokens > 50, "expected a populated token source");
  assert.ok(result.stats.htmlRefs >= 10, "expected real local HTML asset references");
});

test("one token source covers the 14 required families", () => {
  const definitions = collectTokenDefinitions(TOKENS_CSS);
  const families = new Set([...TOKENS_CSS.matchAll(/\/\*\s*(\d{1,2})\./g)].map((match) => match[1]));
  assert.equal(families.size, TOKEN_FAMILIES.length);
  for (const [number, prefix] of TOKEN_FAMILIES) {
    assert.ok(families.has(number), `missing numbered family ${number}`);
    assert.ok(
      [...definitions].some((token) => token.startsWith(`--${prefix}-`)),
      `missing --${prefix}-* token`
    );
  }
  assert.deepEqual(auditCssText(TOKENS_CSS, { file: "tokens.css", tokens: definitions, consumer: false }), []);
});

test("consumer CSS consumes tokens and has no undefined variables", async () => {
  for (const relative of CSS_FILES) {
    const css = await readFile(path.join(ROOT, relative), "utf8");
    const consumer = relative !== "web/styles/tokens.css";
    const errors = auditCssText(css, { file: relative, tokens: TOKENS, consumer });
    assert.deepEqual(errors, [], `${relative} should pass the consumer audit`);
  }
});

test("the audit rejects each forbidden raw value and structural escape", () => {
  const violations = [
    ["undefined variable", ".x { color: var(--color-missing); }", /undefined custom property --color-missing/],
    ["hex colour", ".x { color: #123456; }", /raw colour value/],
    ["rgb() colour", ".x { color: rgb(1 2 3); }", /raw colour value/],
    ["named colour", ".x { border-color: white; }", /raw colour value/],
    ["raw font-size", ".x { font-size: 17px; }", /raw font-size/],
    ["raw font-family", ".x { font-family: Arial; }", /raw font-family/],
    ["raw font-weight", ".x { font-weight: 700; }", /font-weight must use a token/],
    ["raw line-height", ".x { line-height: 1.6; }", /line-height must use a token/],
    ["raw letter-spacing", ".x { letter-spacing: 0.1em; }", /letter-spacing must use a token/],
    ["raw border-radius", ".x { border-radius: 9px; }", /raw border-radius/],
    ["raw z-index", ".x { z-index: 3; }", /raw z-index/],
    ["raw shadow", ".x { box-shadow: 0 1px 2px #000; }", /box-shadow must use a token/],
    ["font shorthand with size", ".x { font: 600 1rem/1.4 sans-serif; }", /font shorthand contains a raw size/],
    ["raw transition time", ".x { transition: color 2s; }", /raw motion time/],
    ["raw animation time", ".x { animation: pulse 900ms linear infinite; }", /raw motion time/],
    ["transition: all", ".x { transition: all var(--motion-duration-transition) linear; }", /transition: all/],
    ["!important", ".x { color: var(--color-ink) !important; }", /!important is not allowed/],
    ["@import", '@import "x.css";', /@import is not allowed/],
    [
      "external url()",
      '.x { background-image: url("https://example.com/x.png"); }',
      /external url\(\) is not allowed/
    ],
    ["consumer token declaration", ".x { --local: 1px; }", /custom properties may only be defined/],
    [
      "var() in a media query",
      "@media (min-width: var(--space-md)) { .x { color: var(--color-ink); } }",
      /custom properties are not allowed in media-query/
    ]
  ];

  for (const [label, css, pattern] of violations) {
    const errors = auditCssText(css, { file: label, tokens: TOKENS });
    assert.ok(
      errors.some((error) => pattern.test(error)),
      `${label}: expected ${pattern}, got ${JSON.stringify(errors)}`
    );
  }
});

test("v1.7 keeps the confirmed 1.5s defeat-plus-entry motion budget", () => {
  assert.match(TOKENS_CSS, /--motion-duration-defeat:\s*1100ms/);
  assert.match(TOKENS_CSS, /--motion-duration-entry:\s*400ms/);
});

test("valid token consumption is accepted rather than rejected wholesale", () => {
  const css = `.valid {
    color: var(--color-ink);
    background-color: var(--color-paper-raised);
    border: var(--border-ink) solid var(--color-line-strong);
    border-radius: var(--radius-sketch-sm);
    font-family: var(--font-hand);
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
    line-height: var(--leading-body);
    letter-spacing: var(--tracking-body);
    z-index: var(--z-text);
    box-shadow: var(--shadow-card);
    transition: color var(--motion-duration-feedback) var(--motion-easing-enter);
  }`;
  assert.deepEqual(auditCssText(css, { file: "valid.css", tokens: TOKENS }), []);
});

test("the gate would catch a raw value or undefined variable in the real stylesheet", async () => {
  const relative = "web/styles/components.css";
  const original = await readFile(path.join(ROOT, relative), "utf8");

  const rawColour = auditCssText(original.replace("color: var(--color-ink);", "color: #132c59;"), {
    file: relative,
    tokens: TOKENS
  });
  assert.ok(
    rawColour.some((error) => /raw colour value/.test(error)),
    `injecting a raw colour should fail: ${JSON.stringify(rawColour.slice(0, 3))}`
  );

  const missingVariable = auditCssText(
    original.replace("color: var(--color-ink);", "color: var(--color-not-shipped);"),
    { file: relative, tokens: TOKENS }
  );
  assert.ok(
    missingVariable.some((error) => /undefined custom property --color-not-shipped/.test(error)),
    "injecting an undefined variable should fail"
  );
});

test("shared dialog keeps the approved cool paper frame and centred action", async () => {
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const tokens = TOKENS_CSS;

  assert.match(tokens, /--text-dialog-title:\s*clamp\(1\.6rem, 2\.8vw, 2\.5rem\)/);
  assert.match(tokens, /--size-dialog-action:\s*18rem/);
  assert.match(tokens, /--size-dialog-action-rule:\s*15rem/);
  assert.match(
    components,
    /\.dialog__paper\s*\{[\s\S]*?border:\s*var\(--border-hairline\) solid var\(--color-line-strong\)/
  );
  assert.match(
    components,
    /\.dialog__paper\s*\{[\s\S]*?background-color:\s*var\(--color-paper-raised\)/
  );
  assert.match(components, /\.dialog__title\s*\{[\s\S]*?font-weight:\s*var\(--weight-medium\)/);
  assert.match(components, /\.dialog__tip\s*\{[\s\S]*?background-color:\s*transparent/);
  assert.match(components, /\.dialog__actions\s*\{[\s\S]*?justify-content:\s*center/);
  assert.match(
    components,
    /\.dialog__actions \.btn\s*\{[\s\S]*?width:\s*min\(100%, var\(--size-dialog-action\)\)/
  );
  assert.match(
    components,
    /\.dialog--rules \.dialog__actions \.btn\s*\{[\s\S]*?width:\s*min\(100%, var\(--size-dialog-action-rule\)\)/
  );
  assert.doesNotMatch(html, /\bbtn--wide\b/);
});

test("v1.7 feedback keeps current-only prompt UI, generated icons and a readable mobile board", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");
  const pages = await readFile(path.join(ROOT, "web/styles/pages.css"), "utf8");
  const tokens = TOKENS_CSS;
  const licences = await readFile(path.join(ROOT, "web/assets/LICENSES.md"), "utf8");

  for (const removed of [
    "leaderboard-version",
    "prompt-version",
    "prompt-current",
    "result-version",
    "entry-version",
    "home-meta",
    "footer-demo",
    "loading-demo",
    "leaderboard-note-text",
    "result-note-text"
  ]) {
    assert.doesNotMatch(html, new RegExp(`id="${removed}"`), `${removed} must stay removed from the live UI`);
  }
  assert.doesNotMatch(html, /leaderboard__tools|leaderboard__filter|demo-chip/);
  assert.doesNotMatch(html, /演示/);
  assert.doesNotMatch(html, /prompt-version|prompt-current/);

  const boardStart = html.indexOf('id="view-leaderboard"');
  assert.ok(boardStart > 0);
  const boardTitle = html.indexOf('id="leaderboard-title"', boardStart);
  const boardMeta = html.indexOf('id="leaderboard-meta"', boardStart);
  assert.ok(boardMeta > boardTitle, "real stats/reminder meta must sit below the leaderboard title");

  assert.equal((html.match(/data-action="exit-battle"/g) ?? []).length, 1);
  assert.ok(
    html.indexOf('data-action="exit-battle"') < html.indexOf('id="view-battle"'),
    "battle exit belongs to the shared header, not the battle progress block"
  );
  assert.match(
    components,
    /\.app\[data-view="battle"\] \.battle-exit\s*\{\s*display:\s*inline-flex;/
  );

  const iconNames = ["1", "2", "3", "prompt", "hand", "trophy"];
  let iconBytes = 0;
  for (const name of iconNames) {
    assert.match(html, new RegExp(`/web/assets/hand/feedback-${name}\\.webp`));
    const bytes = await readFile(path.join(ROOT, `web/assets/hand/feedback-${name}.webp`));
    assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
    assert.ok(bytes.length > 10_000, `${name} should be a real rendered icon, not an empty placeholder`);
    iconBytes += bytes.length;
  }
  assert.ok(iconBytes < 200 * 1024, `six icons should stay lightweight, got ${iconBytes} bytes`);
  assert.match(licences, /60c9afe5eb9e1367c9015b210d8cc305b3221d8fad54baa3a09fd0d26587ca3a/);
  for (const name of iconNames) assert.match(licences, new RegExp(`feedback-${name}\\.webp`));
  assert.match(licences, /no CC0 claim/i);
  assert.doesNotMatch(html, /feedback-icon-sheet/);

  const feedbackCss = pages.slice(pages.indexOf("/* v1.7 feedback pass"));
  assert.match(feedbackCss, /\.hero__img\s*\{[\s\S]*?object-fit:\s*contain/);
  assert.doesNotMatch(feedbackCss, /\.hero__img\s*\{[\s\S]*?object-fit:\s*cover/);
  assert.match(feedbackCss, /\.battle__vote-icon\s*\{[\s\S]*?width:\s*var\(--size-feedback-vote\)/);
  assert.match(
    feedbackCss,
    /\.leaderboard__table td:nth-child\(6\)\s*\{[\s\S]*?grid-column:\s*3;\s*\n\s*grid-row:\s*2;/
  );
  assert.match(feedbackCss, /grid-template-columns:\s*2\.5rem 5\.25rem minmax\(0, 1fr\) 2\.75rem/);
  assert.match(
    feedbackCss,
    /\.leaderboard__mobile-stats\s*\{[\s\S]*?font-size:\s*var\(--text-md\)/
  );
  assert.match(
    feedbackCss,
    /\.leaderboard__mobile-stats \.leaderboard__wins,[\s\S]*?\.leaderboard__losses\s*\{[\s\S]*?font-size:\s*var\(--text-md\)/
  );

  assert.match(tokens, /--size-feedback-vote:\s*2\.5rem/);
  assert.match(
    components,
    /\.music-toggle\[aria-pressed="true"\] \.music-toggle__knob\s*\{[\s\S]*?translateX\(\s*calc\(\s*var\(--size-toggle-width\) - var\(--size-toggle-knob\)/
  );
  assert.doesNotMatch(components, /--size-icon-lg\) - var\(--size-icon-sm\) - var\(--space-xs\)/);
  assert.match(components, /\.music-toggle\s*\{[\s\S]*?min-height:\s*var\(--size-touch\)/);
  assert.doesNotMatch(
    feedbackCss,
    /\.app\[data-view="battle"\] \.music-toggle \.icon\s*\{[\s\S]*?display:\s*none/
  );
});

/* ------------------------------------------------------------------------- */
/* v1.8 second-round feedback: brand mark, toggle, dialogs, rule 4, share.    */
/* ------------------------------------------------------------------------- */

function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  return match ? match[1] : "";
}

async function readPng(relative) {
  const bytes = await readFile(path.join(ROOT, relative));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${relative} is not a PNG`);
  return PNG.sync.read(bytes);
}

function alphaAt(png, x, y) {
  return png.data[(png.width * y + x) * 4 + 3];
}

function alphaBox(png) {
  let left = png.width;
  let top = png.height;
  let right = -1;
  let bottom = -1;
  let opaque = 0;
  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      if (alphaAt(png, x, y) > 8) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
        opaque += 1;
      }
    }
  }
  assert.ok(opaque > 0, "expected visible pixels in the transparent asset");
  return { left, top, right, bottom, width: right - left + 1, height: bottom - top + 1, opaque };
}

async function readWebp(relative) {
  const bytes = await readFile(path.join(ROOT, relative));
  assert.equal(bytes.subarray(0, 4).toString(), "RIFF", `${relative} is not a RIFF file`);
  assert.equal(bytes.subarray(8, 12).toString(), "WEBP", `${relative} is not a WebP`);
  let offset = 12;
  let width = 0;
  let height = 0;
  let alpha = false;
  while (offset + 8 <= bytes.length) {
    const fourcc = bytes.subarray(offset, offset + 4).toString("latin1");
    const size = bytes.readUInt32LE(offset + 4);
    const payload = bytes.subarray(offset + 8, offset + 8 + size);
    if (fourcc === "VP8X") {
      alpha = Boolean(payload[0] & 0x10) || alpha;
      width = 1 + payload.readUIntLE(4, 3);
      height = 1 + payload.readUIntLE(7, 3);
    }
    if (fourcc === "VP8L" && payload.length >= 5) {
      const bits = payload.readUInt32LE(1);
      width = 1 + (bits & 0x3fff);
      height = 1 + ((bits >>> 14) & 0x3fff);
      alpha = Boolean((bits >>> 28) & 1) || alpha;
    }
    if (fourcc === "ALPH") alpha = true;
    offset += 8 + size + (size & 1);
  }
  assert.ok(width > 0 && height > 0, `${relative} has no decodable canvas size`);
  return { bytes, width, height, alpha };
}

test("v1.8 favicon is the complete transparent pelican mark and the footer uses it unclipped", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");
  const licences = await readFile(path.join(ROOT, "web/assets/LICENSES.md"), "utf8");

  assert.match(
    html,
    /<link rel="icon" href="\/web\/assets\/hand\/favicon\.png\?v=feedmark-v18" type="image\/png" sizes="64x64">/
  );
  assert.doesNotMatch(html, /<link rel="icon"[^>]*logo\.webp/);
  assert.match(html, /<a class="brand"[^>]*>\s*<img class="brand__logo" src="\/web\/assets\/hand\/logo\.webp"/);

  const mark = await readPng("web/assets/hand/brand-mark.png");
  const favicon = await readPng("web/assets/hand/favicon.png");
  assert.deepEqual([mark.width, mark.height], [236, 124]);
  assert.deepEqual([favicon.width, favicon.height], [64, 64]);
  for (const [name, png] of [["mark", mark], ["favicon", favicon]]) {
    assert.equal(alphaAt(png, 0, 0), 0, `${name} background should be transparent`);
    assert.equal(alphaAt(png, png.width - 1, png.height - 1), 0, `${name} background should be transparent`);
  }

  const markBox = alphaBox(mark);
  assert.ok(markBox.width > 220 && markBox.height > 110, "brand-mark.png should keep the complete mark");
  const faviconBox = alphaBox(favicon);
  assert.ok(faviconBox.width >= 54, `favicon mark should fill the icon width, got ${faviconBox.width}`);
  assert.ok(faviconBox.height >= 26, `favicon mark should stay legible, got ${faviconBox.height}`);
  assert.ok(Math.abs(faviconBox.left - (favicon.width - faviconBox.right - 1)) <= 1, "favicon mark must be centred");

  const pelican = ruleBody(components, ".pelican-mark");
  assert.match(pelican, /background-image:\s*url\("\/web\/assets\/hand\/brand-mark\.png"\)/);
  assert.match(pelican, /background-size:\s*contain/);
  assert.match(pelican, /background-position:\s*center/);
  assert.match(pelican, /width:\s*var\(--size-brand-mark-width\)/);
  assert.match(pelican, /height:\s*var\(--size-brand-mark-height\)/);
  assert.doesNotMatch(components, /background-position:\s*right center/);
  assert.doesNotMatch(components, /background-size:\s*auto 100%/);

  assert.match(licences, /brand-mark\.png/);
  assert.match(licences, /favicon\.png/);
  assert.match(licences, /feedback-4\.png/);
  assert.match(licences, /88300a63ad5e98405b50277681ed4e31a5518c593121ff0697648686cb807206/);
  assert.match(licences, /a9a1de1f651480b9e85f6912edcf34b9126c0ecb5771f818f8ea5b77d1e96577/);
  assert.match(licences, /7fbfa9ef293328d7d8b3e6112f315615a1ed88f26c8b076cd25c4fdfc2906205/);
});

test("v1.8 music toggle centres and fills the track while keeping the real two-state control", async () => {
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");
  const tokens = TOKENS_CSS;
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");

  assert.match(
    tokens,
    /--size-toggle-inset:\s*calc\(\s*\(var\(--size-toggle-height\) - var\(--size-toggle-knob\) - \(2 \* var\(--border-hairline\)\)\) \/ 2\s*\)/
  );
  const knob = ruleBody(components, ".music-toggle__knob");
  assert.match(knob, /top:\s*50%/);
  assert.match(knob, /transform:\s*translateY\(-50%\)/);
  assert.doesNotMatch(knob, /top:\s*var\(--size-toggle-inset\)/);

  const on = ruleBody(components, '.music-toggle[aria-pressed="true"] .music-toggle__knob');
  assert.match(on, /translateX\(/);
  assert.match(on, /translateY\(-50%\)/);
  assert.match(on, /background-color:\s*var\(--color-on-blue\)/);

  assert.match(ruleBody(components, ".music-toggle"), /min-height:\s*var\(--size-touch\)/);
  assert.match(components, /\.music-toggle\[aria-pressed="true"\] \.music-toggle__track/);
  assert.match(components, /\.music-toggle\[aria-pressed="true"\]\s*\{[\s\S]*?color:\s*var\(--color-blue\)/);
  assert.match(html, /id="music-toggle"[^>]*aria-pressed="false"/);
  assert.match(html, /class="music-toggle__track"[^>]*><span class="music-toggle__knob"><\/span>/);

  const reduced = components.slice(components.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reduced, /\.music-toggle__knob/);
  assert.match(reduced, /transition:\s*none/);
});

test("v1.10 four dialogs expose exactly one real paper edge with no inner outline", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");
  const base = await readFile(path.join(ROOT, "web/styles/base.css"), "utf8");

  assert.equal((html.match(/<dialog\b/g) ?? []).length, 4);
  for (const id of ["rules-dialog", "prompt-dialog", "entry-dialog", "contact-dialog"]) {
    const start = html.indexOf(`id="${id}"`);
    assert.ok(start > 0, `${id} is missing`);
    const dialog = html.slice(start, html.indexOf("</dialog>", start));
    assert.match(dialog, /class="dialog__paper/, `${id} must use the shared dialog paper`);
    assert.equal((dialog.match(/class="dialog__close"/g) ?? []).length, 1, `${id} needs one close control`);
    assert.match(dialog, /class="dialog__close"[^>]*data-close-dialog/);
  }
  assert.equal((html.match(/class="dialog__paper(?:\s|")/g) ?? []).length, 4);

  const paper = ruleBody(components, ".dialog__paper");
  assert.match(paper, /border:\s*var\(--border-hairline\) solid var\(--color-line-strong\)/);
  assert.doesNotMatch(paper, /outline/);
  assert.doesNotMatch(paper, /outline-offset/);
  assert.doesNotMatch(components, /outline-offset:\s*calc\(-1 \* var\(--space-xs\)\)/);
  assert.match(paper, /overflow:\s*auto/);
  assert.match(paper, /max-height:\s*calc\(100svh - \(2 \* var\(--size-gutter-phone\)\)\)/);
  assert.match(paper, /background-color:\s*var\(--color-paper-raised\)/);
  assert.doesNotMatch(ruleBody(components, ".dialog__paper--prompt"), /border|outline/);

  const close = ruleBody(components, ".dialog__close");
  assert.match(close, /width:\s*var\(--size-touch\)/);
  assert.match(close, /height:\s*var\(--size-touch\)/);
  assert.doesNotMatch(close, /display:\s*none/);
  assert.match(base, /:focus-visible\s*\{[\s\S]*?outline:\s*var\(--border-focus\) solid var\(--color-focus\)/);

  const contact = html.slice(html.indexOf('id="contact-dialog"'));
  assert.doesNotMatch(contact.slice(0, contact.indexOf("</dialog>")), /dialog__eyebrow/);
  assert.match(contact, /data-i18n="dialog\.contact\.title">联系我们<\/h2>/);
});

test("v1.8 rules add the fourth anonymity rule and keep the first three unchanged", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const licences = await readFile(path.join(ROOT, "web/assets/LICENSES.md"), "utf8");

  assert.match(html, /<h2 class="dialog__title" id="rules-title" data-i18n="rules\.title">PK前，记住四件事<\/h2>/);
  assert.equal((html.match(/class="rule-row"/g) ?? []).length, 4);
  assert.equal((html.match(/data-i18n="rules\.rule4"/g) ?? []).length, 1);
  assert.match(
    html,
    /data-i18n="rules\.rule4">PK过程中不展示模型名称，败者揭晓时展示。<\/span>/
  );
  assert.match(html, /data-i18n="rules\.rule1">选出你觉得画得更好的鹈鹕。<\/span>/);
  assert.match(
    html,
    /data-i18n="rules\.rule2">赢家原位留下，输家揭晓，新选手自动补位。<\/span>/
  );
  assert.match(html, /data-i18n="rules\.rule3a">一轮 <\/span>/);
  assert.match(html, /data-i18n="rules\.rule3b"> 只鹈鹕，共 <\/span>/);
  assert.match(html, /data-i18n="rules\.rule3c"> 次选择。<\/span>/);
  assert.doesNotMatch(html, /data-i18n="rules\.tip"/);
  assert.doesNotMatch(html, /对战中不显示模型名称/);

  assert.match(
    html,
    /<img src="\/web\/assets\/hand\/feedback-4-v19\.webp" width="160" height="160" alt="">/
  );
  assert.match(
    html,
    /<img class="rule-row__icon" src="\/web\/assets\/hand\/feedback-bulb-v19\.webp" width="160" height="160" alt="" aria-hidden="true">/
  );
  assert.doesNotMatch(html, /feedback-4\.png/);
  const four = await readWebp("web/assets/hand/feedback-4-v19.webp");
  assert.deepEqual([four.width, four.height], [160, 160]);
  assert.equal(four.alpha, true);
  assert.match(licences, /feedback-4-v19\.webp/);
  assert.match(licences, /feedback-bulb-v19\.webp/);

  const rulesDialog = html.slice(html.indexOf('id="rules-dialog"'));
  assert.doesNotMatch(rulesDialog.slice(0, rulesDialog.indexOf("</dialog>")), /rules\.tip/);
});

test("v1.8 share page returns home from the header only and cannot collide at phone widths", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");

  assert.equal((html.match(/data-i18n="share\.home"/g) ?? []).length, 1);
  assert.match(html, /<a class="share-home" href="#\/">/);
  assert.ok(
    html.indexOf('class="share-home"') < html.indexOf('id="view-home"'),
    "the home link belongs to the shared header"
  );
  assert.ok(
    html.indexOf('class="share-home"') > html.indexOf('<header class="site-header">'),
    "the home link must sit inside the header"
  );
  assert.doesNotMatch(html, /class="share__actions"/);
  const shareView = html.slice(html.indexOf('id="view-share"'), html.indexOf('id="view-placeholder"'));
  assert.doesNotMatch(shareView, /href="#\/"/);

  assert.match(ruleBody(components, ".share-home"), /display:\s*none/);
  assert.match(
    components,
    /\.app\[data-view="share"\] \.share-home\s*\{\s*display:\s*inline-flex;/
  );
  assert.match(ruleBody(components, ".share-home"), /min-height:\s*var\(--size-touch\)/);
  const shareMedia = components.slice(
    components.indexOf("@media (max-width: 47.999rem)"),
    components.indexOf("@media (max-width: 22.5rem)")
  );
  assert.match(shareMedia, /\.app\[data-view="share"\] \.brand__logo\s*\{\s*display:\s*none;/);
  assert.match(shareMedia, /\.app\[data-view="share"\] \.brand\s*\{[\s\S]*?background-image:\s*url\("\/web\/assets\/hand\/brand-mark\.png"\)/);
  assert.match(shareMedia, /\.app\[data-view="share"\] \.share-home \.icon\s*\{\s*display:\s*none;/);
  assert.doesNotMatch(components, /\.app\[data-view="share"\] \.brand\s*\{\s*display:\s*none/);
  assert.match(ruleBody(components, ".music-toggle"), /min-height:\s*var\(--size-touch\)/);
  assert.match(ruleBody(components, ".lang-switch__btn"), /min-height:\s*var\(--size-touch\)/);
});

/* ------------------------------------------------------------------------- */
/* v1.9/v1.10 third-round visual contract: generated English titles, header    */
/* order, fourth-rule icons, ticket titles and the single dialog edge.         */
/* ------------------------------------------------------------------------- */

const V110_TITLES = [
  {
    file: "title-en-v19.webp",
    width: 1600,
    height: 500,
    src: "/web/assets/hand/title-en-v19.webp",
    alt: "Pelican Battle",
    key: "home.titleEn",
    outputSha: "2d7ce92d1082469ded5b436b50032d8dc5cc8169f6f3c52cdf934ed25af6321e",
    sourceSha: "6c88b7c27eaf14a0edcdee068bfd9e1b0b8cffdc634e1a8c485ea452dc2acd82"
  },
  {
    file: "ranking-title-en-v19.webp",
    width: 1600,
    height: 355,
    src: "/web/assets/hand/ranking-title-en-v19.webp",
    alt: "Pelican leaderboard",
    key: "leaderboard.title",
    outputSha: "c6e867264eb3461c7543fc0879acf18925da000fc2b1708aad26a842c9d5e530",
    sourceSha: "d95ac8c2a90a8d601ba758afc36e0efa4df78082c575b0a2b00d23200b424fec"
  },
  {
    file: "result-title-en-v19.webp",
    width: 1600,
    height: 283,
    src: "/web/assets/hand/result-title-en-v19.webp",
    alt: "Champion revealed!",
    key: "result.title",
    outputSha: "57c597d53bb9519be8320ed9c6b9c27d04bfb1d07a67eb5924541ed467431836",
    sourceSha: "345c24609ca661d9ab41b8d32618693791548dafbc37aae47e93d71144d9b6cd"
  },
  {
    file: "share-title-en-v19.webp",
    width: 1600,
    height: 557,
    src: "/web/assets/hand/share-title-en-v19.webp",
    alt: "Show this one to your friends!",
    key: "share.titleDesktop",
    outputSha: "d4f8abe013f2e33b23bed2a61da885ea0c3535dc7271d902823e65a43c9f0501",
    sourceSha: "8d3eb05873e5d4e3989b72beb8ad6f805a1e1270f9ad3b2b2d34d0ea3d63254d"
  }
];

test("v1.10 English title art is a real transparent WebP with one exact alt and copy key", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const pages = await readFile(path.join(ROOT, "web/styles/pages.css"), "utf8");
  const licences = await readFile(path.join(ROOT, "web/assets/LICENSES.md"), "utf8");

  for (const title of V110_TITLES) {
    const webp = await readWebp(`web/assets/hand/${title.file}`);
    assert.deepEqual([webp.width, webp.height], [title.width, title.height], title.file);
    assert.equal(webp.alpha, true, `${title.file} must keep its transparent alpha channel`);
    assert.ok(webp.bytes.length > 50_000, `${title.file} must be a rendered lettering image`);
    assert.ok(webp.bytes.length < 260_000, `${title.file} should stay lightweight`);

    assert.match(
      html,
      new RegExp(
        `<img[^>]+src="${title.src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]+width="${title.width}" height="${title.height}" alt="${title.alt.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        )}"[^>]+data-title-art="[^"]+"[^>]+data-copy-key="${title.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`
      ),
      `${title.file} must carry its exact size, alt and copy key`
    );
    assert.match(licences, new RegExp(title.sourceSha), `${title.file} source hash missing in LICENSES`);
    assert.match(licences, new RegExp(title.outputSha), `${title.file} output hash missing in LICENSES`);
  }

  const sharing = html.slice(html.indexOf('id="share-title"'), html.indexOf("</h1>", html.indexOf('id="share-title"')));
  assert.match(sharing, /art-title-en--share/);
  assert.match(
    pages,
    /\.result__heading \.art-title-en\s*\{[\s\S]*?aspect-ratio:\s*1600 \/ 283/
  );
  assert.match(
    pages,
    /\.leaderboard__intro \.art-title-en\s*\{[\s\S]*?aspect-ratio:\s*1600 \/ 355/
  );
  assert.match(
    pages,
    /\.share__heading \.art-title-en--share\s*\{[\s\S]*?aspect-ratio:\s*1600 \/ 557/
  );
  assert.match(
    pages,
    /\.title-lockup__en-art\s*\{[\s\S]*?aspect-ratio:\s*1600 \/ 500/
  );

  assert.match(pages, /\.art-title-en\s*\{\s*display:\s*none/);
  assert.match(pages, /html\[lang="en"\] \.art-title-en\s*\{\s*display:\s*block/);
  assert.match(pages, /html\[lang="en"\] \.art-title\s*\{\s*display:\s*none/);
  assert.match(pages, /html\[lang="en"\] \.art-title__text--fallback\s*\{\s*display:\s*inline/);
  assert.doesNotMatch(html, /title-lockup__en[^>]*data-i18n="/);
  assert.match(html, /class="art-title__text art-title__text--fallback" data-i18n="prompt\.title"/);
  assert.match(html, /class="art-title__text art-title__text--fallback" data-i18n="entry\.dialogTitle"/);
  for (const title of V110_TITLES) {
    assert.doesNotMatch(
      html,
      new RegExp(`alt="${title.alt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" data-i18n-alt=`),
      "English art alt must not be overwritten by the other language dictionary"
    );
  }
});

test("v1.10 bilingual ticket title lettering is shipped transparent and documented", async () => {
  const licences = await readFile(path.join(ROOT, "web/assets/LICENSES.md"), "utf8");
  const cards = [
    ["card-title-zh-v19.webp", 1200, 549, "667ac2bcaa35b6d810ab30e0fa57b738d6599d0fbb8a705249df83f07c6fc0a1"],
    ["card-title-en-v19.webp", 1600, 513, "c3f6befb6e8b51784dbb5a258ece6f67261bd840b83ade863ff248f633deaffa"]
  ];
  for (const [file, width, height, sha] of cards) {
    const webp = await readWebp(`web/assets/hand/${file}`);
    assert.deepEqual([webp.width, webp.height], [width, height]);
    assert.equal(webp.alpha, true, `${file} must be transparent`);
    assert.ok(webp.bytes.length > 50_000);
    assert.match(licences, new RegExp(sha));
  }
  assert.match(licences, /75210c37847f8a286518afede4c3c4edae3cf9cd595c4735e0469d7f073c423a/);
  assert.match(licences, /63e69dddbcc33c1f5d961061a6c5a982abd866ccea390fa9d4f6fbb892e7b60f/);
  assert.match(licences, /no CC0 claim/i);
  assert.match(licences, /home\.titleEn/);
  assert.match(licences, /share\.titleDesktop/);
});

test("v1.10 header keeps return/exit then language then music, with no decorative rule", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const components = await readFile(path.join(ROOT, "web/styles/components.css"), "utf8");
  const pages = await readFile(path.join(ROOT, "web/styles/pages.css"), "utf8");

  const header = html.slice(html.indexOf('<header class="site-header">'), html.indexOf("</header>") + 9);
  const order = ["share-home", "battle-exit", "lang-switch", "music-toggle"].map((name) =>
    header.indexOf(name)
  );
  assert.ok(order.every((position) => position > 0), "header controls are missing");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "header logical order is wrong");
  assert.doesNotMatch(header, /lang-switch__divider/);
  assert.doesNotMatch(components, /lang-switch__divider/);
  assert.doesNotMatch(components, /\.battle-exit\s*\{[^}]*border-left/);
  assert.doesNotMatch(pages, /\.battle-exit\s*\{[^}]*border-left/);

  assert.match(ruleBody(components, ".share-home"), /min-height:\s*var\(--size-touch\)/);
  assert.match(ruleBody(components, ".link-quiet"), /min-height:\s*var\(--size-touch\)/);
  assert.match(ruleBody(components, ".lang-switch__btn"), /min-height:\s*var\(--size-touch\)/);
  assert.match(ruleBody(components, ".music-toggle"), /min-height:\s*var\(--size-touch\)/);
  assert.match(ruleBody(components, ".site-tools"), /flex-wrap:\s*wrap/);
  assert.match(ruleBody(components, ".site-tools"), /justify-content:\s*flex-end/);
});

test("v1.13 transparent share-card wordmark keeps the complete source logo uncropped", async () => {
  const webp = await readWebp("web/assets/hand/logo-transparent-v19.webp");
  assert.deepEqual([webp.width, webp.height], [302, 90]);
  assert.equal(webp.alpha, true, "the share-card wordmark needs a transparent alpha channel");
  assert.ok(webp.bytes.length < 20_000, "the transparent wordmark should stay lightweight");

  const outputHash = createHash("sha256")
    .update(await readFile(path.join(ROOT, "web/assets/hand/logo-transparent-v19.webp")))
    .digest("hex");
  const sourceHash = createHash("sha256")
    .update(await readFile(path.join(ROOT, "web/assets/hand/logo.webp")))
    .digest("hex");
  assert.equal(outputHash, "3e62753a96f76fcec7be2ccaea64c8b448a760da0c60754daf6bcc161c356704");
  assert.equal(sourceHash, "ea5c8febdf39f32b429cea7d882fc3f4091e57e5932b05193b8880d686ac8acd");
  const licences = await readFile(path.join(ROOT, "web/assets/LICENSES.md"), "utf8");
  assert.match(licences, /logo-transparent-v19\.webp/);
  assert.match(licences, /3e62753a96f76fcec7be2ccaea64c8b448a760da0c60754daf6bcc161c356704/);
  assert.match(licences, /ea5c8febdf39f32b429cea7d882fc3f4091e57e5932b05193b8880d686ac8acd/);
  assert.match(licences, /no crop, no resampling, no redraw/i);
});
test("v1.13 title fallback module hides broken art and exposes one real DOM name", async () => {
  const html = await readFile(path.join(ROOT, "web/index.html"), "utf8");
  const pages = await readFile(path.join(ROOT, "web/styles/pages.css"), "utf8");
  const script = await readFile(path.join(ROOT, "web/title-fallback.mjs"), "utf8");
  const check = await readFile(path.join(ROOT, "scripts/check.mjs"), "utf8");

  assert.match(html, /<script type="module" src="\/web\/title-fallback\.mjs"><\/script>/);
  assert.equal((html.match(/src="\/web\/title-fallback\.mjs"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  assert.ok(JS_FILES.includes("web/title-fallback.mjs"), "the fallback module must be in the JS syntax gate");
  assert.match(check, /"web\/title-fallback\.mjs"/);

  assert.equal((html.match(/data-title-art="/g) ?? []).length, 4);
  assert.equal((html.match(/data-title-fallback="/g) ?? []).length, 4);
  assert.match(
    html,
    /class="title-lockup__fallback" data-title-fallback="home" data-i18n="home\.titleEn" hidden>Pelican Battle<\/span>/
  );
  assert.match(html, /data-title-fallback="result" data-i18n="result\.title" hidden>你的最终擂主，揭晓！<\/span>/);
  assert.match(html, /data-title-fallback="leaderboard" data-i18n="leaderboard\.title" hidden>鹈鹕榜单<\/span>/);
  assert.match(html, /data-title-fallback="share" data-i18n="share\.title" hidden>把你的选择，带走吧。<\/span>/);

  assert.match(script, /image\.complete && image\.naturalWidth === 0/);
  assert.match(script, /addEventListener\("error", sync\)/);
  assert.match(script, /addEventListener\("load", sync\)/);
  assert.match(script, /fallback\.hidden = !failed/);
  assert.match(script, /delete wrapper\.dataset\.titleFailed/);

  assert.match(
    pages,
    /html\[lang="en"\] \.art-title-en\[hidden\],\s*\nhtml\[lang="en"\] \.title-lockup__en-art\[hidden\]\s*\{\s*display:\s*none/
  );
  assert.match(
    pages,
    /html\[lang="en"\] \.title-lockup__en\[data-title-failed="true"\] \.title-lockup__fallback\s*\{\s*display:\s*block/
  );
  assert.match(
    pages,
    /html\[lang="en"\] \[data-title-failed="true"\] \.art-title__text\s*\{\s*display:\s*inline/
  );
  assert.match(pages, /\.title-lockup__fallback\s*\{[\s\S]*?font-size:\s*var\(--text-title-en\)/);
  assert.doesNotMatch(html, /onerror=|onload=/);
});
