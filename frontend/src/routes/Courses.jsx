/**
 * The Courses tab: the tees you play, saved on this device so the calculator
 * can fill them in.
 *
 * Everything here is upkeep — add, correct, remove. Edits and deletes happen in
 * place on the row they belong to, rather than in a separate screen, so it is
 * always obvious which tee is being changed.
 */
import { useState } from "react";

import AddCourse from "../components/AddCourse.jsx";
import DeviceNote from "../components/DeviceNote.jsx";
import TeeFields, { formFromTee, teeFromForm } from "../components/TeeFields.jsx";
import { useSavedCourses } from "../hooks/useSavedCourses.js";
import { deleteTee, updateTee } from "../savedCourses.js";

function EditIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

/** One tee, as a row, an edit form, or a delete confirmation. */
function TeeRow({ course, tee, change }) {
  // "view" | "edit" | "confirm"
  const [mode, setMode] = useState("view");
  const [form, setForm] = useState(() => formFromTee(tee));
  const [error, setError] = useState(null);

  const isLastTee = course.tees.length === 1;

  function save(event) {
    event.preventDefault();
    try {
      change((list) => updateTee(list, course.id, tee.id, teeFromForm(form)));
      setError(null);
      setMode("view");
    } catch (e) {
      setError(e.message);
    }
  }

  function remove() {
    // Removing a course's last tee removes the course too; savedCourses.js
    // handles that, and the confirm below says so first.
    change((list) => deleteTee(list, course.id, tee.id));
  }

  if (mode === "edit") {
    return (
      <li>
        <form className="form" onSubmit={save}>
          <TeeFields
            form={form}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }))
            }
          />
          {error && <p className="notice notice--bad" role="alert">{error}</p>}
          <button className="button" type="submit">
            Save changes
          </button>
          <button
            className="link-button"
            type="button"
            onClick={() => {
              setForm(formFromTee(tee));
              setError(null);
              setMode("view");
            }}
          >
            Cancel
          </button>
        </form>
      </li>
    );
  }

  if (mode === "confirm") {
    return (
      <li className="confirm">
        <p className="confirm__ask">
          {isLastTee
            ? `${tee.name} is the only tee saved at ${course.name}, so this removes the course.`
            : `Remove the ${tee.name} tees?`}
        </p>
        <div className="confirm__answer">
          <button className="link-button" type="button" onClick={() => setMode("view")}>
            Keep
          </button>
          <button className="button button--danger" type="button" onClick={remove}>
            {isLastTee ? "Remove course" : "Remove tee"}
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="tee">
      <span className="tee__name">{tee.name}</span>
      <span className="tee__numbers">
        Par {tee.par} · {tee.courseRating.toFixed(1)} / {tee.slopeRating}
      </span>
      <button className="icon-button" type="button" aria-label={`Edit ${tee.name}`}
              onClick={() => setMode("edit")}>
        <EditIcon />
      </button>
      <button className="icon-button icon-button--danger" type="button"
              aria-label={`Remove ${tee.name}`} onClick={() => setMode("confirm")}>
        <DeleteIcon />
      </button>
    </li>
  );
}

export default function Courses() {
  const { courses, change, saveFailed } = useSavedCourses();
  const [isAdding, setIsAdding] = useState(false);

  return (
    <>
      <header className="page__header">
        <h1 className="page__title">Courses</h1>
        <p className="page__sub">Type a tee&rsquo;s rating and slope once, then pick it in the calculator.</p>
      </header>

      {saveFailed && (
        <p className="notice notice--bad" role="alert">
          This browser would not save that change, so it will be gone after a
          reload. Private browsing does this.
        </p>
      )}

      {isAdding ? (
        <AddCourse
          courses={courses}
          change={change}
          onSaved={() => setIsAdding(false)}
          onCancel={() => setIsAdding(false)}
        />
      ) : courses.length === 0 ? (
        <div className="card empty">
          <p className="empty__title">No courses yet</p>
          <p className="empty__body">
            Save the courses you play with each tee&rsquo;s rating and slope,
            and the calculator fills them in for you.
          </p>
          <button className="button" type="button" onClick={() => setIsAdding(true)}>
            Add a course
          </button>
        </div>
      ) : (
        <button className="button" type="button" onClick={() => setIsAdding(true)}>
          Add a course or tee
        </button>
      )}

      {courses.length > 0 && (
        <>
          <div className="rule">
            <span className="rule__label">Saved</span>
          </div>
          <ul className="courses">
            {courses.map((course) => (
              <li key={course.id} className="card">
                <div className="course__head">
                  <h2 className="course__name">
                    {course.name}
                    {(course.city || course.state) && (
                      <span className="course__where">
                        {" · "}
                        {[course.city, course.state].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </h2>
                </div>
                <ul className="tees">
                  {course.tees.map((tee) => (
                    // Keyed on the tee's values as well as its id, so a saved
                    // edit remounts the row and its form starts from the new
                    // numbers rather than the ones it was opened with.
                    <TeeRow
                      key={`${tee.id}-${tee.name}-${tee.par}-${tee.courseRating}-${tee.slopeRating}`}
                      course={course}
                      tee={tee}
                      change={change}
                    />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}

      <DeviceNote />
    </>
  );
}
