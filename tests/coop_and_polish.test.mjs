import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { createMockBackend } from './mockSupabase.mjs';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVQI12P4z8DAwMAAAxAAff8zfVUAAAAASUVORK5CYII=',
  'base64',
);

async function signIn(page, email) {
  await page.fill('#email', email);
  await page.fill('#password', 'mock-password');
  await page.click('#submitAuth');
  await page.waitForSelector('#gallery');
}

test('Phases 5-6: two-player co-op contention, shared seating, photo sync, kick, audio mute, and Photo Mode', async t => {
  const dirA = await mkdtemp(join(tmpdir(), 'cozy-host-'));
  const dirB = await mkdtemp(join(tmpdir(), 'cozy-guest-'));
  const dirC = await mkdtemp(join(tmpdir(), 'cozy-third-'));
  t.after(async () => {
    for (const d of [dirA, dirB, dirC]) await rm(d, { recursive: true, force: true, maxRetries: 3 });
  });

  const backend = createMockBackend();
  const launch = dir => chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: true, viewport: { width: 844, height: 390 },
    hasTouch: true, args: ['--enable-unsafe-swiftshader'],
  });

  const [ctxA, ctxB, ctxC] = await Promise.all([launch(dirA), launch(dirB), launch(dirC)]);
  try {
    const [host, guest, third] = [ctxA.pages()[0], ctxB.pages()[0], ctxC.pages()[0]];
    for (const p of [host, guest, third]) {
      p.setDefaultTimeout(15000);
      await p.route('**/*', backend.handle);
      await p.goto('https://localhost/');
    }

    await signIn(host, 'host@example.test');
    await signIn(guest, 'guest@example.test');
    await signIn(third, 'third@example.test');

    // Phase 6: Mute button state syncs across Gallery and Build Mode.
    await host.click('#muteGallery');
    assert.equal(await host.textContent('#muteGallery'), 'Muted');

    // Host creates a room with a 2-spot Sofa, 1-spot Armchair, and Wall Photo Frame.
    await host.click('#new');
    await host.fill('#name', 'Shared Lounge');
    await host.click('#save');
    await host.waitForSelector('#edit');
    assert.equal(await host.textContent('#muteBuild'), 'Muted');

    await host.click('#openCatalog');
    await host.click('[data-catalog="sofa"]');
    for (let i = 0; i < 4; i++) await host.click('#nudgeUp');
    await host.click('#confirmPlace');

    await host.click('[data-catalog="armchair"]');
    for (let i = 0; i < 6; i++) await host.click('#nudgeRight');
    await host.click('#confirmPlace');

    await host.getByRole('tab', { name: 'Wall Pieces' }).click();
    await host.click('[data-catalog="photo_frame"]');
    await host.click('#confirmPlace');
    await host.click('#openCatalog');

    // Phase 6: Photo Mode captures a clean PNG screenshot and restores Build Mode.
    await host.click('#openPhotoBuild');
    await host.waitForSelector('#captureShot');
    await host.click('#captureShot');
    await host.waitForSelector('#captureReview');
    const shotSrc = await host.getAttribute('#capturedImage', 'src');
    assert.ok(shotSrc?.startsWith('data:image/png;base64,'));
    const downloading = host.waitForEvent('download');
    await host.click('#saveShot');
    const download = await downloading;
    assert.match(download.suggestedFilename(), /^shared-lounge-\d+\.png$/);
    assert.equal(await download.failure(), null);
    const savedPng = await readFile(await download.path());
    assert.deepEqual(savedPng, Buffer.from(shotSrc.split(',')[1], 'base64'));
    await host.getByText('Screenshot download started.').waitFor();
    await host.click('#discardShot');
    await host.click('#exitPhotoMode');
    await host.waitForSelector('#openCoop');

    // Phase 5: Host publishes room and gets 6-character code.
    await host.click('#openCoop');
    await host.click('#startSharing');
    const code = (await host.textContent('#activeJoinCode')).trim();
    assert.equal(code.length, 6);
    await host.click('#closeSession');

    // Guest joins with code; Third identity is rejected because sole guest slot is full.
    await guest.click('#openJoin');
    await guest.fill('#joinCodeInput', code);
    await guest.click('#submitJoin');
    await guest.waitForSelector('#openCoop');

    await third.click('#openJoin');
    await third.fill('#joinCodeInput', code);
    await third.click('#submitJoin');
    await third.getByText(/already has a guest/).waitFor();

    // Contention: Host starts moving Sofa (acquires slot 0); Guest is blocked from grabbing Sofa.
    await host.click('#openCatalog');
    await guest.click('#openCatalog');
    await host.selectOption('#itemSelect', { index: 1 });
    await host.click('#startMove');
    await guest.click('#openCoop');
    await guest.click('#closeSession');
    await guest.selectOption('#itemSelect', { index: 1 });
    await guest.getByText(/Reserved|In use/i).waitFor();
    await host.click('#cancelPlace');

    // Guest uploads a photo to the Photo Frame.
    await guest.click('#openCoop');
    await guest.click('#closeSession');
    await guest.selectOption('#itemSelect', { index: 3 });
    const chooserPromise = guest.waitForEvent('filechooser');
    await guest.click('#choosePhoto');
    const chooser = await chooserPromise;
    await chooser.setFiles({ name: 'shared.png', mimeType: 'image/png', buffer: TINY_PNG });
    await guest.waitForSelector('#photoDialog');
    await guest.click('#confirmPhoto');
    await host.click('#openCatalog');
    await guest.click('#openCatalog');

    // Shared 2-spot seating: Host and Guest walk to Sofa and sit side by side with independent views.
    await host.click('#enterWalk');
    await guest.click('#enterWalk');
    await guest.click('#toggleView');
    for (let i = 0; i < 2; i++) {
      await host.click('#stepBack');
      await guest.click('#stepBack');
    }
    await host.getByRole('button', { name: /Sit on Sofa/ }).click();
    await host.getByRole('button', { name: 'Stand' }).waitFor();
    await guest.getByRole('button', { name: /Sit on Sofa/ }).click();
    await guest.getByRole('button', { name: 'Stand' }).waitFor();
    assert.equal(await host.textContent('#toggleView'), 'View: Third person');
    assert.equal(await guest.textContent('#toggleView'), 'View: First person');
    await host.click('#exitWalk');
    await guest.click('#exitWalk');

    // Host ends sharing -> Guest returns to empty gallery; Host retains Guest's frame photo.
    await host.click('#openCoop');
    await host.click('#endSharingBtn');
    await guest.getByText(/ended/i).waitFor({ timeout: 8000 });
    assert.equal(await guest.locator('article').count(), 0);

    // Host re-shares, Guest joins, simulated host drop shows Reconnecting overlay, then Host kicks Guest!
    await host.click('#openCoop');
    await host.click('#startSharing');
    const secondCode = (await host.textContent('#activeJoinCode')).trim();
    await host.click('#closeSession');

    await guest.evaluate(() => new Promise(r => setTimeout(r, 1300)));
    await guest.click('#openJoin');
    await guest.fill('#joinCodeInput', secondCode);
    await guest.click('#submitJoin');
    await guest.waitForSelector('#openCoop');

    backend.setHostStale(true);
    await guest.waitForSelector('#reconnectOverlay', { timeout: 8000 });
    backend.setHostStale(false);
    await guest.locator('#reconnectOverlay').waitFor({ state: 'hidden', timeout: 8000 });

    await host.click('#openCoop');
    await host.waitForSelector('#kickGuestBtn');
    await host.click('#kickGuestBtn');
    await guest.getByText(/removed/i).waitFor({ timeout: 8000 });
  } finally {
    await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
  }
});
