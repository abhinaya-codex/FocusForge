/* ============================================================
   FOCUSFORGE — ui.js
   All DOM rendering + event wiring. app.js boots this via UI.init().
   ============================================================ */

const UI = (() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    activeFilter: "all",
    activeSort: "priority",
    searchQuery: "",
    calendarMonth: new Date(),
    editingTaskId: null,
    editingSubtasks: [],
    focusSelectedTaskId: null,
    timerMode: "pomodoro",
    missionPickerOpen: false
  };

  // ============================================================
  // NAVIGATION
  // ============================================================
  function goToPage(pageName) {
    $$(".page").forEach(p => p.classList.toggle("is-active", p.dataset.page === pageName));
    $$(".nav-item").forEach(n => {
      const active = n.dataset.page === pageName;
      n.classList.toggle("is-active", active);
      if (active) n.setAttribute("aria-current", "page"); else n.removeAttribute("aria-current");
    });
    closeMobileSidebar();
    renderPage(pageName);
    main().scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  function main() { return $("#main"); }
  function currentPage() { return $(".page.is-active")?.dataset.page || "dashboard"; }

  function renderPage(pageName) {
    switch (pageName) {
      case "dashboard": renderDashboard(); break;
      case "tasks": renderTaskList(); break;
      case "focus": renderFocusSetup(); break;
      case "mission": renderMissionPage(); break;
      case "analytics": renderAnalyticsPage(); break;
      case "calendar": renderCalendar(); break;
      case "streaks": renderStreaksPage(); break;
      case "review": renderReviewPage(); break;
      case "settings": renderSettingsPage(); break;
    }
  }

  function refreshAll() {
    renderPage(currentPage());
  }

  function closeMobileSidebar() {
    $(".sidebar").classList.remove("is-open");
    $("#btn-menu")?.setAttribute("aria-expanded", "false");
  }

  // ============================================================
  // SHARED HELPERS
  // ============================================================
  function fmtDeadline(iso) {
    if (!iso) return "No deadline";
    const d = new Date(iso);
    const now = new Date();
    const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
    const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
    if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${time}`;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + `, ${time}`;
  }

  function relativeDeadline(iso) {
    if (!iso) return "no deadline";
    const diffMs = new Date(iso).getTime() - Date.now();
    const abs = Math.abs(diffMs);
    const hrs = abs / 36e5;
    const isPast = diffMs < 0;
    let text;
    if (hrs < 1) text = Math.max(1, Math.round(abs / 60000)) + "m";
    else if (hrs < 24) text = Math.round(hrs) + "h";
    else text = Math.round(hrs / 24) + "d";
    return isPast ? `overdue by ${text}` : `in ${text}`;
  }

  function priorityLabel(p) { return { critical: "🔴 Critical", important: "🟠 Important", normal: "🟢 Normal" }[p] || p; }

  function toast(message, type = "success") {
    const stack = $("#toast-stack");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  function animateCount(el, target, opts = {}) {
    if (!el) return;
    const duration = 650;
    const startTime = performance.now();
    const suffix = opts.suffix || "";
    function step(now) {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function esc(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
  }

  // ============================================================
  // DASHBOARD
  // ============================================================
  function renderDashboard() {
    const overdue = Analytics.overdueTasks();
    const completedToday = Analytics.tasksCompletedToday();
    const remaining = Tasks.all().filter(t => !t.completed).length;
    const streak = Storage.get().streak.current;
    const focusMin = Analytics.focusMinutesToday();
    const score = Analytics.productivityScore();
    const pct = Analytics.completionPercentage();

    const grid = $("#stat-grid");
    grid.innerHTML = "";
    const cards = [
      { label: "Productivity score", value: score, accent: "ember", suffix: "" },
      { label: "Completed today", value: completedToday.length, accent: "" },
      { label: "Remaining", value: remaining, accent: "" },
      { label: "Overdue", value: overdue.length, accent: overdue.length ? "" : "" },
      { label: "Streak", value: streak, accent: "gold", suffix: streak === 1 ? " day" : " days" },
      { label: "Focus time today", value: focusMin, accent: "teal", suffix: "m" },
      { label: "Completion rate", value: pct, accent: "", suffix: "%" }
    ];
    cards.forEach(c => {
      const el = document.createElement("div");
      el.className = `stat-card ${c.accent ? "accent-" + c.accent : ""}`;
      el.innerHTML = `<div class="stat-label">${esc(c.label)}</div><div class="stat-value">0${c.suffix || ""}</div>`;
      grid.appendChild(el);
      animateCount(el.querySelector(".stat-value"), c.value, { suffix: c.suffix || "" });
    });

    renderFocusEnginePanel($("#focus-engine-panel"));
    renderMissionMini();
    renderDeadlineRadar();
    renderStreakMini();
  }

  function renderFocusEnginePanel(container) {
    if (!container) return;
    const reco = FocusEngine.recommend();
    if (!reco) {
      container.innerHTML = `<div class="reco-empty">All clear. Add a task to get a recommendation. 🎉</div>`;
      return;
    }
    const { task, score, reasons } = reco;
    const heat = FocusEngine.heatPercent(score);
    container.innerHTML = `
      <div class="reco">
        <div class="reco-heat"><div class="reco-heat-fill" style="width:${heat}%"></div></div>
        <div class="reco-title">${esc(task.title)}</div>
        <div class="reco-meta">
          <span><b>Priority:</b> ${priorityLabel(task.priority)}</span>
          <span><b>Est. time:</b> ${task.duration} min</span>
          <span><b>Deadline:</b> ${task.deadline ? fmtDeadline(task.deadline) : "None"}</span>
        </div>
        <div class="reco-reason"><b>Recommended because:</b> ${esc(reasons.join(" + ") || "next best available task")}.</div>
        <button class="btn-primary" id="btn-start-now">START NOW →</button>
      </div>`;
    $("#btn-start-now", container).addEventListener("click", () => {
      state.focusSelectedTaskId = task.id;
      goToPage("focus");
    });
  }

  function renderMissionMini() {
    const today = Tasks.todayStr();
    const list = Tasks.missionTasksFor(today);
    const el = $("#mission-mini");
    if (list.length === 0) {
      el.innerHTML = `<p class="muted small">No mission set for today. <button class="link-btn" data-page="mission">Pick 3 tasks →</button></p>`;
      $("[data-page='mission']", el)?.addEventListener("click", () => goToPage("mission"));
      return;
    }
    const done = list.filter(t => t.completed).length;
    el.innerHTML = `<p class="muted small" style="margin-bottom:10px;">${done} / ${list.length} completed</p>` +
      list.map(t => `<div class="task-row" style="padding:10px 12px; margin-bottom:8px;" data-mini-id="${t.id}">
        <button class="task-check" aria-label="Toggle complete">${t.completed ? checkSvg() : ""}</button>
        <div class="task-main"><div class="task-title" style="font-size:0.86rem;">${esc(t.title)}</div></div>
      </div>`).join("");
    $$("[data-mini-id]", el).forEach(row => {
      row.classList.toggle("is-done", Tasks.byId(row.dataset.miniId)?.completed);
      $(".task-check", row).addEventListener("click", () => { Tasks.toggleComplete(row.dataset.miniId); refreshAll(); });
    });
  }

  function checkSvg() { return `<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>`; }

  function renderDeadlineRadar() {
    const el = $("#deadline-radar");
    const upcoming = Tasks.all()
      .filter(t => !t.completed && t.deadline)
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
      .slice(0, 5);
    if (upcoming.length === 0) {
      el.innerHTML = `<p class="muted small">No upcoming deadlines. Breathe easy.</p>`;
      return;
    }
    el.innerHTML = upcoming.map(t => {
      const overdue = Tasks.isOverdue(t);
      const dot = overdue ? "var(--danger)" : (t.priority === "critical" ? "var(--danger)" : t.priority === "important" ? "var(--gold)" : "var(--teal)");
      return `<div class="task-row" style="padding:10px 12px; margin-bottom:8px;">
        <span style="width:8px;height:8px;border-radius:50%;background:${dot};margin-top:6px;flex-shrink:0;"></span>
        <div class="task-main"><div class="task-title" style="font-size:0.86rem;">${esc(t.title)}</div>
        <div class="task-meta">${overdue ? '<span class="pill overdue">Overdue</span>' : ""}<span>${relativeDeadline(t.deadline)}</span></div></div>
      </div>`;
    }).join("");
  }

  function renderStreakMini() {
    const s = Storage.get().streak;
    const el = $("#streak-mini");
    el.innerHTML = `
      <div style="display:flex; align-items:baseline; gap:10px;">
        <span style="font-family:var(--font-display); font-size:2.1rem; color:var(--ember);">🔥 ${s.current}</span>
        <span class="muted small">day${s.current === 1 ? "" : "s"}</span>
      </div>
      <p class="muted small" style="margin-top:6px;">Longest streak: ${s.longest} · This week: ${Streaks.weeklyConsistency()}/7</p>`;
  }

  // ============================================================
  // TASKS PAGE
  // ============================================================
  function renderTaskList() {
    let list = Tasks.all();
    list = Tasks.filter(list, state.activeFilter);
    list = Tasks.search(list, state.searchQuery);
    list = Tasks.sort(list, state.activeSort);

    const ul = $("#task-list");
    const empty = $("#tasks-empty");
    ul.innerHTML = "";
    if (list.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    list.forEach(t => ul.appendChild(renderTaskRow(t)));
  }

  function renderTaskRow(t) {
    const li = document.createElement("li");
    const overdue = Tasks.isOverdue(t);
    li.className = `task-row ${t.completed ? "is-done" : ""} ${overdue ? "is-overdue" : ""}`;
    li.dataset.id = t.id;
    const subCount = t.subtasks?.length || 0;
    const subDone = t.subtasks?.filter(s => s.done).length || 0;
    li.innerHTML = `
      <button class="task-check" aria-label="Toggle complete">${t.completed ? checkSvg() : ""}</button>
      <div class="task-main">
        <div class="task-title">${esc(t.title)}</div>
        <div class="task-meta">
          <span class="pill priority-${t.priority}">${priorityLabel(t.priority)}</span>
          <span class="pill">${esc(t.category)}</span>
          ${t.deadline ? `<span class="${overdue ? "pill overdue" : ""}">${fmtDeadline(t.deadline)}</span>` : ""}
          <span>${t.duration}m</span>
          ${subCount ? `<span>${subDone}/${subCount} subtasks</span>` : ""}
          ${t.missionDate === Tasks.todayStr() ? `<span class="pill">🎯 Mission</span>` : ""}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" data-action="edit" aria-label="Edit task"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
        <button class="icon-btn" data-action="delete" aria-label="Delete task"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
      </div>`;
    $(".task-check", li).addEventListener("click", () => { Tasks.toggleComplete(t.id); refreshAll(); toast(t.completed ? "Marked incomplete" : "Nice work — task completed."); });
    $(".task-main", li).addEventListener("click", () => openTaskModal(t.id));
    $("[data-action='edit']", li).addEventListener("click", () => openTaskModal(t.id));
    $("[data-action='delete']", li).addEventListener("click", () => {
      confirmDialog(`Delete "${t.title}"? This can't be undone.`, () => {
        Tasks.remove(t.id); refreshAll(); toast("Task deleted.");
      });
    });
    return li;
  }

  // ============================================================
  // TASK MODAL (create / edit)
  // ============================================================
  function populateCategorySelect(selectEl, selected) {
    const cats = Storage.get().categories;
    selectEl.innerHTML = cats.map(c => `<option value="${esc(c)}" ${c === selected ? "selected" : ""}>${esc(c)}</option>`).join("");
  }

  function openTaskModal(taskId = null, prefill = {}) {
    state.editingTaskId = taskId;
    const task = taskId ? Tasks.byId(taskId) : null;
    state.editingSubtasks = task ? (task.subtasks || []).map(s => ({ ...s })) : [];

    $("#task-modal-title").textContent = task ? "Edit Task" : "New Task";
    $("#task-id").value = taskId || "";
    $("#task-title").value = task?.title || prefill.title || "";
    populateCategorySelect($("#task-category"), task?.category || "Other");
    $("#task-priority").value = task?.priority || prefill.priority || "important";
    $("#task-deadline").value = task?.deadline ? toLocalInputValue(task.deadline) : (prefill.deadline ? toLocalInputValue(prefill.deadline) : "");
    $("#task-duration").value = task?.duration || 30;
    $("#task-notes").value = task?.notes || "";
    $("#task-mission").checked = task ? task.missionDate === Tasks.todayStr() : false;
    $("#task-delete").hidden = !task;
    renderSubtaskEditor();

    $("#task-modal-backdrop").hidden = false;
    $("#task-title").focus();
  }

  function toLocalInputValue(iso) {
    const d = new Date(iso);
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function closeTaskModal() {
    $("#task-modal-backdrop").hidden = true;
    state.editingTaskId = null;
  }

  function renderSubtaskEditor() {
    const ul = $("#subtask-list");
    ul.innerHTML = state.editingSubtasks.map((s, i) => `
      <li data-i="${i}">
        <input type="checkbox" ${s.done ? "checked" : ""} data-sub-toggle="${i}">
        <span>${esc(s.title)}</span>
        <button type="button" data-sub-remove="${i}" aria-label="Remove subtask">✕</button>
      </li>`).join("");
    $$("[data-sub-toggle]", ul).forEach(cb => cb.addEventListener("change", () => {
      const i = Number(cb.dataset.subToggle); state.editingSubtasks[i].done = cb.checked; renderSubtaskEditor();
    }));
    $$("[data-sub-remove]", ul).forEach(btn => btn.addEventListener("click", () => {
      const i = Number(btn.dataset.subRemove); state.editingSubtasks.splice(i, 1); renderSubtaskEditor();
    }));
  }

  function handleTaskFormSubmit(e) {
    e.preventDefault();
    const title = $("#task-title").value.trim();
    if (!title) return;
    const deadlineRaw = $("#task-deadline").value;
    const payload = {
      title,
      category: $("#task-category").value,
      priority: $("#task-priority").value,
      deadline: deadlineRaw ? new Date(deadlineRaw).toISOString() : null,
      duration: Number($("#task-duration").value) || 30,
      notes: $("#task-notes").value.trim(),
      subtasks: state.editingSubtasks
    };
    const wantsMission = $("#task-mission").checked;
    const today = Tasks.todayStr();

    if (state.editingTaskId) {
      Tasks.update(state.editingTaskId, payload);
      Tasks.setMission(state.editingTaskId, wantsMission ? today : (Tasks.byId(state.editingTaskId).missionDate === today ? null : Tasks.byId(state.editingTaskId).missionDate));
      toast("Task updated.");
    } else {
      const created = Tasks.create(payload);
      if (wantsMission) Tasks.setMission(created.id, today);
      toast("Task created.");
    }
    closeTaskModal();
    refreshAll();
  }

  // ============================================================
  // CONFIRM DIALOG
  // ============================================================
  let confirmCb = null;
  function confirmDialog(message, onConfirm) {
    $("#confirm-title").textContent = "Are you sure?";
    $("#confirm-body").textContent = message;
    $("#confirm-ok").hidden = false;
    confirmCb = onConfirm;
    $("#confirm-modal-backdrop").hidden = false;
  }
  function closeConfirmDialog() { $("#confirm-modal-backdrop").hidden = true; confirmCb = null; }
  function runConfirm() {
    const cb = confirmCb;
    closeConfirmDialog();
    if (cb) cb();
  }

  // ============================================================
  // FOCUS MODE
  // ============================================================
  function renderFocusSetup() {
    $("#focus-idle").hidden = false;
    $("#focus-active").hidden = true;
    const select = $("#focus-task-select");
    const open = Tasks.all().filter(t => !t.completed).sort((a, b) => FocusEngine.scoreTask(b, Tasks.todayStr()).score - FocusEngine.scoreTask(a, Tasks.todayStr()).score);
    if (open.length === 0) {
      select.innerHTML = `<option value="">No open tasks — add one first</option>`;
    } else {
      select.innerHTML = open.map(t => `<option value="${t.id}">${esc(t.title)} — ${priorityLabel(t.priority)}</option>`).join("");
      if (state.focusSelectedTaskId && open.find(t => t.id === state.focusSelectedTaskId)) {
        select.value = state.focusSelectedTaskId;
      }
    }
    $$("[data-timer-mode]").forEach(btn => btn.classList.toggle("is-active", btn.dataset.timerMode === state.timerMode));
    $("#custom-minutes-row").hidden = state.timerMode !== "custom";
  }

  function minutesForMode(mode) {
    const s = Storage.get().settings;
    if (mode === "pomodoro") return s.focusDuration;
    if (mode === "short") return s.shortBreak;
    if (mode === "long") return s.longBreak;
    return Number($("#custom-minutes").value) || 25;
  }

  function startFocusSession() {
    const select = $("#focus-task-select");
    const taskId = select.value || null;
    if (!taskId && state.timerMode !== "short" && state.timerMode !== "long") {
      toast("Pick a task to focus on first.", "error");
      return;
    }
    const minutes = minutesForMode(state.timerMode);
    FocusTimer.configure({ minutes, mode: state.timerMode, taskId });
    $("#focus-idle").hidden = true;
    $("#focus-active").hidden = false;
    const task = taskId ? Tasks.byId(taskId) : null;
    $("#focus-task-label").textContent = task ? task.title : (state.timerMode === "short" ? "Short break" : "Long break");
    $("#focus-phase-label").textContent = state.timerMode === "pomodoro" || state.timerMode === "custom" ? "Focus session" : "Break time";
    updateTimerDisplay(FocusTimer.state());
    FocusTimer.start();
  }

  const RING_CIRC = 2 * Math.PI * 98;
  function updateTimerDisplay(t) {
    $("#timer-display").textContent = FocusTimer.formatMMSS(t.remaining);
    const offset = RING_CIRC * (1 - t.percentElapsed);
    $("#ring-progress").style.strokeDasharray = RING_CIRC;
    $("#ring-progress").style.strokeDashoffset = offset;
    const toggleBtn = $("#btn-timer-toggle");
    toggleBtn.innerHTML = t.running
      ? `<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>`
      : `<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8V4z"/></svg>`;
    toggleBtn.setAttribute("aria-label", t.running ? "Pause" : "Resume");
  }

  function onTimerComplete({ mode, taskId, focusSeconds }) {
    if (focusSeconds > 0) Analytics.logFocusMinutes(focusSeconds / 60, taskId);
    if (mode === "pomodoro" || mode === "custom") {
      toast("Focus session complete. Nice work! 🔥");
    } else {
      toast("Break's over — ready to forge on?");
    }
    updateTimerDisplay(FocusTimer.state());
    refreshAll();
  }

  function exitFocusMode() {
    if (FocusTimer.state().running) {
      confirmDialog("End the current focus session?", () => {
        const t = FocusTimer.state();
        if (t.remaining < t.totalSeconds) {
          const elapsedSeconds = t.totalSeconds - t.remaining;
          if (t.mode === "pomodoro" || t.mode === "custom") Analytics.logFocusMinutes(elapsedSeconds / 60, t.taskId);
        }
        FocusTimer.stop();
        renderFocusSetup();
        refreshAll();
      });
    } else {
      renderFocusSetup();
    }
  }

  // ============================================================
  // DAILY MISSION PAGE
  // ============================================================
  function renderMissionPage() {
    const today = Tasks.todayStr();
    const missionTasks = Tasks.missionTasksFor(today);
    const done = missionTasks.filter(t => t.completed).length;
    $("#mission-progress-count").textContent = `${done} / ${missionTasks.length}`;
    $("#mission-progress-fill").style.width = missionTasks.length ? `${(done / missionTasks.length) * 100}%` : "0%";

    const ol = $("#mission-list");
    if (missionTasks.length === 0) {
      ol.innerHTML = `<li class="muted small" style="list-style:none;">No mission tasks yet. Add up to 3 below.</li>`;
    } else {
      ol.innerHTML = missionTasks.map((t, i) => `
        <li data-id="${t.id}">
          <span class="mission-num">${i + 1}</span>
          <button class="task-check" aria-label="Toggle complete">${t.completed ? checkSvg() : ""}</button>
          <div class="task-main">
            <div class="task-title" style="${t.completed ? "text-decoration:line-through;opacity:.6;" : ""}">${esc(t.title)}</div>
            <div class="task-meta"><span class="pill priority-${t.priority}">${priorityLabel(t.priority)}</span>${t.deadline ? `<span>${fmtDeadline(t.deadline)}</span>` : ""}</div>
          </div>
          <button class="icon-btn" data-remove-mission aria-label="Remove from mission"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </li>`).join("");
      $$("[data-id]", ol).forEach(li => {
        $(".task-check", li).addEventListener("click", () => { Tasks.toggleComplete(li.dataset.id); refreshAll(); });
        $("[data-remove-mission]", li).addEventListener("click", () => { Tasks.setMission(li.dataset.id, null); renderMissionPage(); });
      });
    }

    $("#btn-add-mission").textContent = missionTasks.length >= 3 ? "Mission full (3/3)" : "+ Add to mission";
    $("#btn-add-mission").disabled = missionTasks.length >= 3;
  }

  function openMissionPicker() {
    const today = Tasks.todayStr();
    const already = new Set(Tasks.missionTasksFor(today).map(t => t.id));
    const candidates = Tasks.all().filter(t => !t.completed && !already.has(t.id));
    if (candidates.length === 0) { toast("No available tasks to add. Create one first.", "error"); return; }

    const backdrop = $("#confirm-modal-backdrop");
    $("#confirm-title").textContent = "Add to today's mission";
    $("#confirm-body").innerHTML = `<div class="task-list compact" style="max-height:320px; overflow-y:auto; margin-top:4px;">` +
      candidates.slice(0, 30).map(t => `<div class="task-row" data-pick="${t.id}" style="cursor:pointer;"><div class="task-main"><div class="task-title" style="font-size:0.86rem;">${esc(t.title)}</div></div></div>`).join("") +
      `</div>`;
    backdrop.hidden = false;
    $("#confirm-ok").hidden = true;
    $$("[data-pick]", $("#confirm-body")).forEach(row => row.addEventListener("click", () => {
      Tasks.setMission(row.dataset.pick, today);
      backdrop.hidden = true;
      $("#confirm-ok").hidden = false;
      renderMissionPage();
      toast("Added to mission.");
    }));
  }

  // ============================================================
  // ANALYTICS PAGE
  // ============================================================
  function renderAnalyticsPage() {
    const grid = $("#analytics-stat-grid");
    const focusTotal = Analytics.focusMinutesTotal();
    const avgMin = Analytics.averageCompletionMinutes();
    const pct = Analytics.completionPercentage();
    const week = Analytics.last7Days().reduce((s, d) => s + d.count, 0);
    grid.innerHTML = "";
    [
      { label: "Completed this week", value: week },
      { label: "Total focus time", value: focusTotal, suffix: "m" },
      { label: "Avg. task time", value: avgMin, suffix: "m" },
      { label: "Overall completion", value: pct, suffix: "%" }
    ].forEach(c => {
      const el = document.createElement("div");
      el.className = "stat-card";
      el.innerHTML = `<div class="stat-label">${esc(c.label)}</div><div class="stat-value">0${c.suffix || ""}</div>`;
      grid.appendChild(el);
      animateCount(el.querySelector(".stat-value"), c.value, { suffix: c.suffix || "" });
    });

    renderWeeklyChart();
    renderCategoryChart();

    const best = Analytics.mostProductiveDay();
    $("#best-day-panel").innerHTML = best
      ? `<div class="value">${best.day}</div><div class="muted small">${best.count} tasks completed historically</div>`
      : `<div class="muted small">Complete a few tasks to see a pattern.</div>`;
  }

  function renderWeeklyChart() {
    const svg = $("#chart-weekly");
    const data = Analytics.last7Days();
    const max = Math.max(1, ...data.map(d => d.count));
    const w = 560, h = 200, padB = 26, padT = 10, barGap = 14;
    const barW = (w - barGap * (data.length + 1)) / data.length;
    let bars = "";
    data.forEach((d, i) => {
      const barH = ((h - padB - padT) * d.count) / max;
      const x = barGap + i * (barW + barGap);
      const y = h - padB - barH;
      bars += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(barH, d.count ? 3 : 0)}" rx="6" fill="${d.count ? "var(--ember)" : "var(--panel-strong)"}" opacity="${d.count ? 0.9 : 0.4}"><title>${d.label}: ${d.count}</title></rect>`;
      bars += `<text x="${x + barW / 2}" y="${h - 8}" text-anchor="middle" font-size="10" fill="var(--text-2)" font-family="var(--font-mono)">${d.label}</text>`;
      if (d.count) bars += `<text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="11" fill="var(--text-1)" font-family="var(--font-mono)">${d.count}</text>`;
    });
    svg.innerHTML = bars;
  }

  const CAT_COLORS = ["#FF7A45", "#4FD1C5", "#FFC24B", "#8A93A6", "#FF5A6E", "#7C9CFF", "#3ED598"];
  function renderCategoryChart() {
    const svg = $("#chart-category");
    const legend = $("#chart-category-legend");
    const map = Analytics.byCategory();
    const entries = Object.entries(map);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    if (total === 0) {
      svg.innerHTML = `<circle cx="100" cy="100" r="80" fill="none" stroke="var(--panel-strong)" stroke-width="22"/>`;
      legend.innerHTML = `<li class="muted small" style="list-style:none;">No completed tasks yet.</li>`;
      return;
    }
    let angle = -90;
    let paths = "";
    const r = 80, cx = 100, cy = 100;
    entries.forEach(([cat, count], i) => {
      const frac = count / total;
      const sweep = frac * 360;
      const x1 = cx + r * Math.cos((Math.PI / 180) * angle);
      const y1 = cy + r * Math.sin((Math.PI / 180) * angle);
      const endAngle = angle + sweep;
      const x2 = cx + r * Math.cos((Math.PI / 180) * endAngle);
      const y2 = cy + r * Math.sin((Math.PI / 180) * endAngle);
      const large = sweep > 180 ? 1 : 0;
      const color = CAT_COLORS[i % CAT_COLORS.length];
      paths += `<path d="M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 ${large} 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z" fill="${color}" opacity="0.88"><title>${esc(cat)}: ${count}</title></path>`;
      angle = endAngle;
    });
    paths += `<circle cx="${cx}" cy="${cy}" r="42" fill="var(--bg-2)"/>`;
    svg.innerHTML = paths;
    legend.innerHTML = entries.map(([cat, count], i) => `<li><span class="dot" style="background:${CAT_COLORS[i % CAT_COLORS.length]}"></span>${esc(cat)} (${count})</li>`).join("");
  }

  // ============================================================
  // CALENDAR PAGE
  // ============================================================
  function renderCalendar() {
    const monthDate = state.calendarMonth;
    const label = monthDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    $("#cal-month-label").textContent = label;

    const year = monthDate.getFullYear(), month = monthDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const deadlinesByDay = {};
    Tasks.all().forEach(t => {
      if (!t.deadline) return;
      const d = new Date(t.deadline);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate();
        (deadlinesByDay[day] = deadlinesByDay[day] || []).push(t);
      }
    });

    const grid = $("#calendar-grid");
    const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    let html = dow.map(d => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < startOffset; i++) html += `<div class="cal-cell is-empty"></div>`;
    const todayStr = Tasks.todayStr();
    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(year, month, day);
      const isToday = Tasks.todayStr(cellDate) === todayStr;
      const items = deadlinesByDay[day] || [];
      const dots = items.slice(0, 4).map(t => {
        const color = t.completed ? "var(--ok)" : (Tasks.isOverdue(t) ? "var(--danger)" : t.priority === "critical" ? "var(--danger)" : t.priority === "important" ? "var(--gold)" : "var(--teal)");
        return `<span style="background:${color}" title="${esc(t.title)}"></span>`;
      }).join("");
      html += `<div class="cal-cell ${isToday ? "is-today" : ""}"><div class="cal-daynum">${day}</div><div class="cal-dots">${dots}</div></div>`;
    }
    grid.innerHTML = html;
  }

  // ============================================================
  // STREAKS PAGE
  // ============================================================
  function renderStreaksPage() {
    const s = Storage.get().streak;
    const grid = $("#streak-stat-grid");
    grid.innerHTML = "";
    [
      { label: "Current streak", value: s.current, suffix: " days", accent: "ember" },
      { label: "Longest streak", value: s.longest, suffix: " days", accent: "gold" },
      { label: "Days active", value: s.activeDates.length, suffix: "" },
      { label: "This week", value: Streaks.weeklyConsistency(), suffix: "/7", accent: "teal" }
    ].forEach(c => {
      const el = document.createElement("div");
      el.className = `stat-card ${c.accent ? "accent-" + c.accent : ""}`;
      el.innerHTML = `<div class="stat-label">${esc(c.label)}</div><div class="stat-value">0${c.suffix}</div>`;
      grid.appendChild(el);
      animateCount(el.querySelector(".stat-value"), c.value, { suffix: c.suffix });
    });

    const heatmap = $("#streak-heatmap");
    const weeks = Streaks.heatmapWeeks(12);
    heatmap.innerHTML = weeks.map(col => `<div class="streak-week">${col.map(d => `<div class="streak-day level-${d.level}" title="${d.date}: ${d.count} completed"></div>`).join("")}</div>`).join("");
  }

  // ============================================================
  // DAILY REVIEW PAGE
  // ============================================================
  function renderReviewPage() {
    const today = Tasks.todayStr();
    const completedToday = Analytics.tasksCompletedToday();
    const missionToday = Tasks.missionTasksFor(today);
    const missedMission = missionToday.filter(t => !t.completed);
    const focusMin = Analytics.focusMinutesToday();
    const score = Analytics.productivityScore();
    const streak = Storage.get().streak.current;
    const bestCat = Analytics.mostProductiveCategory();
    const remaining = Tasks.all().filter(t => !t.completed);

    $("#review-summary").innerHTML = `
      <header class="card-head"><h2>Today at a glance</h2></header>
      <div class="stat-grid" style="margin-bottom:0;">
        <div class="stat-card"><div class="stat-label">Completed</div><div class="stat-value">${completedToday.length}</div></div>
        <div class="stat-card"><div class="stat-label">Missed mission tasks</div><div class="stat-value">${missedMission.length}</div></div>
        <div class="stat-card accent-teal"><div class="stat-label">Focus time</div><div class="stat-value">${focusMin}m</div></div>
        <div class="stat-card accent-ember"><div class="stat-label">Productivity score</div><div class="stat-value">${score}</div></div>
        <div class="stat-card accent-gold"><div class="stat-label">Streak</div><div class="stat-value">${streak}d</div></div>
        <div class="stat-card"><div class="stat-label">Top category</div><div class="stat-value" style="font-size:1.1rem;">${bestCat ? esc(bestCat.category) : "—"}</div></div>
      </div>`;

    const ul = $("#review-unfinished");
    if (remaining.length === 0) {
      ul.innerHTML = `<li class="muted small" style="list-style:none;">Nothing left unfinished. Clean slate. 🎉</li>`;
    } else {
      ul.innerHTML = remaining.slice(0, 8).map(t => `<li class="task-row"><div class="task-main"><div class="task-title" style="font-size:0.86rem;">${esc(t.title)}</div>
        <div class="task-meta"><span class="pill priority-${t.priority}">${priorityLabel(t.priority)}</span></div></div></li>`).join("");
    }
  }

  function rollUnfinishedToTomorrow() {
    const remaining = Tasks.all().filter(t => !t.completed);
    if (remaining.length === 0) { toast("Nothing to roll over."); return; }
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(21, 0, 0, 0);
    Storage.update(s => {
      s.tasks.forEach(t => {
        if (!t.completed && !t.deadline) t.deadline = tomorrow.toISOString();
      });
    });
    Storage.update(s => { s.lastReviewDate = Tasks.todayStr(); });
    toast("Unfinished tasks rolled into tomorrow's plan.");
    renderReviewPage();
  }

  // ============================================================
  // SETTINGS PAGE
  // ============================================================
  function renderSettingsPage() {
    const s = Storage.get().settings;
    $("#setting-theme").value = s.theme;
    $("#setting-focus-duration").value = s.focusDuration;
    $("#setting-short-break").value = s.shortBreak;
    $("#setting-long-break").value = s.longBreak;
    $("#setting-daily-goal").value = s.dailyTaskGoal;
    $("#setting-focus-goal").value = s.dailyFocusGoal;
    $("#setting-notifications").checked = s.notifications;
    $("#notification-status").textContent = ("Notification" in window)
      ? `Browser permission: ${Notification.permission}`
      : "Notifications aren't supported in this browser.";
    renderCategoryList();
  }

  function renderCategoryList() {
    const cats = Storage.get().categories;
    const ul = $("#category-list");
    ul.innerHTML = cats.map(c => `<li>${esc(c)} ${cats.length > 1 ? `<button data-remove-cat="${esc(c)}" aria-label="Remove ${esc(c)}">✕</button>` : ""}</li>`).join("");
    $$("[data-remove-cat]", ul).forEach(btn => btn.addEventListener("click", () => {
      const cat = btn.dataset.removeCat;
      Storage.update(st => { st.categories = st.categories.filter(c => c !== cat); });
      renderCategoryList();
      toast("Category removed.");
    }));
  }

  function applyTheme(theme) {
    document.body.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#F3F2EF" : "#0B0E14");
  }

  // ============================================================
  // EXPOSE
  // ============================================================
  const api = {
    $, $$, state, goToPage, currentPage, renderPage, refreshAll, closeMobileSidebar,
    fmtDeadline, relativeDeadline, priorityLabel, toast, animateCount, esc,
    renderDashboard, renderTaskList, openTaskModal, closeTaskModal, handleTaskFormSubmit,
    confirmDialog, closeConfirmDialog, runConfirm, checkSvg, renderSubtaskEditor,
    renderFocusSetup, startFocusSession, updateTimerDisplay, onTimerComplete, exitFocusMode,
    renderMissionPage, openMissionPicker,
    renderAnalyticsPage, renderCalendar, renderStreaksPage,
    renderReviewPage, rollUnfinishedToTomorrow,
    renderSettingsPage, applyTheme
  };
  return api;
})();
