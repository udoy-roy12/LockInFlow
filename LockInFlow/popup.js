const MODE_LABELS = {
  focus: "FOCUS TIME",
  shortBreak: "SHORT BREAK",
  longBreak: "LONG BREAK"
};
const MODE_CAPTIONS = {
  focus: "One thing at a time",
  shortBreak: "A moment to reset",
  longBreak: "Step away and recharge"
};

let data;

function send(type, extra = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, ...extra }, response => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (response && response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

function showError(error) {
  document.getElementById("error-message").textContent = error.message || String(error);
}

function clearError() {
  document.getElementById("error-message").textContent = "";
}

function durationForMode() {
  const settings = data.settings;
  if (data.timer.mode === "shortBreak") return settings.shortBreakMinutes;
  if (data.timer.mode === "longBreak") return settings.longBreakMinutes;
  return settings.focusMinutes;
}

function remainingMilliseconds(now = Date.now()) {
  const timer = data.timer;
  if (timer.status === "running" && timer.endsAt !== null) {
    return Math.max(0, timer.endsAt - now);
  }
  if (timer.status === "paused" && timer.remainingMs !== null) return timer.remainingMs;
  return durationForMode() * 60_000;
}

function renderTimer() {
  const timer = data.timer;
  const remaining = remainingMilliseconds();
  const seconds = Math.ceil(remaining / 1000);
  document.getElementById("clock").textContent =
    `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  document.getElementById("mode-label").textContent = MODE_LABELS[timer.mode];
  document.getElementById("timer-caption").textContent = MODE_CAPTIONS[timer.mode];
  document.getElementById("start-button").textContent =
    timer.status === "running" ? "Pause" : timer.status === "paused" ? "Resume" :
      timer.mode === "focus" ? "Start focus" : "Start break";
  document.getElementById("reset-button").disabled = timer.status === "idle";
  document.querySelectorAll(".mode").forEach(button => {
    button.classList.toggle("active", button.dataset.mode === timer.mode);
  });
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function sessionsOn(date) {
  const key = dateKey(date);
  return data.sessions.filter(session => dateKey(new Date(session.completedAt)) === key);
}

function renderToday() {
  const sessions = sessionsOn(new Date());
  const minutes = sessions.reduce((total, session) => total + session.durationMinutes, 0);
  document.getElementById("today-count").textContent = sessions.length;
  document.getElementById("today-minutes").textContent = minutes;
}

function renderProgress() {
  const now = new Date();
  const todaySessions = sessionsOn(now);
  const todayMinutes = todaySessions.reduce((total, session) => total + session.durationMinutes, 0);
  const week = [];
  const mondayOffset = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset);
    const sessions = sessionsOn(date);
    week.push({
      date,
      minutes: sessions.reduce((total, session) => total + session.durationMinutes, 0),
      count: sessions.length
    });
  }
  const weekMinutes = week.reduce((total, day) => total + day.minutes, 0);
  const weekCount = week.reduce((total, day) => total + day.count, 0);
  document.getElementById("progress-today").textContent = `${todayMinutes} min`;
  document.getElementById("progress-today-sessions").textContent =
    `${todaySessions.length} focus ${todaySessions.length === 1 ? "session" : "sessions"}`;
  document.getElementById("progress-week").textContent = `${weekMinutes} min`;
  document.getElementById("progress-week-sessions").textContent =
    `${weekCount} focus ${weekCount === 1 ? "session" : "sessions"}`;
  document.getElementById("goal-badge").textContent =
    `${todaySessions.length} / ${data.settings.dailyGoal} today`;

  const maximum = Math.max(1, ...week.map(day => day.minutes));
  document.getElementById("week-chart").innerHTML = week.map(day => {
    const height = day.minutes ? Math.max(5, day.minutes / maximum * 58) : 2;
    const label = day.date.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2);
    const isToday = dateKey(day.date) === dateKey(now);
    return `<div class="chart-day${isToday ? " today" : ""}" title="${day.minutes} focus minutes">
      <span class="chart-value">${day.minutes || ""}</span>
      <div class="bar-track"><div class="bar" style="height:${height}px"></div></div>
      <label>${label}</label>
    </div>`;
  }).join("");

  const list = document.getElementById("session-list");
  if (!data.sessions.length) {
    list.innerHTML = '<li class="empty-history">Completed focus sessions will show up here.</li>';
    return;
  }
  list.innerHTML = data.sessions.slice(0, 8).map(session => {
    const task = escapeHtml(session.task || "Focus session");
    const date = new Date(session.completedAt);
    const when = dateKey(date) === dateKey(now)
      ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : date.toLocaleDateString([], { month: "short", day: "numeric" });
    return `<li><strong>${task} · ${session.durationMinutes} min</strong><span>${when}</span></li>`;
  }).join("");
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function renderSettings() {
  document.getElementById("focus-minutes").value = data.settings.focusMinutes;
  document.getElementById("short-minutes").value = data.settings.shortBreakMinutes;
  document.getElementById("long-minutes").value = data.settings.longBreakMinutes;
  document.getElementById("long-every").value = data.settings.longBreakEvery;
  document.getElementById("daily-goal").value = data.settings.dailyGoal;
}

function render() {
  renderTimer();
  renderToday();
  renderProgress();
  renderSettings();
  document.getElementById("task-input").value = data.timer.task;
}

async function refresh() {
  data = await send("get");
  render();
}

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab === button));
    document.getElementById("timer-view").classList.toggle("hidden", button.dataset.view !== "timer");
    document.getElementById("progress-view").classList.toggle("hidden", button.dataset.view !== "progress");
  });
});

document.querySelectorAll(".mode").forEach(button => {
  button.addEventListener("click", async () => {
    try {
      clearError();
      data = await send("selectMode", { mode: button.dataset.mode });
      render();
    } catch (error) {
      showError(error);
    }
  });
});

document.getElementById("start-button").addEventListener("click", async () => {
  try {
    clearError();
    data = await send(data.timer.status === "running" ? "pause" : "start");
    render();
  } catch (error) {
    showError(error);
  }
});

document.getElementById("reset-button").addEventListener("click", async () => {
  try {
    clearError();
    data = await send("reset");
    render();
  } catch (error) {
    showError(error);
  }
});

document.getElementById("task-input").addEventListener("change", async event => {
  try {
    data = await send("saveTask", { task: event.target.value });
    render();
  } catch (error) {
    showError(error);
  }
});

document.getElementById("settings-toggle").addEventListener("click", () => {
  document.getElementById("settings-panel").classList.toggle("hidden");
});
document.getElementById("settings-close").addEventListener("click", () => {
  document.getElementById("settings-panel").classList.add("hidden");
});

document.getElementById("save-settings").addEventListener("click", async () => {
  const settings = {
    focusMinutes: document.getElementById("focus-minutes").value,
    shortBreakMinutes: document.getElementById("short-minutes").value,
    longBreakMinutes: document.getElementById("long-minutes").value,
    longBreakEvery: document.getElementById("long-every").value,
    dailyGoal: document.getElementById("daily-goal").value
  };
  try {
    clearError();
    data = await send("saveSettings", { settings });
    render();
    document.getElementById("settings-message").textContent = "Settings saved.";
  } catch (error) {
    showError(error);
    document.getElementById("settings-message").textContent = "";
  }
});

refresh().catch(showError);
setInterval(() => {
  if (data) renderTimer();
}, 250);
