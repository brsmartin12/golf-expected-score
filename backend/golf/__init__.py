"""Golf scoring math.

Re-exports the public functions so callers can `from golf import expected_score`
instead of reaching into the module path.
"""

from golf.handicap import (
    MAX_HANDICAP_INDEX,
    MAX_SLOPE,
    MIN_HANDICAP_INDEX,
    MIN_SLOPE,
    STANDARD_SLOPE,
    course_handicap,
    expected_score,
)

__all__ = [
    "MAX_HANDICAP_INDEX",
    "MAX_SLOPE",
    "MIN_HANDICAP_INDEX",
    "MIN_SLOPE",
    "STANDARD_SLOPE",
    "course_handicap",
    "expected_score",
]
