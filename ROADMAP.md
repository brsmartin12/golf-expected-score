# Roadmap

## What this app is

An expected-score calculator. Give it a Handicap Index and a tee's Course
Rating and Slope, and it says what that handicap should shoot there, plus the
Course Handicap. Any rating, slope and handicap can be typed in; the tees you
play can be saved so the calculator becomes a pick from a list.

It is a static page: no server, no database, no accounts. The maths runs in the
browser, and saved courses live in each person's own browser. That is what lets
it be shared with friends for free without anyone seeing anyone else's courses.

## Decisions, and why

- **Saved courses are per device.** A shared server-side list meant everyone saw
  everyone's courses, with nothing to stop a bad entry. Per-device storage
  removes both problems and the server with them. The cost: courses do not
  follow you to a new phone, and clearing browser data deletes them. The
  Courses tab says so.
- **Add to Home Screen, because of iPhone Safari.** Safari deletes a site's
  stored data after 7 days without a visit, unless the site was added to the
  Home Screen. The web app manifest makes that work properly, and the Courses
  tab explains how.
- **No import/export.** Considered as a backup for saved courses and declined:
  more than a calculator needs.
- **The round log and stat book are a separate project.** Everything that
  existed only for them was removed. It is in the git history before the
  rescope if it is ever wanted.

## What is next

### Host it

Any static host works. On Vercel: import the repo, set the **Root Directory** to
`frontend`, and deploy. `frontend/vercel.json` sends every path to
`index.html`, so refreshing on `/courses` works. Netlify and Cloudflare Pages
need the same rewrite in their own format.

Hosting changes the site's address, and saved courses belong to an address:
anything saved on `localhost` stays there.

### Possible additions, if they earn it

- **Handicap allowance** — 95% for individual stroke play, 85% for four-ball.
- **Nine-hole expected score** — needs the tee's nine-hole rating and slope,
  and the WHS halves the index.
- **Works offline** — a service worker that caches the page, so it opens at a
  course with no signal. The calculator already needs no network once loaded.
- **Rating lookup** — filling a tee's rating and slope from the USGA's course
  rating database instead of typing them.

## Out of scope

Logging rounds, tracking scores over time, accounts, and syncing between
devices.
