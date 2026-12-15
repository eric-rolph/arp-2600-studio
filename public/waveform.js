import {trimBounds} from './tape-core.js';

const width = 1536;
const peakCache = new WeakMap();
const editors = new WeakMap();
const listening = new WeakSet();
const cursors = new WeakMap();
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const seconds = (value, fine = false) => value.toFixed(fine ? 6 : 3) + ' s';

// Source buffers are immutable. Scan each only once, including the right
// channel, and yield between blocks so opening a large session stays responsive.
let pending = Promise.resolve();
function peaks(buffer) {
  if (!peakCache.has(buffer)) {
    pending = pending.then(async () => {
      const result = new Float32Array(width);
      let last = performance.now();
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel);
        for (let x = 0; x < width; x++) {
          const start = Math.floor(x * data.length / width);
          const end = Math.max(start + 1, Math.floor((x + 1) * data.length / width));
          let peak = result[x];
          for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(data[i]));
          result[x] = Math.min(peak, 1);
          if (x % 32 === 0 && performance.now() - last > 4) {
            await new Promise(resolve => setTimeout(resolve, 0));
            last = performance.now();
          }
        }
      }
      return result;
    });
    peakCache.set(buffer, pending);
  }
  return peakCache.get(buffer);
}

async function paint(canvas, take) {
  const buffers = take.dry ? [take.wet, take.dry] : [take.wet];
  const rows = await Promise.all(buffers.map(peaks));
  if (!canvas.isConnected) return;
  const ctx = canvas.getContext('2d');
  const height = canvas.height / rows.length;
  rows.forEach((row, i) => {
    const middle = height * (i + .5);
    ctx.fillStyle = '#626969';
    ctx.fillRect(0, middle, width, 2);
    ctx.fillStyle = i ? '#7de0b6' : '#f6d9b6';
    row.forEach((peak, x) => {
      const length = peak * height * .94;
      ctx.fillRect(x, middle - length / 2, 1, length);
    });
  });
}

// Accumulate worklet time deltas to avoid jumping when varispeed changes.
// The visual cursor follows nominal speed, without sub-cycle wow and flutter.
export function updatePlayheads(tape) {
  for (const take of tape.takes) {
    const editor = editors.get(take);
    if (!editor) continue;
    const position = tape.position;
    const speed = tape.speed * (take.rate || 1);
    let state = cursors.get(take);
    if (!state || state.run !== tape.playGeneration || state.cycle !== tape.cycle) {
      state = {run: tape.playGeneration, cycle: tape.cycle};
      cursors.set(take, state);
    }
    if (take.muted || position < (take.offset || 0)) {
      editor.move(null);
    } else {
      state.elapsed = state.elapsed == null
        ? (position - (take.offset || 0)) * speed
        : state.elapsed + Math.max(0, position - state.position) * speed;
      editor.move(state.elapsed);
    }
    state.position = position;
  }
}

export function createTakeWaveform(tape, take) {
  if (!listening.has(tape)) {
    tape.addEventListener('edit', () => {
      for (const t of tape.takes) editors.get(t)?.sync();
    });
    listening.add(tape);
  }
  const root = document.createElement('div');
  root.className = 'take-waveform';
  root.setAttribute('role', 'group');
  root.innerHTML = `
    <div class="wave-readout">
      <span></span>
      ${take.dry ? '<div class="wave-stems"><b>Synth</b><b>Voice</b></div>' : ''}
      <span></span>
    </div>
    <div class="wave-plot">
      <canvas class="take-wave" width="${width}" height="144" aria-hidden="true"></canvas>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline vector-effect="non-scaling-stroke"/>
      </svg>
      <div class="wave-playhead" hidden></div><div class="wave-pointer" hidden></div>
      <div class="wave-handle wave-in" role="slider" tabindex="0"></div>
      <div class="wave-handle wave-out" role="slider" tabindex="0"></div>
    </div>
    <div class="wave-readout"><span></span><button type="button">Reset trim</button></div>`;
  const plot = root.querySelector('.wave-plot');
  const [left, right] = root.querySelectorAll('.wave-handle');
  const [from, to, info] = root.querySelectorAll('span');
  const reset = root.querySelector('button');
  const fade = plot.querySelector('polyline');
  const playhead = plot.querySelector('.wave-playhead');
  const pointer = plot.querySelector('.wave-pointer');
  const audio = tape.audio(take.wet);
  const duration = take.wet.duration;
  const sample = 1 / take.wet.sampleRate;
  const percent = time => time / duration * 100 + '%';
  let start, end, drag;
  const reversed = () => !!take.reverse !== !!tape.reverse;
  const format = value => seconds(value, end - start < .001);
  const selected = () => info.textContent = format(end - start) + ' selected';

  function describe(handle, value, min, max) {
    handle.setAttribute('aria-label', take.name + (handle === left ? ' trim start' : ' trim end'));
    handle.setAttribute('aria-valuemin', min);
    handle.setAttribute('aria-valuemax', max);
    handle.setAttribute('aria-valuenow', value);
    handle.setAttribute('aria-valuetext', format(value));
  }

  function draw() {
    plot.style.setProperty('--in', percent(start));
    plot.style.setProperty('--out', percent(end));
    from.textContent = 'In ' + format(start);
    to.textContent = 'Out ' + format(end);
    selected();
    describe(left, start, 0, Math.max(0, end - sample));
    describe(right, end, Math.min(duration, start + sample), duration);
    reset.disabled = start === 0 && end === duration;
    // The engine applies the smaller of the two fade gains where they overlap.
    let attack = take.fadeIn || 0, release = take.fadeOut || 0;
    if (reversed()) [attack, release] = [release, attack];
    const gain = Math.min(1, (end - start) / (attack + release || sample));
    const x = t => t / duration * 1000;
    const y = 99 - gain * 98;
    fade.setAttribute('points', [
      [x(start), attack ? 99 : y], [x(start + attack * gain), y],
      [x(end - release * gain), y], [x(end), release ? 99 : y]
    ].join(' '));
  }

  // Other tape edits, such as a continuous gain gesture, should not redraw all
  // eight trim overlays or disturb a cursor reading.
  let previous = [];
  function sync(force = false) {
    if (drag) return;
    const next = [take.name, take.muted, take.trimStart, take.trimEnd, take.fadeIn, take.fadeOut, reversed()];
    if (!force && next.every((v, i) => v === previous[i])) return;
    previous = next;
    root.setAttribute('aria-label', take.name + ' source waveform');
    plot.classList.toggle('is-muted', !!take.muted);
    ({start, end} = trimBounds({wet: audio, trimStart: take.trimStart, trimEnd: take.trimEnd}));
    draw();
  }

  function commit() {
    if (take.trimStart === start && take.trimEnd === end) return;
    take.trimStart = start;
    take.trimEnd = end;
    const fields = root.closest('.take')?.querySelector('.take-edit-fields');
    for (const [label, value] of [['Trim in (s)', start], ['Trim out (s)', end]]) {
      const input = fields?.querySelector(`[aria-label$="${label}"]`);
      if (input) input.value = value;
    }
    tape.updatePlayback();
  }

  function adjust(handle, value) {
    if (handle === left) start = clamp(value, 0, end - sample);
    else end = clamp(value, start + sample, duration);
    draw();
  }

  function cancel() {
    if (!drag) return;
    const {handle, id} = drag;
    drag = null;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    sync(true);
  }

  for (const handle of [left, right]) {
    handle.title = 'Drag to trim. Hold Shift for a finer drag. Arrow keys move 1 ms, Shift + arrow moves 10 ms.';
    handle.onkeydown = e => {
      if (e.key === 'Escape' && drag) {
        e.stopPropagation();
        cancel();
        return;
      }
      if (drag || e.ctrlKey || e.altKey || e.metaKey) return;
      const value = handle === left ? start : end;
      const step = e.shiftKey ? .01 : .001;
      const moves = {ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step,
        PageDown: -.1, PageUp: .1, Home: -duration, End: duration};
      if (!Object.hasOwn(moves, e.key)) return;
      e.preventDefault();
      adjust(handle, +(value + moves[e.key]).toFixed(9));
      commit();
    };
    handle.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      e.preventDefault();
      pointer.hidden = true;
      handle.focus({preventScroll: true});
      handle.setPointerCapture(e.pointerId);
      drag = {handle, id: e.pointerId, x: e.clientX, value: handle === left ? start : end,
        scale: duration / plot.getBoundingClientRect().width * (e.shiftKey ? .1 : 1)};
    };
    handle.onpointermove = e => {
      if (drag?.id !== e.pointerId) return;
      const delta = (e.clientX - drag.x) * drag.scale;
      adjust(handle, delta === 0 ? drag.value : Math.round((drag.value + delta) * 1000) / 1000);
    };
    handle.onpointerup = e => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      commit();
    };
    handle.onlostpointercapture = handle.onpointercancel = e => {
      if (drag?.id === e.pointerId) cancel();
    };
  }
  reset.onclick = () => {
    start = 0;
    end = duration;
    commit();
    left.focus({preventScroll: true});
  };
  plot.onpointermove = e => {
    if (drag || e.pointerType === 'touch') return;
    const rect = plot.getBoundingClientRect();
    const source = clamp((e.clientX - rect.left) / rect.width, 0, 1) * duration;
    pointer.hidden = false;
    pointer.style.left = percent(source);
    info.textContent = 'Source ' + seconds(source);
  };
  plot.onpointerleave = () => { pointer.hidden = true; selected(); };

  function move(elapsed) {
    const wasVisible = !playhead.hidden;
    playhead.hidden = elapsed == null || elapsed >= end - start;
    if (playhead.hidden) {
      if (wasVisible && pointer.hidden && !drag) selected();
      return;
    }
    const source = reversed() ? Math.max(start, end - elapsed - sample) : start + elapsed;
    playhead.style.left = percent(source);
    if (pointer.hidden && !drag) info.textContent = 'Source ≈ ' + seconds(source);
  }

  plot.title = take.dry ? 'Synth above, voice below. Drag orange handles to trim.' : 'Drag orange handles to trim.';
  editors.set(take, {sync, move});
  paint(plot.querySelector('canvas'), take);
  sync();
  return root;
}
