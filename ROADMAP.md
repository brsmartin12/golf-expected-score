# Roadmap

## What this app is

An expected-score calculator. Give it a Handicap Index and a tee's Course
Rating and Slope, and it says what that handicap should shoot there, plus the
Course Handicap. The tees you play can be saved so the calculator is a pick from
a list, but any rating, any slope and any handicap can always be typed in.

That is the whole scope. The app used to grow toward a round log with a
personal stat book on top; that idea moved to its own project, and everything
that existed only for it (rounds, users, the typical/potential quantiles,
nine-hole grading, groups) was removed here. If any of it is wanted again, it
is in the git history before the rescope.

## What is done

- `golf/handicap.py`: expected score and Course Handicap, tested against
  hand-worked values. See `METHOD.md`.
- `POST /expected-score`: the calculator over HTTP. Needs no database.
- `/courses`: save courses with their tees; add, correct and remove tees;
  remove courses.
- A two-tab React app: **Calculator** and **Courses**. The handicap and the
  last tee used are remembered in the browser between visits.

## What is next

### Deploy it

The calculator is most useful on a phone at the course, so it has to run
somewhere other than a laptop. Two things block a first deploy:

1. **CORS origins are hardcoded** to localhost in `api/main.py`. They need to
   come from an environment variable so the deployed frontend's URL can be
   allowed.
2. **Nothing runs migrations on deploy.** The start command should run
   `alembic upgrade head` before starting uvicorn.

Then: backend and Postgres on a managed platform (Railway or Render), the
frontend as static files (Vercel), and `VITE_API_URL` pointed at the backend.
The frontend needs no container; it builds to plain HTML, CSS and JS.

**Deploy privately first.** There is no auth, and saved courses are shared by
everyone who can reach the API — anyone could edit or delete a tee. That is fine
for one golfer, or a few friends who trust each other, and not for a public URL.

**Once deployed, migrations must survive a rolling deploy.** A deploy starts the
new container before stopping the old one, so for a few seconds both versions
run against the same schema. Destructive changes then take two deploys:
*expand* (add), ship the code that uses it, *contract* (remove) later.

### Possible additions, if they earn it

- **Handicap allowance** — 95% for individual stroke play, 85% for four-ball —
  for anyone using the Course Handicap in a competition.
- **Nine-hole expected score** — needs the tee's nine-hole rating and slope,
  and the WHS halves the index.
- **Per-user saved courses**, which is what auth would bring. Only worth doing
  if the app is shared with people who should not edit each other's tees.
- **Rating lookup** — filling a tee's rating and slope from the USGA's course
  rating database instead of typing them.

## Out of scope

Logging rounds, tracking scores over time, and anything computed from a
golfer's history. That is the stat book project, not this one.
