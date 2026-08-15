# 🔥 FOCUSFORGE

**A personal productivity command center — not just another to-do list.**

FocusForge helps you answer three questions the moment you open it:

1. **What do I need to do?**
2. **What should I do first?**
3. **Am I actually becoming more productive?**

Built entirely with HTML, CSS, and vanilla JavaScript. No backend, no account, no tracking — your tasks stay on your device.

> Created by **Abhinaya Tripathee** · [github.com/abhinaya-codex](https://github.com/abhinaya-codex)

---

## ✨ Features

- **Focus Engine** — a local, transparent scoring algorithm recommends the single best task to work on right now, based on priority, deadline urgency, overdue status, mission membership, and estimated duration. No external AI calls.
- **Task Manager** — create, edit, delete, complete, and organize tasks with priority, category, deadline, duration, notes, and subtasks. Filter by All / Today / Upcoming / Completed / Overdue / High Priority, and sort by priority, deadline, duration, or recency.
- **Quick Capture** — type "Finish physics chapter by 9 PM" and FocusForge parses the title, deadline, and priority automatically.
- **Daily Mission** — pin your 3 most important tasks for the day and track completion at a glance.
- **Focus Mode** — a distraction-free Pomodoro / custom timer with start, pause, resume, reset, short break, and long break, plus automatic focus-time tracking.
- **Streak System** — a GitHub-style heatmap of the last 12 weeks, current streak, longest streak, and weekly consistency.
- **Productivity Analytics** — completed tasks over the last 7 days, completion by category, most productive day, average completion time, and overall completion rate — all rendered as hand-built SVG charts (no chart library).
- **Deadline Radar** — a live view of what's due soon and what's already overdue.
- **Calendar** — a month view with deadline markers.
- **Daily Review** — a end-of-day summary with a one-click "move unfinished tasks to tomorrow."
- **Data ownership** — export everything to a JSON file, import it back on any device, or clear it all with a confirmation step.
- **Installable PWA** — works offline once installed, on desktop, tablet, and mobile.
- **Keyboard shortcuts** — `N` new task, `F` Focus Mode, `D` Dashboard, `T` Tasks, `Esc` close modal.

---

## 🖼️ Screenshots

_Add screenshots of your own instance here once deployed — e.g. `assets/screenshots/dashboard.png`, `assets/screenshots/focus-mode.png`._

---

## 🧠 The Focus Engine algorithm

Every open task gets a score:

```
Task Score =
    Priority Weight        (critical / important / normal)
  + Deadline Urgency        (scales up as the deadline approaches, within a 72h horizon)
  + Overdue Bonus           (flat bonus once a deadline has passed)
  + Mission Bonus           (bonus if the task is one of today's 3 mission tasks)
  + Short Task Bonus        (small tasks get a nudge so quick wins surface)
```

The task with the highest score becomes **"Your Next Move"** on the dashboard, along with a plain-language explanation of why it was picked. All weights live in `js/focus-engine.js` as plain constants — tune them freely.

---

## 🛠️ Tech stack

- HTML5, CSS3 (custom properties, glassmorphism, no framework)
- Vanilla JavaScript (ES6+, no build step, no dependencies)
- `localStorage` for persistence
- Service Worker + Web App Manifest for offline/installable behavior
- Hand-rolled SVG for charts, icons, and the timer ring

No React, no bundler, no npm install required.

---

## 🚀 Installation & local development

FocusForge is a static site — there is nothing to build.

```bash
git clone https://github.com/abhinaya-codex/focusforge.git
cd focusforge
```

Then either:

- Open `index.html` directly in a browser, **or**
- Serve it locally so the service worker and manifest behave exactly as they would in production:

```bash
# any static file server works, for example:
python3 -m http.server 8080
# then visit http://localhost:8080
```

To install it as an app, open it in a Chromium-based browser or Safari and use "Install App" / "Add to Home Screen."

---

## 💾 How data storage works

FocusForge stores a single JSON object in the browser's `localStorage` under the key `focusforge:v1`, containing:

- `tasks` — every task, including subtasks and mission assignment
- `categories` — your custom category list
- `settings` — theme, timer durations, goals, notification preference
- `focusLog` — per-day logged focus minutes
- `streak` — current streak, longest streak, and active dates

Nothing ever leaves your device. You can inspect it yourself in DevTools → Application → Local Storage, export it as a portable `.json` backup from **Settings → Your data**, or wipe it entirely with one confirmed action.

---

## 📱 Progressive Web App

- `manifest.json` defines the installable app identity (name, icons, theme colors, standalone display).
- `service-worker.js` pre-caches the app shell (HTML, CSS, JS, icons) on install and serves it cache-first, so FocusForge keeps working with no network connection after the first visit.
- The layout is responsive from small phones through wide desktop monitors.

---

## 🔐 Privacy

> **Your tasks stay on your device.**

FocusForge collects no personal information and requires no login, account, backend, database, or API key. It makes zero network requests except to load its own static files and, optionally, to check for app updates via the service worker.

---

## 📁 Project structure

```text
focusforge/
│
├── index.html
├── README.md
├── LICENSE
├── manifest.json
├── service-worker.js
│
├── css/
│   └── style.css
│
├── js/
│   ├── app.js            # boot sequence, event wiring, clock, shortcuts
│   ├── ui.js              # all rendering + DOM interaction
│   ├── tasks.js            # task CRUD, filtering, sorting, quick capture parsing
│   ├── focus-engine.js      # local recommendation scoring algorithm
│   ├── timer.js              # Pomodoro / custom countdown timer
│   ├── analytics.js           # productivity stats + streak tracking
│   └── storage.js              # localStorage persistence layer
│
└── assets/
    └── icons/
        ├── icon.svg
        └── icon-maskable.svg
```

---

## 🧭 Future improvements

- IndexedDB backend for larger histories and richer querying
- Drag-and-drop task reordering and subtask reordering
- Recurring tasks and habit tracking distinct from one-off tasks
- Optional end-to-end encrypted sync between your own devices (still no server-side account)
- Natural-language quick capture with more date/time patterns ("next Monday", "in 3 hours")
- Home-screen widgets via the PWA Widgets API where supported

---

## 👑 Creator & GitHub

**Created by:** Abhinaya Tripathee
**GitHub:** [github.com/abhinaya-codex](https://github.com/abhinaya-codex)

Contributions, forks, and issues are welcome.
