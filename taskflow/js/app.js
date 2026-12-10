"use strict";

(() => {
  const { validation, storage, ui } = TaskFlow;
  const loaded = storage.load();
  let tasks = loaded.tasks;
  let storageBlocked = Boolean(loaded.error);
  let editingId = null;
  let confirmation = null;
  let submitting = false;
  const selected = new Set();
  const filters = storage.loadPreferences();
  const form = document.getElementById("task-form");
  const taskDialog = document.getElementById("task-dialog");
  const confirmDialog = document.getElementById("confirm-dialog");
  const openers = new Map();

  const visibleTasks = () => {
    const query = filters.search.toLocaleLowerCase();
    const weights = { High: 0, Medium: 1, Low: 2 };
    return tasks.filter((task) =>
      (!query || [task.title, task.description, task.category].some((value) => value.toLocaleLowerCase().includes(query))) &&
      (filters.status === "all" || (filters.status === "active" ? task.status !== "Completed" : task.status === filters.status)) &&
      (filters.priority === "all" || task.priority === filters.priority) &&
      (!filters.category || task.category === filters.category)
    ).sort((first, second) => {
      let order = 0;
      if (filters.sort === "due") order = first.dueDate.localeCompare(second.dueDate);
      else if (filters.sort === "newest") order = second.createdAt.localeCompare(first.createdAt);
      else if (filters.sort === "priority") order = weights[first.priority] - weights[second.priority];
      else if (filters.sort === "title") order = first.title.localeCompare(second.title);
      return order || first.title.localeCompare(second.title) || first.id.localeCompare(second.id);
    });
  };

  const render = () => {
    const visible = visibleTasks();
    const visibleIds = new Set(visible.map((task) => task.id));
    selected.forEach((id) => { if (!visibleIds.has(id)) selected.delete(id); });
    ui.render(tasks, visible, filters, selected, storageBlocked);
    document.querySelectorAll('[data-action="create"]').forEach((button) => { button.disabled = storageBlocked; });
    document.getElementById("empty-action").disabled = storageBlocked && !hasFilters();
    document.querySelectorAll('#task-list button, #task-list select').forEach((control) => { control.disabled = storageBlocked; });
  };

  const hasFilters = () => Boolean(filters.search || filters.status !== "all" || filters.priority !== "all" || filters.category);

  const persistFilters = () => {
    storage.savePreferences(filters);
  };

  const syncFilters = () => {
    document.getElementById("search").value = filters.search;
    document.getElementById("status-filter").value = filters.status;
    document.getElementById("priority-filter").value = filters.priority;
    document.getElementById("category-filter").value = filters.category;
    document.getElementById("sort").value = filters.sort;
    persistFilters();
    render();
  };

  const clearFilters = () => {
    selected.clear();
    Object.assign(filters, { search: "", status: "all", priority: "all", category: "" });
    syncFilters();
    document.getElementById("search").focus();
  };

  const openDialog = (dialog) => {
    openers.set(dialog, document.activeElement);
    dialog.showModal();
  };

  [taskDialog, confirmDialog].forEach((dialog) => {
    dialog.addEventListener("close", () => {
      const opener = openers.get(dialog);
      if (opener && opener.isConnected && !opener.disabled) opener.focus();
      else document.querySelector('[data-action="create"]').focus();
      if (dialog === confirmDialog) confirmation = null;
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')].filter((control) => !control.hidden && control.getClientRects().length);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  });

  const setInlineError = (id, message) => {
    const node = document.getElementById(id);
    node.textContent = message || "";
    node.hidden = !message;
  };

  const commit = (next, message, errorId, onSuccess) => {
    const result = storage.save(next);
    if (!result.ok) {
      ui.warning(result.error);
      if (errorId) setInlineError(errorId, result.error);
      else ui.notify(result.error, true);
      return false;
    }
    tasks = next;
    if (onSuccess) onSuccess();
    ui.warning(null);
    render();
    ui.notify(message);
    return true;
  };

  const openTask = (task = null) => {
    if (storageBlocked) return;
    form.reset();
    editingId = task ? task.id : null;
    ui.showErrors({});
    setInlineError("form-error", null);
    const values = task || { title: "", description: "", priority: "Medium", status: "To Do", category: "Work", dueDate: validation.today() };
    ["title", "description", "priority", "status", "category", "dueDate"].forEach((key) => { form.elements.namedItem(key).value = values[key]; });
    document.getElementById("dialog-title").textContent = task ? "Edit task" : "Create a task";
    document.querySelector("#save-task span").textContent = task ? "Save changes" : "Create task";
    openDialog(taskDialog);
    document.getElementById("title").focus();
  };

  const askConfirmation = (kind, task = null) => {
    confirmation = { kind, id: task?.id, ids: kind === "bulk-delete" ? [...selected] : [] };
    const bulk = kind === "bulk-delete";
    const count = confirmation.ids.length;
    document.getElementById("confirm-title").textContent = kind === "reset" ? "Reset saved data?" : bulk ? "Delete selected tasks?" : "Delete task?";
    document.getElementById("confirm-description").textContent = kind === "reset"
      ? "This permanently removes Task Flow's saved data on this device. This cannot be undone."
      : bulk ? `Delete ${count} selected ${count === 1 ? "task" : "tasks"}? This cannot be undone.`
        : `Delete "${task.title}"? This cannot be undone.`;
    document.querySelector("#confirm-action span").textContent = kind === "reset" ? "Reset saved data" : bulk ? "Delete selected" : "Delete task";
    setInlineError("confirm-error", null);
    openDialog(confirmDialog);
  };

  const createId = () => {
    let id;
    do { id = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; } while (tasks.some((task) => task.id === id));
    return id;
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submitting) return;
    const result = validation.validate(Object.fromEntries(new FormData(form)));
    ui.showErrors(result.errors);
    setInlineError("form-error", null);
    if (!result.valid) return;
    submitting = true;
    document.getElementById("save-task").disabled = true;
    try {
      const now = new Date().toISOString();
      const original = editingId ? tasks.find((task) => task.id === editingId) : null;
      if (editingId && !original) {
        setInlineError("form-error", "This task no longer exists. Close the form and try again.");
        return;
      }
      const task = { ...result.task, id: original?.id || createId(), createdAt: original?.createdAt || now, updatedAt: now };
      const next = original ? tasks.map((item) => item.id === original.id ? task : item) : [...tasks, task];
      if (commit(next, original ? "Task updated." : "Task created.", "form-error")) taskDialog.close();
    } finally {
      submitting = false;
      document.getElementById("save-task").disabled = false;
    }
  });

  form.addEventListener("input", (event) => {
    const field = event.target.name;
    const error = document.getElementById(`${field}-error`);
    if (error) { error.textContent = ""; event.target.setAttribute("aria-invalid", "false"); }
  });

  document.addEventListener("click", (event) => {
    const close = event.target.closest("[data-close]");
    if (close) { document.getElementById(close.dataset.close).close(); return; }
    const create = event.target.closest('[data-action="create"]');
    if (create) { openTask(); return; }
    const view = event.target.closest("[data-view], [data-stat]");
    if (view) {
      selected.clear();
      filters.status = view.dataset.view || view.dataset.stat;
      syncFilters();
      return;
    }
    const action = event.target.closest("#task-list button[data-action]");
    if (!action || storageBlocked) return;
    const task = tasks.find((item) => item.id === action.dataset.id);
    if (!task) return;
    if (action.dataset.action === "edit") openTask(task);
    else if (action.dataset.action === "delete") askConfirmation("delete", task);
  });

  document.getElementById("task-list").addEventListener("change", (event) => {
    const checkbox = event.target.closest(".task-select");
    if (checkbox && !storageBlocked) {
      if (checkbox.checked) selected.add(checkbox.dataset.id);
      else selected.delete(checkbox.dataset.id);
      ui.renderSelection(visibleTasks(), selected, storageBlocked);
      return;
    }
    const control = event.target.closest('select[data-action="status"]');
    if (!control || storageBlocked) return;
    const task = tasks.find((item) => item.id === control.dataset.id);
    if (!task) return;
    const value = control.value;
    if (!validation.statuses.includes(value)) { control.value = task.status; return; }
    if (!commit(tasks.map((item) => item.id === task.id ? { ...item, status: value, updatedAt: new Date().toISOString() } : item), "Task status updated.")) {
      control.value = task.status;
    } else {
      const replacement = [...document.querySelectorAll('#task-list select')].find((select) => select.dataset.id === task.id);
      (replacement || document.querySelector('[data-action="create"]')).focus();
    }
  });

  document.getElementById("select-all").addEventListener("change", (event) => {
    if (storageBlocked) return;
    visibleTasks().forEach((task) => {
      if (event.target.checked) selected.add(task.id);
      else selected.delete(task.id);
    });
    ui.renderSelection(visibleTasks(), selected, storageBlocked);
  });

  document.getElementById("complete-selected").addEventListener("click", () => {
    if (storageBlocked || !selected.size) return;
    const now = new Date().toISOString();
    const next = tasks.map((task) => selected.has(task.id) && task.status !== "Completed" ? { ...task, status: "Completed", updatedAt: now } : task);
    if (commit(next, "Selected tasks completed.", null, () => selected.clear())) {
      const selectAll = document.getElementById("select-all");
      (selectAll.disabled ? document.querySelector('[data-action="create"]') : selectAll).focus();
    }
  });

  document.getElementById("delete-selected").addEventListener("click", () => {
    if (!storageBlocked && selected.size) askConfirmation("bulk-delete");
  });

  document.getElementById("confirm-action").addEventListener("click", () => {
    if (!confirmation) return;
    if (confirmation.kind === "reset") {
      const result = storage.reset();
      if (!result.ok) { setInlineError("confirm-error", result.error); return; }
      tasks = [];
      selected.clear();
      storageBlocked = false;
      ui.warning(null);
      render();
      ui.notify("Saved data reset. Your workspace is ready.");
      confirmDialog.close();
    } else if (confirmation.kind === "bulk-delete") {
      const ids = new Set(confirmation.ids);
      if (commit(tasks.filter((task) => !ids.has(task.id)), "Selected tasks deleted.", "confirm-error", () => selected.clear())) confirmDialog.close();
    } else if (commit(tasks.filter((task) => task.id !== confirmation.id), "Task deleted.", "confirm-error")) {
      confirmDialog.close();
    }
  });

  document.getElementById("search").addEventListener("input", (event) => {
    selected.clear();
    filters.search = event.target.value.trim();
    persistFilters();
    render();
  });
  [["status-filter", "status"], ["priority-filter", "priority"], ["category-filter", "category"], ["sort", "sort"]].forEach(([id, key]) => {
    document.getElementById(id).addEventListener("change", (event) => {
      if (key !== "sort") selected.clear();
      filters[key] = event.target.value;
      persistFilters();
      render();
    });
  });
  document.getElementById("clear-filters").addEventListener("click", clearFilters);
  document.getElementById("empty-action").addEventListener("click", () => { if (hasFilters()) clearFilters(); else openTask(); });
  document.getElementById("reset-storage").addEventListener("click", () => askConfirmation("reset"));

  TaskFlow.auth.onChange((user) => {
    storage.setUser(user?.id);
    const result = storage.load();
    tasks = result.tasks;
    storageBlocked = !user || Boolean(result.error);
    selected.clear();
    editingId = null;
    confirmation = null;
    form.reset();
    Object.assign(filters, storage.loadPreferences());
    ui.warning(result.error, result.recoverable);
    syncFilters();
  });

  const refreshDate = () => {
    document.getElementById("today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date());
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { refreshDate(); render(); } });
  refreshDate();
  ui.warning(loaded.error, loaded.recoverable);
  syncFilters();
})();