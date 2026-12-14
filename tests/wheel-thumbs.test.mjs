import test from "node:test";
import assert from "node:assert/strict";
import { PATTERNS, wheelCell, patternUnits, targetTime, circularDiff, planHires } from "../src/wheel-thumbs.js";

const grid = [...Array(9)].map((_, i) => wheelCell(`Wheel_${Math.floor(i / 3) + 1}-${i + 1}`));

test("wheel names map to the 3x3 grid and nothing else", () => {
  assert.deepEqual(wheelCell("Wheel_1-1"), { row: 0, col: 0, index: 0 });
  assert.deepEqual(wheelCell("Wheel_2-5"), { row: 1, col: 1, index: 4 });
  assert.deepEqual(wheelCell("Wheel_3-9"), { row: 2, col: 2, index: 8 });
  for (const name of ["Wheel_3-9_bnt_info9", "Wheel_1-1_btn1", "Wheel_4-1", "Header_1", "", undefined]) assert.equal(wheelCell(name), null);
});

test("animation patterns give the expected offsets across the 3x3 wheel", () => {
  const units = (pattern) => grid.map((cell) => patternUnits(pattern, cell));
  assert.deepEqual(units("none"), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(units("row"), [0, 0, 0, 1, 1, 1, 2, 2, 2]);
  assert.deepEqual(units("column"), [0, 1, 2, 0, 1, 2, 0, 1, 2]);
  assert.deepEqual(units("diagonal"), [0, 1, 2, 1, 2, 3, 2, 3, 4]);
  assert.deepEqual(units("ring"), [1, 1, 1, 1, 0, 1, 1, 1, 1]);
  assert.deepEqual(units("snake"), [0, 1, 2, 5, 4, 3, 6, 7, 8]);
  assert.deepEqual(units("index"), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(patternUnits("unknown", grid[4]), 0);
  assert.equal(PATTERNS.length, 7);
});

test("loop position wraps, handles negative offsets and unknown durations", () => {
  assert.equal(targetTime(10, 1, 0.5, 4), 2.5);
  assert.equal(targetTime(0, 1, -1, 4), 3);
  assert.equal(targetTime(2, 2, 0, 4), 0);
  assert.equal(targetTime(5, 1, 0, 0), 0);
  assert.equal(targetTime(5, 1, 0, NaN), 0);
  assert.ok(Math.abs(circularDiff(0.1, 3.9, 4) - 0.2) < 1e-9);
  assert.equal(circularDiff(1, 2.5, 4), 1.5);
});

const wheel = (key, dist, extra = {}) => ({ key, dist, qualifies: false, hold: false, blocked: false, ...extra });

test("auto mode keeps the closest qualifying wheels within the cap and follows zoom", () => {
  const wheels = [wheel("a", 0.3, { qualifies: true }), wheel("b", 0.1, { qualifies: true }), wheel("c", 0.2, { qualifies: true }), wheel("d", 0.05)];
  assert.deepEqual([...planHires(wheels, "auto", 2)].sort(), ["b", "c"]);
  assert.deepEqual([...planHires(wheels.map((w) => ({ ...w, qualifies: false })), "auto", 2)], []);
  assert.deepEqual([...planHires(wheels, "auto", 0)], []);
});

test("click mode holds 1024 after zoom-out and blocks released wheels", () => {
  const held = wheel("a", 0.9, { hold: true, qualifies: false });
  assert.deepEqual([...planHires([held, wheel("b", 0.1)], "click", 2)], ["a"]);
  const wheels = [held, wheel("b", 0.1, { qualifies: true }), wheel("c", 0.2, { qualifies: true })];
  assert.deepEqual([...planHires(wheels, "click", 2)].sort(), ["a", "b"]);
  assert.deepEqual([...planHires([wheel("b", 0.1, { qualifies: true, blocked: true })], "click", 2)], []);
});
