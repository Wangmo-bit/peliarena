/* P1 HTTP server: static whitelist, health, and read-only /api/meta.
   No voting, session or share endpoints are invented before P2/P3. */

import http from "node:http";
import path from "node:path";
import { readFile, realpath, stat } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildMeta, loadCatalog } from "./catalog.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_URL_LENGTH = 2048;

const MIME = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".webp", "image/webp"],
  [".png", "image/png"],
  [".woff2", "font/woff2"],
  [".md", "text/markdown; charset=utf-8"]
]);

const STATIC_ROOTS = Object.freeze([
  Object.freeze({ prefix: "/web/", base: "web" }),
  Object.freeze({ prefix: "/data/svg/", base: "data/svg" })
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

/* SVG artwork carries its own inline <style> so its wheels and legs animate.
   The page CSP above must stay strict; only a standalone SVG response gets
   inline-style permission, while scripts, external CSS and subresources stay
   blocked. Catalog validation already rejects those constructs in the file. */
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

async function serveFile(res, absolute, { headOnly = false } = {}) {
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
  res.setHeader("Cache-Control", "no-cache");
  if (headOnly) {
    res.end();
    return;
  }
  res.end(body);
}

async function serveStatic(req, res, pathname, { headOnly = false } = {}) {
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
  const base = path.join(ROOT, rootEntry.base);
  const candidate = path.resolve(base, relative);
  const resolvedBase = path.resolve(base);
  if (candidate !== resolvedBase && !candidate.startsWith(resolvedBase + path.sep)) {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  let real;
  try {
    real = await realpath(candidate);
    const realBase = await realpath(resolvedBase);
    if (real !== realBase && !real.startsWith(realBase + path.sep)) {
      text(res, 404, "Not found", { headOnly });
      return;
    }
  } catch {
    text(res, 404, "Not found", { headOnly });
    return;
  }
  await serveFile(res, real, { headOnly });
}

async function handle(req, res, context) {
  setSecurityHeaders(res);
  const method = req.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    json(res, 405, { error: "method_not_allowed" });
    return;
  }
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
    json(
      res,
      200,
      {
        ok: true,
        mode: context.catalog.mode,
        entries: context.catalog.counts.entries
      },
      { headOnly }
    );
    return;
  }

  if (pathname === "/api/meta") {
    json(res, 200, context.meta, { headOnly });
    return;
  }

  if (pathname.startsWith("/api/")) {
    json(res, 404, { error: "not_found" }, { headOnly });
    return;
  }

  if (pathname === "/" || pathname === "/index.html") {
    await serveFile(res, path.join(ROOT, "web", "index.html"), { headOnly });
    return;
  }

  await serveStatic(req, res, pathname, { headOnly });
}

export async function createPeliarenaServer({ root = ROOT, catalog = null } = {}) {
  const loaded = catalog ?? (await loadCatalog(root));
  const meta = buildMeta(loaded);
  const context = Object.freeze({ catalog: loaded, meta });
  const server = http.createServer((req, res) => {
    handle(req, res, context).catch((error) => {
      console.error("peliarena request failed:", error);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      json(res, 500, { error: "internal_error" }, { headOnly: req.method === "HEAD" });
    });
  });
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
  console.log(`Peliarena P1 listening on http://${host}:${actualPort}`);
  console.log("Demo mode: read-only meta + home/rules/loading; no voting API in this phase.");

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
