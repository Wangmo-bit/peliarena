/* P1 CSS gate: the production styles must pass, and a matrix of real
   violations must fail through the same audit function. An empty or token-only
   stylesheet is not accepted as evidence. */

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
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
    /\.dialog__paper\s*\{[\s\S]*?outline:\s*var\(--border-hairline\) solid var\(--color-line-strong\)/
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
