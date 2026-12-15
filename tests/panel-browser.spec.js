import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => studio.engine.recoveryReady);
});

test('finder selects rack controls by name and does not play typed keys', async ({ page }) => {
  await page.keyboard.press('/');
  const field = page.locator('#query');
  await expect(field).toBeFocused();
  await field.pressSequentially('cutoff');
  await field.press('Enter');
  await expect(page.locator('[data-param=cutoff]')).toBeFocused();
  await expect(page.locator('#finder')).toBeHidden();
  await page.keyboard.press('/');
  await field.fill('not a control');
  await expect(page.locator('#match-empty')).toBeVisible();
  await field.press('Escape');
  await expect(page.locator('#finder')).toBeHidden();
  await expect(page.locator('#power')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#find-module').click();
  await field.fill('Oscillator');
  await field.press('ArrowDown');
  await field.press('Enter');
  await expect(page.locator('.module[aria-label="Oscillator 2"]')).toBeFocused();
  await page.keyboard.press('/');
  await field.fill('metronome');
  await field.press('Enter');
  await expect(page.locator('#performance-click')).toBeFocused();
});

test('the rack shows the selected inputs and the live cable list restores internal wiring', async ({ page }) => {
  await page.locator('#show-normals').click();
  await page.locator('#route-source').selectOption('v2sine');
  await page.locator('#route-dest').selectOption('filter1');
  await expect(page.locator('#route-source-note')).toContainText('internally');
  await page.locator('#connect-route').click();
  await expect(page.locator('#edited')).toBeVisible();
  await expect(page.locator('#route-source-note')).toContainText('VCO 2 · sine via cable');
  await expect(page.locator('#connect-route')).toBeDisabled();
  await page.locator('#path-table summary').click();
  await expect(page.locator('#path-table .patched')).toHaveCount(1);
  await page.locator('#path-table .patched').click();
  const input = page.locator('[data-jack=filter1]');
  await expect(input).toBeFocused();
  await expect(input.locator('~ .normal-label')).toHaveText('Sine');
  await input.press('Enter');
  await expect(page.locator('#path-table .patched')).toHaveCount(0);
  await expect(input.locator('~ .normal-label')).toHaveText('v1saw');
  await expect(page.locator('#edited')).toBeHidden();
});

test('quick save keeps names distinct and typed notes private to the patch', async ({ page }) => {
  await page.locator('[data-value=cutoff]').click();
  await page.locator('#parameter-value').fill('1733');
  await page.locator('#parameter-value').press('Enter');
  await expect(page.locator('#edited')).toBeVisible();
  await page.locator('#save-patch').click();
  await page.locator('#save-name').fill('Glass');
  await page.locator('#save-notes').fill('Hold two notes');
  await page.locator('#save-dialog .primary').click();
  await expect(page.locator('#edited')).toBeHidden();
  await expect(page.locator('#preset-note')).toHaveText('Hold two notes');
  await page.locator('#save-patch').click();
  await expect(page.locator('#save-result')).toContainText('Glass (2)');
  await page.locator('#save-notes').fill('Second pass');
  await page.locator('#save-dialog .primary').click();
  await page.reload();
  await page.locator('#preset').selectOption('user:Glass');
  await expect(page.locator('#preset-note')).toHaveText('Hold two notes');
  await page.locator('#preset').selectOption('user:Glass (2)');
  await expect(page.locator('#preset-note')).toHaveText('Second pass');
  expect(await page.evaluate(() => studio.engine.params.cutoff)).toBe(1733);
});

test('shape diagrams, vibrato rate and numeric fader labels follow edits', async ({ page }) => {
  for (const [key, selector, value] of [
    ['v1pw', '.wave-schematic svg:last-child path', '24'],
    ['attack', '.envelope-diagram path', '1.6']
  ]) {
    const plot = page.locator(selector).first();
    const original = await plot.getAttribute('d');
    await page.locator('[data-value=' + key + ']').click();
    await page.locator('#parameter-value').fill(value);
    await page.locator('#parameter-value').press('Enter');
    await expect(plot).not.toHaveAttribute('d', original);
    const out = page.locator('[data-value=' + key + ']');
    expect(await out.getAttribute('aria-label')).toContain(await out.textContent());
  }
  await page.locator('#vibrato-speed').click();
  await page.locator('#parameter-value').fill('6.72');
  await page.locator('#parameter-value').press('Enter');
  await expect(page.locator('#vibrato-speed')).toHaveText('6.72Hz');
  expect(await page.evaluate(() => studio.engine.params.vibratoRate)).toBe(6.72);
  await page.locator('#patch-undo').click();
  await expect(page.locator('#vibrato-speed')).toHaveText('5.5Hz');
});

test('spectrum draws actual audio, clears on suspend and leaves the monitor switchable', async ({ page }) => {
  await page.locator('[data-monitor=spectrum]').click();
  const spectrumPresent = () =>
    page.locator('#monitor').evaluate((canvas) => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value, index) => index % 4 === 3 && value > 0);
    });
  expect(await spectrumPresent()).toBe(false);
  await page.keyboard.down('a');
  await expect(page.locator('#input-note')).toHaveText('C4 · 127');
  await expect.poll(spectrumPresent).toBe(true);
  await page.keyboard.up('a');
  await expect(page.locator('#input-note')).toBeHidden();
  await page.locator('#power').click();
  await expect.poll(spectrumPresent).toBe(false);
  await page.locator('[data-monitor=wave]').click();
  await expect(page.locator('#monitor')).toHaveAccessibleName('Monitor waveform');
});

test('compact guide, devices, search and remembered keyboard fold fit narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.locator('#fold-keys').click();
  await page.reload();
  await expect(page.locator('#keyboard')).toBeHidden();
  await page.locator('#help').click();
  await page.locator('#guide-select').selectOption({ label: 'Controls & cables' });
  await expect(page.locator('#guide-page h3:visible')).toHaveText('Controls & cables');
  await page.keyboard.press('Escape');
  await page.locator('#find').click();
  await page.locator('#query').fill('Vibrato rate');
  await page.locator('#query').press('Enter');
  await expect(page.locator('#vibrato-speed')).toBeFocused();
  await expect(page.locator('#keyboard')).toBeVisible();
  await page.locator('nav [href="#devices"]').click();
  await page.locator('#find').click();
  await page.locator('#query').fill('Calibration');
  await page.locator('#query').press('Enter');
  await expect(page.locator('#calibration-panel summary')).toBeFocused();
  await expect(page.locator('#calibration-name')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
