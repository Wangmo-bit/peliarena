/* P2 store tests use a real SQLite file (not a mock). They exercise the deck
   progression, one-vote-per-match rule, conflict detection, anonymous device
   ownership, cumulative scores and a genuine close/reopen persistence check. */

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { openStore, StoreError } from "../server/store.mjs";
import { loadCatalog } from "../server/catalog.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function tempStore(t, name = "peliarena-store.sqlite") {
  const dir = await mkdtemp(path.join(tmpdir(), "peliarena-store-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { dir, file: path.join(dir, name) };
}

test("store persists a full round, enforces unique votes and survives reopen", async (t) => {
  const catalog = await loadCatalog(ROOT);
  const { file } = await tempStore(t);
  let store = openStore({ file });
  t.after(() => {
    try {
      store.close();
    } catch {
      /* already closed */
    }
  });

  const device = store.ensureDevice();
  assert.match(device.id, /^d_[A-Za-z0-9_-]{16,}$/);
  const session = store.createSession({
    deviceId: device.id,
    versionId: "v1",
    entries: catalog.entries
  });
  assert.equal(session.status, "active");
  assert.equal(session.total, 7);
  assert.equal(session.votes, 0);
  assert.equal(session.queueRemaining, 6);
  assert.ok(session.pair);
  assert.notEqual(session.pair.leftEntryId, session.pair.rightEntryId);
  assert.match(session.pair.leftToken, /^[A-Za-z0-9_-]{16,}$/);
  assert.match(session.pair.rightToken, /^[A-Za-z0-9_-]{16,}$/);
  assert.notEqual(session.pair.leftToken, session.pair.rightToken);

  let current = session;
  let firstMatchId = null;
  let firstWinnerSide = null;
  const seenChallengers = new Set([session.pair.leftEntryId, session.pair.rightEntryId]);

  for (let match = 1; match <= 7; match += 1) {
    const winnerSide = match % 2;
    const loserSide = 1 - winnerSide;
    const winnerToken = current.pair[winnerSide === 0 ? "leftToken" : "rightToken"];
    const loserEntryId = current.pair[loserSide === 0 ? "leftEntryId" : "rightEntryId"];

    if (match === 1) {
      firstMatchId = current.pair.matchId;
      firstWinnerSide = winnerSide;
    }

    const result = store.vote({
      sessionId: session.id,
      deviceId: device.id,
      matchId: current.pair.matchId,
      winnerSide
    });
    assert.equal(result.kind, "confirmed");
    assert.equal(result.snapshot.votes, match);
    assert.equal(result.snapshot.status, match === 7 ? "complete" : "active");
    assert.equal(result.loserEntryId, loserEntryId);

    if (match < 7) {
      assert.ok(result.snapshot.pair);
      assert.notEqual(result.snapshot.pair.matchId, current.pair.matchId);
      const nextWinnerToken =
        winnerSide === 0
          ? result.snapshot.pair.leftToken
          : result.snapshot.pair.rightToken;
      const nextLoserToken =
        winnerSide === 0
          ? result.snapshot.pair.rightToken
          : result.snapshot.pair.leftToken;
      assert.equal(nextWinnerToken, winnerToken, "winner artwork token must stay stable");
      assert.notEqual(nextLoserToken, winnerToken);
      const challengerEntryId =
        winnerSide === 0
          ? result.snapshot.pair.rightEntryId
          : result.snapshot.pair.leftEntryId;
      assert.equal(seenChallengers.has(challengerEntryId), false);
      seenChallengers.add(challengerEntryId);
      current = result.snapshot;
    } else {
      assert.equal(result.snapshot.pair, null);
      assert.ok(result.snapshot.championEntryId);
      current = result.snapshot;
    }
  }

  assert.equal(seenChallengers.size, 8);
  assert.equal(store.leaderboardRows("v1").reduce((sum, row) => sum + row.score, 0), 0);

  const afterFinalVotes = store.getSessionSnapshot(session.id).votes;
  const duplicate = store.vote({
    sessionId: session.id,
    deviceId: device.id,
    matchId: firstMatchId,
    winnerSide: firstWinnerSide
  });
  assert.equal(duplicate.kind, "duplicate");
  assert.equal(duplicate.snapshot.votes, 7, "a replayed old vote must not advance or roll back");
  assert.equal(duplicate.snapshot.status, "complete");
  assert.equal(store.getSessionSnapshot(session.id).votes, afterFinalVotes);

  assert.throws(
    () =>
      store.vote({
        sessionId: session.id,
        deviceId: device.id,
        matchId: firstMatchId,
        winnerSide: firstWinnerSide === 0 ? 1 : 0
      }),
    (error) => error instanceof StoreError && error.status === 409
  );

  const otherDevice = store.ensureDevice();
  assert.equal(
    store.getSessionSnapshot(session.id, { deviceId: otherDevice.id }),
    null,
    "another anonymous device must not read this session"
  );
  assert.throws(
    () =>
      store.vote({
        sessionId: session.id,
        deviceId: otherDevice.id,
        matchId: firstMatchId,
        winnerSide: firstWinnerSide
      }),
    (error) => error instanceof StoreError && error.status === 404
  );

  const beforeRestart = store.leaderboardRows("v1");
  store.close();

  store = openStore({ file });
  const restored = store.getSessionSnapshot(session.id);
  assert.equal(restored.status, "complete");
  assert.equal(restored.votes, 7);
  assert.equal(restored.championEntryId, current.championEntryId);
  assert.deepEqual(store.leaderboardRows("v1"), beforeRestart);

  const replayAfterRestart = store.vote({
    sessionId: session.id,
    deviceId: device.id,
    matchId: firstMatchId,
    winnerSide: firstWinnerSide
  });
  assert.equal(replayAfterRestart.kind, "duplicate");
  assert.equal(replayAfterRestart.snapshot.votes, 7);
});

test("scores are shared across devices and isolated by prompt version", async (t) => {
  const catalog = await loadCatalog(ROOT);
  const { file } = await tempStore(t, "shared.sqlite");
  const store = openStore({ file });
  t.after(() => store.close());

  const first = store.ensureDevice();
  const second = store.ensureDevice();
  const sessionA = store.createSession({
    deviceId: first.id,
    versionId: "v1",
    entries: catalog.entries
  });
  const sessionB = store.createSession({
    deviceId: second.id,
    versionId: "v1",
    entries: catalog.entries
  });
  const voteA = store.vote({
    sessionId: sessionA.id,
    deviceId: first.id,
    matchId: sessionA.pair.matchId,
    winnerSide: 0
  });
  const voteB = store.vote({
    sessionId: sessionB.id,
    deviceId: second.id,
    matchId: sessionB.pair.matchId,
    winnerSide: 1
  });

  const rows = store.leaderboardRows("v1");
  assert.equal(rows.reduce((sum, row) => sum + row.score, 0), 0);
  assert.equal(rows.reduce((sum, row) => sum + row.wins, 0), 2);
  assert.equal(rows.reduce((sum, row) => sum + row.losses, 0), 2);
  assert.equal(rows.reduce((sum, row) => sum + row.matches, 0), 4);
  const entryScores = new Map(rows.map((row) => [row.entryId, row]));
  for (const entryId of [voteA.winnerEntryId, voteB.winnerEntryId]) {
    assert.ok((entryScores.get(entryId)?.wins ?? 0) >= 1);
  }
  for (const entryId of [voteA.loserEntryId, voteB.loserEntryId]) {
    assert.ok((entryScores.get(entryId)?.losses ?? 0) >= 1);
  }
  assert.equal(store.leaderboardRows("v2").length, 0);
});
