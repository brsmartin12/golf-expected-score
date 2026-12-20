# How the numbers are worked out

The app computes two numbers, and both come from one formula of the World
Handicap System (WHS). This file is the answer to "how is this worked out?" —
keep it current when a formula changes, since a stale one is worse than none.

## 1. Expected score

    Expected Score = Course Rating + Handicap Index × Slope / 113

Rounded to one decimal place, half away from zero.

**Course Rating** is what a scratch golfer is expected to shoot from this tee.
**Slope** says how much harder the tee plays for a higher-handicap golfer than
for scratch, relative to a "standard" course at 113. So `Handicap Index ×
Slope / 113` is the number of strokes this golfer needs on top of the scratch
score here, and adding it to the Course Rating gives a score.

Worked example: a 14.3 index on a tee rated 69.8 / 125

    14.3 × 125 / 113 = 15.82
    69.8 + 15.82     = 85.62  →  85.6

## 2. Course Handicap

    Course Handicap = Handicap Index × Slope / 113 + (Course Rating − Par)

Rounded to a whole number, half away from zero — so 10.5 becomes 11, not the 10
Python's built-in `round()` would give. Same example, par 72:

    15.82 + (69.8 − 72) = 13.62  →  14

It is the same calculation as the expected score with par subtracted, so
`par + Course Handicap` is always within half a stroke of the expected score.
They differ only in rounding: a Course Handicap is whole strokes because a
scorecard needs whole strokes; the expected score keeps a decimal because 84.6
says something 85 does not.

Par is optional in the calculator. Without it the expected score is still
defined, and only the Course Handicap and the to-par figure are left out.

## 3. What "expected" means

A Handicap Index is the average of a golfer's **best 8 of their last 20** Score
Differentials. It describes a good round, not an average one. So the expected
score is the score your handicap says you shoot *when you play to it*, and most
golfers' average round runs two to three strokes higher. That is how the system
is designed, not an error in the formula, and the result card says so in one
line rather than letting the number overclaim.

## 4. Inputs and their limits

| Input           | Range           | Why                                                |
| --------------- | --------------- | -------------------------------------------------- |
| Handicap Index  | −10.0 to 54.0   | 54.0 is the WHS maximum. Plus handicaps are negative: "+2.1" is −2.1. The best players sit near +8, so −10 is generous and still catches a typo. |
| Slope Rating    | 55 to 155       | The WHS range.                                     |
| Course Rating   | above 0         | Anything a scorecard prints.                       |
| Par             | above 0, optional | Only the Course Handicap needs it.               |

The limits live in `golf/handicap.py` and are imported by the API schemas and
the database constraints, so the layers cannot drift apart.

## 5. What is not here

- **No 0.96 multiplier.** The old USGA "bonus for excellence" was removed by the
  WHS in 2020 and should not come back.
- **No handicap allowance** (95% for stroke play, 85% for four-ball). The
  calculator shows a full Course Handicap. Adding an allowance is a small
  change if it is ever wanted.
- **No nine-hole calculation.** A nine is rated separately from the eighteen,
  and the WHS halves the index for it. Not in scope today.

## 6. Where each piece lives

| Piece                                   | File                        |
| --------------------------------------- | --------------------------- |
| `expected_score`, `course_handicap`     | `backend/golf/handicap.py`  |
| Tests against hand-worked values        | `backend/tests/test_handicap.py` |
| The HTTP endpoint                       | `backend/api/routers/calculator.py` |
