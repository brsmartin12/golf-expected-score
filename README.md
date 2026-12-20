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
decisions and what is next are in **[ROADMAP.md](ROADMAP.md)**.

## How it is built

A single static page. There is no server and no database: the maths runs in
the browser, and saved courses are kept in the browser's own storage
(localStorage) on each device. Friends using the same hosted page each have
their own list and never see anyone else's.

The catch is that saved courses stay with one browser on one device. Clearing
browser data deletes them, and iPhone Safari deletes them after 7 days without
a visit **unless the app is added to the Home Screen** (Share → Add to Home
Screen). The Courses tab says this, and the page carries a web app manifest so
it opens like an app from there.

## Quick start

Needs Node.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm test         # the maths and saved-course tests
npm run build    # a static site in frontend/dist
```

## Layout

```
METHOD.md                 how the numbers are worked out
ROADMAP.md                decisions, what is next, what is out of scope
frontend/
  index.html              the one page, plus the Home Screen tags
  public/                 manifest.webmanifest and the app icons
  vercel.json             sends every path to index.html when hosted
  src/golf.js             the maths (no React, no browser APIs)
  src/savedCourses.js     load, save and change saved courses
  src/*.test.js           Vitest tests for both
  src/routes/             one file per tab — Calculator, Courses
  src/components/         AddCourse, TeeFields, DeviceNote, Nav
  src/styles/tokens.css   every colour, size and space, in one place
```

## Hosting

Any static host will do, and the free tiers are plenty. On Vercel, import the
repository, set **Root Directory** to `frontend`, and deploy; the build command
and output folder are detected. `vercel.json` makes a refresh on `/courses` load
the app instead of a 404.

Saved courses belong to the address they were saved on, so anything saved
while running locally stays on `localhost`.

## Using the maths directly

```js
import { courseHandicap, expectedScore } from "./src/golf.js";

expectedScore(14.3, 125, 69.8);        // 85.6  -- index, slope, rating
courseHandicap(14.3, 125, 69.8, 72);   // 14    -- ... and par
expectedScore(-2.1, 130, 71.5);        // 69.1  -- a +2.1 handicap
```
