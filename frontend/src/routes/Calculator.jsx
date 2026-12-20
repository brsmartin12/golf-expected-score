/**
 * The calculator: what should I shoot from these tees?
 *
 * Pick a saved tee and its rating, slope and par fill themselves in; or type
 * any rating and slope by hand. Either way the numbers are what is sent — the
 * backend never needs to know whether they came from a saved tee.
 *
 * How the answer stays current
 * ----------------------------
 * There is no Calculate button. A `useEffect` watches the inputs, and whenever
 * they change and all make sense, it asks the API again. useEffect is React's
 * hook for "do something outside rendering after the screen updates" — a
 * network request is the classic case. Its cleanup function (the one it
 * returns) runs before the next request starts, and flips `cancelled`, so an
 * answer for inputs that have since changed is thrown away rather than shown
 * over a newer one.
 *
 * The handicap is remembered between visits with localStorage — a small
 * key/value store the browser keeps per site. A handicap changes at most once
 * a day, so typing it every time would be pure friction.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { calculateExpectedScore, fetchCourses } from "../api.js";

// Mirrors MIN_/MAX_HANDICAP_INDEX and MIN_/MAX_SLOPE in golf/handicap.py. The
// backend still enforces them; these only decide whether a request is worth
// sending yet, so half-typed input does not flash an error.
const HANDICAP_MIN = -10;
const HANDICAP_MAX = 54;
const SLOPE_MIN = 55;
const SLOPE_MAX = 155;

const STORAGE_KEY = "golf.calculator";

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {}; // private browsing, or something unparseable: start fresh
  }
}

/**
 * The handicap as typed -> the signed number the API wants, or null.
 *
 * A plus handicap is better than scratch and is sent as a negative number.
 * Phone number pads have no "+" key, so the checkbox is the main way to say
 * so; a typed "+2.1" works too, for anyone on a keyboard.
 */
function parseHandicap(text, isPlus) {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const typedPlus = trimmed.startsWith("+");
  const value = Number(typedPlus ? trimmed.slice(1) : trimmed);
  if (!Number.isFinite(value)) return null;
  return typedPlus || isPlus ? -Math.abs(value) : value;
}

/** 12.4 -> "+12.4", -1.5 -> "−1.5", 0 -> "E". Golf's to-par convention. */
function toPar(value) {
  if (value === 0) return "E";
  return value > 0 ? `+${value.toFixed(1)}` : `−${Math.abs(value).toFixed(1)}`;
}

/** A course handicap reads the other way: a plus handicap is written "+2". */
function strokes(value) {
  return value < 0 ? `+${Math.abs(value)}` : String(value);
}

export default function Calculator() {
  // A function passed to useState runs only on the first render, so storage is
  // read once rather than on every keystroke.
  const [saved] = useState(loadSaved);

  const [courses, setCourses] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [handicap, setHandicap] = useState(saved.handicap ?? "");
  const [isPlus, setIsPlus] = useState(saved.isPlus ?? false);
  // "" means "typed by hand"; otherwise the id of the saved tee in use.
  const [teeId, setTeeId] = useState("");
  const [courseRating, setCourseRating] = useState("");
  const [slopeRating, setSlopeRating] = useState("");
  const [par, setPar] = useState("");

  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // One flat list of tees: picking a tee is one control instead of two
  // dependent ones, which is a lot less fiddly with a thumb.
  const tees = (courses ?? []).flatMap((course) =>
    course.tees.map((tee) => ({ ...tee, label: `${course.name} · ${tee.name}` })),
  );

  useEffect(() => {
    let cancelled = false;
    fetchCourses()
      .then((data) => {
        if (cancelled) return;
        setCourses(data);
        // Come back to the tee used last time, if it still exists.
        const all = data.flatMap((c) => c.tees);
        const last = all.find((t) => t.id === saved.teeId);
        if (last) pickTee(last);
      })
      .catch((e) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
    };
    // Runs once, on first render. `saved` is read only for its starting value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pickTee(tee) {
    setTeeId(String(tee.id));
    setCourseRating(String(tee.course_rating));
    setSlopeRating(String(tee.slope_rating));
    setPar(String(tee.par));
  }

  function handleTeeChange(event) {
    const id = event.target.value;
    const tee = tees.find((t) => String(t.id) === id);
    if (tee) {
      pickTee(tee);
    } else {
      setTeeId("");
    }
  }

  // Editing a number by hand means it is no longer that saved tee, so the
  // picker says so rather than claiming numbers it no longer shows.
  function editNumber(setter) {
    return (event) => {
      setter(event.target.value);
      setTeeId("");
    };
  }

  const handicapIndex = parseHandicap(handicap, isPlus);
  const rating = Number(courseRating);
  const slope = Number(slopeRating);
  const parValue = par.trim() === "" ? null : Number(par);

  const ready =
    handicapIndex !== null &&
    handicapIndex >= HANDICAP_MIN &&
    handicapIndex <= HANDICAP_MAX &&
    courseRating !== "" &&
    rating > 0 &&
    slope >= SLOPE_MIN &&
    slope <= SLOPE_MAX &&
    (parValue === null || parValue > 0);

  // Remember the handicap and tee for next time.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ handicap, isPlus, teeId: teeId === "" ? null : Number(teeId) }),
      );
    } catch {
      // Storage full or disabled: remembering is a convenience, not a feature.
    }
  }, [handicap, isPlus, teeId]);

  // Recalculate whenever the inputs change. See the note at the top of the file.
  useEffect(() => {
    if (!ready) {
      setResult(null);
      setError(null);
      return undefined;
    }

    let cancelled = false;
    setIsLoading(true);
    calculateExpectedScore({
      handicapIndex,
      courseRating: rating,
      slopeRating: slope,
      par: parValue,
    })
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setError(null);
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setIsLoading(false));

    return () => {
      cancelled = true;
    };
  }, [ready, handicapIndex, rating, slope, parValue]);

  const handicapOutOfRange =
    handicapIndex !== null && (handicapIndex < HANDICAP_MIN || handicapIndex > HANDICAP_MAX);
  const slopeOutOfRange = slopeRating !== "" && (slope < SLOPE_MIN || slope > SLOPE_MAX);
  const chosen = tees.find((t) => String(t.id) === teeId);

  return (
    <>
      <header className="page__header">
        <h1 className="page__title">Expected score</h1>
        <p className="page__sub">What your handicap says you should shoot here.</p>
      </header>

      {loadError && (
        <p className="notice notice--bad" role="alert">
          Saved courses could not be loaded: {loadError} You can still type a
          rating and slope by hand.
        </p>
      )}

      <form className="card form" onSubmit={(event) => event.preventDefault()}>
        <div className="field-row field-row--inline">
          <label className="field">
            <span className="field__label">Handicap index</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="14.2"
              value={handicap}
              onChange={(event) => setHandicap(event.target.value)}
            />
          </label>
          <fieldset className="choice field--narrow">
            <legend className="field__label">Plus hcp</legend>
            <div className="choice__options">
              <label className="choice__option">
                <input
                  type="checkbox"
                  checked={isPlus}
                  onChange={(event) => setIsPlus(event.target.checked)}
                />
                <span>+</span>
              </label>
            </div>
          </fieldset>
        </div>
        {handicapOutOfRange && (
          <p className="field__hint">
            A Handicap Index runs from +{Math.abs(HANDICAP_MIN)} to {HANDICAP_MAX}.
          </p>
        )}

        <label className="field">
          <span className="field__label">Tees</span>
          <select value={teeId} onChange={handleTeeChange}>
            <option value="">
              {courses === null && !loadError ? "Loading saved courses…" : "Typed in by hand"}
            </option>
            {tees.map((tee) => (
              <option key={tee.id} value={tee.id}>
                {tee.label}
              </option>
            ))}
          </select>
          {courses !== null && tees.length === 0 && (
            <span className="field__hint">
              No saved courses yet. <Link to="/courses">Save the ones you play</Link>{" "}
              and they fill these in for you.
            </span>
          )}
        </label>

        <div className="field-row field-row--inline">
          <label className="field">
            <span className="field__label">Rating</span>
            <input type="number" inputMode="decimal" step="0.1" min="0.1" max="90"
                   placeholder="71.5" value={courseRating} onChange={editNumber(setCourseRating)} />
          </label>
          <label className="field">
            <span className="field__label">Slope</span>
            <input type="number" inputMode="numeric" min={SLOPE_MIN} max={SLOPE_MAX}
                   placeholder="130" value={slopeRating} onChange={editNumber(setSlopeRating)} />
          </label>
          <label className="field">
            <span className="field__label">Par</span>
            <input type="number" inputMode="numeric" min="1" max="100"
                   placeholder="72" value={par} onChange={editNumber(setPar)} />
          </label>
        </div>
        <p className="field__hint">
          {slopeOutOfRange
            ? `Slope runs from ${SLOPE_MIN} to ${SLOPE_MAX}; 113 is average.`
            : "Par is optional. It is only needed for the course handicap."}
        </p>

        {error && <p className="notice notice--bad" role="alert">{error}</p>}
      </form>

      {result && (
        <section className={`result${isLoading ? " result--stale" : ""}`} aria-live="polite">
          <p className="result__where">
            {chosen ? chosen.label : `Rating ${courseRating} / Slope ${slopeRating}`}
          </p>
          <p className="result__headline">{result.expected_score.toFixed(1)}</p>
          <p className="result__label">expected score</p>
          <p className="result__says">
            The score your handicap says you shoot when you play to it. A
            handicap is built from your better rounds, so most days come in a
            few strokes higher.
          </p>

          {result.course_handicap !== null && (
            <dl className="result__stats">
              <div>
                <dt>Course handicap</dt>
                <dd>{strokes(result.course_handicap)}</dd>
              </div>
              <div>
                <dt>To par</dt>
                <dd>{toPar(result.expected_to_par)}</dd>
              </div>
            </dl>
          )}
        </section>
      )}
    </>
  );
}
