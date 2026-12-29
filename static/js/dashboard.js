import { api } from "./api.js";
import {
  captureBookMorph,
  getLastVisit,
  getStreakInfo,
  loadDeskGoals,
  saveDeskGoals,
} from "./extras.js";
import { icon } from "./icons.js";
import { openNewPromptModal } from "./new_modal.js";
import { escapeHtml } from "./renderer.js";
import { cleanLessonTitle } from "./schema.js";
import { getSrsDueSummary } from "./srs.js";
import { groupCoursesBySubject } from "./subjects.js";
import { practiceLink } from "./practice.js";

function buildLesson(courses, subjects) {
  const last = getLastVisit();
  const previous = courses.find(c => c.id === last?.courseId);
  const resumed = previous?.lessons?.find(l => l.id === last?.lessonId);
  const course = resumed ? previous : courses.find(c => c.lessons?.length);
  if (!course) return "";
  const lesson = resumed || course.lessons.find(l => l.id === course.firstLessonId) || course.lessons[0];
  const section = resumed && lesson.sections?.find(s => s.id === last.sectionId);
  const subject = subjects.find(s => s.chapters.some(ch => ch.id === course.id));
  const chapter = subject.chapters.find(ch => ch.id === course.id);
  const title = cleanLessonTitle(lesson.title).replace(/^Bài\s+\d+\s*[:.–-]\s*/i, "");
  const href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lesson.id)}`
    + (section ? `?section=${encodeURIComponent(section.id)}` : "");
  const quick = practiceLink(chapter);
  const chapterName = chapter.chapterTitle.split(":")[0];
  return `
    <section class="study-feature" aria-label="${resumed ? "Tiếp tục học" : "Bài học đầu tiên"}">
      <div class="study-copy">
        <div class="study-kicker">${icon("openBook")} ${escapeHtml(subject.title)} <b>·</b> ${escapeHtml(chapterName)}</div>
        <h1>${escapeHtml(title)}</h1>
        <div class="study-meta">
          ${section ? `<span>${escapeHtml(section.title)}</span>` : `
            ${lesson.estimatedMinutes ? `<span>${icon("clock")} ${lesson.estimatedMinutes} phút</span>` : ""}
            ${lesson.sections?.length ? `<span>${icon("layers")} ${lesson.sections.length} mục</span>` : ""}`}
        </div>
        <div class="study-actions">
          <a class="study-start" href="${href}">${resumed ? "Học tiếp" : "Bắt đầu học"} ${icon("arrowRight")}</a>
          ${quick ? `<a class="study-quick" href="${escapeHtml(quick.href)}">${icon("edit3")} ${quick.label}</a>` : ""}
        </div>
      </div>
    </section>`;
}

function buildToday() {
  const streak = getStreakInfo();
  return `
    <aside class="study-today" aria-label="Hoạt động học tập">
      <div class="study-row">
        <h2>Chuỗi học tập</h2>
        <strong class="study-fire">
          <svg width="19" height="21" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#ff802e" d="M11 1c2 5-3 7-2 11-2-1-2-3-2-5-8 8-2 16 5 16s13-7 5-17c0 3-1 4-2 4 1-5-2-8-4-9Z"/>
            <path fill="#ffd262" d="M12 22c-4 0-5-5-2-7 0 1 1 2 1 2s2-2 2-5c4 5 3 10-1 10Z"/>
          </svg>${streak.current} ngày
        </strong>
      </div>
      <div class="study-week">
        ${streak.week.map(d => {
          const state = `${d.today ? "Hôm nay" : d.label} (${d.dateLabel}) · ${d.done ? "Đã học" : "Chưa học"}`;
          return `<span class="${d.done ? "studied" : ""} ${d.today ? "today" : ""}" title="${state}" aria-label="${state}">
            <small>${d.label}</small><i>${d.done ? icon("check") : d.dateLabel.split("/")[0]}</i>
          </span>`;
        }).join("")}
      </div>
      <div class="study-row"><h2>${icon("target")} Mục tiêu hôm nay</h2><span id="desk-sticky-status"></span></div>
      <ul id="desk-goal-list" aria-live="polite"></ul>
      <form id="desk-goal-form" autocomplete="off">
        <input id="desk-goal-input" type="text" maxlength="120" placeholder="Thêm mục tiêu…" aria-label="Thêm mục tiêu hôm nay" required>
        <button type="submit" aria-label="Thêm mục tiêu">${icon("plus")}</button>
      </form>
    </aside>`;
}

function buildReviews(courses) {
  const { totalTracked, dueCount, firstDue } = getSrsDueSummary(courses);
  if (!totalTracked) return "";
  if (!firstDue || !dueCount) return `<div class="study-review">${icon("checkCircle")} Đã ôn xong thẻ hôm nay</div>`;
  const href = `#/course/${encodeURIComponent(firstDue.courseId)}/lesson/${encodeURIComponent(firstDue.lessonId)}?section=${encodeURIComponent(firstDue.sectionId || "")}`;
  return `<a class="study-review" href="${href}">${icon("sparkles")} Ôn ${dueCount} thẻ đến hạn ${icon("arrowRight")}</a>`;
}

function gradeTagClass(letter) {
  if (!letter) return "tag";
  if (letter.startsWith("A")) return "tag tag-success";
  if (letter.startsWith("B")) return "tag tag-primary";
  if (letter.startsWith("C") || letter.startsWith("D")) return "tag tag-warning";
  return "tag tag-danger";
}

export async function renderDashboard(root, { showToast, refreshMistakeBadge }) {
  try {
    const { courses, warnings } = await api.listCourses();
    await refreshMistakeBadge();

    const subjects = groupCoursesBySubject(courses);
    const warningsHtml = warnings.length
      ? `<div class="warning-banner">
          <strong>Cảnh báo học liệu (${warnings.length} lỗi cục bộ):</strong>
          <ul style="margin:6px 0 0;padding-left:18px;">${warnings
            .slice(0, 8)
            .map(
              (w) =>
                `<li><code>${escapeHtml(w.courseDir || "")}/${escapeHtml(w.file)}</code> (${escapeHtml(w.path)}): ${escapeHtml(w.message)}</li>`
            )
            .join("")}</ul>
        </div>`
      : "";

    const subjectCardsHtml = subjects.map((subj, index) => {
      const slug = encodeURIComponent(subj.slug);
      const href = `#/subject/${slug}`;
      const code = subj.chapters[0]?.code || "";
      const art = code === "MAT1093" || (code !== "MAT1041" && index % 2) ? "vectors" : "curve";
      const chapters = subj.chapters.map(ch => {
        const link = ch.firstLessonId
          ? `#/course/${encodeURIComponent(ch.id)}/lesson/${encodeURIComponent(ch.firstLessonId)}` : href;
        return `<li>
          <a href="${link}">${escapeHtml(ch.chapterTitle)} <small>${ch.pct}%</small></a>
          ${ch.exerciseCount ? `<a class="study-practice-link" href="#/exercises/course/${encodeURIComponent(ch.id)}">Bài tập ${ch.completedExercisesCount}/${ch.exerciseCount}</a>` : ""}
        </li>`;
      }).join("");
      return `
        <article class="study-subject ${art}" data-subject-slug="${escapeHtml(subj.slug)}">
          <div class="study-preview">
            <small>${escapeHtml(code)}</small>
            <h3><a href="${href}">${escapeHtml(subj.title)}</a></h3>
            <div>${subj.chapters.length} chương · ${subj.totalLessons} bài học · ${subj.totalExams} đề thi</div>
          </div>
          <div class="study-mastery">
            <div class="study-row"><span>${subj.completedSections}/${subj.totalSections} mục thành thạo</span><strong>${subj.pct}%</strong></div>
            <div class="study-track"><i style="width:${subj.pct}%"></i></div>
          </div>
          <div class="study-links">
            <a href="${href}">${icon("openBook")} Vào học</a>
            <a href="#/exercises/subject/${slug}">${icon("edit3")} Bài tập</a>
            <a href="${href}?tab=exams">${icon("clipboard")} Luyện đề</a>
          </div>
          <details class="study-chapters">
            <summary>Các chương ${icon("chevronDown")}</summary>
            <ul>${chapters}</ul>
            ${subj.bestAttempt ? `<span>Điểm cao nhất · ${subj.bestAttempt.score10}/10</span>` : ""}
            ${subj.openMistakesCount ? `<a href="#/mistakes">${subj.openMistakesCount} lỗi cần ôn</a>` : ""}
          </details>
        </article>`;
    }).join("");

    const combinedExams = subjects.flatMap((s) => s.combinedExams);
    const combinedHtml = combinedExams.length
      ? `<div class="exam-hub-grid">
          ${combinedExams
            .map((ex) => {
              const best = ex.attempts?.length
                ? ex.attempts.reduce((a, b) => (b.score10 > a.score10 ? b : a), ex.attempts[0])
                : null;
              return `
                <article class="card exam-hub-card">
                  <div class="exam-hub-top">
                    <span class="tag tag-primary">${escapeHtml(ex.subjectTitle)}</span>
                    <span class="tag">${icon("clock")} ${ex.durationMinutes}p · ${ex.totalPoints}đ</span>
                    ${best ? `<span class="${gradeTagClass(best.letter)}">${best.score10}/10</span>` : ""}
                  </div>
                  <h3 class="exam-hub-title">${escapeHtml(ex.title)}</h3>
                  <div class="exam-hub-foot">
                    <span>${ex.questionCount} câu hỏi tổng hợp</span>
                    <a class="btn btn-primary btn-xs" href="#/course/${encodeURIComponent(ex.courseId)}/exam/${encodeURIComponent(ex.id)}">
                      ${icon("clipboard")} Làm đề →
                    </a>
                  </div>
                </article>`;
            })
            .join("")}
        </div>`
      : "";

    root.innerHTML = `<div class="page-enter study-home">
      ${warningsHtml}
      <div class="study-overview">
        ${buildLesson(courses, subjects)}
        ${buildToday()}
      </div>
      ${buildReviews(courses)}
      <div class="study-row study-heading">
        <h2>Môn học của bạn</h2>
        <button id="btn-open-new-modal" type="button">${icon("plus")} Thêm học liệu</button>
      </div>
      <div class="study-grid">${subjectCardsHtml}</div>
      <footer class="study-footer">
        <h2>Luyện thi tổng hợp</h2>
        <button type="button" id="btn-quick-combined">${icon("plus")} Tạo đề</button>
      </footer>
      ${combinedHtml}
    </div>`;

    root.querySelector("#btn-open-new-modal")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "add", showToast });
    });

    root.querySelector("#btn-quick-combined")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "combined", showToast });
    });

    root.querySelectorAll(".study-subject").forEach(card => {
      card.querySelectorAll('a[href^="#/subject/"]').forEach(link => {
        link.addEventListener("click", () => captureBookMorph(card, card.dataset.subjectSlug));
      });
    });

    const goalList = root.querySelector("#desk-goal-list");
    const goalInput = root.querySelector("#desk-goal-input");
    const goalStatus = root.querySelector("#desk-sticky-status");
    const goals = loadDeskGoals();
    function renderGoals() {
      goalStatus.textContent = goals.length ? `${goals.filter(g => g.done).length}/${goals.length}` : "";
      goalList.innerHTML = goals.map((g, i) => `
        <li>
          <label>
            <input type="checkbox" data-index="${i}" ${g.done ? "checked" : ""}>
            <span>${escapeHtml(g.text)}</span>
          </label>
          <button type="button" data-index="${i}" aria-label="Xóa mục tiêu ${escapeHtml(g.text)}">${icon("x")}</button>
        </li>`).join("");
    }
    renderGoals();

    root.querySelector("#desk-goal-form").addEventListener("submit", event => {
      event.preventDefault();
      const text = goalInput.value.trim();
      if (!text) return;
      goals.push({ id: `g-${Date.now().toString(36)}`, text, done: false });
      saveDeskGoals(goals);
      renderGoals();
      goalInput.value = "";
      goalInput.focus();
      goalList.scrollTop = goalList.scrollHeight;
    });
    goalList.addEventListener("change", event => {
      const box = event.target;
      goals[Number(box.dataset.index)].done = box.checked;
      saveDeskGoals(goals);
      goalStatus.textContent = `${goals.filter(g => g.done).length}/${goals.length}`;
    });
    goalList.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      goals.splice(Number(button.dataset.index), 1);
      saveDeskGoals(goals);
      renderGoals();
      goalInput.focus();
    });
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải danh sách môn học: ${escapeHtml(err.message)}</div>`;
  }
}
