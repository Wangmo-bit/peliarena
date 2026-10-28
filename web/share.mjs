/* P3 share rendering. The server owns the immutable snapshot; this module only
   turns that snapshot into a real canvas PNG and a real QR code. No upload,
   localStorage or original-device dependency is involved. The card is drawn
   from theme tokens and the catalogue SVG; the bounded brush titles are used by
   the DOM page, not pasted into the card as a screenshot. */

import qrcode from "/web/vendor/qrcode.mjs";

const CARD_WIDTH = 900;
const CARD_HEIGHT = 1260;

export function shareUrl(token) {
  return new URL(`/#/share/${encodeURIComponent(token)}`, window.location.href).href;
}

function cssValue(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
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
  return { modules: count, url };
}

const imageCache = new Map();

async function loadArt(src) {
  if (imageCache.has(src)) return imageCache.get(src);
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  if (typeof image.decode === "function") await image.decode();
  else {
    await new Promise((resolve, reject) => {
      image.addEventListener("load", resolve, { once: true });
      image.addEventListener("error", reject, { once: true });
    });
  }
  imageCache.set(src, image);
  return image;
}

function formatDate(iso, lang) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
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

async function drawArt(ctx, artUrl, x, y, maxWidth, maxHeight, colors, t) {
  try {
    const image = await loadArt(artUrl);
    const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.drawImage(image, x + (maxWidth - width) / 2, y + maxHeight - height, width, height);
    return true;
  } catch {
    ctx.strokeStyle = colors.line;
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, maxWidth, maxHeight);
    ctx.setLineDash([]);
    ctx.fillStyle = colors.inkSoft;
    ctx.font = `400 24px ${colors.body}`;
    ctx.fillText(t("share.artUnavailable"), x + 32, y + 56);
    return false;
  }
}

function fitFont(ctx, text, baseSize, maxWidth, family) {
  let size = baseSize;
  while (size > 18) {
    ctx.font = `400 ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

export async function drawShareCanvas(canvas, snapshot, token, { t, lang = "zh" } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = CARD_WIDTH;
  const height = CARD_HEIGHT;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.scale(dpr, dpr);
  if (document.fonts?.ready) await document.fonts.ready;

  const paper = cssValue("--color-paper") || "#f6fafd";
  const raised = cssValue("--color-paper-raised") || "#fbfdff";
  const warm = cssValue("--color-paper-warm") || "#fffdf7";
  const ink = cssValue("--color-ink") || "#132c59";
  const inkSoft = cssValue("--color-ink-soft") || "#405a7e";
  const inkMuted = cssValue("--color-ink-muted") || "#6f849e";
  const blue = cssValue("--color-blue") || "#2764e7";
  const yellow = cssValue("--color-yellow") || "#fecf55";
  const line = cssValue("--color-line") || "#c6d3e3";
  const lineStrong = cssValue("--color-line-strong") || "#8da4c1";
  const hand = cssValue("--font-hand") || "serif";
  const body = cssValue("--font-body") || "sans-serif";
  const colors = { paper, raised, warm, ink, inkSoft, inkMuted, blue, yellow, line, lineStrong, hand, body };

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
  } catch {
    ctx.fillStyle = ink;
    ctx.font = `500 24px ${body}`;
    ctx.fillText("Peliarena", 76, 103);
  }
  ctx.fillStyle = blue;
  ctx.textAlign = "right";
  ctx.font = `400 22px ${hand}`;
  ctx.fillText(t("share.cardTagline"), width - 76, 104);
  ctx.textAlign = "left";

  // Card title: two brush lines plus a yellow sweep, with the bounded crown
  // doodle drawn locally (not a pasted screenshot).
  ctx.fillStyle = ink;
  ctx.font = `400 84px ${hand}`;
  ctx.fillText(t("share.cardTitleLine1"), 72, 242);
  const line2 = t("share.cardTitleLine2");
  ctx.font = `400 84px ${hand}`;
  ctx.fillText(line2, 72, 336);
  drawCrown(ctx, 72 + ctx.measureText(line2).width + 30, 306, 42, yellow);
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
  const artOk = await drawArt(
    ctx,
    snapshot.champion.artUrl,
    artX,
    artY,
    artWidth,
    artHeight,
    colors,
    t
  );
  if (artOk) {
    ctx.strokeStyle = yellow;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(140, artY + artHeight - 7);
    ctx.quadraticCurveTo(300, artY + artHeight + 8, 480, artY + artHeight - 3);
    ctx.stroke();
  }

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
  const name = snapshot.champion.name;
  const nameSize = fitFont(ctx, name, 46, 600, hand);
  ctx.font = `400 ${nameSize}px ${hand}`;
  ctx.fillText(name, width / 2, 974);
  ctx.textAlign = "left";

  // Three real stats: actual round wins, site rank at creation, stats date.
  const statsY = 1052;
  const columns = [
    { x: 150, label: t("share.roundWins"), value: String(snapshot.roundWins), color: blue, size: 50 },
    { x: 450, label: t("share.siteRank"), value: String(snapshot.siteRank), color: ink, size: 50 },
    { x: 730, label: t("share.statsAt"), value: formatDate(snapshot.statsAt, lang), color: ink, size: 38 }
  ];
  ctx.textAlign = "center";
  for (const column of columns) {
    ctx.fillStyle = inkSoft;
    ctx.font = `500 20px ${body}`;
    ctx.fillText(column.label, column.x, statsY);
    ctx.fillStyle = column.color;
    ctx.font = `400 ${column.size}px ${hand}`;
    ctx.fillText(column.value, column.x, statsY + 58);
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  for (const x of [300, 600]) {
    ctx.beginPath();
    ctx.moveTo(x, statsY - 20);
    ctx.lineTo(x, statsY + 52);
    ctx.stroke();
  }
  ctx.textAlign = "left";

  // Footer: tagline, wordmark, honest mode note.
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 1128);
  ctx.lineTo(width - 72, 1128);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = `400 24px ${hand}`;
  ctx.fillText(t("share.cardTagline"), 74, 1172);
  try {
    const logo = await loadArt("/web/assets/hand/logo.webp");
    ctx.drawImage(logo, width - 246, 1148, 172, 51);
  } catch {
    ctx.font = `500 20px ${body}`;
    ctx.fillText("Peliarena", width - 170, 1176);
  }
  ctx.fillStyle = inkMuted;
  ctx.font = `400 15px ${body}`;
  ctx.fillText(
    snapshot.mode === "demo" ? t("share.demoNote") : t("share.liveNote"),
    74,
    1202
  );

  ctx.restore();
  return { width, height, dpr, qrUrl: shareUrl(token) };
}

export function renderQr(canvas, token) {
  return drawQr(canvas, shareUrl(token));
}

export async function pngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });
}

export function downloadCanvas(canvas, filename) {
  return pngBlob(canvas).then((blob) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return blob;
  });
}
