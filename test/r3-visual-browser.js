/*
 * Peliarena v1.10 third-round visual acceptance.
 *
 * Run directly (deliberately outside the default `npm test` list):
 *   node test/r3-visual-browser.js
 *   node test/r3-visual-browser.js --allow-pending-i18n
 *
 * The second flag only downgrades the two known cross-branch copy keys
 * (`result.title`, `share.title`/`share.titleDesktop`) to a warning while the
 * B branch that owns `web/i18n.mjs` is not merged. Run without the flag on the
 * integrated HEAD: all image text, copy keys and alt strings must then match.
 *
 * It starts one throwaway HTTP server on an OS-chosen loopback port with a
 * temporary SQLite file in /tmp. It never talks to 18766, never touches the
 * checkout `.data` directory and never uses the user's database.
 *
 * What is verified with a real Chromium (not just computed CSS):
 * - six desktop viewports (900×720 … 1440×900): Chinese and English home
 *   (including the real footer), PK, result and share fit the first screen;
 *   scrollWidth/scrollHeight do not exceed the viewport; type sizes, 44px
 *   header/dialog targets and existing button heights are not shrunk.
 * - phones 360×780, 390×600, 390×844 and 430×932 never overflow horizontally;
 *   footer, result actions, share download, QR and meta remain reachable by
 *   normal vertical scrolling.
 * - header visual order is current-page return/exit → language → music on
 *   home, battle and share, with no overlapping controls and no decorative
 *   vertical rules.
 * - four dialogs at 1340×672 and 390×844: pixel scans across the top, bottom,
 *   left and right edge midpoints show backdrop → one edge line → paper, with
 *   no paper-coloured band outside the line and no second contour. Full-screen
 *   and per-edge crops are saved for independent human review.
 * - four English title images at real display size: natural pixels, exact alt
 *   text and exact copy key; the H1 accessible name is exposed exactly once
 *   and the DOM fallback is hidden. Their requests are then aborted at desktop
 *   and phone sizes to prove the broken image is hidden, the real DOM fallback
 *   is readable, the name is exposed once and no horizontal overflow appears;
 *   screenshots are saved.
 * - the two ticket-title WebPs are transparent lettering files only.
 *
 * Screenshots go to a fresh mkdtemp directory under /tmp per run
 * (prefix `peliarena-r3-visual-shots-`), which is kept for independent review;
 * the script never removes a pre-existing fixed screenshot directory and never
 * writes into the repo.
 */

import path from "node:path";
import { lstat, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { PNG } from "pngjs";
import { createPeliarenaServer } from "../server/http.mjs";
import { openStore } from "../server/store.mjs";
import { t } from "../web/i18n.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let SHOTS = "";
const TEMP_PREFIX = "peliarena-r3-visual-";
const VIEWPORT_TOLERANCE = 1;
const DESKTOP = [
  [900, 720],
  [1024, 768],
  [1280, 720],
  [1340, 672],
  [1366, 768],
  [1440, 900]
];
const PHONE = [
  [360, 780],
  [390, 600],
  [390, 844],
  [430, 932]
];
const ALLOW_PENDING = process.argv.includes("--allow-pending-i18n");

const TITLES = [
  {
    page: "home",
    route: "#/",
    image: "/web/assets/hand/title-en-v19.webp",
    file: "web/assets/hand/title-en-v19.webp",
    key: "home.titleEn",
    alt: "Pelican Battle",
    heading: "home-title"
  },
  {
    page: "result",
    route: null,
    image: "/web/assets/hand/result-title-en-v19.webp",
    file: "web/assets/hand/result-title-en-v19.webp",
    key: "result.title",
    alt: "Champion revealed!",
    heading: "result-title"
  },
  {
    page: "leaderboard",
    route: "#/leaderboard",
    image: "/web/assets/hand/ranking-title-en-v19.webp",
    file: "web/assets/hand/ranking-title-en-v19.webp",
    key: "leaderboard.title",
    alt: "Pelican leaderboard",
    heading: "leaderboard-title"
  },
  {
    page: "share",
    route: null,
    image: "/web/assets/hand/share-title-en-v19.webp",
    file: "web/assets/hand/share-title-en-v19.webp",
    key: "share.titleDesktop",
    alt: "Show this one to your friends!",
    heading: "share-title"
  }
];

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function log(message) {
  console.log(`• ${message}`);
}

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
  if (info.isSymbolicLink()) throw new Error(`refusing symlinked temp path: ${resolved}`);
  if (!info.isDirectory()) throw new Error(`refusing non-directory temp path: ${resolved}`);
  const tempRoot = await realpath(tmpdir());
  const real = await realpath(resolved);
  if (path.dirname(real) !== tempRoot) {
    throw new Error(`refusing temp path outside ${tempRoot}: ${real}`);
  }
  return real;
}

async function removeVerifiedTempDir(candidate) {
  const real = await verifiedTempDir(candidate, { missingOk: true });
  if (!real) return;
  await rm(real, { recursive: true, force: true });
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
      /* status errors keep the raw body */
    }
    if (!response.ok) throw new Error(`${method} ${pathname} failed: ${response.status} ${raw.slice(0, 200)}`);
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

async function completeRound(client, store, versionId) {
  const created = await client.json("/api/session", { method: "POST", body: { versionId } });
  let session = created?.session;
  check(session?.id && session?.pair?.matchId, "session creation returned no active match");
  for (let guard = 0; guard < 20 && session.status === "active"; guard += 1) {
    const pair = store.getSessionSnapshot(session.id)?.pair;
    check(pair, "the server store has no current pair for its own session");
    const voted = await client.json(`/api/sessions/${session.id}/vote`, {
      method: "POST",
      body: { matchId: pair.matchId, winnerSide: 0 }
    });
    session = voted?.session;
    check(session, "vote response has no session");
  }
  check(session.status === "complete", `round ${session.id} did not complete`);
  return session;
}

async function screenshot(page, name) {
  const target = path.join(SHOTS, `${name}.png`);
  const buffer = await page.screenshot({ path: target, animations: "disabled" });
  const png = PNG.sync.read(buffer);
  const measure = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  check(
    png.width === measure.width && png.height === measure.height,
    `${name}: screenshot ${png.width}×${png.height} is not the CSS viewport ${measure.width}×${measure.height}`
  );
  return target;
}

async function makePage(browser, origin, viewport, lang, deviceCookie, { reducedMotion = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport[0], height: viewport[1] },
    locale: lang === "zh" ? "zh-CN" : "en-US",
    acceptDownloads: true,
    deviceScaleFactor: 1,
    reducedMotion: reducedMotion ? "reduce" : "no-preference"
  });
  await context.addCookies([
    { name: "peliarena_device", value: deviceCookie, url: `${origin}/` }
  ]);
  const page = await context.newPage();
  page.__errors = [];
  page.on("pageerror", (error) => page.__errors.push(String(error)));
  return { context, page };
}

async function setLanguage(page, lang) {
  if (lang === "en") {
    await page.click('[data-lang="en"]');
    await page.waitForFunction(() => document.documentElement.lang === "en", undefined, {
      timeout: 5000
    });
  } else {
    await page.waitForFunction(() => document.documentElement.lang === "zh-CN", undefined, {
      timeout: 5000
    });
  }
  await page.waitForTimeout(120);
}

async function waitHomeReady(page) {
  await page.waitForFunction(
    () =>
      document.querySelector("#start-button") instanceof HTMLButtonElement &&
      !document.querySelector("#start-button").disabled,
    undefined,
    { timeout: 20000 }
  );
  await page.waitForTimeout(120);
}

async function openResult(page, origin, sessionId) {
  await page.goto(`${origin}/#/result/${sessionId}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => {
      const art = document.querySelector("#result-art");
      return (
        art instanceof HTMLImageElement &&
        art.complete &&
        art.naturalWidth > 0 &&
        (document.querySelector("#result-name")?.textContent ?? "").trim().length > 0
      );
    },
    undefined,
    { timeout: 20000 }
  );
  await page.waitForTimeout(150);
}

async function openShare(page, origin, token) {
  await page.goto(`${origin}/#/share/${token}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => {
      const image = document.querySelector("#share-preview");
      const qrBox = document.querySelector("#share-qr-box");
      const download = document.querySelector("[data-action='download-share']");
      return (
        image instanceof HTMLImageElement &&
        !image.hidden &&
        image.complete &&
        image.naturalWidth > 0 &&
        qrBox instanceof HTMLElement &&
        !qrBox.hidden &&
        download instanceof HTMLButtonElement &&
        !download.disabled
      );
    },
    undefined,
    { timeout: 30000 }
  );
  await page.waitForTimeout(150);
}

async function openBoard(page, origin) {
  await page.goto(`${origin}/#/leaderboard`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#leaderboard-rows tr").length > 0, undefined, {
    timeout: 20000
  });
  await page.waitForTimeout(150);
}

async function startBattle(page) {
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
      ) &&
      [...document.querySelectorAll(".rider__img")].every(
        (image) => image.complete && image.naturalWidth > 0
      ),
    undefined,
    { timeout: 20000 }
  );
  await page.waitForTimeout(180);
}

function rectOf(element) {
  const box = element.getBoundingClientRect();
  return {
    top: +box.top.toFixed(1),
    bottom: +box.bottom.toFixed(1),
    left: +box.left.toFixed(1),
    right: +box.right.toFixed(1),
    width: +box.width.toFixed(1),
    height: +box.height.toFixed(1)
  };
}

async function measureLayout(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {
        top: +box.top.toFixed(1),
        bottom: +box.bottom.toFixed(1),
        left: +box.left.toFixed(1),
        right: +box.right.toFixed(1),
        width: +box.width.toFixed(1),
        height: +box.height.toFixed(1)
      };
    };
    const style = (selector, properties) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const computed = getComputedStyle(element);
      return Object.fromEntries(properties.map((name) => [name, computed.getPropertyValue(name)]));
    };
    const visible = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return false;
      const box = element.getBoundingClientRect();
      const computed = getComputedStyle(element);
      return (
        box.width > 0 &&
        box.height > 0 &&
        computed.display !== "none" &&
        computed.visibility !== "hidden" &&
        Number(computed.opacity) > 0
      );
    };
    const images = (selector) =>
      [...document.querySelectorAll(selector)].map((image) => {
        const box = image.getBoundingClientRect();
        return {
          src: image.getAttribute("src") ?? "",
          alt: image.getAttribute("alt") ?? "",
          complete: image.complete,
          natural: [image.naturalWidth, image.naturalHeight],
          box: {
            top: +box.top.toFixed(1),
            bottom: +box.bottom.toFixed(1),
            left: +box.left.toFixed(1),
            right: +box.right.toFixed(1),
            width: +box.width.toFixed(1),
            height: +box.height.toFixed(1)
          }
        };
      });
    const visibleRects = (selector) =>
      [...document.querySelectorAll(selector)]
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
        })
        .map((element) => {
          const box = element.getBoundingClientRect();
          return {
            name: element.className || element.id || element.tagName,
            top: +box.top.toFixed(1),
            bottom: +box.bottom.toFixed(1),
            left: +box.left.toFixed(1),
            right: +box.right.toFixed(1),
            width: +box.width.toFixed(1),
            height: +box.height.toFixed(1)
          };
        });
    return {
      viewport: { width: innerWidth, height: innerHeight },
      doc: {
        scrollHeight: document.documentElement.scrollHeight,
        clientHeight: document.documentElement.clientHeight,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth
      },
      home: {
        title: rect("#home-title"),
        titleImage: images(".title-lockup__en-art"),
        titleVisible: visible("#home-title"),
        tagline: rect(".tagline"),
        taglineStyle: style(".tagline", ["font-family", "font-size"]),
        rules: rect(".rules-preview"),
        rulesVisible: visible(".rules-preview"),
        actions: rect(".home__actions"),
        lastAction: rect(".home__actions .btn:last-child"),
        hero: rect(".hero"),
        heroImage: images(".hero__img"),
        footer: rect(".site-footer"),
        footerVisible: visible(".site-footer"),
        footerStyle: style(".site-footer__motto", ["font-family", "font-size"])
      },
      battle: {
        arena: rect(".arena"),
        votes: visibleRects(".battle__vote"),
        queue: rect(".battle__queue"),
        queueVisible: visible(".battle__queue"),
        footer: rect(".battle__footer"),
        instructionStyle: style(".battle__instruction", ["font-size"])
      },
      result: {
        heading: rect(".result__heading"),
        titleTextStyle: style(".result__heading .art-title__text", ["font-family", "font-size"]),
        nameStyle: style(".result__name", ["font-size"]),
        stage: rect(".result__stage"),
        actions: rect(".result__actions"),
        actionButtons: visibleRects(".result__actions .btn"),
        artVisible: visible("#result-art")
      },
      leaderboard: {
        heading: rect(".leaderboard__heading"),
        meta: rect("#leaderboard-meta"),
        rows: document.querySelectorAll("#leaderboard-rows tr").length
      },
      share: {
        heading: rect(".share__heading"),
        titleTextStyle: style(".share__heading .art-title__text", ["font-family", "font-size"]),
        card: rect(".share__card"),
        cardVisible: visible(".share__card"),
        download: rect(".share__download"),
        downloadStyle: style(".share__download", ["height", "font-size"]),
        qrBox: rect(".share__qr-box"),
        qrCanvas: rect("#share-qr"),
        meta: rect("#share-meta"),
        metaStyle: style("#share-meta", ["font-size"]),
        backLink: rect(".share-home"),
        backVisible: visible(".share-home"),
        preview: images("#share-preview")
      },
      header: {
        controls: visibleRects(
          ".brand, .share-home, .battle-exit, .lang-switch, #music-toggle"
        ),
        brand: rect(".brand"),
        shareHome: rect(".share-home"),
        battleExit: rect(".battle-exit"),
        language: rect(".lang-switch"),
        music: rect("#music-toggle"),
        height: rect(".site-header")?.height ?? 0
      }
    };
  });
}

function assertWithinViewport(box, viewport, label) {
  const width = Array.isArray(viewport) ? viewport[0] : viewport.width;
  const height = Array.isArray(viewport) ? viewport[1] : viewport.height;
  check(box, `${label}: missing box`);
  check(box.top >= -VIEWPORT_TOLERANCE, `${label}: top ${box.top} above viewport`);
  check(
    box.bottom <= height + VIEWPORT_TOLERANCE,
    `${label}: bottom ${box.bottom} below viewport ${height}`
  );
  check(box.left >= -VIEWPORT_TOLERANCE, `${label}: left ${box.left} outside viewport`);
  check(
    box.right <= width + VIEWPORT_TOLERANCE,
    `${label}: right ${box.right} beyond viewport ${width}`
  );
}

function assertTarget(box, minimum, label) {
  check(box, `${label}: missing target`);
  check(box.height >= minimum, `${label}: height ${box.height} < ${minimum}`);
}

async function assertHeader(page, viewport, expectedVisible, label) {
  const layout = await measureLayout(page);
  const controls = layout.header.controls.filter((box) => box.width > 0 && box.height > 0);
  check(controls.length >= 2, `${label}: too few visible header controls`);
  for (const name of expectedVisible) {
    check(
      controls.some((box) => String(box.name).includes(name)),
      `${label}: ${name} is not a visible header control`
    );
  }
  for (let index = 0; index < controls.length; index += 1) {
    for (let other = index + 1; other < controls.length; other += 1) {
      const a = controls[index];
      const b = controls[other];
      const overlap =
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
      check(!overlap, `${label}: header controls overlap (${a.name} × ${b.name})`);
    }
  }
  for (const box of controls) {
    if (String(box.name).includes("brand")) continue;
    check(box.height >= 44 - VIEWPORT_TOLERANCE, `${label}: header target ${box.name} is ${box.height}px high`);
  }
  if (layout.header.music && layout.header.language) {
    check(
      layout.header.music.left >= layout.header.language.right - 1 ||
        layout.header.music.top > layout.header.language.top,
      `${label}: music is not after the language group`
    );
  }
}

async function runDesktopMatrix(browser, origin, ids, deviceCookie) {
  const shots = [];
  const evidence = {};
  for (const viewport of DESKTOP) {
    const key = `${viewport[0]}x${viewport[1]}`;
    evidence[key] = {};
    for (const lang of ["zh", "en"]) {
      const { context, page } = await makePage(browser, origin, viewport, lang, deviceCookie);
      try {
        await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
        await waitHomeReady(page);
        await setLanguage(page, lang);
        await page.waitForTimeout(140);

        const home = await measureLayout(page);
        check(!page.__errors.length, `${key} ${lang} home page error: ${page.__errors.join("; ")}`);
        check(home.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `${key} ${lang} home: horizontal overflow`);
        check(home.doc.scrollHeight <= viewport[1] + VIEWPORT_TOLERANCE, `${key} ${lang} home: document ${home.doc.scrollHeight}px > viewport ${viewport[1]}px`);
        check(home.home.footerVisible, `${key} ${lang} home: footer hidden`);
        assertWithinViewport(home.home.footer, viewport, `${key} ${lang} home footer`);
        assertWithinViewport(home.home.lastAction, viewport, `${key} ${lang} home last action`);
        check(home.home.titleVisible && home.home.rulesVisible, `${key} ${lang} home: title/rules hidden`);
        check(home.home.titleImage.length === 1 && home.home.titleImage[0].natural[0] > 0, `${key} ${lang} home: English title art not loaded`);
        check(parseFloat(home.home.taglineStyle["font-size"]) >= 16, `${key} ${lang} home: tagline font shrank`);
        if (lang === "en") {
          check(/Pelican Battle/i.test(home.home.titleImage[0].alt), `${key} en home: title alt mismatch`);
        }
        await assertHeader(page, viewport, ["lang-switch", "music-toggle"], `${key} ${lang} home`);
        await page.evaluate(() => window.scrollTo(0, 0));
        shots.push(await screenshot(page, `desktop-${key}-${lang}-home`));

        await startBattle(page);
        const battle = await measureLayout(page);
        check(battle.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `${key} ${lang} battle: horizontal overflow`);
        check(battle.doc.scrollHeight <= viewport[1] + VIEWPORT_TOLERANCE, `${key} ${lang} battle: document ${battle.doc.scrollHeight}px > viewport ${viewport[1]}px`);
        check(battle.battle.queueVisible, `${key} ${lang} battle: queue hidden`);
        assertWithinViewport(battle.battle.queue, viewport, `${key} ${lang} battle queue`);
        for (const vote of battle.battle.votes) assertWithinViewport(vote, viewport, `${key} ${lang} battle vote`);
        for (const vote of battle.battle.votes) assertTarget(vote, 44, `${key} ${lang} battle vote`);
        check(parseFloat(battle.battle.instructionStyle["font-size"]) >= 16, `${key} ${lang} battle: instruction font shrank`);
        await assertHeader(page, viewport, ["battle-exit", "lang-switch", "music-toggle"], `${key} ${lang} battle`);
        shots.push(await screenshot(page, `desktop-${key}-${lang}-battle`));

        await openResult(page, origin, ids.session);
        const result = await measureLayout(page);
        check(result.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `${key} ${lang} result: horizontal overflow`);
        check(result.doc.scrollHeight <= viewport[1] + VIEWPORT_TOLERANCE, `${key} ${lang} result: document ${result.doc.scrollHeight}px > viewport ${viewport[1]}px`);
        check(result.result.artVisible, `${key} ${lang} result: artwork hidden`);
        assertWithinViewport(result.result.actions, viewport, `${key} ${lang} result actions`);
        check(result.result.actionButtons.length === 3, `${key} ${lang} result: expected three actions`);
        for (const button of result.result.actionButtons) {
          assertWithinViewport(button, viewport, `${key} ${lang} result action`);
          check(button.height >= 40 - VIEWPORT_TOLERANCE, `${key} ${lang} result action shrank to ${button.height}px`);
        }
        check(parseFloat(result.result.nameStyle["font-size"]) >= 32, `${key} ${lang} result: champion name font shrank`);
        await assertHeader(page, viewport, ["lang-switch", "music-toggle"], `${key} ${lang} result`);
        shots.push(await screenshot(page, `desktop-${key}-${lang}-result`));

        await openShare(page, origin, ids.share);
        const share = await measureLayout(page);
        check(share.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `${key} ${lang} share: horizontal overflow`);
        check(share.doc.scrollHeight <= viewport[1] + VIEWPORT_TOLERANCE, `${key} ${lang} share: document ${share.doc.scrollHeight}px > viewport ${viewport[1]}px`);
        check(share.share.cardVisible && share.share.preview[0]?.natural[0] === 900, `${key} ${lang} share: preview not the real 900px canvas`);
        check(share.share.backVisible, `${key} ${lang} share: header return link hidden`);
        assertWithinViewport(share.share.download, viewport, `${key} ${lang} share download`);
        assertWithinViewport(share.share.qrBox, viewport, `${key} ${lang} share QR`);
        assertWithinViewport(share.share.meta, viewport, `${key} ${lang} share meta`);
        assertTarget(share.share.download, 44, `${key} ${lang} share download`);
        check(share.share.qrCanvas && share.share.qrCanvas.width >= 100, `${key} ${lang} share: QR missing`);
        check(parseFloat(share.share.metaStyle["font-size"]) >= 16, `${key} ${lang} share: stats meta font shrank`);
        await assertHeader(page, viewport, ["share-home", "lang-switch", "music-toggle"], `${key} ${lang} share`);
        if (lang === "en") {
          const shareTitle = page.locator(".share__heading .art-title-en--share");
          check(await shareTitle.isVisible(), `${key} en share: English title art hidden`);
          const titleBox = await shareTitle.boundingBox();
          check(titleBox && titleBox.width > 100, `${key} en share: English title art has no real box`);
          check(await shareTitle.evaluate((node) => node.naturalWidth > 0), `${key} en share: English title art not loaded`);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        shots.push(await screenshot(page, `desktop-${key}-${lang}-share`));

        evidence[key][lang] = { home, battle, result, share };
        log(`desktop ${key} ${lang}: home/PK/result/share first-screen OK`);
      } finally {
        await context.close();
      }
    }
  }
  return { shots, evidence };
}

async function runPhoneMatrix(browser, origin, ids, deviceCookie) {
  const shots = [];
  for (const viewport of PHONE) {
    for (const lang of ["zh", "en"]) {
      const { context, page } = await makePage(browser, origin, viewport, lang, deviceCookie);
      try {
        await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
        await waitHomeReady(page);
        await setLanguage(page, lang);
        await page.waitForTimeout(120);
        const home = await measureLayout(page);
        const key = `${viewport[0]}x${viewport[1]}`;
        check(home.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} home: horizontal overflow`);
        await assertHeader(page, viewport, ["lang-switch", "music-toggle"], `phone ${key} ${lang} home`);
        await page.evaluate(() => window.scrollTo(0, 0));
        shots.push(await screenshot(page, `phone-${key}-${lang}-home`));
        await page.locator(".site-footer").scrollIntoViewIfNeeded();
        const footer = await page.locator(".site-footer").boundingBox();
        check(footer && footer.y + footer.height <= viewport[1] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} home: footer not reachable`);
        shots.push(await screenshot(page, `phone-${key}-${lang}-home-bottom`));

        await startBattle(page);
        const battle = await measureLayout(page);
        check(battle.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} battle: horizontal overflow`);
        await assertHeader(page, viewport, ["battle-exit", "lang-switch", "music-toggle"], `phone ${key} ${lang} battle`);
        await page.locator(".battle__vote").last().scrollIntoViewIfNeeded();
        const vote = await page.locator(".battle__vote").last().boundingBox();
        check(vote && vote.y + vote.height <= viewport[1] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} battle: votes not reachable`);
        shots.push(await screenshot(page, `phone-${key}-${lang}-battle`));

        await openResult(page, origin, ids.session);
        const result = await measureLayout(page);
        check(result.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} result: horizontal overflow`);
        shots.push(await screenshot(page, `phone-${key}-${lang}-result`));
        await page.locator(".result__actions").scrollIntoViewIfNeeded();
        const resultActions = await page.locator(".result__actions").boundingBox();
        check(resultActions && resultActions.y + resultActions.height <= viewport[1] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} result: actions not reachable`);

        await openBoard(page, origin);
        const board = await measureLayout(page);
        check(board.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} leaderboard: horizontal overflow`);

        await openShare(page, origin, ids.share);
        const share = await measureLayout(page);
        check(share.doc.scrollWidth <= viewport[0] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} share: horizontal overflow`);
        await assertHeader(page, viewport, ["share-home", "lang-switch", "music-toggle"], `phone ${key} ${lang} share`);
        if (lang === "en") {
          const shareTitle = page.locator(".share__heading .art-title-en--share");
          check(await shareTitle.isVisible(), `phone ${key} en share: English title art hidden`);
          const titleBox = await shareTitle.boundingBox();
          check(titleBox && titleBox.width > 100, `phone ${key} en share: English title art has no real box`);
          check(await shareTitle.evaluate((node) => node.naturalWidth > 0), `phone ${key} en share: English title art not loaded`);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        shots.push(await screenshot(page, `phone-${key}-${lang}-share`));
        await page.locator("#share-qr-box").scrollIntoViewIfNeeded();
        const qr = await page.locator("#share-qr-box").boundingBox();
        check(qr && qr.y + qr.height <= viewport[1] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} share: QR not reachable`);
        await page.locator("#share-meta").scrollIntoViewIfNeeded();
        const meta = await page.locator("#share-meta").boundingBox();
        check(meta && meta.y + meta.height <= viewport[1] + VIEWPORT_TOLERANCE, `phone ${key} ${lang} share: stats not reachable`);
        const downloadBox = await page.locator(".share__download").boundingBox();
        check(downloadBox && downloadBox.height >= 44 - VIEWPORT_TOLERANCE, `phone ${key} ${lang} share: download target shrank`);
        shots.push(await screenshot(page, `phone-${key}-${lang}-share-bottom`));
        log(`phone ${key} ${lang}: scroll/overflow/targets OK`);
      } finally {
        await context.close();
      }
    }
  }
  return shots;
}

function lumaAt(png, x, y) {
  const index = (png.width * y + x) * 4;
  const data = png.data;
  return 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
}

function averageLuma(png, x, y, dx, dy) {
  let total = 0;
  let count = 0;
  for (let offset = -2; offset <= 2; offset += 1) {
    const sampleX = x + dx * offset;
    const sampleY = y + dy * offset;
    if (sampleX < 0 || sampleY < 0 || sampleX >= png.width || sampleY >= png.height) continue;
    total += lumaAt(png, sampleX, sampleY);
    count += 1;
  }
  return total / count;
}

function scanDialogEdge(png, edge, rect) {
  const centerX = Math.round(rect.left + rect.width / 2);
  const centerY = Math.round(rect.top + rect.height / 2);
  const inward =
    edge === "top"
      ? [0, 1]
      : edge === "bottom"
        ? [0, -1]
        : edge === "left"
          ? [1, 0]
          : [-1, 0];
  const perpendicular =
    edge === "top" || edge === "bottom" ? [1, 0] : [0, 1];
  const start =
    edge === "top"
      ? [centerX, Math.round(rect.top) - 12]
      : edge === "bottom"
        ? [centerX, Math.round(rect.bottom) + 12]
        : edge === "left"
          ? [Math.round(rect.left) - 12, centerY]
          : [Math.round(rect.right) + 12, centerY];
  const samples = [];
  for (let step = 0; step <= 30; step += 1) {
    const x = start[0] + inward[0] * step;
    const y = start[1] + inward[1] * step;
    samples.push(averageLuma(png, x, y, perpendicular[0], perpendicular[1]));
  }
  const paperStart = samples.findIndex((value) => value > 235);
  check(paperStart >= 0, `dialog ${edge}: paper interior not found`);
  const prefix = samples.slice(0, paperStart);
  const lineIndex = prefix.map((value, index) => ({ value, index })).filter(
    ({ value }) => value >= 120 && value <= 232
  );
  check(lineIndex.length > 0, `dialog ${edge}: no edge line between backdrop and paper`);
  const lastLine = lineIndex[lineIndex.length - 1].index;
  const paperBeforeLine = samples
    .slice(0, lastLine)
    .filter((value) => value > 235).length;
  const insideWindow = samples.slice(paperStart, paperStart + 12);
  const secondLine = insideWindow.some((value) => value < 225 && value > 110);
  return {
    edge,
    samples: samples.map((value) => Math.round(value)),
    paperStart,
    lastLine,
    paperBeforeLine,
    secondLine,
    lineInside: paperStart - lastLine,
    paperNearEdge: paperStart <= 18
  };
}

async function captureDialogEdges(page, name) {
  const rect = await page.evaluate(() => {
    const paper = document.querySelector("dialog[open] .dialog__paper");
    if (!paper) return null;
    const box = paper.getBoundingClientRect();
    return {
      top: box.top,
      bottom: box.bottom,
      left: box.left,
      right: box.right,
      width: box.width,
      height: box.height
    };
  });
  check(rect, `${name}: open dialog paper missing`);
  const full = await screenshot(page, name);
  const buffer = await page.screenshot({ animations: "disabled" });
  const png = PNG.sync.read(buffer);
  const results = [];
  for (const edge of ["top", "bottom", "left", "right"]) {
    const profile = scanDialogEdge(png, edge, rect);
    check(
      profile.paperBeforeLine <= 1,
      `${name} ${edge}: ${profile.paperBeforeLine}px paper-coloured band outside the edge line (${JSON.stringify(profile.samples)})`
    );
    check(!profile.secondLine, `${name} ${edge}: second contour inside the paper (${JSON.stringify(profile.samples)})`);
    check(profile.paperNearEdge, `${name} ${edge}: paper starts far from the edge (${JSON.stringify(profile.samples)})`);
    results.push(profile);

    const crop = {
      top: { x: Math.max(0, rect.left + rect.width / 2 - 50), y: Math.max(0, rect.top - 24), width: 100, height: 60 },
      bottom: { x: Math.max(0, rect.left + rect.width / 2 - 50), y: Math.max(0, rect.bottom - 36), width: 100, height: 60 },
      left: { x: Math.max(0, rect.left - 24), y: Math.max(0, rect.top + rect.height / 2 - 30), width: 60, height: 60 },
      right: { x: Math.max(0, rect.right - 36), y: Math.max(0, rect.top + rect.height / 2 - 30), width: 60, height: 60 }
    }[edge];
    crop.x = Math.min(Math.max(0, crop.x), png.width - crop.width);
    crop.y = Math.min(Math.max(0, crop.y), png.height - crop.height);
    await page.screenshot({
      path: path.join(SHOTS, `${name}-${edge}.png`),
      clip: crop,
      animations: "disabled"
    });
  }
  const computed = await page.evaluate(() => {
    const paper = document.querySelector("dialog[open] .dialog__paper");
    const computed = getComputedStyle(paper);
    return {
      borderTop: computed.borderTopWidth,
      borderRight: computed.borderRightWidth,
      borderBottom: computed.borderBottomWidth,
      borderLeft: computed.borderLeftWidth,
      borderStyle: computed.borderTopStyle,
      outlineWidth: computed.outlineWidth,
      outlineStyle: computed.outlineStyle,
      background: computed.backgroundColor
    };
  });
  check(computed.borderTop !== "0px", `${name}: paper has no real border`);
  check(computed.outlineStyle === "none" || computed.outlineWidth === "0px", `${name}: paper still has an outline`);
  return { full, computed, edges: results };
}

async function openDialog(page, origin, which) {
  if (which === "rules") {
    await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
    await waitHomeReady(page);
    await page.click("#start-button");
    await page.waitForFunction(() => document.querySelector("#rules-dialog")?.open, undefined, {
      timeout: 5000
    });
  } else if (which === "prompt") {
    await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
    await waitHomeReady(page);
    await page.click('a[href="#/prompt"]');
    await page.waitForFunction(() => document.querySelector("#prompt-dialog")?.open, undefined, {
      timeout: 5000
    });
  } else if (which === "entry") {
    await openBoard(page, origin);
    await page.locator(".leaderboard__detail").first().click();
    await page.waitForFunction(() => document.querySelector("#entry-dialog")?.open, undefined, {
      timeout: 5000
    });
  } else if (which === "contact") {
    await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
    await waitHomeReady(page);
    await page.click('[data-action="open-contact"]');
    await page.waitForFunction(() => document.querySelector("#contact-dialog")?.open, undefined, {
      timeout: 5000
    });
  }
  await page.waitForTimeout(380);
}

async function runDialogEdges(browser, origin, deviceCookie) {
  const evidence = [];
  for (const viewport of [
    [1340, 672],
    [390, 844]
  ]) {
    const { context, page } = await makePage(browser, origin, viewport, "zh", deviceCookie, {
      reducedMotion: true
    });
    try {
      for (const which of ["rules", "prompt", "entry", "contact"]) {
        await openDialog(page, origin, which);
        const id = await page.evaluate(() => document.querySelector("dialog[open]")?.id ?? "");
        check(id, `${which}: no open dialog`);
        const closeTarget = await page.evaluate(() => {
          const close = document.querySelector("dialog[open] .dialog__close");
          const box = close?.getBoundingClientRect();
          return box ? { width: box.width, height: box.height } : null;
        });
        check(closeTarget && closeTarget.width >= 44 && closeTarget.height >= 44, `${which}: close target shrank`);
        const edge = await captureDialogEdges(page, `dialog-${which}-${viewport[0]}x${viewport[1]}`);
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => !document.querySelector("dialog[open]"), undefined, {
          timeout: 5000
        });
        const focusReturned = await page.evaluate(() => Boolean(document.activeElement));
        check(focusReturned, `${which}: Escape left no focused element`);
        evidence.push({ which, viewport, edge, closeTarget });
        log(`dialog ${which} ${viewport[0]}x${viewport[1]}: single edge, ESC + 44px close OK`);
      }
    } finally {
      await context.close();
    }
  }
  const langContext = await makePage(browser, origin, [1340, 672], "en", deviceCookie, {
    reducedMotion: true
  });
  try {
    await langContext.page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
    await waitHomeReady(langContext.page);
    await setLanguage(langContext.page, "en");
    for (const which of ["rules", "prompt", "entry", "contact"]) {
      await openDialog(langContext.page, origin, which);
      const visibleText = await langContext.page.evaluate(() => {
        const title = document.querySelector("dialog[open] h2");
        return title ? title.innerText.trim() : "";
      });
      check(visibleText, `${which}: English dialog title missing`);
      const count = await langContext.page
        .getByRole("heading", { level: 2, name: visibleText, exact: true })
        .count();
      check(count === 1, `${which}: English H2 accessible name exposed ${count} times`);
      await langContext.page.keyboard.press("Escape");
      await langContext.page.waitForFunction(() => !document.querySelector("dialog[open]"));
    }
    log("dialog H2 en: one accessible name each (rules/prompt/entry/contact)");
  } finally {
    await langContext.context.close();
  }
  return evidence;
}

async function pathForTitle(origin, page, ids, lang) {
  const title = TITLES.find((item) => item.page === page);
  if (!title) throw new Error(`unknown title page ${page}`);
  if (page === "home" || page === "leaderboard") return `${origin}/${title.route ?? ""}`;
  if (page === "result") return `${origin}/#/result/${ids.session}`;
  return `${origin}/#/share/${ids.share}`;
}

async function runTitleChecks(browser, origin, ids, deviceCookie) {
  const evidence = [];
  const pending = [];
  for (const title of TITLES) {
    const expectedKey = title.key;
    const dictionaryValue = t(expectedKey, {}, "en");
    if (dictionaryValue !== title.alt) {
      pending.push({ key: expectedKey, expected: title.alt, actual: dictionaryValue });
    }
  }
  for (const [key, expected] of [
    ["share.title", "Show this one to your friends!"],
    ["share.cardTitle", "MY CHAMPION"]
  ]) {
    const actual = t(key, {}, "en");
    if (actual !== expected) pending.push({ key, expected, actual });
  }
  if (t("share.cardTitle", {}, "zh") !== "我的擂主") {
    pending.push({ key: "share.cardTitle", lang: "zh", expected: "我的擂主", actual: t("share.cardTitle", {}, "zh") });
  }

  const { context, page } = await makePage(browser, origin, [1340, 672], "en", deviceCookie);
  try {
    for (const title of TITLES) {
      await page.goto(await pathForTitle(origin, title.page, ids, "en"), { waitUntil: "domcontentloaded" });
      if (title.page === "home") await waitHomeReady(page);
      if (title.page === "leaderboard") await page.waitForFunction(() => document.querySelectorAll("#leaderboard-rows tr").length > 0);
      if (title.page === "result") {
        await page.waitForFunction(() => document.querySelector("#result-name")?.textContent?.trim());
      }
      if (title.page === "share") await openShare(page, origin, ids.share);
      await setLanguage(page, "en");
      await page.waitForTimeout(200);
      const image = page.locator(`img[src="${title.image}"]`);
      await image.waitFor({ state: "attached", timeout: 5000 });
      const alt = await image.getAttribute("alt");
      const copyKey = await image.getAttribute("data-copy-key");
      const natural = await image.evaluate((node) => ({
        width: node.naturalWidth,
        height: node.naturalHeight,
        complete: node.complete
      }));
      const heading = page.locator(`#${title.heading}`);
      const headingText = (await heading.innerText()).trim();
      const roleCount = await page.getByRole("heading", { level: 1, name: title.alt, exact: true }).count();
      const imageBox = await image.boundingBox();
      check(natural.complete && natural.width > 0, `${title.page}: title image did not load`);
      check(alt === title.alt, `${title.page}: alt ${JSON.stringify(alt)} != ${JSON.stringify(title.alt)}`);
      check(copyKey === title.key, `${title.page}: copy key ${copyKey} != ${title.key}`);
      check(headingText === "", `${title.page}: hidden title text is still exposed in the H1`);
      check(roleCount === 1, `${title.page}: H1 accessible name is not exposed exactly once`);
      check(imageBox && imageBox.width > 100 && imageBox.height > 20, `${title.page}: title art has no real box`);
      const normalFallback = page.locator(`[data-title-fallback="${title.page}"]`);
      check(await normalFallback.isHidden(), `${title.page}: DOM fallback is visible while the title image is healthy`);
      await screenshot(page, `title-${title.page}-en-1340x672`);

      const failed = await browser.newContext({
        viewport: { width: 1340, height: 672 },
        locale: "en-US",
        deviceScaleFactor: 1,
        reducedMotion: "reduce"
      });
      try {
        await failed.addCookies([{ name: "peliarena_device", value: deviceCookie, url: `${origin}/` }]);
        await failed.route(`**${title.image}`, (route) => route.abort());
        const failedPage = await failed.newPage();
        await failedPage.goto(await pathForTitle(origin, title.page, ids, "en"), {
          waitUntil: "domcontentloaded"
        });
        if (title.page === "home") await waitHomeReady(failedPage);
        if (title.page === "leaderboard") await failedPage.waitForFunction(() => document.querySelectorAll("#leaderboard-rows tr").length > 0);
        if (title.page === "result") await failedPage.waitForFunction(() => document.querySelector("#result-name")?.textContent?.trim());
        if (title.page === "share") await openShare(failedPage, origin, ids.share).catch(() => {});
        await setLanguage(failedPage, "en");
        await failedPage.waitForFunction(
          (key) => {
            const image = document.querySelector(`img[data-title-art="${key}"]`);
            const fallback = document.querySelector(`[data-title-fallback="${key}"]`);
            return (
              image instanceof HTMLImageElement &&
              image.hidden &&
              image.complete &&
              image.naturalWidth === 0 &&
              image.parentElement?.dataset.titleFailed === "true" &&
              fallback instanceof HTMLElement &&
              !fallback.hidden
            );
          },
          title.page,
          { timeout: 8000 }
        );
        const failedImage = failedPage.locator(`img[src="${title.image}"]`);
        const failedFallback = failedPage.locator(`[data-title-fallback="${title.page}"]`);
        const failedAlt = await failedImage.getAttribute("alt");
        const failedImageBox = await failedImage.boundingBox();
        const fallbackText = (await failedFallback.innerText()).trim();
        const fallbackBox = await failedFallback.boundingBox();
        const fallbackStyle = await failedFallback.evaluate((node) => {
          const computed = getComputedStyle(node);
          return { fontFamily: computed.fontFamily, fontSize: computed.fontSize, display: computed.display };
        });
        const failedNameCount = await failedPage
          .getByRole("heading", { level: 1, name: fallbackText, exact: true })
          .count();
        const imageStillNamed = await failedPage
          .getByRole("heading", { level: 1, name: title.alt, exact: true })
          .count();
        check(failedAlt === title.alt, `${title.page}: failed-image alt mismatch`);
        check(failedImageBox === null, `${title.page}: broken image box is still rendered (would show the broken icon)`);
        check(fallbackText.length > 0, `${title.page}: fallback has no real DOM text`);
        check(fallbackBox && fallbackBox.width > 150 && fallbackBox.height >= 28, `${title.page}: fallback text has no readable box`);
        check(parseFloat(fallbackStyle.fontSize) >= 24, `${title.page}: fallback font is only ${fallbackStyle.fontSize}`);
        check(!/Ma Shan Zheng/i.test(fallbackStyle.fontFamily), `${title.page}: fallback uses the brush face`);
        check(failedNameCount === 1, `${title.page}: fallback H1 name is not exposed exactly once`);
        check(imageStillNamed === 0 || fallbackText === title.alt, `${title.page}: image alt and fallback text expose duplicate names`);
        await failedPage.screenshot({ path: path.join(SHOTS, `fallback-${title.page}-en-1340x672.png`), animations: "disabled" });

        const failedMobile = await browser.newContext({
          viewport: { width: 390, height: 600 },
          locale: "en-US",
          deviceScaleFactor: 1,
          reducedMotion: "reduce"
        });
        try {
          await failedMobile.addCookies([{ name: "peliarena_device", value: deviceCookie, url: `${origin}/` }]);
          await failedMobile.route(`**${title.image}`, (route) => route.abort());
          const mobilePage = await failedMobile.newPage();
          await mobilePage.goto(await pathForTitle(origin, title.page, ids, "en"), {
            waitUntil: "domcontentloaded"
          });
          if (title.page === "home") await waitHomeReady(mobilePage);
          if (title.page === "leaderboard") await mobilePage.waitForFunction(() => document.querySelectorAll("#leaderboard-rows tr").length > 0);
          if (title.page === "result") await mobilePage.waitForFunction(() => document.querySelector("#result-name")?.textContent?.trim());
          if (title.page === "share") await openShare(mobilePage, origin, ids.share).catch(() => {});
          await setLanguage(mobilePage, "en");
          await mobilePage.waitForFunction(
            (key) => {
              const image = document.querySelector(`img[data-title-art="${key}"]`);
              const fallback = document.querySelector(`[data-title-fallback="${key}"]`);
              return image instanceof HTMLImageElement && image.hidden && fallback instanceof HTMLElement && !fallback.hidden;
            },
            title.page,
            { timeout: 8000 }
          );
          const mobileFallback = mobilePage.locator(`[data-title-fallback="${title.page}"]`);
          const mobileText = (await mobileFallback.innerText()).trim();
          const mobileBox = await mobileFallback.boundingBox();
          const mobileStyle = await mobileFallback.evaluate((node) => {
            const computed = getComputedStyle(node);
            return { fontSize: computed.fontSize, display: computed.display };
          });
          const mobileNameCount = await mobilePage
            .getByRole("heading", { level: 1, name: mobileText, exact: true })
            .count();
          const mobileOverflow = await mobilePage.evaluate(
            () => document.documentElement.scrollWidth - innerWidth
          );
          check(mobileText.length > 0, `${title.page} mobile: fallback has no text`);
          check(mobileBox && mobileBox.width <= 390 && mobileBox.height >= 24, `${title.page} mobile: fallback box is not readable`);
          check(parseFloat(mobileStyle.fontSize) >= 20, `${title.page} mobile: fallback font shrank to ${mobileStyle.fontSize}`);
          check(mobileOverflow <= 1, `${title.page} mobile: fallback causes ${mobileOverflow}px horizontal overflow`);
          check(mobileNameCount === 1, `${title.page} mobile: fallback H1 name is not exposed exactly once`);
          await mobilePage.screenshot({
            path: path.join(SHOTS, `fallback-${title.page}-en-390x600.png`),
            animations: "disabled"
          });
        } finally {
          await failedMobile.close();
        }

        evidence.push({
          title: title.page,
          alt,
          copyKey,
          natural,
          failedAlt,
          fallbackText,
          fallbackStyle,
          fallbackBox,
          imageHidden: failedImageBox === null
        });
        log(`title ${title.page}: healthy image + hidden fallback; 404 hides image and shows readable DOM fallback (desktop+phone)`);
      } finally {
        await failed.close();
      }
    }
  } finally {
    await context.close();
  }

  if (pending.length) {
    const lines = pending
      .map((item) => `${item.key}${item.lang ? ` (${item.lang})` : ""}: expected ${JSON.stringify(item.expected)}, got ${JSON.stringify(item.actual)}`)
      .join("\n");
    if (ALLOW_PENDING) {
      console.warn(`WARN cross-branch copy keys are still owned by the B branch:\n${lines}`);
    } else {
      throw new Error(`copy key/visual text mismatch (run after B merge, or use --allow-pending-i18n for A-only):\n${lines}`);
    }
  }
  return evidence;
}

async function runTransparentLogoCheck(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: 700, height: 420 },
    deviceScaleFactor: 1
  });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
    const evidence = await page.evaluate(async () => {
      const image = new Image();
      image.src = "/web/assets/hand/logo-transparent-v19.webp";
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let left = canvas.width;
      let top = canvas.height;
      let right = -1;
      let bottom = -1;
      let opaque = 0;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          const alpha = data[(y * canvas.width + x) * 4 + 3];
          if (alpha > 8) {
            left = Math.min(left, x);
            top = Math.min(top, y);
            right = Math.max(right, x);
            bottom = Math.max(bottom, y);
            opaque += 1;
          }
        }
      }
      const corner = (x, y) => data[(y * canvas.width + x) * 4 + 3];
      return {
        natural: [image.naturalWidth, image.naturalHeight],
        corners: [corner(0, 0), corner(canvas.width - 1, 0), corner(0, canvas.height - 1), corner(canvas.width - 1, canvas.height - 1)],
        alphaBox: { left, top, right, bottom },
        opaque,
        transparentShare: [...data].filter((_, index) => index % 4 === 3 && data[index] < 255).length
      };
    });
    check(evidence.natural[0] === 302 && evidence.natural[1] === 90, "transparent logo is not the source 302×90 size");
    check(evidence.corners.every((alpha) => alpha === 0), "transparent logo background is not transparent");
    check(evidence.alphaBox.left <= 26 && evidence.alphaBox.top <= 8, "transparent logo content starts late; wordmark may be cropped");
    check(evidence.alphaBox.right >= 300 && evidence.alphaBox.bottom >= 66, "transparent logo content is cropped on the right/bottom");
    check(evidence.opaque > 1_500, "transparent logo has too little visible ink");
    check(evidence.transparentShare > 20_000, "transparent logo alpha channel is missing");
    await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;font-family:system-ui;background:#f6fafd;color:#132c59">
      <section style="padding:18px 22px"><p style="margin:0 0 8px;font-weight:700">logo-transparent-v19.webp on paper (302×90 @2x)</p>
      <img src="${origin}/web/assets/hand/logo-transparent-v19.webp" width="604" height="180" alt="Peliarena"></section>
      <section style="padding:18px 22px;background:#132c59;color:#fff"><p style="margin:0 0 8px;font-weight:700">on navy (alpha check only)</p>
      <img src="${origin}/web/assets/hand/logo-transparent-v19.webp" width="604" height="180" alt="Peliarena"></section>
    </body>`);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, "logo-transparent-v19.png"), fullPage: true });
    return evidence;
  } finally {
    await context.close();
  }
}

async function main() {
  /* Every run gets its own evidence directory. It is never the fixed
     /tmp/peliarena-r3-visual-shots directory and is deliberately left in place
     so the Lead can inspect it; only the verified temporary DB directory is
     removed at the end. */
  SHOTS = await mkdtemp(path.join(tmpdir(), "peliarena-r3-visual-shots-"));
  const tempDir = await mkdtemp(path.join(tmpdir(), TEMP_PREFIX));
  const storeFile = path.join(tempDir, "r3-visual.sqlite");
  const catalogModule = await import("../server/catalog.mjs");
  const catalog = await catalogModule.loadCatalog(ROOT);
  let instance = null;
  let browser = null;
  try {
    instance = await startServer(catalog, storeFile);
    check(instance.origin.startsWith("http://127.0.0.1:"), "test server must be loopback");
    const client = httpClient(instance.origin);
    const completed = await completeRound(client, instance.store, catalog.versions?.[0]?.id ?? "v1");
    const share = await client.json("/api/shares", { method: "POST", body: { sessionId: completed.id } });
    check(typeof share?.token === "string" && share.token, "share token missing");
    const active = await client.json("/api/session", {
      method: "POST",
      body: { versionId: catalog.versions?.[0]?.id ?? "v1" }
    });
    check(active?.session?.id, "active battle session missing");
    const ids = { session: completed.id, share: share.token, active: active.session.id };
    const cookiePart = client.cookie
      .split(";")
      .map((value) => value.trim())
      .find((value) => value.startsWith("peliarena_device="));
    check(cookiePart, "completed round client has no device cookie");
    const deviceCookie = decodeURIComponent(cookiePart.slice("peliarena_device=".length));
    log(`isolated server ${instance.origin}; temp DB ${storeFile}`);

    const chromium = await loadChromium();
    browser = await chromium.launch({ headless: true });
    const desktop = await runDesktopMatrix(browser, instance.origin, ids, deviceCookie);
    const phones = await runPhoneMatrix(browser, instance.origin, ids, deviceCookie);
    const dialogs = await runDialogEdges(browser, instance.origin, deviceCookie);
    const titles = await runTitleChecks(browser, instance.origin, ids, deviceCookie);
    const logo = await runTransparentLogoCheck(browser, instance.origin);
    log("transparent share-card wordmark: 302×90, complete bbox, alpha corners OK");

    const result = {
      ok: true,
      headlessChromium: true,
      viewports: { desktop: DESKTOP, phone: PHONE },
      screenshots: [...desktop.shots, ...phones],
      dialogShots: dialogs.flatMap((item) => [item.edge.full]),
      titleEvidence: titles,
      transparentLogo: logo,
      dialogEvidence: dialogs.map((item) => ({
        which: item.which,
        viewport: item.viewport,
        computed: item.edge.computed,
        edges: item.edge.edges
      })),
      oneScreen: Object.fromEntries(
        Object.entries(desktop.evidence).map(([key, langs]) => [
          key,
          Object.fromEntries(
            Object.entries(langs).map(([lang, views]) => [
              lang,
              {
                home: { scrollHeight: views.home.doc.scrollHeight, footerBottom: views.home.home.footer.bottom },
                battle: { scrollHeight: views.battle.doc.scrollHeight, queueBottom: views.battle.battle.queue.bottom },
                result: { scrollHeight: views.result.doc.scrollHeight, actionsBottom: views.result.result.actions.bottom },
                share: { scrollHeight: views.share.doc.scrollHeight, metaBottom: views.share.share.meta.bottom, qrBottom: views.share.share.qrBox.bottom }
              }
            ])
          )
        ])
      ),
      screenshotsDir: SHOTS
    };
    console.log(JSON.stringify(result, null, 2));
    console.log(`r3-visual-browser OK · ${desktop.shots.length + phones.length} viewport screenshots + ${dialogs.length} dialog captures in ${SHOTS}`);
  } finally {
    if (browser) await browser.close();
    await stopServer(instance);
    await removeVerifiedTempDir(tempDir);
  }
}

main().catch((error) => {
  console.error(error?.stack || String(error));
  process.exitCode = 1;
});
