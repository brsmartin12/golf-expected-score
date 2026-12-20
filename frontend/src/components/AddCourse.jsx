/**
 * Saving a new course with its first tee, or adding another tee to a course
 * that is already saved.
 *
 * Two modes on one form, because they collect overlapping fields. The second
 * is not a nicety: a course is unique on name and location, so without it the
 * second set of tees you play at a course could never be saved.
 *
 * Slope and rating are typed here ONCE per tee and never again. That is the
 * whole point of saving courses: afterwards, the calculator is a pick from a
 * list.
 */
import { useState } from "react";

import TeeFields, { EMPTY_TEE, teeFromForm } from "./TeeFields.jsx";
import { addTees, createCourse } from "../api.js";

const EMPTY = { name: "", city: "", state: "", ...EMPTY_TEE };

export default function AddCourse({ courses = [], onSaved, onCancel }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  // "new"  a course and its first tee
  // "tee"  another tee at a course already saved
  const [mode, setMode] = useState("new");
  const [courseId, setCourseId] = useState("");

  const addingTee = mode === "tee";

  function change(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError(null);
    setIsSaving(true);

    const tee = teeFromForm(form);

    try {
      const course = addingTee
        ? await addTees(Number(courseId), [tee])
        : await createCourse({ name: form.name, city: form.city, state: form.state, tee });

      // Hand back the tee that was just created, so the caller can select it.
      // Matched by name rather than by position: adding a tee returns the
      // whole course.
      const saved = course.tees.find((t) => t.name === tee.name) ?? course.tees[0];

      setForm(EMPTY);
      onSaved(course, saved?.id);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      {courses.length > 0 && (
        <fieldset className="choice">
          <legend className="field__label">Adding</legend>
          <div className="choice__options">
            {[
              { value: "new", label: "New course" },
              { value: "tee", label: "Tee at a saved course" },
            ].map((option) => (
              <label key={option.value} className="choice__option">
                <input
                  type="radio"
                  name="mode"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={(event) => {
                    setMode(event.target.value);
                    setError(null);
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {addingTee ? (
        <label className="field">
          <span className="field__label">Course</span>
          <select required value={courseId} onChange={(event) => setCourseId(event.target.value)}>
            <option value="">Pick a course&hellip;</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name}
                {course.tees.length > 0 && ` — has ${course.tees.map((t) => t.name).join(", ")}`}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="field">
            <span className="field__label">Course name</span>
            <input name="name" required maxLength={120} placeholder="Pine Hills"
                   value={form.name} onChange={change} />
          </label>

          <div className="field-row">
            <label className="field">
              <span className="field__label">City</span>
              <input name="city" maxLength={80} placeholder="Austin" value={form.city} onChange={change} />
            </label>
            <label className="field field--narrow">
              <span className="field__label">State</span>
              <input name="state" maxLength={40} placeholder="TX" value={form.state} onChange={change} />
            </label>
          </div>
        </>
      )}

      <TeeFields form={form} onChange={change} />

      <p className="field__hint">
        Rating and slope are on the scorecard, or at ncrdb.usga.org.
      </p>

      {error && <p className="notice notice--bad" role="alert">{error}</p>}

      <button className="button" type="submit" disabled={isSaving || (addingTee && courseId === "")}>
        {isSaving ? "Saving…" : addingTee ? "Save tee" : "Save course"}
      </button>

      {onCancel && (
        <button className="link-button" type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}
