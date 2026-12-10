# Task Flow

A responsive personal task dashboard built with HTML5, CSS3, and vanilla JavaScript. No framework, backend, build step, or application dependencies.

## Open The App

Open `index.html` in a modern browser. No local server is required.

Tasks are saved to this browser's LocalStorage under `taskflow.tasks.v1`. Use the same browser and file location to revisit them. Data is not synchronized between devices or browsers. Clearing browser storage removes saved tasks.

Google Fonts and an Unsplash workspace photograph are optional visual enhancements. Without a network connection, fallback fonts and a solid image background are used; task functionality remains available.

## Features

- Create, view, edit, and delete tasks with title, description, priority, status, category, and due date.
- Change task status directly from the task list; expand notes to view full descriptions.
- Select individual tasks or all visible tasks to complete or delete them together. Selection is cleared when filters change or after a successful bulk action; sorting preserves it.
- Search titles, descriptions, and categories; combine status, priority, and category filters.
- Sort by due date, creation time, priority, or title.
- Preserve search, status, priority, category, and sort preferences across browser reloads.
- View global task counts and completion progress; highlight overdue unfinished tasks.
- Validate required fields and lengths, confirm deletion, and navigate dialogs using the keyboard.
- Preserve existing state and form input if saving fails. Unreadable saved data requires explicit confirmation before reset.

Titles and categories are required, with limits of 120 and 40 characters. Descriptions are optional, with a 2,000-character limit. Due dates are required; past dates are allowed.

## Files

- `index.html`: semantic dashboard, forms, and dialogs.
- `css/styles.css`: responsive styling and visual tokens.
- `js/validation.js`: input and saved-record validation, local-calendar date helpers.
- `js/storage.js`: guarded, versioned persistence and explicit recovery.
- `js/ui.js`: safe DOM rendering, counts, feedback, and inline errors.
- `js/app.js`: state, CRUD operations, filters, sorting, and dialog interaction.
- `tests/browser-check.cjs`: browser regression checks.

## Browser Checks

The optional test tooling is installed outside the application. With Node.js and npm installed, run from this directory:

```sh
npm install --prefix /tmp/task-flow-browser-check --no-save --package-lock=false playwright
/tmp/task-flow-browser-check/node_modules/.bin/playwright install chromium
NODE_PATH=/tmp/task-flow-browser-check/node_modules node tests/browser-check.cjs
```

Checks cover CRUD, bulk actions, all task fields, refresh persistence, input validation, safe text rendering, combined filters, sorting, status changes, date labels, keyboard focus, deletion confirmation, storage recovery, failed writes, blocked storage, and layouts from 320px to 1440px. Tests run in isolated browser contexts, not your personal workspace.

Desktop, mobile, and mobile-form screenshots are written to `/tmp/task-flow-desktop.png`, `/tmp/task-flow-mobile.png`, and `/tmp/task-flow-mobile-form.png`.