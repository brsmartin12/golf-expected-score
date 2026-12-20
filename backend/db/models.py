"""The tables, as Python classes.

How this works
--------------
Every model below subclasses `Base`. SQLAlchemy collects those subclasses into
`Base.metadata`, which is a full description of the schema -- enough to create
the tables, and later enough for Alembic to diff against a live database and
write a migration.

`Mapped[int]` and `mapped_column(...)` are the SQLAlchemy 2.0 style. The type
annotation carries real information: `Mapped[int]` becomes a NOT NULL integer
column, `Mapped[int | None]` a nullable one. So nullability is stated once, in
the annotation, rather than in a separate keyword that can disagree with it.

Two conventions worth stating once
----------------------------------
- **Slope Rating is an Integer.** WHS slope ratings are whole numbers, always.
- **Course Rating is Numeric(4, 1), not Float.** A rating like 71.3 has no exact
  binary representation, and the expected score rounds to one decimal at
  the end -- so a float error could, at an exact .05 boundary, flip the last
  digit. Numeric stores it exactly. The cost is that reads give `Decimal`, so
  values are cast with float() at the boundary where they enter `golf`.

What is deliberately NOT here
-----------------------------
No expected scores or course handicaps. Those depend on whatever Handicap Index
is typed into the calculator, so they are computed per request by `golf/` and
never stored.

No users and no rounds. Both existed while this app was a round log with
analytics; the calculator needs neither, and they were dropped by migration
when the scope narrowed to it.
"""

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from golf.handicap import MAX_SLOPE, MIN_SLOPE


class Base(DeclarativeBase):
    """The registry every model attaches itself to."""


class Course(Base):
    """A golf course. Holds no slope or rating -- those live on `Tee`."""

    __tablename__ = "courses"
    __table_args__ = (
        # Course names repeat across the country, so the name alone is not
        # unique. Name plus location is close enough to catch a double entry.
        #
        # postgresql_nulls_not_distinct is doing real work here, and its absence
        # was a live bug. Postgres treats NULLs as distinct in a unique
        # constraint by default, so two courses with the same name and no city
        # or state did NOT collide -- and city and state are optional, so that
        # is the common case. Entering the same course twice silently produced
        # two rows and two entries in the picker.
        UniqueConstraint(
            "name",
            "city",
            "state",
            name="uq_course_name_location",
            postgresql_nulls_not_distinct=True,
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str | None] = mapped_column(String(80))
    state: Mapped[str | None] = mapped_column(String(40))

    tees: Mapped[list["Tee"]] = relationship(
        # order_by keeps a course's tees in the order they were added, so the
        # picker does not reshuffle after an edit.
        back_populates="course", cascade="all, delete-orphan", order_by="Tee.id"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Course {self.name!r}>"


class Tee(Base):
    """One set of tees at a course -- the blues, the whites, the reds.

    This is its own table rather than columns on `Course` because Slope and
    Course Rating are properties of the *tee*, not the course: the blues and the
    whites at the same club rate differently, which is the entire reason an
    expected score depends on which tees you play. Collapsing the two is the
    classic mistake here.
    """

    __tablename__ = "tees"
    __table_args__ = (
        UniqueConstraint("course_id", "name", name="uq_tee_course_name"),
        # The database is the last line of defence, after the Pydantic models
        # and golf/handicap.py's own guards. It is the one that also catches a
        # bad seed script or a hand-written INSERT.
        CheckConstraint(
            f"slope_rating BETWEEN {MIN_SLOPE} AND {MAX_SLOPE}",
            name="ck_tee_slope_in_whs_range",
        ),
        CheckConstraint("course_rating > 0", name="ck_tee_course_rating_positive"),
        CheckConstraint("par > 0", name="ck_tee_par_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Indexed because Postgres does not index foreign keys automatically, and
    # every tee lookup goes through this column (loading a course's tees).
    course_id: Mapped[int] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(40))
    par: Mapped[int] = mapped_column(Integer)
    course_rating: Mapped[Numeric] = mapped_column(Numeric(4, 1))
    slope_rating: Mapped[int] = mapped_column(Integer)
    yardage: Mapped[int | None] = mapped_column(Integer)

    course: Mapped["Course"] = relationship(back_populates="tees")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Tee {self.name!r} CR {self.course_rating}/{self.slope_rating}>"
