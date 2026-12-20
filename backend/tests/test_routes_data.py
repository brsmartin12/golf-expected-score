"""Tests for the stored-data routes: courses and their tees.

These go through the real app and the real database. Each test gets a
transaction that is rolled back, and the app's session dependency is overridden
to use it -- so a request made inside a test writes through the same transaction
the test can see, and neither leaks into the next one.
"""

import pytest
from fastapi.testclient import TestClient

from api.main import app
from db import get_session
from tests.conftest import requires_database

pytestmark = requires_database


@pytest.fixture
def client(db_session):
    """A TestClient wired to the test's transaction.

    dependency_overrides is FastAPI's seam for exactly this: swap what a
    Depends() resolves to without touching the routes.
    """
    app.dependency_overrides[get_session] = lambda: db_session
    yield TestClient(app)
    app.dependency_overrides.clear()


FLAT_TEE = [{"name": "Blue", "par": 72, "course_rating": 72.0, "slope_rating": 113}]
WHITE = {"name": "White", "par": 72, "course_rating": 69.8, "slope_rating": 124}


def add_course(client, name="Pine Hills", tees=None):
    payload = {
        "name": name,
        "city": "Austin",
        "state": "TX",
        "tees": tees
        or [{"name": "Blue", "par": 72, "course_rating": 71.5, "slope_rating": 130}],
    }
    response = client.post("/courses", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


# ---------------------------------------------------------------------------
# Courses
# ---------------------------------------------------------------------------


def test_a_course_is_created_with_its_tees(client):
    course = add_course(
        client,
        tees=[
            {"name": "Blue", "par": 72, "course_rating": 71.5, "slope_rating": 130},
            {"name": "White", "par": 72, "course_rating": 69.8, "slope_rating": 124},
        ],
    )

    assert {t["name"] for t in course["tees"]} == {"Blue", "White"}
    assert course["tees"][0]["course_rating"] == 71.5  # a number, not "71.5"


def test_a_course_must_have_at_least_one_tee(client):
    """A course with no tees gives the calculator nothing to work with."""
    response = client.post("/courses", json={"name": "Empty", "tees": []})

    assert response.status_code == 422


def test_a_duplicate_course_is_a_conflict_not_a_crash(client):
    add_course(client)
    response = client.post(
        "/courses",
        json={
            "name": "Pine Hills",
            "city": "Austin",
            "state": "TX",
            "tees": [
                {"name": "Blue", "par": 72, "course_rating": 71.5, "slope_rating": 130}
            ],
        },
    )

    assert response.status_code == 409
    assert "already exists" in response.json()["detail"]


def test_courses_list_includes_their_tees(client):
    add_course(client, name="Riverside")
    add_course(client, name="Pine Hills")

    listed = client.get("/courses").json()

    assert [c["name"] for c in listed] == ["Pine Hills", "Riverside"]  # alphabetical
    assert all(c["tees"] for c in listed)


def test_a_tee_with_an_illegal_slope_is_rejected(client):
    response = client.post(
        "/courses",
        json={
            "name": "Impossible",
            "tees": [
                {"name": "Blue", "par": 72, "course_rating": 71.5, "slope_rating": 999}
            ],
        },
    )

    assert response.status_code == 422


# ---------------------------------------------------------------------------
# Adding tees to a course that already exists
# ---------------------------------------------------------------------------


def test_a_tee_can_be_added_to_an_existing_course(client):
    """The second set of tees you ever play at a course. Courses are unique on
    name and location, so re-posting the course cannot do this."""
    course = add_course(client, tees=FLAT_TEE)

    response = client.post(
        f"/courses/{course['id']}/tees",
        json=[{"name": "White", "par": 72, "course_rating": 69.8, "slope_rating": 124}],
    )

    assert response.status_code == 201
    assert sorted(t["name"] for t in response.json()["tees"]) == ["Blue", "White"]


def test_several_tees_can_be_added_at_once(client):
    course = add_course(client, tees=FLAT_TEE)

    body = client.post(
        f"/courses/{course['id']}/tees",
        json=[
            {"name": "White", "par": 72, "course_rating": 69.8, "slope_rating": 124},
            {"name": "Gold", "par": 72, "course_rating": 67.4, "slope_rating": 111},
        ],
    ).json()

    assert len(body["tees"]) == 3


def test_a_duplicate_tee_name_at_the_same_course_is_rejected(client):
    course = add_course(client, tees=FLAT_TEE)

    response = client.post(f"/courses/{course['id']}/tees", json=FLAT_TEE)

    assert response.status_code == 409
    assert "already has a tee by that name" in response.json()["detail"]


def test_the_same_tee_name_at_a_different_course_is_fine(client):
    """Tee names are unique per course, not globally -- every course has a Blue."""
    other = add_course(client, name="Riverside", tees=FLAT_TEE)

    response = client.post(f"/courses/{other['id']}/tees",
                           json=[{"name": "White", "par": 72,
                                  "course_rating": 69.8, "slope_rating": 124}])

    assert response.status_code == 201


def test_adding_a_tee_to_a_course_that_does_not_exist_is_a_404(client):
    response = client.post("/courses/9999/tees", json=FLAT_TEE)

    assert response.status_code == 404


# ---------------------------------------------------------------------------
# Correcting a tee
# ---------------------------------------------------------------------------


def test_a_tee_can_be_corrected(client):
    course = add_course(client, tees=FLAT_TEE)
    tee = course["tees"][0]

    response = client.patch(
        f"/courses/{course['id']}/tees/{tee['id']}",
        json={"slope_rating": 130, "course_rating": 71.9},
    )

    assert response.status_code == 200
    updated = response.json()["tees"][0]
    assert updated["slope_rating"] == 130
    assert updated["course_rating"] == pytest.approx(71.9)
    # Untouched fields survive: PATCH sends only what changes.
    assert updated["name"] == "Blue"
    assert updated["par"] == 72


def test_renaming_a_tee_onto_another_is_a_conflict(client):
    course = add_course(client, tees=[*FLAT_TEE, WHITE])
    white = next(t for t in course["tees"] if t["name"] == "White")

    response = client.patch(
        f"/courses/{course['id']}/tees/{white['id']}", json={"name": "Blue"}
    )

    assert response.status_code == 409


def test_a_correction_is_still_validated(client):
    course = add_course(client, tees=FLAT_TEE)
    tee = course["tees"][0]

    response = client.patch(
        f"/courses/{course['id']}/tees/{tee['id']}", json={"slope_rating": 999}
    )

    assert response.status_code == 422


def test_patching_a_tee_at_the_wrong_course_is_a_404(client):
    """The tee id alone is not enough -- it has to belong to that course."""
    mine = add_course(client, tees=FLAT_TEE)
    other = add_course(client, name="Riverside", tees=FLAT_TEE)

    response = client.patch(
        f"/courses/{other['id']}/tees/{mine['tees'][0]['id']}",
        json={"slope_rating": 130},
    )

    assert response.status_code == 404


# ---------------------------------------------------------------------------
# Deleting
# ---------------------------------------------------------------------------


def test_a_tee_can_be_deleted(client):
    course = add_course(client, tees=[*FLAT_TEE, WHITE])
    white = next(t for t in course["tees"] if t["name"] == "White")

    response = client.delete(f"/courses/{course['id']}/tees/{white['id']}")

    assert response.status_code == 200
    assert [t["name"] for t in response.json()["tees"]] == ["Blue"]


def test_the_last_tee_cannot_be_deleted(client):
    """Same rule as creation: a course always has at least one tee."""
    course = add_course(client, tees=FLAT_TEE)

    response = client.delete(f"/courses/{course['id']}/tees/{course['tees'][0]['id']}")

    assert response.status_code == 409
    assert "Delete the course" in response.json()["detail"]


def test_a_course_can_be_deleted_with_its_tees(client):
    course = add_course(client, tees=[*FLAT_TEE, WHITE])

    response = client.delete(f"/courses/{course['id']}")

    assert response.status_code == 204
    assert client.get("/courses").json() == []


def test_deleting_a_course_that_does_not_exist_is_a_404(client):
    assert client.delete("/courses/9999").status_code == 404


# ---------------------------------------------------------------------------
# A saved tee feeds the calculator
# ---------------------------------------------------------------------------


def test_a_saved_tee_can_be_sent_straight_to_the_calculator(client):
    """What the frontend does: read a tee, post its numbers with a handicap."""
    course = add_course(client, tees=[WHITE])
    tee = course["tees"][0]

    response = client.post(
        "/expected-score",
        json={
            "handicap_index": 14.3,
            "course_rating": tee["course_rating"],
            "slope_rating": tee["slope_rating"],
            "par": tee["par"],
        },
    )

    # 14.3 x 124/113 = 15.692, + 69.8 = 85.492 -> 85.5; CH 15.692 - 2.2 -> 13
    assert response.json() == {
        "expected_score": 85.5,
        "course_handicap": 13,
        "expected_to_par": 13.5,
    }
