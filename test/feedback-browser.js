/*
 * Peliarena v1.8 feedback browser acceptance.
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
 * - legacy immutable demo share JSON stays byte-identical; old "Demo Sample A"
 *   is mapped to the v1.7 display alias only while rendering the PNG
 * - no visible/aria "demo/self-drawn/not a real ranking" wording
 * - two-sided winner DOM/src/rectangle stability, 1100ms reveal + 400ms entry
 * - slow/failed next-challenger image keeps votes locked and offers retry
 * - music default off, real play/pause, stable label and aria-pressed, failures
 * - real PNG/QR preview through the browser canvas, not a mocked API
 * - v1.8 rules copy has four items; old and new share pages/PNGs each show one
 *   full statsAt date+time+UTC+8 and no prompt version
 */

import path from "node:path";
import { lstat, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createPeliarenaServer } from "../server/http.mjs";
import { openStore } from "../server/store.mjs";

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
const CURRENT_PROMPT = "当前统一题词：画一只正在骑自行车的鹈鹕，透明背景。";
const OLD_PROMPT = "历史题词：这段文字不应出现在当前页面的提示词面板中。";
const DEMO_WORDING = /演示|自绘|非真实|Demo\s+Sample|Demo\s+mode|not a real ranking/i;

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

function makeCurrentCatalog(base) {
  const oldEntries = LETTERS.map((letter, index) => ({
    ...base.entries[index],
    id: `old-${letter.toLowerCase()}`,
    versionId: "v0",
    name: `Old Prompt ${letter}`
  }));
  return {
    ...base,
    versions: [
      { ...base.versions[0], prompt: CURRENT_PROMPT },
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

  const legacyCatalog = makeLegacyCatalog(base);
  const currentCatalog = makeCurrentCatalog(base);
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
    check(meta.versions[0].prompt === CURRENT_PROMPT, "versions[0] is not the current prompt");
    evidence.meta = {
      versions: meta.versions.map((version) => version.id),
      currentVersionId,
      currentPromptMatches: meta.versions[0].prompt === CURRENT_PROMPT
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

      /* Prompt dialog: current prompt, no history select, real copy. */
      await zh.page.click('a[href="#/prompt"]');
      await zh.page.waitForFunction(() => document.querySelector("#prompt-dialog")?.open, undefined, {
        timeout: 5000
      });
      const prompt = await zh.page.evaluate(() => {
        const select = document.querySelector("#prompt-version");
        const meta = document.querySelector(".prompt__meta");
        return {
          value: document.querySelector("#prompt-text")?.value ?? "",
          selectVisible: Boolean(
            select &&
              !select.hidden &&
              select.getClientRects().length > 0
          ),
          metaVisible: Boolean(meta && !meta.hidden && meta.getClientRects().length > 0)
        };
      });
      check(prompt.value === CURRENT_PROMPT, "the prompt textarea is not the current prompt");
      check(!prompt.value.includes(OLD_PROMPT), "the prompt textarea contains the old prompt");
      check(!prompt.selectVisible && !prompt.metaVisible, "the legacy prompt version picker is visible");
      await zh.page.click('[data-action="copy-prompt"]');
      await zh.page.waitForFunction(
        () =>
          document.querySelector("#toast") &&
          !document.querySelector("#toast").hidden &&
          document.querySelector("#toast").textContent.includes("已复制"),
        undefined,
        { timeout: 5000 }
      );
      const copied = await zh.page.evaluate(() => navigator.clipboard.readText());
      check(copied === CURRENT_PROMPT, "copy did not put the current prompt on the clipboard");
      await zh.page.keyboard.press("Escape");
      await noDemoWording(zh.page, "prompt dialog");

      /* Language changes must not change the prompt or re-expose history. */
      await zh.page.click('[data-lang="en"]');
      await zh.page.click('a[href="#/prompt"]');
      await zh.page.waitForFunction(() => document.querySelector("#prompt-dialog")?.open, undefined, {
        timeout: 5000
      });
      const englishPrompt = await zh.page.evaluate(() => ({
        value: document.querySelector("#prompt-text")?.value ?? "",
        selectVisible: (() => {
          const select = document.querySelector("#prompt-version");
          return Boolean(select && !select.hidden && select.getClientRects().length > 0);
        })()
      }));
      check(englishPrompt.value === CURRENT_PROMPT, "language changed the real prompt");
      check(!englishPrompt.selectVisible, "language re-exposed the prompt version picker");
      await zh.page.keyboard.press("Escape");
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
      async function readShare(token, snapshot) {
        const page = shareContext.page;
        await page.evaluate(() => {
          window.__shareDraws = [];
        }).catch(() => {});
        await page.goto(`${origin}/#/share/${token}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          (expected) => {
            const image = document.querySelector("#share-preview");
            const button = document.querySelector('[data-action="download-share"]');
            return (
              image instanceof HTMLImageElement &&
              image.dataset.token === expected &&
              image.src.startsWith("data:image/png;base64,") &&
              image.complete &&
              image.naturalWidth === 900 &&
              image.naturalHeight === 1260 &&
              button instanceof HTMLButtonElement &&
              !button.disabled
            );
          },
          token,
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
          return {
            token: document.querySelector("#share-preview")?.dataset.token ?? "",
            natural: [
              document.querySelector("#share-preview")?.naturalWidth ?? 0,
              document.querySelector("#share-preview")?.naturalHeight ?? 0
            ],
            meta: document.querySelector("#share-meta")?.textContent ?? "",
            viewText: document.querySelector("#view-share")?.innerText ?? "",
            draws: draws.map((draw) => draw.text),
            drawDetails: draws,
            expectedStats: { day, time, stamp: `${day} ${time}` },
            qrPixels,
            body: document.body.innerText
          };
        }, snapshot);
      }

      function assertShareFacts(card, snapshot, label) {
        const { day, time, stamp } = card.expectedStats;
        check(
          card.meta.includes(stamp) && card.meta.includes("UTC+8"),
          `${label} share meta lacks the full stats time: ${card.meta}`
        );
        check(
          card.meta.split(day).length - 1 === 1 && card.meta.split(time).length - 1 === 1,
          `${label} share meta repeats or misses the stats time: ${card.meta}`
        );
        check(
          card.viewText.split(day).length - 1 === 1 &&
            card.viewText.split(time).length - 1 === 1,
          `${label} share page DOM repeats or misses the stats time: ${card.viewText}`
        );
        check(
          !card.viewText.includes(snapshot.version.id) &&
            !/提示词|Prompt|版本|生成于|Snapshot created|rank|第\s*\d+\s*名/i.test(card.viewText),
          `${label} share page DOM still exposes version/rank/created wording`
        );
        check(
          !card.meta.includes(snapshot.version.id) &&
            !/提示词|Prompt|版本|生成于|Snapshot created|rank|第\s*\d+\s*名/i.test(card.meta),
          `${label} share meta still exposes version/rank/created wording: ${card.meta}`
        );
        check(
          card.draws.filter((text) => text === day).length === 1 &&
            card.draws.filter((text) => text === time).length === 1,
          `${label} share card does not draw exactly one full stats time: ${card.draws.join(" | ")}`
        );
        check(
          !card.draws.some(
            (text) => text.includes(snapshot.version.id) || /提示词|Prompt/.test(text)
          ),
          `${label} share card still draws the prompt version`
        );
        check(
          card.draws.includes(String(snapshot.roundWins)) &&
            card.draws.includes(String(snapshot.siteRank)),
          `${label} share card lost its wins/rank values`
        );
      }

      const oldCard = await readShare(oldToken, { ...oldSnapshot, lang: "zh" });
      check(oldCard.natural[0] === 900 && oldCard.natural[1] === 1260, "legacy share preview is not a real 900x1260 PNG");
      check(oldCard.qrPixels > 100, "legacy share QR canvas is blank");
      check(oldCard.draws.includes("GPT-4.1"), `legacy share did not draw the alias: ${oldCard.draws.join(" | ")}`);
      check(!oldCard.draws.some((text) => /Demo\s+Sample/i.test(text)), "legacy share still draws Demo Sample");
      assertShareFacts(oldCard, oldSnapshot, "legacy");
      await noDemoWording(shareContext.page, "legacy share");

      const newCard = await readShare(newToken, { ...newShare, lang: "zh" });
      check(newCard.natural[0] === 900 && newCard.natural[1] === 1260, "new share preview is not a real 900x1260 PNG");
      check(newCard.qrPixels > 100, "new share QR canvas is blank");
      check(newCard.draws.includes("GPT-4.1"), `new share did not draw GPT-4.1: ${newCard.draws.join(" | ")}`);
      check(!newCard.draws.some((text) => /Demo\s+Sample/i.test(text)), "new share draws a legacy name");
      assertShareFacts(newCard, newShare, "current");
      await noDemoWording(shareContext.page, "new share");
      assertArtRevision(shareContext.artRequests, "share PNG");
      evidence.shares = {
        artRequests: shareContext.artRequests,
        old: {
          token: oldToken,
          aliasDrawn: oldCard.draws.includes("GPT-4.1"),
          noDemoWord: !oldCard.draws.some((text) => /Demo\s+Sample/i.test(text)),
          natural: oldCard.natural,
          qrPixels: oldCard.qrPixels,
          meta: oldCard.meta,
          stats: oldCard.expectedStats,
          jsonHash: oldHash
        },
        current: {
          token: newToken,
          aliasDrawn: newCard.draws.includes("GPT-4.1"),
          natural: newCard.natural,
          qrPixels: newCard.qrPixels,
          meta: newCard.meta,
          stats: newCard.expectedStats
        }
      };
    } finally {
      await shareContext.context.close();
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
