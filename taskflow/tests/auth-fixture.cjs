const assert = require('node:assert/strict');

const provider = 'https://taskflow-test.supabase.co';
const session = {
  access_token: 'fixture-access-token',
  refresh_token: 'fixture-refresh-token',
  expires_in: 3600,
  user: { id: 'test-user', email: 'user@example.com' },
};

const installAuth = async (context) => {
  await context.addInitScript((url) => {
    window.TaskFlowConfig = { supabaseUrl: url, supabasePublishableKey: 'fixture-public-key' };
  }, provider);
  await context.route(`${provider}/auth/v1/**`, (route) => {
    if (route.request().url().includes('/token?')) {
      return route.fulfill({ json: session });
    }
    return route.fulfill({ status: 204 });
  });
};

const login = async (page, email = session.user.email) => {
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill('fixture-password');
  await page.locator('#login-submit').click();
  await page.locator('.app-shell').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#login-password').inputValue(), '');
};

module.exports = { installAuth, login, provider, session };
