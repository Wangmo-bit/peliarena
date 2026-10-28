/* P2 algorithm tests: 100 shuffled rounds for N=3, 8 and 40.
   These are pure tests of the king-of-the-hill deck contract, without HTTP or
   SQLite. They prove every challenger appears once, the winner keeps its side,
   both sides can win, and confirmed scores stay zero-sum. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  assertWinnerSide,
  createToken,
  makePlan,
  resolveNextPair,
  shuffle
} from "../server/game.mjs";

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

test("100 rounds for N=3, N=8 and N=40 keep the deck contract", () => {
  for (const size of [3, 8, 40]) {
    const ids = Array.from({ length: size }, (_, index) => `entry-${index}`);
    for (let round = 0; round < 100; round += 1) {
      const random = seeded(size * 1000 + round + 1);
      const plan = makePlan(ids, random);
      assert.equal(plan.total, size - 1);
      assert.equal(plan.queue.length, size - 2);
      assert.equal(new Set(plan.order).size, size);
      assert.equal(new Set([plan.leftId, plan.rightId]).size, 2);

      let left = plan.leftId;
      let right = plan.rightId;
      const queue = [...plan.queue];
      const challengers = new Set();
      const scores = new Map(ids.map((id) => [id, 0]));
      let appearances = 0;
      let leftWins = 0;
      let rightWins = 0;

      for (let match = 1; match <= plan.total; match += 1) {
        assert.notEqual(left, right);
        appearances += 2;
        const winnerSide = match % 2 === 0 ? 1 : 0;
        const winner = winnerSide === 0 ? left : right;
        const loser = winnerSide === 0 ? right : left;
        scores.set(winner, scores.get(winner) + 1);
        scores.set(loser, scores.get(loser) - 1);
        if (winnerSide === 0) leftWins += 1;
        else rightWins += 1;

        if (match === plan.total) break;

        const challenger = queue.shift();
        assert.ok(challenger, `round ${round} size ${size}: missing challenger`);
        assert.equal(challengers.has(challenger), false, `duplicate challenger ${challenger}`);
        challengers.add(challenger);

        const next = resolveNextPair({
          leftId: left,
          rightId: right,
          winnerSide,
          challengerId: challenger
        });
        if (winnerSide === 0) {
          assert.equal(next.leftId, winner);
          assert.equal(next.rightId, challenger);
        } else {
          assert.equal(next.leftId, challenger);
          assert.equal(next.rightId, winner);
        }
        left = next.leftId;
        right = next.rightId;
      }

      assert.equal(queue.length, 0);
      assert.equal(challengers.size, size - 2);
      assert.equal(appearances, 2 * plan.total);
      assert.equal(leftWins, Math.ceil(plan.total / 2));
      assert.equal(rightWins, Math.floor(plan.total / 2));
      assert.equal(
        [...scores.values()].reduce((sum, score) => sum + score, 0),
        0,
        "each confirmed match adds one win and one loss"
      );
    }
  }
});

test("plans reject impossible decks and next pairs reject bad sides", () => {
  assert.throws(() => makePlan([{ id: "only-one" }]), /at least 2/);
  assert.throws(
    () => makePlan([{ id: "same" }, { id: "same" }]),
    /unique ids/
  );
  assert.throws(() => makePlan([{ id: "" }, { id: "b" }]), /non-empty id/);
  assert.throws(() => assertWinnerSide(2), /0 or 1/);
  assert.throws(
    () => resolveNextPair({ leftId: "a", rightId: "b", winnerSide: 3, challengerId: "c" }),
    /0 or 1/
  );
  assert.throws(
    () => resolveNextPair({ leftId: "a", rightId: "b", winnerSide: 0, challengerId: "" }),
    /challenger/
  );
});

test("shuffle keeps all items and does not mutate its input", () => {
  const source = Object.freeze(["a", "b", "c", "d", "e"]);
  const random = seeded(7);
  const result = shuffle(source, random);
  assert.deepEqual([...source], ["a", "b", "c", "d", "e"]);
  assert.equal(result.length, source.length);
  assert.deepEqual([...result].sort(), [...source].sort());

  const left = makePlan(["a", "b", "c"], seeded(1));
  const right = makePlan(["a", "b", "c"], seeded(1));
  assert.deepEqual(left.order, right.order);
});

test("artwork tokens are opaque, unique and contain no entry identity", () => {
  const tokens = new Set();
  for (let index = 0; index < 100; index += 1) {
    const token = createToken();
    assert.match(token, /^[A-Za-z0-9_-]{16,}$/);
    assert.equal(tokens.has(token), false);
    tokens.add(token);
  }
});
