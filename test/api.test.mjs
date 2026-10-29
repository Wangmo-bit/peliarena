/* P2 API tests: real HTTP + real SQLite, not mocked store calls. They cover
   cookie ownership, anonymous artwork URLs, duplicate/conflict votes, lost
   response recovery, a complete round, shared leaderboard scores and restart. */

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createPeliarenaServer } from "../server/http.mjs";
import { loadCatalog, validateCatalogShape } from "../server/catalog.mjs";
import { openStore } from "../server/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEMO_PLACEHOLDER_NAMES = Object.freeze({
  "demo-a": "GPT-4.1",
  "demo-b": "Claude 3.7 Sonnet",
  "demo-c": "Gemini 2.5 Pro",
  "demo-d": "DeepSeek V3",
  "demo-e": "Qwen3",
  "demo-f": "Kimi K2",
  "demo-g": "GLM-4.5",
  "demo-h": "Grok 3"
});
const PLACEHOLDER_NAME_SET = new Set(Object.values(DEMO_PLACEHOLDER_NAMES));
const STABLE_DEMO_IDS = Object.freeze(Object.keys(DEMO_PLACEHOLDER_NAMES));

/* The blind PK surface must not leak the fixed display names or the stable
   entry ids. Checking the literal strings keeps this stricter than the old
   "Demo Sample" check, which would pass vacuously after the rename. */
function assertNoDemoIdentity(text, label) {
  for (const id of STABLE_DEMO_IDS) {
    assert.ok(!text.includes(id), `${label} must not expose stable entry id ${id}`);
  }
  for (const name of PLACEHOLDER_NAME_SET) {
    assert.ok(!text.includes(name), `${label} must not expose placeholder name ${name}`);
  }
}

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
    async request(route, { method = "GET", body, headers = {} } = {}) {
      const merged = { accept: "application/json", ...headers };
      if (cookie) merged.cookie = cookie;
      if (body !== undefined) merged["content-type"] = "application/json";
      const response = await fetch(`${base}${route}`, {
        method,
        headers: merged,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) cookie = setCookie.split(";", 1)[0];
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        /* The caller can inspect text for non-JSON responses. */
      }
      return { response, data, text };
    }
  };
}

function scoreSnapshot(data) {
  return (data?.entries ?? []).map((entry) => ({
    name: entry.name,
    score: entry.score,
    wins: entry.wins,
    losses: entry.losses,
    matches: entry.matches
  }));
}

test("real HTTP/SQLite round: cookie ownership, votes, recovery and restart", async (t) => {
  const catalog = await loadCatalog(ROOT);
  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-api-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "peliarena.sqlite");
  let store = openStore({ file });
  let server = await createPeliarenaServer({ root: ROOT, catalog, store });
  let port = await listen(server);
  let base = `http://127.0.0.1:${port}`;
  const first = makeClient(base);
  const second = makeClient(base);

  t.after(async () => {
    await closeServer(server).catch(() => {});
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });

  const created = await first.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(created.response.status, 200);
  assert.ok(created.response.headers.get("set-cookie"), "session creation must set an anonymous cookie");
  assert.match(created.response.headers.get("set-cookie"), /HttpOnly/i);
  assert.match(created.response.headers.get("set-cookie"), /SameSite=Lax/i);
  const session = created.data.session;
  assert.equal(session.status, "active");
  assert.equal(session.progress.total, 7);
  assert.equal(session.progress.votes, 0);
  assert.ok(session.pair);
  assert.match(session.pair.left.token, /^[A-Za-z0-9_-]{16,}$/);
  assert.match(session.pair.right.token, /^[A-Za-z0-9_-]{16,}$/);
  assert.notEqual(session.pair.left.token, session.pair.right.token);

  const anonymousPairText = JSON.stringify(session.pair);
  assert.doesNotMatch(anonymousPairText, /demo-[a-h]/i);
  assert.doesNotMatch(anonymousPairText, /Demo Sample/i);
  assert.doesNotMatch(anonymousPairText, /champion|score|wins|losses/i);
  assertNoDemoIdentity(anonymousPairText, "anonymous pair");
  assertNoDemoIdentity(session.pair.matchId, "anonymous match id");
  for (const side of [session.pair.left, session.pair.right]) {
    assert.deepEqual(
      Object.keys(side).sort(),
      ["artUrl", "side", "token"],
      "an anonymous pair side must expose only its opaque token and artwork URL"
    );
    assert.match(side.artUrl, /^\/api\/art\/[A-Za-z0-9_-]+$/);
    assertNoDemoIdentity(side.artUrl, `anonymous artwork path side ${side.side}`);
  }

  const meta = await first.request("/api/meta");
  assert.equal(meta.response.status, 200);
  assert.equal(meta.data.mode, "demo");
  const metaText = JSON.stringify(meta.data);
  assert.doesNotMatch(metaText, /demo-[a-h]/i);
  assert.doesNotMatch(metaText, /Demo Sample/i);
  assertNoDemoIdentity(metaText, "meta");

  await Promise.all(
    [session.pair.left, session.pair.right].map(async (side) => {
      const response = await first.request(side.artUrl);
      assert.equal(response.response.status, 200, `anonymous art side ${side.side}`);
      assert.match(response.response.headers.get("content-type"), /^image\/svg\+xml/);
      assert.match(
        response.response.headers.get("content-security-policy"),
        /style-src 'unsafe-inline'/
      );
      assert.match(response.text, /<svg\b/);
      assertNoDemoIdentity(response.text, `anonymous artwork side ${side.side}`);
      const ariaLabels = [...response.text.matchAll(/\baria-label\s*=\s*"([^"]*)"/gi)].map(
        (match) => match[1]
      );
      assert.ok(
        ariaLabels.length > 0,
        `anonymous artwork side ${side.side} must keep its accessible label`
      );
      for (const label of ariaLabels) {
        assertNoDemoIdentity(label, `artwork aria-label side ${side.side}`);
      }
    })
  );

  const current = await first.request("/api/session/current");
  assert.equal(current.data.session.id, session.id);
  assert.equal(current.data.session.progress.votes, 0);

  const resumed = await first.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(resumed.data.resumed, true);
  assert.equal(resumed.data.session.id, session.id);
  assert.equal(resumed.data.session.progress.votes, 0);

  const secondCreated = await second.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(secondCreated.response.status, 200);
  assert.notEqual(secondCreated.data.session.id, session.id);
  assert.notEqual(second.cookie, first.cookie);

  const foreignRead = await second.request(`/api/sessions/${session.id}`);
  assert.equal(foreignRead.response.status, 404);
  const foreignVote = await second.request(`/api/sessions/${session.id}/vote`, {
    method: "POST",
    body: { matchId: session.pair.matchId, winnerSide: 0 }
  });
  assert.equal(foreignVote.response.status, 404);

  let pair = session.pair;
  let firstMatch = null;
  let firstSide = null;
  let leaderboardAfterFirst = null;

  for (let match = 1; match <= 7; match += 1) {
    const winnerSide = match % 2;
    const loserSide = 1 - winnerSide;
    const winnerToken = winnerSide === 0 ? pair.left.token : pair.right.token;
    const loserToken = winnerSide === 0 ? pair.right.token : pair.left.token;
    if (match === 1) {
      firstMatch = pair.matchId;
      firstSide = winnerSide;
    }

    const voted = await first.request(`/api/sessions/${session.id}/vote`, {
      method: "POST",
      body: { matchId: pair.matchId, winnerSide }
    });
    assert.equal(voted.response.status, 200, voted.text);
    assert.equal(voted.data.ok, true);
    assert.equal(voted.data.duplicate, false);
    assert.equal(voted.data.session.progress.votes, match);
    assert.equal(voted.data.loser.side, loserSide);
    assert.ok(voted.data.loser.name);
    assert.ok(PLACEHOLDER_NAME_SET.has(voted.data.loser.name), voted.data.loser.name);
    assert.equal(voted.data.loser.kind, "self-drawn-demo");
    assert.equal(voted.data.loser.provider, null);
    assert.equal(voted.data.loser.harness, null);
    assert.equal(voted.data.loser.harnessVersion, null);
    assert.equal(voted.data.loser.generatedAt, null);
    assert.equal(voted.data.loser.durationMs, null);
    assert.equal(voted.data.session.status, match === 7 ? "complete" : "active");

    if (match === 1) {
      leaderboardAfterFirst = scoreSnapshot(
        (await first.request("/api/leaderboard?version=v1")).data
      );

      const recovered = await first.request(`/api/sessions/${session.id}`);
      assert.equal(recovered.data.session.progress.votes, 1);
      assert.equal(recovered.data.session.pair.matchId, voted.data.session.pair.matchId);

      const duplicate = await first.request(`/api/sessions/${session.id}/vote`, {
        method: "POST",
        body: { matchId: firstMatch, winnerSide: firstSide }
      });
      assert.equal(duplicate.response.status, 200);
      assert.equal(duplicate.data.duplicate, true);
      assert.equal(duplicate.data.session.progress.votes, 1);
      assert.equal(duplicate.data.session.pair.matchId, voted.data.session.pair.matchId);

      const conflict = await first.request(`/api/sessions/${session.id}/vote`, {
        method: "POST",
        body: { matchId: firstMatch, winnerSide: firstSide === 0 ? 1 : 0 }
      });
      assert.equal(conflict.response.status, 409);
      const afterConflict = await first.request(`/api/sessions/${session.id}`);
      assert.equal(afterConflict.data.session.progress.votes, 1);
      assert.deepEqual(
        scoreSnapshot((await first.request("/api/leaderboard?version=v1")).data),
        leaderboardAfterFirst,
        "a duplicate or conflict must not change cumulative scores"
      );
    }

    if (match < 7) {
      assert.ok(voted.data.session.pair);
      assertNoDemoIdentity(
        JSON.stringify(voted.data.session.pair),
        `pair after match ${match}`
      );
      for (const side of [voted.data.session.pair.left, voted.data.session.pair.right]) {
        assertNoDemoIdentity(side.artUrl, `pair after match ${match} artwork path`);
      }
      assert.notEqual(voted.data.session.pair.matchId, pair.matchId);
      assert.equal(
        winnerSide === 0
          ? voted.data.session.pair.left.token
          : voted.data.session.pair.right.token,
        winnerToken,
        "the winner token must stay unchanged across matches"
      );
      assert.notEqual(
        winnerSide === 0
          ? voted.data.session.pair.right.token
          : voted.data.session.pair.left.token,
        loserToken
      );
      pair = voted.data.session.pair;
    } else {
      assert.equal(voted.data.session.pair, null);
      assert.ok(voted.data.session.champion);
      assert.ok(PLACEHOLDER_NAME_SET.has(voted.data.session.champion.name));
      assert.equal(voted.data.session.champion.kind, "self-drawn-demo");
    }
  }

  const completed = await first.request(`/api/sessions/${session.id}`);
  assert.equal(completed.response.status, 200);
  assert.equal(completed.data.session.status, "complete");
  assert.equal(completed.data.session.progress.votes, 7);
  assert.ok(completed.data.session.champion);
  assert.ok(PLACEHOLDER_NAME_SET.has(completed.data.session.champion.name));
  assert.equal(completed.data.session.champion.kind, "self-drawn-demo");

  const leaderboard = await first.request("/api/leaderboard?version=v1");
  assert.equal(leaderboard.response.status, 200);
  assert.equal(leaderboard.data.mode, "demo");
  assert.equal(leaderboard.data.versionId, "v1");
  assert.equal(leaderboard.data.entries.length, 8);
  assert.deepEqual(
    Object.fromEntries(leaderboard.data.entries.map(({ entryId, name }) => [entryId, name])),
    DEMO_PLACEHOLDER_NAMES,
    "the leaderboard must use the fixed demo-a..h placeholder mapping"
  );
  for (const entry of leaderboard.data.entries) {
    assert.equal(entry.kind, "self-drawn-demo");
    assert.equal(entry.provider, null);
    assert.equal(entry.harness, null);
    assert.equal(entry.harnessVersion, null);
    assert.equal(entry.generatedAt, null);
    assert.equal(entry.durationMs, null);
  }
  assert.equal(
    leaderboard.data.entries.reduce((sum, entry) => sum + entry.score, 0),
    0,
    "cumulative leaderboard scores must balance"
  );
  assert.ok(leaderboard.data.entries.some((entry) => entry.wins > 0));
  assert.equal(typeof leaderboard.data.updatedAt, "string");
  assert.match(leaderboard.data.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(scoreSnapshot(leaderboard.data), scoreSnapshot(await first.request("/api/leaderboard?version=v1").then((r) => r.data)));
  assert.ok(leaderboardAfterFirst);

  const crossOrigin = await fetch(`${base}/api/session`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://evil.example"
    },
    body: JSON.stringify({ versionId: "v1" })
  });
  assert.equal(crossOrigin.status, 403);

  const storedCookie = first.cookie;
  await closeServer(server);
  store.close();
  store = openStore({ file });
  server = await createPeliarenaServer({ root: ROOT, catalog, store });
  port = await listen(server);
  base = `http://127.0.0.1:${port}`;
  const restarted = makeClient(base);
  restarted.cookie = storedCookie;

  const afterRestart = await restarted.request(`/api/sessions/${session.id}`);
  assert.equal(afterRestart.response.status, 200);
  assert.equal(afterRestart.data.session.status, "complete");
  assert.equal(afterRestart.data.session.champion.name, completed.data.session.champion.name);
  assert.deepEqual(
    scoreSnapshot((await restarted.request("/api/leaderboard?version=v1")).data),
    scoreSnapshot(leaderboard.data)
  );

  const concurrent = makeClient(base);
  const concurrentCreated = await concurrent.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  const concurrentPair = concurrentCreated.data.session.pair;
  const [firstVote, secondVote] = await Promise.all([
    concurrent.request(`/api/sessions/${concurrentCreated.data.session.id}/vote`, {
      method: "POST",
      body: { matchId: concurrentPair.matchId, winnerSide: 0 }
    }),
    concurrent.request(`/api/sessions/${concurrentCreated.data.session.id}/vote`, {
      method: "POST",
      body: { matchId: concurrentPair.matchId, winnerSide: 0 }
    })
  ]);
  assert.equal(firstVote.response.status, 200);
  assert.equal(secondVote.response.status, 200);
  assert.equal(
    [firstVote.data.duplicate, secondVote.data.duplicate].filter(Boolean).length,
    1,
    "concurrent identical votes must produce exactly one new confirmation"
  );
  const concurrentCurrent = await concurrent.request(
    `/api/sessions/${concurrentCreated.data.session.id}`
  );
  assert.equal(concurrentCurrent.data.session.progress.votes, 1);
  assert.equal(
    (await concurrent.request("/api/leaderboard?version=v1")).data.entries.reduce(
      (sum, entry) => sum + entry.score,
      0
    ),
    0
  );
});


test("HTTP resumes the active round per device+version and meta describes the default version", async (t) => {
  const raw = JSON.parse(await readFile(path.join(ROOT, "data", "catalog.json"), "utf8"));
  raw.versions.push({ ...raw.versions[0], id: "v2", prompt: `${raw.versions[0].prompt} (v2 test)` });
  raw.entries.forEach((entry, index) => {
    if (index >= 4) entry.versionId = "v2";
  });
  const catalog = validateCatalogShape(raw);
  assert.equal(catalog.entries.length, 8);
  assert.equal(catalog.versions[0].id, "v1", "v1 stays the current/default unified prompt");
  const namesByVersion = (versionId) =>
    Object.fromEntries(
      catalog.entries
        .filter((entry) => entry.versionId === versionId)
        .map((entry) => [entry.id, entry.name])
    );
  const expectedV1Names = {
    "demo-a": "GPT-4.1",
    "demo-b": "Claude 3.7 Sonnet",
    "demo-c": "Gemini 2.5 Pro",
    "demo-d": "DeepSeek V3"
  };
  const expectedV2Names = {
    "demo-e": "Qwen3",
    "demo-f": "Kimi K2",
    "demo-g": "GLM-4.5",
    "demo-h": "Grok 3"
  };
  assert.deepEqual(namesByVersion("v1"), expectedV1Names);
  assert.deepEqual(namesByVersion("v2"), expectedV2Names);

  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-versions-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = openStore({ file: path.join(dir, "versions.sqlite") });
  const server = await createPeliarenaServer({ root: ROOT, catalog, store });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  const client = makeClient(base);
  t.after(async () => {
    await closeServer(server).catch(() => {});
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });

  let first = await client.request("/api/session", { method: "POST", body: { versionId: "v1" } });
  assert.equal(first.response.status, 200);
  assert.equal(first.data.session.progress.total, 3);
  assert.equal(first.data.session.progress.votes, 0);
  const v1SessionId = first.data.session.id;
  let voted = await client.request(`/api/sessions/${v1SessionId}/vote`, {
    method: "POST",
    body: { matchId: first.data.session.pair.matchId, winnerSide: 0 }
  });
  assert.equal(voted.response.status, 200);
  assert.equal(voted.data.session.progress.votes, 1);

  const second = await client.request("/api/session", { method: "POST", body: { versionId: "v2" } });
  assert.equal(second.response.status, 200);
  assert.equal(second.data.session.progress.total, 3);
  assert.notEqual(second.data.session.id, v1SessionId);
  voted = await client.request(`/api/sessions/${second.data.session.id}/vote`, {
    method: "POST",
    body: { matchId: second.data.session.pair.matchId, winnerSide: 0 }
  });
  assert.equal(voted.response.status, 200);

  const resumed = await client.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(resumed.response.status, 200);
  assert.equal(resumed.data.session.id, v1SessionId);
  assert.equal(resumed.data.session.progress.votes, 1);

  const meta = await client.request("/api/meta");
  assert.equal(meta.data.mode, "demo");
  assert.deepEqual(meta.data.counts, { entries: 4, matchesPerRound: 3 });
  assert.equal(meta.data.versions[0].id, "v1");
  assert.equal(meta.data.versions[0].prompt, catalog.versions[0].prompt);
  const detail = await client.request("/api/entries/demo-a");
  assert.equal(detail.response.status, 200);
  assert.equal(detail.data.entry.name, "GPT-4.1");
  assert.equal(detail.data.entry.kind, "self-drawn-demo");
  assert.equal(detail.data.entry.provider, null);
  assert.equal(detail.data.entry.generatedAt, null);
  assert.equal(detail.data.entry.durationMs, null);
  const board1 = await client.request("/api/leaderboard?version=v1");
  const board2 = await client.request("/api/leaderboard?version=v2");
  assert.equal(board1.data.entries.length, 4);
  assert.equal(board2.data.entries.length, 4);
  assert.deepEqual(
    Object.fromEntries(board1.data.entries.map(({ entryId, name }) => [entryId, name])),
    expectedV1Names
  );
  assert.deepEqual(
    Object.fromEntries(board2.data.entries.map(({ entryId, name }) => [entryId, name])),
    expectedV2Names
  );
  assert.equal(board1.data.entries.reduce((sum, entry) => sum + entry.wins, 0), 1);
  assert.equal(board2.data.entries.reduce((sum, entry) => sum + entry.wins, 0), 1);
  assert.equal(typeof board1.data.updatedAt, "string");
  assert.match(board1.data.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(typeof board2.data.updatedAt, "string");
});

test("factory data root owns catalogue, SQLite and art while web stays in the checkout", async (t) => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), "peliarena-p3-root-"));
  t.after(() => rm(dataRoot, { recursive: true, force: true }));
  await mkdir(path.join(dataRoot, "data", "svg"), { recursive: true });

  const liveA = Buffer.from(`\uFEFF<?xml version="1.0" encoding="UTF-8"?>
<!-- isolated live fixture with a simple doctype -->
<!DOCTYPE svg>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <style>@keyframes pulse { 50% { opacity: .5; } }
    .pulse { animation: pulse 1s infinite; }
    @media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
  </style>
  <circle class="pulse" cx="10" cy="10" r="5"/>
</svg>
`, "utf8");
  const liveB = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
  <style>@keyframes bob { 50% { transform: translateY(-1px); } }
    .bob { animation: bob 1s infinite; }
    @media (prefers-reduced-motion: reduce) { .bob { animation: none; } }
  </style>
  <rect class="bob" x="2" y="2" width="4" height="4"/>
</svg>
`, "utf8");
  await writeFile(path.join(dataRoot, "data", "svg", "live-a.svg"), liveA);
  await writeFile(path.join(dataRoot, "data", "svg", "live-b.svg"), liveB);
  await writeFile(
    path.join(dataRoot, "data", "catalog.json"),
    JSON.stringify({
      mode: "live",
      versions: [{ id: "v1", prompt: "A real isolated prompt" }],
      entries: [
        {
          id: "live-a",
          versionId: "v1",
          name: "Real A",
          kind: "model-generated",
          svgFile: "data/svg/live-a.svg"
        },
        {
          id: "live-b",
          versionId: "v1",
          name: "Real B",
          kind: "model-generated",
          durationMs: 0,
          svgFile: "data/svg/live-b.svg"
        }
      ],
      config: {}
    })
  );

  const server = await createPeliarenaServer({ root: dataRoot });
  const port = await listen(server);
  const base = `http://127.0.0.1:${port}`;
  t.after(() => closeServer(server));

  const meta = await fetch(`${base}/api/meta`).then((response) => response.json());
  assert.equal(meta.mode, "live");
  assert.deepEqual(meta.counts, { entries: 2, matchesPerRound: 1 });
  assert.equal(meta.config.music.artist, "Fupi");

  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<!doctype html>/i);
  const webAsset = await fetch(`${base}/web/styles/tokens.css`);
  assert.equal(webAsset.status, 200);
  const vendorAsset = await fetch(`${base}/web/vendor/qrcode.mjs`);
  assert.equal(vendorAsset.status, 200, "vendor files stay in the application checkout");

  const directArt = Buffer.from(
    await fetch(`${base}/data/svg/live-a.svg`).then((response) => response.arrayBuffer())
  );
  assert.deepEqual(directArt, liveA, "static data-root art must keep its exact bytes");
  const entryArt = Buffer.from(
    await fetch(`${base}/api/entries/live-a/art`).then((response) => response.arrayBuffer())
  );
  assert.deepEqual(entryArt, liveA, "entry art must come from the factory data root");

  const zeroDuration = await fetch(`${base}/api/entries/live-b`).then((response) =>
    response.json()
  );
  assert.equal(zeroDuration.entry.durationMs, 0, "a real zero must not become null");
  assert.equal(zeroDuration.entry.name, "Real B", "live keeps configurable real names");
  assert.equal(zeroDuration.entry.provider, null);

  const client = makeClient(base);
  const created = await client.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(created.response.status, 200, created.text);
  const anonymousArt = await Promise.all(
    [created.data.session.pair.left.artUrl, created.data.session.pair.right.artUrl].map(
      async (url) => {
        const body = Buffer.from(
          await fetch(`${base}${url}`).then((response) => response.arrayBuffer())
        );
        return createHash("sha256").update(body).digest("hex");
      }
    )
  );
  const expectedHashes = [liveA, liveB].map((body) =>
    createHash("sha256").update(body).digest("hex")
  );
  assert.deepEqual(new Set(anonymousArt), new Set(expectedHashes));

  await access(path.join(dataRoot, ".data", "peliarena-live.sqlite"));

  await writeFile(path.join(dataRoot, "outside.svg"), liveB);
  await symlink(
    path.join(dataRoot, "outside.svg"),
    path.join(dataRoot, "data", "svg", "escape.svg")
  );
  const escaped = await fetch(`${base}/data/svg/escape.svg`);
  assert.equal(escaped.status, 404, "realpath boundary must reject symlinks outside data/svg");
});

test("display-name change keeps existing sessions and confirmed scores by stable demo id", async (t) => {
  const current = await loadCatalog(ROOT);
  const legacy = validateCatalogShape({
    mode: "demo",
    versions: current.versions.map(({ id, prompt, createdAt }) => ({ id, prompt, createdAt })),
    entries: current.entries.map((entry) => ({
      ...entry,
      name: `Demo Sample ${entry.id.slice("demo-".length).toUpperCase()}`
    }))
  });
  assert.match(legacy.entries[0].name, /^Demo Sample A$/);

  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-rename-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "rename.sqlite");
  let store = openStore({ file });
  let server = await createPeliarenaServer({ root: ROOT, catalog: legacy, store });
  let base = `http://127.0.0.1:${await listen(server)}`;
  const client = makeClient(base);
  t.after(async () => {
    await closeServer(server).catch(() => {});
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });

  const created = await client.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(created.response.status, 200, created.text);
  const sessionId = created.data.session.id;
  const firstPair = created.data.session.pair;
  const firstVote = await client.request(`/api/sessions/${sessionId}/vote`, {
    method: "POST",
    body: { matchId: firstPair.matchId, winnerSide: 0 }
  });
  assert.equal(firstVote.response.status, 200, firstVote.text);
  assert.equal(firstVote.data.session.progress.votes, 1);
  assert.match(firstVote.data.loser.name, /^Demo Sample /);
  const cookie = client.cookie;
  const legacyBoard = await client.request("/api/leaderboard?version=v1");
  assert.ok(legacyBoard.data.entries.every((entry) => entry.name.startsWith("Demo Sample ")));

  await closeServer(server);
  store.close();

  store = openStore({ file });
  server = await createPeliarenaServer({ root: ROOT, catalog: current, store });
  base = `http://127.0.0.1:${await listen(server)}`;
  const resumedClient = makeClient(base);
  resumedClient.cookie = cookie;

  const resumed = await resumedClient.request(`/api/sessions/${sessionId}`);
  assert.equal(resumed.response.status, 200, resumed.text);
  assert.equal(resumed.data.session.progress.votes, 1, "the confirmed vote must survive a name change");
  assert.equal(resumed.data.session.pair.matchId, firstVote.data.session.pair.matchId);
  const resumedSession = await resumedClient.request("/api/session", {
    method: "POST",
    body: { versionId: "v1" }
  });
  assert.equal(resumedSession.data.resumed, true);
  assert.equal(resumedSession.data.session.id, sessionId);

  const renamedBoard = await resumedClient.request("/api/leaderboard?version=v1");
  assert.deepEqual(
    Object.fromEntries(renamedBoard.data.entries.map(({ entryId, name }) => [entryId, name])),
    DEMO_PLACEHOLDER_NAMES,
    "the same score rows must now render with the approved placeholder names"
  );
  assert.equal(renamedBoard.data.entries.reduce((sum, entry) => sum + entry.wins, 0), 1);
  assert.equal(renamedBoard.data.entries.reduce((sum, entry) => sum + entry.losses, 0), 1);
  assert.equal(renamedBoard.data.entries.reduce((sum, entry) => sum + entry.score, 0), 0);

  let pair = resumed.data.session.pair;
  for (let match = 2; match <= 7; match += 1) {
    const winnerSide = match % 2;
    const nextVote = await resumedClient.request(`/api/sessions/${sessionId}/vote`, {
      method: "POST",
      body: { matchId: pair.matchId, winnerSide }
    });
    assert.equal(nextVote.response.status, 200, nextVote.text);
    assert.equal(nextVote.data.session.progress.votes, match);
    if (match === 7) {
      assert.equal(nextVote.data.session.status, "complete");
      assert.ok(PLACEHOLDER_NAME_SET.has(nextVote.data.session.champion.name));
      assert.equal(nextVote.data.session.champion.kind, "self-drawn-demo");
    } else {
      pair = nextVote.data.session.pair;
    }
  }

  const completed = await resumedClient.request(`/api/sessions/${sessionId}`);
  assert.equal(completed.data.session.status, "complete");
  assert.equal(completed.data.session.progress.votes, 7);
  assert.ok(PLACEHOLDER_NAME_SET.has(completed.data.session.champion.name));
});
