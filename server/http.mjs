/* Peliarena HTTP server. P2 adds device-cookie sessions, transactional votes,
   anonymous artwork URLs and a read-only cumulative leaderboard. Static files
   remain a closed whitelist; the database and catalog are never served. */

import http from "node:http";
import path from "node:path";
import { readFile, realpath, stat } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildMeta, loadCatalog } from "./catalog.mjs";
import { openStore } from "./store.mjs";
import { buildShareSnapshot, newShareToken } from "./share.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_URL_LENGTH = 2048;
const MAX_JSON_BYTES = 16 * 1024;
const COOKIE_NAME = "peliarena_device";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const POST_RATE_LIMIT = 120;
const POST_RATE_WINDOW = 60 * 1000;

const MIME = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".webp", "image/webp"],
  [".png", "image/png"],
  [".woff2", "font/woff2"],
  [".md", "text/markdown; charset=utf-8"],
  [".ogg", "audio/ogg"]
]);

const STATIC_ROOTS = Object.freeze([
  Object.freeze({ prefix: "/web/", base: "web", scope: "checkout" }),
  Object.freeze({ prefix: "/data/svg/", base: "data/svg", scope: "data" })
]);

const CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "script-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'none'"
].join("; ");

/* Standalone SVG artwork carries its own animation CSS, so only that response
   gets inline-style permission. Scripts and external subresources stay off. */
const SVG_CSP = [
  "default-src 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
  "style-src 'unsafe-inline'",
  "script-src 'none'",
  "img-src 'none'",
  "font-src 'none'",
  "connect-src 'none'",
  "worker-src 'none'"
].join("; ");

class HttpError extends Error {
  constructor(status, code, message = code) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

function setSecurityHeaders(res) {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

function json(res, status, payload, { headOnly = false } = {}) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Length", body.length);
  res.setHeader("Cache-Control", "no-store");
  if (headOnly) {
    res.end();
    return;
  }
  res.end(body);
}

function text(res, status, message, { headOnly = false } = {}) {
  const body = Buffer.from(message, "utf8");
  res.statusCode = status;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Length", body.length);
  res.setHeader("Cache-Control", "no-store");
  if (headOnly) {
    res.end();
    return;
  }
  res.end(body);
}

function isSafeRelative(relative) {
  if (relative === "" || relative.includes("\0") || relative.includes("\\")) return false;
  const segments = relative.split("/");
  return segments.every(
    (segment) => segment !== "" && segment !== "." && segment !== ".." && !segment.startsWith(".")
  );
}

async function serveFile(res, absolute, { headOnly = false, cache = "no-cache" } = {}) {
  let info;
  try {
    info = await stat(absolute);
  } catch {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  if (!info.isFile()) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  const extension = path.extname(absolute).toLowerCase();
  const type = MIME.get(extension);
  if (!type) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  let body;
  try {
    body = await readFile(absolute);
  } catch {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  if (extension === ".svg") res.setHeader("Content-Security-Policy", SVG_CSP);
  res.setHeader("Content-Length", body.length);
  res.setHeader("Cache-Control", cache);
  if (headOnly) {
    res.end();
    return;
  }
  res.end(body);
}

async function serveWithinBase(res, base, relative, { headOnly = false, cache = "no-cache" } = {}) {
  const resolvedBase = path.resolve(base);
  const candidate = path.resolve(resolvedBase, relative);
  if (candidate !== resolvedBase && !candidate.startsWith(resolvedBase + path.sep)) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  let realBase;
  let real;
  try {
    realBase = await realpath(resolvedBase);
    real = await realpath(candidate);
  } catch {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  if (real !== realBase && !real.startsWith(realBase + path.sep)) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  await serveFile(res, real, { headOnly, cache });
}

async function serveStatic(req, res, pathname, context, { headOnly = false } = {}) {
  const rootEntry = STATIC_ROOTS.find((entry) => pathname.startsWith(entry.prefix));
  if (!rootEntry) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  const relative = pathname.slice(rootEntry.prefix.length);
  if (!isSafeRelative(relative)) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  const baseRoot = rootEntry.scope === "data" ? context.dataRoot : context.checkoutRoot;
  await serveWithinBase(res, path.join(baseRoot, rootEntry.base), relative, { headOnly });
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (typeof header !== "string") return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function setDeviceCookie(res, deviceId) {
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(deviceId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`
  );
}

function sameOrigin(req) {
  const fetchSite = req.headers["sec-fetch-site"];
  if (typeof fetchSite === "string" && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  const origin = req.headers.origin;
  if (typeof origin !== "string") return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === req.headers.host;
  } catch {
    return false;
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] ?? "";
    if (!/^application\/json\b/i.test(contentType)) {
      reject(new HttpError(415, "unsupported_media_type"));
      req.resume();
      return;
    }
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
      req.resume();
    };
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_JSON_BYTES) {
        fail(new HttpError(413, "payload_too_large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      if (chunks.length === 0) {
        reject(new HttpError(400, "invalid_json"));
        return;
      }
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          reject(new HttpError(400, "invalid_json"));
          return;
        }
        resolve(value);
      } catch {
        reject(new HttpError(400, "invalid_json"));
      }
    });
    req.on("error", (error) => fail(error));
  });
}

function allowPost(context, req) {
  if (!sameOrigin(req)) throw new HttpError(403, "cross_origin_forbidden");
  const key = req.socket.remoteAddress ?? "unknown";
  const now = Date.now();
  let bucket = context.rate.get(key);
  if (!bucket || now - bucket.startedAt >= POST_RATE_WINDOW) {
    bucket = { startedAt: now, count: 0 };
    context.rate.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > POST_RATE_LIMIT) throw new HttpError(429, "rate_limited");
}

function entryById(context, id) {
  return context.entriesById.get(id) ?? null;
}

function artUrl(token) {
  return `/api/art/${encodeURIComponent(token)}`;
}

function publicEntry(entry) {
  return {
    name: entry.name,
    kind: entry.kind,
    provider: entry.provider,
    harness: entry.harness,
    harnessVersion: entry.harnessVersion,
    generatedAt: entry.generatedAt,
    durationMs: entry.durationMs
  };
}

function entryArtUrl(entryId) {
  return `/api/entries/${encodeURIComponent(entryId)}/art`;
}

async function serveEntryArtwork(res, context, entry, { headOnly = false } = {}) {
  const relative = entry.svgFile.slice("data/svg/".length);
  await serveWithinBase(res, path.join(context.dataRoot, "data", "svg"), relative, {
    headOnly,
    cache: "public, max-age=31536000, immutable"
  });
}

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

function shanghaiDayStart(timestamp) {
  const shifted = new Date(timestamp + SHANGHAI_OFFSET_MS);
  return (
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate()
    ) - SHANGHAI_OFFSET_MS
  );
}

function shanghaiDayKey(timestamp) {
  const shifted = new Date(timestamp + SHANGHAI_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

function rankedEntries(context, versionId, { asOf = null } = {}) {
  const rows = context.store.leaderboardRows(versionId, { asOf });
  const byId = new Map(rows.map((row) => [row.entryId, row]));
  const all = context.catalog.entries
    .filter((entry) => entry.versionId === versionId)
    .map((entry) => {
      const row = byId.get(entry.id);
      return {
        entryId: entry.id,
        entry,
        wins: row?.wins ?? 0,
        losses: row?.losses ?? 0,
        matches: row?.matches ?? 0,
        score: row?.score ?? 0,
        updatedAt: row?.updatedAt ?? null
      };
    });
  all.sort(
    (left, right) =>
      right.score - left.score ||
      right.wins - left.wins ||
      left.entryId.localeCompare(right.entryId)
  );
  return all.map((row, index) => ({ ...row, rank: index + 1 }));
}

function leaderboardView(context, version, nowMs) {
  const current = rankedEntries(context, version.id);
  const baseline = rankedEntries(context, version.id, {
    asOf: shanghaiDayStart(nowMs)
  });
  const baselineById = new Map(baseline.map((row) => [row.entryId, row]));
  return {
    entries: current.map((row) => {
      const prior = baselineById.get(row.entryId);
      const isNew = !prior || prior.matches === 0;
      const movement = isNew ? "new" : prior.rank - row.rank;
      return {
        entryId: row.entryId,
        name: row.entry.name,
        kind: row.entry.kind,
        provider: row.entry.provider,
        harness: row.entry.harness,
        harnessVersion: row.entry.harnessVersion,
        generatedAt: row.entry.generatedAt,
        durationMs: row.entry.durationMs,
        artUrl: entryArtUrl(row.entryId),
        wins: row.wins,
        losses: row.losses,
        matches: row.matches,
        score: row.score,
        rank: row.rank,
        movement,
        baselineRank: isNew ? null : prior.rank
      };
    }),
    baselineDate: shanghaiDayKey(shanghaiDayStart(nowMs)),
    statsAt: new Date(nowMs).toISOString()
  };
}

function resultFor(context, snapshot, nowMs) {
  if (!snapshot || snapshot.status !== "complete" || !snapshot.championEntryId) return null;
  const champion = entryById(context, snapshot.championEntryId);
  if (!champion) return null;
  const view = leaderboardView(context, { id: snapshot.versionId }, nowMs);
  const row = view.entries.find((entry) => entry.entryId === champion.id);
  return {
    champion: {
      ...publicEntry(champion),
      artUrl: snapshot.championToken ? artUrl(snapshot.championToken) : null
    },
    roundWins: context.store.championWins(snapshot.id, champion.id),
    totalVotes: snapshot.votes,
    total: snapshot.total,
    siteRank: row?.rank ?? null,
    baselineDate: view.baselineDate,
    statsAt: view.statsAt
  };
}

function sessionDto(snapshot, context) {
  if (!snapshot) return null;
  const dto = {
    id: snapshot.id,
    versionId: snapshot.versionId,
    status: snapshot.status,
    progress: {
      votes: snapshot.votes,
      total: snapshot.total,
      round: snapshot.round,
      remaining: snapshot.remaining
    },
    pair: null,
    champion: null
  };

  if (snapshot.pair) {
    dto.pair = {
      matchId: snapshot.pair.matchId,
      round: snapshot.pair.round,
      left: { side: 0, token: snapshot.pair.leftToken, artUrl: artUrl(snapshot.pair.leftToken) },
      right: { side: 1, token: snapshot.pair.rightToken, artUrl: artUrl(snapshot.pair.rightToken) }
    };
  }

  if (snapshot.status === "complete" && snapshot.championEntryId) {
    const champion = entryById(context, snapshot.championEntryId);
    if (champion) {
      dto.champion = {
        ...publicEntry(champion),
        artUrl: snapshot.championToken ? artUrl(snapshot.championToken) : null
      };
      dto.result = resultFor(context, snapshot, context.store.now());
    }
  }
  return dto;
}

function getVersion(context, requested) {
  if (typeof requested !== "string" || requested.trim() === "") {
    return context.catalog.versions[0] ?? null;
  }
  return context.catalog.versions.find((version) => version.id === requested) ?? null;
}

function deviceFrom(req, context) {
  const cookie = readCookie(req, COOKIE_NAME);
  if (cookie && context.store.hasDevice(cookie)) return cookie;
  return null;
}

function ensureDevice(req, res, context) {
  const cookie = readCookie(req, COOKIE_NAME);
  const device = context.store.ensureDevice(cookie);
  if (device.created) setDeviceCookie(res, device.id);
  return device.id;
}

async function handleApi(req, res, pathname, url, context) {
  const method = req.method ?? "GET";
  const readOnly = method === "GET" || method === "HEAD";
  const headOnly = method === "HEAD";

  if (pathname === "/api/meta") {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    json(res, 200, context.meta, { headOnly });
    return;
  }

  if (pathname === "/api/session/current") {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const deviceId = deviceFrom(req, context);
    const snapshot = deviceId ? context.store.getActiveSnapshot(deviceId) : null;
    json(res, 200, { session: sessionDto(snapshot, context) }, { headOnly });
    return;
  }

  if (pathname === "/api/session") {
    if (method !== "POST") throw new HttpError(405, "method_not_allowed");
    allowPost(context, req);
    const body = await readJson(req);
    if (typeof body.versionId !== "string" || body.versionId.trim() === "") {
      throw new HttpError(400, "invalid_version");
    }
    const version = getVersion(context, body.versionId);
    if (!version) throw new HttpError(400, "invalid_version");
    const entries = context.catalog.entries.filter((entry) => entry.versionId === version.id);
    if (entries.length < 2) throw new HttpError(400, "insufficient_entries");

    const deviceId = ensureDevice(req, res, context);
    const active = context.store.getActiveSnapshot(deviceId, version.id);
    if (active) {
      json(res, 200, { session: sessionDto(active, context), resumed: true });
      return;
    }
    const snapshot = context.store.createSession({
      deviceId,
      versionId: version.id,
      entries
    });
    json(res, 200, { session: sessionDto(snapshot, context), resumed: false });
    return;
  }

  const sessionMatch = pathname.match(/^\/api\/sessions\/([A-Za-z0-9_-]+)$/);
  if (sessionMatch) {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const deviceId = deviceFrom(req, context);
    if (!deviceId) throw new HttpError(404, "session_not_found");
    const snapshot = context.store.getSessionSnapshot(sessionMatch[1], { deviceId });
    if (!snapshot) throw new HttpError(404, "session_not_found");
    json(res, 200, { session: sessionDto(snapshot, context) }, { headOnly });
    return;
  }

  const voteMatch = pathname.match(/^\/api\/sessions\/([A-Za-z0-9_-]+)\/vote$/);
  if (voteMatch) {
    if (method !== "POST") throw new HttpError(405, "method_not_allowed");
    allowPost(context, req);
    const deviceId = deviceFrom(req, context);
    if (!deviceId) throw new HttpError(404, "session_not_found");
    const body = await readJson(req);
    if (typeof body.matchId !== "string" || body.matchId.trim() === "") {
      throw new HttpError(400, "invalid_match");
    }
    if (body.winnerSide !== 0 && body.winnerSide !== 1) {
      throw new HttpError(400, "invalid_winner_side");
    }
    const result = context.store.vote({
      sessionId: voteMatch[1],
      deviceId,
      matchId: body.matchId,
      winnerSide: body.winnerSide
    });
    const session = sessionDto(result.snapshot, context);
    if (result.kind === "duplicate") {
      json(res, 200, { ok: true, duplicate: true, session });
      return;
    }
    const loser = entryById(context, result.loserEntryId);
    json(res, 200, {
      ok: true,
      duplicate: false,
      session,
      loser: loser
        ? { ...publicEntry(loser), side: result.winnerSide === 0 ? 1 : 0 }
        : null
    });
    return;
  }

  const entryArtMatch = pathname.match(/^\/api\/entries\/([A-Za-z0-9_-]+)\/art$/);
  if (entryArtMatch) {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const entry = entryById(context, entryArtMatch[1]);
    if (!entry) throw new HttpError(404, "entry_not_found");
    await serveEntryArtwork(res, context, entry, { headOnly });
    return;
  }

  const entryMatch = pathname.match(/^\/api\/entries\/([A-Za-z0-9_-]+)$/);
  if (entryMatch) {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const entry = entryById(context, entryMatch[1]);
    if (!entry) throw new HttpError(404, "entry_not_found");
    const version = getVersion(context, entry.versionId);
    if (!version) throw new HttpError(404, "version_not_found");
    const board = leaderboardView(context, version, context.store.now());
    const ranking = board.entries.find((row) => row.entryId === entry.id);
    json(
      res,
      200,
      {
        entry: {
          id: entry.id,
          versionId: entry.versionId,
          ...publicEntry(entry),
          artUrl: entryArtUrl(entry.id)
        },
        version: {
          id: version.id,
          prompt: version.prompt,
          createdAt: version.createdAt
        },
        stats: ranking
          ? {
              wins: ranking.wins,
              losses: ranking.losses,
              matches: ranking.matches,
              score: ranking.score,
              rank: ranking.rank,
              movement: ranking.movement,
              baselineRank: ranking.baselineRank
            }
          : null,
        statsAt: board.statsAt,
        baselineDate: board.baselineDate
      },
      { headOnly }
    );
    return;
  }

  if (pathname === "/api/shares") {
    if (method !== "POST") throw new HttpError(405, "method_not_allowed");
    allowPost(context, req);
    const deviceId = deviceFrom(req, context);
    if (!deviceId) throw new HttpError(404, "session_not_found");
    const body = await readJson(req);
    if (typeof body.sessionId !== "string" || body.sessionId.trim() === "") {
      throw new HttpError(400, "invalid_session");
    }
    const snapshot = context.store.getSessionSnapshot(body.sessionId, { deviceId });
    if (!snapshot) throw new HttpError(404, "session_not_found");
    if (snapshot.status !== "complete") {
      throw new HttpError(409, "session_not_complete");
    }
    const champion = snapshot.championEntryId
      ? entryById(context, snapshot.championEntryId)
      : null;
    if (!champion) throw new HttpError(500, "champion_missing");
    const nowMs = context.store.now();
    const result = resultFor(context, snapshot, nowMs);
    if (!result || !result.siteRank) throw new HttpError(500, "result_missing");
    const version = getVersion(context, snapshot.versionId);
    if (!version) throw new HttpError(500, "version_missing");
    const shareSnapshot = buildShareSnapshot({
      session: snapshot,
      champion: {
        ...publicEntry(champion),
        artUrl: snapshot.championToken
          ? artUrl(snapshot.championToken)
          : entryArtUrl(champion.id)
      },
      roundWins: result.roundWins,
      siteRank: result.siteRank,
      version,
      mode: context.catalog.mode,
      statsAt: result.statsAt
    });
    const token = newShareToken();
    const stored = context.store.createShare({
      token,
      sessionId: snapshot.id,
      versionId: version.id,
      snapshot: shareSnapshot
    });
    json(res, 200, { token, share: stored.snapshot }, { headOnly });
    return;
  }

  const shareMatch = pathname.match(/^\/api\/shares\/([A-Za-z0-9_-]+)$/);
  if (shareMatch) {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const share = context.store.getShare(shareMatch[1]);
    if (!share) throw new HttpError(404, "share_not_found");
    json(res, 200, { token: share.token, createdAt: share.createdAt, share: share.snapshot }, { headOnly });
    return;
  }

  const artMatch = pathname.match(/^\/api\/art\/([A-Za-z0-9_-]+)$/);
  if (artMatch) {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const token = context.store.artToken(artMatch[1]);
    if (!token) throw new HttpError(404, "art_not_found");
    const entry = entryById(context, token.entry_id);
    if (!entry) throw new HttpError(404, "art_not_found");
    await serveEntryArtwork(res, context, entry, { headOnly });
    return;
  }

  if (pathname === "/api/leaderboard") {
    if (!readOnly) throw new HttpError(405, "method_not_allowed");
    const version = getVersion(context, url.searchParams.get("version"));
    if (!version) throw new HttpError(400, "invalid_version");
    const nowMs = context.store.now();
    const view = leaderboardView(context, version, nowMs);
    let updatedAt = null;
    for (const row of view.entries) {
      if (row.matches > 0) {
        const current = context.store.leaderboardRows(version.id).find(
          (item) => item.entryId === row.entryId
        );
        if (current?.updatedAt && (updatedAt === null || current.updatedAt > updatedAt)) {
          updatedAt = current.updatedAt;
        }
      }
    }
    json(
      res,
      200,
      {
        mode: context.catalog.mode,
        versionId: version.id,
        baselineDate: view.baselineDate,
        statsAt: view.statsAt,
        updatedAt,
        entries: view.entries
      },
      { headOnly }
    );
    return;
  }

  throw new HttpError(404, "not_found");
}

async function handle(req, res, context) {
  setSecurityHeaders(res);
  const method = req.method ?? "GET";
  const readOnly = method === "GET" || method === "HEAD";
  const headOnly = method === "HEAD";
  const rawUrl = req.url ?? "/";
  if (rawUrl.length > MAX_URL_LENGTH) {
    json(res, 414, { error: "uri_too_long" }, { headOnly });
    return;
  }
  let url;
  try {
    url = new URL(rawUrl, "http://localhost");
  } catch {
    json(res, 400, { error: "bad_request" }, { headOnly });
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    json(res, 400, { error: "bad_request" }, { headOnly });
    return;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) {
    json(res, 400, { error: "bad_request" }, { headOnly });
    return;
  }

  if (pathname === "/health") {
    if (!readOnly) {
      res.setHeader("Allow", "GET, HEAD");
      json(res, 405, { error: "method_not_allowed" }, { headOnly: false });
      return;
    }
    json(
      res,
      200,
      {
        ok: true,
        mode: context.catalog.mode,
        entries: context.meta.counts.entries
      },
      { headOnly }
    );
    return;
  }

  if (pathname.startsWith("/api/")) {
    await handleApi(req, res, pathname, url, context);
    return;
  }

  if (!readOnly) {
    res.setHeader("Allow", "GET, HEAD");
    json(res, 405, { error: "method_not_allowed" });
    return;
  }

  if (pathname === "/" || pathname === "/index.html") {
    await serveFile(res, path.join(ROOT, "web", "index.html"), { headOnly });
    return;
  }

  if (pathname === "/web/vendor/qrcode.mjs") {
    await serveFile(
      res,
      path.join(ROOT, "node_modules", "qrcode-generator", "dist", "qrcode.mjs"),
      { headOnly, cache: "public, max-age=31536000, immutable" }
    );
    return;
  }

  await serveStatic(req, res, pathname, context, { headOnly });
}

export async function createPeliarenaServer({ root = ROOT, catalog = null, store = null } = {}) {
  const dataRoot = path.resolve(root);
  const loaded = catalog ?? (await loadCatalog(dataRoot));
  const ownsStore = !store;
  const sessionStore =
    store ??
    openStore({
      file: path.join(
        dataRoot,
        ".data",
        loaded.mode === "live" ? "peliarena-live.sqlite" : "peliarena.sqlite"
      )
    });
  const meta = buildMeta(loaded);
  const context = Object.freeze({
    catalog: loaded,
    store: sessionStore,
    meta,
    entriesById: new Map(loaded.entries.map((entry) => [entry.id, entry])),
    rate: new Map(),
    dataRoot,
    checkoutRoot: ROOT
  });

  const server = http.createServer((req, res) => {
    handle(req, res, context).catch((error) => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const status = Number.isInteger(error?.status) ? error.status : 500;
      const code = typeof error?.code === "string" ? error.code : "internal_error";
      if (status >= 500) console.error("peliarena request failed:", error);
      json(res, status, { error: code });
    });
  });

  if (ownsStore) {
    server.once("close", () => sessionStore.close());
  }
  return server;
}

async function main() {
  const port = Number(process.env.PORT ?? 18766);
  const host = process.env.HOST ?? "127.0.0.1";
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`invalid PORT: ${process.env.PORT}`);
  }
  const server = await createPeliarenaServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });
  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;
  console.log(`Peliarena P3 listening on http://${host}:${actualPort}`);
  console.log("Demo mode: SQLite sessions, anonymous votes, results, leaderboards and shares.");

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`\n${signal}: closing Peliarena server`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 4000).unref();
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error("Peliarena failed to start:", error.message);
    process.exitCode = 1;
  });
}
