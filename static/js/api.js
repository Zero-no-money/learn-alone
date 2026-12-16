async function requestJson(url, options = {}) {
  const resp = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || `HTTP ${resp.status}`);
  }
  return data;
}

export const api = {
  listCourses: () => requestJson("/api/courses"),
  getCourse: (courseId) => requestJson(`/api/courses/${encodeURIComponent(courseId)}`),
  getLesson: (courseId, lessonId) =>
    requestJson(`/api/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`),
  getExam: (courseId, examId) =>
    requestJson(`/api/courses/${encodeURIComponent(courseId)}/exams/${encodeURIComponent(examId)}`),
  setProgress: (payload) =>
    requestJson("/api/progress", { method: "POST", body: JSON.stringify(payload) }),
  recordActiveRecall: (payload) =>
    requestJson("/api/active-recall", { method: "POST", body: JSON.stringify(payload) }),
  saveExamDraft: (payload) =>
    requestJson("/api/exams/draft", { method: "POST", body: JSON.stringify(payload) }),
  submitExam: (payload) =>
    requestJson("/api/exams/submit", { method: "POST", body: JSON.stringify(payload) }),
  listMistakes: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson(`/api/mistakes${suffix}`);
  },
  updateMistake: (id, payload) =>
    requestJson(`/api/mistakes/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  exportWeakTopics: (courseId = null) =>
    requestJson("/api/weak-topics/export", {
      method: "POST",
      body: JSON.stringify(courseId ? { courseId } : {}),
    }),
};
