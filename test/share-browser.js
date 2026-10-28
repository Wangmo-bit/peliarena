/*
 * P3 share/result browser acceptance (Playwright CLI `run-code` function).
 *
 * Run against a throwaway demo server that uses its own temporary SQLite file
 * and a random loopback port, and open the CLI session at
 *   http://127.0.0.1:<port>/?share-test=1
 * then:
 *   playwright-cli --session <unique> open "http://127.0.0.1:<port>/?share-test=1"
 *   playwright-cli --session <unique> --raw run-code --filename=test/share-browser.js
 *
 * The script refuses to vote unless the origin is loopback, the URL carries the
 * explicit `share-test=1` marker and /api/meta reports demo mode. It creates two
 * fresh snapshots through the real HTTP API (7 wins and 1 win), so it never
 * depends on the live/integration `100.126.155.102:18766` data or hard-coded
 * tokens.
 */
async page => {
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const hex = (bytes) =>
    [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");

  const base = new URL(page.url());
  const origin = base.origin;
  check(
    base.protocol === "http:" && (base.hostname === "127.0.0.1" || base.hostname === "localhost"),
    `refusing to vote outside an isolated loopback demo server: ${origin}`
  );
  check(
    base.searchParams.get("share-test") === "1",
    "refusing to vote: open the isolated server with ?share-test=1"
  );

  async function publicJson(path) {
    const response = await fetch(origin + path, { cache: "no-store" });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* keep the status error */
    }
    check(response.ok, `GET ${path} failed: ${response.status} ${text.slice(0, 160)}`);
    return data;
  }

  const meta = await publicJson("/api/meta");
  check(meta?.mode === "demo", `refusing to vote against ${meta?.mode} data`);
  const versionId = meta?.versions?.[0]?.id;
  check(typeof versionId === "string" && versionId, "the demo server has no prompt version");

  function httpClient() {
    let cookie = "";
    async function request(path, { method = "GET", body } = {}) {
      const headers = { accept: "application/json" };
      if (cookie) headers.cookie = cookie;
      if (body !== undefined) headers["content-type"] = "application/json";
      const response = await fetch(origin + path, {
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
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        /* keep the status error */
      }
      check(response.ok, `${method} ${path} failed: ${response.status} ${text.slice(0, 160)}`);
      return data;
    }
    return {
      request,
      get cookie() {
        return cookie;
      }
    };
  }

  function deviceValue(cookie) {
    const part = String(cookie)
      .split(";")
      .map((value) => value.trim())
      .find((value) => value.startsWith("peliarena_device="));
    return part ? part.slice("peliarena_device=".length) : "";
  }

  async function completeRound(sideForIndex, expectedWins) {
    const http = httpClient();
    const created = await http.request("/api/session", {
      method: "POST",
      body: { versionId }
    });
    let session = created?.session;
    check(session?.id && session?.pair?.matchId, "session creation returned no active match");
    for (let index = 0; index < session.progress.total; index += 1) {
      const voted = await http.request(`/api/sessions/${session.id}/vote`, {
        method: "POST",
        body: { matchId: session.pair.matchId, winnerSide: sideForIndex(index) }
      });
      session = voted?.session;
      check(session?.progress?.votes === index + 1, `vote ${index + 1} was not persisted`);
    }
    check(session?.status === "complete", `round ${session?.id} did not complete`);
    const createdShare = await http.request("/api/shares", {
      method: "POST",
      body: { sessionId: session.id }
    });
    check(createdShare?.token && createdShare?.share, "share creation returned no snapshot");
    check(
      createdShare.share.roundWins === expectedWins,
      `expected ${expectedWins} champion wins, got ${createdShare.share.roundWins}`
    );
    check(createdShare.share.siteRank >= 1, "snapshot has no site rank");
    check(
      typeof createdShare.share.statsAt === "string" &&
        !Number.isNaN(Date.parse(createdShare.share.statsAt)),
      "snapshot has no valid statsAt"
    );
    return {
      session,
      token: createdShare.token,
      share: createdShare.share,
      device: deviceValue(http.cookie)
    };
  }

  // Create the 7-win snapshot first, then the 1-win snapshot, so their ranks and
  // statistics times differ on a fresh database. Side 0 keeps the initial
  // champion; alternating sides replaces the champion on every later match.
  const seven = await completeRound(() => 0, 7);
  const one = await completeRound((index) => (index % 2 === 0 ? 1 : 0), 1);
  check(seven.token !== one.token, "the two snapshots must have different tokens");
  check(
    seven.share.champion.name !== one.share.champion.name ||
      seven.share.champion.artUrl !== one.share.champion.artUrl,
    "the two snapshots must represent different champions/artwork"
  );
  check(seven.share.statsAt !== one.share.statsAt, "the two snapshots share one statsAt");
  check(seven.device && one.device, "snapshot owners have no device cookie for result checks");

  const browser = page.context().browser();
  check(browser, "the Playwright CLI page has no browser");
  const contexts = [];
  const newContext = async (options) => {
    const context = await browser.newContext(options);
    contexts.push(context);
    return context;
  };

  const evidence = {
    origin,
    mode: meta.mode,
    versionId,
    snapshots: {
      seven: {
        token: seven.token,
        champion: seven.share.champion.name,
        wins: seven.share.roundWins,
        rank: seven.share.siteRank,
        statsAt: seven.share.statsAt
      },
      one: {
        token: one.token,
        champion: one.share.champion.name,
        wins: one.share.roundWins,
        rank: one.share.siteRank,
        statsAt: one.share.statsAt
      }
    }
  };

  async function readCard(target) {
    return target.evaluate(async () => {
      const image = document.querySelector("#share-preview");
      const button = document.querySelector('[data-action="download-share"]');
      const prefix = "data:image/png;base64,";
      if (!(image instanceof HTMLImageElement) || !image.src.startsWith(prefix)) {
        return { ready: false, srcPrefix: image?.src?.slice(0, 24) ?? null };
      }
      const bytes = Uint8Array.from(atob(image.src.slice(prefix.length)), (value) =>
        value.charCodeAt(0)
      );
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const draws = window.__shareDraws ?? [];
      return {
        ready: true,
        token: image.dataset.token ?? null,
        lang: image.dataset.lang ?? null,
        natural: [image.naturalWidth, image.naturalHeight],
        hash: [...new Uint8Array(digest)]
          .map((value) => value.toString(16).padStart(2, "0"))
          .join(""),
        bytes: bytes.length,
        meta: document.querySelector("#share-meta")?.textContent ?? "",
        downloadDisabled: Boolean(button?.disabled),
        pendingHidden: document.querySelector("#share-pending")?.hidden ?? false,
        errorHidden: document.querySelector("#share-error")?.hidden ?? false,
        toastHidden: document.querySelector("#toast")?.hidden ?? true,
        toastText: document.querySelector("#toast")?.textContent ?? "",
        draws: draws.length,
        blobs: (window.__shareBlobs ?? []).length,
        allFontsReady: draws.every((draw) => draw.ready),
        handDraws: draws.filter(
          (draw) => draw.font.includes("Ma Shan Zheng") || draw.font.includes("Peliarena Hand Retry")
        ).length,
        drawTexts: draws.map((draw) => draw.text)
      };
    });
  }

  function waitForCard(target, token) {
    return target.waitForFunction(
      (expected) => {
        const image = document.querySelector("#share-preview");
        const button = document.querySelector('[data-action="download-share"]');
        return (
          location.hash === `#/share/${expected}` &&
          image instanceof HTMLImageElement &&
          !image.hidden &&
          image.dataset.token === expected &&
          image.src.startsWith("data:image/png;base64,") &&
          image.complete &&
          image.naturalWidth === 900 &&
          image.naturalHeight === 1260 &&
          button instanceof HTMLButtonElement &&
          !button.disabled &&
          button.getAttribute("aria-busy") === "false"
        );
      },
      token,
      { timeout: 30000 }
    );
  }

  function qrMatches(target, token) {
    return target.evaluate(async (expectedToken) => {
      try {
        const module = await import("/web/vendor/qrcode.mjs");
        const qrcode = module.default ?? module;
        const url = `${location.origin}/#/share/${expectedToken}`;
        const qr = qrcode(0, "M");
        qr.addData(url);
        qr.make();
        const count = qr.getModuleCount();
        const scale = 8;
        const quiet = 4;
        const size = (count + quiet * 2) * scale;
        const expected = document.createElement("canvas");
        expected.width = size;
        expected.height = size;
        const expectedContext = expected.getContext("2d");
        expectedContext.fillStyle = "#ffffff";
        expectedContext.fillRect(0, 0, size, size);
        expectedContext.fillStyle = "#132c59";
        for (let row = 0; row < count; row += 1) {
          for (let column = 0; column < count; column += 1) {
            if (qr.isDark(row, column)) {
              expectedContext.fillRect(
                (column + quiet) * scale,
                (row + quiet) * scale,
                scale,
                scale
              );
            }
          }
        }
        const visible = document.querySelector("#share-qr");
        if (!(visible instanceof HTMLCanvasElement)) return { ok: false, reason: "no canvas" };
        if (visible.width !== size || visible.height !== size) {
          return { ok: false, reason: "size", size, actual: [visible.width, visible.height] };
        }
        const actualContext = visible.getContext("2d");
        const expectedPixels = expectedContext.getImageData(0, 0, size, size).data;
        const actualPixels = actualContext.getImageData(0, 0, size, size).data;
        let diff = 0;
        for (let index = 0; index < expectedPixels.length; index += 1) {
          if (expectedPixels[index] !== actualPixels[index]) {
            diff += 1;
            break;
          }
        }
        return { ok: diff === 0, url, size };
      } catch (error) {
        return { ok: false, reason: String(error) };
      }
    }, token);
  }

  async function waitForShareError(target) {
    await target.waitForFunction(
      () => {
        const error = document.querySelector("#share-error");
        const retry = document.querySelector("#share-error-retry");
        return (
          error instanceof HTMLElement &&
          !error.hidden &&
          retry instanceof HTMLElement &&
          !retry.hidden &&
          (document.querySelector("#share-error-text")?.textContent ?? "").trim() !== ""
        );
      },
      undefined,
      { timeout: 20000 }
    );
  }

  try {
    /* ------------------------------------------------------------------ */
    /* A. Cold guest: font + artwork delayed, early download, race, lang,
       download, QR, retry and leave-page behavior.                        */
    /* ------------------------------------------------------------------ */
    const guest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    const g = await guest.newPage();
    const guestErrors = [];
    g.on("console", (message) => {
      if (message.type() === "error") guestErrors.push(message.text());
    });
    let guestSharePosts = 0;
    g.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) guestSharePosts += 1;
    });
    await g.addInitScript(() => {
      window.__shareDraws = [];
      window.__shareBlobs = [];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
        window.__shareDraws.push({
          text: String(text),
          font: this.font,
          ready: document.fonts ? document.fonts.check(this.font, String(text)) : true
        });
        return fillText.call(this, text, x, y, ...rest);
      };
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type) {
        window.__shareBlobs.push({ width: this.width, height: this.height });
        return toBlob.call(this, callback, type);
      };
    });
    await g.route("**/*.woff2", async (route) => {
      await sleep(3000);
      await route.continue();
    });
    await g.route("**/api/art/*", async (route) => {
      await sleep(4000);
      await route.continue();
    });

    await g.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await sleep(350);
    const early = await g.evaluate(() => ({
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled),
      pendingVisible: !document.querySelector("#share-pending")?.hidden,
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      previewSrc: document.querySelector("#share-preview")?.getAttribute("src") ?? null,
      errorHidden: Boolean(document.querySelector("#share-error")?.hidden),
      toastHidden: Boolean(document.querySelector("#toast")?.hidden),
      draws: (window.__shareDraws ?? []).length,
      blobs: (window.__shareBlobs ?? []).length,
      meta: document.querySelector("#share-meta")?.textContent ?? ""
    }));
    check(early.downloadDisabled, "download must be disabled before the PNG is ready");
    check(early.pendingVisible, "the real preparing state must be visible");
    check(early.previewHidden && !early.previewSrc, "no partial preview image may be published");
    check(early.errorHidden, "no error may be shown while resources are still loading");
    check(early.toastHidden, "no toast may appear while resources are still loading");
    check(early.draws === 0, `canvas text was drawn before the hand font loaded: ${early.draws}`);
    check(early.blobs === 0, `a PNG was encoded before fonts/artwork completed: ${early.blobs}`);

    let earlyDownload = false;
    const earlyDownloadPromise = g
      .waitForEvent("download", { timeout: 900 })
      .then(() => {
        earlyDownload = true;
      })
      .catch(() => {});
    await g.evaluate(() => {
      document.querySelector('[data-action="download-share"]')?.click();
    });
    await earlyDownloadPromise;
    check(!earlyDownload, "clicking the disabled download control must not download a partial card");
    check(guestSharePosts === 0, "preparing a download must not create a share");

    // Switch to the 7-win snapshot while the 1-win snapshot is still delayed.
    // A's font+artwork may finish later; only B may be published.
    await g.evaluate((token) => {
      location.hash = `#/share/${token}`;
    }, seven.token);
    await waitForCard(g, seven.token);
    const ready = await readCard(g);
    check(ready.token === seven.token, `published snapshot is ${ready.token}, expected B`);
    check(ready.lang === "zh", `unexpected published language ${ready.lang}`);
    check(ready.natural[0] === 900 && ready.natural[1] === 1260, "published PNG is not 900x1260");
    check(!ready.downloadDisabled, "download must be enabled after publication");
    check(ready.pendingHidden && ready.errorHidden, "pending/error state was not cleared");
    check(
      ready.meta.includes("UTC+8") &&
        /\d{2}:\d{2}/.test(ready.meta) &&
        ready.meta.includes(seven.share.version.id) &&
        ready.meta.includes(String(seven.share.siteRank)) &&
        ready.meta.includes("统计时"),
      `share meta lacks version/time/rank facts: ${ready.meta}`
    );
    check(ready.allFontsReady, "at least one canvas text run happened before its font was ready");
    check(ready.handDraws > 0, "no hand-drawn font run was captured");
    check(
      ready.drawTexts.includes("我选中的") && ready.drawTexts.includes("骑行之王"),
      "the card did not draw the expected Chinese brush title"
    );
    const qrReady = await qrMatches(g, seven.token);
    check(qrReady.ok, `QR does not match the current snapshot URL: ${JSON.stringify(qrReady)}`);

    // Wait until the late 1-win render has actually encoded its own PNG, then
    // prove it never replaced B's published preview/meta/URL.
    if (ready.blobs < 2) {
      await g.waitForFunction(() => (window.__shareBlobs ?? []).length >= 2, { timeout: 15000 });
    }
    await sleep(500);
    const afterLate = await readCard(g);
    check(afterLate.token === seven.token, `late A publish replaced B with ${afterLate.token}`);
    check(afterLate.hash === ready.hash, "late A overwrote the published B PNG");
    check(afterLate.meta === ready.meta, "late A overwrote the published B metadata");
    check(afterLate.toastHidden && !afterLate.toastText, "a late render produced a ghost toast");
    check(afterLate.blobs >= 2, "the delayed 1-win render never completed, race was not exercised");
    const qrAfterLate = await qrMatches(g, seven.token);
    check(qrAfterLate.ok, "late A overwrote B's QR code");

    // Locale change must re-render the same immutable snapshot and token.
    await g.click('[data-lang="en"]');
    await g.waitForFunction(
      (token) => {
        const image = document.querySelector("#share-preview");
        const button = document.querySelector('[data-action="download-share"]');
        return (
          image instanceof HTMLImageElement &&
          image.dataset.token === token &&
          image.dataset.lang === "en" &&
          image.complete &&
          image.naturalWidth === 900 &&
          !button.disabled
        );
      },
      seven.token,
      { timeout: 30000 }
    );
    const english = await readCard(g);
    check(english.token === seven.token, "locale change switched the share token");
    check(english.hash !== ready.hash, "locale change did not publish the English PNG");
    check(english.allFontsReady, "English card text was drawn before its font was ready");
    check(
      english.drawTexts.includes("MY PICK") && english.drawTexts.includes("RIDE KING"),
      "English brush title was not drawn"
    );
    check(
      english.meta.includes("UTC+8") && english.meta.includes(String(seven.share.siteRank)),
      `English share meta lacks facts: ${english.meta}`
    );
    const qrEnglish = await qrMatches(g, seven.token);
    check(qrEnglish.ok, "locale change changed the QR payload");
    check(guestSharePosts === 0, "locale change created a new share");

    // Download must be the completed cached PNG, decoded from a real PNG and
    // matching the long-pressable preview byte-for-byte.
    const downloadPromise = g.waitForEvent("download", { timeout: 15000 });
    await g.click('[data-action="download-share"]');
    const download = await downloadPromise;
    check(
      download.suggestedFilename() === `peliarena-${seven.token}.png`,
      `unexpected download filename ${download.suggestedFilename()}`
    );
    const failure = await download.failure();
    check(!failure, `download failed: ${failure}`);
    const stream = await download.createReadStream();
    check(stream, "download has no readable body");
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const png = Buffer.concat(chunks);
    check(png.length === english.bytes, `download size ${png.length} != preview ${english.bytes}`);
    const downloadHash = hex(await crypto.subtle.digest("SHA-256", png));
    check(downloadHash === english.hash, "downloaded PNG differs from the published preview");
    check(png.readUInt32BE(0) === 0x89504e47, "download is not a PNG");
    check(png.readUInt32BE(16) === 900 && png.readUInt32BE(20) === 1260, "PNG IHDR is not 900x1260");
    try {
      await download.saveAs("/tmp/peliarena-share-browser-download.png");
    } catch {
      /* the byte comparison above is the acceptance evidence */
    }

    await g.setViewportSize({ width: 390, height: 844 });
    await sleep(400);
    await g.screenshot({ path: "/tmp/peliarena-share-390.png" });

    // Leaving while a delayed card is still preparing must not toast or error.
    const leaveGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    const lp = await leaveGuest.newPage();
    const leaveErrors = [];
    let leavePosts = 0;
    lp.on("console", (message) => {
      if (message.type() === "error") leaveErrors.push(message.text());
    });
    lp.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) leavePosts += 1;
    });
    await lp.route("**/api/art/*", async (route) => {
      await sleep(4000);
      await route.continue();
    });
    await lp.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await sleep(500);
    const beforeLeave = await lp.evaluate(() => ({
      pendingVisible: !document.querySelector("#share-pending")?.hidden,
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled),
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      errorHidden: Boolean(document.querySelector("#share-error")?.hidden)
    }));
    check(beforeLeave.pendingVisible && beforeLeave.downloadDisabled, "leave test did not start before publication");
    check(beforeLeave.previewHidden && beforeLeave.errorHidden, "leave test published a partial card");
    await lp.evaluate(() => {
      location.hash = "#/";
    });
    await sleep(5000);
    const afterLeave = await lp.evaluate(() => ({
      hash: location.hash,
      view: document.querySelector("#app")?.dataset.view ?? "",
      toastHidden: Boolean(document.querySelector("#toast")?.hidden),
      toastText: document.querySelector("#toast")?.textContent ?? "",
      errorHidden: Boolean(document.querySelector("#share-error")?.hidden),
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled)
    }));
    check(afterLeave.hash === "#/" && afterLeave.view === "home", "leaving the share page failed");
    check(
      afterLeave.toastHidden && !afterLeave.toastText,
      "leaving the share page produced a ghost toast"
    );
    check(afterLeave.errorHidden, "leaving the share page produced a ghost error");
    check(afterLeave.previewHidden, "leaving the share page kept a preview published");
    check(afterLeave.downloadDisabled, "leaving the share page left download enabled");
    check(leavePosts === 0, "leaving the share page created a share");
    check(
      leaveErrors.length === 0,
      `leave-page console errors: ${leaveErrors.join(" | ").slice(0, 300)}`
    );
    check(guestSharePosts === 0, "share reads/retries/locale changes created a share");
    check(
      guestErrors.length === 0,
      `guest console errors: ${guestErrors.join(" | ").slice(0, 300)}`
    );

    // Explicit font failure + retry on the same snapshot, with no new share and
    // no changed snapshot facts.
    const fontGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    const fp = await fontGuest.newPage();
    let fontPosts = 0;
    fp.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) fontPosts += 1;
    });
    await fp.route("**/*.woff2", (route) => route.abort());
    await fp.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await waitForShareError(fp);
    const fontFailure = await fp.evaluate(() => ({
      text: document.querySelector("#share-error-text")?.textContent ?? "",
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled),
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      retryHidden: Boolean(document.querySelector("#share-error-retry")?.hidden),
      meta: document.querySelector("#share-meta")?.textContent ?? ""
    }));
    check(fontFailure.text.includes("字体"), `font failure text is not explicit: ${fontFailure.text}`);
    check(fontFailure.downloadDisabled, "download must stay disabled after a font failure");
    check(fontFailure.previewHidden, "a font failure must not publish a partial image");
    check(!fontFailure.retryHidden, "a font failure must offer a retry for this snapshot");
    await fp.unroute("**/*.woff2");
    await fp.click("#share-error-retry");
    await waitForCard(fp, one.token);
    const fontRetry = await readCard(fp);
    check(fontRetry.token === one.token, "font retry left the snapshot");
    check(fontRetry.natural[0] === 900 && fontRetry.natural[1] === 1260, "font retry PNG is wrong");
    check(
      fontRetry.meta.includes(String(one.share.siteRank)) &&
        fontRetry.meta.includes(one.share.version.id) &&
        fontRetry.meta.includes("UTC+8"),
      `font retry changed the snapshot facts: ${fontRetry.meta}`
    );
    check(fontPosts === 0, "font retry created a new share");

    // Explicit artwork failure + retry on the same snapshot.
    const artGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    const ap = await artGuest.newPage();
    let artPosts = 0;
    ap.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) artPosts += 1;
    });
    await ap.route("**/api/art/*", (route) => route.abort());
    await ap.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await waitForShareError(ap);
    const artFailure = await ap.evaluate(() => ({
      text: document.querySelector("#share-error-text")?.textContent ?? "",
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled)
    }));
    check(artFailure.text.includes("作品图"), `art failure text is not explicit: ${artFailure.text}`);
    check(artFailure.previewHidden, "an artwork failure must not publish a placeholder card");
    check(artFailure.downloadDisabled, "download must stay disabled after an artwork failure");
    await ap.unroute("**/api/art/*");
    await ap.click("#share-error-retry");
    await waitForCard(ap, one.token);
    const artRetry = await readCard(ap);
    check(artRetry.token === one.token, "artwork retry left the snapshot");
    check(artRetry.natural[0] === 900 && artRetry.natural[1] === 1260, "artwork retry PNG is wrong");
    check(artPosts === 0, "artwork retry created a new share");

    evidence.share = {
      early,
      earlyDownloadBlocked: !earlyDownload,
      ready: {
        token: ready.token,
        natural: ready.natural,
        bytes: ready.bytes,
        meta: ready.meta,
        allFontsReady: ready.allFontsReady,
        handDraws: ready.handDraws,
        blobs: ready.blobs
      },
      qr: { ready: qrReady, afterLate: qrAfterLate, english: qrEnglish },
      race: {
        lateBlobs: afterLate.blobs,
        lateHashStable: afterLate.hash === ready.hash,
        lateMetaStable: afterLate.meta === ready.meta,
        lateToken: afterLate.token,
        ghostToast: !afterLate.toastHidden || Boolean(afterLate.toastText)
      },
      locale: {
        token: english.token,
        hashChanged: english.hash !== ready.hash,
        meta: english.meta,
        allFontsReady: english.allFontsReady
      },
      download: {
        filename: download.suggestedFilename(),
        bytes: png.length,
        hash: downloadHash,
        matchesPreview: downloadHash === english.hash,
        pngSignature: png.readUInt32BE(0),
        pngSize: [png.readUInt32BE(16), png.readUInt32BE(20)]
      },
      leave: afterLeave,
      sharePosts: guestSharePosts,
      consoleErrors: guestErrors,
      fontFailure,
      fontRetry: { token: fontRetry.token, meta: fontRetry.meta, posts: fontPosts },
      artFailure,
      artRetry: { token: artRetry.token, posts: artPosts }
    };

    /* ------------------------------------------------------------------ */
    /* B. Result layout: 390x844 first screen, 44px hit areas, honest facts,
       full contained artwork, and unchanged 1440x900 composition.        */
    /* ------------------------------------------------------------------ */
    const cookie = { name: "peliarena_device", value: seven.device, url: `${origin}/` };

    const phoneContext = await newContext({ viewport: { width: 390, height: 844 }, locale: "zh-CN" });
    await phoneContext.addCookies([cookie]);
    const rp = await phoneContext.newPage();
    await rp.goto(`${origin}/#/result/${seven.session.id}`, { waitUntil: "domcontentloaded" });
    await rp.waitForFunction(
      (name) => {
        const image = document.querySelector("#result-art");
        return (
          document.querySelector("#result-name")?.textContent === name &&
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0
        );
      },
      seven.share.champion.name,
      { timeout: 20000 }
    );
    const phone = await rp.evaluate(() => {
      const rect = (element) => {
        const box = element.getBoundingClientRect();
        return {
          top: Math.round(box.top * 100) / 100,
          bottom: Math.round(box.bottom * 100) / 100,
          left: Math.round(box.left * 100) / 100,
          right: Math.round(box.right * 100) / 100,
          width: Math.round(box.width * 100) / 100,
          height: Math.round(box.height * 100) / 100
        };
      };
      const actions = [...document.querySelectorAll(".result__action")].map((element) => {
        const box = element.getBoundingClientRect();
        const center = box.left + box.width / 2;
        const inner = element.querySelector(".btn");
        return {
          text: element.textContent.replace(/\s+/g, " ").trim(),
          rect: rect(element),
          innerHeight: rect(inner).height,
          innerFont: getComputedStyle(inner).fontSize,
          hitTop: document.elementFromPoint(center, box.top + 1) === element ||
            element.contains(document.elementFromPoint(center, box.top + 1)),
          hitBottom: document.elementFromPoint(center, box.bottom - 1) === element ||
            element.contains(document.elementFromPoint(center, box.bottom - 1))
        };
      });
      const art = document.querySelector("#result-art");
      const artRect = rect(art);
      const stageRect = rect(document.querySelector(".result__stage"));
      const name = document.querySelector("#result-name");
      const bodyText = document.querySelector("#view-result")?.textContent ?? "";
      return {
        viewport: { width: innerWidth, height: innerHeight },
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        actions,
        art: {
          rect: artRect,
          stage: stageRect,
          objectFit: getComputedStyle(art).objectFit,
          natural: [art.naturalWidth, art.naturalHeight]
        },
        facts: {
          version: document.querySelector("#result-version")?.textContent ?? "",
          sub: document.querySelector("#result-sub")?.textContent ?? "",
          rankLabel:
            document.querySelector('.result__stat span[data-i18n="result.siteRank"]')?.textContent ?? "",
          rank: document.querySelector("#result-rank")?.textContent ?? "",
          wins: document.querySelector("#result-wins")?.textContent ?? "",
          roundMetaPresent: Boolean(document.querySelector("#result-round-meta")),
          duplicatedRatio: /7\s*\/\s*7/.test(bodyText)
        },
        fonts: {
          name: getComputedStyle(name).fontSize,
          meta: getComputedStyle(document.querySelector("#result-version")).fontSize
        }
      };
    });
    check(phone.scrollWidth <= 390, "phone result page has horizontal overflow");
    check(phone.actions.length === 3, `expected 3 result exits, found ${phone.actions.length}`);
    for (const action of phone.actions) {
      check(action.rect.height >= 44, `${action.text} touch target is ${action.rect.height}px`);
      check(action.innerHeight >= 39 && action.innerHeight <= 41, `${action.text} visual height is ${action.innerHeight}px`);
      check(action.rect.bottom <= 844.5, `${action.text} is below the 390x844 first screen`);
      check(action.hitTop && action.hitBottom, `${action.text} expanded hit area is not interactive`);
      check(Number.parseFloat(action.innerFont) >= 16, `${action.text} font shrank to ${action.innerFont}`);
    }
    check(phone.art.objectFit === "contain", "result artwork is not contained");
    check(
      phone.art.rect.bottom <= phone.art.stage.bottom + 0.5 &&
        phone.art.rect.top >= phone.art.stage.top - 0.5,
      "result artwork is clipped by its stage"
    );
    check(
      phone.art.natural[0] > 0 &&
        Math.abs(
          phone.art.natural[0] / phone.art.natural[1] -
            phone.art.rect.width / phone.art.rect.height
        ) < 0.03,
      "result artwork is stretched on the phone"
    );
    check(
      phone.facts.version.includes(seven.share.version.id) &&
        phone.facts.version.includes("UTC+8") &&
        /\d{2}:\d{2}/.test(phone.facts.version),
      `result facts lack version/time: ${phone.facts.version}`
    );
    check(phone.facts.rankLabel.includes("统计时"), `rank label is not about statistics time: ${phone.facts.rankLabel}`);
    check(
      Number.isInteger(Number(phone.facts.rank)) && Number(phone.facts.rank) >= 1,
      "result rank is missing or not an integer"
    );
    check(phone.facts.wins === String(seven.share.roundWins), "result wins do not match the snapshot");
    check(!phone.facts.roundMetaPresent, "the duplicate round-meta row is still rendered");
    check(!phone.facts.duplicatedRatio, "the duplicated 7/7 ratio is still rendered");
    check(Number.parseFloat(phone.fonts.name) >= 24, "result name font is below the existing scale");
    check(Number.parseFloat(phone.fonts.meta) >= 14, "result meta font is below the existing scale");

    const longName = await rp.evaluate(() => {
      const name = document.querySelector("#result-name");
      const before = getComputedStyle(name).fontSize;
      name.textContent = "超长模型名称".repeat(12);
      const style = getComputedStyle(name);
      const box = name.getBoundingClientRect();
      return {
        before,
        after: style.fontSize,
        whiteSpace: style.whiteSpace,
        textOverflow: style.textOverflow,
        noHorizontalOverflow:
          name.scrollWidth <= name.clientWidth + 16 && box.left >= 0 && box.right <= innerWidth,
        pageNoHorizontalOverflow: document.documentElement.scrollWidth <= 390
      };
    });
    check(longName.before === longName.after, "long names shrink the font instead of wrapping");
    check(longName.whiteSpace !== "nowrap" && longName.textOverflow !== "ellipsis", "long names are clipped");
    check(longName.noHorizontalOverflow, "long names overflow their own box");
    check(longName.pageNoHorizontalOverflow, "long names create horizontal page overflow");
    await rp.reload({ waitUntil: "domcontentloaded" });
    await rp.waitForFunction(
      (name) => document.querySelector("#result-name")?.textContent === name,
      seven.share.champion.name,
      { timeout: 20000 }
    );
    await rp.screenshot({ path: "/tmp/peliarena-result-390.png" });

    const desktopContext = await newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
    await desktopContext.addCookies([cookie]);
    const dp = await desktopContext.newPage();
    await dp.goto(`${origin}/#/result/${seven.session.id}`, { waitUntil: "domcontentloaded" });
    await dp.waitForFunction(
      (name) => {
        const image = document.querySelector("#result-art");
        return (
          document.querySelector("#result-name")?.textContent === name &&
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0
        );
      },
      seven.share.champion.name,
      { timeout: 20000 }
    );
    const desktop = await dp.evaluate(() => {
      const rect = (element) => {
        const box = element.getBoundingClientRect();
        return {
          top: Math.round(box.top),
          bottom: Math.round(box.bottom),
          left: Math.round(box.left),
          width: Math.round(box.width),
          height: Math.round(box.height)
        };
      };
      return {
        viewport: { width: innerWidth, height: innerHeight },
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        columns: getComputedStyle(document.querySelector(".result__body")).gridTemplateColumns,
        actions: [...document.querySelectorAll(".result__action")].map((element) => ({
          rect: rect(element),
          innerHeight: rect(element.querySelector(".btn")).height,
          text: element.textContent.replace(/\s+/g, " ").trim()
        })),
        art: rect(document.querySelector("#result-art")),
        objectFit: getComputedStyle(document.querySelector("#result-art")).objectFit
      };
    });
    check(desktop.scrollWidth <= 1440, "desktop result page has horizontal overflow");
    check(desktop.columns.trim().split(/\s+/).length === 2, "desktop result lost its two-column body");
    check(desktop.actions.length === 3, "desktop result lost an exit");
    check(desktop.actions.every((action) => action.rect.bottom <= 900.5), "desktop exit is below the fold");
    check(desktop.actions.every((action) => action.innerHeight === 40), "desktop visual button height changed");
    check(desktop.actions.every((action) => action.rect.top === desktop.actions[0].rect.top), "desktop exits wrapped");
    check(desktop.art.height >= 400 && desktop.art.height <= 500, "desktop artwork geometry changed");
    check(desktop.objectFit === "contain", "desktop artwork is not contained");
    await dp.screenshot({ path: "/tmp/peliarena-result-1440.png" });

    evidence.result = {
      phone: {
        viewport: phone.viewport,
        scrollHeight: phone.scrollHeight,
        actions: phone.actions,
        art: phone.art,
        facts: phone.facts,
        fonts: phone.fonts,
        longName
      },
      desktop,
      screenshots: {
        share390: "/tmp/peliarena-share-390.png",
        result390: "/tmp/peliarena-result-390.png",
        result1440: "/tmp/peliarena-result-1440.png"
      }
    };

    return evidence;
  } finally {
    for (const context of contexts) {
      try {
        await context.close();
      } catch {
        /* already closed */
      }
    }
  }
}