import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';

// 1x1 warm terracotta PNG for frame photo upload test.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVQI12P4z8DAwMAAAxAAff8zfVUAAAAASUVORK5CYII=',
  'base64',
);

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

async function setupAndDecorate(page) {
  await page.click('#switchAuth');
  await page.fill('#email', 'first@example.test');
  await page.fill('#password', 'mock-password');
  await page.click('#submitAuth');
  await page.getByText(/confirmation link/).waitFor();
  await login(page, 'first');

  // Customize character in Gallery and save.
  await page.click('#openCharacter');
  await page.waitForSelector('#characterPanel');
  await page.getByRole('button', { name: /Porcelain/ }).click();
  await page.getByRole('tab', { name: 'Hair', exact: true }).click();
  await page.getByRole('button', { name: /Top Bun/ }).click();
  await page.getByRole('tab', { name: 'Accessory' }).click();
  await page.getByRole('button', { name: /Glasses/ }).click();
  await page.click('#spinCharRight');
  await page.click('#saveCharacter');
  await page.waitForSelector('#gallery');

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

  // Open medium room for Phase 3 & Phase 4 verification.
  await page.getByRole('button', { name: 'Resume medium room' }).click();
  await page.click('#openCatalog');

  // 1. Place Desk at center (0, 0).
  await page.click('[data-catalog="desk"]');
  await page.click('#confirmPlace');

  // 2. Desk is selected; place Mug directly onto Desk surface.
  await page.getByRole('tab', { name: 'Kitchen & Props' }).click();
  await page.click('[data-catalog="mug"]');
  await page.click('#confirmPlace');

  // 3. Selecting Desk and attempting Delete must warn to move Mug first.
  await page.selectOption('#itemSelect', { index: 1 });
  await page.click('#deleteItem');
  await page.getByText(/Move the Mug first/).waitFor();

  // 4. Move Desk carrying Mug near the back wall (medium depth=4m, half=2.0m; desk 1.36 x 0.70m).
  await page.click('#startMove');
  for (let i = 0; i < 6; i++) await page.click('#nudgeUp'); // z = -1.50m (back edge at -1.85m)
  await page.click('#confirmPlace');

  // Rotating 45° at z = -1.50m near z = -2.0m wall clips into the wall and is rejected!
  await page.click('#selRot45');
  await page.getByText(/clips into the wall/).waitFor();

  // Move slightly forward to z = -1.25m, rotate 45° cleanly, then Undo rotation and Redo it!
  await page.click('#startMove');
  await page.click('#nudgeDown');
  await page.click('#confirmPlace');
  await page.click('#selRot45');
  await page.click('#undoBtn');
  await page.click('#redoBtn');

  // Recolor Desk.
  await page.click('#toggleColor');
  await page.getByRole('button', { name: 'Color Walnut' }).click();

  // 5. Place Photo Frame on wall and attach local compressed photo.
  await page.getByRole('tab', { name: 'Wall Pieces' }).click();
  await page.click('[data-catalog="photo_frame"]');
  await page.click('#confirmPlace');
  const roomCanvas = page.locator('canvas');
  const viewPoint = { x: 420, y: 380 };
  await page.mouse.move(viewPoint.x, viewPoint.y);
  const emptyFrame = await roomCanvas.screenshot();
  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.click('#choosePhoto');
  const chooser = await fileChooserPromise;
  await chooser.setFiles({ name: 'memory.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.waitForSelector('#photoDialog');
  await page.click('#confirmPhoto');
  await page.waitForSelector('#photoDialog', { state: 'hidden' });
  await page.getByText('Saved on device', { exact: true }).waitFor();
  await page.mouse.move(viewPoint.x, viewPoint.y);
  assert.ok(!(await roomCanvas.screenshot()).equals(emptyFrame), 'The photo should change the rendered frame');

  // 6. Place Floor Lamp on the right side (x = 1.75m, z = 0) and toggle it off.
  await page.getByRole('tab', { name: 'Decor & Lamps' }).click();
  await page.click('[data-catalog="floor_lamp"]');
  for (let i = 0; i < 7; i++) await page.click('#nudgeRight');
  await page.click('#confirmPlace');
  await page.click('#toggleLamp');
  assert.equal(await page.textContent('#toggleLamp'), 'Lamp: Off');

  // 7. Place Single Bed on the left side (x = -1.50m, z = 0.75m) for Walk Mode bed test.
  await page.getByRole('tab', { name: 'Bedroom' }).click();
  await page.click('[data-catalog="single_bed"]');
  for (let i = 0; i < 6; i++) await page.click('#nudgeLeft');
  for (let i = 0; i < 3; i++) await page.click('#nudgeDown');
  await page.click('#confirmPlace');

  // 8. Enter Walk Mode, switch camera view in place, walk to bed, and lie down.
  await page.click('#openCatalog'); // Close catalog panel.
  await page.click('#enterWalk');
  await page.waitForSelector('#walkHud');
  assert.equal(await page.textContent('#toggleView'), 'View: Third person');
  await page.click('#toggleView');
  assert.equal(await page.textContent('#toggleView'), 'View: First person');

  // Step toward Single Bed at (-1.50, 0.75) and lie down; leave app while lying on bed!
  for (let i = 0; i < 3; i++) await page.click('#stepRight');
  for (let i = 0; i < 2; i++) await page.click('#stepFwd');
  await page.getByRole('button', { name: /Lie on Single Bed/ }).click();
  assert.equal(await page.textContent('#walkAction'), 'Stand');
}

async function verifyOfflineAndRecovery(page) {
  // Verify finishes, cancel, rename, and account isolation on large room first.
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

  // Verify furnished medium room survived offline restart with all 5 items & attached Mug!
  await page.getByRole('button', { name: 'Resume medium room' }).click();
  assert.equal(await page.locator('#itemSelect option').count(), 6); // Placeholder + 5 items

  // Enter Walk Mode after quitting on the bed: must reopen STANDING in First person!
  await page.click('#enterWalk');
  await page.waitForSelector('#walkHud');
  assert.equal(await page.textContent('#toggleView'), 'View: First person');
  assert.notEqual(await page.textContent('#walkAction'), 'Stand');

  // Return to Build, place an Armchair at (-0.50, 0.75) directly over the Walk checkpoint, and verify safe recovery!
  await page.click('#exitWalk');
  await page.click('#openCatalog');
  await page.getByRole('tab', { name: 'Seating & Tables' }).click();
  await page.click('[data-catalog="armchair"]');
  for (let i = 0; i < 2; i++) await page.click('#nudgeLeft');
  for (let i = 0; i < 3; i++) await page.click('#nudgeDown');
  await page.click('#confirmPlace');
  await page.click('#openCatalog');
  await page.click('#enterWalk');
  await page.waitForSelector('#walkHud');
  await page.getByText(/Moved to nearest clear floor/).waitFor();
  await page.getByRole('button', { name: /Sit on Armchair/ }).click();
  assert.equal(await page.textContent('#walkAction'), 'Stand');
  await page.click('#walkAction');
  await page.click('#exitWalk');

  // Seed a legacy v1 room and an unknown v99 room in IndexedDB to verify upgrade & future-version safety.
  await page.evaluate(async () => {
    const owner = '11111111-1111-4111-8111-111111111111';
    const req = indexedDB.open('cozy-room-saves', 2);
    const db = await new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
    const tx = db.transaction('rooms', 'readwrite');
    tx.objectStore('rooms').put({
      owner, thumbnail: '',
      room: {
        schemaVersion: 1, id: 'legacy-v1', name: 'Legacy V1 Room', size: 'small',
        floorColor: '#d8a36c', floorTexture: 'wood', wallColor: '#bed3b0', wallTexture: 'matte',
        lighting: 'day', items: [], updatedAt: '2026-12-26T00:00:00.000Z',
      },
    });
    tx.objectStore('rooms').put({
      owner, thumbnail: '',
      room: {
        schemaVersion: 99, id: 'future-v99', name: 'Future Room', size: 'small',
        floorColor: '#d8a36c', floorTexture: 'wood', wallColor: '#bed3b0', wallTexture: 'matte',
        lighting: 'day', items: [], updatedAt: '2026-12-27T00:00:00.000Z',
      },
    });
    await new Promise(res => { tx.oncomplete = res; });
    db.close();
  });

  await page.click('#back');
  await page.getByText(/Some saves require another app version/).waitFor();
  await page.getByRole('button', { name: 'Resume Legacy V1 Room' }).click();
  await page.click('#openCatalog');
  await page.click('[data-catalog="dining_chair"]');
  await page.click('#confirmPlace');
  const upgraded = await page.evaluate(async () => {
    const req = indexedDB.open('cozy-room-saves', 2);
    const db = await new Promise(res => { req.onsuccess = () => res(req.result); });
    const tx = db.transaction('rooms', 'readonly');
    const get = key => new Promise(res => { const r = tx.objectStore('rooms').get(key); r.onsuccess = () => res(r.result); });
    const v1 = await get(['11111111-1111-4111-8111-111111111111', 'legacy-v1']);
    const v99 = await get(['11111111-1111-4111-8111-111111111111', 'future-v99']);
    db.close();
    return { v1Version: v1.room.schemaVersion, prevVersion: v1.previous?.schemaVersion, v99Version: v99.room.schemaVersion };
  });
  assert.deepEqual(upgraded, { v1Version: 2, prevVersion: 1, v99Version: 99 });
  await page.click('#back');

  // Two-account isolation check.
  await page.click('#logout');
  await page.waitForSelector('#welcome');
  await page.context().setOffline(false);
  await login(page, 'second');
  await page.getByText(/gallery is empty/).waitFor();
  assert.equal(await page.locator('article').count(), 0);
  await page.click('#logout');
  await page.waitForSelector('#welcome');
  await login(page, 'first');
  await page.getByRole('button', { name: 'Resume medium room' }).click();
  assert.equal(await page.locator('#itemSelect option').count(), 7); // Placeholder + 6 items
}

test('Phases 1-4: rooms, furniture, attached props, frames, character, and walk checkpoints survive offline restart', async t => {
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
      page.setDefaultTimeout(15000);
      await page.route('**/*', intercept);
      await context.setOffline(offline);
      await page.goto('https://localhost/');
      if (offline) await verifyOfflineAndRecovery(page);
      else await setupAndDecorate(page);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});
