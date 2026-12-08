const ALARM_NAME = "focusflow-timer";

const DEFAULT_SETTINGS = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  dailyGoal: 8
};

const DEFAULT_STATE = {
  mode: "focus",
  status: "idle",
  remainingMs: null,
  endsAt: null,
  task: "",
  sessionStartedAt: null
};

async function getData() {
  const data = await chrome.storage.local.get(["settings", "timer", "sessions"]);
  return {
    settings: { ...DEFAULT_SETTINGS, ...data.settings },
    timer: { ...DEFAULT_STATE, ...data.timer },
    sessions: Array.isArray(data.sessions) ? data.sessions : []
  };
}

function durationForMode(settings, mode) {
  if (mode === "shortBreak") return settings.shortBreakMinutes;
  if (mode === "longBreak") return settings.longBreakMinutes;
  return settings.focusMinutes;
}

async function respondWithData() {
  const data = await getData();
  return { ...data, now: Date.now() };
}

async function startTimer() {
  const { settings, timer } = await getData();
  const remainingMs = timer.status === "paused" && timer.remainingMs !== null
    ? timer.remainingMs
    : durationForMode(settings, timer.mode) * 60_000;
  const now = Date.now();
  const nextTimer = {
    ...timer,
    status: "running",
    remainingMs: null,
    endsAt: now + remainingMs,
    sessionStartedAt: timer.sessionStartedAt || now
  };
  await chrome.storage.local.set({ timer: nextTimer });
  await chrome.alarms.create(ALARM_NAME, { when: nextTimer.endsAt });
  return respondWithData();
}

async function pauseTimer() {
  const { timer } = await getData();
  const remainingMs = timer.endsAt === null
    ? timer.remainingMs
    : Math.max(0, timer.endsAt - Date.now());
  const nextTimer = { ...timer, status: "paused", remainingMs, endsAt: null };
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.storage.local.set({ timer: nextTimer });
  return respondWithData();
}

async function resetTimer() {
  const { timer } = await getData();
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.storage.local.set({
    timer: { ...timer, status: "idle", remainingMs: null, endsAt: null, sessionStartedAt: null }
  });
  return respondWithData();
}

async function selectMode(mode) {
  if (!["focus", "shortBreak", "longBreak"].includes(mode)) {
    throw new Error("Unknown timer mode.");
  }
  const { timer } = await getData();
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.storage.local.set({
    timer: {
      ...timer,
      mode,
      status: "idle",
      remainingMs: null,
      endsAt: null,
      sessionStartedAt: null
    }
  });
  return respondWithData();
}

async function saveSettings(settings) {
  const keys = ["focusMinutes", "shortBreakMinutes", "longBreakMinutes", "longBreakEvery", "dailyGoal"];
  const nextSettings = {};
  for (const key of keys) {
    const value = Number(settings[key]);
    if (!Number.isInteger(value) || value < 1 || value > 240) {
      throw new Error(`Please enter a valid value for ${key}.`);
    }
    nextSettings[key] = value;
  }
  const { timer } = await getData();
  await chrome.storage.local.set({ settings: nextSettings });
  if (timer.status === "idle") {
    await chrome.storage.local.set({ timer: { ...timer, remainingMs: null } });
  }
  return respondWithData();
}




async function saveTask(task) {
  const { timer } = await getData();
  await chrome.storage.local.set({ timer: { ...timer, task: String(task).slice(0, 100) } });
  return respondWithData();
}




async function finishTimer() {
  const { settings, timer, sessions } = await getData();
  if (timer.status !== "running" || timer.endsAt === null || timer.endsAt > Date.now()) return;

  const completedFocus = timer.mode === "focus";
  const nextSessions = completedFocus
    ? [{
        completedAt: Date.now(),
        durationMinutes: settings.focusMinutes,
        task: timer.task.trim()
      }, ...sessions].slice(0, 5000)
    : sessions;
  const nextMode = completedFocus
    ? nextSessions.length % settings.longBreakEvery === 0 ? "longBreak" : "shortBreak"
    : "focus";
  const nextTimer = {
    ...timer,
    mode: nextMode,
    status: "idle",
    remainingMs: null,
    endsAt: null,
    sessionStartedAt: null
  };

  await chrome.storage.local.set({ timer: nextTimer, sessions: nextSessions });
  const message = completedFocus
    ? "Focus session complete. Take a well-earned break."
    : "Break complete. Ready for another focus session?";
  await chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "Focusflow",
    message
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const actions = {
    get: () => respondWithData(),
    start: () => startTimer(),
    pause: () => pauseTimer(),
    reset: () => resetTimer(),
    selectMode: () => selectMode(message.mode),
    saveSettings: () => saveSettings(message.settings),
    saveTask: () => saveTask(message.task)
  };
  const action = actions[message && message.type];
  if (!action) return false;
  action().then(sendResponse).catch(error => sendResponse({ error: error.message }));
  return true;
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === ALARM_NAME) finishTimer().catch(error => console.error(error));
});

chrome.runtime.onInstalled.addListener(() => {
  getData().then(data => chrome.storage.local.set({
    settings: data.settings,
    timer: data.timer,
    sessions: data.sessions
  })).catch(error => console.error(error));
});
