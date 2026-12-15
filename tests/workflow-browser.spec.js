import {test, expect} from '@playwright/test';
import {controls} from '../public/patch-state.js';

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => studio.engine.recoveryReady);
});

for (const source of ['selector', 'library']) {
  test(`switching factory sounds via the ${source} keeps the active pass, tempo and monitor level through Undo`, async ({page}) => {
    const sound = 'Warm · three oscillators';
    await page.evaluate(() => {
      studio.engine.set('master', 0);
      studio.engine.set('tempo', 157);
      studio.engine.set('cutoff', 777);
    });
    await page.locator('#performance-count').selectOption('0');
    await page.locator('#performance-record').click();
    await expect(page.locator('#performance-record')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.down('g');
    await page.waitForFunction(() => studio.engine.snapshotPerformance().notes.some(n => n.note === 67 && n.length > .05));
    await page.keyboard.up('g');
    expect(await page.evaluate(() => studio.performanceUI.mode)).toBe('record');

    if (source === 'selector') {
      await page.locator('#preset').selectOption(sound);
    } else {
      await page.locator('#browse-library').click();
      await page.locator('#library-search').fill(sound);
      await expect(page.locator('#library-name')).toHaveText(sound);
      await page.locator('#patch-library [data-action="load"]').click();
    }

    const read = () => page.evaluate(() => {
      const {params, state} = studio.engine;
      return {
        tempo: params.tempo, master: params.master, cutoff: params.cutoff,
        notes: state.performance.notes.map(n => n.note),
        shared: state.sharedPerformance.notes.map(n => n.note)
      };
    });
    const prior = {tempo: 157, master: 0, cutoff: 777, notes: [67], shared: [67]};
    expect(await read()).toEqual({...prior, cutoff: 950});
    await page.locator('#patch-undo').click();
    expect(await read()).toEqual(prior);
  });
}

test('the four factory MIDI CCs use the full control ranges and MIDI learn takes priority', async ({page}) => {
  await page.evaluate(() => {
    const input = {id: 'virtual', name: 'Virtual MIDI'};
    navigator.requestMIDIAccess = async () => ({inputs: new Map([[input.id, input]]), outputs: new Map()});
    window.sendCC = (cc, value) => input.onmidimessage({data: [0xb0, cc, value]});
  });
  await page.locator('#midi').click();
  await page.waitForFunction(() => studio.engine.boundMidi?.length === 1);
  for (const [cc, target] of [[71, 'resonance'], [72, 'release'], [73, 'attack'], [74, 'cutoff']]) {
    const endpoints = await page.evaluate(({cc, target}) => [127, 0].map(value => {
      window.sendCC(cc, value);
      return studio.engine.params[target];
    }), {cc, target});
    expect(endpoints[0], target).toBeCloseTo(controls[target].max, 6);
    expect(endpoints[1], target).toBeCloseTo(controls[target].min, 6);
  }
  await page.locator('#midi-learn-panel summary').click();
  await page.locator('#learn-target').selectOption('reverb');
  await page.locator('#midi-learn').click();
  await expect(page.locator('#midi-learn')).toHaveAttribute('aria-pressed', 'true');
  const after = await page.evaluate(() => {
    const {params} = studio.engine;
    const before = params.reverb;
    window.sendCC(74, 96);
    const learned = [params.reverb, params.cutoff];
    window.sendCC(74, 127);
    return {before, learned, played: [params.reverb, params.cutoff]};
  });
  expect(after.learned).toEqual([after.before, controls.cutoff.min]);
  expect(after.played).toEqual([controls.reverb.max, controls.cutoff.min]);
});

test('a recovery checkpoint during count-in retains the existing phrase until recording starts', async ({page}) => {
  const phrase = await page.evaluate(() => {
    const e = studio.engine;
    e.set('master', 0);
    e.set('tempo', 35);
    e.state.performance.countIn = 8;
    e.state.performance.notes = [{at: 0, length: 1, note: 64, velocity: .8}];
    e.configure();
    studio.performanceUI.render();
    return e.state.performance;
  });
  await page.locator('#performance-record').click();
  await expect(page.locator('#performance-position')).toContainText('COUNT IN');
  const saved = await page.evaluate(async () => {
    const {recovery} = studio.engine;
    await recovery.save();
    return (await recovery.store.read()).state.patch.performance;
  });
  await page.locator('#performance-stop').click();
  expect(saved).toEqual(phrase);
  expect(await page.evaluate(() => studio.engine.state.performance)).toEqual(phrase);
});

test('mute and reverse keep the trim editor and its existing values available', async ({page}) => {
  await page.evaluate(() => {
    const wet = new AudioBuffer({numberOfChannels: 1, length: 48000, sampleRate: 48000});
    studio.tape.takes.push({
      id: 'synthetic', name: 'Synthetic', wet, dry: null, wetGain: 1, dryGain: 0,
      offset: 0, rate: 1, reverse: false, muted: false, trimStart: .125
    });
    studio.tape.changed();
  });
  const take = page.locator('#takes .take');
  for (const name of ['Mute', 'Reverse']) {
    const button = take.getByRole('button', {name, exact: true});
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(take.locator('.take-edit summary')).toBeVisible();
    await expect(take.locator('.take-edit input[aria-label*="Trim in"]')).toHaveValue('0.125');
  }
});

test('portamento represents and transmits the full two-second glide range', async ({page}) => {
  await page.evaluate(() => {
    studio.engine.set('glide', 1.8);
    studio.engine.dispatchEvent(new Event('control'));
  });
  const glide = page.locator('#glide');
  await expect(glide).toHaveValue('1.8');
  await glide.press('End');
  expect(await page.evaluate(() => studio.engine.params.glide)).toBe(2);
});

test('DUO leaves an explicit VCO 2 pitch cable in place when switched on and off', async ({page}) => {
  await page.locator('[data-type="output"][data-jack="processor"]').click();
  await page.locator('[data-type="input"][data-jack="v2pitch"]').click();
  for (const on of [true, false]) {
    await page.locator('#duo').setChecked(on);
    expect(await page.evaluate(() => [studio.engine.params.duo, studio.engine.routes.v2pitch]))
      .toEqual([Number(on), 'processor']);
  }
});
