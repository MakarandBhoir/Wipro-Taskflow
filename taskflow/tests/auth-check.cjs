const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { installAuth, login, provider, session } = require('./auth-fixture.cjs');

const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const tokenUrl = `${provider}/auth/v1/token?grant_type=password`;
const logoutUrl = `${provider}/auth/v1/logout?scope=local`;

const run = async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await installAuth(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    assert.equal(await page.locator('.app-shell').isVisible(), false);
    assert.equal(await page.locator('#login-screen').isVisible(), true);
    assert.equal(await page.evaluate(() => TaskFlow.storage.save([]).ok), false);

    await page.route(tokenUrl, (route) => route.fulfill({ status: 400, json: { error: 'invalid_grant' } }));
    await page.locator('#login-email').fill(session.user.email);
    await page.locator('#login-password').fill('wrong-password');
    await page.locator('#login-submit').click();
    await page.getByRole('alert').filter({ hasText: 'Check your email and password' }).waitFor();
    assert.equal(await page.locator('.app-shell').isVisible(), false);
    assert.equal(await page.locator('#login-password').inputValue(), '');

    await page.route(tokenUrl, (route) => route.abort());
    await page.locator('#login-password').fill('fixture-password');
    await page.locator('#login-submit').click();
    await page.getByRole('alert').filter({ hasText: 'Check your connection' }).waitFor();
    assert.equal(await page.locator('#login-submit').isEnabled(), true);

    await page.route(tokenUrl, (route) => route.fulfill({ status: 429 }));
    await page.locator('#login-password').fill('fixture-password');
    await page.locator('#login-submit').click();
    await page.getByRole('alert').filter({ hasText: 'Too many login attempts' }).waitFor();

    await page.route(tokenUrl, (route) => route.fulfill({ json: { user: session.user } }));
    await page.locator('#login-password').fill('fixture-password');
    await page.locator('#login-submit').click();
    await page.getByRole('alert').filter({ hasText: 'Could not complete login' }).waitFor();
    assert.equal(await page.locator('.app-shell').isVisible(), false);

    await page.unroute(tokenUrl);
    const request = page.waitForRequest(tokenUrl);
    await login(page);
    assert.deepEqual((await request).postDataJSON(), { email: session.user.email, password: 'fixture-password' });
    assert.equal((await request).headers().apikey, 'fixture-public-key');
    assert.equal(await page.locator('#account-email').textContent(), session.user.email);
    assert.equal(await page.locator('#login-screen').isVisible(), false);
    await page.locator('.page-heading [data-action="create"]').click();
    await page.locator('#title').fill('Private task');
    await page.locator('#save-task').click();
    await page.locator('#task-dialog').waitFor({ state: 'hidden' });
    await page.locator('.task-select').check();
    await page.locator('.page-heading [data-action="create"]').click();
    await page.locator('#title').fill('Unsaved private draft');
    // Exercise logout while a dialog is open, as happens on session expiry.
    const logoutRequest = page.waitForRequest(logoutUrl);
    await page.evaluate(() => document.getElementById('logout').click());
    await page.getByRole('alert').filter({ hasText: 'You have been logged out' }).waitFor();
    assert.equal((await logoutRequest).headers().authorization, ['Bearer', session.access_token].join(' '));
    assert.equal(await page.locator('.app-shell').isVisible(), false);
    assert.equal(await page.locator('#task-dialog').isVisible(), false);
    assert.equal(await page.locator('#title').inputValue(), '');
    assert.equal(await page.locator('.task-row').count(), 0);
    assert.equal(await page.locator('#account-email').textContent(), '');
    assert.equal(await page.evaluate(() => TaskFlow.storage.save([]).ok), false);

    const browserStorage = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));
    for (const secret of ['fixture-password', session.access_token, session.refresh_token]) {
      assert.equal(browserStorage.includes(secret), false);
    }

    await page.route(tokenUrl, (route) => route.fulfill({
      json: { ...session, user: { id: 'other-user', email: 'other@example.com' } },
    }));
    await login(page, 'other@example.com');
    assert.equal(await page.locator('.task-row').count(), 0);
    assert.equal(await page.locator('#selection-count').textContent(), '0 selected');
    await page.locator('#logout').click();
    await page.getByRole('alert').filter({ hasText: 'You have been logged out' }).waitFor();
    await page.unroute(tokenUrl);
    await login(page);
    assert.equal(await page.locator('.task-title').textContent(), 'Private task');

    await page.reload();
    assert.equal(await page.locator('#login-screen').isVisible(), true);
    assert.equal(await page.locator('.task-row').count(), 0);
    await login(page);
    await page.route(logoutUrl, (route) => route.abort());
    await page.locator('#logout').click();
    await page.getByRole('alert').filter({ hasText: 'server sign-out could not be confirmed' }).waitFor();
    assert.equal(await page.locator('.app-shell').isVisible(), false);
    assert.equal(await page.locator('#login-submit').isEnabled(), true);
    await page.unroute(logoutUrl);

    await page.route(tokenUrl, (route) => route.fulfill({ json: { ...session, expires_in: 1 } }));
    await login(page);
    await page.locator('.page-heading [data-action="create"]').click();
    await page.getByRole('alert').filter({ hasText: 'session has expired' }).waitFor();
    assert.equal(await page.locator('.app-shell').isVisible(), false);
    assert.equal(await page.locator('#task-dialog').isVisible(), false);
    assert.equal(await page.locator('.task-row').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();

    const unconfigured = await browser.newPage();
    await unconfigured.goto(url);
    assert.equal(await unconfigured.locator('#login-submit').isDisabled(), true);
    assert.match(await unconfigured.locator('#auth-error').textContent(), /Login is not configured/);
    assert.equal(await unconfigured.locator('.app-shell').isVisible(), false);
    await unconfigured.close();
    console.log('PASS: login, invalid credentials, network errors, rate limits, malformed responses, logout, expiry, account isolation, memory-only credentials, and missing configuration.');
  } finally {
    await browser.close();
  }
};

run().catch((error) => { console.error(error); process.exitCode = 1; });
