# Golf Expected Score

What should I shoot from these tees? Enter your Handicap Index and the tee's
Course Rating and Slope, and the app gives you your expected score and your
Course Handicap.

**Use it here: https://golf-expected-score.vercel.app/**

    Expected Score  = Course Rating + Handicap Index × Slope / 113
    Course Handicap = Handicap Index × Slope / 113 + (Course Rating − Par)

"Expected" is what you shoot when you play to your handicap. A handicap is built
from your better rounds, so most days come in a few strokes higher.

Courses you save stay in that browser on that device. iPhone Safari deletes them
after 7 days without a visit unless you add the app to your Home Screen
(Share → Add to Home Screen).

## Run it locally

Needs Node.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm test
```

It is a static page with no server, hosted on Vercel with **Root Directory** set
to `frontend`.
