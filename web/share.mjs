/* P3 share rendering. The server owns the immutable snapshot; this module only
   turns that snapshot into a real canvas PNG and a real QR code. No upload,
   localStorage or original-device dependency is involved. The card is drawn
   from theme tokens and the catalogue SVG; the bounded brush titles are used by
   the DOM page, not pasted into the card as a screenshot. */

import qrcode from "/web/vendor/qrcode.mjs";
import { artworkUrl } from "./ui.mjs";

const CARD_WIDTH = 900;
const CARD_HEIGHT = 1260;

export class ShareRenderError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "ShareRenderError";
    this.kind = kind;
  }
}

/* The internal demo entries keep their catalogue ids and stored snapshots. The
   public display names are fixed for the intranet experience. Old immutable
   snapshots still carry "Demo Sample A–H" in their JSON; only rendering maps
   those exact names to the current display alias. Live or any other names pass
   through untouched, and the server snapshot/token/artUrl/stats stay unchanged. */
export const DEMO_DISPLAY_NAMES = Object.freeze({
  "demo-a": "GPT-4.1",
  "demo-b": "Claude 3.7 Sonnet",
  "demo-c": "Gemini 2.5 Pro",
  "demo-d": "DeepSeek V3",
  "demo-e": "Qwen3",
  "demo-f": "Kimi K2",
  "demo-g": "GLM-4.5",
  "demo-h": "Grok 3"
});

const LEGACY_DEMO_NAME_IDS = Object.freeze({
  "Demo Sample A": "demo-a",
  "Demo Sample B": "demo-b",
  "Demo Sample C": "demo-c",
  "Demo Sample D": "demo-d",
  "Demo Sample E": "demo-e",
  "Demo Sample F": "demo-f",
  "Demo Sample G": "demo-g",
  "Demo Sample H": "demo-h"
});

export function demoDisplayName(id) {
  return DEMO_DISPLAY_NAMES[id] ?? null;
}

export function displayChampionName(name, { mode = "live" } = {}) {
  if (mode !== "demo" || typeof name !== "string") return name;
  const id = LEGACY_DEMO_NAME_IDS[name];
  return id ? DEMO_DISPLAY_NAMES[id] : name;
}

export function displaySnapshotChampionName(snapshot) {
  return displayChampionName(snapshot?.champion?.name, { mode: snapshot?.mode });
}

export function shareUrl(token) {
  return new URL(`/#/share/${encodeURIComponent(token)}`, window.location.href).href;
}

function cssValue(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function firstFontFamily(stack) {
  const match = String(stack).match(/^\s*(?:"([^"]+)"|'([^']+)'|([^,]+))/);
  return (match?.[1] || match?.[2] || match?.[3] || "").trim();
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawQr(canvas, url) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const scale = 8;
  const quiet = 4;
  const size = (count + quiet * 2) * scale;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#132c59";
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (!qr.isDark(row, column)) continue;
      ctx.fillRect((column + quiet) * scale, (row + quiet) * scale, scale, scale);
    }
  }
  return { modules: count, url, size };
}

const imageCache = new Map();

async function loadArt(src) {
  if (typeof src !== "string" || src.trim() === "") {
    throw new ShareRenderError("art", "artwork URL is missing");
  }
  const resolved = artworkUrl(src);
  if (imageCache.has(resolved)) return imageCache.get(resolved);
  const image = new Image();
  image.decoding = "async";
  image.src = resolved;
  try {
    if (typeof image.decode === "function") await image.decode();
    else {
      await new Promise((resolve, reject) => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", reject, { once: true });
      });
    }
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error("artwork has no intrinsic size");
    }
  } catch {
    imageCache.delete(resolved);
    throw new ShareRenderError("art", "artwork failed to load");
  }
  imageCache.set(resolved, image);
  return image;
}

function statsParts(iso, lang) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new ShareRenderError("snapshot", "statsAt is not a valid timestamp");
  }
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
}

export function formatStatsAt(iso, lang = "zh") {
  return statsParts(iso, lang).stamp;
}

export function formatStatsClock(iso, lang = "zh") {
  return statsParts(iso, lang).time;
}

function drawCrown(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, size * 0.08);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-size / 2, size / 3);
  ctx.lineTo(-size * 0.36, -size / 3);
  ctx.lineTo(-size * 0.08, 0);
  ctx.lineTo(0, -size * 0.42);
  ctx.lineTo(size * 0.08, 0);
  ctx.lineTo(size * 0.36, -size / 3);
  ctx.lineTo(size / 2, size / 3);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size / 2, size / 3);
  ctx.lineTo(size / 2, size / 3);
  ctx.stroke();
  ctx.restore();
}

function drawSun(ctx, x, y, radius, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.58, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI * 2 * i) / 10;
    const inner = radius * 0.8;
    const outer = radius + (i % 2 === 0 ? radius * 0.24 : 0);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawConfetti(ctx, colors) {
  const pieces = [
    [82, 360, -0.5, 26, 8, colors.blue],
    [810, 330, 0.7, 24, 8, colors.yellow],
    [60, 690, 1.1, 34, 7, colors.yellow],
    [840, 640, -0.9, 28, 7, colors.blue],
    [120, 870, 0.4, 22, 7, colors.blue],
    [780, 830, -0.3, 30, 8, colors.yellow],
    [150, 250, 0.9, 18, 6, colors.yellow],
    [740, 250, -0.8, 18, 6, colors.blue]
  ];
  for (const [x, y, rotation, width, height, color] of pieces) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = color;
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.restore();
  }
}

function drawStar(ctx, x, y, radius, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (Math.PI * i) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

async function drawArt(ctx, artUrl, x, y, maxWidth, maxHeight) {
  const image = await loadArt(artUrl);
  const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, x + (maxWidth - width) / 2, y + maxHeight - height, width, height);
}

function fitFont(ctx, text, baseSize, maxWidth, family, weight = 400) {
  let size = baseSize;
  while (size > 18) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function fontSourceUrl(family) {
  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (!rule.style || typeof rule.style.getPropertyValue !== "function") continue;
      const declared = rule.style.getPropertyValue("font-family").replaceAll(/["']/g, "").trim();
      if (declared !== family) continue;
      const src = rule.style.getPropertyValue("src");
      const match = src.match(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)]+))\s*\)/);
      const path = (match?.[1] || match?.[2] || match?.[3] || "").trim();
      if (!path) continue;
      try {
        return new URL(path, sheet.href ?? document.baseURI).href;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/* A failed @font-face request can leave the CSS FontFace in a permanent error
   state, so retrying the same snapshot would keep failing even after the
   network recovers. Fetch the declared woff2 once and register a fresh
   FontFace under a private family name; the canvas then uses that loaded
   family for this render and later retries. */
const RETRY_FAMILY = "Peliarena Hand Retry";
let retryFaceLoaded = false;

async function loadFontFallback(sampleText) {
  const retrySpec = `400 84px "${RETRY_FAMILY}"`;
  if (retryFaceLoaded && document.fonts.check(retrySpec, sampleText)) return true;
  const family = firstFontFamily(cssValue("--font-hand")) || "serif";
  const url = fontSourceUrl(family);
  if (!url) return false;
  let bytes;
  try {
    const response = await fetch(url, { cache: "force-cache", credentials: "same-origin" });
    if (!response.ok) return false;
    bytes = await response.arrayBuffer();
  } catch {
    return false;
  }
  try {
    const face = new FontFace(RETRY_FAMILY, bytes, { style: "normal", weight: "400" });
    await face.load();
    document.fonts.add(face);
    retryFaceLoaded = true;
  } catch {
    return false;
  }
  return document.fonts.check(retrySpec, sampleText);
}

async function ensureHandFont(sampleText) {
  if (!document.fonts || typeof document.fonts.load !== "function") {
    throw new ShareRenderError("font", "FontFaceSet is unavailable");
  }
  const handStack = cssValue("--font-hand") || "serif";
  const retryStack = `"${RETRY_FAMILY}", ${handStack}`;
  const retrySpec = `400 84px "${RETRY_FAMILY}"`;
  if (retryFaceLoaded && document.fonts.check(retrySpec, sampleText)) return retryStack;
  await document.fonts.ready;
  const family = firstFontFamily(handStack) || "serif";
  const spec = `400 84px "${family.replaceAll('"', '\\"')}"`;
  let ready = false;
  try {
    await document.fonts.load(spec, sampleText);
    ready = document.fonts.check(spec, sampleText);
  } catch {
    ready = false;
  }
  if (ready) return handStack;
  if (await loadFontFallback(sampleText)) return retryStack;
  throw new ShareRenderError("font", "the hand-drawn font is not ready");
}

/**
 * Draw the immutable snapshot into an offscreen canvas. The caller owns the
 * canvas and only publishes the resulting PNG once this promise resolves.
 * Font and artwork failures reject instead of drawing a placeholder card.
 */
export async function drawShareCanvas(canvas, snapshot, token, { t, lang = "zh" } = {}) {
  if (!snapshot?.champion) throw new ShareRenderError("snapshot", "snapshot has no champion");
  if (typeof t !== "function") throw new TypeError("translate function is required");
  const translate = t;
  const stats = statsParts(snapshot.statsAt, lang);
  const englishCard = lang === "en";
  /* The hand font is only used for the Chinese brush title/tagline. English
     titles and all Latin model names, numbers and times use the readable body
     stack so the card survives being viewed as a phone-sized preview. */
  const hand = englishCard
    ? null
    : await ensureHandFont(
        [
          translate("share.cardTitleLine1", {}, lang),
          translate("share.cardTitleLine2", {}, lang),
          translate("share.cardTagline", {}, lang)
        ].join(" ")
      );

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = CARD_WIDTH;
  const height = CARD_HEIGHT;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.scale(dpr, dpr);

  const paper = cssValue("--color-paper") || "#f6fafd";
  const warm = cssValue("--color-paper-warm") || "#fffdf7";
  const ink = cssValue("--color-ink") || "#132c59";
  const inkSoft = cssValue("--color-ink-soft") || "#405a7e";
  const inkMuted = cssValue("--color-ink-muted") || "#6f849e";
  const blue = cssValue("--color-blue") || "#2764e7";
  const yellow = cssValue("--color-yellow") || "#fecf55";
  const line = cssValue("--color-line") || "#c6d3e3";
  const lineStrong = cssValue("--color-line-strong") || "#8da4c1";
  const body = cssValue("--font-body") || "sans-serif";
  const colors = { paper, warm, ink, inkSoft, inkMuted, blue, yellow, line, lineStrong, hand, body };

  // Page paper behind the slightly rotated card.
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.012);
  ctx.translate(-width / 2, -height / 2);

  // Paper card + double hand-drawn border.
  ctx.fillStyle = warm;
  roundRect(ctx, 24, 24, width - 48, height - 48, 18);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.strokeStyle = lineStrong;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 9]);
  roundRect(ctx, 44, 44, width - 88, height - 88, 12);
  ctx.stroke();
  ctx.setLineDash([]);

  drawConfetti(ctx, colors);
  drawSun(ctx, width - 175, 360, 58, yellow);
  drawStar(ctx, 84, 610, 18, blue);
  drawStar(ctx, 806, 720, 15, yellow);

  // Logo + hand lettering top strip.
  try {
    const logo = await loadArt("/web/assets/hand/logo.webp");
    ctx.drawImage(logo, 72, 66, 184, 55);
  } catch (error) {
    throw error instanceof ShareRenderError
      ? error
      : new ShareRenderError("art", "logo failed to load");
  }
  ctx.fillStyle = blue;
  ctx.textAlign = "right";
  ctx.font = englishCard ? `600 20px ${body}` : `400 22px ${hand}`;
  ctx.fillText(translate("share.cardTagline", {}, lang), width - 76, 104);
  ctx.textAlign = "left";

  // Card title: two brush lines for Chinese, a clear bold body face for the
  // English title. The yellow sweep and crown stay hand-drawn decorations.
  const titleFamily = englishCard ? body : hand;
  const titleWeight = englishCard ? 700 : 400;
  const line1 = translate("share.cardTitleLine1", {}, lang);
  const titleLine2 = translate("share.cardTitleLine2", {}, lang);
  let titleSize = englishCard ? 68 : 84;
  titleSize = fitFont(ctx, line1, titleSize, 700, titleFamily, titleWeight);
  titleSize = fitFont(ctx, titleLine2, titleSize, 700, titleFamily, titleWeight);
  ctx.fillStyle = ink;
  ctx.font = `${titleWeight} ${titleSize}px ${titleFamily}`;
  ctx.fillText(line1, 72, 242);
  ctx.font = `${titleWeight} ${titleSize}px ${titleFamily}`;
  ctx.fillText(titleLine2, 72, 336);
  drawCrown(ctx, 72 + ctx.measureText(titleLine2).width + 30, 306, 42, yellow);
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(80, 356);
  ctx.quadraticCurveTo(280, 372, 480, 354);
  ctx.stroke();

  // Champion artwork: always the actual catalogue SVG, contained and bottom
  // aligned, never a fixed brand pelican standing in for the winner.
  const artX = 90;
  const artY = 376;
  const artWidth = width - 180;
  const artHeight = 520;
  await drawArt(ctx, snapshot.champion.artUrl, artX, artY, artWidth, artHeight);
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(140, artY + artHeight - 7);
  ctx.quadraticCurveTo(300, artY + artHeight + 8, 480, artY + artHeight - 3);
  ctx.stroke();

  // Yellow name ribbon.
  ctx.save();
  ctx.translate(width / 2, 956);
  ctx.rotate(-0.008);
  ctx.fillStyle = yellow;
  ctx.beginPath();
  ctx.moveTo(-386, -30);
  ctx.lineTo(386, -26);
  ctx.lineTo(378, 30);
  ctx.lineTo(-378, 26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  drawCrown(ctx, 118, 956, 34, ink);
  drawCrown(ctx, width - 118, 952, 34, ink);
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  const name = displayChampionName(snapshot.champion.name, { mode: snapshot.mode });
  const nameSize = fitFont(ctx, name, 46, 600, body, 600);
  ctx.font = `600 ${nameSize}px ${body}`;
  ctx.fillText(name, width / 2, 974);
  ctx.textAlign = "left";

  // Three real stats: actual round wins, rank at statistics time and the one
  // full server statsAt field (date + time + UTC+8). The time lives in this
  // single field, so the footer no longer repeats it and no prompt version is
  // printed anywhere on the card.
  const statsY = 1024;
  const columns = [
    {
      x: 150,
      label: translate("share.roundWins", {}, lang),
      value: String(snapshot.roundWins),
      color: blue,
      size: 50
    },
    {
      x: 450,
      label: translate("share.siteRank", {}, lang),
      value: String(snapshot.siteRank),
      color: ink,
      size: 50
    },
    {
      x: 720,
      label: translate("share.statsAt", {}, lang),
      lines: [
        { value: stats.day, size: 28, weight: 600 },
        { value: stats.time, size: 44, weight: 700 }
      ],
      color: ink
    }
  ];
  ctx.textAlign = "center";
  for (const column of columns) {
    /* The card is 900px wide but often viewed at ~354px, so 20px labels were
       only ~7.9 CSS px on screen. Keep the base at 30px and fit within the
       240px column so Chinese/English labels stay readable without crossing
       the column edge. */
    const labelSize = fitFont(ctx, column.label, 30, 240, body, 500);
    ctx.fillStyle = inkSoft;
    ctx.font = `500 ${labelSize}px ${body}`;
    ctx.fillText(column.label, column.x, statsY);
    ctx.fillStyle = column.color;
    if (column.lines) {
      column.lines.forEach((line, index) => {
        const valueSize = fitFont(ctx, line.value, line.size, 240, body, line.weight);
        ctx.font = `${line.weight} ${valueSize}px ${body}`;
        ctx.fillText(line.value, column.x, statsY + (index === 0 ? 48 : 96));
      });
    } else {
      const valueSize = fitFont(ctx, column.value, column.size, 240, body, 700);
      ctx.font = `700 ${valueSize}px ${body}`;
      ctx.fillText(column.value, column.x, statsY + 62);
    }
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  for (const x of [300, 600]) {
    ctx.beginPath();
    ctx.moveTo(x, statsY - 21);
    ctx.lineTo(x, statsY + 101);
    ctx.stroke();
  }
  ctx.textAlign = "left";

  // Footer: wordmark and the honest mode note only. The full stats time appears
  // once in the stats bar above; no version or duplicate timestamp here.
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 1138);
  ctx.lineTo(width - 72, 1138);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = englishCard ? `600 22px ${body}` : `400 24px ${hand}`;
  ctx.fillText(translate("share.cardTagline", {}, lang), 74, 1174);
  try {
    const logo = await loadArt("/web/assets/hand/logo.webp");
    ctx.drawImage(logo, width - 246, 1150, 172, 51);
  } catch (error) {
    throw error instanceof ShareRenderError
      ? error
      : new ShareRenderError("art", "logo failed to load");
  }
  const cardNote = translate(
    snapshot.mode === "demo" ? "share.demoNote" : "share.liveNote",
    {},
    lang
  );
  if (cardNote) {
    ctx.fillStyle = inkMuted;
    ctx.font = `400 15px ${body}`;
    ctx.fillText(cardNote, 74, 1220);
  }

  ctx.restore();
  return { width, height, dpr, qrUrl: shareUrl(token) };
}

/**
 * Prepare the complete output for one snapshot: PNG blob + QR canvas + metadata.
 * The caller must check its own render sequence before publishing these bytes.
 */
export async function createShareCard({ snapshot, token, lang = "zh", t } = {}) {
  const canvas = document.createElement("canvas");
  const meta = await drawShareCanvas(canvas, snapshot, token, { t, lang });
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((value) => {
      if (value) resolve(value);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });
  const qrCanvas = document.createElement("canvas");
  drawQr(qrCanvas, meta.qrUrl);
  return { ...meta, blob, qrCanvas };
}

export function renderQr(canvas, token) {
  return drawQr(canvas, shareUrl(token));
}

/* The server CSP allows `data:` images but not `blob:` images, so the visible
   long-pressable preview uses the PNG data URL. Downloads still use a cached
   object URL created from the same finished blob. */
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener(
      "load",
      () => resolve(typeof reader.result === "string" ? reader.result : ""),
      { once: true }
    );
    reader.addEventListener("error", () => reject(reader.error ?? new Error("blob read failed")), {
      once: true
    });
    reader.readAsDataURL(blob);
  });
}
