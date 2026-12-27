import assert from 'node:assert/strict';

// Serve the packaged files without a network. Only the Auth responses are simulated.
export async function intercept(route) {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin === 'https://localhost') {
    if (url.pathname === '/') return route.fulfill({ path: 'dist/index.html' });
    if (/^\/assets\/[\w.-]+$/.test(url.pathname)) {
      return route.fulfill({ path: 'dist' + url.pathname });
    }
  }
  if (!url.pathname.startsWith('/auth/v1/')) return route.abort();
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  if (request.method() === 'OPTIONS' || url.pathname.endsWith('logout')) {
    return route.fulfill({ status: 204, headers });
  }

  const { email } = request.postDataJSON();
  const id = email.startsWith('first')
    ? '11111111-1111-4111-8111-111111111111'
    : '22222222-2222-4222-8222-222222222222';
  const user = { id, email, aud: 'authenticated' };
  const session = {
    user, access_token: 'mock', refresh_token: 'mock', expires_in: 3600, token_type: 'bearer',
  };
  return route.fulfill({ headers, json: url.pathname.endsWith('signup') ? user : session });
}

export async function login(page, user) {
  await page.fill('#email', user + '@example.test');
  await page.fill('#password', 'mock-password');
  await page.click('#submitAuth');
  await page.waitForSelector('#gallery');
}

export async function signUpAndConfirm(page) {
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  await page.click('#switchAuth');
  const title = page.getByRole('heading', { name: 'Make yourself at home' });
  await title.waitFor();
  assert.equal(await page.locator('#auth').isVisible(), false);
  assert.ok(page.url().endsWith('#sign-up'));
  await page.goBack();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  await page.goForward();
  await title.waitFor();
  await page.fill('#signUpEmail', 'first@example.test');
  await page.locator('#signUpForm [name="password"]').fill('mock-password');
  await page.click('#submitSignUp');
  await page.getByText(/confirmation link/).waitFor();
  assert.equal(await page.locator('#signUpForm').isVisible(), false);
  assert.equal(await page.inputValue('#email'), 'first@example.test');
}

