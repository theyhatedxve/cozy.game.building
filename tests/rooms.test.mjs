import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';

// Serve the packaged files without a network. Only the Auth responses are simulated.
async function intercept(route) {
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

async function login(page, user) {
  await page.fill('#email', user + '@example.test');
  await page.fill('#password', 'mock-password');
  await page.click('#submitAuth');
  await page.waitForSelector('#gallery');
}

async function createRooms(page) {
  await page.click('#switchAuth');
  await page.fill('#email', 'first@example.test');
  await page.fill('#password', 'mock-password');
  await page.click('#submitAuth');
  await page.getByText(/confirmation link/).waitFor();
  await login(page, 'first');

  const rooms = [
    ['small', 'day', 'wood', 'tile'],
    ['medium', 'sunset', 'brick', 'wood'],
    ['large', 'night', 'tile', 'rug'],
  ];
  for (const [size, lighting, wallTexture, floorTexture] of rooms) {
    await page.click('#new');
    await page.fill('#name', size + ' room');
    for (const [id, value] of Object.entries({ size, lighting, wallTexture, floorTexture })) {
      await page.selectOption('#' + id, value);
    }
    await page.locator('#wallColor').fill('#c67b50');
    await page.click('#save');
    await page.waitForSelector('#edit');
    await page.click('#back');
    await page.getByRole('button', { name: 'Resume ' + size + ' room' }).waitFor();
  }
  assert.equal(await page.locator('article').count(), 3);
}

async function resumeOffline(page) {
  await page.getByRole('button', { name: 'Resume large room' }).click();
  await page.click('#edit');
  assert.equal(await page.inputValue('#lighting'), 'night');
  assert.equal(await page.inputValue('#wallColor'), '#c67b50');
  assert.equal(await page.inputValue('#floorTexture'), 'rug');
  await page.selectOption('#lighting', 'day');
  await page.click('#cancel');
  await page.click('#edit');
  assert.equal(await page.inputValue('#lighting'), 'night');
  await page.selectOption('#lighting', 'sunset');
  await page.fill('#name', 'My Studio');
  await page.click('#save');
  await page.click('#back');
  await page.getByRole('button', { name: 'Resume My Studio' }).waitFor();

  await page.click('#logout');
  await page.waitForSelector('#welcome');
  await page.context().setOffline(false);
  await login(page, 'second');
  await page.getByText(/gallery is empty/).waitFor();
  assert.equal(await page.locator('article').count(), 0);
  await page.click('#logout');
  await page.waitForSelector('#welcome');
  await login(page, 'first');
  await page.getByRole('button', { name: 'Resume My Studio' }).click();
  await page.click('#edit');
  assert.equal(await page.inputValue('#lighting'), 'sunset');
}

test('room finishes survive an offline restart and stay with their account', async t => {
  const profile = await mkdtemp(join(tmpdir(), 'cozy-test-'));
  t.after(() => rm(profile, { recursive: true, force: true, maxRetries: 3 }));
  for (const offline of [false, true]) {
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chrome',
      headless: true,
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      args: ['--enable-unsafe-swiftshader'],
    });
    try {
      const page = context.pages()[0];
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(12000);
      await page.route('**/*', intercept);
      await context.setOffline(offline);
      await page.goto('https://localhost/');
      if (offline) await resumeOffline(page);
      else await createRooms(page);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});
