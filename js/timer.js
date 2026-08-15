/* ============================================================
   FOCUSFORGE — timer.js
   Pomodoro / custom countdown timer. Emits callbacks so ui.js
   can render the ring + digits without owning timing logic.
   ============================================================ */

const FocusTimer = (() => {
  let totalSeconds = 25 * 60;
  let remaining = totalSeconds;
  let intervalId = null;
  let running = false;
  let mode = "pomodoro";       // pomodoro | short | long | custom
  let taskId = null;
  let onTick = () => {};
  let onComplete = () => {};
  let accumulatedFocusSeconds = 0; // only counted for "pomodoro"/"custom" (actual work) modes

  function configure({ minutes, mode: m, taskId: tId }) {
    stop();
    mode = m || "pomodoro";
    taskId = tId || null;
    totalSeconds = Math.max(1, Math.round(minutes * 60));
    remaining = totalSeconds;
    accumulatedFocusSeconds = 0;
    onTick(state());
  }

  function state() {
    return {
      totalSeconds, remaining, running, mode, taskId,
      percentElapsed: 1 - remaining / totalSeconds
    };
  }

  function start() {
    if (running) return;
    running = true;
    intervalId = setInterval(() => {
      remaining -= 1;
      if (isWorkMode()) accumulatedFocusSeconds += 1;
      if (remaining <= 0) {
        remaining = 0;
        onTick(state());
        complete();
        return;
      }
      onTick(state());
    }, 1000);
    onTick(state());
  }

  function pause() {
    running = false;
    clearInterval(intervalId);
    onTick(state());
  }

  function toggle() {
    if (running) pause(); else start();
  }

  function reset() {
    stop();
    remaining = totalSeconds;
    accumulatedFocusSeconds = 0;
    onTick(state());
  }

  function stop() {
    running = false;
    clearInterval(intervalId);
  }

  function complete() {
    stop();
    onComplete({ mode, taskId, focusSeconds: accumulatedFocusSeconds });
  }

  function isWorkMode() {
    return mode === "pomodoro" || mode === "custom";
  }

  function setCallbacks({ tick, complete: onCompleteCb }) {
    if (tick) onTick = tick;
    if (onCompleteCb) onComplete = onCompleteCb;
  }

  function formatMMSS(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = Math.floor(sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  return { configure, start, pause, toggle, reset, stop, state, setCallbacks, formatMMSS };
})();
