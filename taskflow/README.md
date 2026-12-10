# Task Flow

A responsive personal task dashboard built with HTML5, CSS3, and vanilla JavaScript, using Supabase Auth for administrator-managed email/password accounts. No framework, build step, or application dependencies.

## Open The App

1. Create a Supabase project. In Authentication settings, disable new user signups (accounts are administrator-managed). Enable the Email provider and configure password policies and authentication rate limits.
2. Create and confirm users through the Supabase Authentication dashboard. Administrators manage account creation, disabling accounts, and password resets; there is no public registration or password-reset flow in this app. Deliver credentials through a secure channel.
3. Set `supabaseUrl` (the project's HTTPS URL) and `supabasePublishableKey` in `js/config.js`. Use only the **publishable** key (or legacy **anon** key), never a secret or service-role key. These settings are public browser configuration.
4. Serve this directory with a static web server, such as `python3 -m http.server 8000`, and visit `http://localhost:8000`. Deploy using HTTPS. Opening `index.html` directly also works in browsers that allow the provider's cross-origin requests from file pages; a web server is recommended.

Log in with a provisioned account. Incorrect credentials, network failures, and provider errors display feedback. Log out using the sidebar button. An unconfigured installation shows setup feedback and does not expose a workspace.

### Sessions and local data

Passwords are sent directly to Supabase over HTTPS, never saved by Task Flow, and cleared from the form after submission. Access tokens stay in memory only; refresh tokens are not retained. Reloading, closing the page, or access-token expiry requires logging in again. Logout immediately clears local authenticated state and asks Supabase to revoke the current session's refresh token. As with other JWT-based sessions, an already-issued access token remains valid until expiry; configure a suitably short JWT lifetime in Supabase. If server sign-out fails, the app still clears its local session and explicitly reports that revocation could not be confirmed.

Tasks and preferences are saved in this browser's LocalStorage under `taskflow.tasks.v1:<encoded-user-id>` and `taskflow.preferences.v1:<encoded-user-id>`. Logging out removes the workspace and drafts from the UI, not saved tasks. Account switching loads a separate workspace. Existing unscoped `taskflow.tasks.v1` data is left untouched and is not automatically assigned to any account.

LocalStorage is **not encrypted or an authorization boundary**: anyone with access to this browser profile/developer tools can read local tasks. Do not use shared browser profiles for sensitive data. Authentication verifies identity but does not provide protected cloud task storage or device synchronization. Clearing browser storage removes saved tasks.

Google Fonts and an Unsplash workspace photograph are optional visual enhancements. Authentication requires a network connection to Supabase.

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
- `js/config.js`: public Supabase project configuration.
- `js/auth.js`: provider login/logout, in-memory sessions, expiry, and authentication UI.
- `tests/auth-check.cjs`: authentication browser checks with mocked provider responses.
- `tests/browser-check.cjs`: browser regression checks.

## Browser Checks

The optional test tooling is installed outside the application. With Node.js and npm installed, run from this directory:

```sh
npm install --prefix /tmp/task-flow-browser-check --no-save --package-lock=false playwright
/tmp/task-flow-browser-check/node_modules/.bin/playwright install chromium
NODE_PATH=/tmp/task-flow-browser-check/node_modules node tests/browser-check.cjs
NODE_PATH=/tmp/task-flow-browser-check/node_modules node tests/auth-check.cjs
```

Checks cover CRUD, bulk actions, all task fields, refresh persistence, input validation, safe text rendering, combined filters, sorting, status changes, date labels, keyboard focus, deletion confirmation, storage recovery, failed writes, blocked storage, and layouts from 320px to 1440px. Tests run in isolated browser contexts, not your personal workspace.

Authentication checks cover login success, invalid credentials, provider/network errors, logout, expiry, account isolation, missing configuration, and absence of credentials/tokens in browser storage. Provider responses are mocked, so no real Supabase account is required for these checks. Before deployment, also verify login/logout with a provisioned account against your configured Supabase project.

Desktop, mobile, and mobile-form screenshots are written to `/tmp/task-flow-desktop.png`, `/tmp/task-flow-mobile.png`, and `/tmp/task-flow-mobile-form.png`.