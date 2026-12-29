import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { intercept, login, signUpAndConfirm } from './roomAuth.mjs';

test('Backyard: Build Mode design editor and Walk Mode plant, water, harvest loop', async t => {
  const profile = await mkdtemp(join(tmpdir(), 'cozy-backyard-test-'));
  t.after(() => rm(profile, { recursive: true, force: true, maxRetries: 3 }));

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
    await page.goto('https://localhost/');

    // Dismiss splash & onboarding screens if visible
    const splash = page.locator('#splashScreen');
    if (await splash.isVisible().catch(() => false)) {
      await splash.click();
      await splash.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    }
    const onboarding = page.locator('#onboardingScreen');
    if (await onboarding.isVisible().catch(() => false)) {
      await onboarding.getByRole('button', { name: 'Skip' }).click();
      await onboarding.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    }

    await signUpAndConfirm(page);
    await login(page, 'first');

    // Create a small room: Walk Mode is now the default when entering a room!
    await page.click('#new');
    await page.click('[data-space-type="room"]');
    await page.waitForSelector('#walkHud');

    // Switch to Build Mode to design the backyard and place a Garden Pot
    await page.click('#exitWalk');
    await page.waitForSelector('#edit');

    // Open Backyard design editor in Build Mode
    const canvas = page.locator('canvas');
    const beforeShot = await canvas.screenshot();
    await page.click('#atmoBackyardBtn');
    await page.waitForSelector('#backyardDialog[open]');

    // Enable backyard on Front wall (wall = 2, z = +3.0) so walking forward from (0,0) faces it directly
    await page.selectOption('#byEnabledSelect', 'on');
    await page.selectOption('#byWallSelect', '2');
    await page.selectOption('#bySizeSelect', 'medium');
    await page.selectOption('#byGroundSelect', 'stone');
    await page.selectOption('#byFenceSelect', 'slat');
    await page.click('#backyardDialog .sf-done');
    await page.waitForSelector('#backyardDialog', { state: 'hidden' });

    // Place a Garden Pot from the Plants & Garden catalog into the backyard
    await page.getByRole('tab', { name: 'Plants' }).click();
    await page.click('[data-catalog="garden_pot"]');
    await page.click('#confirmPlace');

    // Verify 3D canvas visibly changed with the backyard
    const afterShot = await canvas.screenshot();
    assert.ok(!beforeShot.equals(afterShot), 'Enabling and designing backyard should update the 3D scene');

    // Enter Walk Mode (spawns at x=0, z=0, facing=0 which is +Z toward front wall z=+3.0!)
    await page.click('#enterWalk');
    await page.waitForSelector('#walkHud');
    await page.waitForSelector('#walkInventory');
    assert.equal(await page.locator('#walkInventory .inv-slot').count(), 6);
    await page.click('#walkInventory .inv-slot[data-slot-index="1"]');
    assert.equal(await page.getAttribute('#walkInventory .inv-slot[data-slot-index="1"]', 'aria-pressed'), 'true');

    // Walk forward to the backyard door (z = +3.0, reach <= 1.65m)
    for (let i = 0; i < 6; i++) await page.click('#stepFwd');
    await page.getByRole('button', { name: 'Open backyard door' }).waitFor();
    await page.click('#walkAction');

    // Wait for door swing animation (440ms) to finish
    await page.waitForTimeout(600);

    // Walk through the open backyard door into the garden plots
    let foundPlant = false;
    for (let i = 0; i < 16; i++) {
      await page.click('#stepFwd');
      const txt = (await page.textContent('#walkAction'))?.trim();
      const hidden = await page.locator('#walkAction').isHidden();
      if (!hidden && txt === 'Plant') {
        foundPlant = true;
        break;
      }
    }
    assert.ok(foundPlant, 'Should reach a garden plot with Plant action in Walk Mode');

    // 1. Plant
    await page.click('#walkAction');
    await page.getByText('Planted', { exact: true }).waitFor();
    assert.equal((await page.textContent('#walkAction'))?.trim(), 'Water');

    // 2. Water (sprout -> growing)
    await page.click('#walkAction');
    await page.getByText('Watered plant', { exact: true }).waitFor();
    assert.equal((await page.textContent('#walkAction'))?.trim(), 'Water');

    // 3. Water (growing -> ready)
    await page.click('#walkAction');
    await page.getByText('Watered — ready to harvest', { exact: true }).waitFor();
    assert.equal((await page.textContent('#walkAction'))?.trim(), 'Harvest');

    // 4. Harvest (ready -> empty) and verify Harvested Plant lands in Inventory slot 1
    await page.click('#walkAction');
    await page.getByText('Harvested plant', { exact: true }).waitFor();
    assert.equal((await page.textContent('#walkAction'))?.trim(), 'Plant');
    assert.equal(
      (await page.textContent('#walkInventory .inv-slot[data-slot-index="0"] .inv-count'))?.trim(),
      '1',
    );

    // Exit Walk Mode back to Build Mode and verify the Catalog panel is still visible!
    await page.click('#exitWalk');
    await page.waitForSelector('#catalogPanel', { state: 'visible' });

    // Re-enter Walk Mode: character must stay right where it left off in the backyard!
    await page.click('#enterWalk');
    await page.waitForSelector('#walkHud');
    assert.notEqual((await page.textContent('#walkNotice'))?.trim(), 'Moved to nearest clear floor.');
    assert.equal((await page.textContent('#walkAction'))?.trim(), 'Plant');

    // In Walk Mode POV Edit, picking a new Garden Plot spawns it right in front of the character
    await page.click('#toggleWalkEdit');
    await page.getByRole('tab', { name: 'Plants' }).click();
    await page.click('[data-catalog="garden_plot"]');
    await page.click('#confirmPlace');

    // Store the placed Garden Plot into Inventory / Backpack without dragging it!
    await page.click('#storeItem');
    await page.click('#toggleWalkEdit');

    // Open the three-dot Backpack Storage dialog, select the stored Garden Plot, and Place it in front!
    await page.click('#openBackpack');
    await page.waitForSelector('#backpackDialog[open]');
    await page.locator('#backpackDialog .bp-slot[aria-label*="Garden Plot"]').click();
    await page.click('#bpPlaceBtn');
    await page.waitForSelector('#backpackDialog', { state: 'hidden' });
    await page.getByText('Placed Garden Plot', { exact: true }).waitFor();

    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
