// Run with node --test tests/test_solution_guide.mjs (Node 22+).
import assert from "node:assert/strict";
import test from "node:test";
import { renderStructuredSolutionHtml as render } from "../static/js/exercises_view.js";
import { normalizeSolution } from "../static/js/schema.js";

const solution = normalizeSolution({
  steps: [
    { stepTitle: "Lập phương trình", content: "$x+3=5$" },
    { stepTitle: "Chuyển vế", content: "$x=5-3$" },
  ],
  finalAnswer: "$x=2$",
});

test("closed and guided solutions only typeset visible mathematics", () => {
  const seen = [];
  globalThis.window = { katex: { renderToString: (src) => { seen.push(src); return src; } } };
  assert.equal(render(solution, undefined), "");
  assert.deepEqual(seen, []);
  const first = render(solution, 0);
  assert.deepEqual(seen, ["x+3=5"]);
  assert.match(first, /Lập phương trình/);
  assert.doesNotMatch(first, /Chuyển vế|ex-final-answer-box/);
  assert.match(first, /data-guide-back[^>]*disabled/);

  const second = render(solution, 1);
  assert.deepEqual(seen, ["x+3=5", "x=5-3"]);
  assert.match(second, /Chuyển vế/);
  assert.doesNotMatch(second, /Lập phương trình|ex-final-answer-box/);
  const last = render(solution, 2);
  assert.deepEqual(seen, ["x+3=5", "x=5-3", "x=2"]);
  assert.match(last, /ex-final-answer-box/);
  assert.doesNotMatch(last, /ex-sol-step-body/);
  assert.doesNotMatch(render(solution, 1), /ex-final-answer-box|x=2/);
});

test("full solution keeps all steps and answer together", () => {
  globalThis.window = {};
  const html = render(solution, "full");
  assert.match(html, /Lập phương trình[\s\S]*Chuyển vế[\s\S]*ex-final-answer-box/);
  assert.doesNotMatch(html, /ex-guide-bar/);
});

test("solutions without a final answer end on the last step", () => {
  globalThis.window = {};
  const html = render({ ...solution, finalAnswer: "" }, 1);
  assert.match(html, /Làm lại/);
  assert.doesNotMatch(html, /Đáp số/);
});
