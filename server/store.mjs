/* SQLite-backed anonymous sessions for P2.
   A device cookie owns its sessions; every confirmed vote, score change and
   round advance happens in one BEGIN IMMEDIATE transaction. The catalog stays
   the sole source of names/art paths; this module stores opaque ids and tokens. */

import path from "node:path";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createId, createToken, makePlan, randomUnit, resolveNextPair } from "./game.mjs";

export class StoreError extends Error {
  constructor(code, message, { status = 400 } = {}) {
    super(message);
    this.name = "StoreError";
    this.code = code;
    this.status = status;
  }
}

const DEVICE_RE = /^[A-Za-z0-9_-]{8,160}$/;
const SESSION_STATUSES = new Set(["active", "complete"]);

function iso(now) {
  return new Date(now).toISOString();
}

function requiredId(value, label) {
  if (typeof value !== "string" || !DEVICE_RE.test(value)) {
    throw new StoreError("invalid_id", `${label} is invalid`, { status: 400 });
  }
  return value;
}

function schema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL,
      device_id TEXT NOT NULL REFERENCES devices(id),
      status TEXT NOT NULL CHECK (status IN ('active', 'complete')),
      round INTEGER NOT NULL,
      total INTEGER NOT NULL,
      current_match_id TEXT,
      champion_entry_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      completed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS sessions_device_idx
      ON sessions(device_id, status, updated_at DESC);

    CREATE UNIQUE INDEX IF NOT EXISTS sessions_active_device_version
      ON sessions(device_id, version_id) WHERE status = 'active';

    CREATE TABLE IF NOT EXISTS session_queue (
      session_id TEXT NOT NULL REFERENCES sessions(id),
      position INTEGER NOT NULL,
      entry_id TEXT NOT NULL,
      PRIMARY KEY (session_id, position)
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      round INTEGER NOT NULL,
      total INTEGER NOT NULL,
      left_entry_id TEXT NOT NULL,
      right_entry_id TEXT NOT NULL,
      left_token TEXT NOT NULL,
      right_token TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed')),
      winner_side INTEGER,
      winner_entry_id TEXT,
      loser_entry_id TEXT,
      created_at INTEGER NOT NULL,
      confirmed_at INTEGER,
      UNIQUE (session_id, round)
    );
    CREATE INDEX IF NOT EXISTS matches_session_idx ON matches(session_id, round);

    CREATE TABLE IF NOT EXISTS art_tokens (
      token TEXT PRIMARY KEY,
      entry_id TEXT NOT NULL,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS art_tokens_session_idx ON art_tokens(session_id);

    CREATE TABLE IF NOT EXISTS votes (
      session_id TEXT NOT NULL REFERENCES sessions(id),
      match_id TEXT NOT NULL REFERENCES matches(id),
      winner_side INTEGER NOT NULL,
      winner_entry_id TEXT NOT NULL,
      loser_entry_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (session_id, match_id)
    );

    CREATE TABLE IF NOT EXISTS scores (
      version_id TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      wins INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      matches INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (version_id, entry_id)
    );

    CREATE TABLE IF NOT EXISTS shares (
      token TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      version_id TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
}

export function openStore({ file, now = () => Date.now(), random = randomUnit } = {}) {
  if (typeof file !== "string" || file.trim() === "") {
    throw new TypeError("openStore needs a SQLite file path");
  }
  if (file !== ":memory:") mkdirSync(path.dirname(path.resolve(file)), { recursive: true });

  const db = new DatabaseSync(file);
  schema(db);

  const store = {
    file,
    now,
    random,

    close() {
      db.close();
    },

    /** Return an existing device or create an anonymous one. */
    ensureDevice(candidate = null) {
      if (typeof candidate === "string" && DEVICE_RE.test(candidate)) {
        const existing = db.prepare("SELECT id FROM devices WHERE id = ?").get(candidate);
        if (existing) return { id: existing.id, created: false };
      }
      const id = createId("d_", 18);
      db.prepare("INSERT INTO devices (id, created_at) VALUES (?, ?)").run(id, now());
      return { id, created: true };
    },

    hasDevice(deviceId) {
      if (typeof deviceId !== "string" || !DEVICE_RE.test(deviceId)) return false;
      return Boolean(db.prepare("SELECT id FROM devices WHERE id = ?").get(deviceId));
    },

    getActiveSessionId(deviceId, versionId = null) {
      if (typeof deviceId !== "string" || !DEVICE_RE.test(deviceId)) return null;
      const row =
        typeof versionId === "string" && versionId.trim() !== ""
          ? db
              .prepare(
                "SELECT id FROM sessions WHERE device_id = ? AND version_id = ? " +
                  "AND status = 'active' ORDER BY updated_at DESC, created_at DESC LIMIT 1"
              )
              .get(deviceId, versionId)
          : db
              .prepare(
                "SELECT id FROM sessions WHERE device_id = ? AND status = 'active' " +
                  "ORDER BY updated_at DESC, created_at DESC LIMIT 1"
              )
              .get(deviceId);
      return row?.id ?? null;
    },

    createSession({ deviceId, versionId, entries }) {
      requiredId(deviceId, "deviceId");
      if (typeof versionId !== "string" || versionId.trim() === "") {
        throw new StoreError("invalid_version", "versionId is required");
      }
      if (!db.prepare("SELECT id FROM devices WHERE id = ?").get(deviceId)) {
        throw new StoreError("device_not_found", "device does not exist", { status: 404 });
      }
      const activeId = this.getActiveSessionId(deviceId, versionId);
      if (activeId) return this.getSessionSnapshot(activeId);
      const plan = makePlan(entries, random);
      const createdAt = now();
      const sessionId = createId("s_");
      const leftToken = createToken();
      const rightToken = createToken();
      const matchId = createId("m_");

      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "INSERT INTO sessions (id, version_id, device_id, status, round, total, " +
            "current_match_id, champion_entry_id, created_at, updated_at, completed_at) " +
            "VALUES (?, ?, ?, 'active', 1, ?, ?, NULL, ?, ?, NULL)"
        ).run(sessionId, versionId, deviceId, plan.total, matchId, createdAt, createdAt);

        const queue = db.prepare(
          "INSERT INTO session_queue (session_id, position, entry_id) VALUES (?, ?, ?)"
        );
        plan.queue.forEach((entryId, position) => queue.run(sessionId, position, entryId));

        this._insertArtToken(leftToken, plan.leftId, sessionId, createdAt);
        this._insertArtToken(rightToken, plan.rightId, sessionId, createdAt);

        db.prepare(
          "INSERT INTO matches (id, session_id, round, total, left_entry_id, right_entry_id, " +
            "left_token, right_token, status, created_at) " +
            "VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'pending', ?)"
        ).run(
          matchId,
          sessionId,
          plan.total,
          plan.leftId,
          plan.rightId,
          leftToken,
          rightToken,
          createdAt
        );

        db.exec("COMMIT");
      } catch (error) {
        try {
          db.exec("ROLLBACK");
        } catch {
          /* The original error is more useful. */
        }
        throw error;
      }

      return this.getSessionSnapshot(sessionId);
    },

    _insertArtToken(token, entryId, sessionId, createdAt) {
      db.prepare(
        "INSERT INTO art_tokens (token, entry_id, session_id, created_at) VALUES (?, ?, ?, ?)"
      ).run(token, entryId, sessionId, createdAt);
    },

    getSessionRecord(sessionId) {
      if (typeof sessionId !== "string" || !DEVICE_RE.test(sessionId)) return null;
      return db.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) ?? null;
    },

    /**
     * Internal snapshot. It may contain entry ids for the server's own catalog
     * lookup, but the public DTO in http.mjs strips them while a round is live.
     */
    getSessionSnapshot(sessionId, { deviceId = null } = {}) {
      const session = this.getSessionRecord(sessionId);
      if (!session) return null;
      if (deviceId !== null && session.device_id !== deviceId) return null;

      const votes = db
        .prepare("SELECT COUNT(*) AS count FROM votes WHERE session_id = ?")
        .get(sessionId).count;
      const queueCount = db
        .prepare("SELECT COUNT(*) AS count FROM session_queue WHERE session_id = ?")
        .get(sessionId).count;

      let pair = null;
      if (session.status === "active" && session.current_match_id) {
        const match = db
          .prepare("SELECT * FROM matches WHERE id = ? AND session_id = ?")
          .get(session.current_match_id, sessionId);
        if (match) {
          pair = {
            matchId: match.id,
            round: match.round,
            leftEntryId: match.left_entry_id,
            rightEntryId: match.right_entry_id,
            leftToken: match.left_token,
            rightToken: match.right_token
          };
        }
      }

      let championToken = null;
      if (session.status === "complete") {
        const last = db
          .prepare(
            "SELECT * FROM matches WHERE session_id = ? AND status = 'confirmed' " +
              "ORDER BY round DESC LIMIT 1"
          )
          .get(sessionId);
        if (last) {
          championToken = last.winner_side === 0 ? last.left_token : last.right_token;
        }
      }

      return Object.freeze({
        id: session.id,
        versionId: session.version_id,
        status: SESSION_STATUSES.has(session.status) ? session.status : "complete",
        round: session.round,
        total: session.total,
        votes,
        remaining: Math.max(0, session.total - votes),
        queueRemaining: queueCount,
        pair,
        championEntryId: session.champion_entry_id,
        championToken,
        createdAt: iso(session.created_at),
        updatedAt: iso(session.updated_at),
        completedAt: session.completed_at === null ? null : iso(session.completed_at)
      });
    },

    getActiveSnapshot(deviceId, versionId = null) {
      const sessionId = this.getActiveSessionId(deviceId, versionId);
      return sessionId ? this.getSessionSnapshot(sessionId) : null;
    },

    vote({ sessionId, deviceId, matchId, winnerSide }) {
      requiredId(deviceId, "deviceId");
      if (typeof sessionId !== "string" || !DEVICE_RE.test(sessionId)) {
        throw new StoreError("session_not_found", "session not found", { status: 404 });
      }
      if (typeof matchId !== "string" || !DEVICE_RE.test(matchId)) {
        throw new StoreError("match_not_found", "match not found", { status: 409 });
      }
      if (winnerSide !== 0 && winnerSide !== 1) {
        throw new StoreError("invalid_winner_side", "winnerSide must be 0 or 1");
      }

      const votedAt = now();
      db.exec("BEGIN IMMEDIATE");
      try {
        const session = db
          .prepare("SELECT * FROM sessions WHERE id = ?")
          .get(sessionId);
        if (!session || session.device_id !== deviceId) {
          throw new StoreError("session_not_found", "session not found", { status: 404 });
        }

        const match = db
          .prepare("SELECT * FROM matches WHERE id = ? AND session_id = ?")
          .get(matchId, sessionId);
        if (!match) {
          throw new StoreError("match_not_found", "match not found", { status: 409 });
        }

        const prior = db
          .prepare("SELECT * FROM votes WHERE session_id = ? AND match_id = ?")
          .get(sessionId, matchId);
        if (prior) {
          if (prior.winner_side !== winnerSide) {
            throw new StoreError("vote_conflict", "this match already has a different vote", {
              status: 409
            });
          }
          db.exec("COMMIT");
          return {
            kind: "duplicate",
            matchId,
            winnerSide,
            winnerEntryId: prior.winner_entry_id,
            loserEntryId: prior.loser_entry_id,
            snapshot: this.getSessionSnapshot(sessionId)
          };
        }

        if (match.status !== "pending" || session.status !== "active") {
          throw new StoreError("vote_conflict", "session is not accepting this vote", {
            status: 409
          });
        }

        const winnerEntryId =
          winnerSide === 0 ? match.left_entry_id : match.right_entry_id;
        const loserEntryId =
          winnerSide === 0 ? match.right_entry_id : match.left_entry_id;
        if (!winnerEntryId || !loserEntryId || winnerEntryId === loserEntryId) {
          throw new StoreError("invalid_match", "match pair is invalid");
        }

        const updated = db
          .prepare(
            "UPDATE matches SET status = 'confirmed', winner_side = ?, winner_entry_id = ?, " +
              "loser_entry_id = ?, confirmed_at = ? WHERE id = ? AND status = 'pending'"
          )
          .run(winnerSide, winnerEntryId, loserEntryId, votedAt, matchId);
        if (updated.changes !== 1) {
          throw new StoreError("vote_conflict", "match was already decided", { status: 409 });
        }

        db.prepare(
          "INSERT INTO votes (session_id, match_id, winner_side, winner_entry_id, " +
            "loser_entry_id, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        ).run(sessionId, matchId, winnerSide, winnerEntryId, loserEntryId, votedAt);

        const score = db.prepare(
          "INSERT INTO scores (version_id, entry_id, wins, losses, matches, updated_at) " +
            "VALUES (?, ?, ?, ?, 1, ?) " +
            "ON CONFLICT(version_id, entry_id) DO UPDATE SET " +
            "wins = wins + excluded.wins, losses = losses + excluded.losses, " +
            "matches = matches + excluded.matches, updated_at = excluded.updated_at"
        );
        score.run(session.version_id, winnerEntryId, 1, 0, votedAt);
        score.run(session.version_id, loserEntryId, 0, 1, votedAt);

        const next = db
          .prepare(
            "SELECT position, entry_id FROM session_queue WHERE session_id = ? " +
              "ORDER BY position LIMIT 1"
          )
          .get(sessionId);

        if (next) {
          db.prepare("DELETE FROM session_queue WHERE session_id = ? AND position = ?").run(
            sessionId,
            next.position
          );

          const winnerToken = winnerSide === 0 ? match.left_token : match.right_token;
          const challengerToken = createToken();
          this._insertArtToken(challengerToken, next.entry_id, sessionId, votedAt);

          const pair = resolveNextPair({
            leftId: match.left_entry_id,
            rightId: match.right_entry_id,
            winnerSide,
            challengerId: next.entry_id
          });
          const nextMatchId = createId("m_");
          const nextRound = session.round + 1;

          db.prepare(
            "INSERT INTO matches (id, session_id, round, total, left_entry_id, right_entry_id, " +
              "left_token, right_token, status, created_at) " +
              "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
          ).run(
            nextMatchId,
            sessionId,
            nextRound,
            session.total,
            pair.leftId,
            pair.rightId,
            winnerSide === 0 ? winnerToken : challengerToken,
            winnerSide === 0 ? challengerToken : winnerToken,
            votedAt
          );

          db.prepare(
            "UPDATE sessions SET round = ?, current_match_id = ?, updated_at = ? WHERE id = ?"
          ).run(nextRound, nextMatchId, votedAt, sessionId);
        } else {
          db.prepare(
            "UPDATE sessions SET status = 'complete', round = total, current_match_id = NULL, " +
              "champion_entry_id = ?, updated_at = ?, completed_at = ? WHERE id = ?"
          ).run(winnerEntryId, votedAt, votedAt, sessionId);
        }

        db.exec("COMMIT");
        return {
          kind: "confirmed",
          matchId,
          winnerSide,
          winnerEntryId,
          loserEntryId,
          snapshot: this.getSessionSnapshot(sessionId)
        };
      } catch (error) {
        try {
          db.exec("ROLLBACK");
        } catch {
          /* Preserve the original error. */
        }
        throw error;
      }
    },

    leaderboardRows(versionId, { asOf = null } = {}) {
      const rows =
        asOf === null
          ? db
              .prepare(
                "SELECT entry_id, wins, losses, matches, updated_at FROM scores WHERE version_id = ?"
              )
              .all(versionId)
              .map((row) => ({
                entryId: row.entry_id,
                wins: row.wins,
                losses: row.losses,
                matches: row.matches,
                updatedAt: iso(row.updated_at)
              }))
          : this._votesAsOf(versionId, asOf).map((row) => ({
              entryId: row.entryId,
              wins: row.wins,
              losses: row.losses,
              matches: row.matches,
              updatedAt: null
            }));
      return rows
        .map((row) => ({ ...row, score: row.wins - row.losses }))
        .sort(
          (left, right) =>
            right.score - left.score ||
            right.wins - left.wins ||
            left.entryId.localeCompare(right.entryId)
        )
        .map((row, index) => ({ ...row, rank: index + 1 }));
    },

    _votesAsOf(versionId, beforeTimestamp) {
      const votes = db
        .prepare(
          "SELECT v.winner_entry_id, v.loser_entry_id FROM votes v " +
            "JOIN sessions s ON s.id = v.session_id " +
            "WHERE s.version_id = ? AND v.created_at < ?"
        )
        .all(versionId, beforeTimestamp);
      const byEntry = new Map();
      const touch = (entryId) => {
        if (!byEntry.has(entryId)) {
          byEntry.set(entryId, { entryId, wins: 0, losses: 0, matches: 0 });
        }
        return byEntry.get(entryId);
      };
      for (const vote of votes) {
        touch(vote.winner_entry_id).wins += 1;
        touch(vote.winner_entry_id).matches += 1;
        touch(vote.loser_entry_id).losses += 1;
        touch(vote.loser_entry_id).matches += 1;
      }
      return [...byEntry.values()];
    },

    championWins(sessionId, entryId) {
      if (typeof sessionId !== "string" || !DEVICE_RE.test(sessionId)) return 0;
      if (typeof entryId !== "string" || entryId === "") return 0;
      return Number(
        db
          .prepare(
            "SELECT COUNT(*) AS count FROM votes WHERE session_id = ? AND winner_entry_id = ?"
          )
          .get(sessionId, entryId).count
      );
    },

    createShare({ token, sessionId, versionId, snapshot }) {
      if (typeof token !== "string" || token === "") throw new StoreError("invalid_share");
      if (typeof sessionId !== "string" || !DEVICE_RE.test(sessionId)) {
        throw new StoreError("invalid_share");
      }
      if (typeof versionId !== "string" || versionId === "") {
        throw new StoreError("invalid_share");
      }
      db.prepare(
        "INSERT INTO shares (token, session_id, version_id, snapshot_json, created_at) " +
          "VALUES (?, ?, ?, ?, ?)"
      ).run(token, sessionId, versionId, JSON.stringify(snapshot), now());
      return this.getShare(token);
    },

    getShare(token) {
      if (typeof token !== "string" || !DEVICE_RE.test(token)) return null;
      const row = db
        .prepare("SELECT token, snapshot_json, created_at FROM shares WHERE token = ?")
        .get(token);
      if (!row) return null;
      try {
        return {
          token: row.token,
          createdAt: iso(row.created_at),
          snapshot: JSON.parse(row.snapshot_json)
        };
      } catch {
        return null;
      }
    },

    artToken(token) {
      if (typeof token !== "string" || !DEVICE_RE.test(token)) return null;
      return db.prepare("SELECT token, entry_id FROM art_tokens WHERE token = ?").get(token) ?? null;
    }
  };

  return store;
}
