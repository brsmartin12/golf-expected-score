/**
 * Saved courses and their tees, kept in this browser on this device.
 *
 * How the saving works
 * --------------------
 * localStorage is a small key/value store the browser keeps for each website.
 * It holds strings only, so the list is written as JSON and parsed back when
 * read. Nothing is sent anywhere: each person's phone keeps its own list, which
 * is what lets friends use the same hosted page without seeing each other's
 * courses.
 *
 * The cost is that the list lives in one browser on one device. Private
 * browsing doesn't keep it, clearing site data deletes it, and iPhone Safari
 * deletes it after 7 days without a visit unless the app has been added to the
 * Home Screen. The Courses tab says so.
 *
 * The shape
 * ---------
 *   [{ id, name, city, state,
 *      tees: [{ id, name, par, courseRating, slopeRating }] }]
 *
 * Every change below is a pure function: it takes the current list and returns
 * a new one, never editing the old one in place. That is what React expects of
 * state (it compares old and new to decide what to redraw), and it makes these
 * testable without a browser -- see savedCourses.test.js. Bad input throws an
 * Error whose message is meant for the screen.
 */
import { MAX_SLOPE, MIN_SLOPE } from "./golf.js";

const STORAGE_KEY = "golf.courses";

// Bumped if the shape above ever changes, so old saved data can be recognised
// and converted instead of misread.
const VERSION = 1;

/** Read the saved list. Anything missing or unreadable is an empty list. */
export function loadCourses(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    return saved?.version === VERSION && Array.isArray(saved.courses) ? saved.courses : [];
  } catch {
    return []; // private browsing, storage disabled, or corrupt JSON
  }
}

/**
 * Write the list. Returns false if the browser refused (storage full or
 * disabled), so the screen can say the change will not survive a reload.
 */
export function saveCourses(courses, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, courses }));
    return true;
  } catch {
    return false;
  }
}

/** A unique id. randomUUID needs a secure page (https or localhost). */
function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Case and spacing should not make "Pine Hills" and "pine hills " two courses. */
function same(a, b) {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}

function byName(a, b) {
  return a.name.localeCompare(b.name);
}

/** Check a tee's numbers and return a clean copy, or throw. */
function cleanTee({ name, par, courseRating, slopeRating }) {
  const tee = {
    name: (name ?? "").trim(),
    par: Number(par),
    courseRating: Number(courseRating),
    slopeRating: Number(slopeRating),
  };
  if (tee.name === "") throw new Error("Give the tee a name, like Blue or White.");
  if (!Number.isInteger(tee.par) || tee.par <= 0 || tee.par > 100) {
    throw new Error("Par should be a whole number, like 72.");
  }
  if (!(tee.courseRating > 0 && tee.courseRating <= 90)) {
    throw new Error("Course rating should be a number like 71.5.");
  }
  if (!Number.isInteger(tee.slopeRating) || tee.slopeRating < MIN_SLOPE || tee.slopeRating > MAX_SLOPE) {
    throw new Error(`Slope should be a whole number from ${MIN_SLOPE} to ${MAX_SLOPE}.`);
  }
  return tee;
}

function findCourse(courses, courseId) {
  const course = courses.find((c) => c.id === courseId);
  if (!course) throw new Error("That course is no longer saved.");
  return course;
}

/** Swap one course for a changed copy, keeping the list in name order. */
function replaceCourse(courses, changed) {
  return courses.map((c) => (c.id === changed.id ? changed : c)).sort(byName);
}

function assertTeeNameFree(course, name, exceptTeeId = null) {
  if (course.tees.some((t) => t.id !== exceptTeeId && same(t.name, name))) {
    throw new Error(`${course.name} already has a ${name} tee.`);
  }
}

/** Save a new course with its first tee. Returns { courses, course, tee }. */
export function addCourse(courses, { name, city, state, tee }) {
  const courseName = (name ?? "").trim();
  if (courseName === "") throw new Error("Give the course a name.");
  const existing = courses.find(
    (c) => same(c.name, courseName) && same(c.city, city) && same(c.state, state),
  );
  if (existing) {
    throw new Error(`${existing.name} is already saved. Add a tee to it instead.`);
  }

  const newTee = { id: newId(), ...cleanTee(tee) };
  const course = {
    id: newId(),
    name: courseName,
    city: (city ?? "").trim(),
    state: (state ?? "").trim(),
    tees: [newTee],
  };
  return { courses: [...courses, course].sort(byName), course, tee: newTee };
}

/** Add a tee to a saved course. Returns { courses, course, tee }. */
export function addTee(courses, courseId, tee) {
  const course = findCourse(courses, courseId);
  const newTee = { id: newId(), ...cleanTee(tee) };
  assertTeeNameFree(course, newTee.name);

  const changed = { ...course, tees: [...course.tees, newTee] };
  return { courses: replaceCourse(courses, changed), course: changed, tee: newTee };
}

/** Correct a saved tee. Returns the new list. */
export function updateTee(courses, courseId, teeId, tee) {
  const course = findCourse(courses, courseId);
  const fixed = cleanTee(tee);
  assertTeeNameFree(course, fixed.name, teeId);

  const changed = {
    ...course,
    tees: course.tees.map((t) => (t.id === teeId ? { ...t, ...fixed } : t)),
  };
  return replaceCourse(courses, changed);
}

/**
 * Remove a tee. Removing a course's last tee removes the course too: a course
 * with no tees gives the calculator nothing to fill in.
 */
export function deleteTee(courses, courseId, teeId) {
  const course = findCourse(courses, courseId);
  const tees = course.tees.filter((t) => t.id !== teeId);
  if (tees.length === 0) return deleteCourse(courses, courseId);
  return replaceCourse(courses, { ...course, tees });
}

/** Remove a course and every tee at it. */
export function deleteCourse(courses, courseId) {
  return courses.filter((c) => c.id !== courseId);
}
