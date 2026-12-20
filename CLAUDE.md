# Golf Expected Score

## What this project is
An expected-score calculator. A golfer enters a Handicap Index and a tee's
Course Rating and Slope, and the app says what that handicap should shoot from
those tees, along with the Course Handicap.

Core formulas (USGA / World Handicap System):
- Expected Score  = Course Rating + Handicap Index × Slope / 113
- Course Handicap = Handicap Index × Slope / 113 + (Course Rating − Par)

They are one calculation rounded two ways: the expected score to one decimal,
the Course Handicap to a whole stroke. See `METHOD.md` for the maths, worked
examples, and the input limits — keep it current when a formula changes.

**Scope, settled.** The calculator, plus saving the courses and tees you play so
they can be picked from a list. The calculator must still accept *any* rating,
slope and handicap typed by hand — a saved tee is a convenience for filling the
inputs in, never a requirement. Round logging, score history and the stat book
moved to a separate project; they were removed here on purpose and should not
creep back. See `ROADMAP.md` for what is next.

"Expected" means the score a handicap shoots when playing to it. A Handicap
Index is the average of the best 8 of the last 20 differentials, so most rounds
come in a few strokes higher. The result card says so; keep that line.

## Who's building this
The developer is an experienced Python/ML engineer (data science background)
who is NEW to full-stack web development and production architecture. This is
explicitly a learning project, not just a "ship it fast" project. Priorities,
in order:
1. Working, correct code
2. The developer actually understanding each new concept as it's introduced
3. Speed

When introducing a new concept for the first time (React state, REST routes,
ORMs, deployment config, etc.), briefly explain what it is and why it's needed
before or while writing it — don't just generate it silently. Prefer smaller,
understandable steps over large one-shot generations.

## Stack
- **Backend:** Python, FastAPI
- **Frontend:** React (Vite, React Router)
- **Database:** Postgres (hosted — Supabase or Railway), for saved courses only
- **Deployment:** Frontend on Vercel, backend + DB on Railway or Render
- **Testing:** pytest for backend logic

## Status
1. Pure Python calculation functions + pytest tests against hand-worked
   values. **Done.**
2. FastAPI wrapper — `POST /expected-score`, which needs no database. **Done.**
3. Saved courses and tees in Postgres via SQLAlchemy and Alembic, with routes to
   add, correct and remove them. **Done.**
4. React frontend: a Calculator tab and a Courses tab. **Done.**
5. Deploy — privately first, since there is no auth and saved courses are
   shared by everyone who can reach the API. Two blockers: hardcoded CORS
   origins, and nothing running migrations on deploy. See `ROADMAP.md`.

## Project layout
```
METHOD.md             the formulas, worked examples and input limits
ROADMAP.md            what is next, and what is out of scope
backend/
  pyproject.toml      package metadata; `pip install -e ".[dev]"` to set up
  golf/handicap.py    expected_score, course_handicap, and the input bounds
  api/main.py         the app object, CORS, error handling, health checks
  api/schemas.py      the Pydantic models
  api/routers/        calculator.py (no database) and courses.py
  db/session.py       SQLAlchemy engine + session factory; reads DATABASE_URL
  db/models.py        the tables: courses, tees
  db/config.py        where DATABASE_URL comes from; no side effects on import
  migrations/         Alembic; `alembic upgrade head` builds the schema
  tests/              handicap, api, db, models, routes_data, migrations
frontend/             Vite + React, React Router, two tabs
  src/main.jsx        route table
  src/App.jsx         the shell: current route plus bottom navigation
  src/routes/         one file per tab — Calculator, Courses
  src/components/     AddCourse, TeeFields, Nav
  src/styles/tokens.css  design tokens; restyling happens here, not in components
  src/api.js          the only module that talks to the backend
```

## Conventions
- Keep the calculation logic backend-only and framework-free — it should be
  importable and testable without spinning up FastAPI. The dependency arrow
  points one way: `api` imports `golf` and `db`; neither imports `api`, and
  `golf` imports nothing outside itself and the standard library.
- **The calculator takes numbers, not a tee id.** The frontend fills the inputs
  from a saved tee; the endpoint never touches the database. That keeps "any
  slope, any rating" true by construction and keeps the calculator working when
  the database is down.
- **Plus handicaps are negative numbers** everywhere below the UI: "+2.1" is
  sent and computed as −2.1. Only the screen shows the plus sign.
- **Golf rounds halves up.** Use `_round_half_up` in `golf/handicap.py`, never
  the built-in `round()`, which rounds 10.5 to 10.
- **No 0.96 multiplier.** The WHS removed it in 2020.
- **Database tests skip rather than fail** when no database is reachable — see
  `requires_database` in `tests/conftest.py`. A fresh clone can always run
  `pytest` and watch the maths pass without starting Postgres first.
- **Tests run against a separate `<name>_test` database**, created on demand by
  `tests/conftest.py`. Development data is never touched by a test run. This is
  why `db/config.py` is separate and why `db/__init__.py` exports the
  connection objects lazily: the redirect has to happen before any Engine
  exists.
- **Validate at both altitudes.** Pydantic models reject bad input at the HTTP
  boundary (a clean 422); `golf/` keeps its own `ValueError` guards for
  non-HTTP callers. Import the bounds from `golf.handicap` rather than
  retyping them, so the two can't drift.
- **Store raw inputs; derive everything else on read.** Expected scores and
  course handicaps are computed per request, never persisted.
- **Schema changes go through Alembic, never `create_all`.** After changing a
  model, run `alembic revision --autogenerate -m "..."`, read what it wrote, and
  commit it with the model change. `tests/test_migrations.py` fails if the two
  ever disagree.
- **Once deployed, migrations must survive a rolling deploy** — expand, ship,
  contract. See `ROADMAP.md`.
- **Under par reads negative.** A minus sign already means "under par" to a
  golfer, so to-par figures display that way. A Course Handicap is the
  exception golf itself makes: a plus handicap is written "+2".
- **The phone layout is the default; desktop is one media query.** The
  calculator gets used at the course, so every screen is written mobile-first
  and `@media (min-width: 48rem)` in `index.css` adapts it.
- **Never fake a font weight.** `font-synthesis: style` on `body` is load-
  bearing. Archivo Black is a single face declared at weight 400, so a request
  for 900 made the browser smear it wider and the big number's digits ran
  together.
- Prefer explicit, readable code over clever one-liners; this is a learning
  project.
- Update this file when a decision changes (e.g. swapping Railway for
  something else) so future sessions stay consistent.
