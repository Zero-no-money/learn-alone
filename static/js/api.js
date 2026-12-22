/**
 * Learn Alone — 100% Static Client-Side Data & State Layer
 * Loads course/lesson/exam JSON via relative "./content/..." paths (works seamlessly on GitHub Pages)
 * and persists user progress, Active Recall, exam drafts, attempts, and mistakes in localStorage.
 */

import { normalizeExercise, solutionToMarkdown } from "./schema.js";

const STATE_KEY = "learn_alone_state_v1";
const MASTERY_STORAGE_KEY = "uet_section_mastery";
const MASTERY_VALID = new Set(["none", "urgent", "okay", "mastered"]);
const RETRYABLE_HTTP_STATUS = new Set([429, 500, 502, 503, 504]);
let manifestCache = null;
const jsonCache = new Map();

function loadMasteryMap() {
  try {
    const raw = localStorage.getItem(MASTERY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function defaultState() {
  return {
    nextMistakeId: 1,
    nextAttemptId: 1,
    completedSections: {}, // { [courseId]: ["lessonId::sectionId", ...] }
    completedExercises: {}, // { [courseId]: ["exerciseId", ...] }
    activeRecallStates: {}, // { [courseId]: { ["lessonId::sectionId::recallId"]: status } }
    examDrafts: {}, // { ["courseId::examId"]: { answers, flagged, remainingSeconds, updatedAt } }
    attempts: [], // [{ id, courseId, examId, score10, letter, gpa4, earnedPoints, totalPoints, durationUsedSeconds, createdAt }]
    mistakes: [], // [{ id, courseId, lessonId, sectionId, sourceType, sourceKey, title, promptMarkdown, solutionMarkdown, conceptTags, status, note, createdAt, updatedAt }]
  };
}

function isPlainObj(v) {
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!isPlainObj(parsed)) return base;
    return {
      nextMistakeId:
        Number.isInteger(parsed.nextMistakeId) && parsed.nextMistakeId > 0 ? parsed.nextMistakeId : base.nextMistakeId,
      nextAttemptId:
        Number.isInteger(parsed.nextAttemptId) && parsed.nextAttemptId > 0 ? parsed.nextAttemptId : base.nextAttemptId,
      completedSections: isPlainObj(parsed.completedSections) ? parsed.completedSections : {},
      completedExercises: isPlainObj(parsed.completedExercises) ? parsed.completedExercises : {},
      activeRecallStates: isPlainObj(parsed.activeRecallStates) ? parsed.activeRecallStates : {},
      examDrafts: isPlainObj(parsed.examDrafts) ? parsed.examDrafts : {},
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
    };
  } catch {
    return base;
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota issues
  }
}

function vnuGradeFromScore(score10) {
  const safe = Number.isFinite(score10) ? Math.max(0, Math.min(10, score10)) : 0;
  const s = Math.round(safe * 100) / 100;
  if (s >= 9.0) return { score10: s, letter: "A+", gpa4: 4.0 };
  if (s >= 8.5) return { score10: s, letter: "A", gpa4: 3.7 };
  if (s >= 8.0) return { score10: s, letter: "B+", gpa4: 3.5 };
  if (s >= 7.0) return { score10: s, letter: "B", gpa4: 3.0 };
  if (s >= 6.5) return { score10: s, letter: "C+", gpa4: 2.5 };
  if (s >= 5.5) return { score10: s, letter: "C", gpa4: 2.0 };
  if (s >= 5.0) return { score10: s, letter: "D+", gpa4: 1.5 };
  if (s >= 4.0) return { score10: s, letter: "D", gpa4: 1.0 };
  return { score10: s, letter: "F", gpa4: 0.0 };
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(relativePath, { retries = 2, timeoutMs = 12000 } = {}) {
  const cleanPath = String(relativePath || "").trim().replace(/^\/+/, "");
  const normalizedRel = cleanPath.startsWith("./") ? cleanPath : `./${cleanPath}`;
  const url = new URL(normalizedRel, window.location.href).href;
  if (jsonCache.has(url)) {
    return jsonCache.get(url);
  }

  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        cache: "no-cache",
        ...(ctrl ? { signal: ctrl.signal } : {}),
      });
      if (!resp.ok) {
        const err = new Error(`Không tải được ${normalizedRel} (HTTP ${resp.status})`);
        err.status = resp.status;
        if (attempt < retries && RETRYABLE_HTTP_STATUS.has(resp.status)) {
          lastError = err;
          await waitMs(350 * (attempt + 1));
          continue;
        }
        throw err;
      }
      try {
        const parsed = await resp.json();
        jsonCache.set(url, parsed);
        return parsed;
      } catch (parseErr) {
        const err = new Error(`Dữ liệu ${normalizedRel} không hợp lệ (${parseErr?.message || "JSON parse error"})`);
        if (attempt < retries) {
          lastError = err;
          await waitMs(350 * (attempt + 1));
          continue;
        }
        throw err;
      }
    } catch (err) {
      lastError = err?.name === "AbortError"
        ? new Error(`Hết thời gian chờ khi tải ${normalizedRel}`)
        : err;
      const isRetryableHttp = RETRYABLE_HTTP_STATUS.has(err?.status);
      const isNetworkOrTimeout = !err?.status;
      if (attempt < retries && (isRetryableHttp || isNetworkOrTimeout)) {
        await waitMs(350 * (attempt + 1));
        continue;
      }
      throw lastError;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError || new Error(`Không tải được ${normalizedRel}`);
}

async function getManifest(forceRefresh = false) {
  const bundled =
    typeof window !== "undefined" &&
    window.__LEARN_ALONE_MANIFEST__ &&
    Array.isArray(window.__LEARN_ALONE_MANIFEST__.courses)
      ? window.__LEARN_ALONE_MANIFEST__
      : null;

  if (!forceRefresh && !manifestCache && bundled) {
    manifestCache = bundled;
    return manifestCache;
  }
  if (!manifestCache || forceRefresh) {
    try {
      manifestCache = await fetchJson("./content/manifest.json");
    } catch (err) {
      if (bundled) {
        manifestCache = bundled;
        return manifestCache;
      }
      throw err;
    }
  }
  return manifestCache;
}

function buildCourseSummaryWithProgress(course, state) {
  const completedList = Array.isArray(state.completedSections[course.id])
    ? state.completedSections[course.id]
    : [];
  const completedSet = new Set(completedList);
  const masteryMap = loadMasteryMap();
  let completedActiveCount = 0;
  for (const l of course.lessons || []) {
    for (const s of l.sections || []) {
      const secKey = `${l.id}::${s.id}`;
      const saved = masteryMap[`${course.id}::${l.id}::${s.id}`];
      if (MASTERY_VALID.has(saved)) {
        if (saved === "mastered") completedActiveCount += 1;
      } else if (completedSet.has(secKey)) {
        completedActiveCount += 1;
      }
    }
  }

  const completedExList = Array.isArray(state.completedExercises?.[course.id])
    ? state.completedExercises[course.id]
    : [];
  const activeExIds = new Set(Array.isArray(course.exerciseIds) ? course.exerciseIds : []);
  const completedExActive = activeExIds.size
    ? completedExList.filter((eid) => activeExIds.has(eid))
    : completedExList;

  const courseAttempts = (state.attempts || [])
    .filter((a) => a.courseId === course.id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const bestAttempt = courseAttempts.reduce(
    (best, cur) => (!best || cur.score10 > best.score10 ? cur : best),
    null
  );
  const openMistakesCount = (state.mistakes || []).filter(
    (m) => m.courseId === course.id && m.status !== "mastered"
  ).length;

  return {
    ...course,
    completedActiveSectionsCount: completedActiveCount,
    exerciseCount: Number(course.exerciseCount) || activeExIds.size || 0,
    completedExercisesCount: completedExActive.length,
    attempts: courseAttempts,
    progress: {
      completedSections: completedList,
      completedExercises: completedExList,
      activeRecallStates: state.activeRecallStates[course.id] || {},
      bestAttempt,
      openMistakesCount,
    },
  };
}

function upsertMistake(state, item) {
  const now = new Date().toISOString();
  const existing = (state.mistakes || []).find(
    (m) => m.courseId === item.courseId && m.sourceKey === item.sourceKey
  );
  if (existing) {
    existing.title = item.title || existing.title;
    existing.promptMarkdown = item.promptMarkdown || existing.promptMarkdown;
    existing.solutionMarkdown = item.solutionMarkdown || existing.solutionMarkdown;
    existing.conceptTags = item.conceptTags || existing.conceptTags;
    if (item.note) existing.note = item.note;
    if (existing.status === "mastered") existing.status = "needs_review";
    existing.updatedAt = now;
    return existing;
  }
  const created = {
    id: state.nextMistakeId++,
    courseId: item.courseId,
    lessonId: item.lessonId || "",
    sectionId: item.sectionId || "",
    sourceType: item.sourceType || "active_recall",
    sourceKey: item.sourceKey,
    title: item.title || "Câu cần ôn lại",
    promptMarkdown: item.promptMarkdown || "",
    solutionMarkdown: item.solutionMarkdown || "",
    conceptTags: Array.isArray(item.conceptTags) ? item.conceptTags : [],
    status: "needs_review",
    note: item.note || "",
    createdAt: now,
    updatedAt: now,
  };
  state.mistakes.unshift(created);
  return created;
}

export const api = {
  async listCourses(forceRefresh = false) {
    const manifest = await getManifest(forceRefresh);
    const state = loadState();
    const courses = (manifest.courses || []).map((c) => buildCourseSummaryWithProgress(c, state));
    return { courses, warnings: manifest.warnings || [] };
  },

  async getCourse(courseId) {
    const manifest = await getManifest();
    const list = manifest.courses || [];
    let course = list.find((c) => c.id === courseId);
    if (!course && list.length > 0) {
      console.error(`[Learn Alone] Stale or missing courseId "${courseId}", falling back to "${list[0].id}".`);
      course = list[0];
    }
    if (!course) throw new Error(`Không tìm thấy môn học "${courseId}"`);
    const state = loadState();
    return buildCourseSummaryWithProgress(course, state);
  },

  async getLesson(courseId, lessonId) {
    const manifest = await getManifest();
    const list = manifest.courses || [];
    let fellBack = false;
    let course = list.find((c) => c.id === courseId);
    if (!course) {
      course = list.find((c) => Array.isArray(c.lessons) && c.lessons.length > 0) || list[0];
      if (!course) throw new Error(`Không tìm thấy môn học "${courseId}"`);
      console.error(`[Learn Alone] Stale or missing courseId "${courseId}", falling back to "${course.id}".`);
      fellBack = true;
    }
    let lessonMeta = (course.lessons || []).find((l) => l.id === lessonId);
    if (!lessonMeta) {
      lessonMeta = (course.lessons || [])[0];
      if (!lessonMeta) throw new Error(`Không tìm thấy bài học "${lessonId}"`);
      console.error(
        `[Learn Alone] Stale or missing lessonId "${lessonId}" in "${course.id}", falling back to "${lessonMeta.id}".`
      );
      fellBack = true;
    }

    const lesson = await fetchJson(lessonMeta.file);
    const state = loadState();
    return {
      course: buildCourseSummaryWithProgress(course, state),
      lesson,
      resolvedCourseId: course.id,
      resolvedLessonId: lessonMeta.id,
      fellBack,
      progress: {
        completedSections: state.completedSections[course.id] || [],
        activeRecallStates: state.activeRecallStates[course.id] || {},
      },
    };
  },

  async getExam(courseId, examId) {
    const manifest = await getManifest();
    const course = (manifest.courses || []).find((c) => c.id === courseId);
    if (!course) throw new Error(`Không tìm thấy môn học "${courseId}"`);
    const examMeta = (course.exams || []).find((e) => e.id === examId);
    if (!examMeta) throw new Error(`Không tìm thấy đề thi "${examId}"`);

    const exam = await fetchJson(examMeta.file);
    const state = loadState();
    const draft = state.examDrafts[`${courseId}::${examId}`] || null;
    return {
      course: buildCourseSummaryWithProgress(course, state),
      exam,
      draft,
    };
  },

  async getExercises(courseId) {
    const manifest = await getManifest();
    const course = (manifest.courses || []).find((c) => c.id === courseId);
    if (!course) throw new Error(`Không tìm thấy môn học "${courseId}"`);
    if (!course.exercisesFile) {
      return { subjectId: "", chapterId: courseId, exercises: [], pinnedIds: [] };
    }
    const rawDoc = await fetchJson(course.exercisesFile);
    const state = loadState();
    const doneSet = new Set(state.completedExercises?.[courseId] || []);
    const pinnedSet = new Set(
      (state.mistakes || [])
        .filter((m) => m.courseId === courseId && m.sourceType === "exercise" && typeof m.sourceKey === "string")
        .map((m) => m.sourceKey.replace(/^exercise::/, ""))
    );
    const exercises = (Array.isArray(rawDoc?.exercises) ? rawDoc.exercises : [])
      .map((ex) => {
        const norm = normalizeExercise(ex, {
          subjectId: rawDoc?.subjectId || "",
          chapterId: rawDoc?.chapterId || courseId,
        });
        return {
          ...norm,
          isCompleted: doneSet.has(norm.id) || Boolean(norm.isCompleted),
          isPinned: pinnedSet.has(norm.id),
        };
      })
      .filter((ex) => ex.id);
    return {
      subjectId: String(rawDoc?.subjectId || ""),
      chapterId: String(rawDoc?.chapterId || courseId),
      exercises,
      pinnedIds: Array.from(pinnedSet),
    };
  },

  async toggleExerciseComplete({ courseId, exerciseId, completed }) {
    const state = loadState();
    state.completedExercises = state.completedExercises || {};
    const set = new Set(state.completedExercises[courseId] || []);
    if (completed) set.add(exerciseId);
    else set.delete(exerciseId);
    state.completedExercises[courseId] = Array.from(set);
    saveState(state);
    return { ok: true, completedIds: state.completedExercises[courseId] };
  },

  async pinExerciseMistake({ courseId, exercise }) {
    const state = loadState();
    const ex = normalizeExercise(exercise, { chapterId: courseId });
    const mistake = upsertMistake(state, {
      courseId,
      lessonId: ex.relatedLessonId || "",
      sectionId: ex.relatedSectionId || "",
      sourceType: "exercise",
      sourceKey: `exercise::${ex.id}`,
      title: ex.title,
      promptMarkdown: ex.problem,
      solutionMarkdown: solutionToMarkdown(ex.solution),
      conceptTags: ex.conceptTags,
      note: "",
    });
    saveState(state);
    return { ok: true, mistake };
  },

  async setProgress({ courseId, lessonId, sectionId, completed }) {
    const state = loadState();
    const key = `${lessonId}::${sectionId}`;
    const list = new Set(state.completedSections[courseId] || []);
    if (completed) list.add(key);
    else list.delete(key);
    state.completedSections[courseId] = Array.from(list);
    saveState(state);
    return { ok: true, completedSections: state.completedSections[courseId] };
  },

  async recordActiveRecall({
    courseId,
    lessonId,
    sectionId,
    recallId,
    status,
    questionText,
    answerMarkdown,
    conceptTags,
    note,
  }) {
    const state = loadState();
    state.activeRecallStates[courseId] = state.activeRecallStates[courseId] || {};
    state.activeRecallStates[courseId][`${lessonId}::${sectionId}::${recallId}`] = status;

    if (status === "needs_review") {
      upsertMistake(state, {
        courseId,
        lessonId,
        sectionId,
        sourceType: "active_recall",
        sourceKey: `ar::${lessonId}::${sectionId}::${recallId}`,
        title: (questionText || "Câu hỏi ôn tập").slice(0, 110),
        promptMarkdown: questionText || "",
        solutionMarkdown: answerMarkdown || "",
        conceptTags: conceptTags || [],
        note: note || "",
      });
    }
    saveState(state);
    return { ok: true };
  },

  async saveExamDraft({ courseId, examId, answers, flagged, remainingSeconds }) {
    const state = loadState();
    state.examDrafts[`${courseId}::${examId}`] = {
      answers: answers || {},
      flagged: Array.isArray(flagged) ? flagged : [],
      remainingSeconds: typeof remainingSeconds === "number" ? remainingSeconds : null,
      updatedAt: new Date().toISOString(),
    };
    saveState(state);
    return { ok: true };
  },

  async submitExam({
    courseId,
    examId,
    answers = {},
    checkedRubricIds = {},
    durationUsedSeconds = 0,
    saveMistakes = true,
    mistakeNotes = {},
  }) {
    const manifest = await getManifest();
    const course = (manifest.courses || []).find((c) => c.id === courseId);
    const examMeta = (course?.exams || []).find((e) => e.id === examId);
    if (!examMeta) throw new Error(`Không tìm thấy đề thi "${examId}"`);
    const exam = await fetchJson(examMeta.file);

    const state = loadState();
    let earned = 0;
    let savedMistakesCount = 0;

    for (const q of exam.questions || []) {
      const maxPts = Number(q.points) || 0;
      let qEarned = 0;
      if (q.type === "mcq") {
        if (answers[q.id] && answers[q.id] === q.correctOptionId) {
          qEarned = maxPts;
        }
      } else {
        const checkedSet = new Set(checkedRubricIds[q.id] || []);
        for (const r of q.rubric || []) {
          if (checkedSet.has(r.id)) qEarned += Number(r.points) || 0;
        }
        qEarned = Math.min(maxPts, Math.round(qEarned * 100) / 100);
      }
      earned += qEarned;

      const isFull = qEarned >= maxPts - 1e-6;
      if (saveMistakes && !isFull) {
        upsertMistake(state, {
          courseId,
          lessonId: q.relatedLessonId || "",
          sectionId: q.relatedSectionId || "",
          sourceType: "exam",
          sourceKey: `exam::${examId}::${q.id}`,
          title: `Câu ${q.number} — ${exam.title}`,
          promptMarkdown: q.promptMarkdown || "",
          solutionMarkdown: q.solutionMarkdown || "",
          conceptTags: q.conceptTags || [],
          note: mistakeNotes[q.id] || "",
        });
        savedMistakesCount += 1;
      }
    }

    const totalPts = Number(exam.totalPoints || 10);
    const score10Raw = totalPts > 0 ? (earned / totalPts) * 10 : 0;
    const vnu = vnuGradeFromScore(score10Raw);

    const attempt = {
      id: state.nextAttemptId++,
      courseId,
      examId,
      earnedPoints: Math.round(earned * 100) / 100,
      totalPoints: totalPts,
      score10: vnu.score10,
      letter: vnu.letter,
      gpa4: vnu.gpa4,
      durationUsedSeconds: Math.max(0, Math.floor(durationUsedSeconds || 0)),
      createdAt: new Date().toISOString(),
    };

    state.attempts.unshift(attempt);
    delete state.examDrafts[`${courseId}::${examId}`];
    saveState(state);
    return { attempt, savedMistakesCount };
  },

  async listMistakes(params = {}) {
    const manifest = await getManifest();
    const lessonKeys = new Set();
    for (const c of manifest.courses || []) {
      for (const l of c.lessons || []) {
        lessonKeys.add(`${c.id}::${l.id}`);
      }
    }
    const state = loadState();
    let list = (state.mistakes || []).map((m) => ({
      ...m,
      lessonExists: Boolean(m.lessonId && lessonKeys.has(`${m.courseId}::${m.lessonId}`)),
    }));
    if (params.courseId) list = list.filter((m) => m.courseId === params.courseId);
    if (params.status) list = list.filter((m) => m.status === params.status);
    if (params.sourceType) list = list.filter((m) => m.sourceType === params.sourceType);
    if (params.conceptTag) list = list.filter((m) => (m.conceptTags || []).includes(params.conceptTag));
    return { mistakes: list };
  },

  async updateMistake(id, payload = {}) {
    const state = loadState();
    const item = (state.mistakes || []).find((m) => Number(m.id) === Number(id));
    if (!item) throw new Error("Không tìm thấy mục lỗi sai.");
    if (typeof payload.status === "string" && payload.status) item.status = payload.status;
    if (typeof payload.note === "string") item.note = payload.note;
    item.updatedAt = new Date().toISOString();
    saveState(state);
    return { mistake: item };
  },

  async exportWeakTopics(courseId = null) {
    const state = loadState();
    const open = (state.mistakes || []).filter(
      (m) => m.status !== "mastered" && (!courseId || m.courseId === courseId)
    );
    const tagCounts = {};
    for (const m of open) {
      for (const t of m.conceptTags || []) {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
    }
    const topTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => `#${tag} (${count})`);

    const prompt =
      topTags.length > 0
        ? `Hãy tạo cho tôi 1 đề luyện tập thang 10 trong Learn Alone tập trung vào các điểm yếu sau: ${topTags.join(", ")}.`
        : "Hãy tạo cho tôi 1 đề luyện tập tổng hợp thang 10 trong Learn Alone để ôn tập lại toàn bộ kiến thức trọng tâm.";

    return { weakTopics: open, topTags, prompt };
  },
};

let idlePreloadDoneKeys = new Set();

export function preloadAdjacentContentIdle({ currentSubjectSlug = "", currentCourseId = "" } = {}) {
  if (typeof navigator !== "undefined") {
    if (!navigator.onLine) return;
    if (navigator.connection?.saveData) return;
  }
  const key = `${currentSubjectSlug}::${currentCourseId}`;
  if (idlePreloadDoneKeys.has(key)) return;
  idlePreloadDoneKeys.add(key);

  const run = async () => {
    try {
      const manifest = await getManifest();
      const courses = Array.isArray(manifest?.courses) ? manifest.courses : [];
      if (!courses.length) return;
      const targets = [];
      const isAlgebra =
        currentSubjectSlug.includes("dai-so") || currentCourseId.includes("dstt");
      const isCalc =
        currentSubjectSlug.includes("giai-tich") || currentCourseId.includes("gt1");

      const firstAlgebra = courses.find((c) => c.id.includes("dstt") && c.lessons?.length);
      const firstCalc = courses.find((c) => c.id.includes("gt1") && c.lessons?.length);

      if (isAlgebra && firstCalc) {
        targets.push(firstCalc);
      } else if (isCalc && firstAlgebra) {
        targets.push(firstAlgebra);
      } else {
        if (firstAlgebra) targets.push(firstAlgebra);
        if (firstCalc) targets.push(firstCalc);
      }

      for (const c of targets.slice(0, 2)) {
        const lid = c.lessons?.[0]?.id;
        if (!lid) continue;
        await fetchJson(`./content/courses/${c.id}/lessons/${lid}.json`, { retries: 0, timeoutMs: 6000 }).catch(() => null);
      }
    } catch {
      // silent idle warmup
    }
  };

  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => { run(); }, { timeout: 2500 });
  } else {
    setTimeout(() => { run(); }, 1400);
  }
}
