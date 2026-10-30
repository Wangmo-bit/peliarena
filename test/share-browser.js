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
 * tokens. Section C adds real-delay regressions for the two late intent
 * callbacks: a slow entry detail and a slow share POST must never overwrite a
 * newer view, navigate back, ghost-toast or unlock a newer request's button.
 *
 * v1.10 checks the same real snapshot through a UTC browser: the page DOM must
 * carry the real site rank and exactly one full statsAt date+time+UTC+8; the
 * 900x1260 PNG must carry only the real champion artwork, display name and
 * round wins plus the static ticket title/brand. The PNG must not draw rank,
 * date/time, prompt version or a duplicate tagline. The real SVG is contained
 * without crop/distortion, long names/zero wins are injected edge cases, the
 * static bilateral ticket titles and the single original transparent brand
 * logo are loaded with an art-error retry (stubbed here only while the A branch
 * is absent), and QR/download/race/leave/font/art retry guarantees stay in
 * place. The header share-home link is accepted once
 * the visual branch lands, with the in-page fallback kept for this branch.
 */
async page => {
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const hex = (bytes) =>
    [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, "0")).join("");
  const statsFor = (iso, lang = "zh") => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) throw new Error(`invalid statsAt: ${iso}`);
    const locale = lang === "en" ? "en-GB" : "zh-CN";
    const day = new Intl.DateTimeFormat(locale, {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(date);
    const time = new Intl.DateTimeFormat(locale, {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(date);
    return { day, time, stamp: `${day} ${time}` };
  };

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

  /* Record each offscreen share canvas separately, then map the published PNG
     data URL back to the exact canvas that produced it. The mapping is what
     keeps late abandoned renders out of the visible-card assertions. */
  function installShareProbe(context) {
    return context.addInitScript(() => {
      window.__shareDraws = [];
      window.__shareBlobs = [];
      window.__shareRenders = [];
      const renderFor = (canvas) => {
        let record = window.__shareRenders.find((entry) => entry.canvas === canvas);
        if (!record) {
          record = {
            canvas,
            draws: [],
            images: [],
            blob: null,
            dataUrl: null,
            width: 0,
            height: 0
          };
          window.__shareRenders.push(record);
        }
        return record;
      };
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
        const value = String(text);
        const handFamily = (this.font.match(/"([^"]+)"/) ?? [])[1] ?? null;
        const handLike = handFamily === "Ma Shan Zheng" || handFamily === "Peliarena Hand Retry";
        const metrics = this.measureText(value);
        const draw = {
          text: value,
          font: this.font,
          ready: document.fonts
            ? handLike
              ? document.fonts.check(`400 84px "${handFamily}"`, value)
              : document.fonts.check(this.font, value)
            : true,
          width: metrics.width,
          ascent: metrics.actualBoundingBoxAscent,
          descent: metrics.actualBoundingBoxDescent,
          x,
          y,
          align: this.textAlign
        };
        renderFor(this.canvas).draws.push(draw);
        window.__shareDraws.push(draw);
        return fillText.call(this, text, x, y, ...rest);
      };
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
        if (image instanceof HTMLImageElement) {
          let path = "";
          let revision = null;
          try {
            const url = new URL(image.currentSrc || image.src);
            path = url.pathname;
            revision = url.searchParams.get("artrev");
          } catch {
            /* keep an unparseable source out of the evidence */
          }
          renderFor(this.canvas).images.push({
            src: image.currentSrc || image.src,
            path,
            revision,
            natural: [image.naturalWidth, image.naturalHeight],
            args
          });
        }
        return drawImage.call(this, image, ...args);
      };
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        const record = renderFor(this);
        window.__shareBlobs.push({ width: this.width, height: this.height });
        return toBlob.call(
          this,
          (value) => {
            record.blob = value;
            record.width = this.width;
            record.height = this.height;
            callback(value);
          },
          type,
          quality
        );
      };
      const readAsDataURL = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (blob) {
        this.addEventListener(
          "load",
          () => {
            const record = window.__shareRenders.find((entry) => entry.blob === blob);
            if (record) record.dataUrl = this.result;
          },
          { once: true }
        );
        return readAsDataURL.call(this, blob);
      };
    });
  }

  /* The A branch owns the two transparent ticket-title assets and the
     transparent original brand logo. Until they are merged into this worktree,
     the same URLs are stubbed with known-aspect SVGs so this branch can prove
     the required load/contain/error/retry paths. Once the real files exist they
     are used as-is and never overwritten. */
  const titlePaths = {
    zh: "/web/assets/hand/card-title-zh-v19.webp",
    en: "/web/assets/hand/card-title-en-v19.webp"
  };
  const brandPath = "/web/assets/hand/logo-transparent-v19.webp";
  async function assetExists(pathname) {
    try {
      const response = await fetch(origin + pathname, { method: "HEAD", cache: "no-store" });
      return response.ok;
    } catch {
      return false;
    }
  }
  const titleAssets = {
    zh: await assetExists(titlePaths.zh),
    en: await assetExists(titlePaths.en)
  };
  const brandAsset = await assetExists(brandPath);
  function titleStubSvg(lang) {
    const width = lang === "zh" ? 1200 : 1800;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="600" ` +
      `viewBox="0 0 ${width} 600"><rect width="100%" height="100%" fill="#ff00ff"/></svg>`
    );
  }
  const brandStubSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="302" height="90" ' +
    'viewBox="0 0 302 90"><rect width="100%" height="100%" fill="#ff00ff"/></svg>';
  async function addStaticAssets(
    context,
    { delayMs = 0, titleGate = null, brandGate = null } = {}
  ) {
    const register = async (pathname, kind, gate) => {
      await context.route(
        (url) => url.pathname === pathname,
        async (route) => {
          if (gate?.()) return route.abort();
          if (kind === "brand" ? brandAsset : titleAssets[kind]) {
            if (delayMs) await sleep(delayMs);
            return route.continue();
          }
          if (delayMs) await sleep(delayMs);
          return route.fulfill({
            status: 200,
            contentType: "image/svg+xml",
            body: kind === "brand" ? brandStubSvg : titleStubSvg(kind)
          });
        }
      );
    };
    await register(titlePaths.zh, "zh", titleGate);
    await register(titlePaths.en, "en", titleGate);
    await register(brandPath, "brand", brandGate);
  }

  const evidence = {
    origin,
    mode: meta.mode,
    versionId,
    staticAssets: {
      titles: { zh: titleAssets.zh, en: titleAssets.en },
      brand: brandAsset,
      stubbed: {
        titles: { zh: !titleAssets.zh, en: !titleAssets.en },
        brand: !brandAsset
      }
    },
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

  function cardExpectations(round, lang = "zh") {
    const shareData = round.share;
    return {
      lang,
      statsAt: shareData.statsAt,
      championName: shareData.champion.name,
      versionId: shareData.version?.id ?? "",
      roundWins: shareData.roundWins,
      siteRank: shareData.siteRank,
      artPath: new URL(shareData.champion.artUrl, origin).pathname,
      titlePath: titlePaths[lang],
      brandPath,
      expectedStats: statsFor(shareData.statsAt, lang)
    };
  }

  async function readCard(target, expected) {
    return target.evaluate(async (snapshot) => {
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
      const renders = window.__shareRenders ?? [];
      /* Map the published data URL back to the exact offscreen canvas that
         produced it. Late abandoned renders may draw later; they must not be
         mistaken for the card the user sees. */
      const current = renders.find((render) => render.dataUrl === image.src) ?? null;
      const draws = current?.draws ?? [];
      const i18n = await import("/web/i18n.mjs");
      const locale = snapshot.lang === "en" ? "en-GB" : "zh-CN";
      const day = new Intl.DateTimeFormat(locale, {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date(snapshot.statsAt));
      const time = new Intl.DateTimeFormat(locale, {
        timeZone: "Asia/Shanghai",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
      }).format(new Date(snapshot.statsAt));

      /* Pixel proof for the actual published PNG: title pixels, the yellow
         banner, the single blue wins value and the real artwork are all in
         their expected regions. The artwork pixel box is measured inside the
         exact 5-argument drawImage rectangle recorded on the same canvas. */
      const preview = new Image();
      preview.src = image.src;
      await preview.decode();
      const pixelCanvas = document.createElement("canvas");
      pixelCanvas.width = 900;
      pixelCanvas.height = 1260;
      const pixelContext = pixelCanvas.getContext("2d");
      pixelContext.drawImage(preview, 0, 0, 900, 1260);
      const pixels = pixelContext.getImageData(0, 0, 900, 1260).data;
      const near = (r, g, b, target, tolerance) =>
        Math.abs(r - target[0]) <= tolerance &&
        Math.abs(g - target[1]) <= tolerance &&
        Math.abs(b - target[2]) <= tolerance;
      const nearGround = (r, g, b) =>
        near(r, g, b, [246, 250, 253], 12) || near(r, g, b, [255, 253, 247], 12);
      const regionStats = (x0, y0, x1, y1, predicate) => {
        let count = 0;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -1;
        let maxY = -1;
        for (let y = y0; y < y1; y += 1) {
          for (let x = x0; x < x1; x += 1) {
            const offset = (y * 900 + x) * 4;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            if (!predicate(red, green, blue)) continue;
            count += 1;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
        return {
          count,
          box: count > 0 ? [minX, minY, maxX - minX + 1, maxY - minY + 1] : null
        };
      };
      const titlePixels = regionStats(100, 90, 800, 440, (r, g, b) => !nearGround(r, g, b));
      const bannerPixels = regionStats(
        60,
        820,
        840,
        950,
        (r, g, b) => r > 225 && g > 160 && b < 150
      );
      const winsPixels = regionStats(
        250,
        970,
        650,
        1120,
        (r, g, b) => b > 150 && r < 120 && g < 170
      );
      const artDraw = (current?.images ?? []).find(
        (entry) => entry.path === snapshot.artPath && entry.args.length === 4
      );
      const artBox = artDraw
        ? [
            Math.max(0, Math.floor(artDraw.args[0])),
            Math.max(0, Math.floor(artDraw.args[1])),
            Math.min(900, Math.ceil(artDraw.args[0] + artDraw.args[2])),
            Math.min(1260, Math.ceil(artDraw.args[1] + artDraw.args[3]))
          ]
        : null;
      const artPixels = artBox
        ? regionStats(artBox[0], artBox[1], artBox[2], artBox[3], (r, g, b) => !nearGround(r, g, b))
        : { count: 0, box: null };

      return {
        ready: true,
        expected: snapshot,
        keys: {
          cardTitle: i18n.t("share.cardTitle", {}, snapshot.lang),
          roundWins: i18n.t("share.roundWins", {}, snapshot.lang),
          siteRank: i18n.t("share.siteRank", {}, snapshot.lang)
        },
        token: image.dataset.token ?? null,
        lang: image.dataset.lang ?? null,
        natural: [image.naturalWidth, image.naturalHeight],
        previewWidth: image.getBoundingClientRect().width,
        hash: [...new Uint8Array(digest)]
          .map((value) => value.toString(16).padStart(2, "0"))
          .join(""),
        bytes: bytes.length,
        meta: document.querySelector("#share-meta")?.textContent ?? "",
        viewText: document.querySelector("#view-share")?.innerText ?? "",
        downloadDisabled: Boolean(button?.disabled),
        pendingHidden: document.querySelector("#share-pending")?.hidden ?? false,
        errorHidden: document.querySelector("#share-error")?.hidden ?? false,
        toastHidden: document.querySelector("#toast")?.hidden ?? true,
        toastText: document.querySelector("#toast")?.textContent ?? "",
        draws: draws.length,
        blobs: (window.__shareBlobs ?? []).length,
        currentMatched: Boolean(current),
        allFontsReady: draws.every((draw) => draw.ready),
        handDraws: draws.filter(
          (draw) => draw.font.includes("Ma Shan Zheng") || draw.font.includes("Peliarena Hand Retry")
        ).length,
        drawTexts: draws.map((draw) => draw.text),
        drawDetails: draws.map((draw) => ({
          text: draw.text,
          font: draw.font,
          ready: draw.ready,
          width: draw.width,
          ascent: draw.ascent,
          descent: draw.descent,
          x: draw.x,
          y: draw.y,
          align: draw.align
        })),
        artDraws: current?.images ?? [],
        titleDraws: (current?.images ?? []).filter(
          (entry) => entry.path === snapshot.titlePath
        ),
        brandDraws: (current?.images ?? []).filter(
          (entry) => entry.path === snapshot.brandPath
        ),
        pixels: {
          title: titlePixels,
          banner: bannerPixels,
          wins: winsPixels,
          art: artPixels,
          artBox
        },
        expectedStats: { day, time, stamp: `${day} ${time}` }
      };
    }, expected);
  }

  const HAND_FONT = /Ma Shan Zheng|Peliarena Hand Retry/;
  const RANK_FIELD = /(?:统计时名次|Rank at stats)[^0-9]*(?:第\s*)?(\d+)/i;

  async function readMetaState(target) {
    return target.evaluate(() => ({
      meta: document.querySelector("#share-meta")?.textContent ?? "",
      viewText: document.querySelector("#view-share")?.innerText ?? "",
      pendingHidden: document.querySelector("#share-pending")?.hidden ?? false,
      previewHidden: document.querySelector("#share-preview")?.hidden ?? true,
      errorHidden: document.querySelector("#share-error")?.hidden ?? false,
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled)
    }));
  }

  function assertMetaContent(meta, pageText, expected, label) {
    const { day, time, stamp } = expected.expectedStats;
    check(
      meta.includes(stamp) && meta.includes("UTC+8"),
      `${label} page meta lacks the full stats date/time/timezone: ${meta}`
    );
    check(
      meta.split(day).length - 1 === 1 && meta.split(time).length - 1 === 1,
      `${label} page meta repeats or misses the stats date/time: ${meta}`
    );
    check(
      pageText.split(day).length - 1 === 1 && pageText.split(time).length - 1 === 1,
      `${label} page DOM repeats or misses the stats time: ${pageText}`
    );
    /* v1.10 inversion: the page (not the PNG) must show the real site rank from
       the same immutable snapshot, once, plus the one full UTC+8 stats time. */
    const rankMatch = meta.match(RANK_FIELD);
    const pageRankMatch = pageText.match(RANK_FIELD);
    check(rankMatch, `${label} page meta lost the real statistics-time rank: ${meta}`);
    check(
      Number(rankMatch[1]) === expected.siteRank,
      `${label} page rank ${rankMatch[1]} does not match snapshot rank ${expected.siteRank}`
    );
    check(
      (meta.match(new RegExp(RANK_FIELD.source, "gi")) ?? []).length === 1,
      `${label} page meta repeats the statistics-time rank: ${meta}`
    );
    check(pageRankMatch, `${label} page DOM lost the real statistics-time rank: ${pageText}`);
    check(
      Number(pageRankMatch[1]) === expected.siteRank,
      `${label} page DOM rank ${pageRankMatch[1]} does not match snapshot rank ${expected.siteRank}`
    );
    check(
      (pageText.match(new RegExp(RANK_FIELD.source, "gi")) ?? []).length === 1,
      `${label} page DOM repeats the statistics-time rank: ${pageText}`
    );
    check(
      !meta.includes(expected.versionId) &&
        !pageText.includes(expected.versionId) &&
        !/提示词|Prompt|版本|Snapshot created/i.test(pageText),
      `${label} page DOM still exposes prompt version wording: ${pageText}`
    );
    check(
      !/提示词|Prompt|版本|Snapshot created/i.test(meta),
      `${label} meta still exposes prompt version wording: ${meta}`
    );
  }

  function assertShareMeta(card, label) {
    check(card.currentMatched, `${label} published data URL did not match its own canvas render`);
    assertMetaContent(card.meta, card.viewText, card.expected, label);
  }

  async function assertSnapshotMeta(target, expected, label) {
    const state = await readMetaState(target);
    assertMetaContent(state.meta, state.viewText, expected, label);
    return state;
  }

  function fontSize(draw) {
    return Number.parseFloat((draw.font.match(/(\d+(?:\.\d+)?)px/) ?? [])[1] ?? "0");
  }

  function assertNoPngStats(card, label) {
    const { day, time, stamp } = card.expectedStats;
    const text = card.drawTexts.join("\n");
    check(
      !card.drawTexts.includes(day) && !card.drawTexts.includes(time) && !text.includes(stamp),
      `${label} PNG still draws the statistics date/time`
    );
    check(
      !/UTC\+8|统计时间|STATS AT|统计时名次|RANK AT STATS|第\s*\d+\s*名|提示词|Prompt|版本/i.test(
        text
      ),
      `${label} PNG still draws rank/time/version wording: ${text}`
    );
    check(
      !card.drawTexts.includes(card.expected.versionId),
      `${label} PNG still draws the prompt version`
    );
    check(
      !card.drawTexts.includes(card.keys.siteRank),
      `${label} PNG still draws the site-rank label`
    );
  }

  function assertCardStats(card, label) {
    const expected = card.expected;
    const details = card.drawDetails;
    const texts = card.drawTexts;
    const hand = (draw) => HAND_FONT.test(draw.font);
    check(card.currentMatched, `${label} could not attribute the PNG to its own canvas`);
    check(
      card.allFontsReady,
      `${label} drew canvas text before its font was ready: ${JSON.stringify(
        details.filter((draw) => !draw.ready)
      )}`
    );
    check(card.natural[0] === 900 && card.natural[1] === 1260, `${label} PNG is not 900x1260`);
    assertNoPngStats(card, label);

    /* Exactly one wins field. The label is real i18n copy, the value is the
       immutable snapshot's actual integer (including 0 on injected snapshots). */
    const winsLabelDraws = details.filter((draw) => draw.text === card.keys.roundWins);
    const winsValueDraws = details.filter((draw) => draw.text === String(expected.roundWins));
    check(winsLabelDraws.length === 1, `${label} draws the wins label ${winsLabelDraws.length} times`);
    check(winsValueDraws.length === 1, `${label} draws the wins value ${winsValueDraws.length} times`);
    const winsLabelDraw = winsLabelDraws[0];
    const winsValueDraw = winsValueDraws[0];
    check(!hand(winsLabelDraw) && !hand(winsValueDraw), `${label} wins field is not a readable face`);
    check(fontSize(winsLabelDraw) >= 26, `${label} wins label is only ${fontSize(winsLabelDraw)}px`);
    check(fontSize(winsValueDraw) >= 44, `${label} wins value is only ${fontSize(winsValueDraw)}px`);
    check(
      Math.abs(winsLabelDraw.y - winsValueDraw.y) <= 0.5,
      `${label} wins label and value are not on one line`
    );
    const winsLeft = winsLabelDraw.x;
    const winsRight = winsValueDraw.x + winsValueDraw.width;
    check(
      winsLeft >= 268 && winsRight <= 632,
      `${label} wins field crosses its single data zone (${winsLeft}..${winsRight})`
    );
    check(
      Math.abs((winsLeft + winsRight) / 2 - 450) <= 1.5,
      `${label} wins field is not centred in its data zone`
    );
    card.winsLabelSize = fontSize(winsLabelDraw);
    card.winsValueSize = fontSize(winsValueDraw);

    /* Real champion name, body face, one line for normal names. */
    const nameDraws = details.filter((draw) => draw.text === expected.championName);
    check(nameDraws.length === 1, `${label} did not draw the champion name ${expected.championName}`);
    const nameDraw = nameDraws[0];
    check(!hand(nameDraw), `${label} model name uses the brush font instead of a readable face`);
    check(fontSize(nameDraw) >= 30, `${label} model name is only ${fontSize(nameDraw)}px`);
    check(nameDraw.align === "center" && Math.abs(nameDraw.x - 450) <= 0.5, `${label} name is not centred`);
    check(nameDraw.width <= 548.5, `${label} name is wider than the yellow banner`);
    check(
      nameDraw.y >= 850 && nameDraw.y <= 920,
      `${label} name baseline is outside the yellow banner`
    );
    card.nameSize = fontSize(nameDraw);

    /* Decorative static title: contain, centred, and the real i18n title must
       not also be drawn as a second text title. */
    check(card.titleDraws.length === 1, `${label} draws the ticket title image ${card.titleDraws.length} times`);
    const title = card.titleDraws[0];
    check(title.args.length === 4, `${label} cropped the ticket title image`);
    const [titleX, titleY, titleWidth, titleHeight] = title.args;
    const [titleNaturalWidth, titleNaturalHeight] = title.natural;
    check(
      titleNaturalWidth > 0 &&
        titleNaturalHeight > 0 &&
        Math.abs(titleWidth / titleHeight - titleNaturalWidth / titleNaturalHeight) < 0.01,
      `${label} ticket title image is distorted`
    );
    check(
      Math.abs(titleX + titleWidth / 2 - 450) <= 0.6 &&
        titleX >= 110 &&
        titleX + titleWidth <= 790 &&
        titleY >= 100 &&
        titleY + titleHeight <= 440,
      `${label} ticket title image is clipped or off-centre`
    );
    check(
      !texts.includes(card.keys.cardTitle),
      `${label} draws a second text title in addition to the ticket title image`
    );

    check(card.brandDraws.length === 1, `${label} draws the brand logo ${card.brandDraws.length} times`);
    const brand = card.brandDraws[0];
    check(brand.args.length === 4, `${label} cropped the brand logo`);
    const [brandX, brandY, brandWidth, brandHeight] = brand.args;
    const [brandNaturalWidth, brandNaturalHeight] = brand.natural;
    check(
      brandNaturalWidth > 0 &&
        brandNaturalHeight > 0 &&
        Math.abs(brandWidth / brandHeight - brandNaturalWidth / brandNaturalHeight) < 0.01,
      `${label} brand logo is distorted`
    );
    check(
      brandX >= 60 &&
        brandX + brandWidth <= 280 &&
        brandY >= 50 &&
        brandY + brandHeight <= 122,
      `${label} brand logo is clipped or misplaced`
    );
    check(!texts.includes("Peliarena"), `${label} draws a second hand-written brand wordmark`);

    const art = card.artDraws.find((draw) => draw.path === expected.artPath);
    check(art, `${label} did not draw the real champion artwork ${expected.artPath}`);
    check(art.args.length === 4, `${label} cropped the source artwork`);
    check(art.revision === "feedback-v17", `${label} artwork lacks the current art revision`);
    const [dx, dy, dw, dh] = art.args;
    const [naturalWidth, naturalHeight] = art.natural;
    check(naturalWidth > 0 && naturalHeight > 0, `${label} artwork has no intrinsic pixels`);
    check(
      Math.abs(dw / dh - naturalWidth / naturalHeight) < 0.01,
      `${label} artwork is distorted: ${naturalWidth}x${naturalHeight} -> ${dw}x${dh}`
    );
    check(
      dx >= 120 - 0.5 &&
        dy >= 438 - 0.5 &&
        dx + dw <= 780 + 0.5 &&
        dy + dh <= 810 + 0.5 &&
        Math.abs(dy + dh - 810) <= 0.5,
      `${label} artwork is not fully contained in its ticket stage`
    );

    /* Pixel proof: the drawn PNG really contains the title image, the yellow
       banner, one blue wins value in its data zone and the real artwork inside
       the recorded draw box. Numbers came from the same canvas, not from the
       page DOM. */
    const pixels = card.pixels;
    check(pixels.title.count > 1000, `${label} PNG has no title pixels`);
    check(
      pixels.banner.count > 15000 &&
        pixels.banner.box &&
        pixels.banner.box[2] >= 640 &&
        pixels.banner.box[1] >= 820 &&
        pixels.banner.box[1] <= 950,
      `${label} PNG yellow name banner is missing or misplaced: ${JSON.stringify(pixels.banner)}`
    );
    check(
      pixels.wins.count > 300 && pixels.wins.box,
      `${label} PNG has no blue wins value pixels: ${JSON.stringify(pixels.wins)}`
    );
    check(
      pixels.wins.box[0] >= 280 &&
        pixels.wins.box[0] + pixels.wins.box[2] <= 620 &&
        pixels.wins.box[1] >= 960 &&
        pixels.wins.box[1] + pixels.wins.box[3] <= 1120,
      `${label} PNG wins pixels escaped the single data zone: ${JSON.stringify(pixels.wins.box)}`
    );
    check(
      pixels.art.count > 100 && pixels.art.box,
      `${label} PNG has no artwork pixels: ${JSON.stringify(pixels.art)}`
    );
    const artBox = pixels.artBox;
    check(artBox, `${label} lost the recorded artwork rectangle`);
    check(
      pixels.art.box[0] >= artBox[0] - 1 &&
        pixels.art.box[1] >= artBox[1] - 1 &&
        pixels.art.box[0] + pixels.art.box[2] <= artBox[2] + 1 &&
        pixels.art.box[1] + pixels.art.box[3] <= artBox[3] + 1,
      `${label} artwork pixels escape their contained rectangle`
    );
  }

  /* Synthetic snapshots are injected only for contract edges the live API
     cannot produce: zero wins, long names and the historical demo alias. They
     reuse the real snapshot/artwork and each render goes through the same
     production drawShareCanvas, with the same canvas monitor. */
  async function syntheticContract(target, baseSnapshot) {
    return target.evaluate(async (base) => {
      const { drawShareCanvas, displaySnapshotChampionName } = await import("/web/share.mjs");
      const { t } = await import("/web/i18n.mjs");
      const render = async (snapshot, lang = "zh") => {
        const canvas = document.createElement("canvas");
        await drawShareCanvas(canvas, snapshot, "synthetic-contract-token", { t, lang });
        const record = (window.__shareRenders ?? []).find((entry) => entry.canvas === canvas);
        const context = canvas.getContext("2d");
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const boxFor = (predicate, region = [0, 0, canvas.width, canvas.height]) => {
          let count = 0;
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -1;
          let maxY = -1;
          for (let y = region[1]; y < region[3]; y += 1) {
            for (let x = region[0]; x < region[2]; x += 1) {
              const offset = (y * canvas.width + x) * 4;
              if (!predicate(pixels[offset], pixels[offset + 1], pixels[offset + 2])) continue;
              count += 1;
              minX = Math.min(minX, x);
              minY = Math.min(minY, y);
              maxX = Math.max(maxX, x);
              maxY = Math.max(maxY, y);
            }
          }
          return { count, box: count > 0 ? [minX, minY, maxX - minX + 1, maxY - minY + 1] : null };
        };
        return {
          width: canvas.width,
          height: canvas.height,
          texts: record?.draws.map((draw) => draw.text) ?? [],
          details: record?.draws.map((draw) => ({
            text: draw.text,
            font: draw.font,
            width: draw.width,
            x: draw.x,
            y: draw.y,
            align: draw.align
          })) ?? [],
          images: record?.images ?? [],
          displayName: displaySnapshotChampionName(snapshot),
          magenta: boxFor((r, g, b) => r > 220 && g < 80 && b > 220, [0, 430, canvas.width, canvas.height])
        };
      };
      const zero = await render({
        ...base,
        roundWins: 0,
        siteRank: 0,
        champion: { ...base.champion, name: "Zero Wins Runner" },
        statsAt: "2020-01-02T03:04:05+08:00"
      });
      const longName =
        "A Very Long Model Name With Quantization And Long Context 2026 Edition";
      const long = await render({
        ...base,
        roundWins: 3,
        champion: { ...base.champion, name: longName }
      });
      const legacy = await render({
        ...base,
        mode: "demo",
        roundWins: 1,
        champion: { ...base.champion, name: "Demo Sample A" }
      });
      const magentaSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">' +
        '<rect width="100" height="100" fill="#ff00ff"/></svg>';
      const magentaUri = `data:image/svg+xml;base64,${btoa(magentaSvg)}`;
      const square = await render({
        ...base,
        roundWins: 5,
        champion: { ...base.champion, name: "Contained Square", artUrl: magentaUri }
      });
      return { zero, long, legacy, square, longName };
    }, baseSnapshot);
  }

  function waitForCard(target, token, label = "share card") {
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
    ).catch((error) => {
      throw new Error(`${label} never became ready: ${error.message}`);
    });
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

  /* Screenshot the rendered element and measure the actual magenta pixels in
     the PNG. This checks the drawn content, not the element's box ratio: a
     contained 100x100 SVG can legitimately sit in a 358x228 box with white
     letterboxing on both sides. */
  async function screenshotColorBounds(target, selector) {
    await target.waitForTimeout(100);
    const png = await target.locator(selector).screenshot();
    check(Buffer.isBuffer(png) && png.length > 0, `${selector} screenshot is empty`);
    const dataUrl = `data:image/png;base64,${png.toString("base64")}`;
    return target.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const frame = context.getImageData(0, 0, canvas.width, canvas.height);
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -1;
      let maxY = -1;
      let count = 0;
      for (let y = 0; y < frame.height; y += 1) {
        for (let x = 0; x < frame.width; x += 1) {
          const offset = (y * frame.width + x) * 4;
          const red = frame.data[offset];
          const green = frame.data[offset + 1];
          const blue = frame.data[offset + 2];
          const alpha = frame.data[offset + 3];
          if (red > 190 && green < 90 && blue > 190 && alpha > 160) {
            count += 1;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
      }
      return {
        image: [frame.width, frame.height],
        count,
        box: count > 0 ? [maxX - minX + 1, maxY - minY + 1] : [0, 0],
        bounds: count > 0 ? [minX, minY, maxX, maxY] : null
      };
    }, dataUrl);
  }

  try {
    /* ------------------------------------------------------------------ */
    /* A. Cold guest: font + artwork delayed, early download, race, lang,
       download, QR, retry and leave-page behavior.                        */
    /* ------------------------------------------------------------------ */
    const guest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN",
      timezoneId: "UTC"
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
    await installShareProbe(guest);
    await addStaticAssets(guest, { delayMs: 2500 });
    await g.route("**/*.woff2", async (route) => {
      await sleep(3000);
      await route.continue();
    });
    await g.route(/\/api\/art\//, async (route) => {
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
    check(early.draws === 0, `canvas text was drawn before fonts/title/artwork loaded: ${early.draws}`);
    check(early.blobs === 0, `a PNG was encoded before fonts/title/artwork completed: ${early.blobs}`);
    /* The snapshot fetch already succeeded; slow fonts/title/artwork must not
       replace the same snapshot's page rank + full UTC+8 time with a loading
       string, and must not erase it. */
    await assertSnapshotMeta(g, cardExpectations(one), "slow one-win preparing");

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
    await waitForCard(g, seven.token, "ready seven-win card");
    const ready = await readCard(g, cardExpectations(seven));
    check(ready.token === seven.token, `published snapshot is ${ready.token}, expected B`);
    check(ready.lang === "zh", `unexpected published language ${ready.lang}`);
    check(ready.natural[0] === 900 && ready.natural[1] === 1260, "published PNG is not 900x1260");
    check(!ready.downloadDisabled, "download must be enabled after publication");
    check(ready.pendingHidden && ready.errorHidden, "pending/error state was not cleared");
    assertShareMeta(ready, "ready share");
    assertCardStats(ready, "ready share");
    check(ready.titleDraws[0].path === titlePaths.zh, "Chinese card did not use the zh ticket title");
    const qrReady = await qrMatches(g, seven.token);
    check(qrReady.ok, `QR does not match the current snapshot URL: ${JSON.stringify(qrReady)}`);

    // Wait until the late 1-win render has actually encoded its own PNG, then
    // prove it never replaced B's published preview/meta/URL.
    if (ready.blobs < 2) {
      await g.waitForFunction(() => (window.__shareBlobs ?? []).length >= 2, { timeout: 15000 });
    }
    await sleep(500);
    const afterLate = await readCard(g, cardExpectations(seven));
    check(afterLate.token === seven.token, `late A publish replaced B with ${afterLate.token}`);
    check(afterLate.hash === ready.hash, "late A overwrote the published B PNG");
    check(afterLate.meta === ready.meta, "late A overwrote the published B metadata");
    check(afterLate.currentMatched, "the published B PNG lost its own canvas mapping");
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
    const english = await readCard(g, cardExpectations(seven, "en"));
    check(english.token === seven.token, "locale change switched the share token");
    check(english.hash !== ready.hash, "locale change did not publish the English PNG");
    assertShareMeta(english, "English share");
    assertCardStats(english, "English share");
    check(english.titleDraws[0].path === titlePaths.en, "English card did not use the en ticket title");
    const qrEnglish = await qrMatches(g, seven.token);
    check(qrEnglish.ok, "locale change changed the QR payload");
    check(guestSharePosts === 0, "locale change created a new share");

    // The lead's real 1340x672 desktop screenshot shows a ~354px card preview.
    // Assert the enlarged labels also stay readable at that CSS width, not just
    // in the 900px source image.
    await g.setViewportSize({ width: 1340, height: 672 });
    await sleep(400);
    const compactPreview = await g.evaluate(() => {
      const image = document.querySelector("#share-preview");
      return {
        viewport: [innerWidth, innerHeight],
        width: image?.getBoundingClientRect().width ?? 0,
        height: image?.getBoundingClientRect().height ?? 0
      };
    });
    const compactLabelCss = (english.winsLabelSize * compactPreview.width) / 900;
    const compactValueCss = (english.winsValueSize * compactPreview.width) / 900;
    const compactNameCss = (english.nameSize * compactPreview.width) / 900;
    check(
      compactPreview.width > 0 &&
        compactLabelCss >= 10 &&
        compactValueCss >= 18 &&
        compactNameCss >= 14,
      `English ticket text is too small at the 1340x672 preview (${compactPreview.width}px): ` +
        `label ${compactLabelCss.toFixed(2)}, value ${compactValueCss.toFixed(2)}, name ${compactNameCss.toFixed(2)} CSS px`
    );
    /* The merged UI/layout branch renders the same 900px card in a verified
       ~354px preview at 1340x672. Keep a deterministic readability floor for
       that real carrier too; the previous 20px stats labels only reached
       7.87 CSS px there. */
    const referencePreviewWidth = 354;
    const referenceLabelCss = (english.winsLabelSize * referencePreviewWidth) / 900;
    const referenceValueCss = (english.winsValueSize * referencePreviewWidth) / 900;
    const referenceNameCss = (english.nameSize * referencePreviewWidth) / 900;
    check(
      referenceLabelCss >= 10 && referenceValueCss >= 18 && referenceNameCss >= 14,
      `English ticket text is too small at the verified ${referencePreviewWidth}px preview: ` +
        `label ${referenceLabelCss.toFixed(2)}, value ${referenceValueCss.toFixed(2)}, name ${referenceNameCss.toFixed(2)} CSS px`
    );
    await g.screenshot({ path: "/tmp/peliarena-share-1340.png" });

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

    /* The back-home link is being moved to the shared header (class
       share-home) by the visual branch. Accept either its header form or the
       current in-page fallback here, but once the header form exists it must be
       the only visible back-home entry and carry the real link contract. */
    const shareHome = await g.evaluate(() => {
      const normalize = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
      const visible = (element) =>
        element instanceof HTMLElement &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== "hidden";
      const headerLinks = [...document.querySelectorAll(".site-header a.share-home")];
      const viewLinks = [...document.querySelectorAll("#view-share a[href='#/']")];
      const visibleHeaderLinks = headerLinks.filter(visible);
      const visibleViewLinks = viewLinks.filter(visible);
      const header = visibleHeaderLinks[0] ?? headerLinks[0] ?? null;
      const fallback = visibleViewLinks[0] ?? viewLinks[0] ?? null;
      const link = header ?? fallback;
      const labelIn = (element) => {
        if (!(element instanceof HTMLElement)) return null;
        return (
          element.querySelector('[data-i18n="share.home"]') ??
          (element.matches('[data-i18n="share.home"]') ? element : null)
        );
      };
      const label = labelIn(link);
      const headerLabels = header
        ? [...header.querySelectorAll('[data-i18n="share.home"]')]
        : [];
      const allLabels = [...document.querySelectorAll('[data-i18n="share.home"]')];
      return {
        header: Boolean(header),
        headerCount: headerLinks.length,
        viewCount: viewLinks.length,
        visibleHeaderLinks: visibleHeaderLinks.length,
        href: link?.getAttribute("href") ?? null,
        classes: link?.className ?? "",
        dataAction: link?.getAttribute("data-action") ?? null,
        anchorI18n: link?.getAttribute("data-i18n") ?? null,
        labelI18n: label?.getAttribute("data-i18n") ?? null,
        labelText: normalize(label?.textContent),
        anchorText: normalize(link?.innerText),
        labelVisible: label ? visible(label) : false,
        headerLabelCount: headerLabels.length,
        headerVisibleLabelCount: headerLabels.filter(visible).length,
        visibleLabelCount: allLabels.filter(visible).length,
        visibleLinks: [...visibleHeaderLinks, ...visibleViewLinks].length
      };
    });
    check(shareHome.href === "#/", `share back-home link href is ${shareHome.href}`);
    check(shareHome.visibleLinks === 1, "share page exposes duplicate visible back-home links");
    check(
      shareHome.labelI18n === "share.home" && shareHome.labelVisible,
      `share back-home label is missing/hidden: ${JSON.stringify(shareHome)}`
    );
    check(
      shareHome.labelText === "Back home" && shareHome.anchorText.includes("Back home"),
      `share back-home English copy is not visible: ${JSON.stringify(shareHome)}`
    );
    check(
      shareHome.visibleLabelCount === 1,
      "share page exposes duplicate visible share.home labels"
    );
    if (shareHome.header) {
      check(shareHome.headerCount === 1, "header exposes duplicate share-home links");
      check(
        shareHome.visibleHeaderLinks === 1,
        "header share-home link is hidden on the share page"
      );
      check(shareHome.classes.split(/\s+/).includes("share-home"), "header home link lacks share-home");
      check(
        shareHome.headerLabelCount === 1 && shareHome.headerVisibleLabelCount === 1,
        `header share-home label is missing/duplicated: ${JSON.stringify(shareHome)}`
      );
    }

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
    await addStaticAssets(leaveGuest);
    await lp.route(/\/api\/art\//, async (route) => {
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
    const leaveHome = await lp.evaluate(() => {
      const normalize = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
      const visible = (element) =>
        element instanceof HTMLElement &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility !== "hidden";
      const header = [...document.querySelectorAll(".site-header a.share-home")].find(visible) ?? null;
      const fallback = [...document.querySelectorAll("#view-share a[href='#/']")].find(visible) ?? null;
      const link = header ?? fallback;
      const label = link?.querySelector('[data-i18n="share.home"]') ?? null;
      if (!(link instanceof HTMLAnchorElement)) return { clicked: false };
      const result = {
        clicked: true,
        header: Boolean(header),
        href: link.getAttribute("href"),
        text: normalize(label?.textContent),
        labelVisible: label ? visible(label) : false
      };
      link.click();
      return result;
    });
    check(leaveHome.clicked, "the share page has no real back-home anchor to click");
    check(
      leaveHome.href === "#/" && leaveHome.text === "回到首页" && leaveHome.labelVisible,
      `share back-home Chinese copy is not visible/clickable: ${JSON.stringify(leaveHome)}`
    );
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

    /* Snapshot fetch states are separate from material states: while a new
       snapshot is still being fetched the old meta must not survive, and a
       failed fetch must not leave stale rank/time from the previous card. */
    const fetchGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(fetchGuest);
    await addStaticAssets(fetchGuest);
    const fgp = await fetchGuest.newPage();
    let fetchPosts = 0;
    fgp.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) fetchPosts += 1;
    });
    await fgp.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await waitForCard(fgp, one.token, "fetch-state one card");
    const oneMetaState = await assertSnapshotMeta(
      fgp,
      cardExpectations(one),
      "one snapshot meta"
    );
    await fgp.route(
      (url) => url.pathname === `/api/shares/${seven.token}`,
      async (route) => {
        await sleep(1500);
        await route.continue();
      }
    );
    await fgp.evaluate((token) => {
      location.hash = `#/share/${token}`;
    }, seven.token);
    await sleep(300);
    const loadingNext = await readMetaState(fgp);
    check(
      loadingNext.meta !== oneMetaState.meta && !RANK_FIELD.test(loadingNext.meta),
      `a new snapshot fetch kept the old rank/time meta: ${loadingNext.meta}`
    );
    check(
      loadingNext.previewHidden && loadingNext.downloadDisabled && loadingNext.errorHidden,
      "a new snapshot fetch published/locked the wrong state"
    );
    await waitForCard(fgp, seven.token, "slow fetch seven card");
    const sevenMetaState = await assertSnapshotMeta(
      fgp,
      cardExpectations(seven),
      "seven snapshot meta after slow fetch"
    );
    await fgp.evaluate(() => {
      location.hash = "#/share/not-a-real-token";
    });
    await waitForShareError(fgp);
    const failedFetch = await readMetaState(fgp);
    check(
      failedFetch.meta !== sevenMetaState.meta && !RANK_FIELD.test(failedFetch.meta),
      `a failed snapshot fetch kept the previous rank/time meta: ${failedFetch.meta}`
    );
    check(failedFetch.meta.trim().length > 0, "a failed snapshot fetch left meta empty without a real error");
    check(
      failedFetch.previewHidden && failedFetch.downloadDisabled && !failedFetch.errorHidden,
      "a failed snapshot fetch left a preview/download available"
    );
    check(fetchPosts === 0, "reading/fetch states created a new share");

    // Explicit font failure + retry on the same snapshot, with no new share and
    // no changed snapshot facts.
    const fontGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(fontGuest);
    await addStaticAssets(fontGuest);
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
      meta: document.querySelector("#share-meta")?.textContent ?? "",
      viewText: document.querySelector("#view-share")?.innerText ?? ""
    }));
    check(fontFailure.text.includes("字体"), `font failure text is not explicit: ${fontFailure.text}`);
    check(fontFailure.downloadDisabled, "download must stay disabled after a font failure");
    check(fontFailure.previewHidden, "a font failure must not publish a partial image");
    check(!fontFailure.retryHidden, "a font failure must offer a retry for this snapshot");
    assertMetaContent(fontFailure.meta, fontFailure.viewText, cardExpectations(one), "font failure");
    await fp.unroute("**/*.woff2");
    await fp.click("#share-error-retry");
    await waitForCard(fp, one.token, "font retry card");
    const fontRetry = await readCard(fp, cardExpectations(one));
    check(fontRetry.token === one.token, "font retry left the snapshot");
    check(fontRetry.natural[0] === 900 && fontRetry.natural[1] === 1260, "font retry PNG is wrong");
    assertShareMeta(fontRetry, "font retry share");
    assertCardStats(fontRetry, "font retry share");
    check(fontPosts === 0, "font retry created a new share");

    // Explicit artwork failure + retry on the same snapshot.
    const artGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(artGuest);
    await addStaticAssets(artGuest);
    const ap = await artGuest.newPage();
    let artPosts = 0;
    ap.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) artPosts += 1;
    });
    await ap.route(/\/api\/art\//, (route) => route.abort());
    await ap.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await waitForShareError(ap);
    const artFailure = await ap.evaluate(() => ({
      text: document.querySelector("#share-error-text")?.textContent ?? "",
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled),
      meta: document.querySelector("#share-meta")?.textContent ?? "",
      viewText: document.querySelector("#view-share")?.innerText ?? ""
    }));
    check(
      /(?:作品图|素材|分享图)/.test(artFailure.text) && /(?:加载|失败|重试)/.test(artFailure.text),
      `art failure text is not the visible asset error: ${artFailure.text}`
    );
    check(artFailure.previewHidden, "an artwork failure must not publish a placeholder card");
    check(artFailure.downloadDisabled, "download must stay disabled after an artwork failure");
    assertMetaContent(artFailure.meta, artFailure.viewText, cardExpectations(one), "art failure");
    await ap.unroute(/\/api\/art\//);
    await ap.click("#share-error-retry");
    await waitForCard(ap, one.token, "art retry card");
    const artRetry = await readCard(ap, cardExpectations(one));
    check(artRetry.token === one.token, "artwork retry left the snapshot");
    check(artRetry.natural[0] === 900 && artRetry.natural[1] === 1260, "artwork retry PNG is wrong");
    assertShareMeta(artRetry, "artwork retry share");
    assertCardStats(artRetry, "artwork retry share");
    check(artPosts === 0, "artwork retry created a new share");

    /* The required static ticket title is not allowed to fail silently: a
       missing title must become ShareRenderError('art'), show the existing
       visible error and a real retry, then succeed on the same snapshot. */
    const titleGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(titleGuest);
    /* A mutable gate lets the same context fail once and then succeed: an
       unroute() of a predicate route is not a stable way to model recovery. */
    let failTitle = true;
    await addStaticAssets(titleGuest, { titleGate: () => failTitle });
    const tp = await titleGuest.newPage();
    let titlePosts = 0;
    tp.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) titlePosts += 1;
    });
    await tp.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await waitForShareError(tp);
    const titleFailure = await tp.evaluate(() => ({
      text: document.querySelector("#share-error-text")?.textContent ?? "",
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled),
      retryHidden: Boolean(document.querySelector("#share-error-retry")?.hidden),
      meta: document.querySelector("#share-meta")?.textContent ?? "",
      viewText: document.querySelector("#view-share")?.innerText ?? ""
    }));
    check(
      /(?:作品图|素材|分享图)/.test(titleFailure.text) && /(?:加载|失败|重试)/.test(titleFailure.text),
      `title failure text is not the visible asset error: ${titleFailure.text}`
    );
    check(titleFailure.previewHidden, "a title-image failure must not publish a partial card");
    check(titleFailure.downloadDisabled, "download must stay disabled after a title-image failure");
    check(!titleFailure.retryHidden, "a title-image failure must offer the real retry");
    assertMetaContent(titleFailure.meta, titleFailure.viewText, cardExpectations(one), "title failure");
    failTitle = false;
    await tp.click("#share-error-retry");
    await waitForCard(tp, one.token, "title retry card");
    const titleRetry = await readCard(tp, cardExpectations(one));
    check(titleRetry.token === one.token, "title retry left the snapshot");
    assertShareMeta(titleRetry, "title retry share");
    assertCardStats(titleRetry, "title retry share");
    check(titleRetry.titleDraws[0].path === titlePaths.zh, "title retry lost the zh ticket title");
    check(titlePosts === 0, "title retry created a new share");

    /* The required transparent original brand logo is a single image asset:
       its failure must use the same visible art-error retry, then recover on
       the same snapshot without a second wordmark or a duplicate logo. */
    const brandGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(brandGuest);
    let failBrand = true;
    await addStaticAssets(brandGuest, { brandGate: () => failBrand });
    const bp = await brandGuest.newPage();
    let brandPosts = 0;
    bp.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) brandPosts += 1;
    });
    await bp.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await waitForShareError(bp);
    const brandFailure = await bp.evaluate(() => ({
      text: document.querySelector("#share-error-text")?.textContent ?? "",
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      downloadDisabled: Boolean(document.querySelector('[data-action="download-share"]')?.disabled),
      retryHidden: Boolean(document.querySelector("#share-error-retry")?.hidden),
      meta: document.querySelector("#share-meta")?.textContent ?? "",
      viewText: document.querySelector("#view-share")?.innerText ?? ""
    }));
    check(
      /(?:作品图|素材|分享图)/.test(brandFailure.text) && /(?:加载|失败|重试)/.test(brandFailure.text),
      `brand failure text is not the visible asset error: ${brandFailure.text}`
    );
    check(brandFailure.previewHidden, "a brand-logo failure must not publish a partial card");
    check(brandFailure.downloadDisabled, "download must stay disabled after a brand-logo failure");
    check(!brandFailure.retryHidden, "a brand-logo failure must offer the real retry");
    assertMetaContent(brandFailure.meta, brandFailure.viewText, cardExpectations(one), "brand failure");
    failBrand = false;
    await bp.click("#share-error-retry");
    await waitForCard(bp, one.token, "brand retry card");
    const brandRetry = await readCard(bp, cardExpectations(one));
    check(brandRetry.token === one.token, "brand retry left the snapshot");
    assertShareMeta(brandRetry, "brand retry share");
    assertCardStats(brandRetry, "brand retry share");
    check(brandRetry.brandDraws[0].path === brandPath, "brand retry lost the transparent logo");
    check(brandPosts === 0, "brand retry created a new share");

    // A slow title image must keep the pending state (no partial canvas) and
    // still publish the real card when the asset arrives.
    const slowTitleGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(slowTitleGuest);
    await addStaticAssets(slowTitleGuest, { delayMs: 2500 });
    const stp = await slowTitleGuest.newPage();
    await stp.goto(`${origin}/#/share/${one.token}`, { waitUntil: "domcontentloaded" });
    await sleep(600);
    const slowTitleEarly = await stp.evaluate(() => ({
      draws: (window.__shareDraws ?? []).length,
      blobs: (window.__shareBlobs ?? []).length,
      pendingVisible: !document.querySelector("#share-pending")?.hidden,
      previewHidden: Boolean(document.querySelector("#share-preview")?.hidden),
      errorHidden: Boolean(document.querySelector("#share-error")?.hidden)
    }));
    check(slowTitleEarly.draws === 0, "a slow title image allowed an early canvas draw");
    check(slowTitleEarly.blobs === 0, "a slow title image allowed an early PNG encode");
    check(slowTitleEarly.pendingVisible, "a slow title image hid the real pending state");
    check(slowTitleEarly.previewHidden, "a slow title image published a partial preview");
    check(slowTitleEarly.errorHidden, "a slow title image showed an error before timing out");
    await assertSnapshotMeta(stp, cardExpectations(one), "slow title preparing");
    const slowTitleStart = Date.now();
    await waitForCard(stp, one.token, "slow title card");
    const slowTitleElapsed = Date.now() - slowTitleStart;
    check(slowTitleElapsed >= 1800, `slow title route finished too early (${slowTitleElapsed}ms)`);
    const slowTitleReady = await readCard(stp, cardExpectations(one));
    assertShareMeta(slowTitleReady, "slow title share");
    assertCardStats(slowTitleReady, "slow title share");

    // Fixed 900×1260 output must not multiply by the display DPR.
    const dprGuest = await newContext({
      acceptDownloads: true,
      deviceScaleFactor: 2,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(dprGuest);
    await addStaticAssets(dprGuest);
    const dprPage = await dprGuest.newPage();
    await dprPage.goto(`${origin}/#/share/${seven.token}`, { waitUntil: "domcontentloaded" });
    await waitForCard(dprPage, seven.token, "DPR 2 card");
    const dprCard = await readCard(dprPage, cardExpectations(seven));
    const dprValue = await dprPage.evaluate(() => window.devicePixelRatio);
    check(dprValue === 2, `DPR fixture did not apply: ${dprValue}`);
    check(
      dprCard.natural[0] === 900 && dprCard.natural[1] === 1260,
      `DPR ${dprValue} PNG is ${dprCard.natural[0]}x${dprCard.natural[1]}, not 900x1260`
    );
    assertCardStats(dprCard, "DPR 2 share");

    // Contract edges that the live API cannot produce: zero wins, a long real
    // name, the historical demo alias and a known-aspect artwork. Every render
    // goes through the production drawShareCanvas and the same canvas monitor.
    const syntheticGuest = await newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await installShareProbe(syntheticGuest);
    await addStaticAssets(syntheticGuest);
    const sy = await syntheticGuest.newPage();
    await sy.goto(`${origin}/#/share/${seven.token}`, { waitUntil: "domcontentloaded" });
    await waitForCard(sy, seven.token, "synthetic card");
    const synthetic = await syntheticContract(sy, seven.share);
    check(synthetic.zero.width === 900 && synthetic.zero.height === 1260, "zero-win card size changed");
    check(
      synthetic.zero.texts.filter((text) => text === "0").length === 1,
      `zero-win card did not draw exactly one real 0: ${synthetic.zero.texts.join(" | ")}`
    );
    check(
      !/统计时间|UTC\+8|名次|RANK AT STATS|Prompt|提示词|版本/i.test(synthetic.zero.texts.join(" | ")),
      "zero-win card drew rank/time/version text"
    );
    check(
      !synthetic.zero.texts.some((text) => text.includes("2020")) &&
        !synthetic.zero.texts.some((text) => text.includes("03:04")),
      "zero-win card drew the snapshot statsAt"
    );
    const longBanner = synthetic.long.details.filter(
      (draw) => draw.align === "center" && draw.y >= 830 && draw.y <= 940
    );
    check(longBanner.length >= 1 && longBanner.length <= 2, `long name used ${longBanner.length} banner lines`);
    check(
      longBanner.map((draw) => draw.text).join("") === synthetic.longName,
      `long name was clipped/reordered: ${longBanner.map((draw) => draw.text).join("|")}`
    );
    for (const draw of longBanner) {
      const size = Number.parseFloat((draw.font.match(/(\d+(?:\.\d+)?)px/) ?? [])[1] ?? "0");
      check(size >= 22, `long name line is only ${size}px`);
      check(draw.width <= 548.5, `long name line is ${draw.width}px wide`);
      check(Math.abs(draw.x - 450) <= 0.5, "long name line is not centred");
      check(
        draw.y - size * 0.7 >= 838 && draw.y + size * 0.7 <= 932,
        `long name line escapes the yellow banner at size ${size}`
      );
    }
    check(
      synthetic.legacy.displayName === "GPT-4.1" && synthetic.legacy.texts.includes("GPT-4.1"),
      `legacy demo snapshot did not map to the current display name: ${synthetic.legacy.displayName}`
    );
    check(
      !synthetic.legacy.texts.includes("Demo Sample A"),
      "legacy snapshot exposed its raw placeholder name"
    );
    const squareImage = synthetic.square.images.find(
      (entry) => typeof entry.src === "string" && entry.src.startsWith("data:image/svg+xml")
    );
    check(squareImage, "synthetic square artwork was not drawn from its data URL");
    check(squareImage.args.length === 4, "synthetic square artwork was cropped");
    const [squareX, squareY, squareWidth, squareHeight] = squareImage.args;
    check(
      Math.abs(squareWidth / squareHeight - 1) < 0.01,
      `synthetic square was stretched in drawImage: ${squareWidth}x${squareHeight}`
    );
    check(
      squareX >= 120 - 0.5 &&
        squareY >= 438 - 0.5 &&
        squareX + squareWidth <= 780 + 0.5 &&
        Math.abs(squareY + squareHeight - 810) <= 0.5,
      "synthetic square artwork is not fully contained in the ticket stage"
    );
    const magentaBox = synthetic.square.magenta.box;
    check(magentaBox && magentaBox[2] > 100, "synthetic square has no magenta pixels");
    check(
      Math.abs(magentaBox[2] - magentaBox[3]) <= 2,
      `contained square pixels are ${magentaBox[2]}x${magentaBox[3]}, not square`
    );
    check(
      Math.abs(magentaBox[0] + magentaBox[2] / 2 - 450) <= 1 &&
        Math.abs(magentaBox[1] + magentaBox[3] - 810) <= 1 &&
        magentaBox[2] < 640,
      `contained square is off-centre/bottom or stretched: ${JSON.stringify(magentaBox)}`
    );
    check(
      Math.abs(squareWidth - magentaBox[2]) <= 2 && Math.abs(squareHeight - magentaBox[3]) <= 2,
      "drawn artwork pixels do not match the recorded contained rectangle"
    );

    evidence.share = {
      early,
      earlyDownloadBlocked: !earlyDownload,
      ready: {
        token: ready.token,
        natural: ready.natural,
        bytes: ready.bytes,
        meta: ready.meta,
        stats: ready.expectedStats,
        previewWidth: ready.previewWidth,
        winsLabelSize: ready.winsLabelSize,
        winsValueSize: ready.winsValueSize,
        nameSize: ready.nameSize,
        titlePath: ready.titleDraws[0]?.path ?? null,
        titleArgs: ready.titleDraws[0]?.args ?? null,
        brandPath: ready.brandDraws[0]?.path ?? null,
        brandArgs: ready.brandDraws[0]?.args ?? null,
        artArgs: ready.artDraws.find((draw) => draw.path === seven.share.champion.artUrl)?.args ?? null,
        allFontsReady: ready.allFontsReady,
        blobs: ready.blobs,
        pixels: {
          title: ready.pixels.title,
          banner: ready.pixels.banner,
          wins: ready.pixels.wins,
          art: ready.pixels.art
        }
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
        previewWidth: english.previewWidth,
        winsLabelSize: english.winsLabelSize,
        winsValueSize: english.winsValueSize,
        nameSize: english.nameSize,
        titlePath: english.titleDraws[0]?.path ?? null,
        allFontsReady: english.allFontsReady
      },
      compactPreview: {
        ...compactPreview,
        labelCss: compactLabelCss,
        valueCss: compactValueCss,
        nameCss: compactNameCss,
        referenceWidth: referencePreviewWidth,
        referenceLabelCss,
        referenceValueCss,
        referenceNameCss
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
      shareHome,
      sharePosts: guestSharePosts,
      consoleErrors: guestErrors,
      fontFailure,
      fontRetry: {
        token: fontRetry.token,
        meta: fontRetry.meta,
        stats: fontRetry.expectedStats,
        posts: fontPosts
      },
      artFailure,
      artRetry: {
        token: artRetry.token,
        meta: artRetry.meta,
        stats: artRetry.expectedStats,
        posts: artPosts
      },
      titleFailure,
      titleRetry: {
        token: titleRetry.token,
        titlePath: titleRetry.titleDraws[0]?.path ?? null,
        posts: titlePosts
      },
      brandFailure,
      brandRetry: {
        token: brandRetry.token,
        brandPath: brandRetry.brandDraws[0]?.path ?? null,
        posts: brandPosts
      },
      snapshotFetch: {
        oneMeta: oneMetaState.meta,
        loadingNext,
        sevenMeta: sevenMetaState.meta,
        failedFetch,
        posts: fetchPosts
      },
      slowTitle: {
        early: slowTitleEarly,
        elapsedMs: slowTitleElapsed,
        titlePath: slowTitleReady.titleDraws[0]?.path ?? null
      },
      dpr2: {
        dpr: dprValue,
        natural: dprCard.natural,
        titlePath: dprCard.titleDraws[0]?.path ?? null,
        brandPath: dprCard.brandDraws[0]?.path ?? null
      },
      synthetic: {
        zeroWinsTexts: synthetic.zero.texts,
        zeroSize: [synthetic.zero.width, synthetic.zero.height],
        longName: synthetic.longName,
        longBanner: longBanner.map((draw) => ({
          text: draw.text,
          width: draw.width,
          y: draw.y,
          font: draw.font
        })),
        legacy: {
          displayName: synthetic.legacy.displayName,
          texts: synthetic.legacy.texts
        },
        square: {
          drawArgs: squareImage.args,
          magentaBox
        }
      }
    };

    /* ------------------------------------------------------------------ */
    /* C. Late intent callbacks: a delayed entry detail must not overwrite
       a newer dialog or open a ghost dialog after leaving, and a delayed
       share POST must not navigate, toast or unlock a newer request.      */
    /* ------------------------------------------------------------------ */
    const entryGuest = await newContext({
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    const ep = await entryGuest.newPage();
    const entryErrors = [];
    ep.on("console", (message) => {
      if (message.type() === "error") entryErrors.push(message.text());
    });
    const board = await publicJson(`/api/leaderboard?version=${versionId}`);
    const boardEntries = board?.entries ?? [];
    check(
      boardEntries.length >= 2,
      "the leaderboard has fewer than two entries for the detail race"
    );
    const entryA = boardEntries[0];
    const entryB = boardEntries[1];
    let entryDelay = 1300;
    await ep.route(
      (url) => url.pathname === `/api/entries/${entryA.entryId}`,
      async (route) => {
        const delay = entryDelay;
        entryDelay = 0;
        if (delay > 0) await sleep(delay);
        await route.continue();
      }
    );
    await ep.goto(`${origin}/#/leaderboard`, { waitUntil: "domcontentloaded" });
    await ep.waitForFunction(
      () => document.querySelectorAll('[data-action="open-entry"]').length >= 2,
      undefined,
      { timeout: 15000 }
    );

    // A is delayed 1.3s while B answers immediately: B wins the dialog and the
    // late A response must neither overwrite it nor toast.
    await ep.click(`[data-action="open-entry"][data-entry-id="${entryA.entryId}"]`);
    await ep.click(`[data-action="open-entry"][data-entry-id="${entryB.entryId}"]`);
    await ep.waitForFunction(
      (name) =>
        Boolean(document.querySelector("#entry-dialog")?.open) &&
        document.querySelector("#entry-name")?.textContent === name,
      entryB.name,
      { timeout: 10000 }
    );
    await sleep(1900); // A's delayed response lands in this window
    const entryAfterLate = await ep.evaluate(() => ({
      open: Boolean(document.querySelector("#entry-dialog")?.open),
      name: document.querySelector("#entry-name")?.textContent ?? "",
      toastHidden: document.querySelector("#toast")?.hidden ?? true,
      toastText: document.querySelector("#toast")?.textContent ?? ""
    }));
    check(
      entryAfterLate.open && entryAfterLate.name === entryB.name,
      `a late detail response replaced B with "${entryAfterLate.name}"`
    );
    check(
      entryAfterLate.toastHidden && !entryAfterLate.toastText,
      "the late detail response produced a ghost toast"
    );

    // ESC must hand focus back to the newest trigger (B), not a stale one.
    await ep.keyboard.press("Escape");
    await ep.waitForFunction(() => !document.querySelector("#entry-dialog")?.open, undefined, {
      timeout: 5000
    });
    const focusEntryId = await ep.evaluate(
      () => document.activeElement?.getAttribute("data-entry-id") ?? ""
    );
    check(
      focusEntryId === entryB.entryId,
      `ESC focus returned to "${focusEntryId}", expected the latest trigger B`
    );

    // A detail that is still pending when the user goes Home must not open a
    // ghost dialog (and must not toast) once its response finally arrives.
    entryDelay = 1300;
    await ep.click(`[data-action="open-entry"][data-entry-id="${entryA.entryId}"]`);
    await sleep(200);
    await ep.evaluate(() => {
      location.hash = "#/";
    });
    await ep.waitForFunction(
      () => document.querySelector("#app")?.dataset.view === "home",
      undefined,
      { timeout: 5000 }
    );
    await sleep(1900); // A's delayed response lands while on Home
    const entryAfterLeave = await ep.evaluate(() => ({
      openDialog: Boolean(document.querySelector("dialog[open]")),
      view: document.querySelector("#app")?.dataset.view ?? "",
      toastHidden: document.querySelector("#toast")?.hidden ?? true,
      toastText: document.querySelector("#toast")?.textContent ?? ""
    }));
    check(
      entryAfterLeave.view === "home" && !entryAfterLeave.openDialog,
      "a late detail response opened a ghost dialog on Home"
    );
    check(
      entryAfterLeave.toastHidden && !entryAfterLeave.toastText,
      "leaving the leaderboard produced a ghost entry toast"
    );
    check(
      entryErrors.length === 0,
      `entry race console errors: ${entryErrors.join(" | ").slice(0, 300)}`
    );

    const shareGuest = await newContext({
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN"
    });
    await shareGuest.addCookies([
      { name: "peliarena_device", value: one.device, url: `${origin}/` }
    ]);
    await addStaticAssets(shareGuest);
    const sp = await shareGuest.newPage();
    const shareRaceErrors = [];
    sp.on("console", (message) => {
      if (message.type() === "error") shareRaceErrors.push(message.text());
    });
    let shareRacePosts = 0;
    sp.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/shares")) {
        shareRacePosts += 1;
      }
    });
    // Per-POST delays: #1 slow (leave test), #2 medium (stale while newer
    // pending), #3 slowest (the newest click must still win). The abandoned
    // server snapshots stay; nothing is rolled back.
    const shareDelays = [1500, 1200, 2600];
    await sp.route(
      (url) => url.pathname === "/api/shares",
      async (route) => {
        const delay = shareDelays.length > 0 ? shareDelays.shift() : 0;
        if (delay > 0) await sleep(delay);
        await route.continue();
      }
    );
    const waitForShareableResult = () =>
      sp.waitForFunction(
        (name) => {
          const button = document.querySelector('[data-action="share-result"]');
          return (
            document.querySelector("#result-name")?.textContent === name &&
            button instanceof HTMLButtonElement &&
            !button.disabled
          );
        },
        one.share.champion.name,
        { timeout: 20000 }
      );

    await sp.goto(`${origin}/#/result/${one.session.id}`, { waitUntil: "domcontentloaded" });
    await waitForShareableResult();

    // 1) click share, go Home immediately: the late 2xx must not pull the
    // user back to #/share/<token> and must not toast.
    await sp.click('[data-action="share-result"]');
    await sp.evaluate(() => {
      location.hash = "#/";
    });
    await sp.waitForFunction(
      () => document.querySelector("#app")?.dataset.view === "home",
      undefined,
      { timeout: 5000 }
    );
    await sleep(2100); // POST #1 (1.5s) lands here
    const shareAfterLeave = await sp.evaluate(() => ({
      hash: location.hash,
      view: document.querySelector("#app")?.dataset.view ?? "",
      toastHidden: document.querySelector("#toast")?.hidden ?? true,
      toastText: document.querySelector("#toast")?.textContent ?? ""
    }));
    check(
      shareAfterLeave.hash === "#/" && shareAfterLeave.view === "home",
      `the late share response navigated to ${shareAfterLeave.hash}`
    );
    check(
      shareAfterLeave.toastHidden && !shareAfterLeave.toastText,
      "the late share response produced a ghost toast on Home"
    );

    // 2) re-enter the same result and start a newer share: the older in-flight
    // POST must neither navigate nor unlock the newer request's button.
    await sp.evaluate((id) => {
      location.hash = `#/result/${id}`;
    }, one.session.id);
    await waitForShareableResult();
    await sp.click('[data-action="share-result"]'); // POST #2, 1.2s delay
    await sp.evaluate(() => {
      location.hash = "#/";
    });
    await sp.waitForFunction(
      () => document.querySelector("#app")?.dataset.view === "home",
      undefined,
      { timeout: 5000 }
    );
    await sp.evaluate((id) => {
      location.hash = `#/result/${id}`;
    }, one.session.id);
    await waitForShareableResult();
    await sp.click('[data-action="share-result"]'); // POST #3, 2.6s delay
    await sleep(1500); // POST #2 lands here while POST #3 is still pending
    const shareMidRace = await sp.evaluate(() => ({
      hash: location.hash,
      view: document.querySelector("#app")?.dataset.view ?? "",
      buttonDisabled: Boolean(document.querySelector('[data-action="share-result"]')?.disabled),
      toastHidden: document.querySelector("#toast")?.hidden ?? true,
      toastText: document.querySelector("#toast")?.textContent ?? ""
    }));
    check(
      shareMidRace.hash === `#/result/${one.session.id}`,
      `the stale share response navigated to ${shareMidRace.hash}`
    );
    check(
      shareMidRace.buttonDisabled,
      "a stale share finally unlocked the newer request's button"
    );
    check(
      shareMidRace.toastHidden && !shareMidRace.toastText,
      "the stale share response produced a ghost toast"
    );

    // The newest click must still complete and land on its own share page.
    await sp.waitForFunction(
      () =>
        document.querySelector("#app")?.dataset.view === "share" &&
        location.hash.startsWith("#/share/"),
      undefined,
      { timeout: 30000 }
    );
    const finalToken = decodeURIComponent(
      (await sp.evaluate(() => location.hash)).replace(/^#\/share\//, "")
    );
    check(
      finalToken && finalToken !== one.token,
      "the final share navigation reused the prepared token"
    );
    const finalShare = await publicJson(`/api/shares/${finalToken}`);
    check(
      finalShare?.share?.roundWins === one.share.roundWins,
      "the final share page is not the result the user shared"
    );
    check(shareRacePosts === 3, `expected exactly 3 share POSTs, saw ${shareRacePosts}`);
    check(
      shareRaceErrors.length === 0,
      `share race console errors: ${shareRaceErrors.join(" | ").slice(0, 300)}`
    );

    evidence.intentCallbacks = {
      entry: {
        a: { id: entryA.entryId, name: entryA.name },
        b: { id: entryB.entryId, name: entryB.name },
        dialogKeptB: entryAfterLate.open && entryAfterLate.name === entryB.name,
        ghostToast: !entryAfterLate.toastHidden || Boolean(entryAfterLate.toastText),
        escFocusEntryId: focusEntryId,
        leave: entryAfterLeave,
        consoleErrors: entryErrors
      },
      share: {
        leave: shareAfterLeave,
        midRace: shareMidRace,
        finalToken,
        finalWins: finalShare?.share?.roundWins ?? null,
        posts: shareRacePosts,
        consoleErrors: shareRaceErrors
      }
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
          versionLinePresent: Boolean(document.querySelector("#result-version")),
          versionLineVisible: (() => {
            const node = document.querySelector("#result-version");
            if (!(node instanceof HTMLElement)) return false;
            return !node.hidden && node.getClientRects().length > 0;
          })(),
          versionLineText: document.querySelector("#result-version")?.textContent ?? "",
          sub: document.querySelector("#result-sub")?.textContent ?? "",
          rankLabel:
            document.querySelector('.result__stat span[data-i18n="result.siteRank"]')?.textContent ?? "",
          rank: document.querySelector("#result-rank")?.textContent ?? "",
          wins: document.querySelector("#result-wins")?.textContent ?? "",
          roundMetaPresent: Boolean(document.querySelector("#result-round-meta")),
          duplicatedRatio: /7\s*\/\s*7/.test(bodyText),
          visibleText: document.querySelector("#view-result")?.innerText ?? ""
        },
        fonts: {
          name: getComputedStyle(name).fontSize,
          meta: getComputedStyle(document.querySelector("#result-sub")).fontSize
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
      phone.art.natural[0] > 0 && phone.art.natural[1] > 0,
      "result artwork has no intrinsic size"
    );
    check(
      !phone.facts.versionLineVisible && !phone.facts.versionLineText.trim(),
      `the removed result version/time line is still visible: ${phone.facts.versionLineText}`
    );
    check(
      !/提示词\s*(?:v|V|版本)|Prompt\s+v|UTC\+8/.test(phone.facts.visibleText),
      `result page still exposes prompt version/time copy: ${phone.facts.visibleText}`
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

    /* Pixel-level contain proof. The old assertion compared the element box to
       the SVG's intrinsic ratio, which falsely flags a contained 100x100 image
       inside a 358x228 box. Draw a known magenta square temporarily, screenshot
       the rendered element, and measure the actual coloured pixels; then use a
       temporary object-fit:fill as the negative control and restore everything. */
    const magentaSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" preserveAspectRatio="none">' +
      '<rect width="100" height="100" fill="#ff00ff"/></svg>';
    const magentaUri = `data:image/svg+xml;base64,${Buffer.from(magentaSvg).toString("base64")}`;
    const originalArt = await rp.evaluate(() => {
      const art = document.querySelector("#result-art");
      return {
        src: art?.getAttribute("src") ?? null,
        inlineObjectFit: art?.style.objectFit ?? "",
        objectFit: art ? getComputedStyle(art).objectFit : ""
      };
    });
    check(originalArt.src, "the result artwork has no source to restore");
    await rp.evaluate(async (url) => {
      const art = document.querySelector("#result-art");
      if (!(art instanceof HTMLImageElement)) throw new Error("result artwork is missing");
      art.src = url;
      await art.decode();
      if (art.naturalWidth !== 100 || art.naturalHeight !== 100) {
        throw new Error(`test SVG is ${art.naturalWidth}x${art.naturalHeight}`);
      }
    }, magentaUri);
    const containedPixels = await screenshotColorBounds(rp, "#result-art");
    check(containedPixels.count > 1000, `contained magenta square is missing: ${JSON.stringify(containedPixels)}`);
    check(
      Math.abs(containedPixels.box[0] - containedPixels.box[1]) <= 6,
      `contained artwork pixels are not square: ${JSON.stringify(containedPixels)}`
    );

    const fillObjectFit = await rp.evaluate(() => {
      const art = document.querySelector("#result-art");
      if (!(art instanceof HTMLImageElement)) throw new Error("result artwork is missing");
      art.style.objectFit = "fill";
      return getComputedStyle(art).objectFit;
    });
    check(fillObjectFit === "fill", `negative control did not become fill: ${fillObjectFit}`);
    const stretchedPixels = await screenshotColorBounds(rp, "#result-art");
    check(stretchedPixels.count > 1000, `stretched magenta square is missing: ${JSON.stringify(stretchedPixels)}`);
    check(
      Math.abs(stretchedPixels.box[0] - stretchedPixels.box[1]) > 20,
      `fill negative control was not detected as stretched: ${JSON.stringify(stretchedPixels)}`
    );

    const restoredArt = await rp.evaluate(async ({ src, inlineObjectFit }) => {
      const art = document.querySelector("#result-art");
      if (!(art instanceof HTMLImageElement)) throw new Error("result artwork is missing");
      if (inlineObjectFit) art.style.objectFit = inlineObjectFit;
      else art.style.removeProperty("object-fit");
      art.src = src;
      await art.decode();
      return {
        src: art.getAttribute("src"),
        objectFit: getComputedStyle(art).objectFit,
        natural: [art.naturalWidth, art.naturalHeight]
      };
    }, { src: originalArt.src, inlineObjectFit: originalArt.inlineObjectFit });
    check(restoredArt.src === originalArt.src, `result artwork src was not restored: ${restoredArt.src}`);
    check(restoredArt.objectFit === originalArt.objectFit, `result artwork object-fit was not restored: ${restoredArt.objectFit}`);
    check(restoredArt.natural[0] > 0, "restored result artwork has no pixels");
    phone.pixelProbe = {
      contained: containedPixels,
      stretched: stretchedPixels,
      restored: restoredArt
    };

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
    const minDesktopArtHeight = Math.round(desktop.viewport.height * 0.4);
    const maxDesktopArtHeight = Math.round(desktop.viewport.height * 0.6);
    check(
      desktop.art.height >= minDesktopArtHeight,
      `desktop artwork is only ${desktop.art.height}px tall (below 40vh=${minDesktopArtHeight}px)`
    );
    check(
      desktop.art.height <= maxDesktopArtHeight,
      `desktop artwork is ${desktop.art.height}px tall (above the reasonable ${maxDesktopArtHeight}px cap)`
    );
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
        longName,
        pixelProbe: phone.pixelProbe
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