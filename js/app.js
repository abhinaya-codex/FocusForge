/* ============================================================
   FOCUSFORGE — app.js
   Boots the app: wires every event listener, starts the clock,
   registers the service worker, sets up reminders.
   ============================================================ */

(function () {
  const $ = UI.$, $$ = UI.$$;

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    Streaks.recalcFromDates();
    applyStoredTheme();
    wireNav();
    wireTopbar();
    wireQuickCapture();
    wireTaskModal();
    wireConfirmModal();
    wireShortcutsModal();
    wireTasksPage();
    wireFocusMode();
    wireMissionPage();
    wireCalendarPage();
    wireReviewPage();
    wireSettingsPage();
    wireKeyboardShortcuts();
    startClock();
    registerServiceWorker();
    maybeAutoRollReview();

    UI.goToPage("dashboard");
  }

  // ---------------------------------------------------------
  function applyStoredTheme() {
    const theme = Storage.get().settings.theme || "dark";
    UI.applyTheme(theme);
  }

  // ---------------------------------------------------------
  function wireNav() {
    $$(".nav-item").forEach(btn => btn.addEventListener("click", () => UI.goToPage(btn.dataset.page)));
    $$("[data-page]").forEach(el => {
      if (el.classList.contains("nav-item")) return;
      el.addEventListener("click", (e) => { if (el.dataset.page) UI.goToPage(el.dataset.page); });
    });
    $("#btn-menu").addEventListener("click", () => {
      const sidebar = $(".sidebar");
      const open = sidebar.classList.toggle("is-open");
      $("#btn-menu").setAttribute("aria-expanded", String(open));
    });
  }

  // ---------------------------------------------------------
  function wireTopbar() {
    $("#btn-theme").addEventListener("click", () => {
      const current = document.body.dataset.theme;
      const next = current === "light" ? "dark" : "light";
      UI.applyTheme(next);
      Storage.update(s => { s.settings.theme = next; });
      const themeSelect = $("#setting-theme");
      if (themeSelect) themeSelect.value = next;
      UI.toast(`Switched to ${next} theme.`);
    });

    $("#btn-new-task").addEventListener("click", () => UI.openTaskModal());

    $("#global-search").addEventListener("input", (e) => {
      UI.state.searchQuery = e.target.value;
      if (UI.currentPage() !== "tasks") UI.goToPage("tasks");
      else UI.renderTaskList();
    });
  }

  // ---------------------------------------------------------
  function wireQuickCapture() {
    const input = $("#quick-capture-input");
    function submit() {
      const raw = input.value.trim();
      if (!raw) return;
      const parsed = Tasks.parseQuickCapture(raw);
      Tasks.create(parsed);
      input.value = "";
      UI.toast(`Captured: "${parsed.title}"`);
      UI.refreshAll();
    }
    $("#quick-capture-submit").addEventListener("click", submit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  }

  // ---------------------------------------------------------
  function wireTaskModal() {
    $("#task-modal-close").addEventListener("click", UI.closeTaskModal);
    $("#task-cancel").addEventListener("click", UI.closeTaskModal);
    $("#task-form").addEventListener("submit", UI.handleTaskFormSubmit);
    $("#task-modal-backdrop").addEventListener("click", (e) => { if (e.target.id === "task-modal-backdrop") UI.closeTaskModal(); });

    $("#task-delete").addEventListener("click", () => {
      const id = $("#task-id").value;
      if (!id) return;
      UI.confirmDialog("Delete this task permanently?", () => {
        Tasks.remove(id);
        UI.closeTaskModal();
        UI.refreshAll();
        UI.toast("Task deleted.");
      });
    });

    const subInput = $("#subtask-input");
    subInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const title = subInput.value.trim();
        if (!title) return;
        UI.state.editingSubtasks.push({ id: Tasks.uid(), title, done: false });
        subInput.value = "";
        UI.renderSubtaskEditor();
      }
    });

    $("#tasks-empty-add").addEventListener("click", () => UI.openTaskModal());
  }

  // ---------------------------------------------------------
  function wireConfirmModal() {
    $("#confirm-ok").addEventListener("click", UI.runConfirm);
    $("#confirm-cancel").addEventListener("click", UI.closeConfirmDialog);
    $("#confirm-modal-backdrop").addEventListener("click", (e) => { if (e.target.id === "confirm-modal-backdrop") UI.closeConfirmDialog(); });
  }

  // ---------------------------------------------------------
  function wireShortcutsModal() {
    $("#btn-shortcuts").addEventListener("click", () => { $("#shortcuts-modal-backdrop").hidden = false; });
    $("#shortcuts-close").addEventListener("click", () => { $("#shortcuts-modal-backdrop").hidden = true; });
    $("#shortcuts-modal-backdrop").addEventListener("click", (e) => { if (e.target.id === "shortcuts-modal-backdrop") $("#shortcuts-modal-backdrop").hidden = true; });
  }

  // ---------------------------------------------------------
  function wireTasksPage() {
    $$("#filter-chips .chip").forEach(chip => chip.addEventListener("click", () => {
      $$("#filter-chips .chip").forEach(c => { c.classList.remove("is-active"); c.setAttribute("aria-selected", "false"); });
      chip.classList.add("is-active");
      chip.setAttribute("aria-selected", "true");
      UI.state.activeFilter = chip.dataset.filter;
      UI.renderTaskList();
    }));
    $("#sort-select").addEventListener("change", (e) => { UI.state.activeSort = e.target.value; UI.renderTaskList(); });
  }

  // ---------------------------------------------------------
  function wireFocusMode() {
    $$("[data-timer-mode]").forEach(btn => btn.addEventListener("click", () => {
      UI.state.timerMode = btn.dataset.timerMode;
      $$("[data-timer-mode]").forEach(b => b.classList.toggle("is-active", b === btn));
      $("#custom-minutes-row").hidden = btn.dataset.timerMode !== "custom";
    }));
    $("#btn-start-focus").addEventListener("click", UI.startFocusSession);

    FocusTimer.setCallbacks({ tick: UI.updateTimerDisplay, complete: UI.onTimerComplete });

    $("#btn-timer-toggle").addEventListener("click", () => FocusTimer.toggle());
    $("#btn-timer-reset").addEventListener("click", () => FocusTimer.reset());
    $("#btn-exit-focus").addEventListener("click", UI.exitFocusMode);
    $("#btn-finish-task").addEventListener("click", () => {
      const t = FocusTimer.state();
      if (t.taskId) {
        const task = Tasks.byId(t.taskId);
        if (task && !task.completed) Tasks.toggleComplete(t.taskId);
        const elapsedSeconds = t.totalSeconds - t.remaining;
        if ((t.mode === "pomodoro" || t.mode === "custom") && elapsedSeconds > 0) Analytics.logFocusMinutes(elapsedSeconds / 60, t.taskId);
        UI.toast("Task finished — great focus session.");
      }
      FocusTimer.stop();
      UI.renderFocusSetup();
      UI.refreshAll();
    });
  }

  // ---------------------------------------------------------
  function wireMissionPage() {
    $("#btn-add-mission").addEventListener("click", UI.openMissionPicker);
  }

  // ---------------------------------------------------------
  function wireCalendarPage() {
    $("#cal-prev").addEventListener("click", () => {
      const d = UI.state.calendarMonth; d.setMonth(d.getMonth() - 1); UI.renderCalendar();
    });
    $("#cal-next").addEventListener("click", () => {
      const d = UI.state.calendarMonth; d.setMonth(d.getMonth() + 1); UI.renderCalendar();
    });
  }

  // ---------------------------------------------------------
  function wireReviewPage() {
    $("#btn-roll-tomorrow").addEventListener("click", UI.rollUnfinishedToTomorrow);
  }

  // ---------------------------------------------------------
  function wireSettingsPage() {
    $("#setting-theme").addEventListener("change", (e) => {
      UI.applyTheme(e.target.value);
      Storage.update(s => { s.settings.theme = e.target.value; });
    });
    const numericSettings = [
      ["setting-focus-duration", "focusDuration"],
      ["setting-short-break", "shortBreak"],
      ["setting-long-break", "longBreak"],
      ["setting-daily-goal", "dailyTaskGoal"],
      ["setting-focus-goal", "dailyFocusGoal"]
    ];
    numericSettings.forEach(([id, key]) => {
      $("#" + id).addEventListener("change", (e) => {
        const val = Number(e.target.value) || 1;
        Storage.update(s => { s.settings[key] = val; });
        UI.toast("Settings saved.");
      });
    });

    $("#setting-notifications").addEventListener("change", async (e) => {
      if (e.target.checked && "Notification" in window) {
        const perm = await Notification.requestPermission();
        e.target.checked = perm === "granted";
        Storage.update(s => { s.settings.notifications = perm === "granted"; });
        $("#notification-status").textContent = `Browser permission: ${perm}`;
        if (perm === "granted") UI.toast("Reminders enabled.");
      } else {
        Storage.update(s => { s.settings.notifications = false; });
      }
    });

    $("#btn-add-category").addEventListener("click", addCategory);
    $("#new-category-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addCategory(); } });
    function addCategory() {
      const input = $("#new-category-input");
      const name = input.value.trim();
      if (!name) return;
      Storage.update(s => { if (!s.categories.includes(name)) s.categories.push(name); });
      input.value = "";
      UI.renderSettingsPage();
      UI.toast("Category added.");
    }

    $("#btn-export").addEventListener("click", () => {
      const data = Storage.exportJSON();
      const blob = new Blob([data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `focusforge-backup-${Tasks.todayStr()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      UI.toast("Backup downloaded.");
    });

    $("#btn-import").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Storage.importJSON(reader.result);
          UI.toast("Data restored from backup.");
          applyStoredTheme();
          UI.refreshAll();
        } catch (err) {
          UI.toast(err.message || "Could not import that file.", "error");
        }
      };
      reader.onerror = () => UI.toast("Could not read that file.", "error");
      reader.readAsText(file);
      e.target.value = "";
    });

    $("#btn-clear-data").addEventListener("click", () => {
      UI.confirmDialog("This permanently deletes every task, setting, and streak on this device. This cannot be undone.", () => {
        Storage.clearAll();
        applyStoredTheme();
        UI.refreshAll();
        UI.toast("All data cleared.");
      });
    });
  }

  // ---------------------------------------------------------
  function wireKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      const typing = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;

      if (e.key === "Escape") {
        if (!$("#task-modal-backdrop").hidden) UI.closeTaskModal();
        else if (!$("#confirm-modal-backdrop").hidden) UI.closeConfirmDialog();
        else if (!$("#shortcuts-modal-backdrop").hidden) $("#shortcuts-modal-backdrop").hidden = true;
        return;
      }
      if (typing) return;

      switch (e.key.toLowerCase()) {
        case "n": e.preventDefault(); UI.openTaskModal(); break;
        case "f": UI.goToPage("focus"); break;
        case "d": UI.goToPage("dashboard"); break;
        case "t": UI.goToPage("tasks"); break;
      }
    });
  }

  // ---------------------------------------------------------
  function startClock() {
    function tick() {
      const now = new Date();
      $("#clock-time").textContent = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      $("#clock-date").textContent = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    }
    tick();
    setInterval(tick, 1000 * 15);
  }

  // ---------------------------------------------------------
  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("service-worker.js").catch(err => {
          console.warn("FocusForge: service worker registration failed.", err);
        });
      });
    }
  }

  // ---------------------------------------------------------
  // If it's a new calendar day since the last review, gently nudge
  // toward the review page's "roll to tomorrow" flow becoming relevant.
  function maybeAutoRollReview() {
    const s = Storage.get();
    if (s.lastReviewDate && s.lastReviewDate !== Tasks.todayStr()) {
      // Nothing destructive happens automatically — just leaves the review page ready.
    }
  }
})();
