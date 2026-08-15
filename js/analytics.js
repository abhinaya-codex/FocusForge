/* ============================================================
   FOCUSFORGE — analytics.js
   Productivity scoring, streak tracking, and stat aggregation.
   Also exposes Streaks, used by tasks.js on completion.
   ============================================================ */

const Streaks = (() => {
  function registerActivity(dateStr = Tasks.todayStr()) {
    Storage.update(s => {
      const streak = s.streak;
      if (!streak.activeDates.includes(dateStr)) streak.activeDates.push(dateStr);
      streak.activeDates.sort();

      if (streak.lastActiveDate === dateStr) {
        // already counted today
      } else {
        const yesterday = Tasks.todayStr(new Date(Date.now() - 864e5));
        if (streak.lastActiveDate === yesterday || streak.lastActiveDate === null) {
          streak.current = streak.lastActiveDate === null ? 1 : streak.current + 1;
        } else if (streak.lastActiveDate !== dateStr) {
          streak.current = 1;
        }
        streak.lastActiveDate = dateStr;
      }
      streak.longest = Math.max(streak.longest, streak.current);
    });
  }

  // Recomputes current streak from activeDates in case the app was closed for a while
  function recalcFromDates() {
    const s = Storage.get().streak;
    const dates = new Set(s.activeDates);
    let current = 0;
    let cursor = new Date();
    // walk backward from today while consecutive days are active
    while (dates.has(Tasks.todayStr(cursor))) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    Storage.update(store => { store.streak.current = current; });
    return current;
  }

  function weeklyConsistency() {
    const s = Storage.get().streak;
    const dates = new Set(s.activeDates);
    const today = new Date();
    let hit = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      if (dates.has(Tasks.todayStr(d))) hit++;
    }
    return hit; // out of 7
  }

  function heatmapWeeks(weeks = 12) {
    const s = Storage.get().streak;
    const dateCounts = {};
    // count completed tasks per day for intensity
    for (const t of Tasks.all()) {
      if (t.completed && t.completedAt) {
        const d = Tasks.todayStr(new Date(t.completedAt));
        dateCounts[d] = (dateCounts[d] || 0) + 1;
      }
    }
    const days = [];
    const today = new Date();
    const totalDays = weeks * 7;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = Tasks.todayStr(d);
      const count = dateCounts[key] || 0;
      let level = 0;
      if (count >= 1) level = 1;
      if (count >= 2) level = 2;
      if (count >= 4) level = 3;
      if (count >= 6) level = 4;
      days.push({ date: key, count, level });
    }
    // chunk into weeks (columns)
    const cols = [];
    for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7));
    return cols;
  }

  return { registerActivity, recalcFromDates, weeklyConsistency, heatmapWeeks };
})();


const Analytics = (() => {

  function focusMinutesToday() {
    const today = Tasks.todayStr();
    return Storage.get().focusLog
      .filter(f => f.date === today)
      .reduce((sum, f) => sum + f.minutes, 0);
  }

  function focusMinutesTotal() {
    return Storage.get().focusLog.reduce((sum, f) => sum + f.minutes, 0);
  }

  function logFocusMinutes(minutes, taskId) {
    if (minutes <= 0) return;
    Storage.update(s => {
      s.focusLog.push({ date: Tasks.todayStr(), minutes: Math.round(minutes), taskId: taskId || null });
    });
  }

  function tasksCompletedOn(dateStr) {
    return Tasks.all().filter(t => t.completed && t.completedAt && Tasks.todayStr(new Date(t.completedAt)) === dateStr);
  }

  function tasksCompletedToday() {
    return tasksCompletedOn(Tasks.todayStr());
  }

  function overdueTasks() {
    return Tasks.all().filter(Tasks.isOverdue);
  }

  function productivityScore() {
    // Blend of: completion rate today, mission completion, streak, focus-goal progress
    const settings = Storage.get().settings;
    const completedToday = tasksCompletedToday().length;
    const goal = Math.max(1, settings.dailyTaskGoal);
    const completionPart = Math.min(1, completedToday / goal) * 50;

    const focusGoal = Math.max(1, settings.dailyFocusGoal);
    const focusPart = Math.min(1, focusMinutesToday() / focusGoal) * 30;

    const streakPart = Math.min(1, Storage.get().streak.current / 14) * 20;

    return Math.round(completionPart + focusPart + streakPart);
  }

  function last7Days() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = Tasks.todayStr(d);
      days.push({ date: key, label: d.toLocaleDateString(undefined, { weekday: "short" }), count: tasksCompletedOn(key).length });
    }
    return days;
  }

  function byCategory() {
    const map = {};
    for (const t of Tasks.all().filter(x => x.completed)) {
      map[t.category] = (map[t.category] || 0) + 1;
    }
    return map;
  }

  function mostProductiveDay() {
    const counts = [0, 0, 0, 0, 0, 0, 0]; // Sun..Sat
    for (const t of Tasks.all()) {
      if (t.completed && t.completedAt) {
        counts[new Date(t.completedAt).getDay()]++;
      }
    }
    const max = Math.max(...counts);
    if (max === 0) return null;
    const idx = counts.indexOf(max);
    const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return { day: names[idx], count: max };
  }

  function mostProductiveCategory() {
    const map = byCategory();
    const entries = Object.entries(map);
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return { category: entries[0][0], count: entries[0][1] };
  }

  function averageCompletionMinutes() {
    const done = Tasks.all().filter(t => t.completed);
    if (done.length === 0) return 0;
    const total = done.reduce((s, t) => s + (t.duration || 0), 0);
    return Math.round(total / done.length);
  }

  function completionPercentage() {
    const list = Tasks.all();
    if (list.length === 0) return 0;
    return Math.round((list.filter(t => t.completed).length / list.length) * 100);
  }

  return {
    focusMinutesToday, focusMinutesTotal, logFocusMinutes,
    tasksCompletedOn, tasksCompletedToday, overdueTasks,
    productivityScore, last7Days, byCategory,
    mostProductiveDay, mostProductiveCategory,
    averageCompletionMinutes, completionPercentage
  };
})();
