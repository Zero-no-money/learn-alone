import { api } from "./api.js";
import { icon } from "./icons.js";
import { enhanceAcademicDom, escapeHtml, renderMarkdownHtml } from "./renderer.js";
import { cleanLessonTitle } from "./schema.js";
import { getSubjectForCourse } from "./subjects.js";

const EXAM_DURATION_PRESETS = [45, 60, 90];
const DURATION_PREF_KEY = "uet_exam_duration_pref";

function loadDurationPref(fallback = 60) {
  try {
    const val = Number(localStorage.getItem(DURATION_PREF_KEY));
    if (EXAM_DURATION_PRESETS.includes(val)) return val;
  } catch {
    // ignore storage errors
  }
  return EXAM_DURATION_PRESETS.includes(fallback) ? fallback : 60;
}

function saveDurationPref(mins) {
  try {
    localStorage.setItem(DURATION_PREF_KEY, String(mins));
  } catch {
    // ignore storage errors
  }
}

function formatTime(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function vnuGradeFromScore(score10) {
  const s = Math.round(Math.max(0, Math.min(10, score10)) * 100) / 100;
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

export async function renderExamListView(root, { courseId }) {
  try {
    const course = await api.getCourse(courseId);
    const { courses: allCourses = [] } = await api.listCourses().catch(() => ({ courses: [] }));
    const ownerSubject = getSubjectForCourse(allCourses, courseId);
    const backHref = ownerSubject ? `#/subject/${encodeURIComponent(ownerSubject.slug)}?tab=exams` : "#/";
    const backLabel = ownerSubject ? `${ownerSubject.title} (Đề luyện)` : "Môn học";
    let selectedDuration = loadDurationPref(60);
    const attemptsByExam = {};
    (course.attempts || []).forEach((a) => {
      attemptsByExam[a.examId] = attemptsByExam[a.examId] || [];
      attemptsByExam[a.examId].push(a);
    });

    const cards = (course.exams || []).length
      ? course.exams
          .map((e) => {
            const hist = attemptsByExam[e.id] || [];
            const diff = e.difficultyBreakdown || {};
            const qCount = Math.max(1, Number(e.questionCount) || 1);
            const targetSec = Math.round((selectedDuration * 60) / qCount);
            return `
              <article class="card course-card" data-exam-card="${escapeHtml(e.id)}" data-qcount="${qCount}">
                <div class="course-code-row">
                  <span class="tag tag-primary">${icon("clock")} ${e.durationMinutes} phút · ${e.totalPoints}đ</span>
                  <span class="tag ${e.examStyle === "open_book" ? "tag-success" : "tag-warning"}">
                    ${e.examStyle === "open_book" ? "Đề mở" : "Đề đóng"}
                  </span>
                </div>
                <div>
                  <h2 class="course-title">${escapeHtml(cleanLessonTitle(e.title))}</h2>
                </div>
                <div style="font-size:0.8rem;color:var(--text-muted);">
                  ${e.questionCount} câu · Nền tảng ${diff.foundation || 0} · Vận dụng ${diff.application || 0} · Nâng cao ${diff.advanced || 0}
                </div>
                <div class="exam-card-pace-hint" data-pace-hint="${escapeHtml(e.id)}">
                  Áp lực mục tiêu (${selectedDuration}p): <strong>≈ ${formatTime(targetSec)} / câu</strong>
                </div>
                ${
                  hist.length
                    ? `<div style="font-size:0.82rem;color:var(--text-secondary);">Gần nhất: <strong>${hist[0].score10}/10 (${escapeHtml(hist[0].letter)})</strong> · ${hist.length} lần làm</div>`
                    : ""
                }
                <div class="card-actions">
                  <a class="btn btn-primary btn-sm btn-start-exam" data-exam-id="${escapeHtml(e.id)}" href="#/course/${encodeURIComponent(courseId)}/exam/${encodeURIComponent(e.id)}?duration=${selectedDuration}">${icon("clipboard")} Bắt đầu làm đề (${selectedDuration}p)</a>
                </div>
              </article>
            `;
          })
          .join("")
      : `<div class="empty-box">Chưa có đề thi nào cho môn này.</div>`;

    const presetBtnsHtml = EXAM_DURATION_PRESETS.map(
      (m) =>
        `<button type="button" class="pacing-preset-btn ${m === selectedDuration ? "active" : ""}" data-preset-min="${m}">${m} phút</button>`
    ).join("");

    const firstLesson = course.lessons?.[0]?.id;
    root.innerHTML = `<div class="page-enter">
      <div class="breadcrumb">
        <a href="${backHref}">${icon("arrowLeft")} ${escapeHtml(backLabel)}</a>
        <span>/</span>
        <span>${escapeHtml(course.title)}</span>
      </div>
      <div class="page-header">
        <div>
          <h1>Phòng thi — ${escapeHtml(course.title)}</h1>
        </div>
        ${
          firstLesson
            ? `<a class="btn btn-secondary btn-sm" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(firstLesson)}">${icon("book")} Học bài</a>`
            : ""
        }
      </div>
      <div class="exam-preset-toolbar" role="group" aria-label="Chọn thời lượng bấm giờ phòng thi">
        <span class="exam-preset-label">${icon("clock")} Chọn thời lượng đếm ngược (Pacing Timer):</span>
        <div class="pacing-preset-group">${presetBtnsHtml}</div>
      </div>
      <div class="course-grid">${cards}</div>
    </div>`;

    root.querySelectorAll(".exam-preset-toolbar .pacing-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mins = Number(btn.dataset.presetMin);
        if (!EXAM_DURATION_PRESETS.includes(mins)) return;
        selectedDuration = mins;
        saveDurationPref(mins);
        root.querySelectorAll(".exam-preset-toolbar .pacing-preset-btn").forEach((b) => {
          b.classList.toggle("active", Number(b.dataset.presetMin) === mins);
        });
        root.querySelectorAll("[data-exam-card]").forEach((card) => {
          const eid = card.dataset.examCard;
          const qCount = Math.max(1, Number(card.dataset.qcount) || 1);
          const targetSec = Math.round((mins * 60) / qCount);
          const hint = card.querySelector(`[data-pace-hint="${CSS.escape(eid)}"]`);
          if (hint) {
            hint.innerHTML = `Áp lực mục tiêu (${mins}p): <strong>≈ ${formatTime(targetSec)} / câu</strong>`;
          }
          const startBtn = card.querySelector(".btn-start-exam");
          if (startBtn) {
            startBtn.href = `#/course/${encodeURIComponent(courseId)}/exam/${encodeURIComponent(eid)}?duration=${mins}`;
            startBtn.innerHTML = `${icon("clipboard")} Bắt đầu làm đề (${mins}p)`;
          }
        });
      });
    });
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải phòng thi: ${escapeHtml(err.message)}</div>`;
  }
}

export async function renderExamRoom(
  root,
  { courseId, examId, initialDurationMinutes = 0, showToast, refreshMistakeBadge, onCleanup }
) {
  let timerHandle = null;
  let draftTimeout = null;
  let handleTimerVisibility = null;
  const clearTimers = () => {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
    if (draftTimeout) {
      clearTimeout(draftTimeout);
      draftTimeout = null;
    }
    if (handleTimerVisibility) {
      document.removeEventListener("visibilitychange", handleTimerVisibility);
      handleTimerVisibility = null;
    }
  };
  onCleanup(clearTimers);

  try {
    const { course, exam, draft } = await api.getExam(courseId, examId);
    const hasExplicitPreset = EXAM_DURATION_PRESETS.includes(initialDurationMinutes);
    let selectedMinutes = hasExplicitPreset
      ? initialDurationMinutes
      : loadDurationPref(exam.durationMinutes || 60);
    if (hasExplicitPreset) saveDurationPref(selectedMinutes);
    let selectedTotalSeconds = selectedMinutes * 60;

    let phase = "taking"; // "taking" | "grading" | "done"
    let timedMode = true;
    let paused = false;
    let remainingSeconds = hasExplicitPreset
      ? selectedTotalSeconds
      : (draft?.remainingSeconds != null && draft.remainingSeconds <= selectedTotalSeconds
          ? draft.remainingSeconds
          : selectedTotalSeconds);
    let elapsedSeconds = Math.max(0, selectedTotalSeconds - remainingSeconds);
    let deadlineAt = Date.now() + remainingSeconds * 1000;
    let elapsedBase = elapsedSeconds;
    let resumeStartedAt = Date.now();
    const syncWallClock = () => {
      if (phase !== "taking" || !timedMode || paused) return;
      const now = Date.now();
      remainingSeconds = Math.max(0, Math.ceil((deadlineAt - now) / 1000));
      elapsedSeconds = elapsedBase + Math.max(0, Math.floor((now - resumeStartedAt) / 1000));
    };
    const answers = { ...(draft?.answers || {}) };
    const flagged = new Set(draft?.flagged || []);
    const checkedRubric = {};
    const mistakeNotes = {};
    let savedAttempt = null;

    const totalQuestions = (exam.questions || []).length;
    const countAnsweredQuestions = () =>
      (exam.questions || []).filter((q) => Boolean(answers[q.id] && String(answers[q.id]).trim())).length;

    const getPacingSnapshot = () => {
      const answeredCount = countAnsweredQuestions();
      const targetPerQ = totalQuestions > 0 ? Math.round(selectedTotalSeconds / totalQuestions) : 0;
      const avgSec = answeredCount > 0 ? Math.round(elapsedSeconds / answeredCount) : null;
      let paceState = "neutral";
      if (avgSec !== null && targetPerQ > 0) {
        if (avgSec <= targetPerQ) paceState = "good";
        else if (avgSec <= targetPerQ * 1.25) paceState = "warn";
        else paceState = "over";
      }
      const pctRemaining =
        selectedTotalSeconds > 0 ? Math.max(0, Math.min(100, (remainingSeconds / selectedTotalSeconds) * 100)) : 0;
      return { answeredCount, targetPerQ, avgSec, paceState, pctRemaining };
    };

    const updatePacingUi = () => {
      const snap = getPacingSnapshot();
      const timerEl = document.getElementById("exam-timer-val");
      if (timerEl) {
        timerEl.textContent = timedMode ? formatTime(remainingSeconds) : "Không bấm giờ";
        timerEl.classList.toggle("urgent", timedMode && remainingSeconds <= 300);
      }

      const avgEl = document.getElementById("exam-avg-per-q");
      if (avgEl) {
        avgEl.classList.remove("pace-good", "pace-warn", "pace-over", "pace-neutral");
        avgEl.classList.add(`pace-${snap.paceState}`);
        if (snap.avgSec !== null) {
          avgEl.textContent = `${formatTime(snap.avgSec)} / câu`;
        } else if (elapsedSeconds > 0) {
          avgEl.textContent = `${formatTime(elapsedSeconds)} (câu đầu)`;
        } else {
          avgEl.textContent = `00:00 / câu`;
        }
      }

      const metaEl = document.getElementById("exam-answered-meta");
      if (metaEl) {
        metaEl.textContent = `Đã làm ${snap.answeredCount}/${totalQuestions} câu · Mục tiêu ${formatTime(snap.targetPerQ)}/câu`;
      }

      const fillEl = document.getElementById("exam-pacing-fill");
      if (fillEl) {
        fillEl.style.width = `${timedMode ? snap.pctRemaining.toFixed(2) : 100}%`;
        fillEl.classList.toggle("is-warn", timedMode && snap.pctRemaining <= 25 && snap.pctRemaining > 10);
        fillEl.classList.toggle("is-urgent", timedMode && snap.pctRemaining <= 10);
      }
    };

    const scheduleDraftSave = () => {
      if (phase !== "taking") return;
      if (draftTimeout) clearTimeout(draftTimeout);
      draftTimeout = setTimeout(() => {
        api
          .saveExamDraft({
            courseId,
            examId,
            answers,
            flagged: Array.from(flagged),
            remainingSeconds: timedMode ? remainingSeconds : null,
          })
          .catch(() => {});
      }, 600);
    };

    const startTimer = () => {
      if (timerHandle) clearInterval(timerHandle);
      deadlineAt = Date.now() + remainingSeconds * 1000;
      elapsedBase = elapsedSeconds;
      resumeStartedAt = Date.now();
      const tickWallClock = () => {
        if (phase !== "taking" || !timedMode || paused) return;
        syncWallClock();
        updatePacingUi();
        if (remainingSeconds === 0) {
          clearTimers();
          showToast("Hết giờ làm bài! Chuyển sang bước chấm điểm & đối chiếu lời giải.");
          enterGradingPhase();
        }
      };
      if (handleTimerVisibility) {
        document.removeEventListener("visibilitychange", handleTimerVisibility);
      }
      handleTimerVisibility = () => {
        if (!document.hidden) tickWallClock();
      };
      document.addEventListener("visibilitychange", handleTimerVisibility);
      timerHandle = setInterval(tickWallClock, 500);
    };

    const computeLiveGrading = () => {
      let earned = 0;
      const perQuestion = {};
      for (const q of exam.questions || []) {
        if (q.type === "mcq") {
          const ok = answers[q.id] && answers[q.id] === q.correctOptionId;
          const pts = ok ? Number(q.points) : 0;
          earned += pts;
          perQuestion[q.id] = { earned: pts, max: Number(q.points), full: ok };
        } else {
          const checkedSet = new Set(checkedRubric[q.id] || []);
          let pts = 0;
          for (const r of q.rubric || []) {
            if (checkedSet.has(r.id)) pts += Number(r.points);
          }
          pts = Math.min(Number(q.points), Math.round(pts * 100) / 100);
          earned += pts;
          perQuestion[q.id] = { earned: pts, max: Number(q.points), full: pts >= Number(q.points) - 1e-6 };
        }
      }
      const totalPts = Number(exam.totalPoints || 10);
      const score10 = totalPts > 0 ? (earned / totalPts) * 10 : 0;
      return { earned: Math.round(earned * 100) / 100, totalPts, vnu: vnuGradeFromScore(score10), perQuestion };
    };

    const enterGradingPhase = () => {
      phase = "grading";
      clearTimers();
      paint();
    };

    const paint = () => {
      const diffLabel = { foundation: "Nền tảng", application: "Vận dụng", advanced: "Nâng cao (9–10đ)" };
      const typeLabel = { mcq: "Trắc nghiệm", true_false_explain: "Đúng/Sai + Giải thích", essay: "Tự luận / Code" };

      if (phase === "taking") {
        const navBtns = (exam.questions || [])
          .map((q) => {
            const isAns = Boolean(answers[q.id] && String(answers[q.id]).trim());
            const isFlag = flagged.has(q.id);
            return `<button class="q-nav-btn ${isAns ? "answered" : ""} ${isFlag ? "flagged" : ""}" data-nav-qid="${escapeHtml(q.id)}" data-qnum="${escapeHtml(q.number)}" data-jump="q-${escapeHtml(q.id)}" type="button">${q.number}${isFlag ? "•" : ""}</button>`;
          })
          .join("");

        const qHtml = (exam.questions || [])
          .map((q) => {
            const inputBlock =
              q.type === "mcq"
                ? (q.options || [])
                    .map(
                      (opt) => `
                        <label class="mcq-option ${answers[q.id] === opt.id ? "selected" : ""}">
                          <input type="radio" name="mcq-${escapeHtml(q.id)}" value="${escapeHtml(opt.id)}" data-qid="${escapeHtml(q.id)}" ${answers[q.id] === opt.id ? "checked" : ""} />
                          <div class="md-body"><strong>${escapeHtml(opt.id.toUpperCase())}.</strong> ${renderMarkdownHtml(opt.text)}</div>
                        </label>
                      `
                    )
                    .join("")
                : `<textarea class="answer-textarea essay-input" data-qid="${escapeHtml(q.id)}" placeholder="Nhập lời giải, bước tính toán, chứng minh hoặc giả mã/code...">${escapeHtml(answers[q.id] || "")}</textarea>`;

            return `
              <article class="section-card" id="q-${escapeHtml(q.id)}">
                <div class="section-header">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    <span class="tag tag-primary">Câu ${q.number} · ${q.points}đ</span>
                    <span class="tag">${typeLabel[q.type] || q.type}</span>
                    <span class="tag">${diffLabel[q.difficulty] || q.difficulty}</span>
                  </div>
                  <button class="btn btn-ghost btn-xs btn-flag-q" data-qid="${escapeHtml(q.id)}" type="button">
                    ${icon("flag")} ${flagged.has(q.id) ? "Bỏ gắn cờ" : "Gắn cờ"}
                  </button>
                </div>
                <div class="md-body" style="margin-bottom:14px;">${renderMarkdownHtml(q.promptMarkdown)}</div>
                ${inputBlock}
              </article>
            `;
          })
          .join("");

        const presetBtnsHtml = EXAM_DURATION_PRESETS.map(
          (m) =>
            `<button type="button" class="pacing-preset-btn ${m === selectedMinutes ? "active" : ""}" data-preset-min="${m}">${m}p</button>`
        ).join("");
        const initialSnap = getPacingSnapshot();

        root.innerHTML = `
          <div class="breadcrumb">
            <a href="#/course/${encodeURIComponent(courseId)}/exams">${icon("arrowLeft")} ${escapeHtml(course.title)}</a>
          </div>
          <div class="page-header">
            <div>
              <h1>${escapeHtml(cleanLessonTitle(exam.title))}</h1>
              <p>${exam.examStyle === "open_book" ? "Đề mở (được dùng tài liệu giấy)" : "Đề đóng (không dùng tài liệu)"} · Thang ${exam.totalPoints} điểm</p>
            </div>
          </div>

          <div class="exam-sticky-bar">
            <div class="exam-pacing-left">
              <div>
                <div class="pacing-kicker">Thời gian còn lại</div>
                <div id="exam-timer-val" class="timer-display ${remainingSeconds <= 300 ? "urgent" : ""}">
                  ${timedMode ? formatTime(remainingSeconds) : "Không bấm giờ"}
                </div>
              </div>
              <div class="pacing-preset-wrap" role="group" aria-label="Chọn thời lượng thi">
                <div class="pacing-kicker">Thời lượng</div>
                <div class="pacing-preset-group">${presetBtnsHtml}</div>
              </div>
              <div class="exam-pacing-stat">
                <div class="pacing-kicker">TB đã dùng / câu</div>
                <div id="exam-avg-per-q" class="pacing-avg-val pace-${initialSnap.paceState}">
                  ${
                    initialSnap.avgSec !== null
                      ? `${formatTime(initialSnap.avgSec)} / câu`
                      : elapsedSeconds > 0
                      ? `${formatTime(elapsedSeconds)} (câu đầu)`
                      : "00:00 / câu"
                  }
                </div>
                <div id="exam-answered-meta" class="pacing-sub-meta">
                  Đã làm ${initialSnap.answeredCount}/${totalQuestions} câu · Mục tiêu ${formatTime(initialSnap.targetPerQ)}/câu
                </div>
              </div>
            </div>
            <div class="exam-pacing-actions">
              <button id="btn-toggle-pause" class="btn btn-secondary btn-xs" type="button">
                ${icon(paused ? "play" : "pause")} ${paused ? "Tiếp tục" : "Tạm dừng"}
              </button>
              <button id="btn-toggle-mode" class="btn btn-ghost btn-xs" type="button">${timedMode ? "Tắt bấm giờ" : "Bật bấm giờ"}</button>
              <button id="btn-finish-exam" class="btn btn-primary btn-sm" type="button">Nộp bài &amp; Chấm điểm</button>
            </div>
            <div class="exam-pacing-track" aria-hidden="true">
              <div id="exam-pacing-fill" class="exam-pacing-fill" style="width:${initialSnap.pctRemaining.toFixed(2)}%"></div>
            </div>
          </div>

          <div class="q-nav-grid">${navBtns}</div>
          ${qHtml}
        `;

        enhanceAcademicDom(root);

        const syncNavBtn = (qid) => {
          const btn = root.querySelector(`.q-nav-btn[data-nav-qid="${CSS.escape(qid)}"]`);
          if (!btn) return;
          const isAns = Boolean(answers[qid] && String(answers[qid]).trim());
          const isFlag = flagged.has(qid);
          btn.classList.toggle("answered", isAns);
          btn.classList.toggle("flagged", isFlag);
          btn.textContent = `${btn.dataset.qnum}${isFlag ? "•" : ""}`;
        };

        root.querySelectorAll(".q-nav-btn").forEach((b) =>
          b.addEventListener("click", () => {
            document.getElementById(b.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" });
          })
        );
        root.querySelectorAll("input[type='radio'][data-qid]").forEach((radio) => {
          radio.addEventListener("change", () => {
            const qid = radio.dataset.qid;
            answers[qid] = radio.value;
            const qCard = document.getElementById(`q-${qid}`);
            qCard?.querySelectorAll(".mcq-option").forEach((lbl) => {
              const inp = lbl.querySelector("input[type='radio']");
              lbl.classList.toggle("selected", Boolean(inp?.checked));
            });
            syncNavBtn(qid);
            updatePacingUi();
            scheduleDraftSave();
          });
        });
        root.querySelectorAll(".essay-input").forEach((ta) => {
          ta.addEventListener("input", () => {
            answers[ta.dataset.qid] = ta.value;
            syncNavBtn(ta.dataset.qid);
            updatePacingUi();
            scheduleDraftSave();
          });
        });
        root.querySelectorAll(".exam-sticky-bar .pacing-preset-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const mins = Number(btn.dataset.presetMin);
            if (!EXAM_DURATION_PRESETS.includes(mins)) return;
            selectedMinutes = mins;
            selectedTotalSeconds = mins * 60;
            remainingSeconds = selectedTotalSeconds;
            elapsedSeconds = 0;
            elapsedBase = 0;
            deadlineAt = Date.now() + remainingSeconds * 1000;
            resumeStartedAt = Date.now();
            timedMode = true;
            paused = false;
            saveDurationPref(mins);
            root.querySelectorAll(".exam-sticky-bar .pacing-preset-btn").forEach((b) => {
              b.classList.toggle("active", Number(b.dataset.presetMin) === mins);
            });
            const pauseBtn = root.querySelector("#btn-toggle-pause");
            if (pauseBtn) pauseBtn.innerHTML = `${icon("pause")} Tạm dừng`;
            const modeBtn = root.querySelector("#btn-toggle-mode");
            if (modeBtn) modeBtn.textContent = "Tắt bấm giờ";
            updatePacingUi();
            scheduleDraftSave();
            showToast(`Đã đặt bộ đếm ngược ${mins} phút`);
          });
        });
        root.querySelectorAll(".btn-flag-q").forEach((btn) => {
          btn.addEventListener("click", () => {
            const qid = btn.dataset.qid;
            if (flagged.has(qid)) flagged.delete(qid);
            else flagged.add(qid);
            btn.innerHTML = `${icon("flag")} ${flagged.has(qid) ? "Bỏ gắn cờ" : "Gắn cờ"}`;
            syncNavBtn(qid);
            scheduleDraftSave();
          });
        });
        root.querySelector("#btn-toggle-pause")?.addEventListener("click", (e) => {
          if (!paused) {
            syncWallClock();
            elapsedBase = elapsedSeconds;
            paused = true;
          } else {
            deadlineAt = Date.now() + remainingSeconds * 1000;
            resumeStartedAt = Date.now();
            paused = false;
          }
          e.currentTarget.innerHTML = `${icon(paused ? "play" : "pause")} ${paused ? "Tiếp tục" : "Tạm dừng"}`;
        });
        root.querySelector("#btn-toggle-mode")?.addEventListener("click", (e) => {
          timedMode = !timedMode;
          if (timedMode && !paused) {
            deadlineAt = Date.now() + remainingSeconds * 1000;
            elapsedBase = elapsedSeconds;
            resumeStartedAt = Date.now();
          }
          e.currentTarget.textContent = timedMode ? "Tắt bấm giờ" : "Bật bấm giờ";
          updatePacingUi();
        });
        root.querySelector("#btn-finish-exam")?.addEventListener("click", enterGradingPhase);
        updatePacingUi();
        return;
      }

      // Grading / Done phase
      const live = computeLiveGrading();
      const isDone = phase === "done";

      const reviewCards = (exam.questions || [])
        .map((q) => {
          const qr = live.perQuestion[q.id];
          const isMcq = q.type === "mcq";
          const rubricHtml = isMcq
            ? `<div class="rubric-box">
                <strong>Chấm tự động trắc nghiệm:</strong>
                Bạn chọn <code>${escapeHtml((answers[q.id] || "chưa chọn").toUpperCase())}</code> ·
                Đáp án đúng: <code>${escapeHtml((q.correctOptionId || "").toUpperCase())}</code> →
                <strong>${qr.earned}/${qr.max} điểm</strong>
              </div>`
            : `<div class="rubric-box">
                <strong style="display:inline-flex;align-items:center;gap:6px;margin-bottom:4px;">${icon("clipboard")} Biểu điểm chi tiết (tích ý bài làm đạt được):</strong>
                ${(q.rubric || [])
                  .map((r) => {
                    const checked = (checkedRubric[q.id] || []).includes(r.id);
                    return `
                      <label class="rubric-item">
                        <input type="checkbox" class="rubric-cb" data-qid="${escapeHtml(q.id)}" data-rid="${escapeHtml(r.id)}" ${checked ? "checked" : ""} ${isDone ? "disabled" : ""} />
                        <span><strong>+${r.points}đ</strong> — ${escapeHtml(r.criterion)}</span>
                      </label>
                    `;
                  })
                  .join("")}
              </div>`;

          const noteBox =
            !isDone
              ? `<div class="mistake-note-wrap ${qr.full ? "hidden" : ""}" data-note-wrap="${escapeHtml(q.id)}" style="margin-top:10px;">
                  <label style="font-size:0.82rem;color:var(--text-muted);display:block;margin-bottom:4px;">Ghi chú nguyên nhân mất điểm (lưu vào Sổ lỗi sai):</label>
                  <input type="text" class="text-input mistake-note-input" data-qid="${escapeHtml(q.id)}" value="${escapeHtml(mistakeNotes[q.id] || "")}" placeholder="vd: Nhầm công thức, thiếu điều kiện biên..." />
                </div>`
              : "";

          return `
            <article class="section-card">
              <div class="section-header">
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                  <span class="tag tag-primary">Câu ${q.number}</span>
                  <span class="tag ${qr.full ? "tag-success" : "tag-danger"}" data-score-badge="${escapeHtml(q.id)}">${qr.earned} / ${qr.max} điểm</span>
                </div>
                ${
                  q.relatedLessonId
                    ? `<a class="btn btn-ghost btn-xs" data-theory-ref="1" data-course-id="${escapeHtml(courseId)}" data-lesson-id="${escapeHtml(q.relatedLessonId)}" data-section-id="${escapeHtml(q.relatedSectionId || "")}" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(q.relatedLessonId)}?section=${encodeURIComponent(q.relatedSectionId || "")}">${icon("book")} Xem lý thuyết</a>`
                    : ""
                }
              </div>
              <div class="md-body">${renderMarkdownHtml(q.promptMarkdown)}</div>
              <div class="grading-split">
                <div class="card" style="box-shadow:none;background:var(--surface-subtle);">
                  <strong style="font-size:0.86rem;">Bài làm của bạn</strong>
                  <pre style="white-space:pre-wrap;margin:8px 0 0;font-size:0.84rem;color:var(--text-secondary);">${escapeHtml(answers[q.id] || "(Bỏ trống)")}</pre>
                </div>
                <div class="card" style="box-shadow:none;">
                  <strong style="font-size:0.86rem;">Lời giải chuẩn đại học</strong>
                  <div class="md-body" style="margin-top:8px;">${renderMarkdownHtml(q.solutionMarkdown)}</div>
                </div>
              </div>
              ${rubricHtml}
              ${noteBox}
            </article>
          `;
        })
        .join("");

      root.innerHTML = `
        <div class="breadcrumb">
          <a href="#/course/${encodeURIComponent(courseId)}/exams">${icon("arrowLeft")} ${escapeHtml(course.title)}</a>
        </div>
        <div class="page-header">
          <div>
            <h1>${isDone ? "Kết quả bài thi" : "Chấm điểm theo biểu điểm UET"} — ${escapeHtml(cleanLessonTitle(exam.title))}</h1>
          </div>
        </div>

        <div class="score-summary-banner">
          <div>
            <div style="font-size:0.82rem;color:var(--text-muted);">Điểm quy đổi chuẩn VNU (ĐHQGHN)</div>
            <div id="live-score-big" class="score-big">${live.vnu.score10.toFixed(2)} / 10.0 · ${escapeHtml(live.vnu.letter)} <span style="font-size:0.95rem;font-weight:600;">(GPA ${live.vnu.gpa4.toFixed(1)})</span></div>
            <div style="font-size:0.79rem;color:var(--text-secondary);margin-top:4px;">
              ⏱ Thời gian đã dùng: <strong>${formatTime(elapsedSeconds)}</strong> / ${selectedMinutes} phút ·
              TB: <strong>${countAnsweredQuestions() > 0 ? formatTime(Math.round(elapsedSeconds / countAnsweredQuestions())) : "00:00"} / câu</strong>
            </div>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            ${
              !isDone
                ? `<label style="font-size:0.84rem;display:inline-flex;align-items:center;gap:6px;">
                    <input id="cb-save-mistakes" type="checkbox" checked /> Lưu câu mất điểm vào Sổ lỗi sai
                  </label>
                  <button id="btn-save-attempt" class="btn btn-primary btn-sm" type="button">${icon("save")} Lưu kết quả</button>`
                : `<a class="btn btn-primary btn-sm" href="#/mistakes?courseId=${encodeURIComponent(courseId)}">Mở Sổ lỗi sai</a>
                   <a class="btn btn-secondary btn-sm" href="#/course/${encodeURIComponent(courseId)}/exams">Về phòng thi</a>`
            }
          </div>
        </div>

        ${reviewCards}
      `;

      enhanceAcademicDom(root);

      root.querySelectorAll(".rubric-cb").forEach((cb) => {
        cb.addEventListener("change", () => {
          const qid = cb.dataset.qid;
          const rid = cb.dataset.rid;
          const arr = new Set(checkedRubric[qid] || []);
          if (cb.checked) arr.add(rid);
          else arr.delete(rid);
          checkedRubric[qid] = Array.from(arr);

          const updated = computeLiveGrading();
          const scoreEl = document.getElementById("live-score-big");
          if (scoreEl) {
            scoreEl.innerHTML = `${updated.vnu.score10.toFixed(2)} / 10.0 · ${escapeHtml(updated.vnu.letter)} <span style="font-size:0.95rem;font-weight:600;">(GPA ${updated.vnu.gpa4.toFixed(1)})</span>`;
          }
          const qRes = updated.perQuestion[qid];
          const badge = root.querySelector(`[data-score-badge="${CSS.escape(qid)}"]`);
          if (badge && qRes) {
            badge.textContent = `${qRes.earned} / ${qRes.max} điểm`;
            badge.className = `tag ${qRes.full ? "tag-success" : "tag-danger"}`;
          }
          const noteWrap = root.querySelector(`[data-note-wrap="${CSS.escape(qid)}"]`);
          if (noteWrap && qRes) {
            noteWrap.classList.toggle("hidden", qRes.full);
          }
        });
      });

      root.querySelectorAll(".mistake-note-input").forEach((inp) => {
        inp.addEventListener("input", () => {
          mistakeNotes[inp.dataset.qid] = inp.value;
        });
      });

      root.querySelector("#btn-save-attempt")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = "Đang lưu...";
        const saveMistakes = Boolean(root.querySelector("#cb-save-mistakes")?.checked);
        const usedSec = Math.max(0, elapsedSeconds);
        try {
          const res = await api.submitExam({
            courseId,
            examId,
            answers,
            checkedRubricIds: checkedRubric,
            durationUsedSeconds: usedSec,
            saveMistakes,
            mistakeNotes,
          });
          savedAttempt = res.attempt;
          phase = "done";
          await refreshMistakeBadge();
          showToast(`Đã lưu kết quả ${savedAttempt.score10}/10 (${savedAttempt.letter})!`);
          paint();
        } catch (err) {
          btn.disabled = false;
          btn.innerHTML = `${icon("save")} Lưu kết quả`;
          showToast(`Lỗi lưu kết quả: ${err.message}`);
        }
      });
    };

    paint();
    startTimer();
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Không mở được đề thi: ${escapeHtml(err.message)}</div>`;
  }
}
