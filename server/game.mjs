/* Pure king-of-the-hill planning helpers for P2.
   The deck is shuffled once; the first two works start the round and the
   remaining works are challengers. The winner keeps its side while the loser
   is replaced by the next challenger. No model identity or score belongs here. */

import { randomBytes } from "node:crypto";

export const SIDES = Object.freeze({ LEFT: 0, RIGHT: 1 });
const MIN_ENTRIES = 2;
const TOKEN_BYTES = 16;

export function randomUnit() {
  return randomBytes(4).readUInt32BE(0) / 0x1_0000_0000;
}

export function createToken(bytes = TOKEN_BYTES) {
  return randomBytes(bytes).toString("base64url");
}

export function createId(prefix, bytes = 18) {
  return `${prefix}${createToken(bytes)}`;
}

export function shuffle(items, random = randomUnit) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const value = Number(random());
    const bounded = Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0;
    const swap = Math.floor(bounded * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export function entryId(entry) {
  return typeof entry === "string" ? entry : entry?.id;
}

export function makePlan(entries, random = randomUnit) {
  if (!Array.isArray(entries) || entries.length < MIN_ENTRIES) {
    throw new RangeError(`a round needs at least ${MIN_ENTRIES} entries`);
  }
  const ids = entries.map(entryId);
  if (ids.some((id) => typeof id !== "string" || id.trim() === "")) {
    throw new TypeError("every entry needs a non-empty id");
  }
  if (new Set(ids).size !== ids.length) {
    throw new RangeError("entries must have unique ids");
  }

  const order = Object.freeze(shuffle(ids, random));
  return Object.freeze({
    leftId: order[0],
    rightId: order[1],
    queue: Object.freeze(order.slice(2)),
    order,
    total: order.length - 1,
    appearances: 2 * (order.length - 1)
  });
}

export function assertWinnerSide(value) {
  if (value !== SIDES.LEFT && value !== SIDES.RIGHT) {
    throw new RangeError("winnerSide must be 0 or 1");
  }
  return value;
}

/**
 * Return the pair for the next match. The winner keeps its original side; the
 * challenger takes the loser's side. This is the invariant the UI relies on
 * so the winning <img> node, src and rectangle never need to move.
 */
export function resolveNextPair({ leftId, rightId, winnerSide, challengerId }) {
  assertWinnerSide(winnerSide);
  if (typeof leftId !== "string" || typeof rightId !== "string") {
    throw new TypeError("current pair ids are required");
  }
  if (typeof challengerId !== "string" || challengerId.trim() === "") {
    throw new TypeError("a challenger id is required");
  }
  return Object.freeze(
    winnerSide === SIDES.LEFT
      ? { leftId, rightId: challengerId }
      : { leftId: challengerId, rightId }
  );
}
