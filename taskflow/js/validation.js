"use strict";

window.TaskFlow = window.TaskFlow || {};

TaskFlow.validation = (() => {
  const priorities = ["Low", "Medium", "High"];
  const statuses = ["To Do", "In Progress", "Completed"];

  const validDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    if (year < 1000 || year > 9999) return false;
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };

  const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };

  const validate = (values) => {
    const task = {
      title: String(values.title ?? "").trim(),
      description: String(values.description ?? "").trim(),
      category: String(values.category ?? "").trim(),
      priority: values.priority,
      status: values.status,
      dueDate: values.dueDate,
    };
    const errors = {};
    if (!task.title) errors.title = "Enter a task title.";
    else if (task.title.length > 120) errors.title = "Use 120 characters or fewer.";
    if (task.description.length > 2000) errors.description = "Use 2,000 characters or fewer.";
    if (!task.category) errors.category = "Enter a category.";
    else if (task.category.length > 40) errors.category = "Use 40 characters or fewer.";
    if (!priorities.includes(task.priority)) errors.priority = "Select a valid priority.";
    if (!statuses.includes(task.status)) errors.status = "Select a valid status.";
    if (!validDate(task.dueDate)) errors.dueDate = "Choose a valid due date.";
    return { task, errors, valid: Object.keys(errors).length === 0 };
  };

  const validStoredTask = (task) => {
    if (!task || typeof task !== "object" || Array.isArray(task)) return false;
    if (!["title", "description", "category", "priority", "status", "dueDate"].every((key) => typeof task[key] === "string")) return false;
    return validate(task).valid && typeof task.id === "string" && task.id.length > 0 &&
      typeof task.createdAt === "string" && Number.isFinite(Date.parse(task.createdAt)) &&
      typeof task.updatedAt === "string" && Number.isFinite(Date.parse(task.updatedAt));
  };

  return { priorities, statuses, validDate, today, validate, validStoredTask };
})();


// edit...
