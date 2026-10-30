/* P3 share rendering. The server owns the immutable snapshot; this module only
   turns that snapshot into a real canvas PNG and a real QR code. No upload,
   localStorage or original-device dependency is involved.

   v1.10 ticket direction: the card is a hand-drawn bicycle ticket. It draws the
   real catalogue SVG (contained, never redrawn), the real display name and the
   real round wins. Rank, statistics time, prompt version and taglines stay on
   the page DOM, not in the image. The static Chinese/English ticket title is a
   required asset; a missing title surfaces the existing visible art-error
   retry. Only the optional brand mark has a readable wordmark fallback. */

import qrcode from "/web/vendor/qrcode.mjs";
import { artworkUrl } from "./ui.mjs";

const CARD_WIDTH = 900;
const CARD_HEIGHT = 1260;

/* All coordinates are in the 900 × 1260 output space. Keep the output exactly
   this size so downloads and every two-line preview agree on one PNG. */
const TICKET = Object.freeze({
  x: 42,
  y: 42,
  width: CARD_WIDTH - 84,
  height: CARD_HEIGHT - 84,
  radius: 28,
  inset: 22,
  notchY: 470,
  notchRadius: 26,
  insetNotchRadius: 17
});
const LOGO_BOX = Object.freeze({ x: 66, y: 62, width: 192, height: 58 });
const TITLE_BOX = Object.freeze({ x: 120, y: 116, width: 660, height: 306 });
const ART_BOX = Object.freeze({ x: 120, y: 438, width: 660, height: 372 });
const BANNER = Object.freeze({
  left: 78,
  right: 822,
  top: 838,
  bottom: 932,
  notchLeft: 126,
  notchRight: 774,
  midY: 885
});
const WINS = Object.freeze({ cx: 450, cy: 1042, rx: 180, ry: 52 });
const TITLE_ASSETS = Object.freeze({
  zh: "/web/assets/hand/card-title-zh-v19.webp",
  en: "/web/assets/hand/card-title-en-v19.webp"
});
const BRAND_MARK_ASSET = "/web/assets/hand/brand-mark.png";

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

/* Ticket outline with a shallow notch cut into both long edges. The same path
   is used for the warm paper fill, the ink outline and the inset dashed line,
   so the perforation stays aligned at every size. */
function ticketPath(ctx, x, y, width, height, radius, notchY, notchRadius) {
  const right = x + width;
  const bottom = y + height;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(right - radius, y);
  ctx.arcTo(right, y, right, y + radius, radius);
  ctx.lineTo(right, notchY - notchRadius);
  ctx.arc(right, notchY, notchRadius, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(right, bottom - radius);
  ctx.arcTo(right, bottom, right - radius, bottom, radius);
  ctx.lineTo(x + radius, bottom);
  ctx.arcTo(x, bottom, x, bottom - radius, radius);
  ctx.lineTo(x, notchY + notchRadius);
  ctx.arc(x, notchY, notchRadius, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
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

/* Decorative assets may be absent during a branch merge or after a transient
   network failure. Their failure must not hide the real winner, so the card
   falls back to readable text instead of failing the whole render. */
async function loadOptionalArt(src) {
  try {
    return await loadArt(src);
  } catch {
    return null;
  }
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
  ctx.lineWidth = Math.max(2, size * 0.11);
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
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8;
    const inner = radius * 0.76;
    const outer = radius + (index % 2 === 0 ? radius * 0.28 : 0);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStar(ctx, x, y, radius, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (Math.PI * index) / 5;
    const step = index % 2 === 0 ? radius : radius * 0.45;
    const px = Math.cos(angle) * step;
    const py = Math.sin(angle) * step;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawCloud(ctx, x, y, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-48 * scale, 10 * scale);
  ctx.quadraticCurveTo(-58 * scale, -8 * scale, -34 * scale, -12 * scale);
  ctx.quadraticCurveTo(-28 * scale, -36 * scale, 0, -28 * scale);
  ctx.quadraticCurveTo(20 * scale, -48 * scale, 38 * scale, -24 * scale);
  ctx.quadraticCurveTo(62 * scale, -20 * scale, 54 * scale, 8 * scale);
  ctx.lineTo(-48 * scale, 10 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawSwoosh(ctx, x, y, width, color, flip = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + width / 2, y - 12 * flip, x + width, y);
  ctx.stroke();
  ctx.restore();
}

function drawConfettiDash(ctx, x, y, rotation, width, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.fillRect(-width / 2, -4, width, 8);
  ctx.restore();
}

/* Small laurel sprigs around the single wins badge. Gold leaves are decoration;
   the label and the number stay real canvas text. */
function drawLaurel(ctx, side, colors) {
  const mirror = side === "left" ? -1 : 1;
  const baseX = 450 + mirror * 192;
  const baseY = 1084;
  ctx.save();
  ctx.strokeStyle = colors.yellow;
  ctx.fillStyle = colors.yellow;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + mirror * 34, baseY - 34, baseX + mirror * 58, baseY - 62);
  ctx.stroke();
  for (let index = 0; index < 4; index += 1) {
    const t = 0.22 + index * 0.2;
    const cx = baseX + mirror * (28 + index * 9);
    const cy = baseY - 18 - t * 56;
    const angle = mirror * (-0.82 + index * 0.24);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function containRect(image, x, y, maxWidth, maxHeight, { bottom = false } = {}) {
  const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return {
    x: x + (maxWidth - width) / 2,
    y: bottom ? y + maxHeight - height : y + (maxHeight - height) / 2,
    width,
    height
  };
}

function drawImageRect(ctx, image, rect) {
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
}

function fitFont(ctx, text, baseSize, maxWidth, family, weight = 400, minSize = 18) {
  let size = baseSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

/* Greedy grapheme wrapping with a preferred break at the last space. It keeps
   every character so CJK names and names without spaces can still wrap into a
   readable two-line banner instead of being clipped. */
function wrapCanvasText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const characters = [...String(text)];
  const lines = [];
  let line = "";
  for (const character of characters) {
    const candidate = line + character;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      const space = line.lastIndexOf(" ");
      if (space > 0 && character !== " ") {
        lines.push(line.slice(0, space + 1));
        line = line.slice(space + 1) + character;
      } else {
        lines.push(line);
        line = character;
      }
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/* Prefer a word-boundary split that keeps both lines within the banner. This
   lets a long real name stay at a larger, readable size instead of shrinking
   until the greedy wrap happens to produce two lines. The two lines always
   concatenate back to the exact original string. */
function balancedSplit(ctx, characters, maxWidth, indexes) {
  let best = null;
  for (const index of indexes) {
    if (index <= 0 || index >= characters.length) continue;
    const lines = [characters.slice(0, index).join(""), characters.slice(index).join("")];
    const widths = lines.map((line) => ctx.measureText(line).width);
    if (widths.some((width) => width > maxWidth)) continue;
    const score = Math.max(...widths);
    if (!best || score < best.score) best = { score, lines };
  }
  return best?.lines ?? null;
}

/* The banner keeps one line for normal model names and at most two lines for
   very long names. Word breaks are preferred; a balanced character split is
   the fallback. If even the two-line floor would overflow, split the name into
   two halves and fit each half; the whole real name is always printed, never
   an ellipsis or a clipped tail. */
function layoutName(ctx, text, maxWidth, family) {
  const characters = [...String(text)];
  const spaceIndexes = [];
  for (let index = 1; index < characters.length; index += 1) {
    if (characters[index - 1] === " " || characters[index] === " ") spaceIndexes.push(index);
  }
  for (let size = 52; size >= 24; size -= 2) {
    ctx.font = `600 ${size}px ${family}`;
    const lines = wrapCanvasText(ctx, text, maxWidth);
    if (lines.length <= 2) return { size, lines };
    const byWord = balancedSplit(ctx, characters, maxWidth, spaceIndexes);
    if (byWord) return { size, lines: byWord };
    const byCharacter = balancedSplit(ctx, characters, maxWidth, characters.keys());
    if (byCharacter) return { size, lines: byCharacter };
  }
  const middle = Math.ceil(characters.length / 2);
  const halves = [characters.slice(0, middle).join(""), characters.slice(middle).join("")];
  let size = 24;
  for (const half of halves) {
    size = Math.min(size, fitFont(ctx, half, 24, maxWidth, family, 600, 14));
  }
  ctx.font = `600 ${size}px ${family}`;
  return { size, lines: halves };
}

function drawNameBanner(ctx, name, colors) {
  ctx.save();
  ctx.fillStyle = colors.yellow;
  ctx.beginPath();
  ctx.moveTo(BANNER.left, BANNER.top);
  ctx.lineTo(BANNER.right, BANNER.top);
  ctx.lineTo(BANNER.notchRight, BANNER.midY);
  ctx.lineTo(BANNER.right, BANNER.bottom);
  ctx.lineTo(BANNER.left, BANNER.bottom);
  ctx.lineTo(BANNER.notchLeft, BANNER.midY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();

  drawCrown(ctx, 144, BANNER.midY, 28, colors.ink);
  drawCrown(ctx, 756, BANNER.midY, 28, colors.ink);

  const layout = layoutName(ctx, name, 548, colors.body);
  ctx.save();
  ctx.fillStyle = colors.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${layout.size}px ${colors.body}`;
  const lineHeight = layout.size * 1.04;
  const firstY = BANNER.midY - ((layout.lines.length - 1) * lineHeight) / 2;
  layout.lines.forEach((line, index) => {
    ctx.fillText(line, 450, firstY + index * lineHeight);
  });
  ctx.restore();
}

function drawWinsArea(ctx, label, value, colors) {
  drawLaurel(ctx, "left", colors);
  drawLaurel(ctx, "right", colors);

  ctx.save();
  ctx.strokeStyle = colors.blue;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(WINS.cx, WINS.cy, WINS.rx, WINS.ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = colors.lineStrong;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(WINS.cx + 1.5, WINS.cy - 1, WINS.rx + 1, WINS.ry + 1, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let labelSize = 30;
  let valueSize = 62;
  let gap = 14;
  const maxWidth = 286;
  let labelWidth = 0;
  let valueWidth = 0;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    ctx.font = `600 ${labelSize}px ${colors.body}`;
    labelWidth = ctx.measureText(label).width;
    ctx.font = `700 ${valueSize}px ${colors.body}`;
    valueWidth = ctx.measureText(value).width;
    const total = labelWidth + gap + valueWidth;
    if (total <= maxWidth) break;
    const factor = maxWidth / total;
    labelSize = Math.max(22, Math.floor(labelSize * factor));
    valueSize = Math.max(42, Math.floor(valueSize * factor));
    gap = Math.max(8, Math.floor(gap * factor));
  }
  const total = labelWidth + gap + valueWidth;
  const startX = WINS.cx - total / 2;
  ctx.font = `600 ${labelSize}px ${colors.body}`;
  ctx.fillStyle = colors.inkSoft;
  ctx.fillText(label, startX, WINS.cy);
  ctx.font = `700 ${valueSize}px ${colors.body}`;
  ctx.fillStyle = colors.blue;
  ctx.fillText(value, startX + labelWidth + gap, WINS.cy);
  ctx.restore();

  drawStar(ctx, 450, 1158, 15, colors.yellow);
  drawConfettiDash(ctx, 342, 1154, -0.42, 28, colors.blue);
  drawConfettiDash(ctx, 558, 1156, 0.46, 28, colors.blue);
  drawConfettiDash(ctx, 208, 1002, -0.5, 26, colors.yellow);
  drawConfettiDash(ctx, 692, 1000, 0.5, 26, colors.yellow);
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
 * Font, champion-artwork and required ticket-title failures reject instead of
 * drawing a placeholder card; the caller shows the existing retry. Only the
 * optional brand mark may fall back to its readable wordmark.
 */
export async function drawShareCanvas(canvas, snapshot, token, { t, lang = "zh" } = {}) {
  if (!snapshot?.champion) throw new ShareRenderError("snapshot", "snapshot has no champion");
  if (typeof t !== "function") throw new TypeError("translate function is required");
  const translate = t;
  const englishCard = lang === "en";
  const cardTitle = translate("share.cardTitle", {}, lang);
  const winsLabel = translate("share.roundWins", {}, lang);
  const name = displayChampionName(snapshot.champion.name, { mode: snapshot.mode });

  /* Chinese needs the hand face for the fallback title (and for the same
     preloaded typography the page uses); English uses the readable body face.
     Waiting for it keeps slow-font/failed-font retries honest even when the
     optional title image is available. */
  const hand = englishCard
    ? null
    : await ensureHandFont([cardTitle, winsLabel, name].join(" "));

  const [brandMark, titleAsset, art] = await Promise.all([
    loadOptionalArt(BRAND_MARK_ASSET),
    /* The static ticket title is a required title asset: a missing or broken
       file must surface the existing visible error/retry path instead of a
       silently untitled card. */
    loadArt(TITLE_ASSETS[englishCard ? "en" : "zh"]),
    loadArt(snapshot.champion.artUrl)
  ]);

  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");

  const paper = cssValue("--color-paper") || "#f6fafd";
  const warm = cssValue("--color-paper-warm") || "#fffdf7";
  const ink = cssValue("--color-ink") || "#132c59";
  const inkSoft = cssValue("--color-ink-soft") || "#405a7e";
  const blue = cssValue("--color-blue") || "#2764e7";
  const blueSoft = cssValue("--color-blue-soft") || "#e2ebfc";
  const yellow = cssValue("--color-yellow") || "#fecf55";
  const lineStrong = cssValue("--color-line-strong") || "#8da4c1";
  const body = cssValue("--font-body") || "sans-serif";
  const colors = { paper, warm, ink, inkSoft, blue, blueSoft, yellow, lineStrong, body };

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Warm ticket paper and the perforated outline.
  ctx.fillStyle = warm;
  ticketPath(
    ctx,
    TICKET.x,
    TICKET.y,
    TICKET.width,
    TICKET.height,
    TICKET.radius,
    TICKET.notchY,
    TICKET.notchRadius
  );
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.5;
  ticketPath(
    ctx,
    TICKET.x + 1,
    TICKET.y + 1,
    TICKET.width - 2,
    TICKET.height - 2,
    TICKET.radius - 1,
    TICKET.notchY,
    TICKET.notchRadius
  );
  ctx.stroke();
  ctx.globalAlpha = 1;
  const insetX = TICKET.x + TICKET.inset;
  const insetY = TICKET.y + TICKET.inset;
  ctx.strokeStyle = lineStrong;
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 8]);
  ticketPath(
    ctx,
    insetX,
    insetY,
    TICKET.width - TICKET.inset * 2,
    TICKET.height - TICKET.inset * 2,
    TICKET.radius - 8,
    TICKET.notchY,
    TICKET.insetNotchRadius
  );
  ctx.stroke();
  ctx.setLineDash([]);

  // Brand lockup (one only): the transparent pelican mark plus its wordmark.
  // The opaque logo.webp carries a flat paper background, so the card uses the
  // independent transparent mark here and keeps the brand area clean on the
  // warm ticket paper.
  if (brandMark) {
    const rect = containRect(brandMark, LOGO_BOX.x, LOGO_BOX.y - 1, 108, 60);
    drawImageRect(ctx, brandMark, rect);
  }
  ctx.fillStyle = ink;
  ctx.font = `700 27px ${body}`;
  ctx.fillText("Peliarena", 182, 105);
  drawConfettiDash(ctx, 330, 96, -0.5, 24, yellow);
  drawConfettiDash(ctx, 356, 108, 0.55, 16, blue);

  // Static ticket title. It carries only lettering/crown/sparks; the champion
  // artwork, name and wins are always drawn separately from the snapshot.
  const titleRect = containRect(
    titleAsset,
    TITLE_BOX.x,
    TITLE_BOX.y,
    TITLE_BOX.width,
    TITLE_BOX.height
  );
  drawImageRect(ctx, titleAsset, titleRect);

  // The artwork stage is open paper, not a fixed illustration. Decorations sit
  // behind the real SVG and cannot replace any part of it.
  drawSun(ctx, 790, 490, 28, yellow);
  drawCloud(ctx, 158, 500, 0.9, lineStrong);
  drawCloud(ctx, 750, 650, 0.82, lineStrong);
  drawSwoosh(ctx, 162, 776, 96, blueSoft, -1);
  drawConfettiDash(ctx, 168, 700, -0.5, 26, blue);
  drawConfettiDash(ctx, 132, 742, 0.5, 18, yellow);
  ctx.save();
  ctx.fillStyle = blueSoft;
  ctx.beginPath();
  ctx.ellipse(450, 812, 186, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const artRect = containRect(art, ART_BOX.x, ART_BOX.y, ART_BOX.width, ART_BOX.height, {
    bottom: true
  });
  drawImageRect(ctx, art, artRect);

  // Real display name on the yellow banner.
  drawNameBanner(ctx, name, colors);

  // Exactly one real data field besides the name: this round's wins.
  drawWinsArea(ctx, winsLabel, String(snapshot.roundWins), colors);

  return { width: CARD_WIDTH, height: CARD_HEIGHT, qrUrl: shareUrl(token) };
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
