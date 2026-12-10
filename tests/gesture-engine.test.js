"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { GestureEngine, STATES } = require("../gesture-engine.js");

const assertState = (r, state, pattern, suppressContextMenu) =>
  assert.deepStrictEqual(r, { state, pattern, suppressContextMenu });
const assertFinish = (r, pattern, suppressContextMenu) =>
  assert.deepStrictEqual(r, { pattern, suppressContextMenu });

test("exact initial thresholds (10, 30, 100) recognize all four directions", () => {
  for (const t of [10, 30, 100]) {
    for (const [dx, dy, pattern] of [[0, -1, "U"], [0, 1, "D"], [-1, 0, "L"], [1, 0, "R"]]) {
      const engine = new GestureEngine();
      assertState(engine.start(0, 0, t), STATES.PENDING, "", false);
      assertState(engine.move(dx * (t - 1), dy * (t - 1)), STATES.PENDING, "", false);
      assertState(engine.move(dx * t, dy * t), STATES.ACTIVE, pattern, true);
      assertFinish(engine.finish(), pattern, true);
    }
  }
});

test("initial 45-degree direction ties prefer the vertical axis", () => {
  for (const [y, pattern] of [[-30, "U"], [30, "D"]]) {
    const engine = new GestureEngine();
    engine.start(0, 0, 30);
    assertState(engine.move(30, y), STATES.ACTIVE, pattern, true);
    assertFinish(engine.finish(), pattern, true);
  }
});

test("1-step gestures continue on same direction and transition to 2-step turns", () => {
  const ok = new GestureEngine();
  ok.start(0, 0, 30);
  assertState(ok.move(0, -30), STATES.ACTIVE, "U", true);
  assertState(ok.move(0, -70), STATES.ACTIVE, "U", true);
  assertFinish(ok.finish(), "U", true);

  for (const [first, second, expected] of [
    [[0, -30], [0, -10], "UD"],
    [[0, 30], [20, 30], "DR"],
    [[0, 30], [-20, 30], "DL"],
    [[0, -30], [20, -30], "UR"],
    [[0, -30], [-20, -30], "UL"],
  ]) {
    const eng = new GestureEngine();
    eng.start(0, 0, 30);
    eng.move(first[0], first[1]);
    assertState(eng.move(second[0], second[1]), STATES.ACTIVE, expected, true);
    assertFinish(eng.finish(), expected, true);
  }
});

test("segment anchor catches a long gesture turning back, and a 3rd turn cancels", () => {
  const engine = new GestureEngine();
  engine.start(0, 0, 30);
  engine.move(0, -30);
  engine.move(0, -60); // anchor advances to -60
  assertState(engine.move(0, -40), STATES.ACTIVE, "UD", true);
  assertState(engine.move(0, -60), STATES.CANCELLED, "", true);
  assertFinish(engine.finish(), "", true);
});
