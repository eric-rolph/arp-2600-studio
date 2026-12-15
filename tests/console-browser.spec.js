import {test, expect} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => studio.engine.recoveryReady);
});

test('the rack stays playable across screen sizes and all navigation links have a visible destination', async ({page}) => {
  for (const [width,height] of [[1440,900],[1024,768],[768,900],[390,844],[320,700]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('[data-note="60"]')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for(const id of ['arrange','clip-editor','tape','session','devices','instrument']) {
      const link=page.locator('nav a[href="#'+id+'"]');
      await link.click();
      await expect(page.locator('#'+id)).toBeInViewport();
      await expect(link).toHaveAttribute('aria-current','location');
    }
    await expect(page.locator('#hardware-panel')).toHaveJSProperty('open',true);
  }
  await page.locator('#fold-keys').click();
  await expect(page.locator('#keyboard')).toBeHidden();
  await page.locator('#dock-keys').click();
  await expect(page.locator('#keyboard')).toBeVisible();
});

test('fader value entry is exact in Hz, percent and bipolar controls, and remains undoable', async ({page}) => {
  const field=page.locator('#parameter-value');
  for (const [id,value,expected] of [['cutoff','1379.25',1379.25],['resonance','59.5',.595],['pan','-0.8',-.8]]) {
    await page.locator('[data-value="'+id+'"]').click();
    await field.fill(value);
    await field.press('Enter');
    expect(await page.evaluate(id=>studio.engine.params[id],id)).toBeCloseTo(expected,8);
  }
  await page.locator('#patch-undo').click();
  expect(await page.evaluate(()=>studio.engine.params.pan)).toBe(0);
  await page.locator('#patch-redo').click();
  await expect(page.locator('[data-value="pan"]')).toHaveText('80L');
  await page.locator('[data-value="cutoff"]').click();
  await field.fill('20000');
  await field.press('Enter');
  await expect(page.locator('#parameter-dialog')).toBeVisible();
  await field.press('Escape');
  expect(await page.evaluate(()=>studio.engine.params.cutoff)).toBe(1379.25);
});

test('preset stepping wraps, and repeated piano keys never change a focused preset',async({page})=>{
  await page.locator('#previous').click();
  await expect(page.locator('#patch-number')).toHaveText('64');
  await page.locator('#next').click();
  const preset=page.locator('#preset');
  await preset.focus();
  await page.keyboard.down('d');
  await page.keyboard.down('d');
  await expect.poll(()=>page.evaluate(()=>studio.engine.notes.size)).toBe(1);
  await page.keyboard.up('d');
  await expect(preset).toHaveValue('Init · classic lead');
  const c4=page.locator('[data-note="60"]');
  await c4.focus();
  await page.keyboard.down('Enter');
  await expect(c4).toHaveClass(/pressed/);
  await page.locator('#manual-gate').focus();
  await page.keyboard.up('Enter');
  await expect(c4).not.toHaveClass(/pressed/);
  await page.keyboard.down('Space');
  await expect.poll(()=>page.evaluate(()=>studio.engine.notes.has('button-Space'))).toBe(true);
  await page.keyboard.up('Space');
  expect(await page.evaluate(()=>studio.engine.notes.size)).toBe(0);
});

test('stereo meters measure opposite-polarity channels and reset peak hold on suspend',async({page})=>{
  await page.locator('#power').click();
  await expect(page.locator('#power')).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>{
    const {ctx,bus}=studio.engine;
    const oscillator=ctx.createOscillator(), left=ctx.createGain(), right=ctx.createGain();
    left.gain.value=.2;right.gain.value=-.2;
    const merge=ctx.createChannelMerger(2);
    oscillator.connect(left).connect(merge,0,0);
    oscillator.connect(right).connect(merge,0,1);
    merge.connect(bus);
    // Verify against the signal after the compressor's gain stage.
    const split=ctx.createChannelSplitter(2);
    studio.engine.limiter.connect(split);
    window.reference=ctx.createAnalyser();
    split.connect(window.reference,0);
    oscillator.start();
    window.meterStart=ctx.currentTime;
  });
  await expect.poll(()=>page.locator('#out-meter').evaluate(m=>m.value)).toBeGreaterThan(.05);
  const levels=await page.evaluate(()=>['l','r'].map(ch=>document.getElementById('peak-'+ch).getBoundingClientRect().width));
  expect(Math.min(...levels)).toBeGreaterThan(10);
  // The compressor ramps its output gain during startup. Compare the stable
  // tone, not two analyser windows on opposite sides of the attack.
  await page.waitForFunction(()=>studio.engine.ctx.currentTime-window.meterStart>1);
  const referenceDb=await page.evaluate(()=>{
    const samples=new Float32Array(window.reference.fftSize);
    window.reference.getFloatTimeDomainData(samples);
    return 20*Math.log10(Math.max(...samples.map(Math.abs)));
  });
  expect(referenceDb).toBeGreaterThan(-24);
  const displayed=Number(await page.locator('#peak-db').textContent());
  expect(Math.abs(displayed-referenceDb)).toBeLessThan(.1);
  await page.locator('#power').click();
  await expect(page.locator('#peak-db')).toHaveText('−∞');
});

test('the keyboard tape controls record and play the same take as the full deck',async({page})=>{
  await page.locator('#quick-record').click();
  await expect(page.locator('#record')).toHaveAttribute('aria-pressed','true');
  await page.keyboard.down('a');
  await page.waitForFunction(()=>studio.engine.ctx.currentTime-studio.tape.recordStart>.45);
  await page.keyboard.up('a');
  await page.locator('#quick-stop').click();
  await expect(page.locator('.take')).toHaveCount(1);
  await expect(page.locator('#status')).toContainText('kept on tape');
  await page.locator('#quick-play').click();
  await expect(page.locator('#tape-status')).toHaveText('PLAYING');
  await page.locator('#quick-stop').click();
  await expect(page.locator('#tape-status')).toHaveText('STOPPED');
});

test('canceling a microphone request releases a late stream without stopping the keyboard',async({page})=>{
  await page.locator('#power').click();
  await expect(page.locator('#power')).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>{
    window.stream=studio.engine.ctx.createMediaStreamDestination().stream;
    navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.allowMic=()=>resolve(stream));
  });
  await page.locator('#mic').click();
  await page.waitForFunction(()=>window.allowMic!==undefined);
  await page.locator('#mic').click();
  await page.evaluate(()=>window.allowMic());
  await expect.poll(()=>page.evaluate(()=>window.stream.getTracks()[0].readyState)).toBe('ended');
  expect(await page.evaluate(()=>studio.engine.micStream)).toBeNull();
  await expect(page.locator('#power')).toHaveAttribute('aria-pressed','true');
});

test('a loop cannot start after Panic cancels pending audio startup',async({page})=>{
  await page.locator('#power').click();
  await expect(page.locator('#power')).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>{studio.engine.start=()=>new Promise(resolve=>window.finishStart=resolve);});
  await page.locator('#performance-record').click();
  await page.waitForFunction(()=>!!window.finishStart);
  await page.locator('#panic').click();
  await page.evaluate(()=>window.finishStart());
  await expect(page.locator('#status')).toContainText('canceled');
  expect(await page.evaluate(()=>studio.performanceUI.mode)).toBeNull();
});

test('moving controls keeps the automation point editor and large lane intact',async({page})=>{
  await page.evaluate(()=>{
    const e=studio.engine;
    e.state.performance.lanes.cutoff=Array.from({length:1024},(_,i)=>({at:i/256,value:500+i}));
    e.configure();
    window.originalRow=document.querySelector('#curve-points tr');
    for(let i=0;i<12;i++)e.set('cutoff',3000+i);
  });
  await expect(page.locator('#curve-points tr')).toHaveCount(1024);
  expect(await page.evaluate(()=>window.originalRow.isConnected)).toBe(true);
});
