/* ============================================================
   FOCUSFORGE — storage.js
   Thin wrapper around localStorage. All FocusForge data lives
   under a single namespaced key so export/import/clear are easy.
   ============================================================ */

const Storage = (() => {
  const KEY = "focusforge:v1";

  const DEFAULT_CATEGORIES = ["Study", "Coding", "Work", "Personal", "Projects", "Health", "Other"];

  function defaultState() {
    return {
      version: 1,
      tasks: [],               // {id,title,category,priority,deadline,duration,notes,subtasks[],completed,completedAt,missionDate,createdAt,rolledFrom}
      categories: DEFAULT_CATEGORIES.slice(),
      settings: {
        theme: "dark",
        focusDuration: 25,
        shortBreak: 5,
        longBreak: 15,
        dailyTaskGoal: 5,
        dailyFocusGoal: 120,
        notifications: false
      },
      focusLog: [],             // {date, minutes, taskId}
      streak: { current: 0, longest: 0, lastActiveDate: null, activeDates: [] },
      lastReviewDate: null
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      // shallow-merge with defaults so new fields are backfilled safely
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        streak: { ...base.streak, ...(parsed.streak || {}) }
      };
    } catch (e) {
      console.error("FocusForge: failed to load data, starting fresh.", e);
      return defaultState();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error("FocusForge: failed to save data.", e);
      return false;
    }
  }

  function get() { return state; }

  function set(next) { state = next; save(); }

  function update(mutator) {
    mutator(state);
    save();
  }

  function exportJSON() {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(jsonString) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks)) {
      throw new Error("That file doesn't look like a FocusForge backup.");
    }
    const base = defaultState();
    state = {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      streak: { ...base.streak, ...(parsed.streak || {}) }
    };
    save();
    return state;
  }

  function clearAll() {
    state = defaultState();
    save();
  }

  return { get, set, update, save, exportJSON, importJSON, clearAll, DEFAULT_CATEGORIES };
})();
