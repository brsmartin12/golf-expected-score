/**
 * Expected-score math, per the World Handicap System (WHS).
 *
 * Plain JavaScript with no React and no browser APIs, so it can be imported and
 * tested on its own (see golf.test.js). This used to be Python behind an API;
 * it moved into the page when the app dropped its server, and the tests came
 * with it, value for value.
 *
 * The formulas
 * ------------
 *   Expected Score  = Course Rating + Handicap Index x (Slope / 113)
 *   Course Handicap = Handicap Index x (Slope / 113) + (Course Rating - Par)
 *
 * They are the same calculation read two ways. Course Rating is what a scratch
 * golfer shoots from this tee; Slope says how much harder the tee plays for a
 * higher handicap than for scratch, relative to the standard 113. So the index
 * scaled by Slope / 113 is the number of strokes *you* need on top of the
 * scratch score. Add those to the Course Rating and you have a score; subtract
 * par and you have the Course Handicap. They differ only in rounding: whole
 * strokes for the handicap, one decimal for the score.
 *
 * What "expected" means here
 * --------------------------
 * A Handicap Index is the average of your best 8 of your last 20 Score
 * Differentials, so it describes a *good* round. The expected score is what
 * your handicap shoots when you play to it; most rounds come in a few strokes
 * higher. The result card says so.
 *
 * Plus handicaps are negative numbers here: "+2.1" is -2.1. Only the screen
 * shows the plus sign.
 *
 * No 0.96 multiplier: the WHS removed the old "bonus for excellence" in 2020.
 */

// The slope of a course of "standard" difficulty, which every ratio is
// normalised against.
export const STANDARD_SLOPE = 113;

// The range of slope ratings the WHS allows.
export const MIN_SLOPE = 55;
export const MAX_SLOPE = 155;

// 54.0 is the WHS maximum. The WHS sets no floor, but the best players in the
// world sit around +8, so -10.0 is generous while still catching a typo.
export const MIN_HANDICAP_INDEX = -10;
export const MAX_HANDICAP_INDEX = 54;

/**
 * Round half away from zero, the way golf does: a Course Handicap of exactly
 * 10.5 is 11.
 *
 * Two traps this avoids. Math.round rounds halves toward +infinity, so
 * Math.round(-1.5) is -1, not -2 -- hence rounding the absolute value and
 * putting the sign back. And floats carry binary error: 2.675 * 100 is
 * 267.49999999999997, which would round down. toPrecision(12) trims that noise
 * before rounding, which is plenty for numbers that are only ever a few
 * decimals long.
 */
export function roundHalfUp(value, decimalPlaces = 0) {
  const factor = 10 ** decimalPlaces;
  const scaled = Number((Math.abs(value) * factor).toPrecision(12));
  // "+ 0" turns -0 into 0, so a rounded -0.4 does not display as "-0".
  return (Math.sign(value) * Math.round(scaled)) / factor + 0;
}

function check(condition, message) {
  if (!condition) throw new RangeError(message);
}

function validateSlope(slopeRating) {
  check(
    slopeRating >= MIN_SLOPE && slopeRating <= MAX_SLOPE,
    `slope must be between ${MIN_SLOPE} and ${MAX_SLOPE}, got ${slopeRating}`,
  );
}

function validateCourseRating(courseRating) {
  check(courseRating > 0, `course rating must be positive, got ${courseRating}`);
}

function validateHandicapIndex(handicapIndex) {
  check(
    handicapIndex >= MIN_HANDICAP_INDEX && handicapIndex <= MAX_HANDICAP_INDEX,
    `handicap index must be between ${MIN_HANDICAP_INDEX} and ${MAX_HANDICAP_INDEX}, got ${handicapIndex}`,
  );
}

/** Unrounded strokes this index needs on top of the scratch score here. */
function strokesOverScratch(handicapIndex, slopeRating) {
  return handicapIndex * (slopeRating / STANDARD_SLOPE);
}

/**
 * The score this Handicap Index shoots from this tee when playing to it.
 * Course Rating + HI x (Slope / 113), rounded to one decimal place.
 */
export function expectedScore(handicapIndex, slopeRating, courseRating) {
  validateHandicapIndex(handicapIndex);
  validateSlope(slopeRating);
  validateCourseRating(courseRating);

  return roundHalfUp(courseRating + strokesOverScratch(handicapIndex, slopeRating), 1);
}

/**
 * Strokes this Handicap Index receives from this tee, as a whole number.
 * HI x (Slope / 113) + (Course Rating - Par). Negative when a plus handicap
 * gives strokes back.
 */
export function courseHandicap(handicapIndex, slopeRating, courseRating, par) {
  validateHandicapIndex(handicapIndex);
  validateSlope(slopeRating);
  validateCourseRating(courseRating);
  check(par > 0, `par must be positive, got ${par}`);

  return roundHalfUp(strokesOverScratch(handicapIndex, slopeRating) + (courseRating - par));
}
