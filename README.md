# Golf Expected Score

What should I shoot from these tees? Enter your Handicap Index and the tee's
Course Rating and Slope, and the app gives you your expected score and your
Course Handicap:

    Expected Score  = Course Rating + Handicap Index × Slope / 113
    Course Handicap = Handicap Index × Slope / 113 + (Course Rating − Par)

Any rating, slope and handicap can be typed in by hand. The courses you play can
be saved with their tees, so next time the calculator is a pick from a list.

The expected score is the score your handicap says you shoot when you play to
it. A handicap is built from your better rounds, so most days come in a few
strokes higher. The maths, with worked examples, is in **[METHOD.md](METHOD.md)**;
what is next is in **[ROADMAP.md](ROADMAP.md)**.

## Quick start

Needs Docker, Python 3.11+ and Node. Once, after cloning:

```bash
make setup      # virtualenv, backend deps, frontend deps
make start      # Postgres up, migrations applied
```

Then two terminals, both left running:

```bash
make api        # backend  -> http://127.0.0.1:8000   (/docs for the API)
make web        # frontend -> http://localhost:5173
```

Open <http://localhost:5173>. The calculator works straight away; save a
course on the Courses tab to have it fill the numbers in for you.

`make` on its own lists every target. Nothing is hidden — each one runs the
same commands the sections below explain, and `make -n <target>` prints what it
would do without doing it. What the Makefile really provides is the *order*,
which is the part that was easy to get wrong.

Day to day:

```bash
make test       # the test suite
make migrate    # after pulling a change to the models
make backup     # snapshot the database before anything risky
make stop       # stop Postgres, keeping the data
```

## Layout

```
Makefile                every command you need; `make` lists them
METHOD.md               how the numbers are worked out
ROADMAP.md              what is next, and what is out of scope
backend/
  golf/handicap.py      the maths (framework-free, no I/O)
  api/main.py           the app object, health checks, error handling
  api/routers/          calculator (no database) and courses
  api/schemas.py        request/response models
  db/models.py          the tables: courses, tees
  tests/
frontend/
  src/main.jsx          route table
  src/App.jsx           the shell: current route plus navigation
  src/routes/           one file per tab — Calculator, Courses
  src/styles/tokens.css every colour, size and space, in one place
  src/api.js            the only module that talks to the backend
```

`api` imports `golf`; `golf` imports nothing from `api`. The maths stays testable
without a web server.

## Setup, the long way

`make setup` runs exactly this, and is what you should use. It is spelled out
here because the pieces are worth recognising:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

cd ../frontend
npm install
```

`pip install -e .` is an *editable* install: it points Python at this source
directory rather than copying files, so `import golf` works from anywhere in the
project and your edits take effect without reinstalling.

The `make` targets call `backend/.venv/bin/...` directly, so you never have to
activate anything. Forgetting to activate a virtualenv is the most common way
this goes wrong, and it fails confusingly — the commands exist, they just belong
to a different Python.

## Running the tests

```bash
make test          # or, from backend/: pytest -v
```

`-v` names each case, so the suite reads as a spec.

Tests use their own `<name>_test` database, created automatically, so a test run
never touches data you have entered while using the app. Database tests skip
with an explanatory message when Postgres is not running.

## The database

```bash
docker compose up -d      # start Postgres 16 on :5432
docker compose down       # stop it, keeping the data
docker compose down -v    # stop it and DELETE the data — see Backups below
```

The app finds it through `DATABASE_URL`, which defaults to the compose setup, so
nothing needs configuring to get started. To point somewhere else — a local
install, or a hosted Supabase/Neon database — copy `backend/.env.example` to
`backend/.env` and change it there.

Confirm it is reachable with `curl localhost:8000/health/db` once the API is
running, or just run the tests: the database tests skip with an explanatory
message when Postgres is not up, rather than failing.

Create or update the tables with:

```bash
cd backend && alembic upgrade head
```

Alembic replays an ordered list of schema changes and records which one the
database is at, so it can bring an existing database forward **without
destroying the rows in it** — which `create_all` cannot, because it only ever
creates and silently ignores a table that is already there.

If the database already has tables but Alembic has never run against it — a
database built before migrations existed — tell Alembic where it stands before
upgrading, or it will try to create tables that are already there:

```bash
alembic stamp head    # once, on a pre-existing database only
```

After changing anything in `db/models.py`:

```bash
alembic revision --autogenerate -m "what changed"   # writes a migration
alembic upgrade head                                # applies it
```

Read what autogenerate writes before committing it. It is reliable for columns,
types and indexes, and blind to intent — a renamed column is emitted as a drop
plus an add, which would throw the data away. `tests/test_migrations.py` fails
if the models and the migrations ever disagree.

## Running the API

```bash
cd backend
uvicorn api.main:app --reload
```

Then open <http://127.0.0.1:8000/docs> — FastAPI generates an interactive page
from the type hints where you can fire real requests at the endpoints.

| Method | Route                          | Does                                                     |
| ------ | ------------------------------ | -------------------------------------------------------- |
| GET    | `/health`                      | Liveness check — deliberately does not touch the database |
| GET    | `/health/db`                   | Readiness check — can the app reach Postgres?             |
| POST   | `/expected-score`              | The calculator. Needs no database                         |
| GET    | `/courses`                     | Saved courses with their tees                             |
| POST   | `/courses`                     | Save a course and its tees together                       |
| DELETE | `/courses/{id}`                | Remove a course and its tees                              |
| POST   | `/courses/{id}/tees`           | Add tees to a saved course                                |
| PATCH  | `/courses/{id}/tees/{tee_id}`  | Correct a tee — send only what changes                    |
| DELETE | `/courses/{id}/tees/{tee_id}`  | Remove a tee (not the last one; remove the course)        |

The calculator takes numbers, not a saved tee, so it answers for any tee:

```bash
curl -X POST http://127.0.0.1:8000/expected-score \
  -H 'Content-Type: application/json' \
  -d '{"handicap_index": 14.3, "course_rating": 69.8, "slope_rating": 125, "par": 72}'

# {"expected_score":85.6,"course_handicap":14,"expected_to_par":13.6}
```

`par` is optional; leave it out and `course_handicap` and `expected_to_par` come
back null. A plus handicap is sent as a negative number: +2.1 is `-2.1`.

## Running the frontend

The frontend needs the API running, so start that first (above), then in a
second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>.

The backend URL defaults to `http://127.0.0.1:8000`. To point somewhere else,
copy `.env.example` to `.env` and set `VITE_API_URL` — that's the hook a
deploy uses to aim the frontend at the deployed backend.

## Backups

Your saved courses live in one Docker volume on one machine, and
`docker compose down -v` is one character away from `docker compose down`.

Take a snapshot before anything that touches the database:

```bash
docker compose exec -T db pg_dump -U golf golf > backup-$(date +%F).sql
```

**Then look at the file.** A dump of a database that was not running still
exits successfully and still creates a file — a few kilobytes of nothing. That
is the standard way a backup turns out to be worthless:

```bash
wc -l backup-*.sql        # a real one is hundreds of lines
```

To restore, into an **empty** database. A plain dump contains `CREATE TABLE`
statements, so restoring over existing tables fails part-way and leaves a mess:

```bash
docker compose down -v && docker compose up -d --wait
docker compose exec -T db psql -U golf -d golf < backup-2026-08-27.sql
```

`--wait` matters: `up -d` returns as soon as the container starts, which is
several seconds before Postgres accepts connections, and a restore fired into
that gap fails with "connection refused". The healthcheck in
`docker-compose.yml` is what `--wait` waits for.

The dump carries the `alembic_version` row with it, so a restored database
knows which migration it is on and `alembic upgrade head` works immediately.
Nothing needs stamping.

Why `pg_dump` and not something in this repo: it is complete, it is exact, and
it needs no maintenance. A hand-written exporter would be a partial
reimplementation of it that has to be updated with every migration.

Once deployed, the hosting provider takes automated backups and this stops being
a single-machine problem.

## Using the maths directly

```python
from golf import course_handicap, expected_score

expected_score(14.3, 125, 69.8)        # 85.6  -- index, slope, rating
course_handicap(14.3, 125, 69.8, 72)   # 14    -- ... and par
expected_score(-2.1, 130, 71.5)        # 69.1  -- a +2.1 handicap
```
