/*
 * Peliarena v1.9 feedback browser acceptance.
 *
 * Run directly:
 *   node test/feedback-browser.js
 *
 * It starts two throwaway servers on loopback ports chosen by the OS (port 0)
 * and uses one temporary SQLite file outside the repository. It never talks to
 * the intranet 18766 server or touches the checkout `.data` directory.
 *
 * Coverage:
 * - multi-version meta: the UI shows/copies/starts only versions[0]
 * - Chinese prompt shows/copies the canonical text; English shows/copies the
 *   faithful translation only on an exact full canonical match. A changed
 *   prompt is shown/copied untranslated with an explicit no-translation label;
 *   a non-Chinese unknown prompt in Chinese UI is marked as the raw original.
 *   A real clipboard-write failure exercises execCommand.
 * - legacy immutable demo share JSON stays byte-identical; old "Demo Sample A"
 *   is mapped to the v1.7 display alias only while rendering the PNG
 * - no visible/aria "demo/self-drawn/not a real ranking" wording
 * - two-sided winner DOM/src/rectangle stability, 1100ms reveal + 400ms entry
 * - slow/failed next-challenger image keeps votes locked and offers retry
 * - music default off, real play/pause, stable label and aria-pressed, failures
 * - real PNG/QR preview through the browser canvas, not a mocked API
 * - v1.9 rules copy has four items; the share page DOM shows the same snapshot's
 *   rank and exactly one full statsAt date+time+UTC+8 in Chinese and English,
 *   and the page fits one desktop screen at every frozen viewport
 */

import path from "node:path";
import { lstat, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createPeliarenaServer } from "../server/http.mjs";
import { openStore } from "../server/store.mjs";
import { PROMPT_TRANSLATIONS, t, translatePrompt } from "../web/i18n.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const NEW_NAMES = {
  "demo-a": "GPT-4.1",
  "demo-b": "Claude 3.7 Sonnet",
  "demo-c": "Gemini 2.5 Pro",
  "demo-d": "DeepSeek V3",
  "demo-e": "Qwen3",
  "demo-f": "Kimi K2",
  "demo-g": "GLM-4.5",
  "demo-h": "Grok 3"
};
const ENGLISH_PROMPT =
  "Create a self-contained SVG animation of a pelican riding a bicycle. Use a transparent background and do not draw any additional scenery. Show the entire pelican and bicycle, and include rotating wheels and a pedaling motion. Implement the animation within the SVG using native SVG or CSS animation, and respect prefers-reduced-motion. Do not reference external images or resources.";
const OLD_PROMPT = "历史题词：这段文字不应出现在当前页面的提示词面板中。";
const DEMO_WORDING = /演示|自绘|非真实|Demo\s+Sample|Demo\s+mode|not a real ranking/i;
const DESKTOP_VIEWPORTS = [
  [900, 720],
  [1024, 768],
  [1280, 720],
  [1340, 672],
  [1366, 768],
  [1440, 900]
];

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const TEMP_PREFIX = "peliarena-feedback-";

/* mkdtemp gives us the only path this test is allowed to remove. Resolve it,
   prove it is a real directory (not a link) directly under the platform temp
   root and still carries our mkdtemp prefix, then return the resolved path. */
async function verifiedTempDir(candidate, { missingOk = false } = {}) {
  if (typeof candidate !== "string" || candidate === "" || !path.isAbsolute(candidate)) {
    throw new Error(`refusing temp path: ${String(candidate)}`);
  }
  const resolved = path.resolve(candidate);
  if (!path.basename(resolved).startsWith(TEMP_PREFIX)) {
    throw new Error(`refusing temp path without ${TEMP_PREFIX}: ${resolved}`);
  }
  let info;
  try {
    info = await lstat(resolved);
  } catch (error) {
    if (missingOk && error?.code === "ENOENT") return null;
    throw error;
  }
  if (info.isSymbolicLink()) {
    throw new Error(`refusing symlinked temp path: ${resolved}`);
  }
  if (!info.isDirectory()) {
    throw new Error(`refusing non-directory temp path: ${resolved}`);
  }
  const tempRoot = await realpath(tmpdir());
  const real = await realpath(resolved);
  if (path.dirname(real) !== tempRoot) {
    throw new Error(`refusing temp path outside ${tempRoot}: ${real}`);
  }
  if (!path.basename(real).startsWith(TEMP_PREFIX)) {
    throw new Error(`refusing resolved temp path without ${TEMP_PREFIX}: ${real}`);
  }
  return real;
}

async function removeVerifiedTempDir(candidate) {
  const real = await verifiedTempDir(candidate, { missingOk: true });
  if (!real) return;
  await rm(real, { recursive: true, force: true });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

async function loadChromium() {
  try {
    const module = await import("playwright-core");
    return module.chromium;
  } catch {
    const globalRoot = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    const module = await import(
      pathToFileURL(path.join(globalRoot, "playwright-core", "index.mjs")).href
    );
    return module.chromium;
  }
}

function httpClient(origin) {
  let cookie = "";
  async function text(pathname, { method = "GET", body } = {}) {
    const headers = { accept: "application/json" };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(origin + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    const setCookies =
      typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
    const fallback = response.headers.get("set-cookie");
    const list = setCookies.length ? setCookies : fallback ? [fallback] : [];
    if (list.length) cookie = list.map((value) => value.split(";")[0]).join("; ");
    const raw = await response.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      /* preserve status failures */
    }
    if (!response.ok) {
      throw new Error(`${method} ${pathname} failed: ${response.status} ${raw.slice(0, 200)}`);
    }
    return { raw, data };
  }
  return {
    text,
    async json(pathname, options) {
      return (await text(pathname, options)).data;
    },
    get cookie() {
      return cookie;
    }
  };
}

async function startServer(catalog, storeFile) {
  const store = openStore({ file: storeFile });
  const server = await createPeliarenaServer({ root: ROOT, catalog, store });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  check(address && typeof address === "object", "the test server has no loopback address");
  return { origin: `http://127.0.0.1:${address.port}`, server, store };
}

async function stopServer(instance) {
  if (!instance) return;
  await new Promise((resolve) => {
    instance.server.close(resolve);
    instance.server.closeAllConnections?.();
  });
  instance.store.close();
}

async function completeRound(client, store, versionId, preferredEntryId) {
  const created = await client.json("/api/session", {
    method: "POST",
    body: { versionId }
  });
  let session = created?.session;
  check(session?.id && session?.pair?.matchId, "session creation returned no active match");
  for (let guard = 0; guard < 20 && session.status === "active"; guard += 1) {
    const snapshot = store.getSessionSnapshot(session.id);
    check(snapshot?.pair, "the server store has no current pair for its own session");
    const pair = snapshot.pair;
    const side =
      pair.leftEntryId === preferredEntryId
        ? 0
        : pair.rightEntryId === preferredEntryId
          ? 1
          : 0;
    const voted = await client.json(`/api/sessions/${session.id}/vote`, {
      method: "POST",
      body: { matchId: pair.matchId, winnerSide: side }
    });
    session = voted?.session;
    check(session, "vote response has no session");
  }
  check(session.status === "complete", `round ${session.id} did not complete`);
  return session;
}

function makeLegacyCatalog(base) {
  return {
    ...base,
    versions: [{ ...base.versions[0] }],
    entries: base.entries.map((entry, index) => ({
      ...entry,
      name: `Demo Sample ${LETTERS[index] ?? index}`
    }))
  };
}

function makeCurrentCatalog(base, currentPrompt) {
  const oldEntries = LETTERS.map((letter, index) => ({
    ...base.entries[index],
    id: `old-${letter.toLowerCase()}`,
    versionId: "v0",
    name: `Old Prompt ${letter}`
  }));
  return {
    ...base,
    versions: [
      { ...base.versions[0], prompt: currentPrompt },
      { id: "v0", prompt: OLD_PROMPT, createdAt: null }
    ],
    entries: [
      ...base.entries.map((entry) => ({ ...entry, name: NEW_NAMES[entry.id] ?? entry.name })),
      ...oldEntries
    ]
  };
}

async function noDemoWording(page, where) {
  const snapshot = await page.evaluate(() => ({
    body: document.body.innerText,
    labels: [...document.querySelectorAll("[aria-label]")].map(
      (node) => node.getAttribute("aria-label") ?? ""
    ),
    alts: [...document.querySelectorAll("img[alt]")].map(
      (node) => node.getAttribute("alt") ?? ""
    )
  }));
  const haystack = [snapshot.body, ...snapshot.labels, ...snapshot.alts].join("\n");
  check(
    !DEMO_WORDING.test(haystack),
    `${where} still shows demo wording: ${haystack.replace(/\s+/g, " ").slice(0, 700)}`
  );
}

function countOccurrences(text, part) {
  if (typeof text !== "string" || typeof part !== "string" || part === "") return 0;
  return text.split(part).length - 1;
}

async function waitForToast(page, needle) {
  await page.waitForFunction(
    (expected) => {
      const toast = document.querySelector("#toast");
      return Boolean(toast && !toast.hidden && toast.textContent.includes(expected));
    },
    needle,
    { timeout: 5000 }
  );
}

async function readPromptState(page) {
  return page.evaluate(() => {
    const textarea = document.querySelector("#prompt-text");
    const note = document.querySelector("#prompt-translation-note");
    const versionSelect = document.querySelector("#prompt-version");
    return {
      value: textarea?.value ?? "",
      noteText: note?.textContent ?? "",
      noteVisible: Boolean(note && !note.hidden && note.getClientRects().length > 0),
      noteDisplay: note ? getComputedStyle(note).display : "",
      noteHeight: note ? note.getBoundingClientRect().height : 0,
      noteTabIndex: note?.tabIndex ?? null,
      describedBy: textarea?.getAttribute("aria-describedby") ?? "",
      versionSelectVisible: Boolean(
        versionSelect && !versionSelect.hidden && versionSelect.getClientRects().length > 0
      ),
      dialogOpen: Boolean(document.querySelector("#prompt-dialog")?.open)
    };
  });
}

async function newPage(browser, origin, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 1440, height: 900 },
    locale: options.locale ?? "zh-CN",
    acceptDownloads: true
  });
  if (options.clipboard) {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  }
  if (options.initScript) await context.addInitScript(options.initScript);
  if (options.cookies) await context.addCookies(options.cookies);
  const page = await context.newPage();
  page.__origin = origin;
  const errors = [];
  const artRequests = [];
  page.on("request", (request) => {
    try {
      const url = new URL(request.url());
      if (
        url.origin === origin &&
        (url.pathname.startsWith("/api/art/") ||
          /^\/api\/entries\/[^/]+\/art$/.test(url.pathname))
      ) {
        artRequests.push(`${url.pathname}${url.search}`);
      }
    } catch {
      /* ignore malformed URLs */
    }
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return { context, page, errors, artRequests };
}

async function waitForHomeReady(page) {
  await page.waitForFunction(
    () => document.querySelector("#start-button") instanceof HTMLButtonElement &&
      !document.querySelector("#start-button").disabled,
    undefined,
    { timeout: 20000 }
  );
}

async function startBattle(page) {
  await page.goto(`${page.__origin}/`, { waitUntil: "domcontentloaded" });
  await waitForHomeReady(page);
  await page.click("#start-button");
  await page.waitForFunction(() => document.querySelector("#rules-dialog")?.open, undefined, {
    timeout: 5000
  });
  await page.click('[data-action="confirm-rules"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#app")?.dataset.view === "battle" &&
      [...document.querySelectorAll("[data-vote]")].every(
        (button) => button instanceof HTMLButtonElement && !button.disabled
      ),
    undefined,
    { timeout: 20000 }
  );
}

async function useFastMotion(page) {
  await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of rules) {
        if (rule.style && rule.style.getPropertyValue("--motion-duration-defeat")) {
          rule.style.setProperty("--motion-duration-defeat", "1100ms");
          rule.style.setProperty("--motion-duration-entry", "400ms");
        }
      }
    }
  });
  const tokens = await page.evaluate(() => ({
    defeat: getComputedStyle(document.documentElement)
      .getPropertyValue("--motion-duration-defeat")
      .trim(),
    entry: getComputedStyle(document.documentElement)
      .getPropertyValue("--motion-duration-entry")
      .trim()
  }));
  check(tokens.defeat === "1100ms" && tokens.entry === "400ms", `unexpected motion tokens: ${JSON.stringify(tokens)}`);
  return tokens;
}

async function probeVote(page, voteSide, { winnerSide, winnerName, loserName }) {
  return page.evaluate(
    ({ voteSide: clickedSide, winnerSide: side, winnerName: expectedWinner, loserName: expectedLoser }) =>
      new Promise((resolve) => {
        const start = performance.now();
        const winner = document.querySelector(`[data-side="${side}"] [data-art] img`);
        if (!(winner instanceof HTMLImageElement)) {
          resolve({ error: "winner image is missing" });
          return;
        }
        winner.dataset.probe = "winner";
        window.__probeWinner = winner;
        const before = {
          src: winner.src,
          rect: (() => {
            const box = winner.getBoundingClientRect();
            return { top: box.top, left: box.left, width: box.width, height: box.height };
          })()
        };
        const initialBody = document.body.innerText;
        const button = document.querySelector(`[data-vote="${clickedSide}"]`);
        if (!(button instanceof HTMLButtonElement)) {
          resolve({ error: "vote button is missing" });
          return;
        }
        button.click();

        let rafBody = null;
        let revealState = null;
        const tick = () => {
          const loserSide = 1 - side;
          const reveal = document.querySelector(`[data-side="${loserSide}"] [data-reveal]`);
          if (!rafBody) rafBody = document.body.innerText;
          if (!revealState && reveal instanceof HTMLElement && !reveal.hidden) {
            const now = document.querySelector(`[data-side="${side}"] [data-art] img`);
            revealState = {
              loserText: reveal.querySelector("[data-reveal-name]")?.textContent ?? "",
              winnerSameNode: now === window.__probeWinner,
              winnerSrc: now?.src ?? "",
              winnerProbe: now?.dataset.probe ?? "",
              body: document.body.innerText
            };
          }
          const revealHidden = !(reveal instanceof HTMLElement) || reveal.hidden;
          const buttons = [...document.querySelectorAll("[data-vote]")];
          const enabled = buttons.every(
            (item) => item instanceof HTMLButtonElement && !item.disabled
          );
          if (enabled && revealHidden) {
            const now = document.querySelector(`[data-side="${side}"] [data-art] img`);
            const rect = now?.getBoundingClientRect();
            resolve({
              elapsed: performance.now() - start,
              before,
              initialBody,
              rafBody,
              revealState,
              sameNode: now === window.__probeWinner,
              src: now?.src ?? "",
              probe: now?.dataset.probe ?? "",
              rect: rect
                ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
                : null,
              winnerName: expectedWinner,
              loserName: expectedLoser
            });
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { voteSide, winnerSide, winnerName, loserName }
  );
}

function assertProbe(probe, label) {
  check(!probe.error, `${label}: ${probe.error}`);
  check(probe.elapsed >= 1300 && probe.elapsed <= 2050, `${label} took ${Math.round(probe.elapsed)}ms (expected about 1500ms)`);
  check(probe.revealState, `${label} never showed the loser reveal`);
  check(
    probe.revealState.loserText === probe.loserName,
    `${label} revealed "${probe.revealState.loserText}", expected loser "${probe.loserName}"`
  );
  check(
    !probe.initialBody.includes(probe.winnerName) &&
      !probe.initialBody.includes(probe.loserName),
    `${label} exposed model names before the vote`
  );
  check(
    !probe.revealState.body.includes(probe.winnerName),
    `${label} exposed the winner name during the reveal`
  );
  check(probe.sameNode && probe.probe === "winner", `${label} replaced the winner image node`);
  check(probe.src === probe.before.src, `${label} changed the winner image src`);
  check(
    probe.rect &&
      Math.abs(probe.rect.top - probe.before.rect.top) < 1 &&
      Math.abs(probe.rect.left - probe.before.rect.left) < 1 &&
      Math.abs(probe.rect.width - probe.before.rect.width) < 1 &&
      Math.abs(probe.rect.height - probe.before.rect.height) < 1,
    `${label} moved or resized the winner image`
  );
}

function assertArtRevision(requests, label) {
  check(requests.length > 0, `${label} made no artwork request`);
  const bad = requests.filter(
    (value) => !new URL(value, "http://localhost").searchParams.has("artrev") ||
      new URL(value, "http://localhost").searchParams.get("artrev") !== "feedback-v17"
  );
  check(!bad.length, `${label} artwork requests lack artrev=feedback-v17: ${bad.join(", ")}`);
}

async function main() {
  const createdTempDir = await mkdtemp(path.join(tmpdir(), TEMP_PREFIX));
  const tempDir = await verifiedTempDir(createdTempDir);
  const storeFile = path.join(tempDir, "feedback.sqlite");
  const base = JSON.parse(await readFile(path.join(ROOT, "data/catalog.json"), "utf8"));
  check(base.entries.length === 8, "the fixture expects the 8-entry demo catalogue");
  const CURRENT_PROMPT = base.versions[0].prompt;

  /* The English prompt must be a translation of the exact canonical Chinese
     string, never a replacement for the catalogue data. A near-match must not
     borrow it. */
  check(
    PROMPT_TRANSLATIONS[CURRENT_PROMPT] === ENGLISH_PROMPT,
    "the canonical prompt has no exact English translation"
  );
  const translated = translatePrompt(CURRENT_PROMPT, "en");
  check(translated.translated && translated.text === ENGLISH_PROMPT, "translatePrompt is not exact-match");
  const nearMatch = translatePrompt(`${CURRENT_PROMPT}（改版）`, "en");
  check(
    !nearMatch.translated && nearMatch.text === `${CURRENT_PROMPT}（改版）`,
    "a changed prompt incorrectly reused the canonical translation"
  );
  const paddedMatch = translatePrompt(`${CURRENT_PROMPT}\n`, "en");
  check(
    !paddedMatch.translated && paddedMatch.text === `${CURRENT_PROMPT}\n`,
    "a whitespace-padded prompt incorrectly reused the canonical translation"
  );
  check(
    translatePrompt(CURRENT_PROMPT, "zh").text === CURRENT_PROMPT,
    "the Chinese prompt is not passed through unchanged"
  );

  /* Frozen A/C copy contract. */
  check(t("result.title", {}, "en") === "Champion revealed!", "English result title copy drifted");
  check(
    t("share.title", {}, "en") === "Show this one to your friends!" &&
      t("share.titleDesktop", {}, "en") === "Show this one to your friends!",
    "English share title copy drifted"
  );
  check(
    t("share.cardTitle", {}, "zh") === "我的擂主" &&
      t("share.cardTitle", {}, "en") === "MY CHAMPION",
    "share.cardTitle copy drifted"
  );
  check(
    t("share.roundWins", {}, "zh") === "本轮胜场" &&
      t("share.roundWins", {}, "en") === "ROUND WINS",
    "share.roundWins copy drifted"
  );
  check(
    t("result.title", {}, "zh") === "你的最终擂主，揭晓！" &&
      t("share.title", {}, "zh") === "把你的选择，带走吧。" &&
      t("share.titleDesktop", {}, "zh") === "这只，必须让朋友看看。",
    "frozen Chinese title copy changed"
  );
  check(
    t("leaderboard.title", {}, "en") === "Pelican leaderboard" &&
      t("leaderboard.title", {}, "zh") === "鹈鹕榜单",
    "leaderboard title copy drifted from its generated artwork"
  );
  check(
    t("share.artFailed", {}, "zh") === "分享图素材加载失败，请重试。" &&
      t("share.artFailed", {}, "en") ===
        "A share image asset could not be loaded. Please retry." &&
      !/擂主作品|champion artwork/i.test(
        `${t("share.artFailed", {}, "zh")} ${t("share.artFailed", {}, "en")}`
      ),
    "share.artFailed still blames only the champion artwork"
  );
  check(
    t("share.previewSummary", { name: "GPT-4.1", wins: "7" }, "zh") ===
      "分享卡片预览：模型 GPT-4.1，本轮胜场 7。" &&
      t("share.previewSummary", { name: "GPT-4.1", wins: "7" }, "en") ===
        "Share card preview: model GPT-4.1, round wins: 7." &&
      !/作品|artwork/i.test(
        `${t("share.previewSummary", { name: "GPT-4.1", wins: "7" }, "zh")} ${t(
          "share.previewSummary",
          { name: "GPT-4.1", wins: "7" },
          "en"
        )}`
      ),
    "share.previewSummary claims the demo SVG was model-created"
  );
  check(
    t("share.snapshotFailed", {}, "zh") === "分享快照数据无效，请重试。" &&
      t("share.snapshotFailed", {}, "en") === "The share snapshot is invalid. Please retry.",
    "share.snapshotFailed copy drifted"
  );

  const legacyCatalog = makeLegacyCatalog(base);
  const currentCatalog = makeCurrentCatalog(base, CURRENT_PROMPT);
  const entryNames = new Map(
    currentCatalog.entries
      .filter((entry) => entry.versionId === currentCatalog.versions[0].id)
      .map((entry) => [entry.id, entry.name])
  );
  const currentVersionId = currentCatalog.versions[0].id;

  let legacy = null;
  let current = null;
  let browser = null;
  const evidence = {};

  try {
    /* ------------------------------------------------------------------ */
    /* 1. Create a real legacy share (old name "Demo Sample A") with the    */
    /* legacy catalogue, then reopen the same SQLite file with the v1.7    */
    /* display catalogue. The share JSON must stay byte-identical.          */
    /* ------------------------------------------------------------------ */
    legacy = await startServer(legacyCatalog, storeFile);
    const legacyClient = httpClient(legacy.origin);
    const legacySession = await completeRound(legacyClient, legacy.store, currentVersionId, "demo-a");
    check(
      legacySession.champion?.name === "Demo Sample A",
      `legacy champion was ${legacySession.champion?.name}`
    );
    const legacyShareCreate = await legacyClient.json("/api/shares", {
      method: "POST",
      body: { sessionId: legacySession.id }
    });
    const oldToken = legacyShareCreate?.token;
    check(typeof oldToken === "string" && oldToken, "legacy share has no token");
    const oldRaw = (await legacyClient.text(`/api/shares/${oldToken}`)).raw;
    const oldHash = sha256(oldRaw);
    const oldSnapshot = JSON.parse(oldRaw).share;
    evidence.legacyShare = {
      token: oldToken,
      jsonHash: oldHash,
      champion: oldSnapshot.champion?.name,
      roundWins: oldSnapshot.roundWins,
      siteRank: oldSnapshot.siteRank,
      statsAt: oldSnapshot.statsAt,
      artUrl: oldSnapshot.champion?.artUrl
    };
    await stopServer(legacy);
    legacy = null;

    current = await startServer(currentCatalog, storeFile);
    const origin = current.origin;

    const afterRaw = (await httpClient(origin).text(`/api/shares/${oldToken}`)).raw;
    check(sha256(afterRaw) === oldHash, "the immutable legacy share JSON changed after reopening");
    const afterSnapshot = JSON.parse(afterRaw).share;
    check(afterSnapshot.champion?.name === oldSnapshot.champion?.name, "legacy champion name changed in JSON");
    check(afterSnapshot.champion?.artUrl === oldSnapshot.champion?.artUrl, "legacy artUrl changed");
    check(afterSnapshot.roundWins === oldSnapshot.roundWins, "legacy roundWins changed");
    check(afterSnapshot.siteRank === oldSnapshot.siteRank, "legacy siteRank changed");
    check(afterSnapshot.statsAt === oldSnapshot.statsAt, "legacy statsAt changed");
    evidence.legacyShare.jsonHashAfterReopen = sha256(afterRaw);

    /* A real old-version vote proves the API keeps historical versions while
       the UI still only shows versions[0]. */
    const oldVersionClient = httpClient(origin);
    const oldVersionSession = await oldVersionClient.json("/api/session", {
      method: "POST",
      body: { versionId: "v0" }
    });
    const oldVersionPair = current.store.getSessionSnapshot(oldVersionSession.session.id)?.pair;
    check(oldVersionPair, "the old-version session has no pair");
    await oldVersionClient.json(`/api/sessions/${oldVersionSession.session.id}/vote`, {
      method: "POST",
      body: { matchId: oldVersionPair.matchId, winnerSide: 0 }
    });
    const oldBoard = await oldVersionClient.json("/api/leaderboard?version=v0");
    check(
      oldBoard.entries.some((entry) => entry.name.startsWith("Old Prompt ")),
      "the old version has no leaderboard rows for the fixture"
    );
    const currentBoardBefore = await oldVersionClient.json("/api/leaderboard");
    check(
      currentBoardBefore.entries.every((entry) => !entry.name.startsWith("Old Prompt ")),
      "the default leaderboard mixed in an old version"
    );

    /* A fresh current round makes a new share whose champion is demo-a, so the
       new data branch draws the same display alias as the legacy snapshot. */
    const currentClient = httpClient(origin);
    const newSession = await completeRound(currentClient, current.store, currentVersionId, "demo-a");
    check(newSession.champion?.name === "GPT-4.1", `new champion was ${newSession.champion?.name}`);
    const newShareCreate = await currentClient.json("/api/shares", {
      method: "POST",
      body: { sessionId: newSession.id }
    });
    const newToken = newShareCreate?.token;
    check(typeof newToken === "string" && newToken, "new share has no token");
    const newShare = (await currentClient.json(`/api/shares/${newToken}`)).share;
    evidence.newShare = {
      token: newToken,
      champion: newShare.champion?.name,
      roundWins: newShare.roundWins,
      siteRank: newShare.siteRank
    };

    const meta = await httpClient(origin).json("/api/meta");
    check(meta.versions.length === 2, "the fixture should expose two versions in /api/meta");
    check(meta.versions[0].id === currentVersionId, "versions[0] is not the current version");
    check(
      meta.versions[0].prompt === CURRENT_PROMPT,
      "the /api/meta canonical Chinese prompt is not byte-identical to the catalogue"
    );
    check(
      !("promptEn" in meta.versions[0]) && !("translation" in meta.versions[0]),
      "/api/meta grew a translation field; the canonical record must stay unchanged"
    );
    evidence.meta = {
      versions: meta.versions.map((version) => version.id),
      currentVersionId,
      canonicalPromptBytes: Buffer.byteLength(meta.versions[0].prompt, "utf8"),
      currentPromptMatches: meta.versions[0].prompt === CURRENT_PROMPT,
      englishPromptTranslated: translated.translated
    };

    /* ------------------------------------------------------------------ */
    /* 2. Browser: current-only prompt/copy/start, leaderboard, no demo    */
    /*    wording.                                                         */
    /* ------------------------------------------------------------------ */
    browser = await loadChromium().then((chromium) => chromium.launch({ headless: true }));
    const zh = await newPage(browser, origin, { clipboard: true, viewport: { width: 1440, height: 900 } });
    try {
      await zh.page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      await waitForHomeReady(zh.page);
      const home = await zh.page.evaluate(() => {
        const meta = document.querySelector("#home-meta");
        const footer = document.querySelector("#footer-demo");
        return {
          tagline: document.querySelector(".tagline__text")?.textContent?.trim() ?? "",
          counts: document.querySelector("#home-meta-text")?.textContent ?? "",
          footer: footer?.textContent ?? "",
          metaPresent: Boolean(meta),
          metaHidden: meta ? meta.hidden : true,
          footerPresent: Boolean(footer),
          musicLabel: document.querySelector("#music-toggle")?.getAttribute("aria-label"),
          musicPressed: document.querySelector("#music-toggle")?.getAttribute("aria-pressed")
        };
      });
      check(home.tagline === "你来选，哪个 AI 更会画？", `unexpected tagline: ${home.tagline}`);
      if (home.metaPresent) {
        check(home.counts.includes("8") && home.counts.includes("7"), `home counts are wrong: ${home.counts}`);
        check(!home.metaHidden, "the home counts are hidden");
      }
      if (home.footerPresent) {
        check(home.footer.includes("8") && home.footer.includes("7"), `footer counts are wrong: ${home.footer}`);
      }
      check(home.musicLabel === "背景音乐", `music label is ${home.musicLabel}`);
      check(home.musicPressed === "false", "music must default to off");
      await noDemoWording(zh.page, "home");

      /* Chinese prompt dialog: the canonical Chinese text is shown and copied,
         with no history picker and no English translation note. */
      await zh.page.click('a[href="#/prompt"]');
      await zh.page.waitForFunction(
        (expected) =>
          document.querySelector("#prompt-dialog")?.open &&
          document.querySelector("#prompt-text")?.value === expected,
        CURRENT_PROMPT,
        { timeout: 5000 }
      );
      const promptZh = await readPromptState(zh.page);
      check(promptZh.value === CURRENT_PROMPT, "the Chinese textarea is not the canonical prompt");
      check(!promptZh.value.includes(OLD_PROMPT), "the prompt textarea contains the old prompt");
      check(!promptZh.versionSelectVisible, "the legacy prompt version picker is visible");
      check(!promptZh.noteVisible, "the Chinese prompt dialog shows an English translation note");
      check(
        promptZh.noteDisplay === "none" && promptZh.noteHeight === 0,
        `the hidden Chinese prompt note still occupies layout: ${JSON.stringify(promptZh)}`
      );
      await zh.page.click('[data-action="copy-prompt"]');
      await waitForToast(zh.page, "已复制");
      const copiedZh = await zh.page.evaluate(() => navigator.clipboard.readText());
      check(copiedZh === CURRENT_PROMPT, "Chinese copy did not put the canonical prompt on the clipboard");
      await zh.page.keyboard.press("Escape");
      await zh.page.waitForFunction(() => !document.querySelector("#prompt-dialog")?.open, undefined, {
        timeout: 5000
      });
      const promptClosedFocus = await zh.page.evaluate(() => ({
        tag: document.activeElement?.tagName ?? "",
        inDialog: Boolean(document.activeElement?.closest?.("#prompt-dialog")),
        dialogOpen: Boolean(document.querySelector("#prompt-dialog")?.open)
      }));
      check(
        !promptClosedFocus.dialogOpen && !promptClosedFocus.inDialog,
        `closing the prompt dialog left focus trapped: ${JSON.stringify(promptClosedFocus)}`
      );
      await noDemoWording(zh.page, "prompt dialog");

      /* English prompt dialog: exact canonical match shows the faithful English
         translation and copies exactly what is on screen. */
      await zh.page.click('[data-lang="en"]');
      await zh.page.waitForFunction(
        () => document.documentElement.lang === "en",
        undefined,
        { timeout: 5000 }
      );
      await zh.page.click('a[href="#/prompt"]');
      await zh.page.waitForFunction(
        (expected) =>
          document.querySelector("#prompt-dialog")?.open &&
          document.querySelector("#prompt-text")?.value === expected,
        ENGLISH_PROMPT,
        { timeout: 5000 }
      );
      const promptEn = await readPromptState(zh.page);
      check(promptEn.value === ENGLISH_PROMPT, "English textarea is not the faithful translation");
      check(promptEn.value !== CURRENT_PROMPT, "English textarea still shows the Chinese prompt");
      check(!promptEn.versionSelectVisible, "language re-exposed the prompt version picker");
      check(promptEn.noteVisible, "the English prompt dialog does not label the translation");
      check(
        promptEn.noteDisplay !== "none" && promptEn.noteHeight > 0,
        `the English prompt translation note is not laid out: ${JSON.stringify(promptEn)}`
      );
      check(
        /English translation for readability/i.test(promptEn.noteText) &&
          /canonical source/i.test(promptEn.noteText),
        `the translation label is not explicit: ${promptEn.noteText}`
      );
      check(
        promptEn.describedBy === "prompt-translation-note",
        `the translation note is not linked to the textarea: ${promptEn.describedBy}`
      );
      check(promptEn.noteTabIndex < 0, "the translation note unexpectedly joined the tab order");
      await zh.page.click('[data-action="copy-prompt"]');
      await waitForToast(zh.page, "Prompt copied.");
      const copiedEn = await zh.page.evaluate(() => navigator.clipboard.readText());
      check(copiedEn === ENGLISH_PROMPT, "English copy did not match the visible translation");
      check(copiedEn !== CURRENT_PROMPT, "English copy fell back to the Chinese prompt");

      /* Switching language while the dialog stays open re-renders in place. */
      await zh.page.evaluate(async () => {
        const i18n = await import("/web/i18n.mjs");
        i18n.setLang("zh");
      });
      await zh.page.waitForFunction(
        (expected) => document.querySelector("#prompt-text")?.value === expected,
        CURRENT_PROMPT,
        { timeout: 5000 }
      );
      const promptZhLive = await readPromptState(zh.page);
      check(promptZhLive.value === CURRENT_PROMPT, "live switch to Chinese did not restore the canonical prompt");
      check(!promptZhLive.noteVisible, "live switch to Chinese kept the English translation note");
      check(
        promptZhLive.noteDisplay === "none" && promptZhLive.noteHeight === 0,
        `live switch to Chinese left the note in layout: ${JSON.stringify(promptZhLive)}`
      );
      check(
        promptZhLive.describedBy === "",
        "live switch to Chinese kept the translation aria-describedby"
      );
      await zh.page.evaluate(async () => {
        const i18n = await import("/web/i18n.mjs");
        i18n.setLang("en");
      });
      await zh.page.waitForFunction(
        (expected) => document.querySelector("#prompt-text")?.value === expected,
        ENGLISH_PROMPT,
        { timeout: 5000 }
      );
      const promptEnLive = await readPromptState(zh.page);
      check(promptEnLive.value === ENGLISH_PROMPT, "live switch back to English lost the translation");
      check(promptEnLive.noteVisible, "live switch back to English lost the translation note");

      /* Async clipboard rejection must fall back to selecting the visible text
         in the open dialog, not to the hidden canonical Chinese source. */
      await zh.page.evaluate(() => navigator.clipboard.writeText("PELIARENA_CLIP_SENTINEL"));
      const fallbackArmed = await zh.page.evaluate(() => {
        navigator.clipboard.writeText = () =>
          Promise.reject(new Error("clipboard blocked for the fallback test"));
        return navigator.clipboard.writeText.toString().includes("clipboard blocked");
      });
      check(fallbackArmed, "could not arm the clipboard write failure");
      await zh.page.click('[data-action="copy-prompt"]');
      await zh.page.waitForFunction(
        async (expected) => {
          try {
            return (await navigator.clipboard.readText()) === expected;
          } catch {
            return false;
          }
        },
        ENGLISH_PROMPT,
        { timeout: 5000 }
      );
      const fallbackCopied = await zh.page.evaluate(() => navigator.clipboard.readText());
      check(fallbackCopied === ENGLISH_PROMPT, "execCommand fallback copied the wrong text");
      await waitForToast(zh.page, "Prompt copied.");
      const fallbackRestored = await zh.page.evaluate(() => {
        delete navigator.clipboard.writeText;
        return typeof navigator.clipboard.writeText === "function";
      });
      check(fallbackRestored, "could not restore the clipboard writer after the fallback test");
      await zh.page.click('#prompt-dialog [data-close-dialog]');
      await zh.page.waitForFunction(() => !document.querySelector("#prompt-dialog")?.open, undefined, {
        timeout: 5000
      });

      /* Unknown canonical text: English must not pretend a translation exists,
         must show the original and copy that same original. */
      const unknownPrompt = `${CURRENT_PROMPT}（未登记改版）`;
      const unknownMeta = JSON.parse(JSON.stringify(meta));
      unknownMeta.versions[0].prompt = unknownPrompt;
      const unknown = await newPage(browser, origin, {
        clipboard: true,
        viewport: { width: 1440, height: 900 },
        initScript: () => localStorage.setItem("peliarena.lang", "en")
      });
      try {
        await unknown.page.route(/\/api\/meta$/, (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(unknownMeta)
          })
        );
        await unknown.page.goto(`${origin}/#/prompt`, { waitUntil: "domcontentloaded" });
        await unknown.page.waitForFunction(
          (expected) =>
            document.querySelector("#prompt-dialog")?.open &&
            document.querySelector("#prompt-text")?.value === expected,
          unknownPrompt,
          { timeout: 20000 }
        );
        const promptUnknown = await readPromptState(unknown.page);
        check(promptUnknown.value === unknownPrompt, "unknown prompt was not shown as the original text");
        check(promptUnknown.value !== ENGLISH_PROMPT, "unknown prompt wrongly borrowed the known translation");
        check(promptUnknown.noteVisible, "unknown prompt lacks the no-translation label");
        check(
          /No English translation is available/i.test(promptUnknown.noteText) &&
            /original text is shown and copied unchanged/i.test(promptUnknown.noteText),
          `unknown prompt label is not explicit: ${promptUnknown.noteText}`
        );
        check(
          promptUnknown.describedBy === "prompt-translation-note",
          "unknown prompt label is not linked to the textarea"
        );
        await unknown.page.evaluate(() => navigator.clipboard.writeText("PELIARENA_CLIP_SENTINEL"));
        await unknown.page.click('[data-action="copy-prompt"]');
        await waitForToast(unknown.page, "Prompt copied.");
        const copiedUnknown = await unknown.page.evaluate(() => navigator.clipboard.readText());
        check(copiedUnknown === unknownPrompt, "unknown prompt copy did not use the displayed original");
        check(copiedUnknown !== ENGLISH_PROMPT, "unknown prompt copy invented the known translation");
        const serverMeta = await httpClient(origin).json("/api/meta");
        check(
          serverMeta.versions[0].prompt === CURRENT_PROMPT,
          "the intercepted page changed the server's canonical prompt"
        );
        await noDemoWording(unknown.page, "unknown prompt dialog");
      } finally {
        await unknown.context.close();
      }

      /* An unknown English canonical prompt in the Chinese UI must say it is
         showing the original, not pass it off as a Chinese translation. */
      const unknownEnglishPrompt =
        "Draw a pelican riding a bicycle with no background or extra scenery.";
      const unknownZhMeta = JSON.parse(JSON.stringify(meta));
      unknownZhMeta.versions[0].prompt = unknownEnglishPrompt;
      const unknownZh = await newPage(browser, origin, {
        clipboard: true,
        viewport: { width: 1440, height: 900 },
        initScript: () => localStorage.setItem("peliarena.lang", "zh")
      });
      try {
        await unknownZh.page.route(/\/api\/meta$/, (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(unknownZhMeta)
          })
        );
        await unknownZh.page.goto(`${origin}/#/prompt`, { waitUntil: "domcontentloaded" });
        await unknownZh.page.waitForFunction(
          (expected) =>
            document.querySelector("#prompt-dialog")?.open &&
            document.querySelector("#prompt-text")?.value === expected,
          unknownEnglishPrompt,
          { timeout: 20000 }
        );
        const promptUnknownZh = await readPromptState(unknownZh.page);
        check(
          promptUnknownZh.value === unknownEnglishPrompt,
          "the Chinese UI did not show the unknown English original"
        );
        check(
          promptUnknownZh.noteVisible &&
            promptUnknownZh.noteDisplay !== "none" &&
            promptUnknownZh.noteHeight > 0 &&
            promptUnknownZh.noteText.includes("当前显示原始提示词") &&
            !/No English translation/i.test(promptUnknownZh.noteText),
          `the Chinese UI did not mark the raw original: ${JSON.stringify(promptUnknownZh)}`
        );
        check(
          promptUnknownZh.describedBy === "prompt-translation-note",
          "the Chinese raw-original label is not linked to the textarea"
        );
        check(promptUnknownZh.noteTabIndex < 0, "the Chinese raw-original label joined the tab order");
        await unknownZh.page.evaluate(() =>
          navigator.clipboard.writeText("PELIARENA_CLIP_SENTINEL")
        );
        await unknownZh.page.click('[data-action="copy-prompt"]');
        await waitForToast(unknownZh.page, "提示词已复制");
        const copiedUnknownZh = await unknownZh.page.evaluate(() => navigator.clipboard.readText());
        check(
          copiedUnknownZh === unknownEnglishPrompt,
          "the Chinese UI copied something other than the displayed raw original"
        );
        check(
          copiedUnknownZh !== ENGLISH_PROMPT,
          "the Chinese UI copied the known English translation for an unknown prompt"
        );
        await noDemoWording(unknownZh.page, "Chinese unknown prompt dialog");
      } finally {
        await unknownZh.context.close();
      }

      await zh.page.click('[data-lang="zh"]');
      await zh.page.waitForFunction(
        () => document.querySelector(".tagline__text")?.textContent?.trim() === "你来选，哪个 AI 更会画？",
        undefined,
        { timeout: 5000 }
      );

      /* Leaderboard: current prompt only, real statsAt under the title. */
      await zh.page.goto(`${origin}/#/leaderboard`, { waitUntil: "domcontentloaded" });
      await zh.page.waitForFunction(
        () => document.querySelectorAll("#leaderboard-rows tr").length >= 2,
        undefined,
        { timeout: 20000 }
      );
      const boardApi = await httpClient(origin).json("/api/leaderboard");
      const board = await zh.page.evaluate(
        ({ statsAt }) => {
          const select = document.querySelector("#leaderboard-version");
          const filter = document.querySelector(".leaderboard__filter");
          const expected = new Intl.DateTimeFormat("zh-CN", {
            timeZone: "Asia/Shanghai",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
          }).format(new Date(statsAt));
          return {
            meta: document.querySelector("#leaderboard-meta")?.textContent ?? "",
            expected,
            versionVisible: Boolean(select && !select.hidden && select.getClientRects().length > 0),
            filterVisible: Boolean(filter && !filter.hidden && filter.getClientRects().length > 0),
            names: [...document.querySelectorAll("#leaderboard-rows .leaderboard__name")].map(
              (node) => node.textContent ?? ""
            )
          };
        },
        { statsAt: boardApi.statsAt }
      );
      check(board.meta.includes("排名随投票更新"), `leaderboard meta lacks the update note: ${board.meta}`);
      check(board.meta.includes(board.expected), `leaderboard meta is not the real statsAt: ${board.meta}`);
      check(!board.meta.includes("升降基准"), "the removed baseline copy is still visible");
      check(!board.versionVisible && !board.filterVisible, "the legacy leaderboard version picker is visible");
      check(board.names.length === 8, `leaderboard has ${board.names.length} rows`);
      check(
        board.names.every((name) => [...entryNames.values()].includes(name)),
        `leaderboard still shows non-current names: ${board.names.join(", ")}`
      );
      check(
        board.names.every((name) => !name.startsWith("Old Prompt ")),
        "leaderboard mixed in an old prompt version"
      );
      const detailEntryId = boardApi.entries[0]?.entryId;
      check(typeof detailEntryId === "string", "the leaderboard API has no entry for the detail test");
      await zh.page.click(
        `[data-action="open-entry"][data-entry-id="${detailEntryId}"]`
      );
      await zh.page.waitForFunction(
        () =>
          document.querySelector("#entry-dialog")?.open &&
          (document.querySelector("#entry-art")?.naturalWidth ?? 0) > 0,
        undefined,
        { timeout: 20000 }
      );
      assertArtRevision(zh.artRequests, "leaderboard/detail");
      const detailSrc = await zh.page.locator("#entry-art").getAttribute("src");
      check(detailSrc.includes("artrev=feedback-v17"), `detail art src lacks artrev: ${detailSrc}`);
      await zh.page.keyboard.press("Escape");

      /* The generated English ranking artwork says "Pelican leaderboard"; the
         alt text and hidden fallback text must match it exactly. */
      await zh.page.click('[data-lang="en"]');
      await zh.page.waitForFunction(
        () => {
          const image = document.querySelector("#leaderboard-title img");
          const text = document.querySelector("#leaderboard-title .art-title__text");
          return (
            image?.getAttribute("alt") === "Pelican leaderboard" &&
            text?.textContent.trim() === "Pelican leaderboard"
          );
        },
        undefined,
        { timeout: 5000 }
      );
      const boardTitleEn = await zh.page.evaluate(() => ({
        alt: document.querySelector("#leaderboard-title img")?.getAttribute("alt") ?? "",
        text:
          document.querySelector("#leaderboard-title .art-title__text")?.textContent?.trim() ?? ""
      }));
      check(
        boardTitleEn.alt === "Pelican leaderboard" && boardTitleEn.text === "Pelican leaderboard",
        `English leaderboard title/alt is wrong: ${JSON.stringify(boardTitleEn)}`
      );
      await zh.page.click('[data-lang="zh"]');
      await zh.page.waitForFunction(
        () => {
          const image = document.querySelector("#leaderboard-title img");
          const text = document.querySelector("#leaderboard-title .art-title__text");
          return image?.getAttribute("alt") === "鹈鹕榜单" && text?.textContent.trim() === "鹈鹕榜单";
        },
        undefined,
        { timeout: 5000 }
      );
      await noDemoWording(zh.page, "leaderboard");
    } finally {
      await zh.context.close();
    }

    /* ------------------------------------------------------------------ */
    /* 3. Battle: current version, 1500ms normal flow, stable winner,       */
    /*    no early model-name reveal on either side.                        */
    /* ------------------------------------------------------------------ */
    const battleContext = await newPage(browser, origin, { viewport: { width: 1440, height: 900 } });
    try {
      const page = battleContext.page;
      page.__origin = origin;
      await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      await waitForHomeReady(page);
      await page.click("#start-button");
      await page.waitForFunction(() => document.querySelector("#rules-dialog")?.open, undefined, { timeout: 5000 });
      const rulesTitle = await page.locator("#rules-title").textContent();
      check(rulesTitle.trim() === "PK前，记住四件事", `rules title is "${rulesTitle}"`);
      const rulesCopy = await page.evaluate(async () => {
        const i18n = await import("/web/i18n.mjs");
        const node = document.querySelector('#rules-dialog [data-i18n="rules.rule4"]');
        return {
          zhRule4: i18n.t("rules.rule4", {}, "zh"),
          enTitle: i18n.t("rules.title", {}, "en"),
          enRule4: i18n.t("rules.rule4", {}, "en"),
          domRule4: node
            ? { text: node.textContent.trim(), visible: node.getClientRects().length > 0 }
            : null
        };
      });
      check(
        rulesCopy.zhRule4.includes("模型名称") && rulesCopy.zhRule4.includes("败者"),
        `Chinese rule 4 is not accurate: ${rulesCopy.zhRule4}`
      );
      check(
        rulesCopy.enTitle === "Before PK, remember four things",
        `English rules title is "${rulesCopy.enTitle}"`
      );
      check(
        /model names/i.test(rulesCopy.enRule4) && /loser/i.test(rulesCopy.enRule4),
        `English rule 4 is not accurate: ${rulesCopy.enRule4}`
      );
      if (rulesCopy.domRule4) {
        check(
          rulesCopy.domRule4.visible && rulesCopy.domRule4.text === rulesCopy.zhRule4,
          `rules dialog rule 4 does not match its dictionary: ${JSON.stringify(rulesCopy.domRule4)}`
        );
      }
      const rulesDemoHidden = await page.evaluate(() => {
        const node = document.querySelector("#rules-demo");
        return !node || node.hidden || node.getClientRects().length === 0;
      });
      check(rulesDemoHidden, "the rules dialog still shows a demo note");
      await page.click('[data-action="confirm-rules"]');
      await page.waitForFunction(
        () =>
          document.querySelector("#app")?.dataset.view === "battle" &&
          [...document.querySelectorAll("[data-vote]")].every(
            (button) => button instanceof HTMLButtonElement && !button.disabled
          ),
        undefined,
        { timeout: 20000 }
      );
      const sessionState = await page.evaluate(async () => {
        const data = await fetch("/api/session/current", { cache: "no-store" }).then((response) =>
          response.json()
        );
        return { session: data?.session, hash: location.hash };
      });
      check(sessionState.session?.versionId === currentVersionId, "start did not use versions[0]");
      const sessionId = sessionState.session.id;
      const tokens = await useFastMotion(page);

      const snapshot1 = current.store.getSessionSnapshot(sessionId);
      const pair1 = [snapshot1.pair.leftEntryId, snapshot1.pair.rightEntryId].map((entryId) =>
        entryNames.get(entryId)
      );
      const probe1 = await probeVote(page, 0, {
        winnerSide: 0,
        winnerName: pair1[0],
        loserName: pair1[1]
      });
      assertProbe(probe1, "left winner");

      const state2 = await current.store.getSessionSnapshot(sessionId);
      const pair2 = [state2.pair.leftEntryId, state2.pair.rightEntryId].map((entryId) =>
        entryNames.get(entryId)
      );
      const probe2 = await probeVote(page, 1, {
        winnerSide: 1,
        winnerName: pair2[1],
        loserName: pair2[0]
      });
      assertProbe(probe2, "right winner");
      assertArtRevision(battleContext.artRequests, "battle loading/prefetch");
      evidence.battle = {
        currentVersionId,
        motionTokens: tokens,
        artRequests: battleContext.artRequests,
        leftWinner: {
          elapsed: Math.round(probe1.elapsed),
          sameNode: probe1.sameNode,
          sameSrc: probe1.src === probe1.before.src,
          revealOnlyLoser: probe1.revealState.loserText
        },
        rightWinner: {
          elapsed: Math.round(probe2.elapsed),
          sameNode: probe2.sameNode,
          sameSrc: probe2.src === probe2.before.src,
          revealOnlyLoser: probe2.revealState.loserText
        }
      };
      await noDemoWording(page, "battle");
    } finally {
      await battleContext.context.close();
    }


    /* ------------------------------------------------------------------ */
    /* 3b. Result page uses the completed current round and the same        */
    /*     revisioned artwork URL.                                          */
    /* ------------------------------------------------------------------ */
    const devicePart = currentClient.cookie
      .split(";")
      .map((value) => value.trim())
      .find((value) => value.startsWith("peliarena_device="));
    check(devicePart, "the completed round client has no device cookie");
    const resultContext = await newPage(browser, origin, {
      viewport: { width: 390, height: 844 },
      cookies: [
        {
          name: "peliarena_device",
          value: decodeURIComponent(devicePart.slice("peliarena_device=".length)),
          url: `${origin}/`
        }
      ]
    });
    try {
      const page = resultContext.page;
      await page.goto(`${origin}/#/result/${newSession.id}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        (name) => {
          const art = document.querySelector("#result-art");
          return (
            document.querySelector("#result-name")?.textContent === name &&
            art instanceof HTMLImageElement &&
            art.complete &&
            art.naturalWidth > 0
          );
        },
        newSession.champion.name,
        { timeout: 20000 }
      );
      assertArtRevision(resultContext.artRequests, "result");
      const result = await page.evaluate(() => {
        const art = document.querySelector("#result-art");
        const version = document.querySelector("#result-version");
        const note = document.querySelector("#result-note-text");
        return {
          src: art?.getAttribute("src") ?? "",
          versionVisible: Boolean(version && !version.hidden && version.getClientRects().length > 0),
          versionText: version?.textContent ?? "",
          noteHidden: !note || note.hidden,
          name: document.querySelector("#result-name")?.textContent ?? ""
        };
      });
      check(result.name === newSession.champion.name, "result name is not the completed champion");
      check(result.src.includes("artrev=feedback-v17"), `result art src lacks artrev: ${result.src}`);
      check(!result.versionVisible && !result.versionText.trim(), "the removed result version line is visible");
      check(result.noteHidden, "the demo result note is still visible");
      await noDemoWording(page, "result");
      evidence.result = { ...result, artRequests: resultContext.artRequests };
    } finally {
      await resultContext.context.close();
    }

    /* ------------------------------------------------------------------ */
    /* 4. Slow next image: votes stay locked, retry is visible, then the    */
    /*    loaded image unlocks automatically.                               */
    /* ------------------------------------------------------------------ */
    let slowNext = false;
    const slowContext = await newPage(browser, origin, { viewport: { width: 1280, height: 800 } });
    try {
      const page = slowContext.page;
      page.__origin = origin;
      await page.route(/\/api\/art\//, async (route) => {
        if (!slowNext) {
          await route.continue();
          return;
        }
        slowNext = false;
        await sleep(2500);
        await route.continue();
      });
      await startBattle(page);
      await useFastMotion(page);
      slowNext = true;
      const started = Date.now();
      await page.click('[data-vote="0"]');
      await page.waitForFunction(
        () => {
          const retry = document.querySelector("#battle-art-retry");
          return retry instanceof HTMLElement && !retry.hidden;
        },
        undefined,
        { timeout: 5000 }
      );
      const during = await page.evaluate(() => ({
        disabled: [...document.querySelectorAll("[data-vote]")].every(
          (button) => button instanceof HTMLButtonElement && button.disabled
        ),
        retryVisible: !document.querySelector("#battle-art-retry")?.hidden,
        status: document.querySelector("#battle-status")?.textContent ?? ""
      }));
      check(during.disabled, "a slow next image left the vote buttons enabled");
      check(during.retryVisible, "a slow next image did not offer a retry");
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("[data-vote]")].every(
            (button) => button instanceof HTMLButtonElement && !button.disabled
          ) && document.querySelector("#battle-art-retry")?.hidden,
        undefined,
        { timeout: 15000 }
      );
      const elapsed = Date.now() - started;
      check(elapsed >= 2200, `the slow-image path unlocked after only ${elapsed}ms`);
      const loaded = await page.evaluate(() => {
        const images = [...document.querySelectorAll("[data-art] img")];
        return images.map((image) => ({
          token: image.dataset.token ?? "",
          complete: image.complete,
          width: image.naturalWidth
        }));
      });
      check(loaded.length === 2 && loaded.every((image) => image.complete && image.width > 0), "a slow image unlocked with a blank artwork");
      assertArtRevision(slowContext.artRequests, "slow battle");
      evidence.slowImage = { elapsed, during, loaded, artRequests: slowContext.artRequests };
      await noDemoWording(page, "slow-image battle");
    } finally {
      await slowContext.context.close();
    }

    /* ------------------------------------------------------------------ */
    /* 5. Failed next image: still locked with retry; retry loads and       */
    /*    unlocks only after real pixels exist.                             */
    /* ------------------------------------------------------------------ */
    let failArt = false;
    const failContext = await newPage(browser, origin, { viewport: { width: 1280, height: 800 } });
    try {
      const page = failContext.page;
      page.__origin = origin;
      await page.route(/\/api\/art\//, async (route) => {
        if (failArt) {
          await route.abort();
          return;
        }
        await route.continue();
      });
      await startBattle(page);
      await useFastMotion(page);
      failArt = true;
      await page.click('[data-vote="0"]');
      await page.waitForFunction(
        () => {
          const retry = document.querySelector("#battle-art-retry");
          return retry instanceof HTMLElement && !retry.hidden;
        },
        undefined,
        { timeout: 8000 }
      );
      const failed = await page.evaluate(() => ({
        disabled: [...document.querySelectorAll("[data-vote]")].every(
          (button) => button instanceof HTMLButtonElement && button.disabled
        ),
        retryVisible: !document.querySelector("#battle-art-retry")?.hidden,
        artWidths: [...document.querySelectorAll("[data-art] img")].map(
          (image) => image.naturalWidth
        )
      }));
      check(failed.disabled && failed.retryVisible, "a failed next image did not keep votes locked with a retry");
      failArt = false;
      await page.click("#battle-art-retry");
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("[data-vote]")].every(
            (button) => button instanceof HTMLButtonElement && !button.disabled
          ) && document.querySelector("#battle-art-retry")?.hidden,
        undefined,
        { timeout: 15000 }
      );
      const recovered = await page.evaluate(() =>
        [...document.querySelectorAll("[data-art] img")].map((image) => ({
          complete: image.complete,
          width: image.naturalWidth
        }))
      );
      check(
        recovered.length === 2 && recovered.every((image) => image.complete && image.width > 0),
        "the retry unlocked without real artwork pixels"
      );
      assertArtRevision(failContext.artRequests, "failed battle");
      evidence.failedImage = { failed, recovered, artRequests: failContext.artRequests };
      await noDemoWording(page, "failed-image battle");
    } finally {
      await failContext.context.close();
    }

    /* ------------------------------------------------------------------ */
    /* 6. Old and new share PNGs: same display alias, no demo word, real    */
    /*    PNG/QR bytes from the browser canvas.                             */
    /* ------------------------------------------------------------------ */
    const shareContext = await newPage(browser, origin, {
      viewport: { width: 1440, height: 900 },
      initScript: () => {
        window.__shareDraws = [];
        const fillText = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
          window.__shareDraws.push({
            text: String(text),
            font: this.font,
            x,
            y,
            align: this.textAlign
          });
          return fillText.call(this, text, x, y, ...rest);
        };
      }
    });
    try {
      async function readShare(token, snapshot, lang = "zh", targetPage = shareContext.page) {
        const page = targetPage;
        await page.goto(`${origin}/#/share/${token}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          () => document.querySelector("#app")?.dataset.view === "share",
          undefined,
          { timeout: 10000 }
        );
        const loadedLang = await page.evaluate(() =>
          document.documentElement.lang === "en" ? "en" : "zh"
        );
        if (loadedLang !== lang) {
          await page.click(`[data-lang="${lang}"]`);
        }
        await page.waitForFunction(
          (expected) => {
            const image = document.querySelector("#share-preview");
            const button = document.querySelector('[data-action="download-share"]');
            return (
              image instanceof HTMLImageElement &&
              image.dataset.token === expected.token &&
              image.dataset.lang === expected.lang &&
              image.src.startsWith("data:image/png;base64,") &&
              image.complete &&
              image.naturalWidth === 900 &&
              image.naturalHeight === 1260 &&
              button instanceof HTMLButtonElement &&
              !button.disabled
            );
          },
          { token, lang },
          { timeout: 30000 }
        );
        return page.evaluate((expected) => {
          const qr = document.querySelector("#share-qr");
          let qrPixels = 0;
          if (qr instanceof HTMLCanvasElement) {
            const data = qr.getContext("2d")?.getImageData(0, 0, qr.width, qr.height).data ?? [];
            for (let index = 0; index < data.length; index += 4) {
              if (data[index] !== 255 || data[index + 1] !== 255 || data[index + 2] !== 255) qrPixels += 1;
            }
          }
          const locale = expected.lang === "en" ? "en-GB" : "zh-CN";
          const day = new Intl.DateTimeFormat(locale, {
            timeZone: "Asia/Shanghai",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
          }).format(new Date(expected.statsAt));
          const time = new Intl.DateTimeFormat(locale, {
            timeZone: "Asia/Shanghai",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
          }).format(new Date(expected.statsAt));
          const draws = window.__shareDraws ?? [];
          const metaNode = document.querySelector("#share-meta");
          const metaRect = metaNode?.getBoundingClientRect();
          return {
            lang: expected.lang,
            token: document.querySelector("#share-preview")?.dataset.token ?? "",
            natural: [
              document.querySelector("#share-preview")?.naturalWidth ?? 0,
              document.querySelector("#share-preview")?.naturalHeight ?? 0
            ],
            meta: metaNode?.textContent ?? "",
            metaVisible: Boolean(metaNode && metaNode.getClientRects().length > 0),
            metaBottom: metaRect?.bottom ?? null,
            viewText: document.querySelector("#view-share")?.innerText ?? "",
            shareTitleAlt:
              document.querySelector('[data-i18n-alt="share.titleDesktop"]')?.getAttribute("alt") ?? "",
            previewAlt: document.querySelector("#share-preview")?.getAttribute("alt") ?? "",
            draws: draws.map((draw) => draw.text),
            drawDetails: draws,
            expectedStats: { day, time, stamp: `${day} ${time}` },
            rankToken:
              expected.lang === "en"
                ? `Rank at stats: ${expected.siteRank}`
                : `第 ${expected.siteRank} 名`,
            qrPixels,
            body: document.body.innerText
          };
        }, { ...snapshot, lang });
      }

      function assertShareFacts(card, snapshot, label, displayName) {
        const { day, time, stamp } = card.expectedStats;
        check(card.metaVisible, `${label} share page has no visible statistics line`);
        check(
          card.meta.includes(stamp) && card.meta.includes("UTC+8"),
          `${label} share meta lacks the full stats time: ${card.meta}`
        );
        check(
          countOccurrences(card.meta, stamp) === 1 &&
            countOccurrences(card.meta, day) === 1 &&
            countOccurrences(card.meta, time) === 1,
          `${label} share meta repeats or misses the stats time: ${card.meta}`
        );
        check(
          countOccurrences(card.viewText, stamp) === 1 &&
            countOccurrences(card.viewText, day) === 1 &&
            countOccurrences(card.viewText, time) === 1,
          `${label} share page DOM repeats or misses one full stats time: ${card.viewText}`
        );
        check(
          card.meta.includes(card.rankToken),
          `${label} share meta lacks the snapshot rank (${snapshot.siteRank}): ${card.meta}`
        );
        check(
          countOccurrences(card.meta, card.rankToken) === 1 &&
            countOccurrences(card.viewText, card.rankToken) === 1,
          `${label} share page repeats or misses the snapshot rank: ${card.viewText}`
        );
        check(
          !card.viewText.includes(snapshot.version.id) &&
            !/提示词|Prompt|版本|生成于|Snapshot created/i.test(card.viewText),
          `${label} share page DOM still exposes version/created wording`
        );
        check(
          !card.meta.includes(snapshot.version.id) &&
            !/提示词|Prompt|版本|生成于|Snapshot created/i.test(card.meta),
          `${label} share meta still exposes version/created wording: ${card.meta}`
        );
        check(
          !card.draws.some(
            (text) => text.includes(snapshot.version.id) || /提示词|Prompt/.test(text)
          ),
          `${label} share card still draws the prompt version`
        );
        /* v1.9 moves rank/statsAt from the image to the page. The C-owned
           share-browser test checks that the PNG omits them; this test keeps
           the image facts that survive the new design. */
        check(
          card.draws.includes(String(snapshot.roundWins)),
          `${label} share card lost its round wins`
        );
        if (card.lang === "en") {
          check(
            card.shareTitleAlt === "Show this one to your friends!",
            `${label} English share title alt is "${card.shareTitleAlt}"`
          );
        }
        /* The preview alt must name the same display model and real round wins
           as the PNG, including the legacy Demo Sample -> display alias map. */
        const expectedAlt = t(
          "share.previewSummary",
          { name: displayName, wins: String(snapshot.roundWins) },
          card.lang
        );
        check(
          card.previewAlt === expectedAlt,
          `${label} preview alt is "${card.previewAlt}", expected "${expectedAlt}"`
        );
        check(
          !/作品|artwork/i.test(card.previewAlt),
          `${label} preview alt still claims authorship: ${card.previewAlt}`
        );
        check(
          !/Demo\s+Sample/i.test(card.previewAlt),
          `${label} preview alt leaked the legacy Demo Sample name: ${card.previewAlt}`
        );
      }

      async function assertShareOneScreen(page, label) {
        const layouts = [];
        for (const [width, height] of DESKTOP_VIEWPORTS) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(80);
          const layout = await page.evaluate(() => {
            const root = document.documentElement;
            const meta = document.querySelector("#share-meta");
            const rect = meta?.getBoundingClientRect();
            return {
              viewport: [innerWidth, innerHeight],
              scrollHeight: root.scrollHeight,
              bodyScrollHeight: document.body.scrollHeight,
              metaVisible: Boolean(meta && meta.getClientRects().length > 0),
              metaBottom: rect?.bottom ?? null
            };
          });
          layouts.push(layout);
          check(
            layout.metaVisible &&
              layout.scrollHeight <= height + 1 &&
              layout.metaBottom !== null &&
              layout.metaBottom <= height + 1,
            `${label} share page does not fit ${width}x${height}: ${JSON.stringify(layout)}`
          );
        }
        return layouts;
      }

      const oldCard = await readShare(oldToken, oldSnapshot, "zh");
      check(oldCard.natural[0] === 900 && oldCard.natural[1] === 1260, "legacy share preview is not a real 900x1260 PNG");
      check(oldCard.qrPixels > 100, "legacy share QR canvas is blank");
      check(oldCard.draws.includes("GPT-4.1"), `legacy share did not draw the alias: ${oldCard.draws.join(" | ")}`);
      check(!oldCard.draws.some((text) => /Demo\s+Sample/i.test(text)), "legacy share still draws Demo Sample");
      assertShareFacts(oldCard, oldSnapshot, "legacy", "GPT-4.1");
      await noDemoWording(shareContext.page, "legacy share");

      const newCard = await readShare(newToken, newShare, "zh");
      check(newCard.natural[0] === 900 && newCard.natural[1] === 1260, "new share preview is not a real 900x1260 PNG");
      check(newCard.qrPixels > 100, "new share QR canvas is blank");
      check(newCard.draws.includes("GPT-4.1"), `new share did not draw GPT-4.1: ${newCard.draws.join(" | ")}`);
      check(!newCard.draws.some((text) => /Demo\s+Sample/i.test(text)), "new share draws a legacy name");
      assertShareFacts(newCard, newShare, "current", "GPT-4.1");
      await noDemoWording(shareContext.page, "new share");

      /* Language switching re-renders the same immutable snapshot and the page
         keeps the rank/time from that snapshot, not from the UI language. */
      const newCardEn = await readShare(newToken, newShare, "en");
      check(newCardEn.natural[0] === 900 && newCardEn.natural[1] === 1260, "English share preview is not 900x1260");
      check(newCardEn.qrPixels > 100, "English share QR canvas is blank");
      assertShareFacts(newCardEn, newShare, "current-en", "GPT-4.1");
      check(
        newCardEn.meta.startsWith("Rank at stats: ") && newCardEn.meta.includes("Statistics time:"),
        `English share meta is not fully localized: ${newCardEn.meta}`
      );
      const shareLayouts = await assertShareOneScreen(shareContext.page, "English");
      await noDemoWording(shareContext.page, "English share");
      assertArtRevision(shareContext.artRequests, "share PNG");

      let zeroZh = null;
      let zeroEn = null;
      let failedPreviewEn = null;
      let failedPreviewZh = null;
      let slowMeta = null;

      /* Zero wins is a real card value and must be announced without inventing
         a win or dropping the model name. A fresh context avoids the previous
         page's image cache and proves the API value is what is rendered. */
      const zeroSnapshot = { ...newShare, roundWins: 0 };
      const zeroRoute = new RegExp(`/api/shares/${newToken}$`);
      const zeroContext = await newPage(browser, origin, {
        viewport: { width: 1440, height: 900 }
      });
      try {
        await zeroContext.context.route(zeroRoute, (route) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ token: newToken, createdAt: null, share: zeroSnapshot })
          })
        );
        zeroZh = await readShare(newToken, zeroSnapshot, "zh", zeroContext.page);
        zeroEn = await readShare(newToken, zeroSnapshot, "en", zeroContext.page);
        check(
          zeroZh.previewAlt ===
            t("share.previewSummary", { name: "GPT-4.1", wins: "0" }, "zh") &&
            zeroEn.previewAlt ===
              t("share.previewSummary", { name: "GPT-4.1", wins: "0" }, "en"),
          `zero-win preview alt is wrong: ${zeroZh.previewAlt} | ${zeroEn.previewAlt}`
        );
        check(
          !/Demo\s+Sample/i.test(`${zeroZh.previewAlt} ${zeroEn.previewAlt}`),
          "zero-win preview alt leaked the legacy Demo Sample name"
        );
      } finally {
        await zeroContext.context.close();
      }

      /* A failed artwork render must not publish the rich alt or a stale src. */
      const artFailContext = await newPage(browser, origin, {
        viewport: { width: 1280, height: 720 },
        initScript: () => localStorage.setItem("peliarena.lang", "en")
      });
      try {
        await artFailContext.context.route("**/api/**", async (route) => {
          const url = new URL(route.request().url());
          if (
            url.pathname.startsWith("/api/art/") ||
            /^\/api\/entries\/[^/]+\/art$/.test(url.pathname)
          ) {
            await route.abort();
            return;
          }
          await route.continue();
        });
        const sharePage = artFailContext.page;
        await sharePage.goto(`${origin}/#/share/${newToken}`, { waitUntil: "domcontentloaded" });
        await sharePage.waitForFunction(
          () => {
            const error = document.querySelector("#share-error");
            return error instanceof HTMLElement && !error.hidden;
          },
          undefined,
          { timeout: 30000 }
        );
        failedPreviewEn = await sharePage.evaluate(() => ({
          alt: document.querySelector("#share-preview")?.getAttribute("alt") ?? "",
          hidden: document.querySelector("#share-preview")?.hidden ?? false,
          hasSrc: document.querySelector("#share-preview")?.hasAttribute("src") ?? false,
          meta: document.querySelector("#share-meta")?.textContent ?? "",
          error: document.querySelector("#share-error-text")?.textContent ?? "",
          downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? false,
          qrHidden: document.querySelector("#share-qr-box")?.hidden ?? false
        }));
        check(
          failedPreviewEn.alt === t("share.previewA11y", {}, "en") &&
            failedPreviewEn.hidden &&
            !failedPreviewEn.hasSrc,
          `a failed share published a preview: ${JSON.stringify(failedPreviewEn)}`
        );
        check(
          !/GPT-4\.1|round wins|本轮胜场/i.test(failedPreviewEn.alt),
          `a failed share alt invented card facts: ${failedPreviewEn.alt}`
        );
        check(
          failedPreviewEn.meta === newCardEn.meta,
          `an art failure dropped the loaded snapshot meta: ${failedPreviewEn.meta}`
        );
        check(
          failedPreviewEn.downloadDisabled && failedPreviewEn.qrHidden,
          `an art failure left download/QR enabled: ${JSON.stringify(failedPreviewEn)}`
        );
        await sharePage.click('[data-lang="zh"]');
        await sharePage.waitForFunction(
          (generic) => {
            const image = document.querySelector("#share-preview");
            const error = document.querySelector("#share-error");
            return (
              image?.getAttribute("alt") === generic &&
              error instanceof HTMLElement &&
              !error.hidden
            );
          },
          t("share.previewA11y", {}, "zh"),
          { timeout: 5000 }
        );
        failedPreviewZh = await sharePage.evaluate(() => ({
          alt: document.querySelector("#share-preview")?.getAttribute("alt") ?? "",
          hidden: document.querySelector("#share-preview")?.hidden ?? false,
          hasSrc: document.querySelector("#share-preview")?.hasAttribute("src") ?? false,
          meta: document.querySelector("#share-meta")?.textContent ?? "",
          error: document.querySelector("#share-error-text")?.textContent ?? "",
          downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? false,
          qrHidden: document.querySelector("#share-qr-box")?.hidden ?? false
        }));
        check(
          failedPreviewZh.alt === t("share.previewA11y", {}, "zh") &&
            failedPreviewZh.hidden &&
            !failedPreviewZh.hasSrc,
          `a failed share kept stale Chinese preview state: ${JSON.stringify(failedPreviewZh)}`
        );
        check(
          failedPreviewZh.meta === zeroZh.meta,
          `an art failure dropped the Chinese snapshot meta: ${failedPreviewZh.meta}`
        );
        check(
          failedPreviewZh.downloadDisabled && failedPreviewZh.qrHidden,
          `a failed share left Chinese download/QR enabled: ${JSON.stringify(failedPreviewZh)}`
        );

        /* A real retry after the asset recovers must publish the same meta. */
        await artFailContext.context.unroute("**/api/**");
        await sharePage.click("#share-error-retry");
        await sharePage.waitForFunction(
          (token) => {
            const image = document.querySelector("#share-preview");
            const button = document.querySelector('[data-action="download-share"]');
            return (
              image instanceof HTMLImageElement &&
              image.dataset.token === token &&
              image.dataset.lang === "zh" &&
              image.complete &&
              image.naturalWidth === 900 &&
              image.naturalHeight === 1260 &&
              button instanceof HTMLButtonElement &&
              !button.disabled &&
              document.querySelector("#share-error")?.hidden
            );
          },
          newToken,
          { timeout: 30000 }
        );
        const recoveredArt = await sharePage.evaluate(
          ({ alt }) => ({
            meta: document.querySelector("#share-meta")?.textContent ?? "",
            alt,
            actualAlt: document.querySelector("#share-preview")?.getAttribute("alt") ?? "",
            errorHidden: document.querySelector("#share-error")?.hidden ?? false,
            qrVisible: !document.querySelector("#share-qr-box")?.hidden
          }),
          {
            alt: t(
              "share.previewSummary",
              { name: "GPT-4.1", wins: String(newShare.roundWins) },
              "zh"
            )
          }
        );
        check(
          recoveredArt.meta === zeroZh.meta &&
            recoveredArt.actualAlt === recoveredArt.alt &&
            recoveredArt.errorHidden &&
            recoveredArt.qrVisible,
          `the recovered share meta/alt is wrong: ${JSON.stringify(recoveredArt)}`
        );
        failedPreviewEn.recovered = recoveredArt;
      } finally {
        await artFailContext.context.close();
      }

      /* While a valid snapshot's artwork is still loading, rank/time stay on
         the page and the preview/download/QR stay unavailable. */
      const slowContext = await newPage(browser, origin, {
        viewport: { width: 1280, height: 720 },
        initScript: () => localStorage.setItem("peliarena.lang", "en")
      });
      try {
        await slowContext.context.route("**/api/**", async (route) => {
          const url = new URL(route.request().url());
          if (
            url.pathname.startsWith("/api/art/") ||
            /^\/api\/entries\/[^/]+\/art$/.test(url.pathname)
          ) {
            await sleep(1200);
            await route.continue();
            return;
          }
          await route.continue();
        });
        const slowPage = slowContext.page;
        await slowPage.goto(`${origin}/#/share/${newToken}`, { waitUntil: "domcontentloaded" });
        await slowPage.waitForFunction(
          (expected) => {
            const meta = document.querySelector("#share-meta");
            const pending = document.querySelector("#share-pending");
            return (
              meta?.textContent === expected &&
              pending instanceof HTMLElement &&
              !pending.hidden
            );
          },
          newCardEn.meta,
          { timeout: 10000 }
        );
        const duringSlow = await slowPage.evaluate(() => ({
          meta: document.querySelector("#share-meta")?.textContent ?? "",
          pendingVisible: !document.querySelector("#share-pending")?.hidden,
          previewHidden: document.querySelector("#share-preview")?.hidden ?? false,
          downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? false,
          errorHidden: document.querySelector("#share-error")?.hidden ?? false
        }));
        check(
          duringSlow.meta === newCardEn.meta &&
            duringSlow.pendingVisible &&
            duringSlow.previewHidden &&
            duringSlow.downloadDisabled &&
            duringSlow.errorHidden,
          `the loading share lost rank/time or published early: ${JSON.stringify(duringSlow)}`
        );
        await slowPage.waitForFunction(
          (token) => {
            const image = document.querySelector("#share-preview");
            const button = document.querySelector('[data-action="download-share"]');
            return (
              image instanceof HTMLImageElement &&
              image.dataset.token === token &&
              image.dataset.lang === "en" &&
              image.complete &&
              image.naturalWidth === 900 &&
              image.naturalHeight === 1260 &&
              button instanceof HTMLButtonElement &&
              !button.disabled
            );
          },
          newToken,
          { timeout: 30000 }
        );
        const afterSlow = await slowPage.evaluate(() => ({
          meta: document.querySelector("#share-meta")?.textContent ?? "",
          previewHidden: document.querySelector("#share-preview")?.hidden ?? true,
          downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? true,
          errorHidden: document.querySelector("#share-error")?.hidden ?? false
        }));
        check(
          afterSlow.meta === newCardEn.meta &&
            !afterSlow.previewHidden &&
            !afterSlow.downloadDisabled &&
            afterSlow.errorHidden,
          `the loaded share changed its rank/time: ${JSON.stringify(afterSlow)}`
        );
        slowMeta = { during: duringSlow, after: afterSlow };
      } finally {
        await slowContext.context.close();
      }

      evidence.shares = {
        artRequests: shareContext.artRequests,
        old: {
          token: oldToken,
          aliasDrawn: oldCard.draws.includes("GPT-4.1"),
          noDemoWord: !oldCard.draws.some((text) => /Demo\s+Sample/i.test(text)),
          natural: oldCard.natural,
          qrPixels: oldCard.qrPixels,
          meta: oldCard.meta,
          rankToken: oldCard.rankToken,
          previewAlt: oldCard.previewAlt,
          stats: oldCard.expectedStats,
          jsonHash: oldHash
        },
        current: {
          token: newToken,
          aliasDrawn: newCard.draws.includes("GPT-4.1"),
          natural: newCard.natural,
          qrPixels: newCard.qrPixels,
          meta: newCard.meta,
          rankToken: newCard.rankToken,
          previewAlt: newCard.previewAlt,
          stats: newCard.expectedStats
        },
        currentEn: {
          meta: newCardEn.meta,
          rankToken: newCardEn.rankToken,
          previewAlt: newCardEn.previewAlt,
          titleAlt: newCardEn.shareTitleAlt,
          layouts: shareLayouts
        },
        zeroWins: {
          zhAlt: zeroZh.previewAlt,
          enAlt: zeroEn.previewAlt,
          roundWins: zeroSnapshot.roundWins
        },
        imageFailure: {
          en: failedPreviewEn,
          zh: failedPreviewZh
        },
        slowRender: slowMeta
      };
    } finally {
      await shareContext.context.close();
    }


    /* ------------------------------------------------------------------ */
    /* 6a. Share fetch failure: no invented rank/time, explicit retry, and   */
    /*     a real recovery that publishes the same snapshot's facts.        */
    /* ------------------------------------------------------------------ */
    let failShare = true;
    const shareFailContext = await newPage(browser, origin, {
      viewport: { width: 1280, height: 720 }
    });
    try {
      const page = shareFailContext.page;
      const shareRoute = new RegExp(`/api/shares/${newToken}$`);
      await page.route(shareRoute, async (route) => {
        if (failShare) {
          await route.abort();
          return;
        }
        await route.continue();
      });
      await page.goto(`${origin}/#/share/${newToken}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        () => {
          const error = document.querySelector("#share-error");
          const retry = document.querySelector("#share-error-retry");
          return (
            error instanceof HTMLElement &&
            !error.hidden &&
            retry instanceof HTMLElement &&
            !retry.hidden
          );
        },
        undefined,
        { timeout: 15000 }
      );
      const failed = await page.evaluate(() => ({
        meta: document.querySelector("#share-meta")?.textContent ?? "",
        error: document.querySelector("#share-error-text")?.textContent ?? "",
        previewHidden: document.querySelector("#share-preview")?.hidden ?? true,
        qrHidden: document.querySelector("#share-qr-box")?.hidden ?? true,
        retryVisible: !document.querySelector("#share-error-retry")?.hidden
      }));
      check(failed.retryVisible, "a failed share fetch offered no retry");
      check(failed.previewHidden && failed.qrHidden, "a failed share fetch left stale preview/QR visible");
      check(
        failed.meta.includes("这份分享暂时无法读取") &&
          !failed.meta.includes(String(newShare.siteRank)),
        `a failed share fetch invented snapshot facts: ${failed.meta}`
      );
      check(
        failed.error.includes("这份分享暂时无法读取"),
        `the share failure text is not explicit: ${failed.error}`
      );

      await page.click('[data-lang="en"]');
      await page.waitForFunction(
        () =>
          document.querySelector("#share-meta")?.textContent.includes("cannot be read") &&
          document.querySelector("#share-error-text")?.textContent.includes("cannot be read"),
        undefined,
        { timeout: 5000 }
      );
      const englishFailed = await page.evaluate(() => ({
        meta: document.querySelector("#share-meta")?.textContent ?? "",
        error: document.querySelector("#share-error-text")?.textContent ?? "",
        retryVisible: !document.querySelector("#share-error-retry")?.hidden
      }));
      check(englishFailed.retryVisible, "the English share failure lost its retry");
      check(
        !englishFailed.meta.includes(String(newShare.siteRank)),
        `the English share failure invented a rank: ${englishFailed.meta}`
      );

      failShare = false;
      await page.click("#share-error-retry");
      await page.waitForFunction(
        (expected) => {
          const image = document.querySelector("#share-preview");
          const button = document.querySelector('[data-action="download-share"]');
          return (
            image instanceof HTMLImageElement &&
            image.dataset.token === expected &&
            image.dataset.lang === "en" &&
            image.complete &&
            image.naturalWidth === 900 &&
            image.naturalHeight === 1260 &&
            button instanceof HTMLButtonElement &&
            !button.disabled
          );
        },
        newToken,
        { timeout: 30000 }
      );
      const recovered = await page.evaluate(
        ({ rankToken }) => ({
          meta: document.querySelector("#share-meta")?.textContent ?? "",
          rankToken,
          errorHidden: document.querySelector("#share-error")?.hidden ?? false,
          qrVisible: !document.querySelector("#share-qr-box")?.hidden,
          qrPixels: (() => {
            const qr = document.querySelector("#share-qr");
            if (!(qr instanceof HTMLCanvasElement)) return 0;
            const data = qr.getContext("2d")?.getImageData(0, 0, qr.width, qr.height).data ?? [];
            let count = 0;
            for (let index = 0; index < data.length; index += 4) {
              if (data[index] !== 255 || data[index + 1] !== 255 || data[index + 2] !== 255) count += 1;
            }
            return count;
          })()
        }),
        { rankToken: `Rank at stats: ${newShare.siteRank}` }
      );
      const expectedRecovered = await page.evaluate((statsAt) => {
        const locale = "en-GB";
        const day = new Intl.DateTimeFormat(locale, {
          timeZone: "Asia/Shanghai",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(new Date(statsAt));
        const time = new Intl.DateTimeFormat(locale, {
          timeZone: "Asia/Shanghai",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23"
        }).format(new Date(statsAt));
        return `${day} ${time}`;
      }, newShare.statsAt);
      check(recovered.errorHidden, "the share failure did not clear after a real retry");
      check(recovered.qrVisible && recovered.qrPixels > 100, "the recovered share has no visible QR");
      check(
        recovered.meta.includes(recovered.rankToken) &&
          recovered.meta.includes(expectedRecovered) &&
          recovered.meta.includes("UTC+8"),
        `the recovered share meta is wrong: ${recovered.meta}`
      );

      /* A failed fetch for another token must not keep the previous rank/time. */
      await page.route(new RegExp(`/api/shares/${oldToken}$`), (route) => route.abort());
      await page.goto(`${origin}/#/share/${oldToken}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        () => {
          const error = document.querySelector("#share-error");
          return error instanceof HTMLElement && !error.hidden;
        },
        undefined,
        { timeout: 15000 }
      );
      const staleFetch = await page.evaluate(() => ({
        meta: document.querySelector("#share-meta")?.textContent ?? "",
        error: document.querySelector("#share-error-text")?.textContent ?? "",
        previewHidden: document.querySelector("#share-preview")?.hidden ?? true,
        qrHidden: document.querySelector("#share-qr-box")?.hidden ?? true,
        downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? false
      }));
      check(
        staleFetch.meta === t("share.unavailable", {}, "en") &&
          !staleFetch.meta.includes(recovered.rankToken) &&
          !staleFetch.meta.includes(expectedRecovered) &&
          staleFetch.previewHidden &&
          staleFetch.qrHidden &&
          staleFetch.downloadDisabled,
        `a failed token reused the previous rank/time: ${JSON.stringify(staleFetch)}`
      );

      /* Invalid/missing statsAt must never become 1970 or reuse old facts; it
         stays an explicit retryable failure with no published preview. */
      await page.unroute(shareRoute);
      let invalidStatsAt = null;
      await page.route(shareRoute, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            token: newToken,
            createdAt: null,
            share: { ...newShare, statsAt: invalidStatsAt }
          })
        })
      );
      const invalidResults = [];
      for (const value of [
        null,
        "",
        "not-a-date",
        "0",
        "2026",
        "2026-10-30T16:00:00",
        "2026-02-31T16:00:00Z",
        "2026-10-30T25:61:00Z"
      ]) {
        invalidStatsAt = value;
        await page.goto(`${origin}/#/`, { waitUntil: "domcontentloaded" });
        await page.goto(`${origin}/#/share/${newToken}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          () => {
            const meta = document.querySelector("#share-meta");
            const error = document.querySelector("#share-error");
            return (
              meta?.textContent.includes("The share snapshot is invalid") &&
              error instanceof HTMLElement &&
              !error.hidden
            );
          },
          undefined,
          { timeout: 15000 }
        );
        const invalid = await page.evaluate(() => ({
          meta: document.querySelector("#share-meta")?.textContent ?? "",
          error: document.querySelector("#share-error-text")?.textContent ?? "",
          previewHidden: document.querySelector("#share-preview")?.hidden ?? false,
          downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? false,
          retryVisible: !document.querySelector("#share-error-retry")?.hidden
        }));
        check(
          invalid.meta === t("share.snapshotFailed", {}, "en") &&
            invalid.error === t("share.snapshotFailed", {}, "en") &&
            !invalid.meta.includes("1970") &&
            !invalid.meta.includes(recovered.rankToken) &&
            !invalid.meta.includes(expectedRecovered) &&
            invalid.previewHidden &&
            invalid.downloadDisabled &&
            invalid.retryVisible,
          `invalid statsAt (${String(value)}) leaked a fake/stale card: ${JSON.stringify(invalid)}`
        );
        invalidResults.push({ value, invalid });
        if (value === "2026-10-30T25:61:00Z") {
          await page.click('[data-lang="zh"]');
          await page.waitForFunction(
            (expected) => {
              const meta = document.querySelector("#share-meta");
              const error = document.querySelector("#share-error-text");
              return meta?.textContent === expected && error?.textContent === expected;
            },
            t("share.snapshotFailed", {}, "zh"),
            { timeout: 5000 }
          );
          const invalidZh = await page.evaluate(() => ({
            meta: document.querySelector("#share-meta")?.textContent ?? "",
            error: document.querySelector("#share-error-text")?.textContent ?? "",
            previewHidden: document.querySelector("#share-preview")?.hidden ?? false,
            downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? false,
            retryVisible: !document.querySelector("#share-error-retry")?.hidden
          }));
          check(
            invalidZh.meta === t("share.snapshotFailed", {}, "zh") &&
              invalidZh.error === t("share.snapshotFailed", {}, "zh") &&
              invalidZh.previewHidden &&
              invalidZh.downloadDisabled &&
              invalidZh.retryVisible,
            `the Chinese invalid-snapshot message is wrong: ${JSON.stringify(invalidZh)}`
          );
          invalidResults.push({ value: `${value} (zh)`, invalid: invalidZh });
          await page.click('[data-lang="en"]');
          await page.waitForFunction(
            (expected) => {
              const meta = document.querySelector("#share-meta");
              const error = document.querySelector("#share-error-text");
              return meta?.textContent === expected && error?.textContent === expected;
            },
            t("share.snapshotFailed", {}, "en"),
            { timeout: 5000 }
          );
        }
      }

      /* Retry on an invalid snapshot must refetch, not retry the bad card. */
      await page.unroute(shareRoute);
      await page.click("#share-error-retry");
      await page.waitForFunction(
        (token) => {
          const image = document.querySelector("#share-preview");
          const button = document.querySelector('[data-action="download-share"]');
          return (
            image instanceof HTMLImageElement &&
            image.dataset.token === token &&
            image.dataset.lang === "en" &&
            image.complete &&
            image.naturalWidth === 900 &&
            image.naturalHeight === 1260 &&
            button instanceof HTMLButtonElement &&
            !button.disabled &&
            document.querySelector("#share-error")?.hidden
          );
        },
        newToken,
        { timeout: 30000 }
      );
      const invalidRetryRecovered = await page.evaluate(() => ({
        meta: document.querySelector("#share-meta")?.textContent ?? "",
        previewHidden: document.querySelector("#share-preview")?.hidden ?? true,
        downloadDisabled: document.querySelector('[data-action="download-share"]')?.disabled ?? true,
        errorHidden: document.querySelector("#share-error")?.hidden ?? false
      }));
      check(
        invalidRetryRecovered.meta === recovered.meta &&
          !invalidRetryRecovered.previewHidden &&
          !invalidRetryRecovered.downloadDisabled &&
          invalidRetryRecovered.errorHidden,
        `retry did not refetch a valid snapshot: ${JSON.stringify(invalidRetryRecovered)}`
      );

      /* Legal RFC3339 history: .sssZ, +08:00 and another offset/fraction. */
      let positiveStatsAt = newShare.statsAt;
      await page.route(shareRoute, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            token: newToken,
            createdAt: null,
            share: { ...newShare, statsAt: positiveStatsAt }
          })
        })
      );
      const validStatsResults = [];
      for (const value of [
        "2026-10-30T16:00:00.123Z",
        "2026-10-30T16:00:00+08:00",
        "2026-10-30T16:00:00.5-05:30"
      ]) {
        positiveStatsAt = value;
        await page.goto(`${origin}/#/`, { waitUntil: "domcontentloaded" });
        await page.goto(`${origin}/#/share/${newToken}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          (token) => {
            const image = document.querySelector("#share-preview");
            const button = document.querySelector('[data-action="download-share"]');
            return (
              image instanceof HTMLImageElement &&
              image.dataset.token === token &&
              image.complete &&
              image.naturalWidth === 900 &&
              image.naturalHeight === 1260 &&
              button instanceof HTMLButtonElement &&
              !button.disabled
            );
          },
          newToken,
          { timeout: 30000 }
        );
        const valid = await page.evaluate((statsAt) => {
          const day = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Shanghai",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
          }).format(new Date(statsAt));
          const time = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Shanghai",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
          }).format(new Date(statsAt));
          return {
            meta: document.querySelector("#share-meta")?.textContent ?? "",
            stamp: `${day} ${time}`,
            errorHidden: document.querySelector("#share-error")?.hidden ?? false,
            previewHidden: document.querySelector("#share-preview")?.hidden ?? true
          };
        }, value);
        check(
          valid.meta.includes(`Rank at stats: ${newShare.siteRank}`) &&
            valid.meta.includes(valid.stamp) &&
            valid.meta.includes("UTC+8") &&
            valid.errorHidden &&
            !valid.previewHidden,
          `a legal RFC3339 timestamp was rejected (${value}): ${JSON.stringify(valid)}`
        );
        validStatsResults.push({ value, meta: valid.meta });
      }
      await page.unroute(shareRoute);
      await noDemoWording(page, "share fetch failure");
      evidence.shareFetchFailure = {
        failed,
        englishFailed,
        recovered,
        staleFetch,
        invalidStatsAt: invalidResults,
        invalidRetryRecovered,
        validStatsAt: validStatsResults
      };
    } finally {
      await shareFailContext.context.close();
    }


    /* ------------------------------------------------------------------ */
    /* 6b. Old one-year cache -> new artwork revision. The same entry/token  */
    /*     path with the new query must fetch the new image.                 */
    /* ------------------------------------------------------------------ */
    const artContext = await newPage(browser, origin, { viewport: { width: 1440, height: 900 } });
    try {
      const oldArt = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" fill="#ff0000"/></svg>';
      const newArt = '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="11" viewBox="0 0 22 11"><rect width="22" height="11" fill="#0000ff"/></svg>';
      let oldHits = 0;
      let newHits = 0;
      await artContext.context.route(/\/api\/entries\/demo-a\/art(?:\?|$)/, async (route) => {
        const url = new URL(route.request().url());
        const revised = url.searchParams.get("artrev") === "feedback-v17";
        if (revised) newHits += 1;
        else oldHits += 1;
        await route.fulfill({
          status: 200,
          contentType: "image/svg+xml; charset=utf-8",
          headers: { "Cache-Control": "public, max-age=31536000, immutable" },
          body: revised ? newArt : oldArt
        });
      });
      const page = artContext.page;
      await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      await waitForHomeReady(page);
      await page.evaluate(async () => {
        await fetch("/api/entries/demo-a/art", { cache: "force-cache" });
      });
      await page.goto(`${origin}/#/leaderboard`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        () => document.querySelectorAll("#leaderboard-rows tr").length === 8,
        undefined,
        { timeout: 20000 }
      );
      const thumbSrc = await page
        .locator('tr[data-entry-id="demo-a"] .leaderboard__art')
        .getAttribute("src");
      check(
        thumbSrc && thumbSrc.includes("artrev=feedback-v17"),
        `leaderboard thumbnail lacks artrev: ${thumbSrc}`
      );
      await page.click('[data-action="open-entry"][data-entry-id="demo-a"]');
      await page.waitForFunction(
        () =>
          document.querySelector("#entry-dialog")?.open &&
          document.querySelector("#entry-art")?.naturalWidth === 22,
        undefined,
        { timeout: 20000 }
      );
      const detailSrc = await page.locator("#entry-art").getAttribute("src");
      check(detailSrc.includes("artrev=feedback-v17"), `revised detail art src is ${detailSrc}`);
      check(oldHits >= 1, "the old-cache request was never simulated");
      check(newHits >= 1, "the new artrev query never requested a new image");
      evidence.artRevision = {
        oldHits,
        newHits,
        thumbSrc,
        detailSrc,
        detailNaturalWidth: await page.locator("#entry-art").evaluate((image) => image.naturalWidth)
      };
      await page.keyboard.press("Escape");
    } finally {
      await artContext.context.close();
    }

    /* ------------------------------------------------------------------ */
    /* 7. Music: default off, real play success sets aria-pressed=true,     */
    /*    stable label, keyboard, failure stays off.                        */
    /* ------------------------------------------------------------------ */
    const musicContext = await newPage(browser, origin, {
      viewport: { width: 390, height: 844 },
      initScript: () => {
        window.__music = { plays: 0, pauses: 0, src: "" };
        const proto = HTMLMediaElement.prototype;
        const play = proto.play;
        proto.play = function (...args) {
          window.__music.plays += 1;
          window.__music.src = this.src;
          return play.apply(this, args);
        };
        const pause = proto.pause;
        proto.pause = function (...args) {
          window.__music.pauses += 1;
          return pause.apply(this, args);
        };
      }
    });
    try {
      const page = musicContext.page;
      await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      await waitForHomeReady(page);
      const initial = await page.evaluate(() => {
        const button = document.querySelector("#music-toggle");
        return {
          pressed: button?.getAttribute("aria-pressed"),
          label: button?.getAttribute("aria-label"),
          disabled: button?.getAttribute("aria-disabled")
        };
      });
      check(initial.pressed === "false", "music did not start off");
      check(initial.label === "背景音乐", `music label is "${initial.label}"`);
      check(initial.disabled !== "true", "music is still disabled after meta loaded");

      await page.click("#music-toggle");
      await page.waitForFunction(
        () => document.querySelector("#music-toggle")?.getAttribute("aria-pressed") === "true",
        undefined,
        { timeout: 5000 }
      );
      const played = await page.evaluate(() => window.__music);
      check(played.plays >= 1 && played.src.includes("wacky-wobblings.ogg"), "real audio play was not started");
      const playing = await page.evaluate(() => {
        const button = document.querySelector("#music-toggle");
        return { pressed: button?.getAttribute("aria-pressed"), label: button?.getAttribute("aria-label") };
      });
      check(playing.label === "背景音乐", "music label changed while playing");

      await page.click("#music-toggle");
      await page.waitForFunction(
        () => document.querySelector("#music-toggle")?.getAttribute("aria-pressed") === "false",
        undefined,
        { timeout: 5000 }
      );
      const paused = await page.evaluate(() => window.__music);
      check(paused.pauses >= 1, "pause did not reach the real audio element");

      /* Keyboard: a native button must toggle with Space without a custom
         keydown handler stealing it. */
      await page.focus("#music-toggle");
      await page.keyboard.press("Space");
      await page.waitForFunction(
        () => document.querySelector("#music-toggle")?.getAttribute("aria-pressed") === "true",
        undefined,
        { timeout: 5000 }
      );
      await page.keyboard.press("Space");
      await page.waitForFunction(
        () => document.querySelector("#music-toggle")?.getAttribute("aria-pressed") === "false",
        undefined,
        { timeout: 5000 }
      );

      await page.evaluate(() => {
        HTMLMediaElement.prototype.play = () => Promise.reject(new Error("blocked for test"));
      });
      await page.click("#music-toggle");
      await page.waitForFunction(
        () =>
          document.querySelector("#music-toggle")?.getAttribute("aria-pressed") === "false" &&
          document.querySelector("#toast") &&
          !document.querySelector("#toast").hidden,
        undefined,
        { timeout: 5000 }
      );
      const failed = await page.evaluate(() => {
        const button = document.querySelector("#music-toggle");
        return {
          pressed: button?.getAttribute("aria-pressed"),
          label: button?.getAttribute("aria-label"),
          toast: document.querySelector("#toast")?.textContent ?? ""
        };
      });
      check(failed.pressed === "false", "a failed play pretended the music is on");
      check(failed.label === "背景音乐", "music label changed after a failed play");
      check(failed.toast.includes("音乐播放失败"), `failure toast is not explicit: ${failed.toast}`);

      await page.click('[data-lang="en"]');
      await page.waitForFunction(
        () => document.querySelector("#music-toggle")?.getAttribute("aria-label") === "Background music",
        undefined,
        { timeout: 5000 }
      );
      const english = await page.evaluate(() => {
        const button = document.querySelector("#music-toggle");
        return { pressed: button?.getAttribute("aria-pressed"), label: button?.getAttribute("aria-label") };
      });
      check(english.pressed === "false", "language change altered the music state");
      check(english.label === "Background music", "the English aria label is not stable");
      await noDemoWording(page, "music/home");
      evidence.music = {
        initial,
        played,
        playing,
        paused,
        failed,
        english
      };
    } finally {
      await musicContext.context.close();
    }

    evidence.ok = true;
    console.log(JSON.stringify(evidence, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopServer(current).catch(() => {});
    await stopServer(legacy).catch(() => {});
    await removeVerifiedTempDir(tempDir);
  }
}

main().catch((error) => {
  console.error("feedback-browser failed:", error?.stack ?? error);
  process.exitCode = 1;
});
