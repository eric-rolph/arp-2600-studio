import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => studio.engine.recoveryReady);
});

async function addTake(page) {
  await page.evaluate(() => {
    const wet = new AudioBuffer({ numberOfChannels: 2, length: 48000, sampleRate: 48000 });
    const dry = new AudioBuffer({ numberOfChannels: 1, length: 48000, sampleRate: 48000 });
    const samples = wet.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin((440 * Math.PI * 2 * i) / 48000) * 0.25;
    studio.tape.takes.push({
      name: 'Pass',
      id: 'deck-audio',
      wet,
      dry,
      wetGain: 1,
      dryGain: 0,
      rate: 1,
      offset: 0,
      muted: false,
      reverse: false
    });
    studio.tape.changed();
  });
}

test('varispeed, physical effect values and zero/reset controls reflect the tape settings', async ({ page }) => {
  const effects = () =>
    page.evaluate(() => {
      const { speed, saturation, wow, flutter } = studio.tape;
      return [speed, saturation, wow, flutter];
    });
  await page.locator('[data-speed=".25"]').click();
  await expect(page.locator('#speed-readout')).toHaveText('0.25× · -24.0 st');
  await expect(page.locator('[data-speed=".25"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#deck-clean').click();
  expect(await effects()).toEqual([0.25, 0, 0, 0]);
  await expect(page.locator('#deck-clean')).toBeDisabled();
  await page.locator('#flutter').press('ArrowRight');
  await expect(page.locator('#flutter-value')).toHaveText('0.01%');
  await expect(page.locator('#flutter')).toHaveAttribute('aria-valuetext', '0.01%');
  await page.locator('#deck-reset').click();
  expect(await effects()).toEqual([0.25, 0.15, 0.002, 0.001]);
  await expect(page.locator('#wow-value')).toHaveText('0.20%');
  await expect(page.locator('#deck-reset')).toBeDisabled();
  await page.evaluate(() => {
    Object.assign(studio.tape, { speed: 2, wow: 0.01, saturation: 0.6 });
    studio.tape.dispatchEvent(new Event('restore'));
  });
  await expect(page.locator('#wow-value')).toHaveText('1.00%');
  await expect(page.locator('#saturation-value')).toHaveText('60%');
  await expect(page.locator('[data-speed="2"]')).toHaveAttribute('aria-pressed', 'true');
});

test('mix export follows the render settings while the portable session retains unedited audio', async ({
  page
}) => {
  const button = page.locator('#export-mix');
  const mix = page.locator('#mix-info');
  await expect(button).toBeDisabled();
  await addTake(page);
  await expect(button).toBeEnabled();
  await expect(page.locator('.deck-slots .filled')).toHaveCount(1);
  await expect(mix).toHaveText('1.15 s · 0.33 MB');
  await page.locator('[data-speed="2"]').click();
  await page.locator('#wav-format').selectOption('32');
  await expect(page.locator('#wav-dither')).toBeDisabled();
  await expect(mix).toHaveText('0.65 s · 0.25 MB');
  await expect(page.locator('#session-audio-size')).toHaveText('0.58 MB of audio');
  const mute = page.locator('.take-controls').getByText('Mute');
  await mute.click();
  await expect(button).toBeDisabled();
  await expect(mix).toHaveText('All takes muted');
  await mute.click();
  const download = page.waitForEvent('download');
  await button.click();
  expect((await download).suggestedFilename()).toBe('2600-tape-mix.wav');
  await expect(button).toBeEnabled();
  await page.locator('.take-edit summary').click();
  const name = page.getByLabel('Pass Take name');
  await name.fill('Layer two');
  await name.press('Tab');
  const gain = page.getByLabel('Layer two SYNTH');
  await gain.press('Home');
  await expect(gain).toHaveAttribute('aria-valuetext', '−∞ dB');
  await expect(page.getByRole('button', { name: 'Delete Layer two' })).toBeVisible();
});

test('playback drives the post-master monitor and reduced motion keeps reels still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await addTake(page);
  const reels = page.locator('#reels');
  const initial = await reels.evaluate((canvas) => canvas.toDataURL());
  await page.locator('.take-edit summary').click();
  await page.locator('#loop').check();
  await page.locator('#tape-play').click();
  await expect.poll(() => page.evaluate(() => studio.tape.position)).toBeGreaterThan(0.12);
  await expect(page.locator('#out-meter')).not.toHaveAttribute('aria-valuetext', '−∞ dBFS');
  const current = await reels.evaluate((canvas) => canvas.toDataURL());
  expect(current === initial).toBe(true);
  await page.locator('#power').click();
  await expect(page.locator('#out-meter')).toHaveAttribute('aria-valuetext', '−∞ dBFS');
  await expect(page.locator('.take-edit')).toHaveJSProperty('open', true);
});

test('deck and session fit from 320px phones to desktops with the take editor open', async ({ page }) => {
  await addTake(page);
  await page.locator('.take-edit summary').click();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1061, 1251, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() =>
      ['#tape', '.tape-surface', '.takes-header', '.take', '.take-edit-fields', '#session'].filter((selector) => {
        const el = document.querySelector(selector);
        return el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth;
      })
    );
    expect(overflow, 'Layout at ' + width + 'px').toEqual([]);
  }
});
