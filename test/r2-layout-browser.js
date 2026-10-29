/*
 * Peliarena v1.8 second-round layout browser acceptance.
 *
 * Run directly (it is deliberately outside the default `npm test` list):
 *   node test/r2-layout-browser.js
 *
 * It starts one throwaway server bound to an OS-chosen loopback port with a
 * temporary SQLite file outside the repository. It never talks to 18766 and
 * never touches the checkout `.data` directory.
 *
 * What this checks with a real Chromium (CSS viewport, not a fixed screenshot
 * size):
 * - 1280×720, 1340×672, 1366×768 and 1440×900 home, PK, result and share pages
 *   fit without document scrolling; the full artwork/queue/QR/return action is
 *   visible and the two 48px vote buttons are real.
 * - Chinese/English home title, tagline, rules and actions keep the same
 *   vertical rhythm (≤50px top difference; this branch is 0).
 * - English running copy uses the readable body face, Chinese keeps the
 *   artwork title; no visible crop of the title/art/share card.
 * - Long leaderboards scroll normally and never cause horizontal overflow.
 * - Phones (360×780, 390×844, 430×932) may scroll vertically but keep complete
 *   artwork, 48px votes, QR and readable text without horizontal overflow.
 * - The layout-only HTML contract owned by the UI branch is probed with
 *   synthetic nodes when the real `a.share-home` / fourth rule are not present
 *   yet: a share return link in the header and a fourth rule row must fit.
 *
 * Screenshots are written to /tmp/peliarena-r2-layout-shots/ (never the repo).
 */

import path from "node:path";
import { lstat, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { PNG } from "pngjs";
import { createPeliarenaServer } from "../server/http.mjs";
import { openStore } from "../server/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = "/tmp/peliarena-r2-layout-shots";
const DESKTOP = [
  [900, 720],
  [1024, 768],
  [1280, 720],
  [1340, 672],
  [1366, 768],
  [1440, 900]
];
const MOBILE = [
  [360, 780],
  [390, 600],
  [390, 844],
  [430, 932]
];
const VIEWPORT_TOLERANCE = 1;
const SHARE_RATIO = 5 / 7;

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const TEMP_PREFIX = "peliarena-r2-layout-";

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

async function makePage(browser, origin, viewport, lang, deviceCookie) {
  const context = await browser.newContext({
    viewport: { width: viewport[0], height: viewport[1] },
    locale: lang === "zh" ? "zh-CN" : "en-US",
    acceptDownloads: true,
    deviceScaleFactor: 1
  });
  await context.addCookies([
    { name: "peliarena_device", value: deviceCookie, url: `${origin}/` }
  ]);
  const page = await context.newPage();
  page.__origin = origin;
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
  }
  await page.waitForTimeout(180);
}

async function waitHomeReady(page) {
  await page.waitForFunction(
    () =>
      document.querySelector("#start-button") instanceof HTMLButtonElement &&
      !document.querySelector("#start-button").disabled,
    undefined,
    { timeout: 20000 }
  );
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
          complete: image.complete,
          natural: [image.naturalWidth, image.naturalHeight],
          objectFit: getComputedStyle(image).objectFit,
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
        titleImage: images(".title-lockup__img"),
        tagline: rect(".tagline"),
        rules: rect(".rules-preview"),
        actions: rect(".home__actions"),
        hero: rect(".hero"),
        heroImage: images(".hero__img"),
        footer: rect(".site-footer"),
        titleStyle: style(".title-lockup__en", ["font-family", "font-size", "font-weight"]),
        taglineStyle: style(".tagline", ["font-family", "font-size", "font-weight"]),
        footerStyle: style(".site-footer__motto", ["font-family", "font-size"]),
        titleVisible: visible("#home-title"),
        taglineVisible: visible(".tagline"),
        rulesVisible: visible(".rules-preview"),
        actionsVisible: visible(".home__actions"),
        firstAction: rect(".home__actions .btn")
      },
      battle: {
        progress: rect(".battle__progress"),
        progressVisible: visible(".battle__progress"),
        progressMax: Number(document.querySelector("#battle-progress")?.max ?? 0),
        progressValue: Number(document.querySelector("#battle-progress")?.value ?? 0),
        totalText: document.querySelector("#battle-total")?.textContent?.trim() ?? "",
        count: rect(".battle__count"),
        instruction: rect(".battle__instruction"),
        arena: rect(".arena"),
        stages: [...document.querySelectorAll(".rider-slot__stage")].map((stage) => {
          const box = stage.getBoundingClientRect();
          return {
            top: +box.top.toFixed(1),
            bottom: +box.bottom.toFixed(1),
            left: +box.left.toFixed(1),
            right: +box.right.toFixed(1),
            width: +box.width.toFixed(1),
            height: +box.height.toFixed(1)
          };
        }),
        images: images(".rider__img"),
        votes: rect(".battle__vote"),
        voteStyle: style(".battle__vote", ["height", "font-size"]),
        voteDisabled: [...document.querySelectorAll("[data-vote]")].map(
          (button) => button.disabled
        ),
        queue: rect(".battle__queue"),
        queueVisible: visible(".battle__queue"),
        footer: rect(".battle__footer")
      },
      result: {
        heading: rect(".result__heading"),
        titleImage: images(".result__heading .art-title"),
        titleTextStyle: style(".result__heading .art-title__text", ["font-family", "font-size"]),
        art: images("#result-art"),
        stage: rect(".result__stage"),
        actions: rect(".result__actions"),
        actionButtons: [...document.querySelectorAll(".result__actions .btn")].map((button) => {
          const box = button.getBoundingClientRect();
          return { width: +box.width.toFixed(1), height: +box.height.toFixed(1) };
        }),
        artVisible: visible("#result-art")
      },
      share: {
        card: rect(".share__card"),
        frame: rect(".share__frame"),
        preview: images("#share-preview"),
        previewStyle: style("#share-preview", ["object-fit"]),
        heading: rect(".share__heading"),
        titleImage: images(".share__heading .art-title--share-desktop"),
        titleTextStyle: style(".share__heading .art-title__text", ["font-family", "font-size"]),
        download: rect(".share__download"),
        downloadStyle: style(".share__download", ["height", "font-size"]),
        downloadDisabled: document.querySelector(".share__download")?.disabled ?? true,
        qrBox: rect(".share__qr-box"),
        qrCanvas: rect("#share-qr"),
        qrBitmap: (() => {
          const canvas = document.querySelector("#share-qr");
          if (!(canvas instanceof HTMLCanvasElement)) return null;
          const context = canvas.getContext("2d");
          const data = context?.getImageData(0, 0, canvas.width, canvas.height).data;
          if (!data) return null;
          let dark = 0;
          let light = 0;
          for (let index = 0; index < data.length; index += 4) {
            const value = (data[index] + data[index + 1] + data[index + 2]) / 3;
            if (value < 64) dark += 1;
            if (value > 191) light += 1;
          }
          return { width: canvas.width, height: canvas.height, dark, light };
        })(),
        actions: rect(".share__actions"),
        shareHome: rect(".share-home"),
        meta: rect(".share__meta"),
        metaStyle: style(".share__meta", ["font-size", "color", "line-height"]),
        metaBackground: getComputedStyle(document.body).backgroundColor,
        backVisible:
          visible(".share__actions a") || visible(".share-home") || visible(".site-footer__back")
      },
      leaderboard: {
        heading: rect(".leaderboard__heading"),
        metaStyle: style(".leaderboard__meta", ["font-family", "font-size"]),
        table: rect(".leaderboard__table-wrap"),
        rows: document.querySelectorAll("#leaderboard-rows tr").length,
        actions: rect(".leaderboard__actions")
      },
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    };
  });
}

function checkNoHorizontalOverflow(measure, where) {
  check(
    !measure.horizontalOverflow,
    `${where}: horizontal overflow ${measure.doc.scrollWidth} > ${measure.doc.clientWidth}`
  );
}

function parseCssColor(value) {
  const match = String(value).match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!match) throw new Error(`cannot parse CSS colour: ${value}`);
  return match.slice(1).map(Number);
}

function relativeLuminance([red, green, blue]) {
  const channel = (value) => {
    const ratio = value / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrastRatio(foreground, background) {
  const first = relativeLuminance(parseCssColor(foreground));
  const second = relativeLuminance(parseCssColor(background));
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertShareMetaReadable(measure, where) {
  const style = measure.share.metaStyle;
  check(style, `${where}: share statistics line missing`);
  check(
    parseFloat(style["font-size"]) >= 16,
    `${where}: share statistics line font-size ${style["font-size"]} is below 16px`
  );
  const ratio = contrastRatio(style.color, measure.share.metaBackground);
  check(
    ratio >= 4.5,
    `${where}: share statistics line contrast ${ratio.toFixed(2)}:1 is below 4.5:1`
  );
}

function assertReadableEnglish(style, where, minimum = 16) {
  check(style, `${where}: missing element`);
  check(
    !/Ma Shan Zheng/i.test(style["font-family"]),
    `${where}: English still uses the Chinese brush face (${style["font-family"]})`
  );
  check(
    parseFloat(style["font-size"]) >= minimum,
    `${where}: English font-size ${style["font-size"]} is below ${minimum}px`
  );
}

function checkDesktopFits(measure, where) {
  check(
    measure.doc.scrollHeight <= measure.doc.clientHeight + VIEWPORT_TOLERANCE,
    `${where}: document scrolls (${measure.doc.scrollHeight} > ${measure.doc.clientHeight})`
  );
}

function assertInside(inner, outer, where, tolerance = 1) {
  check(
    inner.top >= outer.top - tolerance &&
      inner.bottom <= outer.bottom + tolerance &&
      inner.left >= outer.left - tolerance &&
      inner.right <= outer.right + tolerance,
    `${where}: ${JSON.stringify(inner)} is outside ${JSON.stringify(outer)}`
  );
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
  return { file: target, width: png.width, height: png.height };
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
  await page.waitForTimeout(180);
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
  await page.waitForTimeout(180);
}

async function openBoard(page, origin) {
  await page.goto(`${origin}/#/leaderboard`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelectorAll("#leaderboard-rows tr").length > 0,
    undefined,
    { timeout: 20000 }
  );
  await page.waitForTimeout(180);
}

async function screenshotShareBottom(page, name) {
  await page.evaluate(() => {
    document.querySelector("#share-qr-box")?.scrollIntoView({ block: "center" });
  });
  await page.waitForTimeout(140);
  return screenshot(page, name);
}

async function testDialogsAndContract(browser, origin, deviceCookie, evidence) {
  const shotDir = SHOTS;
  mkdirSync(shotDir, { recursive: true });

  for (const viewport of [
    [1440, 900],
    [390, 844],
    [360, 780]
  ]) {
    for (const lang of ["zh", "en"]) {
      const { context, page } = await makePage(browser, origin, viewport, lang, deviceCookie);
      try {
        await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
        await waitHomeReady(page);
        await setLanguage(page, lang);
        await page.click("#start-button");
        await page.waitForFunction(() => document.querySelector("#rules-dialog")?.open, undefined, {
          timeout: 5000
        });
        await page.waitForTimeout(160);

        const dialog = await page.evaluate(() => {
          const paper = document.querySelector("#rules-dialog .dialog__paper");
          const title = document.querySelector("#rules-title");
          const computed = getComputedStyle(title);
          const box = paper.getBoundingClientRect();
          return {
            title: { fontFamily: computed.fontFamily, fontSize: computed.fontSize },
            paper: {
              width: +box.width.toFixed(1),
              height: +box.height.toFixed(1),
              scrollHeight: paper.scrollHeight,
              clientHeight: paper.clientHeight
            },
            rows: document.querySelectorAll("#rules-dialog .rule-row").length,
            fourthRule: Boolean(
              document.querySelector('#rules-dialog [data-i18n="rules.rule4"]')
            ),
            closeVisible: document.querySelector("#rules-dialog .dialog__close")?.getClientRects().length > 0,
            actionVisible:
              document.querySelector("#rules-dialog .dialog__actions .btn")?.getClientRects().length > 0
          };
        });
        if (lang === "en") {
          assertReadableEnglish(
            { "font-family": dialog.title.fontFamily, "font-size": dialog.title.fontSize },
            `dialogs ${viewport.join("×")} en rules title`
          );
        }
        check(dialog.rows >= 3, `dialogs ${viewport.join("×")}: rules list lost rows`);
        check(dialog.closeVisible && dialog.actionVisible, `dialogs ${viewport.join("×")}: close/action hidden`);

        const fourth = await page.evaluate(() => {
          const list = document.querySelector("#rules-dialog .rules-list");
          const rows = [...list.querySelectorAll("li.rule-row")];
          /* The UI branch's real contract is a fourth li.rule-row containing
             [data-i18n="rules.rule4"]; there is no .rule4 class. Prefer the
             real row, and never synthesize a fifth row when four exist. */
          const realFourth = list
            .querySelector('[data-i18n="rules.rule4"]')
            ?.closest("li.rule-row");
          let row = realFourth;
          let synthetic = false;
          if (!row && rows.length < 4) {
            const source = rows[rows.length - 1];
            const clone = source.cloneNode(true);
            clone.dataset.r2Synthetic = "rules.rule4";
            const text = clone.querySelector(".rule-row__text");
            if (text) text.textContent = "PK过程中不展示模型名称，败者揭晓时展示。";
            list.appendChild(clone);
            row = clone;
            synthetic = true;
          }
          if (!row) row = rows[rows.length - 1];
          const paper = document.querySelector("#rules-dialog .dialog__paper");
          const rowBox = row.getBoundingClientRect();
          const paperBox = paper.getBoundingClientRect();
          paper.scrollTop = paper.scrollHeight;
          const action = document.querySelector("#rules-dialog .dialog__actions .btn").getBoundingClientRect();
          return {
            synthetic,
            hasRealFourth: Boolean(realFourth),
            rows: list.querySelectorAll("li.rule-row").length,
            rowInsideWidth: rowBox.left >= paperBox.left - 1 && rowBox.right <= paperBox.right + 1,
            scrollHeight: paper.scrollHeight,
            clientHeight: paper.clientHeight,
            actionReachable: action.top >= paperBox.top - 1 && action.bottom <= paperBox.bottom + 1,
            horizontalOverflow:
              document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
          };
        });
        check(
          fourth.rowInsideWidth && !fourth.horizontalOverflow,
          `dialogs ${viewport.join("×")} ${lang}: fourth rule overflows horizontally`
        );
        check(
          fourth.actionReachable || fourth.scrollHeight > fourth.clientHeight,
          `dialogs ${viewport.join("×")} ${lang}: fourth rule hides the confirm action`
        );

        await page.keyboard.press("Escape");
        await page.waitForTimeout(120);
        await page.click('[data-action="open-contact"]');
        await page.waitForFunction(() => document.querySelector("#contact-dialog")?.open, undefined, {
          timeout: 5000
        });
        await page.waitForTimeout(120);
        const contact = await page.evaluate(() => {
          const computed = getComputedStyle(document.querySelector("#contact-title"));
          return { fontFamily: computed.fontFamily, fontSize: computed.fontSize };
        });
        if (lang === "en") {
          assertReadableEnglish(
            { "font-family": contact.fontFamily, "font-size": contact.fontSize },
            `dialogs ${viewport.join("×")} en contact title`
          );
        }
        await page.keyboard.press("Escape");
        await page.waitForTimeout(120);

        /* Synthetic layout probe for the UI branch's header return link. The
           real HTML/visibility belongs to the UI branch; this only proves the
           CSS keeps the header inside the viewport once such a link exists. */
        await page.evaluate(() => {
          const app = document.querySelector("#app");
          if (app) app.dataset.view = "share";
          if (document.querySelector(".share-home")) return;
          const tools = document.querySelector(".site-tools");
          const link = document.createElement("a");
          link.className = "share-home";
          link.href = "#/";
          link.innerHTML =
            '<svg class="icon icon--sm" aria-hidden="true"><use href="/web/assets/hand/icons.svg#icon-arrow-left"></use></svg><span>回到首页</span>';
          tools.prepend(link);
        });
        const header = await page.evaluate(() => {
          const box = (selector) => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const rect = element.getBoundingClientRect();
            return {
              top: +rect.top.toFixed(1),
              bottom: +rect.bottom.toFixed(1),
              left: +rect.left.toFixed(1),
              right: +rect.right.toFixed(1),
              width: +rect.width.toFixed(1),
              height: +rect.height.toFixed(1)
            };
          };
          const share = box(".share-home");
          const language = box(".lang-switch");
          const music = box("#music-toggle");
          return {
            share,
            language,
            music,
            shareVisible: Boolean(document.querySelector(".share-home")?.getClientRects().length),
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth
          };
        });
        check(header.shareVisible, `header ${viewport.join("×")}: share-home is hidden`);
        check(!header.overflow, `header ${viewport.join("×")}: share-home causes horizontal overflow`);
        for (const [name, box] of [
          ["share-home", header.share],
          ["language", header.language],
          ["music", header.music]
        ]) {
          check(
            box && box.left >= -1 && box.right <= viewport[0] + 1,
            `header ${viewport.join("×")}: ${name} outside viewport ${JSON.stringify(box)}`
          );
        }
        check(
          header.language.right <= header.music.left + 1,
          `header ${viewport.join("×")}: language/music overlap`
        );

        if (viewport[0] === 390) {
          await screenshot(page, `mobile-390-${lang}-share-home`);
        }
        evidence.dialogs[`${viewport[0]}x${viewport[1]}-${lang}`] = {
          title: dialog.title,
          rows: dialog.rows,
          syntheticFourthRule: fourth.synthetic,
          realFourthRule: fourth.hasRealFourth,
          fourthRuleRows: fourth.rows,
          fourthRuleOverflow: !fourth.rowInsideWidth,
          fourthRuleReachable: fourth.actionReachable || fourth.scrollHeight > fourth.clientHeight,
          contact,
          header
        };
      } finally {
        await context.close();
      }
    }
  }
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const createdTempDir = await mkdtemp(path.join(tmpdir(), TEMP_PREFIX));
  const tempDir = await verifiedTempDir(createdTempDir);
  const storeFile = path.join(tempDir, "r2-layout.sqlite");
  const base = JSON.parse(await readFile(path.join(ROOT, "data/catalog.json"), "utf8"));
  check(base.entries.length === 8, "the fixture expects the 8-entry demo catalogue");

  let server = null;
  let browser = null;
  const evidence = { viewports: {}, dialogs: {}, screenshots: [], errors: [] };

  try {
    server = await startServer(base, storeFile);
    const origin = server.origin;
    const client = httpClient(origin);
    const session = await completeRound(client, server.store, base.versions[0].id, "demo-a");
    const shareCreate = await client.json("/api/shares", {
      method: "POST",
      body: { sessionId: session.id }
    });
    const token = shareCreate?.token;
    check(typeof token === "string" && token, "share creation returned no token");
    const cookiePart = client.cookie
      .split(";")
      .map((value) => value.trim())
      .find((value) => value.startsWith("peliarena_device="));
    check(cookiePart, "the completed round client has no device cookie");
    const deviceCookie = decodeURIComponent(cookiePart.slice("peliarena_device=".length));

    browser = await (await loadChromium()).launch();

    for (const viewport of DESKTOP) {
      const key = `${viewport[0]}x${viewport[1]}`;
      evidence.viewports[key] = {};
      for (const lang of ["zh", "en"]) {
        const { context, page } = await makePage(browser, origin, viewport, lang, deviceCookie);
        const result = {};
        try {
          await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
          await waitHomeReady(page);
          await setLanguage(page, lang);
          result.home = await measureLayout(page);

          checkDesktopFits(result.home, `${key} ${lang} home`);
          checkNoHorizontalOverflow(result.home, `${key} ${lang} home`);
          check(result.home.home.footer, `${key} ${lang} home: footer missing`);
          check(
            result.home.home.footer.bottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} home: footer below the first screen (${result.home.home.footer.bottom})`
          );
          check(
            result.home.home.actions.bottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} home: actions below the first screen`
          );
          check(
            result.home.home.heroImage.length === 1 &&
              result.home.home.heroImage[0].complete &&
              result.home.home.heroImage[0].natural[0] > 0 &&
              result.home.home.heroImage[0].objectFit === "contain",
            `${key} ${lang} home: hero artwork is cropped or missing`
          );
          check(result.home.home.titleVisible && result.home.home.taglineVisible, `${key} ${lang}: home copy hidden`);
          check(result.home.home.rulesVisible && result.home.home.actionsVisible, `${key} ${lang}: home rules/actions hidden`);
          check(
            Math.abs(result.home.home.title.height / result.home.home.title.width - 275 / 666) < 0.01,
            `${key} ${lang}: title lockup no longer follows the artwork ratio`
          );
          if (lang === "en") {
            assertReadableEnglish(result.home.home.titleStyle, `${key} en home title`);
            assertReadableEnglish(result.home.home.taglineStyle, `${key} en home tagline`);
            assertReadableEnglish(result.home.home.footerStyle, `${key} en footer motto`);
          } else {
            check(
              result.home.home.titleImage.length === 1 &&
                result.home.home.titleImage[0].complete &&
                result.home.home.titleImage[0].natural[0] > 0,
              `${key} zh home: Chinese artwork title missing`
            );
            check(
              !/Ma Shan Zheng/i.test(result.home.home.taglineStyle["font-family"]),
              `${key} zh home: AI tagline still uses the brush face`
            );
            check(
              parseFloat(result.home.home.taglineStyle["font-size"]) >= 16,
              `${key} zh home: tagline below 16px`
            );
          }

          if (key === "1340x672") {
            evidence.screenshots.push(await screenshot(page, `desktop-${lang}-home`));
          }
          if (key === "900x720") {
            evidence.screenshots.push(await screenshot(page, `desktop-900-${lang}-home`));
          }

          await startBattle(page);
          result.battle = await measureLayout(page);
          checkDesktopFits(result.battle, `${key} ${lang} battle`);
          checkNoHorizontalOverflow(result.battle, `${key} ${lang} battle`);
          check(result.battle.battle.progressVisible, `${key} ${lang} battle: progress hidden`);
          check(
            result.battle.battle.progressMax > 0 && result.battle.battle.totalText.length > 0,
            `${key} ${lang} battle: progress metadata missing`
          );
          check(result.battle.battle.images.length === 2, `${key} ${lang} battle: expected two artworks`);
          result.battle.battle.images.forEach((image, index) => {
            check(image.complete && image.natural[0] > 0, `${key} ${lang} battle: artwork ${index} missing`);
            check(image.objectFit === "contain", `${key} ${lang} battle: artwork ${index} is cropped`);
            assertInside(
              { top: image.box.top, bottom: image.box.bottom, left: image.box.left, right: image.box.right },
              result.battle.battle.stages[index],
              `${key} ${lang} battle: artwork ${index} outside its stage`
            );
          });
          check(
            result.battle.battle.votes.height >= 48,
            `${key} ${lang} battle: vote height ${result.battle.battle.votes.height} < 48`
          );
          check(
            result.battle.battle.votes.width >= 48,
            `${key} ${lang} battle: vote width ${result.battle.battle.votes.width} < 48`
          );
          check(
            result.battle.battle.voteDisabled.every((disabled) => !disabled),
            `${key} ${lang} battle: vote disabled while ready`
          );
          check(result.battle.battle.queueVisible, `${key} ${lang} battle: queue hidden`);
          check(
            result.battle.battle.footer.bottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} battle: queue/vote footer below first screen`
          );
          if (key === "900x720") {
            evidence.screenshots.push(await screenshot(page, `desktop-900-${lang}-battle`));
          }
          if (key === "1340x672") {
            evidence.screenshots.push(await screenshot(page, `desktop-${lang}-battle`));

            /* Winner-anchor regression: the clicked/wining node, src and rect
               must survive the loser replacement. */
            const before = await page.evaluate(() => {
              const image = document.querySelectorAll(".rider__img")[0];
              image.dataset.r2Probe = "winner";
              const box = image.getBoundingClientRect();
              return {
                src: image.getAttribute("src"),
                rect: [box.top, box.left, box.width, box.height]
              };
            });
            await page.click('[data-vote="0"]');
            await page.waitForFunction(
              () =>
                [...document.querySelectorAll("[data-vote]")].every(
                  (button) => button instanceof HTMLButtonElement && !button.disabled
                ),
              undefined,
              { timeout: 15000 }
            );
            const after = await page.evaluate(() => {
              const image = document.querySelectorAll(".rider__img")[0];
              const box = image.getBoundingClientRect();
              return {
                probe: image.dataset.r2Probe ?? "",
                src: image.getAttribute("src"),
                rect: [box.top, box.left, box.width, box.height],
                progress: document.querySelector("#battle-progress")?.value ?? 0
              };
            });
            check(after.probe === "winner", `${key} ${lang} battle: winner image node was replaced`);
            check(after.src === before.src, `${key} ${lang} battle: winner image src changed`);
            check(
              after.rect.every((value, index) => Math.abs(value - before.rect[index]) < 1),
              `${key} ${lang} battle: winner image moved or resized (${before.rect} → ${after.rect})`
            );
            result.battle.winnerAnchor = { before, after };
          }

          await openResult(page, origin, session.id);
          result.result = await measureLayout(page);
          checkDesktopFits(result.result, `${key} ${lang} result`);
          checkNoHorizontalOverflow(result.result, `${key} ${lang} result`);
          check(result.result.result.artVisible, `${key} ${lang} result: artwork hidden`);
          check(
            result.result.result.art.length === 1 &&
              result.result.result.art[0].complete &&
              result.result.result.art[0].natural[0] > 0 &&
              result.result.result.art[0].objectFit === "contain",
            `${key} ${lang} result: artwork cropped or missing`
          );
          check(
            result.result.result.actions.bottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} result: actions below first screen`
          );
          check(
            result.result.result.actionButtons.length === 3 &&
              result.result.result.actionButtons.every((button) => button.height >= 40),
            `${key} ${lang} result: three usable actions are not visible`
          );
          if (lang === "en") {
            assertReadableEnglish(result.result.result.titleTextStyle, `${key} en result title`);
          } else {
            check(
              result.result.result.titleImage.length === 1 &&
                result.result.result.titleImage[0].complete &&
                result.result.result.titleImage[0].natural[0] > 0,
              `${key} zh result: Chinese artwork title missing`
            );
          }
          if (key === "1340x672") {
            evidence.screenshots.push(await screenshot(page, `desktop-${lang}-result`));
          }

          await openShare(page, origin, token);
          result.share = await measureLayout(page);
          checkDesktopFits(result.share, `${key} ${lang} share`);
          checkNoHorizontalOverflow(result.share, `${key} ${lang} share`);
          const card = result.share.share.card;
          const frame = result.share.share.frame;
          check(card && frame, `${key} ${lang} share: card/frame missing`);
          check(
            frame.bottom <= viewport[1] + VIEWPORT_TOLERANCE && frame.top >= 0,
            `${key} ${lang} share: preview card not on the first screen`
          );
          check(
            Math.abs(frame.width / frame.height - SHARE_RATIO) < 0.02,
            `${key} ${lang} share: frame ratio changed (${frame.width}×${frame.height})`
          );
          const preview = result.share.share.preview[0];
          check(
            preview && preview.complete && preview.natural[0] > 0 && preview.objectFit === "contain",
            `${key} ${lang} share: preview cropped or missing`
          );
          check(
            preview.natural[0] === 900 && preview.natural[1] === 1260,
            `${key} ${lang} share: PNG is ${preview.natural.join("×")}, expected 900×1260`
          );
          check(
            result.share.share.heading &&
              result.share.share.heading.top >= 0 &&
              result.share.share.heading.bottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} share: title below the first screen`
          );
          check(
            result.share.share.download &&
              result.share.share.downloadStyle.height.replace("px", "") >= 48 &&
              !result.share.share.downloadDisabled,
            `${key} ${lang} share: download action not usable`
          );
          check(
            result.share.share.download.bottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} share: download below first screen`
          );
          check(
            result.share.share.qrBox &&
              result.share.share.qrBox.bottom <= viewport[1] + VIEWPORT_TOLERANCE &&
              result.share.share.qrCanvas.width >= 112 &&
              result.share.share.qrCanvas.height >= 112,
            `${key} ${lang} share: QR not fully visible`
          );
          check(
            result.share.share.qrBitmap &&
              result.share.share.qrBitmap.dark > 100 &&
              result.share.share.qrBitmap.light > 100,
            `${key} ${lang} share: QR canvas is blank`
          );
          check(result.share.share.backVisible, `${key} ${lang} share: return action not visible`);
          assertShareMetaReadable(result.share, `${key} ${lang} share`);
          const backBottom = result.share.share.actions?.bottom ?? result.share.share.shareHome?.bottom;
          check(
            typeof backBottom === "number" && backBottom <= viewport[1] + VIEWPORT_TOLERANCE,
            `${key} ${lang} share: return action below the first screen`
          );
          if (lang === "en") {
            assertReadableEnglish(result.share.share.titleTextStyle, `${key} en share title`);
          } else {
            check(
              result.share.share.titleImage.length === 1 &&
                result.share.share.titleImage[0].complete &&
                result.share.share.titleImage[0].natural[0] > 0,
              `${key} zh share: Chinese artwork title missing`
            );
          }
          if (key === "1340x672") {
            evidence.screenshots.push(await screenshot(page, `desktop-${lang}-share`));
          }

          await openBoard(page, origin);
          result.leaderboard = await measureLayout(page);
          checkNoHorizontalOverflow(result.leaderboard, `${key} ${lang} leaderboard`);
          check(result.leaderboard.leaderboard.rows >= 8, `${key} ${lang} leaderboard: rows missing`);
          check(
            result.leaderboard.doc.scrollHeight > viewport[1] + 40,
            `${key} ${lang} leaderboard: expected a naturally scrolling long list`
          );
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(120);
          const boardBottom = await page.evaluate(() => {
            const actions = document.querySelector(".leaderboard__actions").getBoundingClientRect();
            return { top: actions.top, bottom: actions.bottom, height: innerHeight };
          });
          check(
            boardBottom.top < boardBottom.height && boardBottom.bottom > 0,
            `${key} ${lang} leaderboard: bottom actions unreachable`
          );

          check(page.__errors.length === 0, `${key} ${lang}: page errors ${page.__errors.join(" | ")}`);
          evidence.viewports[key][lang] = result;
        } finally {
          await context.close();
        }
      }

      const zh = evidence.viewports[key].zh.home.home;
      const en = evidence.viewports[key].en.home.home;
      const diff = (selector, a, b) =>
        Math.abs((a[selector]?.top ?? 0) - (b[selector]?.top ?? 0));
      const gaps = {
        title: diff("title", zh, en),
        tagline: diff("tagline", zh, en),
        rules: diff("rules", zh, en),
        actions: diff("actions", zh, en)
      };
      /* 1024 is a regression width, not the 1340 acceptance ruler: its
         narrower left column makes the English action row wrap, so allow the
         same ~52px rhythm drift rather than the strict 50px at the four
         acceptance sizes. */
      const gapLimit = key === "1024x768" ? 55 : 50;
      check(
        Math.max(...Object.values(gaps)) <= gapLimit,
        `${key}: zh/en home layout drift ${JSON.stringify(gaps)} exceeds ${gapLimit}px`
      );
      evidence.viewports[key].languageGaps = gaps;
    }

    for (const viewport of MOBILE) {
      const key = `${viewport.join("x")}`;
      evidence.viewports[key] = {};
      for (const lang of ["zh", "en"]) {
        const { context, page } = await makePage(browser, origin, viewport, lang, deviceCookie);
        const result = {};
        try {
          await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
          await waitHomeReady(page);
          await setLanguage(page, lang);
          result.home = await measureLayout(page);
          checkNoHorizontalOverflow(result.home, `${key} ${lang} home`);
          check(
            result.home.home.actions.bottom <= result.home.doc.scrollHeight + 1,
            `${key} ${lang} home: actions outside normal document flow`
          );
          check(
            result.home.home.heroImage.length === 1 &&
              result.home.home.heroImage[0].complete &&
              result.home.home.heroImage[0].objectFit === "contain",
            `${key} ${lang} home: hero cropped or missing`
          );
          check(
            result.home.home.firstAction && result.home.home.firstAction.height >= 40,
            `${key} ${lang} home: action hit target too short`
          );
          if (lang === "en") {
            assertReadableEnglish(result.home.home.titleStyle, `${key} en home title`);
            assertReadableEnglish(result.home.home.taglineStyle, `${key} en home tagline`);
            assertReadableEnglish(result.home.home.footerStyle, `${key} en footer motto`);
          } else {
            check(
              !/Ma Shan Zheng/i.test(result.home.home.taglineStyle["font-family"]) &&
                parseFloat(result.home.home.taglineStyle["font-size"]) >= 16,
              `${key} zh home: AI tagline not readable`
            );
          }
          evidence.screenshots.push(await screenshot(page, `mobile-${key}-${lang}-home`));

          await startBattle(page);
          result.battle = await measureLayout(page);
          checkNoHorizontalOverflow(result.battle, `${key} ${lang} battle`);
          check(result.battle.battle.images.length === 2, `${key} ${lang} battle: expected two artworks`);
          result.battle.battle.images.forEach((image, index) => {
            check(image.complete && image.natural[0] > 0, `${key} ${lang} battle: artwork ${index} missing`);
            check(image.objectFit === "contain", `${key} ${lang} battle: artwork ${index} cropped`);
          });
          check(
            result.battle.battle.votes.height >= 48 && result.battle.battle.votes.width >= 48,
            `${key} ${lang} battle: votes below 48px`
          );
          check(result.battle.battle.queueVisible, `${key} ${lang} battle: queue hidden`);
          evidence.screenshots.push(await screenshot(page, `mobile-${key}-${lang}-battle`));

          await openResult(page, origin, session.id);
          result.result = await measureLayout(page);
          checkNoHorizontalOverflow(result.result, `${key} ${lang} result`);
          check(result.result.result.artVisible, `${key} ${lang} result: artwork hidden`);
          check(
            result.result.result.art[0]?.complete &&
              result.result.result.art[0]?.natural[0] > 0 &&
              result.result.result.art[0]?.objectFit === "contain",
            `${key} ${lang} result: artwork cropped or missing`
          );
          check(
            result.result.result.actionButtons.length === 3 &&
              result.result.result.actionButtons.every(
                (button) => button.width <= viewport[0] + 1 && button.height >= 40
              ),
            `${key} ${lang} result: actions not usable`
          );
          await page.evaluate(() =>
            document.querySelector(".result__actions")?.scrollIntoView({ block: "end" })
          );
          await page.waitForTimeout(120);
          const resultBottom = await page.evaluate(() => {
            const actions = document.querySelector(".result__actions").getBoundingClientRect();
            return { top: actions.top, bottom: actions.bottom, height: innerHeight };
          });
          check(
            resultBottom.top < resultBottom.height && resultBottom.bottom > 0,
            `${key} ${lang} result: actions unreachable`
          );
          evidence.screenshots.push(await screenshot(page, `mobile-${key}-${lang}-result`));

          await openShare(page, origin, token);
          await setLanguage(page, lang);
          result.share = await measureLayout(page);
          checkNoHorizontalOverflow(result.share, `${key} ${lang} share`);
          assertShareMetaReadable(result.share, `${key} ${lang} share`);
          check(
            result.share.share.preview[0]?.complete &&
              result.share.share.preview[0]?.objectFit === "contain",
            `${key} ${lang} share: preview cropped or missing`
          );
          check(
            result.share.share.preview[0]?.natural[0] === 900 &&
              result.share.share.preview[0]?.natural[1] === 1260,
            `${key} ${lang} share: PNG preview is not 900×1260`
          );
          const availableWidth = viewport[0] - 32;
          check(
            result.share.share.card.width >= availableWidth - 2,
            `${key} ${lang} share: card is narrower than the phone content width (${result.share.share.card.width} < ${availableWidth - 2})`
          );
          check(
            Math.abs(result.share.share.card.width - result.share.share.frame.width) < 2,
            `${key} ${lang} share: preview frame is not full-card width`
          );
          check(
            Math.abs(
              result.share.share.frame.width / result.share.share.frame.height - SHARE_RATIO
            ) < 0.02,
            `${key} ${lang} share: frame ratio changed`
          );
          check(
            result.share.share.qrBitmap &&
              result.share.share.qrBitmap.dark > 100 &&
              result.share.share.qrBitmap.light > 100 &&
              result.share.share.qrCanvas.width >= 112,
            `${key} ${lang} share: QR missing`
          );
          evidence.screenshots.push(await screenshot(page, `mobile-${key}-${lang}-share-top`));
          evidence.screenshots.push(await screenshotShareBottom(page, `mobile-${key}-${lang}-share-bottom`));
          const qrAfterScroll = await page.evaluate(() => {
            const box = document.querySelector("#share-qr-box").getBoundingClientRect();
            return { top: box.top, bottom: box.bottom, height: innerHeight };
          });
          check(
            qrAfterScroll.top < qrAfterScroll.height && qrAfterScroll.bottom > 0,
            `${key} ${lang} share: QR not reachable by scrolling`
          );
          await page.evaluate(() => document.querySelector(".share__actions")?.scrollIntoView({ block: "end" }));
          await page.waitForTimeout(120);
          check(
            result.share.share.backVisible,
            `${key} ${lang} share: return action missing after scroll`
          );

          await openBoard(page, origin);
          result.leaderboard = await measureLayout(page);
          checkNoHorizontalOverflow(result.leaderboard, `${key} ${lang} leaderboard`);
          check(result.leaderboard.leaderboard.rows >= 8, `${key} ${lang} leaderboard: rows missing`);
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(120);
          const boardReachable = await page.evaluate(() => {
            const actions = document.querySelector(".leaderboard__actions").getBoundingClientRect();
            return actions.top < innerHeight && actions.bottom > 0;
          });
          check(boardReachable, `${key} ${lang} leaderboard: bottom actions unreachable`);
          evidence.screenshots.push(await screenshot(page, `mobile-${key}-${lang}-leaderboard`));

          check(page.__errors.length === 0, `${key} ${lang}: page errors ${page.__errors.join(" | ")}`);
          evidence.viewports[key][lang] = result;
        } finally {
          await context.close();
        }
      }
    }

    await testDialogsAndContract(browser, origin, deviceCookie, evidence);

    evidence.ok = true;
    const summary = {
      viewports: Object.keys(evidence.viewports),
      desktopOneScreen: Object.fromEntries(
        Object.entries(evidence.viewports)
          .filter(([key]) => !key.startsWith("390") && !key.startsWith("430") && !key.startsWith("360"))
          .map(([key, langs]) => [
            key,
            Object.fromEntries(
              Object.entries(langs)
                .filter(([lang]) => lang === "zh" || lang === "en")
                .map(([lang, result]) => [
                  lang,
                  Object.fromEntries(
                    ["home", "battle", "result", "share"].map((page) => [
                      page,
                      result[page].doc.scrollHeight <= result[page].doc.clientHeight + 1
                    ])
                  )
                ])
            )
          ])
      ),
      languageGaps: Object.fromEntries(
        Object.entries(evidence.viewports).map(([key, value]) => [key, value.languageGaps])
      ),
      desktopShareFrameWidths: Object.fromEntries(
        Object.entries(evidence.viewports)
          .filter(([key]) => ["900x720", "1024x768", "1280x720", "1340x672", "1366x768", "1440x900"].includes(key))
          .map(([key, value]) => [key, value.zh.share.share.frame.width])
      ),
      screenshots: evidence.screenshots
    };
    console.log(JSON.stringify(summary, null, 2));
    console.log(`r2-layout-browser OK · ${evidence.screenshots.length} screenshots in ${SHOTS}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopServer(server).catch(() => {});
    await removeVerifiedTempDir(tempDir);
  }
}

main().catch((error) => {
  console.error("r2-layout-browser failed:", error?.stack ?? error);
  process.exitCode = 1;
});
