/**
 * The one place that knows how to talk to the backend.
 *
 * Keeping fetch calls out of the components means a component never deals with
 * status codes or JSON shapes -- it asks for a result and either gets one or
 * gets an Error. Same instinct as keeping `golf/` free of FastAPI: the UI layer
 * and the transport layer shouldn't be tangled together.
 */

// import.meta.env is Vite's build-time environment. The value is substituted
// into the bundle when the app is built, so this is NOT read at runtime -- a
// production build has the deployed URL baked in. Falls back to the local
// backend so `npm run dev` works with no .env file at all.
const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";

/**
 * Turn a failed response into a sentence a human can act on.
 *
 * FastAPI returns two different shapes under `detail`: a plain string (from our
 * own ValueError handler in api/main.py) or an array of per-field validation
 * errors from Pydantic, like:
 *   [{ loc: ["body", "slope_rating"], msg: "Input should be <= 155", ... }]
 * Without this, the UI would show "[object Object]" for every 422.
 */
function describeError(status, problem) {
  const detail = problem?.detail;

  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail
      .map((err) => {
        // loc is a path like ["body", "slope_rating"]; the last element is the
        // field name, which is the only part worth showing a user.
        const field = err.loc?.[err.loc.length - 1] ?? "input";
        return `${field}: ${err.msg}`;
      })
      .join("; ");
  }

  return `Request failed (HTTP ${status}).`;
}

/**
 * One request, and the error handling every call needs.
 *
 * All four verbs go through here. They differ only in the method and whether
 * there is a body to send or a body to read back, and writing that out four
 * times meant four places to keep the error handling in step -- so it is one
 * place, with thin wrappers below naming the verbs.
 *
 * `parse` is false for 204 No Content, where there is deliberately nothing to
 * read.
 */
async function request(path, { method = "GET", body, parse = true } = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  } catch {
    // fetch only rejects when the request never completed -- server down, DNS
    // failure, or the browser blocking a cross-origin response. A 422 or a 500
    // is a *successful* round trip as far as fetch is concerned, which is the
    // single most surprising thing about this API coming from Python.
    throw new Error(
      `Could not reach the API at ${API_URL}. Is the backend running?`,
    );
  }

  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(describeError(response.status, problem));
  }

  return parse ? response.json() : undefined;
}

const getJson = (path) => request(path);
const postJson = (path, body) => request(path, { method: "POST", body });
const patchJson = (path, body) => request(path, { method: "PATCH", body });
const deleteJson = (path) => request(path, { method: "DELETE", parse: false });

/**
 * What this handicap is expected to shoot from this tee.
 *
 * Takes plain numbers, never a tee id: a saved tee is only a way of filling
 * them in, so a tee typed by hand goes through exactly the same call. `par` may
 * be null; the course handicap then comes back null too.
 */
export function calculateExpectedScore({ handicapIndex, courseRating, slopeRating, par }) {
  return postJson("/expected-score", {
    handicap_index: handicapIndex,
    course_rating: courseRating,
    slope_rating: slopeRating,
    par,
  });
}

/** Every saved course with its tees — what the picker renders. */
export function fetchCourses() {
  return getJson("/courses");
}

/**
 * One tee, in the shape the API expects. Shared by createCourse and addTees so
 * there is one field list to keep in step with the backend, not two.
 */
function teePayload(tee) {
  return {
    name: tee.name,
    par: tee.par,
    course_rating: tee.courseRating,
    slope_rating: tee.slopeRating,
  };
}

/** Add a course and its first tee together. A course with no tees is useless. */
export function createCourse({ name, city, state, tee }) {
  return postJson("/courses", {
    name,
    city: city || null,
    state: state || null,
    tees: [teePayload(tee)],
  });
}

/**
 * Add tees to a course that already exists.
 *
 * Separate from createCourse because a course is unique on name and location:
 * re-posting it to attach another tee is a 409, not an update. Returns the whole
 * course, so a caller replaces its copy rather than merging.
 */
export function addTees(courseId, tees) {
  return postJson(`/courses/${courseId}/tees`, tees.map(teePayload));
}

/** Correct a tee. Returns the whole course, like addTees. */
export function updateTee(courseId, teeId, tee) {
  return patchJson(`/courses/${courseId}/tees/${teeId}`, teePayload(tee));
}

/**
 * Remove one tee. Returns what is left of the course. The backend refuses to
 * remove a course's last tee — delete the course instead.
 */
export function deleteTee(courseId, teeId) {
  return request(`/courses/${courseId}/tees/${teeId}`, { method: "DELETE" });
}

/** Remove a course and every tee at it. */
export function deleteCourse(courseId) {
  return deleteJson(`/courses/${courseId}`);
}
