/**
 * The four numbers that describe a set of tees: name, par, Course Rating and
 * Slope. Used by every form that saves a tee — adding a course, adding a tee,
 * correcting one — so the bounds and the phone keyboards are set in one place.
 *
 * A "controlled" component: it holds no state of its own. The parent owns the
 * values and passes them in, and every keystroke goes back up through
 * `onChange`. That is the usual React pattern for forms, because the parent is
 * the one that needs the values when the form is submitted.
 */
export const EMPTY_TEE = { teeName: "", par: "72", courseRating: "", slopeRating: "" };

/** Form strings -> the numbers the API wants. */
export function teeFromForm(form) {
  return {
    name: form.teeName.trim(),
    par: Number(form.par),
    courseRating: Number(form.courseRating),
    slopeRating: Number(form.slopeRating),
  };
}

/** A saved tee -> form strings, for editing one. */
export function formFromTee(tee) {
  return {
    teeName: tee.name,
    par: String(tee.par),
    courseRating: String(tee.course_rating),
    slopeRating: String(tee.slope_rating),
  };
}

export default function TeeFields({ form, onChange }) {
  return (
    <>
      <label className="field">
        <span className="field__label">Tee</span>
        <input name="teeName" required maxLength={40} placeholder="Blue"
               value={form.teeName} onChange={onChange} />
      </label>

      <div className="field-row">
        <label className="field field--narrow">
          <span className="field__label">Par</span>
          <input name="par" type="number" inputMode="numeric" required min="1" max="100"
                 value={form.par} onChange={onChange} />
        </label>
        <label className="field">
          <span className="field__label">Rating</span>
          <input name="courseRating" type="number" inputMode="decimal" step="0.1" required
                 min="0.1" max="90" placeholder="71.5" value={form.courseRating} onChange={onChange} />
        </label>
        <label className="field field--narrow">
          <span className="field__label">Slope</span>
          <input name="slopeRating" type="number" inputMode="numeric" required min="55" max="155"
                 placeholder="130" value={form.slopeRating} onChange={onChange} />
        </label>
      </div>
    </>
  );
}
