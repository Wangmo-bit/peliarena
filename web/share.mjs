/* P3 share rendering. The server owns the immutable snapshot; this module only
   turns that snapshot into a real canvas PNG and a real QR code. No upload,
   localStorage or original-device dependency is involved. */

import qrcode from "/web/vendor/qrcode.mjs";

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

async function loadArt(src) {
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
  return image;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(/\s+/);
  let line = "";
  for (const word of words) {
    const attempt = line ? `${line} ${word}` : word;
    if (ctx.measureText(attempt).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = attempt;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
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

export async function drawShareCanvas(canvas, snapshot, token, { t, lang = "zh" } = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = 900;
  const height = 1260;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.scale(dpr, dpr);

  const paper = cssValue("--color-paper") || "#f6fafd";
  const raised = cssValue("--color-paper-raised") || "#fbfdff";
  const ink = cssValue("--color-ink") || "#132c59";
  const inkSoft = cssValue("--color-ink-soft") || "#405a7e";
  const blue = cssValue("--color-blue") || "#2764e7";
  const yellow = cssValue("--color-yellow") || "#fecf55";
  const line = cssValue("--color-line") || "#c6d3e3";
  const hand = cssValue("--font-hand") || "serif";
  const body = cssValue("--font-body") || "sans-serif";

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = raised;
  roundRect(ctx, 38, 38, width - 76, height - 76, 22);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  roundRect(ctx, 53, 53, width - 106, height - 106, 18);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = `500 24px ${body}`;
  ctx.fillText("Peliarena", 72, 92);
  ctx.font = `400 28px ${hand}`;
  ctx.fillText(lang === "en" ? "RIDE / DRAW / PLAY" : "骑出想象，抽出惊喜", width - 330, 94);

  ctx.fillStyle = ink;
  ctx.font = `400 56px ${hand}`;
  ctx.fillText(t("share.cardTitle"), 72, 190);
  ctx.fillStyle = yellow;
  ctx.fillRect(76, 207, 360, 8);

  const artWidth = 720;
  const artHeight = 510;
  const artX = (width - artWidth) / 2;
  const artY = 248;
  try {
    const image = await loadArt(snapshot.champion.artUrl);
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, artX, artY, artWidth, artHeight, 16);
    ctx.clip();
    ctx.fillStyle = raised;
    ctx.fillRect(artX, artY, artWidth, artHeight);
    const scale = Math.min(artWidth / image.naturalWidth, artHeight / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    ctx.drawImage(image, artX + (artWidth - drawWidth) / 2, artY + artHeight - drawHeight, drawWidth, drawHeight);
    ctx.restore();
  } catch {
    ctx.strokeStyle = line;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(artX, artY, artWidth, artHeight);
    ctx.setLineDash([]);
    ctx.fillStyle = inkSoft;
    ctx.font = `400 24px ${body}`;
    ctx.fillText(t("share.artUnavailable"), artX + 32, artY + 60);
  }

  ctx.fillStyle = ink;
  ctx.font = `400 42px ${hand}`;
  ctx.fillText(snapshot.champion.name, 72, 830);
  const crown = "♛";
  ctx.fillStyle = yellow;
  ctx.font = `400 34px ${hand}`;
  ctx.fillText(crown, width - 104, 818);

  const statsY = 900;
  ctx.fillStyle = inkSoft;
  ctx.font = `500 19px ${body}`;
  ctx.fillText(t("share.roundWins"), 82, statsY);
  ctx.fillText(t("share.siteRank"), 382, statsY);
  ctx.fillText(t("share.statsAt"), 642, statsY);
  ctx.fillStyle = blue;
  ctx.font = `400 48px ${hand}`;
  ctx.fillText(String(snapshot.roundWins), 82, statsY + 58);
  ctx.fillStyle = ink;
  ctx.fillText(String(snapshot.siteRank), 382, statsY + 58);
  ctx.fillStyle = inkSoft;
  ctx.font = `500 20px ${body}`;
  ctx.fillText(formatDate(snapshot.statsAt, lang), 642, statsY + 52);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, 1010);
  ctx.lineTo(width - 72, 1010);
  ctx.stroke();

  const qrSize = 220;
  const qrX = width - 72 - qrSize;
  const qrY = 1040;
  const qrCanvas = document.createElement("canvas");
  drawQr(qrCanvas, shareUrl(token));
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
  ctx.fillStyle = ink;
  ctx.font = `500 22px ${body}`;
  ctx.fillText(t("share.scan"), 72, qrY + 38);
  ctx.fillStyle = inkSoft;
  ctx.font = `400 16px ${body}`;
  wrapText(ctx, t("share.scanHint"), 72, qrY + 72, 500, 24);

  ctx.fillStyle = inkSoft;
  ctx.font = `400 18px ${body}`;
  ctx.fillText(snapshot.mode === "demo" ? t("share.demoNote") : t("share.liveNote"), 72, 1202);
  ctx.fillStyle = ink;
  ctx.font = `500 18px ${body}`;
  ctx.fillText("Peliarena", width - 160, 1202);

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
