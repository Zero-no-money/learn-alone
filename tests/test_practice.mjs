import test from "node:test";
import assert from "node:assert/strict";
import { practiceLink, getPracticeItems } from "../static/js/practice.js";

const chapter = {
  id: "math-1",
  exerciseIds: ["a", "b", "c", "d", "e", "f", "g"],
  progress: { completedExercises: ["b", "missing"] },
};
const getIds = link => new URLSearchParams(link.href.split("?")[1]).getAll("practice");

test("a drill prioritizes pending questions and keeps its set through progress changes", () => {
  const link = practiceLink(chapter);
  assert.equal(link.label, "Luyện 5 câu");
  assert.deepEqual(getIds(link), ["a", "c", "d", "e", "f"]);
  const questions = chapter.exerciseIds.map(id => ({ id }));
  const drill = getPracticeItems(questions, getIds(link));
  drill[0].isCompleted = true;
  assert.equal(questions[0].isCompleted, true);
  assert.deepEqual(getPracticeItems(questions, getIds(link)), drill);
});

test("last pending question, review, empty chapter and URL encoding", () => {
  const last = { ...chapter, exerciseIds: ["b", "x & y"] };
  const link = practiceLink(last);
  assert.equal(link.label, "Luyện 1 câu");
  assert.deepEqual(getIds(link), ["x & y"]);
  assert.equal(practiceLink({ ...chapter, exerciseIds: ["b"] }).label, "Ôn lại 1 câu");
  assert.equal(practiceLink({}), null);
});

test("practice accepts only known, distinct exercises and never more than five", () => {
  const questions = chapter.exerciseIds.map(id => ({ id }));
  assert.deepEqual(getPracticeItems(questions, ["z", "b", "b", "a"]), [questions[1], questions[0]]);
  assert.deepEqual(getPracticeItems(questions, chapter.exerciseIds), questions.slice(0, 5));
  assert.deepEqual(getPracticeItems(questions, []), []);
});
