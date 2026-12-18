/**
 * Learn Alone — Subject Hierarchy Layer
 * Groups chapter-level course packages (e.g. "Đại số tuyến tính — Chương 5: ...")
 * into unified Subjects with ordered Chapters, Lessons, Chapter Exams & Combined Exams,
 * without altering any JSON schema or localStorage keys.
 */

import { getCourseTheme } from "./extras.js";

export function slugifySubject(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "mon-hoc";
}

export function parseCourseTitle(title) {
  const raw = String(title || "").trim();
  // Match patterns like "Đại số tuyến tính — Chương 5: ..." or "Đại số tuyến tính - Chương 5..."
  const m = raw.match(/^(.*?)\s*[—–-]\s*(Chương\s*\d+.*)$/i);
  if (m) {
    const subjectTitle = m[1].trim();
    const chapterTitle = m[2].trim();
    const numMatch = chapterTitle.match(/Chương\s*(\d+)/i);
    return {
      subjectTitle,
      chapterTitle,
      chapterNum: numMatch ? Number(numMatch[1]) : 999,
    };
  }
  const numOnly = raw.match(/Chương\s*(\d+)/i);
  return {
    subjectTitle: raw || "Môn học",
    chapterTitle: raw || "Chương 1",
    chapterNum: numOnly ? Number(numOnly[1]) : 999,
  };
}

export function isCombinedExam(exam) {
  if (!exam) return false;
  if (exam.isCombined === true) return true;
  const id = String(exam.id || "").toLowerCase();
  if (/^(combined|tong-hop|tong_hop|final)/.test(id)) return true;
  const title = String(exam.title || "").toLowerCase();
  return /(đề thi tổng hợp|tổng hợp nhiều chương|tổng hợp liên chương|giữa kỳ|cuối kỳ)/.test(title);
}

export function groupCoursesBySubject(courses = []) {
  const map = new Map();

  courses.forEach((course, idx) => {
    const parsed = parseCourseTitle(course.title);
    const slug = slugifySubject(parsed.subjectTitle);
    const prog = course.progress || {};
    const done =
      typeof course.completedActiveSectionsCount === "number"
        ? course.completedActiveSectionsCount
        : (prog.completedSections || []).length;
    const total = course.sectionCount || 0;
    const exTotal = Number(course.exerciseCount) || (Array.isArray(course.exerciseIds) ? course.exerciseIds.length : 0);
    const exDone =
      typeof course.completedExercisesCount === "number"
        ? course.completedExercisesCount
        : (prog.completedExercises || []).length;
    const openMistakes = prog.openMistakesCount || 0;
    const attempts = Array.isArray(prog.attempts) ? prog.attempts : [];

    if (!map.has(slug)) {
      const theme = getCourseTheme({ id: slug, title: parsed.subjectTitle }, idx);
      map.set(slug, {
        slug,
        title: parsed.subjectTitle,
        theme,
        chapters: [],
        totalLessons: 0,
        totalExams: 0,
        totalExercises: 0,
        completedExercises: 0,
        totalSections: 0,
        completedSections: 0,
        totalEstimatedMinutes: 0,
        lessonsWithTime: 0,
        openMistakesCount: 0,
        bestAttempt: null,
        combinedExams: [],
        chapterExams: [],
        firstCourseId: course.id,
        firstLessonId: course.firstLessonId || null,
      });
    }

    const subj = map.get(slug);
    const chapter = {
      ...course,
      chapterTitle: parsed.chapterTitle,
      chapterNum: parsed.chapterNum,
      doneSections: done,
      totalSections: total,
      pct: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0,
      exerciseCount: exTotal,
      completedExercisesCount: Math.min(exTotal, exDone),
      exercisePct: exTotal > 0 ? Math.min(100, Math.round((Math.min(exTotal, exDone) / exTotal) * 100)) : 0,
    };
    subj.chapters.push(chapter);
    subj.totalLessons += course.lessonCount || (course.lessons || []).length || 0;
    subj.totalExams += course.examCount || (course.exams || []).length || 0;
    subj.totalExercises += exTotal;
    subj.completedExercises += Math.min(exTotal, exDone);
    subj.totalSections += total;
    subj.completedSections += done;
    subj.openMistakesCount += openMistakes;
    (course.lessons || []).forEach((lesson) => {
      const mins = Number(lesson?.estimatedMinutes);
      subj.totalEstimatedMinutes += Number.isFinite(mins) && mins > 0 ? mins : 25;
      subj.lessonsWithTime += 1;
    });

    if (prog.bestAttempt) {
      if (!subj.bestAttempt || prog.bestAttempt.score10 > subj.bestAttempt.score10) {
        subj.bestAttempt = prog.bestAttempt;
      }
    }

    const attemptsByExam = {};
    attempts.forEach((a) => {
      attemptsByExam[a.examId] = attemptsByExam[a.examId] || [];
      attemptsByExam[a.examId].push(a);
    });

    (course.exams || []).forEach((exam) => {
      const item = {
        ...exam,
        courseId: course.id,
        chapterTitle: parsed.chapterTitle,
        chapterNum: parsed.chapterNum,
        subjectTitle: parsed.subjectTitle,
        subjectSlug: slug,
        attempts: attemptsByExam[exam.id] || [],
      };
      if (isCombinedExam(exam)) {
        subj.combinedExams.push(item);
      } else {
        subj.chapterExams.push(item);
      }
    });
  });

  const subjects = Array.from(map.values()).map((subj, idx) => {
    subj.chapters.sort((a, b) => a.chapterNum - b.chapterNum || a.id.localeCompare(b.id));
    subj.chapterExams.sort((a, b) => a.chapterNum - b.chapterNum);
    const firstWithLesson = subj.chapters.find((c) => c.firstLessonId) || subj.chapters[0];
    subj.firstCourseId = firstWithLesson?.id || subj.firstCourseId;
    subj.firstLessonId = firstWithLesson?.firstLessonId || null;
    subj.pct =
      subj.totalSections > 0 ? Math.min(100, Math.round((subj.completedSections / subj.totalSections) * 100)) : 0;
    subj.exercisePct =
      subj.totalExercises > 0 ? Math.min(100, Math.round((subj.completedExercises / subj.totalExercises) * 100)) : 0;
    subj.avgMinutesPerLesson =
      subj.lessonsWithTime > 0 ? Math.max(5, Math.round(subj.totalEstimatedMinutes / subj.lessonsWithTime)) : 20;
    const explicitTheme = subj.chapters.find((c) => c.themeKey)?.themeKey || "";
    subj.theme = getCourseTheme({ id: subj.firstCourseId, slug: subj.slug, title: subj.title, themeKey: explicitTheme }, idx);
    return subj;
  });

  return subjects;
}

export function getSubjectForCourse(courses = [], courseId) {
  const subjects = groupCoursesBySubject(courses);
  return subjects.find((s) => s.chapters.some((c) => c.id === courseId)) || null;
}
