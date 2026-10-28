/* P3 share snapshots: real HTTP + SQLite, owner-only creation, public read,
   immutable data and honest entry detail metadata. */

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createPeliarenaServer } from "../server/http.mjs";
import { loadCatalog } from "../server/catalog.mjs";
import { openStore } from "../server/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function makeClient(base) {
  let cookie = null;
  return {
    get cookie() {
      return cookie;
    },
    set cookie(value) {
      cookie = value;
    },
    async request(route, { method = "GET", body } = {}) {
      const headers = { accept: "application/json" };
      if (cookie) headers.cookie = cookie;
      if (body !== undefined) headers["content-type"] = "application/json";
      const response = await fetch(`${base}${route}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) cookie = setCookie.split(";", 1)[0];
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        /* Keep the status. */
      }
      return { response, data, text };
    }
  };
}

async function completeRound(client, versionId = "v1") {
  const created = await client.request("/api/session", { method: "POST", body: { versionId } });
  assert.equal(created.response.status, 200);
  let session = created.data.session;
  for (let match = 0; match < session.progress.total; match += 1) {
    const voted = await client.request(`/api/sessions/${session.id}/vote`, {
      method: "POST",
      body: { matchId: session.pair.matchId, winnerSide: match % 2 }
    });
    assert.equal(voted.response.status, 200, voted.text);
    session = voted.data.session;
  }
  assert.equal(session.status, "complete");
  return session;
}

test("shares freeze server-owned completed data and remain public and immutable", async (t) => {
  const catalog = await loadCatalog(ROOT);
  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-p3-share-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "share.sqlite");
  const store = openStore({ file });
  const server = await createPeliarenaServer({ root: ROOT, catalog, store });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  t.after(async () => {
    await closeServer(server);
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });

  const owner = makeClient(base);
  const guest = makeClient(base);
  const other = makeClient(base);
  const active = await owner.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  const activeShare = await owner.request("/api/shares", {
    method: "POST",
    body: { sessionId: active.data.session.id }
  });
  assert.equal(activeShare.response.status, 409);
  const foreign = await other.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  const foreignShare = await owner.request("/api/shares", {
    method: "POST",
    body: { sessionId: foreign.data.session.id }
  });
  assert.equal(foreignShare.response.status, 404);

  const completed = await completeRound(owner);
  const created = await owner.request("/api/shares", {
    method: "POST",
    body: { sessionId: completed.id }
  });
  assert.equal(created.response.status, 200, created.text);
  assert.match(created.data.token, /^[A-Za-z0-9_-]{8,}$/);
  const snapshot = created.data.share;
  assert.equal(snapshot.version.id, "v1");
  assert.equal(snapshot.champion.name, completed.champion.name);
  assert.equal(snapshot.champion.artUrl, completed.champion.artUrl);
  assert.ok(snapshot.roundWins > 0 && snapshot.roundWins <= 7);
  assert.ok(Number.isInteger(snapshot.siteRank) && snapshot.siteRank >= 1);
  assert.match(snapshot.statsAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(snapshot.mode, "demo");
  assert.equal("deviceId" in snapshot, false);
  assert.doesNotMatch(JSON.stringify(snapshot), /d_[A-Za-z0-9_-]{16,}/);

  const publicRead = await guest.request(`/api/shares/${created.data.token}`);
  assert.equal(publicRead.response.status, 200);
  assert.deepEqual(publicRead.data.share, snapshot);
  assert.equal(publicRead.data.token, created.data.token);

  const before = JSON.stringify(publicRead.data.share);
  const otherRound = await completeRound(other);
  assert.equal(otherRound.status, "complete");
  const after = await guest.request(`/api/shares/${created.data.token}`);
  assert.equal(JSON.stringify(after.data.share), before, "later votes must not mutate a snapshot");

  const board = await guest.request("/api/leaderboard?version=v1");
  assert.equal(board.response.status, 200);
  assert.equal(board.data.entries.length, 8);
  assert.ok(board.data.entries.every((entry) => Number.isInteger(entry.rank)));
  assert.ok(board.data.entries.every((entry) => Number.isInteger(entry.wins)));
  const entryId = board.data.entries[0].entryId;
  const detail = await guest.request(`/api/entries/${entryId}`);
  assert.equal(detail.response.status, 200);
  assert.equal(detail.data.entry.id, entryId);
  assert.equal(detail.data.entry.provider, null);
  assert.equal(detail.data.entry.generatedAt, null);
  assert.equal(detail.data.entry.durationMs, null);
  assert.match(detail.data.version.prompt, /SVG/);
  assert.ok(detail.data.stats.rank >= 1);
  const art = await guest.request(`/api/entries/${entryId}/art`);
  assert.equal(art.response.status, 200);
  assert.match(art.response.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(art.text, /<svg/);

  const missing = await guest.request("/api/shares/not-a-real-token");
  assert.equal(missing.response.status, 404);
});


test("leaderboard separates daily movement and uses Shanghai midnight baseline", async (t) => {
  const catalog = await loadCatalog(ROOT);
  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-p3-rank-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let clock = Date.parse("2026-10-27T15:00:00.000Z"); // 23:00 in Shanghai
  const store = openStore({
    file: path.join(dir, "rank.sqlite"),
    now: () => clock
  });
  const server = await createPeliarenaServer({ root: ROOT, catalog, store });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  t.after(async () => {
    await closeServer(server);
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });
  const first = makeClient(base);
  const second = makeClient(base);
  await completeRound(first);
  clock = Date.parse("2026-10-27T16:00:01.000Z"); // 00:00:01 in Shanghai
  await completeRound(second);
  const board = await first.request("/api/leaderboard?version=v1");
  assert.equal(board.response.status, 200);
  assert.equal(board.data.baselineDate, "2026-10-28");
  assert.ok(board.data.entries.every((entry) => entry.movement !== "new"));
  assert.ok(board.data.entries.some((entry) => typeof entry.movement === "number"));
  assert.ok(board.data.entries.every((entry) => entry.matches > 0));
  assert.ok(
    board.data.entries.every((entry) => Number.isInteger(entry.baselineRank)),
    "entries with a previous-day baseline must expose its numeric rank"
  );
  assert.equal(
    board.data.entries.reduce((sum, entry) => sum + entry.score, 0),
    0
  );
  assert.ok(board.data.updatedAt);
});

test("NEW leaderboard and detail rows expose baselineRank=null", async (t) => {
  const catalog = await loadCatalog(ROOT);
  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-p3-new-rank-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const clock = Date.parse("2026-10-28T01:00:00+08:00");
  const store = openStore({
    file: path.join(dir, "new-rank.sqlite"),
    now: () => clock
  });
  const server = await createPeliarenaServer({ root: ROOT, catalog, store });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  t.after(async () => {
    await closeServer(server);
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });

  const client = makeClient(base);
  await completeRound(client);
  const board = await client.request("/api/leaderboard?version=v1");
  assert.equal(board.response.status, 200);
  assert.ok(board.data.entries.length >= 2);
  assert.ok(board.data.entries.every((entry) => entry.movement === "new"));
  assert.ok(board.data.entries.every((entry) => entry.baselineRank === null));

  const first = board.data.entries[0];
  const detail = await client.request(`/api/entries/${first.entryId}`);
  assert.equal(detail.response.status, 200);
  assert.equal(detail.data.stats.movement, "new");
  assert.equal(detail.data.stats.baselineRank, null);
});


test("live mode uses its own default database and public metadata", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-p3-live-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const catalog = {
    mode: "live",
    versions: [{ id: "v1", prompt: "A real prompt", createdAt: null }],
    entries: [
      {
        id: "live-a",
        versionId: "v1",
        name: "Real A",
        kind: "model-generated",
        provider: "Vendor",
        harness: null,
        harnessVersion: null,
        generatedAt: null,
        durationMs: null,
        svgFile: "data/svg/live-a.svg"
      },
      {
        id: "live-b",
        versionId: "v1",
        name: "Real B",
        kind: "model-generated",
        provider: null,
        harness: null,
        harnessVersion: null,
        generatedAt: null,
        durationMs: null,
        svgFile: "data/svg/live-b.svg"
      }
    ],
    counts: { entries: 2, matchesPerRound: 1 },
    svgSizes: { "live-a": 1, "live-b": 1 },
    config: { contactEmail: null, banner: null, music: null }
  };
  const server = await createPeliarenaServer({ root: dir, catalog });
  const port = await listen(server);
  const client = makeClient(`http://127.0.0.1:${port}`);
  t.after(() => closeServer(server));
  const meta = await client.request("/api/meta");
  assert.equal(meta.response.status, 200);
  assert.equal(meta.data.mode, "live");
  assert.equal(meta.data.counts.entries, 2);
  const created = await client.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(created.response.status, 200);
  assert.equal(created.data.session.progress.total, 1);
  await access(path.join(dir, ".data", "peliarena-live.sqlite"));
  await access(path.join(dir, ".data")); // live SQLite, not the demo database
});
