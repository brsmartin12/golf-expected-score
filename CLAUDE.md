# Golf Expected Score

## What this project is
An expected-score calculator. A golfer enters a Handicap Index and a tee's
Course Rating and Slope, and the app says what that handicap should shoot from
those tees, along with the Course Handicap.

Core formulas (USGA / World Handicap System):
- Expected Score  = Course Rating + Handicap Index × Slope / 113
- Course Handicap = Handicap Index × Slope / 113 + (Course Rating − Par)

They are one calculation rounded two ways: the expected score to one decimal,
the Course Handicap to a whole stroke. The input limits live in
`frontend/src/golf.js`.

**Scope, settled.** The calculator, plus saving the courses and tees you play so
they can be picked from a list. The calculator must still accept *any* rating,
slope and handicap typed by hand — a saved tee is a convenience for filling the
inputs in, never a requirement. Round logging, score history and the stat book
moved to a separate project; they were removed here on purpose and should not
creep back. Import/export of saved courses was considered and declined.

**A static page, no server.** The maths runs in the browser and saved courses
live in each browser's localStorage, per device. That is what lets friends share
one hosted page without seeing each other's courses, and it hosts for free.
Don't add a backend, a database or accounts without a reason that outweighs
that.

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
- **Frontend only:** React, built with Vite, routed with React Router
- **Storage:** the browser's localStorage, one list per device
- **Hosting:** Vercel, with Root Directory `frontend`, at
  https://golf-expected-score.vercel.app/
- **Testing:** Vitest for the maths and the saved-course logic (`npm test`)

## Status
Finished and hosted. `README.md` and this file are the only docs, on purpose;
don't add more without being asked.

## Conventions
- **The maths stays in `golf.js`, free of React and browser APIs**, so it can
  be tested on its own. Tests are written against values worked out by hand,
  not generated from the code. New calculations get a test first.
- **Changes to saved courses go through the pure functions in
  `savedCourses.js`**: they take the list and return a new one, and throw an
  Error whose message is shown on screen. Components never write to
  localStorage directly.
- **The saved data carries a version number.** If its shape ever changes,
  bump `VERSION` and convert old data on load; never silently misread what is
  already on someone's phone.
- **Plus handicaps are negative numbers** below the UI: "+2.1" is computed as
  −2.1. Only the screen shows the plus sign.
- **Golf rounds halves away from zero.** Use `roundHalfUp` in `golf.js`, never
  `Math.round`, which rounds −1.5 to −1, or `toFixed`, which trips on float
  error.
- **No 0.96 multiplier.** The WHS removed it in 2020.
- **Compute, don't store, what can be derived.** The expected score is
  worked out on every render from the inputs, never kept in state.
- **Under par reads negative.** A minus sign already means "under par" to a
  golfer, so to-par figures display that way. A Course Handicap is the
  exception golf itself makes: a plus handicap is written "+2".
- **The phone layout is the default; desktop is one media query.** The
  calculator gets used at the course, so every screen is written mobile-first
  and `@media (min-width: 48rem)` in `index.css` adapts it.
- **Saved data belongs to an address.** localStorage is per origin (scheme,
  host and port), which is why the dev server's port is pinned in
  `vite.config.js`, and why changing the hosted address would lose everyone's
  saved courses.
- **Never fake a font weight.** `font-synthesis: style` on `body` is load-
  bearing. Archivo Black is a single face declared at weight 400, so a request
  for 900 made the browser smear it wider and the big number's digits ran
  together.
- Prefer explicit, readable code over clever one-liners; this is a learning
  project.
- Update this file when a decision changes so future sessions stay
  consistent.
