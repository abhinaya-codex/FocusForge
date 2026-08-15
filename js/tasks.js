/* ============================================================
   FOCUSFORGE — tasks.js
   Task CRUD, filtering, sorting, and quick-capture parsing.
   ============================================================ */

const Tasks = (() => {

  function uid() {
    return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function all() {
    return Storage.get().tasks;
  }

  function byId(id) {
    return all().find(t => t.id === id);
  }

  function create(partial) {
    const task = {
      id: uid(),
      title: (partial.title || "Untitled task").trim(),
      category: partial.category || "Other",
      priority: partial.priority || "important",   // critical | important | normal
      deadline: partial.deadline || null,            // ISO string or null
      duration: Number(partial.duration) || 30,       // minutes
      notes: partial.notes || "",
      subtasks: partial.subtasks || [],               // {id, title, done}
      completed: false,
      completedAt: null,
      missionDate: partial.missionDate || null,        // date string 'YYYY-MM-DD' if part of that day's mission
      createdAt: new Date().toISOString(),
      rolledFrom: partial.rolledFrom || null
    };
    Storage.update(s => s.tasks.unshift(task));
    return task;
  }

  function update(id, patch) {
    Storage.update(s => {
      const t = s.tasks.find(x => x.id === id);
      if (t) Object.assign(t, patch);
    });
  }

  function remove(id) {
    Storage.update(s => { s.tasks = s.tasks.filter(t => t.id !== id); });
  }

  function toggleComplete(id) {
    let justCompleted = false;
    Storage.update(s => {
      const t = s.tasks.find(x => x.id === id);
      if (!t) return;
      t.completed = !t.completed;
      t.completedAt = t.completed ? new Date().toISOString() : null;
      justCompleted = t.completed;
    });
    if (justCompleted) Streaks.registerActivity();
    return justCompleted;
  }

  function setMission(id, onDate /* 'YYYY-MM-DD' | null */) {
    update(id, { missionDate: onDate });
  }

  function missionTasksFor(dateStr) {
    return all().filter(t => t.missionDate === dateStr);
  }

  // ---------- date helpers ----------
  function todayStr(d = new Date()) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function isOverdue(t) {
    if (!t.deadline || t.completed) return false;
    return new Date(t.deadline).getTime() < Date.now();
  }

  function isToday(t) {
    if (!t.deadline) return false;
    return todayStr(new Date(t.deadline)) === todayStr();
  }

  function isUpcoming(t) {
    if (!t.deadline || t.completed) return false;
    const d = new Date(t.deadline).getTime();
    return d >= Date.now();
  }

  // ---------- filtering ----------
  function filter(list, key) {
    switch (key) {
      case "today": return list.filter(t => isToday(t) && !t.completed);
      case "upcoming": return list.filter(isUpcoming);
      case "completed": return list.filter(t => t.completed);
      case "overdue": return list.filter(isOverdue);
      case "high": return list.filter(t => t.priority === "critical" && !t.completed);
      default: return list;
    }
  }

  function search(list, query) {
    if (!query) return list;
    const q = query.toLowerCase();
    return list.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.notes || "").toLowerCase().includes(q) ||
      (t.category || "").toLowerCase().includes(q)
    );
  }

  const PRIORITY_RANK = { critical: 0, important: 1, normal: 2 };

  function sort(list, key) {
    const copy = list.slice();
    switch (key) {
      case "priority":
        return copy.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || deadlineTime(a) - deadlineTime(b));
      case "deadline":
        return copy.sort((a, b) => deadlineTime(a) - deadlineTime(b));
      case "duration":
        return copy.sort((a, b) => a.duration - b.duration);
      case "recent":
        return copy.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      default:
        return copy;
    }
  }

  function deadlineTime(t) {
    return t.deadline ? new Date(t.deadline).getTime() : Infinity;
  }

  // ---------- quick capture parsing ----------
  // Parses strings like "Finish physics chapter by 9 PM" or "Call mom tomorrow at 5pm"
  function parseQuickCapture(raw) {
    let text = raw.trim();
    let deadline = null;

    const now = new Date();
    const timeRegex = /\b(?:by|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
    const tomorrowRegex = /\btomorrow\b/i;
    const todayRegex = /\btoday\b/i;

    let targetDate = new Date(now);
    if (tomorrowRegex.test(text)) {
      targetDate.setDate(targetDate.getDate() + 1);
      text = text.replace(tomorrowRegex, "").trim();
    } else if (todayRegex.test(text)) {
      text = text.replace(todayRegex, "").trim();
    }

    const timeMatch = text.match(timeRegex);
    if (timeMatch) {
      let hour = parseInt(timeMatch[1], 10);
      const minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const meridiem = (timeMatch[3] || "").toLowerCase();
      if (meridiem === "pm" && hour < 12) hour += 12;
      if (meridiem === "am" && hour === 12) hour = 0;
      if (!meridiem && hour < 8) hour += 12; // heuristic: "by 9" without am/pm during planning usually means evening
      targetDate.setHours(hour, minute, 0, 0);
      deadline = targetDate.toISOString();
      text = text.replace(timeRegex, "").trim();
    }

    text = text.replace(/\s{2,}/g, " ").replace(/^[-–,]\s*/, "").trim();

    let priority = "important";
    if (/\b(urgent|asap|critical|important!!?)\b/i.test(text)) priority = "critical";
    if (/\bwhenever\b/i.test(text)) priority = "normal";

    return {
      title: text || raw.trim(),
      deadline,
      priority
    };
  }

  return {
    uid, all, byId, create, update, remove, toggleComplete,
    setMission, missionTasksFor,
    todayStr, isOverdue, isToday, isUpcoming,
    filter, search, sort,
    parseQuickCapture
  };
})();
