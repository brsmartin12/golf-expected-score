"""Expected-score math, per the World Handicap System (WHS).

This module is deliberately framework-free: no FastAPI, no database, no I/O.
It is plain Python that can be imported and tested on its own, which is what
makes it the one layer of this app we can prove correct.

The formulas
------------
    Expected Score  = Course Rating + Handicap Index x (Slope / 113)
    Course Handicap = Handicap Index x (Slope / 113) + (Course Rating - Par)

They are the same calculation read two ways. Course Rating is what a scratch
golfer shoots on this tee; Slope says how much harder the tee plays for a
higher handicap than for scratch, relative to the standard 113. So a Handicap
Index scaled by Slope / 113 is the number of strokes *you* need on top of the
scratch score. Add those to the Course Rating and you have a score; subtract par
from it and you have the Course Handicap. Hence:

    Expected Score = Par + Course Handicap   (before rounding)

The only difference is rounding. The Course Handicap is a whole number of
strokes, because that is what a scorecard can use. The expected score is kept
to one decimal, because "84.6" says something "85" does not.

What "expected" means here
--------------------------
A Handicap Index is the average of your best 8 of your last 20 Score
Differentials, so it describes a *good* round, not an average one. The expected
score this module returns is therefore the score your handicap says you shoot
when you play to it. Most golfers' average round runs two to three strokes
higher, which is how the system is meant to work, not a flaw in the formula.
The screen says so in a line rather than pretending otherwise.

Plus handicaps
--------------
A "+2.1" handicap is better than scratch, and it enters every formula as -2.1.
The API and this module take the signed number; the frontend is what lets a
golfer type the plus sign.

A note on 0.96
--------------
The old USGA system multiplied by 0.96 (the "bonus for excellence") when
computing a Handicap Index from differentials. The WHS removed that in 2020.
It does not appear anywhere below, and should not be re-added.
"""

from decimal import ROUND_HALF_UP, Decimal

# The slope rating of a course of "standard" difficulty. This is the 113 that
# shows up in every formula above: it is what the ratios are normalised against.
STANDARD_SLOPE = 113

# The range of slope ratings the WHS allows.
MIN_SLOPE = 55
MAX_SLOPE = 155

# The range of Handicap Index the calculator accepts. 54.0 is the WHS maximum.
# The WHS sets no floor, but the best players in the world sit around +8, so
# -10.0 is generous while still catching a typo like -100.
MIN_HANDICAP_INDEX = -10.0
MAX_HANDICAP_INDEX = 54.0


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _round_half_up(value: float, decimal_places: int = 0) -> float:
    """Round half away from zero, the way golf (and school arithmetic) does.

    Python's built-in round() uses *banker's rounding*, which rounds a halfway
    value to the nearest EVEN number: round(10.5) is 10, not 11. Golf rounds
    halves up, so a Course Handicap of exactly 10.5 must become 11. Using the
    built-in here would produce off-by-one handicaps.

    Decimal(str(value)) rather than Decimal(value) matters: building a Decimal
    straight from a float carries the float's binary representation error along
    with it (Decimal(10.5) is fine, but Decimal(2.675) is 2.67499999...).
    """
    quantum = Decimal(1).scaleb(-decimal_places)  # 1, 0.1, 0.01, ...
    return float(Decimal(str(value)).quantize(quantum, rounding=ROUND_HALF_UP))


def _validate_slope(slope_rating: float) -> None:
    if not MIN_SLOPE <= slope_rating <= MAX_SLOPE:
        raise ValueError(
            f"slope_rating must be between {MIN_SLOPE} and {MAX_SLOPE}, got {slope_rating}"
        )


def _validate_course_rating(course_rating: float) -> None:
    if course_rating <= 0:
        raise ValueError(f"course_rating must be positive, got {course_rating}")


def _validate_par(par: int) -> None:
    if par <= 0:
        raise ValueError(f"par must be positive, got {par}")


def _validate_handicap_index(handicap_index: float) -> None:
    if not MIN_HANDICAP_INDEX <= handicap_index <= MAX_HANDICAP_INDEX:
        raise ValueError(
            f"handicap_index must be between {MIN_HANDICAP_INDEX} and "
            f"{MAX_HANDICAP_INDEX}, got {handicap_index}"
        )


def _strokes_over_scratch(handicap_index: float, slope_rating: float) -> float:
    """Unrounded strokes this index needs on top of the scratch score here.

    Shared by both public functions so the two can never disagree about the
    part of the formula they have in common.
    """
    return handicap_index * (slope_rating / STANDARD_SLOPE)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def expected_score(
    handicap_index: float, slope_rating: float, course_rating: float
) -> float:
    """The score this Handicap Index shoots from this tee when playing to it.

    Course Rating + HI x (Slope / 113), rounded to one decimal place.

    See "What 'expected' means here" in the module docstring: this is a
    good-day score, because a handicap is built from your better rounds.
    """
    _validate_handicap_index(handicap_index)
    _validate_slope(slope_rating)
    _validate_course_rating(course_rating)

    raw = course_rating + _strokes_over_scratch(handicap_index, slope_rating)
    return _round_half_up(raw, 1)


def course_handicap(
    handicap_index: float, slope_rating: float, course_rating: float, par: int
) -> int:
    """The number of strokes this Handicap Index receives from this tee.

    WHS: HI x (Slope / 113) + (Course Rating - Par), rounded to a whole number.
    Negative for a player who gives strokes back, as a plus handicap often does.
    """
    _validate_handicap_index(handicap_index)
    _validate_slope(slope_rating)
    _validate_course_rating(course_rating)
    _validate_par(par)

    raw = _strokes_over_scratch(handicap_index, slope_rating) + (course_rating - par)
    return int(_round_half_up(raw))
