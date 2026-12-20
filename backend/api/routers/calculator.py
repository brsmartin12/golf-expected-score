"""The expected-score calculator.

Deliberately touches no database. The calculator takes numbers, not a tee id:
a saved tee is how the *frontend* fills those numbers in, so the one endpoint
serves a saved tee, a course you have never played, and a "what if the slope
were 140?" alike. It also means the calculator keeps working when the database
does not.
"""

from fastapi import APIRouter

from api.schemas import ExpectedScoreRequest, ExpectedScoreResponse
from golf import course_handicap, expected_score

router = APIRouter(tags=["calculator"])


@router.post("/expected-score", response_model=ExpectedScoreResponse)
def calculate_expected_score(payload: ExpectedScoreRequest) -> ExpectedScoreResponse:
    """What this Handicap Index is expected to shoot from this tee.

    POST rather than GET, though nothing is stored: the inputs are a small
    structured object, and a JSON body validated by one Pydantic model is
    clearer than four query parameters. Either would be defensible.
    """
    score = expected_score(
        payload.handicap_index, payload.slope_rating, payload.course_rating
    )

    if payload.par is None:
        return ExpectedScoreResponse(expected_score=score)

    return ExpectedScoreResponse(
        expected_score=score,
        course_handicap=course_handicap(
            payload.handicap_index,
            payload.slope_rating,
            payload.course_rating,
            payload.par,
        ),
        # Rounded again because subtracting floats can leave 12.399999999.
        expected_to_par=round(score - payload.par, 1),
    )
