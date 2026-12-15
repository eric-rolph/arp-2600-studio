import {test, expect} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await studio.engine.recoveryReady;
    const wet = new AudioBuffer({numberOfChannels: 2, length: 48000, sampleRate: 48000});
    const dry = new AudioBuffer({numberOfChannels: 1, length: 48000, sampleRate: 48000});
    // A silent left channel must not hide the entire recording.
    wet.getChannelData(1).fill(.8);
    dry.getChannelData(0).fill(.5);
    studio.tape.takes.push({
      id: 'wave', name: 'Pass', wet, dry, wetGain: 1, dryGain: 0, offset: 0,
      rate: 1, muted: false, reverse: false
    });
    studio.tape.changed();
  });
  await page.locator('.take-waveform').scrollIntoViewIfNeeded();
});

test('source waveform shows both stems and drag trims agree with numeric edits and mix length', async ({page}) => {
  const wave = page.locator('.wave-plot');
  await expect.poll(() => wave.locator('canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    return [.15, .68].every(y => ctx.getImageData(50, y * canvas.height, 1, 1).data[3] > 0);
  })).toBe(true);
  const handle = page.getByRole('slider', {name: 'Pass trim start'});
  const area = await wave.boundingBox();
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * .25, area.y + 10, {steps: 4});
  await page.mouse.up();
  const start = Number(await handle.getAttribute('aria-valuenow'));
  expect(start).toBeCloseTo(.25, 2);
  await page.locator('.take-edit summary').click();
  const input = page.getByLabel('Pass Trim in (s)');
  await expect(input).toHaveValue(String(start));
  await input.fill('0.125');
  await input.press('Tab');
  await expect(handle).toHaveAttribute('aria-valuenow', '0.125');
  await handle.press('ArrowRight');
  await expect(input).toHaveValue('0.126');
  await handle.press('Shift+ArrowLeft');
  await expect(input).toHaveValue('0.116');
  const out = page.getByRole('slider', {name: 'Pass trim end'});
  await out.press('PageDown');
  await expect(page.getByLabel('Pass Trim out (s)')).toHaveValue('0.9');
  expect(await page.evaluate(() => studio.tape.duration())).toBeCloseTo(.784, 6);
  await handle.press('End');
  expect(await page.evaluate(() => studio.tape.duration())).toBeCloseTo(1 / 48000, 9);
  await page.getByRole('button', {name: 'Reset trim'}).click();
  await expect(input).toHaveValue('0');
  await expect(out).toHaveAttribute('aria-valuenow', '1');
});

test('canceling a drag discards the draft, and the fade overlay follows tape direction', async ({page}) => {
  const out = page.getByRole('slider', {name: 'Pass trim end'});
  await out.hover();
  await page.mouse.down();
  const area = await page.locator('.wave-plot').boundingBox();
  await page.mouse.move(area.x + area.width * .5, area.y + 50);
  expect(Number(await out.getAttribute('aria-valuenow'))).toBeCloseTo(.5, 2);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(out).toHaveAttribute('aria-valuenow', '1');
  expect(await page.evaluate(() => studio.tape.takes[0].trimEnd)).toBe(1);
  await page.locator('.take-edit summary').click();
  const fade = page.getByLabel('Pass Fade in (s)');
  await fade.fill('0.25');
  await fade.press('Tab');
  const envelope = page.locator('.wave-plot polyline');
  const heights = () => envelope.evaluate(line => Array.from(line.points, point => point.y));
  const forward = await heights();
  expect(forward[0]).toBeGreaterThan(forward.at(-1));
  await page.locator('.take-controls').getByText('Reverse').click();
  expect(await heights()).toEqual([...forward].reverse());
  await page.locator('#reverse').check();
  expect(await heights()).toEqual(forward);
});

test('trims survive recovery and affect the mixed WAV while both stems stay full length', async ({page}) => {
  await page.locator('.wave-in').press('PageUp');
  await page.locator('.wave-out').press('PageDown');
  await page.evaluate(async () => {
    await studio.engine.recovery.save();
    await studio.engine.recovery.flush();
  });
  page.once('dialog', dialog => dialog.accept());
  await page.reload();
  await expect(page.locator('.wave-in')).toHaveAttribute('aria-valuenow', '0.1');
  await expect(page.locator('.wave-out')).toHaveAttribute('aria-valuenow', '0.9');
  const [mix, wet, dry] = await page.evaluate(async () => {
    const {tape} = studio;
    const take = tape.takes[0];
    const duration = async wav => {
      const header = new DataView(await wav.slice(0, 44).arrayBuffer());
      return header.getUint32(40, true) / header.getUint32(28, true);
    };
    return Promise.all([await tape.export(), tape.stem(take, 'wet'), tape.stem(take, 'dry')].map(duration));
  });
  // The mix renderer includes 150 ms of tail after the last unmuted take.
  expect(mix).toBeCloseTo(.8 + .15, 4);
  expect([wet, dry]).toEqual([1, 1]);
});

test('playhead respects offset, speed changes, loop wrap and direction', async ({page}) => {
  const positions = await page.evaluate(async () => {
    const {updatePlayheads} = await import('/waveform.js');
    const take = studio.tape.takes[0];
    Object.assign(take, {offset: .2, rate: 2, trimStart: .1, trimEnd: .9});
    studio.tape.updatePlayback();
    const tape = {takes: [take], speed: 1, playGeneration: 1, cycle: 0};
    const cursor = document.querySelector('.wave-playhead');
    const tick = position => {
      tape.position = position;
      updatePlayheads(tape);
      return cursor.hidden ? null : Math.round(parseFloat(cursor.style.left));
    };
    const result = [tick(.1), tick(.3)];
    tape.speed = .5;
    result.push(tick(.4));
    take.reverse = true;
    result.push(tick(.4));
    tape.cycle++;
    result.push(tick(.3), tick(1.1));
    return result;
  });
  expect(positions).toEqual([null, 30, 40, 60, 80, null]);
  await page.locator('#loop').check();
  await page.locator('#tape-play').click();
  await expect(page.locator('.wave-playhead')).toBeVisible();
  await expect(page.locator('.wave-readout').last()).toContainText('Source ≈');
  await page.locator('#tape-stop').click();
  await expect(page.locator('.wave-playhead')).toBeHidden();
});

test.describe('touch waveform', () => {
  test.use({hasTouch: true, viewport: {width: 390, height: 844}});
  test('the trim handle tracks a finger on a phone without overflowing the take', async ({page, context}) => {
    const wave = page.locator('.wave-plot');
    const area = await wave.boundingBox();
    expect(area.width).toBeGreaterThan(230);
    expect(area.x + area.width).toBeLessThan(390);
    const client = await context.newCDPSession(page);
    const send = (type, x) => client.send('Input.dispatchTouchEvent', {
      type, touchPoints: x === undefined ? [] : [{x, y: area.y + 15}]
    });
    await send('touchStart', area.x);
    await send('touchMove', area.x + area.width * .3);
    await send('touchEnd');
    expect(await page.evaluate(() => studio.tape.takes[0].trimStart)).toBeCloseTo(.3, 2);
  });
});
