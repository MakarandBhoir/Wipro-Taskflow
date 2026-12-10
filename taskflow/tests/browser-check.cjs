const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { installAuth, login } = require('./auth-fixture.cjs');

const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const key = 'taskflow.tasks.v1:test-user';
const preferencesKey = 'taskflow.preferences.v1:test-user';

const run = async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
    await installAuth(context);
    const page = await context.newPage();
    const reload = async () => { await page.reload(); await login(page); };
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await login(page);
    await page.locator('#empty-state').waitFor({ state: 'visible' });
    for (const selector of ['.page-heading [data-action="create"]', '#empty-action']) {
      const button = page.locator(selector);
      assert.equal(await button.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(29, 78, 216)');
      await button.hover();
      assert.equal(await button.evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(30, 64, 175)');
      await page.mouse.move(0, 0);
    }
    assert.equal(await page.locator('#save-task').evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(8, 127, 114)');
    await page.locator('#empty-action').click();
    await page.locator('#task-dialog').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    const today = await page.evaluate(() => TaskFlow.validation.today());
    const past = await page.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() - 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    });

    const create = async (title, options = {}) => {
      await page.locator('.page-heading [data-action="create"]').click();
      await page.locator('#title').fill(title);
      await page.locator('#description').fill(options.description || 'Review scope and confirm next steps.');
      await page.locator('#category').fill(options.category || 'Work');
      await page.locator('#priority').selectOption(options.priority || 'Medium');
      await page.locator('#status').selectOption(options.status || 'To Do');
      await page.locator('#dueDate').fill(options.dueDate || today);
      await page.locator('#save-task').click();
      await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    };
    const rowFor = (title) => page.locator('.task-row').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    const savedTasks = () => page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)).tasks, key);

    await page.locator('.page-heading [data-action="create"]').click();
    await page.locator('#title').fill('   ');
    await page.locator('#category').fill('   ');
    await page.locator('#dueDate').fill('');
    await page.locator('#save-task').click();
    assert.equal(await page.locator('#title-error').textContent(), 'Enter a task title.');
    assert.equal(await page.locator('#category-error').textContent(), 'Enter a category.');
    assert.equal(await page.locator('#dueDate-error').textContent(), 'Choose a valid due date.');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'title');
    await page.keyboard.press('Escape');
    await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.task-row').count(), 0);

    await create('Architecture review', { priority: 'High', dueDate: past });
    await create('Read design notes', { category: 'Personal', priority: 'Low', status: 'In Progress' });
    await create('Ship the proposal', { status: 'Completed', category: 'Planning', description: '<img src=x onerror="window.__xss=true">' });
    assert.equal((await savedTasks()).length, 3);
    assert.equal(await rowFor('Architecture review').locator('.overdue-label').count(), 1);
    assert.equal(await rowFor('Ship the proposal').locator('.overdue-label').count(), 0);
    await rowFor('Ship the proposal').locator('summary').click();
    assert.match(await rowFor('Ship the proposal').locator('.task-notes p').textContent(), /<img/);
    assert.equal(await rowFor('Ship the proposal').locator('img').count(), 0);
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    await reload();
    assert.equal(await page.locator('.task-row').count(), 3);
    assert.equal(await page.locator('#count-total').textContent(), '3');
    assert.equal(await page.locator('#count-completed').textContent(), '1');

    const original = (await savedTasks()).find((task) => task.title === 'Architecture review');
    await rowFor('Architecture review').locator('[data-action="edit"]').click();
    assert.equal(await page.locator('#title').inputValue(), 'Architecture review');
    await page.locator('#title').fill('Architecture review updated');
    await page.locator('#description').fill('Updated review notes');
    await page.locator('#category').fill('Engineering');
    await page.locator('#priority').selectOption('Medium');
    await page.locator('#status').selectOption('In Progress');
    await page.locator('#dueDate').fill(today);
    await page.locator('#save-task').click();
    await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    const edited = (await savedTasks()).find((task) => task.id === original.id);
    assert.equal(edited.createdAt, original.createdAt);
    assert.equal(edited.title, 'Architecture review updated');
    assert.equal(edited.description, 'Updated review notes');
    assert.equal(edited.category, 'Engineering');
    assert.equal(edited.priority, 'Medium');
    assert.equal(edited.status, 'In Progress');
    assert.equal(edited.dueDate, today);

    await page.locator('#search').fill('architecture');
    assert.equal(await page.locator('.task-row').count(), 1);
    await page.locator('#priority-filter').selectOption('High');
    assert.equal(await page.locator('.task-row').count(), 0);
    assert.equal(await page.locator('#empty-title').textContent(), 'No tasks match your filters.');
    await page.locator('#empty-action').click();
    assert.equal(await page.locator('.task-row').count(), 3);
    await page.locator('#category-filter').selectOption('Personal');
    assert.equal(await page.locator('.task-row').count(), 1);
    await page.locator('#status-filter').selectOption('In Progress');
    assert.equal(await page.locator('.task-row').count(), 1);
    assert.equal(await page.locator('#count-total').textContent(), '3');
    await page.locator('#clear-filters').click();
    await page.locator('[data-view="active"]').click();
    assert.equal(await page.locator('.task-row').count(), 2);
    await rowFor('Read design notes').locator('select').selectOption('Completed');
    assert.equal(await page.locator('.task-row').count(), 1);
    await page.locator('[data-stat="Completed"]').click();
    assert.equal(await page.locator('.task-row').count(), 2);
    await page.locator('#clear-filters').click();
    await page.locator('#sort').selectOption('title');
    assert.deepEqual(await page.locator('.task-title').allTextContents(), ['Architecture review updated', 'Read design notes', 'Ship the proposal']);
    await page.locator('#sort').selectOption('priority');
    assert.equal(await page.locator('.task-title').last().textContent(), 'Read design notes');
    await page.locator('#sort').selectOption('newest');
    assert.equal(await page.locator('.task-title').first().textContent(), 'Ship the proposal');
    await page.locator('#sort').selectOption('due');
    await rowFor('Read design notes').locator('select').selectOption('In Progress');
    await page.locator('#search').fill('design');
    await page.locator('#status-filter').selectOption('In Progress');
    await page.locator('#priority-filter').selectOption('Low');
    await page.locator('#category-filter').selectOption('Personal');
    await page.locator('#sort').selectOption('title');
    await reload();
    assert.equal(await page.locator('#search').inputValue(), 'design');
    assert.equal(await page.locator('#status-filter').inputValue(), 'In Progress');
    assert.equal(await page.locator('#priority-filter').inputValue(), 'Low');
    assert.equal(await page.locator('#category-filter').inputValue(), 'Personal');
    assert.equal(await page.locator('#sort').inputValue(), 'title');
    assert.equal(await page.locator('.task-row').count(), 1);
    await page.locator('#clear-filters').click();
    await reload();
    assert.equal(await page.locator('#search').inputValue(), '');
    assert.equal(await page.locator('#status-filter').inputValue(), 'all');
    assert.equal(await page.locator('#priority-filter').inputValue(), 'all');
    assert.equal(await page.locator('#category-filter').inputValue(), '');
    assert.equal(await page.locator('#sort').inputValue(), 'title');
    await page.evaluate((storageKey) => localStorage.setItem(storageKey, '{broken'), preferencesKey);
    await reload();
    assert.equal(await page.locator('#search').inputValue(), '');
    assert.equal(await page.locator('#storage-warning').isVisible(), false);

    await page.screenshot({ path: '/tmp/task-flow-desktop.png', fullPage: true });
    for (const width of [375, 320, 768, 1440]) {
      await page.setViewportSize({ width, height: 950 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `Overflow at ${width}px`);
      const overlaps = await page.evaluate(() => [...document.querySelectorAll('.task-row')].some((row) => {
        const children = [...row.children].map((child) => child.getBoundingClientRect());
        return children.some((first, index) => children.slice(index + 1).some((second) =>
          first.left < second.right - 1 && first.right > second.left + 1 && first.top < second.bottom - 1 && first.bottom > second.top + 1));
      }));
      assert.equal(overlaps, false, `Task content overlaps at ${width}px`);
    }
    await page.setViewportSize({ width: 375, height: 950 });
    await page.screenshot({ path: '/tmp/task-flow-mobile.png', fullPage: true });
    await rowFor('Read design notes').locator('[data-action="edit"]').click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.screenshot({ path: '/tmp/task-flow-mobile-form.png' });
    await page.locator('#save-task').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#task-dialog [data-close]').first().evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'save-task');
    await page.keyboard.press('Escape');
    await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    assert.equal(await rowFor('Read design notes').locator('[data-action="edit"]').evaluate((node) => node === document.activeElement), true);

    await rowFor('Read design notes').locator('[data-action="delete"]').click();
    await page.locator('#confirm-dialog .dialog-footer [data-close]').click();
    assert.equal(await rowFor('Read design notes').count(), 1);
    await rowFor('Read design notes').locator('[data-action="delete"]').click();
    await page.locator('#confirm-action').click();
    await page.locator('#confirm-dialog').waitFor({ state: 'hidden' });
    await reload();
    assert.equal(await page.locator('.task-row').count(), 2);

    await create('Bulk filtered');
    await rowFor('Architecture review updated').locator('.task-select').check();
    assert.equal(await page.locator('#selection-count').textContent(), '1 selected');
    assert.equal(await page.locator('#select-all').evaluate((node) => node.indeterminate), true);
    await page.locator('#sort').selectOption('priority');
    assert.equal(await rowFor('Architecture review updated').locator('.task-select').isChecked(), true);
    await page.locator('#search').fill('bulk');
    assert.equal(await page.locator('#selection-count').textContent(), '0 selected');
    await page.locator('#select-all').check();
    assert.equal(await page.locator('#selection-count').textContent(), '1 selected');
    const beforeBulk = await savedTasks();
    await page.evaluate(() => {
      window.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    });
    await page.locator('#complete-selected').click();
    assert.deepEqual(await savedTasks(), beforeBulk);
    assert.equal(await rowFor('Bulk filtered').locator('.task-select').isChecked(), true);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
    await page.locator('#complete-selected').click();
    assert.equal(await page.locator('#selection-count').textContent(), '0 selected');
    assert.equal((await savedTasks()).find((task) => task.title === 'Bulk filtered').status, 'Completed');
    assert.deepEqual((await savedTasks()).filter((task) => task.title !== 'Bulk filtered'), beforeBulk.filter((task) => task.title !== 'Bulk filtered'));
    await reload();
    assert.equal(await rowFor('Bulk filtered').locator('select').inputValue(), 'Completed');
    await page.locator('#select-all').check();
    await page.locator('#delete-selected').click();
    assert.match(await page.locator('#confirm-description').textContent(), /1 selected task/);
    await page.locator('#confirm-dialog .dialog-footer [data-close]').click();
    assert.equal(await rowFor('Bulk filtered').locator('.task-select').isChecked(), true);
    await page.locator('#delete-selected').click();
    await page.evaluate(() => {
      window.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    });
    await page.locator('#confirm-action').click();
    assert.equal(await page.locator('#confirm-error').isVisible(), true);
    assert.equal((await savedTasks()).length, 3);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
    await page.locator('#confirm-action').click();
    await page.locator('#confirm-dialog').waitFor({ state: 'hidden' });
    await page.locator('#clear-filters').click();
    await reload();
    assert.equal(await page.locator('.task-row').count(), 2);
    await page.locator('#select-all').check();
    assert.equal(await page.locator('#selection-count').textContent(), '2 selected');
    await page.locator('#select-all').uncheck();
    assert.equal(await page.locator('#complete-selected').isDisabled(), true);
    assert.equal(await page.locator('#delete-selected').isDisabled(), true);
    await create('Bulk first');
    await create('Bulk second');
    await page.locator('#search').fill('bulk');
    await page.locator('[data-view="active"]').click();
    await page.locator('#select-all').check();
    await page.locator('#complete-selected').click();
    assert.equal(await page.locator('.task-row').count(), 0);
    assert.equal(await page.locator('#select-all').isDisabled(), true);
    assert.equal((await savedTasks()).filter((task) => task.title.startsWith('Bulk ')).every((task) => task.status === 'Completed'), true);
    await page.locator('[data-view="Completed"]').click();
    await page.locator('#select-all').check();
    await page.locator('#delete-selected').click();
    assert.match(await page.locator('#confirm-description').textContent(), /2 selected tasks/);
    await page.locator('#confirm-action').click();
    await page.locator('#confirm-dialog').waitFor({ state: 'hidden' });
    await page.locator('#clear-filters').click();
    await reload();
    assert.equal(await page.locator('.task-row').count(), 2);

    const beforeFailure = await savedTasks();
    await page.evaluate(() => {
      window.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    });
    await page.locator('.page-heading [data-action="create"]').click();
    await page.locator('#title').fill('Preserved draft');
    await page.locator('#save-task').click();
    assert.equal(await page.locator('#task-dialog').isVisible(), true);
    assert.equal(await page.locator('#form-error').isVisible(), true);
    assert.equal(await page.locator('#title').inputValue(), 'Preserved draft');
    assert.deepEqual(await savedTasks(), beforeFailure);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
    await page.locator('#save-task').click();
    await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#storage-warning').isVisible(), false);
    assert.equal((await savedTasks()).length, 3);

    await page.evaluate((storageKey) => localStorage.setItem(storageKey, '{broken'), key);
    await reload();
    assert.equal(await page.locator('#storage-warning').isVisible(), true);
    assert.equal(await page.locator('.page-heading [data-action="create"]').isDisabled(), true);
    assert.equal(await page.evaluate((storageKey) => localStorage.getItem(storageKey), key), '{broken');
    await page.locator('#reset-storage').click();
    await page.locator('#confirm-dialog .dialog-footer [data-close]').click();
    assert.equal(await page.evaluate((storageKey) => localStorage.getItem(storageKey), key), '{broken');
    await page.locator('#reset-storage').click();
    await page.locator('#confirm-action').click();
    await page.locator('#confirm-dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.page-heading [data-action="create"]').isDisabled(), false);
    assert.equal(await page.evaluate((storageKey) => localStorage.getItem(storageKey), key), null);

    for (const data of [{ version: 2, tasks: [] }, { version: 1, tasks: [{}] }, { version: 1, tasks: [original, original] }]) {
      await page.evaluate(({ storageKey, value }) => localStorage.setItem(storageKey, JSON.stringify(value)), { storageKey: key, value: data });
      await reload();
      assert.equal(await page.locator('#reset-storage').isVisible(), true);
      assert.equal(await page.locator('.page-heading [data-action="create"]').isDisabled(), true);
    }
    assert.deepEqual(errors, []);
    await context.close();

    const blockedContext = await browser.newContext();
    await installAuth(blockedContext);
    await blockedContext.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
    });
    const blockedPage = await blockedContext.newPage();
    await blockedPage.goto(url);
    await login(blockedPage);
    assert.equal(await blockedPage.locator('#storage-warning').isVisible(), true);
    assert.equal(await blockedPage.locator('#reset-storage').isVisible(), false);
    assert.equal(await blockedPage.locator('.page-heading [data-action="create"]').isDisabled(), true);
    await blockedContext.close();
    console.log('PASS: CRUD, refresh persistence, all fields, validation, safe text rendering, filters, all sort modes, status changes, date labels, keyboard focus, deletion confirmation, storage recovery, quota failures, blocked storage, and responsive layouts.');
    console.log('Screenshots: /tmp/task-flow-desktop.png, /tmp/task-flow-mobile.png, /tmp/task-flow-mobile-form.png');
  } finally {
    await browser.close();
  }
};

run().catch((error) => { console.error(error); process.exitCode = 1; });