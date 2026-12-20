/**
 * The saved courses as React state, written back to the device on every change.
 *
 * A custom hook is just a function whose name starts with "use" and that calls
 * other hooks. This one bundles two things every screen with saved courses
 * needs: the list itself (useState) and keeping localStorage in step with it.
 *
 * `change` takes one of the pure functions from savedCourses.js, applies it to
 * the current list, saves the result and returns it. If the function throws --
 * a duplicate tee name, a slope out of range -- nothing is saved and the error
 * reaches the caller, which shows its message.
 */
import { useState } from "react";

import { loadCourses, saveCourses } from "../savedCourses.js";

export function useSavedCourses() {
  // Passing the function (not its result) means storage is read once, on the
  // first render, rather than on every keystroke.
  const [courses, setCourses] = useState(loadCourses);
  const [saveFailed, setSaveFailed] = useState(false);

  function change(update) {
    const result = update(courses);
    // Some changes return just the list, some return { courses, course, tee }.
    const next = Array.isArray(result) ? result : result.courses;
    setSaveFailed(!saveCourses(next));
    setCourses(next);
    return result;
  }

  return { courses, change, saveFailed };
}
