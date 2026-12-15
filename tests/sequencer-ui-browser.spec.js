import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => studio.engine.recoveryReady);
});

test('Draw adds one snapped note per click and transpose preserves timing and undo', async ({ page }) => {
  const roll = page.locator('#note-editor');
  const notes = () => page.evaluate(() => studio.engine.state.performance.notes);
  await expect(page.locator('#sq-listen')).toBeDisabled();
  await page.locator('#sq-grid').selectOption('.5');
  await expect(page.locator('#performance-grid')).toHaveValue('.5');
  await page.locator('#sq-draw').click();
  await roll.scrollIntoViewIfNeeded();
  const box = await roll.boundingBox();
  const position = { x: box.width * 0.31, y: (box.height * 11.5) / 24 };
  await roll.hover({ position });
  await expect(page.locator('#sq-note-value')).toHaveText('C4 · Bar 1 · Beat 3.5');
  await roll.click({ position });
  const first = { at: 2.5, length: 0.5, note: 60, velocity: 0.8 };
  expect(await notes()).toEqual([first]);
  await expect(page.locator('#sq-empty-notes')).toBeHidden();
  await expect(page.locator('#sq-empty-phrase')).toBeHidden();
  await roll.click({ position: { x: box.width * 0.32, y: position.y } });
  expect(await notes()).toEqual([first]);
  await page.locator('#sq-raise').click();
  expect(await notes()).toEqual([{ ...first, note: 61 }]);
  await page.locator('#patch-undo').click();
  expect(await notes()).toEqual([first]);
});

test('piano roll and automation share the same view after scrolling, transposing and resizing the clip', async ({
  page
}) => {
  await page.locator('#performance-bars').selectOption('8');
  await page.locator('#roll-span').selectOption('4');
  await page.locator('#roll-start').fill('29');
  await page.locator('#roll-start').press('Enter');
  await expect(page.locator('#roll-start')).toHaveValue('28');
  await expect(page.locator('#sq-ruler span').first()).toHaveText('8.1');
  await page.locator('#roll-up').click();
  await expect(page.locator('#sq-pitches span').last()).toHaveText('C4');
  const curve = page.locator('#curve-editor');
  const box = await curve.boundingBox();
  await curve.dblclick({ position: { x: box.width / 2, y: box.height / 2 } });
  const lane = await page.evaluate(() => studio.engine.state.performance.lanes.cutoff);
  expect(lane[0].at).toBe(30);
  // Allow one physical pointer pixel on the logarithmic 20–18000 Hz axis.
  expect(Math.abs(Math.log(lane[0].value / 600) / Math.log(900)) * (box.height - 16)).toBeLessThanOrEqual(1);
  await expect(page.locator('#sq-empty-lane')).toBeHidden();
  await page.locator('#performance-bars').selectOption('1');
  await expect(page.locator('#roll-start')).toHaveValue('0');
  await expect(page.locator('#sq-ruler span')).toHaveCount(4);
  await expect(page.locator('#sq-empty-lane')).toBeVisible();
});

test('an offscreen phrase can be found without changing its notes', async ({ page }) => {
  const phrase = [{ at: 27, length: 0.5, note: 96, velocity: 0.65 }];
  await page.evaluate((notes) => {
    const { engine, performanceUI } = studio;
    Object.assign(engine.state.performance, { bars: 8, notes });
    engine.configure();
    performanceUI.render();
  }, phrase);
  await page.locator('#sq-find').click();
  await expect(page.locator('#sq-find')).toBeHidden();
  await expect(page.locator('#roll-start')).toHaveValue('24');
  await expect(page.locator('#sq-pitches')).toContainText('C7');
  expect(await page.evaluate(() => studio.engine.state.performance.notes)).toEqual(phrase);
});

test('clip playback follows the live playhead and locks editing until Stop', async ({ page }) => {
  await page.evaluate(() => {
    const { engine, performanceUI } = studio;
    engine.set('master', 0);
    engine.state.performance.notes = [{ at: 0, length: 1, note: 60, velocity: 1 }];
    engine.configure();
    performanceUI.render();
  });
  await page.locator('#sq-listen').click();
  await expect(page.locator('#sq-position')).toContainText('PLAY');
  await expect(page.locator('#sq-raise')).toBeDisabled();
  await expect(page.locator('.sq-roll .sq-playhead')).toBeVisible();
  await page.locator('#sq-stop').click();
  await expect(page.locator('.sq-roll .sq-playhead')).toBeHidden();
  await expect(page.locator('#sq-position')).toHaveText('STOPPED');
  await expect(page.locator('#sq-raise')).toBeEnabled();
});

test('pitch and automation grids stay aligned with no horizontal overflow on small screens', async ({ page }) => {
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('nav a[href="#arrange"]').click();
    await page.locator('#part-focus').selectOption('arp');
    await page.locator('#part-enabled').check();
    await page.locator('.sq-edit').click();
    await expect(page.locator('#clip-editor')).toBeInViewport();
    const grids = await page
      .locator('#sq-ruler,#note-editor,#curve-editor')
      .evaluateAll((elements) =>
        elements.map((el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().width])
      );
    expect(grids[0]).toEqual(grids[1]);
    expect(grids[1]).toEqual(grids[2]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test.describe('Touch drawing', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('a single tap draws a snapped note and leaves other notes intact', async ({ page }) => {
    await page.locator('nav a[href="#clip-editor"]').tap();
    await page.locator('#sq-draw').tap();
    const roll = page.locator('#note-editor');
    const { width, height } = await roll.boundingBox();
    await roll.tap({ position: { x: width / 4, y: (height * 11.5) / 24 } });
    await roll.tap({ position: { x: width / 2, y: (height * 10.5) / 24 } });
    const notes = await page.evaluate(() => studio.engine.state.performance.notes);
    expect(notes.map((n) => n.note)).toEqual([60, 61]);
    expect(notes.map((n) => n.at)).toEqual([2, 4]);
  });
});
