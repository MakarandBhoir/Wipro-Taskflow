"use strict";

window.TaskFlow = window.TaskFlow || {};

TaskFlow.ui = (() => {
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const icon = (name) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.classList.add("icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `#icon-${name}`);
    svg.append(use);
    return svg;
  };

  const actionButton = (action, label, name, taskId) => {
    const button = element("button", `icon-button ${action === "delete" ? "delete-button" : ""}`);
    button.type = "button";
    button.dataset.action = action;
    button.dataset.id = taskId;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.append(icon(name));
    return button;
  };

  const formatDate = (value) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(year, month - 1, day));
  };

  const taskRow = (task, selected) => {
    const row = element("li", `task-row ${task.status === "Completed" ? "completed" : ""}`);
    row.dataset.id = task.id;
    const checkbox = element("input", "task-select");
    checkbox.type = "checkbox";
    checkbox.dataset.id = task.id;
    checkbox.checked = selected.has(task.id);
    checkbox.setAttribute("aria-label", `Select ${task.title}`);
    const info = element("div", "task-info");
    info.append(element("h3", "task-title", task.title));
    const meta = element("div", "task-meta");
    meta.append(element("span", "category-tag", task.category));
    info.append(meta);
    if (task.description) {
      const details = element("details", "task-notes");
      details.append(element("summary", "", "View notes"), element("p", "", task.description));
      info.append(details);
    }
    const priority = element("span", `priority-badge priority-${task.priority.toLowerCase()}`, task.priority);
    priority.setAttribute("aria-label", `${task.priority} priority`);
    const status = element("select", `status-select status-${task.status.toLowerCase().replaceAll(" ", "-")}`);
    status.dataset.action = "status";
    status.dataset.id = task.id;
    status.setAttribute("aria-label", `Status for ${task.title}`);
    TaskFlow.validation.statuses.forEach((value) => {
      const option = element("option", "", value);
      option.value = value;
      option.selected = value === task.status;
      status.append(option);
    });
    const overdue = task.status !== "Completed" && task.dueDate < TaskFlow.validation.today();
    const due = element("div", `due-date${overdue ? " overdue" : ""}`);
    const time = element("time", "", formatDate(task.dueDate));
    time.dateTime = task.dueDate;
    due.append(icon("calendar"), time);
    if (overdue) due.append(element("span", "overdue-label", "Overdue"));
    const actions = element("div", "task-actions");
    actions.append(actionButton("edit", `Edit ${task.title}`, "edit", task.id), actionButton("delete", `Delete ${task.title}`, "trash", task.id));
    row.append(checkbox, info, priority, status, due, actions);
    return row;
  };

  const renderSelection = (visible, selected, storageBlocked) => {
    const selectAll = document.getElementById("select-all");
    const selectedCount = visible.filter((task) => selected.has(task.id)).length;
    selectAll.checked = visible.length > 0 && selectedCount === visible.length;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < visible.length;
    selectAll.disabled = storageBlocked || visible.length === 0;
    document.getElementById("selection-count").textContent = `${selectedCount} selected`;
    document.getElementById("complete-selected").disabled = storageBlocked || selectedCount === 0;
    document.getElementById("delete-selected").disabled = storageBlocked || selectedCount === 0;
    document.querySelectorAll(".task-select").forEach((checkbox) => {
      checkbox.checked = selected.has(checkbox.dataset.id);
      checkbox.disabled = storageBlocked;
    });
  };

  const render = (tasks, visible, filters, selected, storageBlocked) => {
    const todo = tasks.filter((task) => task.status === "To Do").length;
    const ongoing = tasks.filter((task) => task.status === "In Progress").length;
    const completed = tasks.filter((task) => task.status === "Completed").length;
    const counts = { "count-total": tasks.length, "count-todo": todo, "count-progress": ongoing, "count-completed": completed, "nav-all": tasks.length, "nav-active": todo + ongoing, "nav-completed": completed };
    Object.entries(counts).forEach(([id, count]) => { document.getElementById(id).textContent = count; });
    const percent = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
    document.getElementById("completion-progress").value = percent;
    document.getElementById("progress-label").textContent = `${percent}%`;
    document.getElementById("progress-copy").textContent = tasks.length ? `${completed} of ${tasks.length} tasks completed. Keep your momentum.` : "A fresh start. Make room for what matters.";
    document.getElementById("task-list").replaceChildren(...visible.map((task) => taskRow(task, selected)));
    renderSelection(visible, selected, storageBlocked);
    document.getElementById("visible-count").textContent = visible.length;
    document.getElementById("list-summary").textContent = `Showing ${visible.length} of ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;
    const filtered = Boolean(filters.search || filters.status !== "all" || filters.priority !== "all" || filters.category);
    document.getElementById("clear-filters").hidden = !filtered;
    document.getElementById("empty-state").hidden = visible.length > 0;
    document.getElementById("empty-title").textContent = filtered ? "No tasks match your filters." : "A clear space. A fresh start.";
    document.getElementById("empty-copy").textContent = filtered ? "Try another search or clear your filters." : "Add your first task and take it one step at a time.";
    document.querySelector("#empty-action span").textContent = filtered ? "Clear filters" : "New task";
    const categories = [...new Set(tasks.map((task) => task.category))].sort((first, second) => first.localeCompare(second));
    if (filters.category && !categories.includes(filters.category)) categories.push(filters.category);
    const categoryFilter = document.getElementById("category-filter");
    const defaultOption = element("option", "", "All categories");
    defaultOption.value = "";
    categoryFilter.replaceChildren(defaultOption, ...categories.map((category) => {
      const option = element("option", "", category);
      option.value = category;
      return option;
    }));
    categoryFilter.value = filters.category;
    document.getElementById("category-options").replaceChildren(...categories.map((category) => {
      const option = element("option");
      option.value = category;
      return option;
    }));
    document.querySelectorAll("[data-view]").forEach((button) => {
      const active = button.dataset.view === filters.status;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    document.querySelectorAll("[data-stat]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.stat === filters.status)));
    const title = filters.status === "all" ? "All tasks" : filters.status === "active" ? "Active tasks" : filters.status;
    document.getElementById("tasks-heading").firstChild.textContent = `${title} `;
    document.querySelector(".breadcrumb strong").textContent = filters.status === "all" ? "Overview" : title;
  };

  const showErrors = (errors) => {
    ["title", "description", "priority", "status", "category", "dueDate"].forEach((field) => {
      document.getElementById(`${field}-error`).textContent = errors[field] || "";
      document.getElementById(field).setAttribute("aria-invalid", String(Boolean(errors[field])));
    });
    const first = Object.keys(errors)[0];
    if (first) document.getElementById(first).focus();
  };

  const warning = (message, recoverable = false) => {
    document.getElementById("storage-warning").hidden = !message;
    document.getElementById("storage-message").textContent = message || "";
    document.getElementById("reset-storage").hidden = !recoverable;
    document.querySelector(".list-footer > span:last-child").textContent = message ? "Storage needs attention" : "Saved on this device";
  };

  let toastTimer;
  const notify = (message, error = false) => {
    const toast = document.getElementById("toast");
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.toggle("error", error);
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, error ? 8000 : 4000);
  };

  return { render, renderSelection, showErrors, warning, notify };
})();