"""Request and response shapes for the API, as Pydantic models.

What Pydantic is
----------------
A Pydantic model is a class whose type hints are enforced at runtime. Handing
one to FastAPI buys three things at once:

  1. Parsing and validation. JSON arrives as text; Pydantic turns it into typed
     Python and rejects anything that doesn't fit -- before the route function
     runs. A request with slope_rating "banana" never reaches the math.
  2. A machine-readable schema. FastAPI reads these classes to generate the
     OpenAPI spec that powers the interactive /docs page.
  3. Serialization on the way out. The response model turns the returned object
     back into JSON, and drops anything not declared -- so the shape of a
     response is always exactly what the model says it is.

`Field(...)` attaches constraints and documentation to a single attribute. The
literal `...` (Ellipsis) as the first argument means "required, no default" --
Pydantic idiom that reads oddly the first time you meet it.

Why the bounds are imported, not typed in
-----------------------------------------
MIN_SLOPE / MAX_SLOPE (and the handicap bounds) come from `golf.handicap`, which already enforces them.
Retyping 55 and 155 here would create a second source of truth that could drift.
The validation now happens twice on purpose, at two different altitudes:
Pydantic rejects bad input at the HTTP boundary with a helpful 422, and
`handicap.py` still guards itself for any non-HTTP caller.
"""

from pydantic import BaseModel, ConfigDict, Field

from golf.handicap import (
    MAX_HANDICAP_INDEX,
    MAX_SLOPE,
    MIN_HANDICAP_INDEX,
    MIN_SLOPE,
)

# ---------------------------------------------------------------------------
# Shared field definitions
# ---------------------------------------------------------------------------
# These are plain module-level values reused across the models below, so the
# constraints and descriptions are written once. Each model still declares its
# own attributes -- this is deduplication of the *definition*, not inheritance.

_SLOPE_RATING = Field(
    ...,
    ge=MIN_SLOPE,
    le=MAX_SLOPE,
    description=(
        "Slope Rating of the tee played: how much harder the course gets for a "
        f"bogey golfer than a scratch golfer. {MIN_SLOPE}-{MAX_SLOPE}, 113 is average."
    ),
)
_COURSE_RATING = Field(
    ...,
    gt=0,
    le=90,
    description="Course Rating of the tee played: what a scratch golfer is expected to shoot.",
)


# ---------------------------------------------------------------------------
# The calculator
# ---------------------------------------------------------------------------


class ExpectedScoreRequest(BaseModel):
    """Any handicap, any rating, any slope -- a saved tee is a convenience for
    filling these in, never a requirement.

    Par is optional because the expected score does not need it. Only the
    Course Handicap does, so that comes back null when par is left out.
    """

    handicap_index: float = Field(
        ...,
        ge=MIN_HANDICAP_INDEX,
        le=MAX_HANDICAP_INDEX,
        description=(
            "Handicap Index. A plus handicap is sent as a negative number: "
            "+2.1 is -2.1."
        ),
        examples=[14.2],
    )
    course_rating: float = _COURSE_RATING
    slope_rating: int = _SLOPE_RATING
    par: int | None = Field(None, gt=0, le=100, examples=[72])


class ExpectedScoreResponse(BaseModel):
    """What this handicap is expected to shoot from this tee."""

    expected_score: float = Field(
        ...,
        description=(
            "Course Rating + Handicap Index x Slope / 113, to one decimal. The "
            "score this handicap shoots when playing to it -- a good day, since "
            "a Handicap Index is built from a golfer's better rounds."
        ),
    )
    course_handicap: int | None = Field(
        None,
        description="Strokes received from this tee. Null when par was not given.",
    )
    expected_to_par: float | None = Field(
        None,
        description=(
            "Expected score minus par: +12.4 means about twelve over. Null when "
            "par was not given."
        ),
    )


# ---------------------------------------------------------------------------
# Stored data: courses and their tees
# ---------------------------------------------------------------------------
# The model above describes a calculation, which takes inputs and returns
# numbers. These describe *rows*, which is a different job, and it brings one
# new tool:
#
#   model_config = ConfigDict(from_attributes=True)
#
# By default Pydantic builds a model from a dict. from_attributes lets it build
# one from any object with matching attributes -- a SQLAlchemy row, in other
# words. That is what lets a route return a `Course` and have FastAPI serialise
# it through `CourseRead` without any manual field copying.
#
# Two layers of models rather than one, on purpose. The ORM model is the shape
# of the table; the schema is the shape of the JSON. Returning ORM objects
# directly would mean any column added later is published to the API by
# accident.


class TeeCreate(BaseModel):
    """One set of tees: the numbers off the scorecard, typed in once."""

    name: str = Field(..., min_length=1, max_length=40, examples=["Blue"])
    par: int = Field(..., gt=0, le=100, examples=[72])
    course_rating: float = _COURSE_RATING
    slope_rating: int = _SLOPE_RATING
    yardage: int | None = Field(None, gt=0, examples=[6543])


class CourseCreate(BaseModel):
    """A course and its tees, added together.

    Nested on purpose: a course with no tees is useless, since the calculator
    needs a Slope and a Course Rating. Requiring at least one tee up front makes
    the useless state unrepresentable rather than merely discouraged.
    """

    name: str = Field(..., min_length=1, max_length=120, examples=["Pine Hills"])
    city: str | None = Field(None, max_length=80, examples=["Austin"])
    state: str | None = Field(None, max_length=40, examples=["TX"])
    tees: list[TeeCreate] = Field(..., min_length=1)


class TeeUpdate(BaseModel):
    """Corrections to a tee. Every field optional; omitted means keep.

    Ratings get re-issued and typos happen, and deleting and re-adding a tee to
    fix one number is the kind of friction that makes people stop saving them.
    """

    name: str | None = Field(None, min_length=1, max_length=40)
    par: int | None = Field(None, gt=0, le=100)
    course_rating: float | None = Field(None, gt=0, le=90)
    slope_rating: int | None = Field(None, ge=MIN_SLOPE, le=MAX_SLOPE)
    yardage: int | None = Field(None, gt=0)


class TeeRead(BaseModel):
    """A tee as returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    par: int
    # Declared float although the column is Numeric: Pydantic coerces the
    # Decimal on the way out, so JSON carries a number rather than a string.
    course_rating: float
    slope_rating: int
    yardage: int | None


class CourseRead(BaseModel):
    """A course with its tees -- what the tee picker renders."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    city: str | None
    state: str | None
    tees: list[TeeRead]
