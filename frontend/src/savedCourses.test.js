/**
 * Tests for saving courses on the device.
 *
 * The list functions are pure, so most of this needs no browser at all. The
 * two storage tests pass in a stand-in for localStorage: anything with
 * getItem and setItem will do.
 */
import { describe, expect, test } from "vitest";

import {
  addCourse,
  addTee,
  deleteCourse,
  deleteTee,
  loadCourses,
  saveCourses,
  updateTee,
} from "./savedCourses.js";

const BLUE = { name: "Blue", par: "72", courseRating: "71.5", slopeRating: "130" };
const WHITE = { name: "White", par: 72, courseRating: 69.8, slopeRating: 124 };

function pineHills() {
  return addCourse([], { name: "Pine Hills", city: "Austin", state: "TX", tee: BLUE });
}

function fakeStorage() {
  const data = {};
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe("adding", () => {
  test("a course is saved with its first tee, numbers as numbers", () => {
    const { courses, tee } = pineHills();

    expect(courses).toHaveLength(1);
    expect(courses[0].name).toBe("Pine Hills");
    expect(tee).toMatchObject({ name: "Blue", par: 72, courseRating: 71.5, slopeRating: 130 });
  });

  test("courses stay in name order", () => {
    let { courses } = addCourse([], { name: "Riverside", tee: BLUE });
    ({ courses } = addCourse(courses, { name: "Pine Hills", tee: BLUE }));

    expect(courses.map((c) => c.name)).toEqual(["Pine Hills", "Riverside"]);
  });

  test("the same course twice is refused, whatever the case", () => {
    const { courses } = pineHills();

    expect(() =>
      addCourse(courses, { name: "pine hills ", city: "austin", state: "TX", tee: BLUE }),
    ).toThrow(/already saved/);
  });

  test("the same name in another city is a different course", () => {
    const { courses } = pineHills();
    const result = addCourse(courses, { name: "Pine Hills", city: "Dallas", state: "TX", tee: BLUE });

    expect(result.courses).toHaveLength(2);
  });

  test("a second tee can be added to a saved course", () => {
    const { courses, course } = pineHills();
    const result = addTee(courses, course.id, WHITE);

    expect(result.course.tees.map((t) => t.name)).toEqual(["Blue", "White"]);
  });

  test("a course cannot have two tees of the same name", () => {
    const { courses, course } = pineHills();

    expect(() => addTee(courses, course.id, { ...WHITE, name: "blue" })).toThrow(/already has/);
  });

  test("adding does not change the list it was given", () => {
    const { courses, course } = pineHills();
    addTee(courses, course.id, WHITE);

    expect(courses[0].tees).toHaveLength(1);
  });
});

describe("validation", () => {
  test.each([
    [{ ...BLUE, name: " " }, /name/],
    [{ ...BLUE, par: "0" }, /Par/],
    [{ ...BLUE, par: "72.5" }, /Par/],
    [{ ...BLUE, courseRating: "" }, /rating/],
    [{ ...BLUE, slopeRating: "54" }, /Slope/],
    [{ ...BLUE, slopeRating: "156" }, /Slope/],
  ])("a bad tee is refused (%o)", (tee, message) => {
    expect(() => addCourse([], { name: "Pine Hills", tee })).toThrow(message);
  });

  test("a course needs a name", () => {
    expect(() => addCourse([], { name: "", tee: BLUE })).toThrow(/name/);
  });
});

describe("correcting and removing", () => {
  test("a tee can be corrected", () => {
    const { courses, course, tee } = pineHills();
    const fixed = updateTee(courses, course.id, tee.id, { ...BLUE, slopeRating: 131 });

    expect(fixed[0].tees[0].slopeRating).toBe(131);
    expect(fixed[0].tees[0].id).toBe(tee.id);
  });

  test("renaming a tee onto another is refused", () => {
    const first = pineHills();
    const { courses, course } = addTee(first.courses, first.course.id, WHITE);
    const white = course.tees[1];

    expect(() => updateTee(courses, course.id, white.id, { ...WHITE, name: "Blue" })).toThrow(
      /already has/,
    );
  });

  test("keeping a tee's own name while correcting it is fine", () => {
    const { courses, course, tee } = pineHills();

    expect(() => updateTee(courses, course.id, tee.id, BLUE)).not.toThrow();
  });

  test("a tee can be removed", () => {
    const first = pineHills();
    const { courses, course } = addTee(first.courses, first.course.id, WHITE);
    const left = deleteTee(courses, course.id, course.tees[0].id);

    expect(left[0].tees.map((t) => t.name)).toEqual(["White"]);
  });

  test("removing the last tee removes the course", () => {
    const { courses, course, tee } = pineHills();

    expect(deleteTee(courses, course.id, tee.id)).toEqual([]);
  });

  test("a course can be removed", () => {
    const { courses, course } = pineHills();

    expect(deleteCourse(courses, course.id)).toEqual([]);
  });
});

describe("storage", () => {
  test("a saved list reads back the same", () => {
    const storage = fakeStorage();
    const { courses } = pineHills();

    expect(saveCourses(courses, storage)).toBe(true);
    expect(loadCourses(storage)).toEqual(courses);
  });

  test("nothing saved, or something unreadable, is an empty list", () => {
    const storage = fakeStorage();
    expect(loadCourses(storage)).toEqual([]);

    storage.setItem("golf.courses", "{not json");
    expect(loadCourses(storage)).toEqual([]);
  });

  test("a browser that refuses to save reports it rather than crashing", () => {
    const full = { setItem: () => { throw new Error("QuotaExceededError"); } };

    expect(saveCourses([], full)).toBe(false);
  });
});
