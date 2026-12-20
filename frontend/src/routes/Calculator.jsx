/**
 * The calculator: what should I shoot from these tees?
 *
 * Pick a saved tee and its rating, slope and par fill themselves in; or type
 * any rating and slope by hand. Either way, the numbers in the boxes are what
 * gets calculated.
 *
 * How the answer stays current
 * ----------------------------
 * There is no Calculate button and no stored result. The answer is worked out
 * during every render from the current inputs -- React re-renders whenever
 * state changes, so typing a digit re-renders, and the number below updates.
 * Anything that can be computed from state should be computed, not kept in
 * state of its own, or the two can fall out of step.
 *
 * The handicap is remembered between visits with localStorage, the browser's
 * small per-site key/value store. A handicap changes at most once a day, so
 * typing it every time would be pure friction.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  MAX_HANDICAP_INDEX as HANDICAP_MAX,
  MAX_SLOPE as SLOPE_MAX,
  MIN_HANDICAP_INDEX as HANDICAP_MIN,
  MIN_SLOPE as SLOPE_MIN,
  courseHandicap,
  expectedScore,
  roundHalfUp,
} from "../golf.js";
import { useSavedCourses } from "../hooks/useSavedCourses.js";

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

  const { courses } = useSavedCourses();

  const [handicap, setHandicap] = useState(saved.handicap ?? "");
  const [isPlus, setIsPlus] = useState(saved.isPlus ?? false);
  // One flat list of tees: picking a tee is one control instead of two
  // dependent ones, which is a lot less fiddly with a thumb.
  const tees = courses.flatMap((course) =>
    course.tees.map((tee) => ({ ...tee, label: `${course.name} · ${tee.name}` })),
  );

  // Start on the tee used last time, if it is still saved.
  const lastTee = tees.find((t) => t.id === saved.teeId);

  // "" means "typed by hand"; otherwise the id of the saved tee in use.
  const [teeId, setTeeId] = useState(lastTee ? lastTee.id : "");
  const [courseRating, setCourseRating] = useState(lastTee ? String(lastTee.courseRating) : "");
  const [slopeRating, setSlopeRating] = useState(lastTee ? String(lastTee.slopeRating) : "");
  const [par, setPar] = useState(lastTee ? String(lastTee.par) : "");

  function pickTee(tee) {
    setTeeId(tee.id);
    setCourseRating(String(tee.courseRating));
    setSlopeRating(String(tee.slopeRating));
    setPar(String(tee.par));
  }

  function handleTeeChange(event) {
    const id = event.target.value;
    const tee = tees.find((t) => t.id === id);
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

  // The whole calculation, in two lines. See golf.js.
  const result = ready
    ? {
        expectedScore: expectedScore(handicapIndex, slope, rating),
        courseHandicap: parValue === null ? null : courseHandicap(handicapIndex, slope, rating, parValue),
      }
    : null;

  // Remember the handicap and tee for next time.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ handicap, isPlus, teeId: teeId === "" ? null : teeId }),
      );
    } catch {
      // Storage full or disabled: remembering is a convenience, not a feature.
    }
  }, [handicap, isPlus, teeId]);

  const handicapOutOfRange =
    handicapIndex !== null && (handicapIndex < HANDICAP_MIN || handicapIndex > HANDICAP_MAX);
  const slopeOutOfRange = slopeRating !== "" && (slope < SLOPE_MIN || slope > SLOPE_MAX);
  const chosen = tees.find((t) => t.id === teeId);

  return (
    <>
      <header className="page__header">
        <h1 className="page__title">Expected score</h1>
        <p className="page__sub">What your handicap says you should shoot here.</p>
      </header>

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
              Typed in by hand
            </option>
            {tees.map((tee) => (
              <option key={tee.id} value={tee.id}>
                {tee.label}
              </option>
            ))}
          </select>
          {tees.length === 0 && (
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

      </form>

      {result && (
        <section className="result" aria-live="polite">
          <p className="result__where">
            {chosen ? chosen.label : `Rating ${courseRating} / Slope ${slopeRating}`}
          </p>
          <p className="result__headline">{result.expectedScore.toFixed(1)}</p>
          <p className="result__label">expected score</p>
          <p className="result__says">
            The score your handicap says you shoot when you play to it. A
            handicap is built from your better rounds, so most days come in a
            few strokes higher.
          </p>

          {result.courseHandicap !== null && (
            <dl className="result__stats">
              <div>
                <dt>Course handicap</dt>
                <dd>{strokes(result.courseHandicap)}</dd>
              </div>
              <div>
                <dt>To par</dt>
                <dd>{toPar(roundHalfUp(result.expectedScore - parValue, 1))}</dd>
              </div>
            </dl>
          )}
        </section>
      )}
    </>
  );
}
