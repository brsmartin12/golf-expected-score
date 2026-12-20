/**
 * Tests for the expected-score math.
 *
 * Every expected value below was worked out by hand from the WHS formulas, not
 * generated from the code -- otherwise the tests would only prove the code
 * agrees with itself. Run them with `npm test`.
 *
 * Vitest reads like pytest: `test` is a test function, `expect(x).toBe(y)` is
 * `assert x == y`, `toBeCloseTo` is pytest.approx, and `test.each` is
 * @pytest.mark.parametrize.
 */
import { describe, expect, test } from "vitest";

import {
  MAX_HANDICAP_INDEX,
  MIN_HANDICAP_INDEX,
  courseHandicap,
  expectedScore,
  roundHalfUp,
} from "./golf.js";

describe("expected score", () => {
  test("baseline", () => {
    // 10.0 x 130/113 = 11.504, + 71.5 = 83.004 -> 83.0
    expect(expectedScore(10, 130, 71.5)).toBe(83.0);
  });

  test("on a standard slope the index is just added to the rating", () => {
    expect(expectedScore(18, 113, 72.0)).toBe(90.0);
  });

  test("a scratch golfer is expected to shoot the course rating", () => {
    expect(expectedScore(0, 140, 70.3)).toBe(70.3);
  });

  test("slope matters more the higher the handicap", () => {
    // 27/113 = 0.239 extra strokes per index point: a 5.0 loses 1.2, a 25.0 loses 6.0.
    const lowGap = expectedScore(5, 140, 72) - expectedScore(5, 113, 72);
    const highGap = expectedScore(25, 140, 72) - expectedScore(25, 113, 72);
    expect(lowGap).toBeCloseTo(1.2, 1);
    expect(highGap).toBeCloseTo(6.0, 1);
  });

  test("a plus handicap is expected to beat the course rating", () => {
    expect(expectedScore(-2, 113, 72)).toBe(70.0);
  });

  test("keeps one decimal", () => {
    // 14.2 x 127/113 = 15.9593, + 69.8 = 85.7593 -> 85.8
    expect(expectedScore(14.2, 127, 69.8)).toBe(85.8);
  });

  test("worked example from METHOD.md", () => {
    // 14.3 x 125/113 = 15.82, + 69.8 = 85.62 -> 85.6
    expect(expectedScore(14.3, 125, 69.8)).toBe(85.6);
  });

  test.each([
    [10, 130, 71.5, 72],
    [14.2, 127, 69.8, 71],
    [27.4, 118, 68.1, 70],
    [-1.3, 135, 73.2, 72],
  ])("agrees with par + course handicap (%s, %s, %s, %s)", (index, slope, rating, par) => {
    // One formula rounded two ways, so never more than half a stroke apart.
    const whole = par + courseHandicap(index, slope, rating, par);
    expect(Math.abs(whole - expectedScore(index, slope, rating))).toBeLessThanOrEqual(0.55);
  });
});

describe("course handicap", () => {
  test("baseline", () => {
    // 10.0 x 130/113 = 11.504, + (71.5 - 72) = 11.004 -> 11
    expect(courseHandicap(10, 130, 71.5, 72)).toBe(11);
  });

  test("scratch on a standard course gets no strokes", () => {
    expect(courseHandicap(0, 113, 72, 72)).toBe(0);
  });

  test("a harder tee gives more strokes", () => {
    expect(courseHandicap(18, 145, 74.5, 72)).toBeGreaterThan(courseHandicap(18, 105, 68, 72));
  });

  test("a plus handicap gives strokes back", () => {
    // -2.1 x 130/113 = -2.416, + (71.5 - 72) = -2.916 -> -3
    expect(courseHandicap(-2.1, 130, 71.5, 72)).toBe(-3);
  });

  test("rounds half up, not to even", () => {
    // Slope 113 and CR == par leaves just the index: 10.5 -> 11.
    expect(courseHandicap(10.5, 113, 72, 72)).toBe(11);
  });
});

describe("rounding", () => {
  test.each([
    [0.5, 1],
    [1.5, 2],
    [2.5, 3],
    [10.5, 11],
    [-0.5, -1],
    [-1.5, -2],
  ])("%s rounds to %s, away from zero", (value, expected) => {
    expect(roundHalfUp(value)).toBe(expected);
  });

  test("float noise does not round a half down", () => {
    // 2.675 * 100 is 267.49999999999997 in binary floating point.
    expect(roundHalfUp(2.675, 2)).toBe(2.68);
  });

  test("never returns negative zero", () => {
    expect(Object.is(roundHalfUp(-0.4), 0)).toBe(true);
  });
});

describe("input validation", () => {
  test.each([0, 54, 156, 200, -10])("slope %s is rejected", (slope) => {
    expect(() => expectedScore(10, slope, 72)).toThrow(/slope/);
  });

  test.each([0, -1])("course rating %s is rejected", (rating) => {
    expect(() => expectedScore(10, 113, rating)).toThrow(/course rating/);
  });

  test.each([MIN_HANDICAP_INDEX - 0.1, MAX_HANDICAP_INDEX + 0.1, 100])(
    "handicap %s is rejected",
    (index) => {
      expect(() => expectedScore(index, 113, 72)).toThrow(/handicap index/);
    },
  );

  test.each([MIN_HANDICAP_INDEX, MAX_HANDICAP_INDEX])("handicap %s is allowed", (index) => {
    expect(() => expectedScore(index, 113, 72)).not.toThrow();
  });

  test("par must be positive", () => {
    expect(() => courseHandicap(10, 113, 72, 0)).toThrow(/par/);
  });

  test("slope boundaries are allowed", () => {
    expect(() => expectedScore(10, 55, 72)).not.toThrow();
    expect(() => expectedScore(10, 155, 72)).not.toThrow();
  });
});
