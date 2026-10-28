/* P3 immutable share snapshots. The snapshot is data only: it contains the
   version, the finished champion, the actual round wins, the site rank at
   creation time and the public artwork URL. It never contains a device id. */

import { createToken } from "./game.mjs";

export function newShareToken() {
  return createToken();
}

export function buildShareSnapshot({
  session,
  champion,
  roundWins,
  siteRank,
  version,
  mode,
  statsAt
}) {
  if (!session || session.status !== "complete" || !champion) {
    throw new TypeError("a complete session with a champion is required");
  }
  if (!Number.isInteger(roundWins) || roundWins < 0) {
    throw new TypeError("roundWins must be a non-negative integer");
  }
  if (!Number.isInteger(siteRank) || siteRank < 1) {
    throw new TypeError("siteRank must be a positive integer");
  }
  if (!version || typeof version.id !== "string") {
    throw new TypeError("version is required");
  }
  if (typeof statsAt !== "string" || Number.isNaN(Date.parse(statsAt))) {
    throw new TypeError("statsAt must be an ISO timestamp");
  }
  return Object.freeze({
    mode,
    version: Object.freeze({ id: version.id }),
    champion: Object.freeze({
      name: champion.name,
      kind: champion.kind,
      provider: champion.provider,
      harness: champion.harness,
      harnessVersion: champion.harnessVersion,
      generatedAt: champion.generatedAt,
      durationMs: champion.durationMs,
      artUrl: champion.artUrl
    }),
    roundWins,
    siteRank,
    totalVotes: session.votes,
    total: session.total,
    statsAt
  });
}
