"""Tests for the expected-score math.

Every expected value below was worked out by hand from the WHS formulas, not
generated from the code -- otherwise the tests would only prove the code agrees
with itself.

Notes on pytest idioms used here:
  - Files named test_*.py with functions named test_* are collected automatically.
  - Plain `assert` is enough; pytest rewrites it to show both sides on failure.
  - pytest.approx compares floats with a tolerance, because 0.1 + 0.2 != 0.3 in
    binary floating point.
  - @pytest.mark.parametrize runs the same test body over several inputs, each
    reported as a separate test.
"""

import pytest

from golf.handicap import (
    MAX_HANDICAP_INDEX,
    MIN_HANDICAP_INDEX,
    _round_half_up,
    course_handicap,
    expected_score,
)

# A representative course: moderately hard tee.
COURSE = dict(course_rating=71.5, slope_rating=130)
PAR = 72


# ---------------------------------------------------------------------------
# Expected score -- the app's actual purpose
# ---------------------------------------------------------------------------


def test_expected_score_baseline():
    # 10.0 x 130/113 = 11.504, + 71.5 = 83.004 -> 83.0
    assert expected_score(10.0, **COURSE) == 83.0


def test_on_a_standard_slope_the_index_is_just_added_to_the_rating():
    # Slope 113 makes the scaling factor exactly 1.
    assert expected_score(18.0, 113, 72.0) == 90.0


def test_a_scratch_golfer_is_expected_to_shoot_the_course_rating():
    # Course Rating is *defined* as what scratch shoots, whatever the slope.
    assert expected_score(0.0, 140, 70.3) == 70.3


def test_slope_matters_more_the_higher_the_handicap():
    """The point of Slope: the same tee costs a 25 more than it costs a 5.

    From slope 113 to 140 is 27/113 = 0.239 extra strokes per index point.
    A 5.0 loses 1.2 strokes, a 25.0 loses 6.0.
    """
    low_gap = expected_score(5.0, 140, 72.0) - expected_score(5.0, 113, 72.0)
    high_gap = expected_score(25.0, 140, 72.0) - expected_score(25.0, 113, 72.0)
    assert low_gap == pytest.approx(1.2, abs=0.05)
    assert high_gap == pytest.approx(6.0, abs=0.05)


def test_a_plus_handicap_is_expected_to_beat_the_course_rating():
    # +2.0 enters as -2.0: 72.0 - 2.0 x 113/113 = 70.0
    assert expected_score(-2.0, 113, 72.0) == 70.0


def test_expected_score_keeps_one_decimal():
    # 14.2 x 127/113 = 15.9593, + 69.8 = 85.7593 -> 85.8
    assert expected_score(14.2, 127, 69.8) == 85.8


@pytest.mark.parametrize(
    "index,slope,rating,par",
    [(10.0, 130, 71.5, 72), (14.2, 127, 69.8, 71), (27.4, 118, 68.1, 70), (-1.3, 135, 73.2, 72)],
)
def test_expected_score_and_course_handicap_agree(index, slope, rating, par):
    """The two are one formula rounded two ways, so par + Course Handicap can
    never be more than half a stroke from the expected score."""
    whole = par + course_handicap(index, slope, rating, par)
    assert abs(whole - expected_score(index, slope, rating)) <= 0.5 + 0.05


# ---------------------------------------------------------------------------
# Course handicap
# ---------------------------------------------------------------------------


def test_course_handicap_baseline():
    # 10.0 x 130/113 = 11.504, + (71.5 - 72) = 11.004 -> 11
    assert course_handicap(10.0, **COURSE, par=PAR) == 11


def test_scratch_golfer_on_a_standard_course_gets_no_strokes():
    assert course_handicap(0.0, 113, 72.0, 72) == 0


def test_a_harder_tee_gives_more_strokes():
    assert course_handicap(18.0, 145, 74.5, 72) > course_handicap(18.0, 105, 68.0, 72)


def test_a_plus_handicap_gives_strokes_back():
    # -2.1 x 130/113 = -2.416, + (71.5 - 72) = -2.916 -> -3
    assert course_handicap(-2.1, **COURSE, par=PAR) == -3


# ---------------------------------------------------------------------------
# Rounding
# ---------------------------------------------------------------------------


def test_course_handicap_rounds_half_up_not_to_even():
    """Regression test for Python's banker's rounding.

    On a slope-113 course where CR == Par, the course handicap is just the
    index: 10.5. WHS rounds that up to 11. The built-in round() would return
    10, because it rounds halves to the nearest EVEN number. This test fails
    if _round_half_up is ever swapped for round().
    """
    assert course_handicap(10.5, 113, 72.0, 72) == 11
    assert round(10.5) == 10  # documents the behaviour being avoided


@pytest.mark.parametrize(
    "value,expected",
    [(0.5, 1), (1.5, 2), (2.5, 3), (10.5, 11), (-0.5, -1), (-1.5, -2)],
)
def test_round_half_up_goes_away_from_zero(value, expected):
    assert _round_half_up(value) == expected


# ---------------------------------------------------------------------------
# Input validation
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("bad_slope", [0, 54, 156, 200, -10])
def test_slope_outside_the_legal_range_is_rejected(bad_slope):
    with pytest.raises(ValueError, match="slope_rating"):
        expected_score(10.0, bad_slope, 72.0)


@pytest.mark.parametrize("bad_rating", [0, -1.0])
def test_non_positive_course_rating_is_rejected(bad_rating):
    with pytest.raises(ValueError, match="course_rating"):
        expected_score(10.0, 113, bad_rating)


@pytest.mark.parametrize("bad_index", [MIN_HANDICAP_INDEX - 0.1, MAX_HANDICAP_INDEX + 0.1, 100])
def test_handicap_index_outside_the_range_is_rejected(bad_index):
    with pytest.raises(ValueError, match="handicap_index"):
        expected_score(bad_index, 113, 72.0)


@pytest.mark.parametrize("edge_index", [MIN_HANDICAP_INDEX, MAX_HANDICAP_INDEX])
def test_handicap_index_boundaries_are_allowed(edge_index):
    expected_score(edge_index, 113, 72.0)  # does not raise


def test_non_positive_par_is_rejected():
    with pytest.raises(ValueError, match="par"):
        course_handicap(10.0, 113, 72.0, 0)


def test_slope_boundaries_are_allowed():
    expected_score(10.0, 55, 72.0)
    expected_score(10.0, 155, 72.0)
