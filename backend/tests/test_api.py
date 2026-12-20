"""Tests for the HTTP layer.

These do NOT re-test the golf math -- test_handicap.py already proves those
formulas against hand-worked values. What is under test here
is the wiring: does the app build, do the schemas enforce their bounds, and does
bad input fail in a useful way?

TestClient calls the app directly, in-process. No server starts, no port is
bound, nothing is sent over a socket -- which is why these run in milliseconds
and need no cleanup.

Nothing here touches the database, so it all runs on a fresh clone with no
Postgres -- including the calculator, which needs none. The routes that do are tested in test_routes_data.py, which
skips when no database is reachable.
"""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from api.main import app, value_error_handler
from api.schemas import ExpectedScoreRequest, TeeCreate
from golf.handicap import MAX_HANDICAP_INDEX, MAX_SLOPE, MIN_HANDICAP_INDEX, MIN_SLOPE

client = TestClient(app)

TEE = {"name": "Blue", "par": 72, "course_rating": 71.5, "slope_rating": 130}


# ---------------------------------------------------------------------------
# Meta
# ---------------------------------------------------------------------------


def test_health_reports_ok():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_openapi_schema_is_generated():
    """The /docs page is rendered from this schema, so if it builds, /docs works."""
    response = client.get("/openapi.json")

    assert response.status_code == 200
    assert "/expected-score" in response.json()["paths"]


def test_nothing_about_rounds_survives_the_rescope():
    """Regression guard on a deliberate removal: the app is a calculator now,
    and the round log it used to be is gone from the published contract."""
    paths = client.get("/openapi.json").json()["paths"]

    assert not [p for p in paths if p.startswith("/rounds")]


# ---------------------------------------------------------------------------
# The calculator
# ---------------------------------------------------------------------------
# No database involved, so these go through real HTTP.

CALC = {"handicap_index": 10.0, "course_rating": 71.5, "slope_rating": 130, "par": 72}


def test_the_calculator_returns_score_handicap_and_to_par():
    response = client.post("/expected-score", json=CALC)

    assert response.status_code == 200
    # 10.0 x 130/113 = 11.504; + 71.5 = 83.0; + (71.5 - 72) -> 11; 83.0 - 72
    assert response.json() == {
        "expected_score": 83.0,
        "course_handicap": 11,
        "expected_to_par": 11.0,
    }


def test_par_is_optional_and_only_the_course_handicap_needs_it():
    payload = {k: v for k, v in CALC.items() if k != "par"}
    response = client.post("/expected-score", json=payload)

    assert response.status_code == 200
    assert response.json() == {
        "expected_score": 83.0,
        "course_handicap": None,
        "expected_to_par": None,
    }


def test_a_plus_handicap_is_sent_as_a_negative_number():
    response = client.post(
        "/expected-score",
        json={"handicap_index": -2.0, "course_rating": 72.0, "slope_rating": 113, "par": 72},
    )

    assert response.json()["expected_score"] == 70.0
    assert response.json()["course_handicap"] == -2
    assert response.json()["expected_to_par"] == -2.0


def test_a_bad_input_to_the_calculator_is_a_422():
    response = client.post("/expected-score", json={**CALC, "slope_rating": 200})

    assert response.status_code == 422


# ---------------------------------------------------------------------------
# Validation at the schema boundary
# ---------------------------------------------------------------------------
# Pydantic rejects bad input before a route function runs, which is what turns a
# malformed request into a clean 422 instead of an exception from the math.
# These call the models directly: the bounds are the thing under test, and going
# through HTTP would drag a database in for no extra coverage.


@pytest.mark.parametrize("bad_slope", [54, 156, 0, -10])
def test_slope_outside_the_legal_range_is_rejected(bad_slope):
    with pytest.raises(ValidationError):
        TeeCreate(**{**TEE, "slope_rating": bad_slope})


@pytest.mark.parametrize("boundary_slope", [MIN_SLOPE, MAX_SLOPE])
def test_slope_boundaries_are_accepted(boundary_slope):
    """55 and 155 are legal; the bounds are inclusive, and they are imported
    from golf.handicap rather than retyped, so the two layers cannot drift."""
    assert TeeCreate(**{**TEE, "slope_rating": boundary_slope}).slope_rating == boundary_slope


def test_non_numeric_input_is_rejected():
    with pytest.raises(ValidationError):
        TeeCreate(**{**TEE, "slope_rating": "banana"})


def test_negative_course_rating_is_rejected():
    with pytest.raises(ValidationError):
        TeeCreate(**{**TEE, "course_rating": -1})


def test_missing_required_field_is_reported_by_name():
    """What makes a 422 actionable for whoever is calling the API."""
    with pytest.raises(ValidationError) as caught:
        ExpectedScoreRequest(course_rating=71.5)

    missing = {error["loc"] for error in caught.value.errors()}
    assert ("handicap_index",) in missing
    assert ("slope_rating",) in missing


@pytest.mark.parametrize("bad_index", [MIN_HANDICAP_INDEX - 0.1, MAX_HANDICAP_INDEX + 0.1])
def test_a_handicap_outside_the_range_is_rejected(bad_index):
    with pytest.raises(ValidationError):
        ExpectedScoreRequest(**{**CALC, "handicap_index": bad_index})


@pytest.mark.parametrize("index", [MIN_HANDICAP_INDEX, -2.1, 0, 36.0, MAX_HANDICAP_INDEX])
def test_any_handicap_in_range_is_accepted(index):
    assert ExpectedScoreRequest(**{**CALC, "handicap_index": index}).handicap_index == index


# ---------------------------------------------------------------------------
# The safety net under the schemas
# ---------------------------------------------------------------------------


def test_value_error_from_the_math_layer_becomes_a_422_not_a_500():
    """The safety net for a gap between Pydantic's bounds and handicap.py's.

    Built on a throwaway app rather than the real one: registering a route that
    deliberately explodes onto the shared `app` would leak into every other test
    in the file (and into the OpenAPI schema asserted on above).
    """
    doomed = FastAPI()
    doomed.add_exception_handler(ValueError, value_error_handler)

    @doomed.get("/boom")
    def boom():
        raise ValueError("slope_rating must be between 55 and 155, got 999")

    # raise_server_exceptions=False lets the handler's response through instead
    # of re-raising the exception into the test.
    response = TestClient(doomed, raise_server_exceptions=False).get("/boom")

    assert response.status_code == 422
    assert response.json()["detail"] == "slope_rating must be between 55 and 155, got 999"
