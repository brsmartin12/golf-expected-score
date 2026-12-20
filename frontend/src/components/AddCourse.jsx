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
import { addCourse, addTee } from "../savedCourses.js";

const EMPTY = { name: "", city: "", state: "", ...EMPTY_TEE };

export default function AddCourse({ courses, change, onSaved, onCancel }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  // "new"  a course and its first tee
  // "tee"  another tee at a course already saved
  const [mode, setMode] = useState("new");
  const [courseId, setCourseId] = useState("");

  const addingTee = mode === "tee";

  function edit(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function submit(event) {
    event.preventDefault();
    setError(null);

    const tee = teeFromForm(form);

    try {
      const saved = addingTee
        ? change((list) => addTee(list, courseId, tee))
        : change((list) =>
            addCourse(list, { name: form.name, city: form.city, state: form.state, tee }),
          );
      setForm(EMPTY);
      onSaved(saved.course, saved.tee.id);
    } catch (saveError) {
      setError(saveError.message);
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
                   value={form.name} onChange={edit} />
          </label>

          <div className="field-row">
            <label className="field">
              <span className="field__label">City</span>
              <input name="city" maxLength={80} placeholder="Austin" value={form.city} onChange={edit} />
            </label>
            <label className="field field--narrow">
              <span className="field__label">State</span>
              <input name="state" maxLength={40} placeholder="TX" value={form.state} onChange={edit} />
            </label>
          </div>
        </>
      )}

      <TeeFields form={form} onChange={edit} />

      <p className="field__hint">
        Rating and slope are on the scorecard, or at ncrdb.usga.org.
      </p>

      {error && <p className="notice notice--bad" role="alert">{error}</p>}

      <button className="button" type="submit" disabled={addingTee && courseId === ""}>
        {addingTee ? "Save tee" : "Save course"}
      </button>

      {onCancel && (
        <button className="link-button" type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}
