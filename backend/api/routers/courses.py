"""Courses and their tees -- the saved list the calculator picks from.

The point of storing these at all is that Slope and Course Rating are typed
once per tee and never again: afterwards, using a tee in the calculator is a
choice from a list.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from api.schemas import CourseCreate, CourseRead, TeeCreate, TeeUpdate
from db import Course, Tee, get_session

router = APIRouter(prefix="/courses", tags=["courses"])


@router.get("", response_model=list[CourseRead])
def list_courses(session: Session = Depends(get_session)) -> list[Course]:
    """Every course, with its tees.

    `selectinload(Course.tees)` matters more than it looks. Without it,
    serialising N courses triggers one query for the courses and then one more
    per course to fetch its tees -- the N+1 problem, which is invisible with
    three rows and painful with three hundred. selectinload fetches every tee in
    a single second query instead.
    """
    return list(
        session.scalars(
            select(Course).options(selectinload(Course.tees)).order_by(Course.name)
        ).all()
    )


@router.post("", response_model=CourseRead, status_code=status.HTTP_201_CREATED)
def create_course(
    payload: CourseCreate, session: Session = Depends(get_session)
) -> Course:
    """Add a course and its tees together.

    201 Created rather than 200: the response says a new resource now exists,
    which is a different claim from "your request was processed".
    """
    course = Course(
        name=payload.name,
        city=payload.city,
        state=payload.state,
        tees=[
            # model_dump() rather than a field list: TeeCreate and Tee carry the
            # same column names, and spelling them out twice is a chance for
            # the two lists to fall out of step.
            Tee(**tee.model_dump())
            for tee in payload.tees
        ],
    )
    session.add(course)

    try:
        session.commit()
    except IntegrityError as exc:
        # The unique constraints are the source of truth here. Checking first
        # with a SELECT would still race two simultaneous requests; letting the
        # database decide and translating the error cannot.
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"A course named {payload.name!r} already exists at that location, "
                "or two of the tees share a name."
            ),
        ) from exc

    session.refresh(course)
    return course


@router.post(
    "/{course_id}/tees",
    response_model=CourseRead,
    status_code=status.HTTP_201_CREATED,
)
def add_tees(
    course_id: int,
    payload: list[TeeCreate],
    session: Session = Depends(get_session),
) -> Course:
    """Add tees to a course that already exists.

    A course is created with its tees attached, and is unique on name and
    location -- so without this, the second set of tees you play at a course
    could never be saved.

    Returns the whole course rather than the new tees, so a caller can replace
    its copy outright instead of merging one in and hoping the orders match.
    """
    course = session.get(Course, course_id)
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No course with id {course_id}.",
        )

    for tee in payload:
        course.tees.append(Tee(**tee.model_dump()))

    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"{course.name} already has a tee by that name. Tee names are "
                "unique per course."
            ),
        ) from exc

    session.refresh(course)
    return course


def _get_tee(session: Session, course_id: int, tee_id: int) -> Tee:
    """The tee, or a 404 if it does not exist at THIS course.

    Checking the course id too means /courses/1/tees/9 cannot reach a tee that
    belongs to course 2 -- the URL has to describe the thing it touches.
    """
    tee = session.get(Tee, tee_id)
    if tee is None or tee.course_id != course_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No tee with id {tee_id} at course {course_id}.",
        )
    return tee


@router.patch("/{course_id}/tees/{tee_id}", response_model=CourseRead)
def update_tee(
    course_id: int,
    tee_id: int,
    payload: TeeUpdate,
    session: Session = Depends(get_session),
) -> Course:
    """Correct a tee -- a mistyped slope, or a rating the club re-issued.

    PATCH rather than PUT: the caller sends only what changes.
    `exclude_unset=True` is what makes that work -- it drops the fields the
    request never mentioned, so "not sent" means "keep", not "set to null".
    """
    tee = _get_tee(session, course_id, tee_id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(tee, field, value)

    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This course already has a tee by that name.",
        ) from exc

    course = session.get(Course, course_id)
    session.refresh(course)
    return course


@router.delete("/{course_id}/tees/{tee_id}", response_model=CourseRead)
def delete_tee(
    course_id: int, tee_id: int, session: Session = Depends(get_session)
) -> Course:
    """Remove one tee and return what is left of the course.

    A course must keep at least one tee -- the same rule CourseCreate enforces
    on the way in. To remove the last one, delete the course.
    """
    tee = _get_tee(session, course_id, tee_id)
    course = tee.course

    if len(course.tees) == 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"That is the only tee at {course.name}. Delete the course "
                "instead."
            ),
        )

    course.tees.remove(tee)  # delete-orphan cascade turns this into a DELETE
    session.commit()
    session.refresh(course)
    return course


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: int, session: Session = Depends(get_session)) -> None:
    """Remove a course and every tee at it.

    204 No Content: the course is gone, so there is nothing left to return.
    """
    course = session.get(Course, course_id)
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No course with id {course_id}.",
        )
    session.delete(course)
    session.commit()
