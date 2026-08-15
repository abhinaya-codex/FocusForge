/* ============================================================
   FOCUSFORGE — focus-engine.js
   Local recommendation engine. No external AI — just a
   transparent, tunable scoring function.

   Task Score =
       PriorityWeight
     + DeadlineUrgency
     + ImportanceBonus (mission tasks get a boost)
     + OverdueBonus
     + ShortTaskBonus

   Every weight below is a plain constant — tune freely.
   ============================================================ */

const FocusEngine = (() => {

  const WEIGHTS = {
    priority: { critical: 50, important: 30, normal: 12 },
    overdueBonus: 40,
    missionBonus: 15,
    maxDeadlineUrgency: 45,   // awarded when the deadline is imminent, decays with distance
    urgencyHorizonHours: 72,  // beyond this many hours out, deadline urgency contributes ~0
    maxShortTaskBonus: 15,    // awarded to very quick tasks, decays with duration
    shortTaskCapMinutes: 90   // durations at/above this get ~0 bonus
  };

  function deadlineUrgency(task) {
    if (!task.deadline) return 0;
    const hoursLeft = (new Date(task.deadline).getTime() - Date.now()) / 36e5;
    if (hoursLeft <= 0) return WEIGHTS.maxDeadlineUrgency; // overdue counted fully urgent too
    if (hoursLeft >= WEIGHTS.urgencyHorizonHours) return 0;
    const closeness = 1 - (hoursLeft / WEIGHTS.urgencyHorizonHours);
    return Math.round(WEIGHTS.maxDeadlineUrgency * closeness);
  }

  function shortTaskBonus(task) {
    const d = Math.max(0, task.duration || 0);
    if (d >= WEIGHTS.shortTaskCapMinutes) return 0;
    const closeness = 1 - (d / WEIGHTS.shortTaskCapMinutes);
    return Math.round(WEIGHTS.maxShortTaskBonus * closeness);
  }

  function scoreTask(task, todayStr) {
    let score = 0;
    const reasons = [];

    const pw = WEIGHTS.priority[task.priority] ?? WEIGHTS.priority.normal;
    score += pw;
    if (task.priority === "critical") reasons.push("critical priority");
    else if (task.priority === "important") reasons.push("important priority");

    if (Tasks.isOverdue(task)) {
      score += WEIGHTS.overdueBonus;
      reasons.push("overdue");
    }

    const du = deadlineUrgency(task);
    if (du > 0 && !Tasks.isOverdue(task)) {
      score += du;
      reasons.push("deadline approaching");
    }

    if (task.missionDate === todayStr) {
      score += WEIGHTS.missionBonus;
      reasons.push("part of today's mission");
    }

    const stb = shortTaskBonus(task);
    if (stb > 0) {
      score += stb;
      reasons.push("short completion time");
    }

    return { score, reasons };
  }

  function recommend() {
    const today = Tasks.todayStr();
    const candidates = Tasks.all().filter(t => !t.completed);
    if (candidates.length === 0) return null;

    let best = null;
    for (const task of candidates) {
      const { score, reasons } = scoreTask(task, today);
      if (!best || score > best.score) {
        best = { task, score, reasons };
      }
    }
    return best;
  }

  // 0-100 heat used for the visual gauge; normalizes against a generous ceiling
  function heatPercent(score) {
    const ceiling = WEIGHTS.priority.critical + WEIGHTS.overdueBonus + WEIGHTS.maxDeadlineUrgency + WEIGHTS.missionBonus + WEIGHTS.maxShortTaskBonus;
    return Math.max(4, Math.min(100, Math.round((score / ceiling) * 100)));
  }

  return { WEIGHTS, scoreTask, recommend, heatPercent, deadlineUrgency, shortTaskBonus };
})();
