"use strict";

window.TaskFlow = window.TaskFlow || {};

TaskFlow.storage = (() => {
  let key = null;
  let preferencesKey = null;
  const defaultPreferences = { search: "", status: "all", priority: "all", category: "", sort: "due" };
  let blocked = false;

  const load = () => {
    if (!key) return { tasks: [], error: null, recoverable: false };
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) {
        blocked = false;
        return { tasks: [], error: null, recoverable: false };
      }
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.tasks) ||
          !data.tasks.every(TaskFlow.validation.validStoredTask) ||
          new Set(data.tasks.map((task) => task.id)).size !== data.tasks.length) {
        throw new Error("Invalid saved data");
      }
      blocked = false;
      return { tasks: data.tasks, error: null, recoverable: false };
    } catch (error) {
      blocked = true;
      const unreadable = error instanceof SyntaxError || error.message === "Invalid saved data";
      return {
        tasks: [],
        error: unreadable
          ? "Saved tasks could not be read. Your data has not been changed. Reset saved data to start again."
          : "Browser storage is unavailable. Allow local storage, then reload to access and save tasks.",
        recoverable: unreadable,
      };
    }
  };

  const save = (tasks) => {
    if (!key) return { ok: false, error: "Log in before changing tasks." };
    if (blocked) return { ok: false, error: "Resolve the saved-data warning before changing tasks." };
    try {
      window.localStorage.setItem(key, JSON.stringify({ version: 1, tasks }));
      return { ok: true };
    } catch {
      return { ok: false, error: "Tasks could not be saved. Browser storage may be full or disabled. Your changes have not been applied." };
    }
  };

  const reset = () => {
    if (!key) return { ok: false, error: "Log in before resetting tasks." };
    try {
      window.localStorage.removeItem(key);
      blocked = false;
      return { ok: true };
    } catch {
      return { ok: false, error: "Saved data could not be reset. Check your browser storage settings." };
    }
  };

  const loadPreferences = () => {
    if (!preferencesKey) return { ...defaultPreferences };
    try {
      const raw = window.localStorage.getItem(preferencesKey);
      if (raw === null) return { ...defaultPreferences };
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || typeof data.preferences !== "object") return { ...defaultPreferences };
      const preferences = data.preferences;
      const statuses = ["all", "active", "To Do", "In Progress", "Completed"];
      const priorities = ["all", ...TaskFlow.validation.priorities];
      const sorts = ["due", "newest", "priority", "title"];
      return {
        search: typeof preferences.search === "string" ? preferences.search.trim().slice(0, 200) : "",
        status: statuses.includes(preferences.status) ? preferences.status : "all",
        priority: priorities.includes(preferences.priority) ? preferences.priority : "all",
        category: typeof preferences.category === "string" ? preferences.category.slice(0, 40) : "",
        sort: sorts.includes(preferences.sort) ? preferences.sort : "due",
      };
    } catch {
      return { ...defaultPreferences };
    }
  };

  const savePreferences = (preferences) => {
    if (!preferencesKey) return { ok: false };
    try {
      window.localStorage.setItem(preferencesKey, JSON.stringify({ version: 1, preferences }));
      return { ok: true };
    } catch {
      return { ok: false };
    }
  };

  const setUser = (id) => {
    key = id ? `taskflow.tasks.v1:${encodeURIComponent(id)}` : null;
    preferencesKey = id ? `taskflow.preferences.v1:${encodeURIComponent(id)}` : null;
    blocked = false;
  };

  return { load, save, reset, loadPreferences, savePreferences, setUser };
})();