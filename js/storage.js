"use strict";

window.TaskFlow = window.TaskFlow || {};

TaskFlow.storage = (() => {
  const key = "taskflow.tasks.v1";
  let blocked = false;

  const load = () => {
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
    if (blocked) return { ok: false, error: "Resolve the saved-data warning before changing tasks." };
    try {
      window.localStorage.setItem(key, JSON.stringify({ version: 1, tasks }));
      return { ok: true };
    } catch {
      return { ok: false, error: "Tasks could not be saved. Browser storage may be full or disabled. Your changes have not been applied." };
    }
  };

  const reset = () => {
    try {
      window.localStorage.removeItem(key);
      blocked = false;
      return { ok: true };
    } catch {
      return { ok: false, error: "Saved data could not be reset. Check your browser storage settings." };
    }
  };

  return { load, save, reset };
})();