const $ = (selector) => document.querySelector(selector);
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};
const db = (amplitude) => (amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity);
const decibels = (level) => (Number.isFinite(level) ? level.toFixed(1).replace('-', '−') : '−∞');
const megabytes = (bytes) => (bytes / 1e6).toFixed(bytes < 1e7 ? 2 : 1) + ' MB';
const fillTrack = (input) =>
  input.style.setProperty('--amount', ((input.valueAsNumber - input.min) / (input.max - input.min)) * 100 + '%');

function setupSession(tape) {
  const session = $('#session');
  const file = document.createElement('div');
  const recovery = document.createElement('div');
  const heading = session.querySelector('h2');
  const description = session.querySelector('p');
  const actions = $('.session-controls');
  heading.textContent = 'Session file';
  description.textContent = 'Save the patch, clips, tape edits and original recordings together.';
  actions.removeAttribute('style');
  file.className = 'deck-file';
  file.append(heading, description, actions);
  const size = document.createElement('span');
  size.id = 'session-audio-size';
  actions.append(size);
  recovery.className = 'deck-recovery';
  recovery.innerHTML = '<h2>Browser recovery</h2>';
  recovery.append($('#recovery-status'), $('.recovery-controls'));
  session.append(file, recovery);
  $('#save-session').title = 'Download a .synthsession file with full-resolution audio';
  $('#open-session-button').title = 'Open a saved .synthsession file';
  $('#recovery-persist').title = 'Ask this browser to keep the recovery copy when disk space runs low';
  $('#recovery-clear').title = 'Remove the browser backup and keep the open session';
  function refresh() {
    const bytes = tape.takes.reduce((sum, t) => {
      for (const b of [t.wet, t.dry]) if (b) sum += b.length * b.numberOfChannels * 4;
      return sum;
    }, 0);
    setText(size, tape.recording ? 'Saving ends this recording' : bytes ? megabytes(bytes) + ' of audio' : '');
  }
  tape.addEventListener('change', refresh);
  refresh();
}

function setupColor(tape) {
  const controls = $('.tape-controls');
  const speed = $('#tape-speed');
  controls.querySelector('.speed-control').firstChild.nodeValue = 'Tape speed';
  speed.setAttribute('aria-label', 'Tape speed');
  speed.setAttribute('aria-description', 'Tape speed changes both pitch and playback duration.');
  const quarter = document.createElement('button');
  quarter.dataset.speed = '.25';
  quarter.onclick = () => {
    speed.value = -2;
    speed.dispatchEvent(new Event('input', { bubbles: true }));
  };
  controls.querySelector('.speed-buttons').prepend(quarter);
  const speeds = [...controls.querySelectorAll('[data-speed]')];
  for (const button of speeds) button.textContent = Number(button.dataset.speed) + '×';
  const effects = [
    ['saturation', 'Saturation', 0.15, 0],
    ['wow', 'Wow', 0.002, 2],
    ['flutter', 'Flutter', 0.001, 2]
  ].map(([key, name, initial, digits]) => {
    const input = $('#' + key);
    input.parentNode.firstChild.nodeValue = name;
    input.setAttribute('aria-label', name);
    const value = document.createElement('span');
    value.id = key + '-value';
    input.after(value);
    return { input, value, initial, digits };
  });
  controls.querySelector('p').remove();
  controls.querySelector('.tape-knobs').insertAdjacentHTML(
    'beforebegin',
    `
    <div class="deck-color">
      <h3>Tape color</h3>
      <button type="button" id="deck-clean" title="Set saturation, wow and flutter to zero">Zero effects</button>
      <button type="button" id="deck-reset" title="Restore the default saturation, wow and flutter">Reset</button>
    </div>`
  );
  const clean = $('#deck-clean'),
    reset = $('#deck-reset');
  function setColor(neutral) {
    for (const { input, initial } of effects) {
      input.value = neutral ? 0 : initial;
      tape[input.id] = input.valueAsNumber;
    }
    tape.updatePlayback();
  }
  clean.onclick = () => setColor(true);
  reset.onclick = () => setColor(false);
  function refresh() {
    for (const { input, value, digits } of effects) {
      const text = (input.valueAsNumber * 100).toFixed(digits) + '%';
      fillTrack(input);
      setText(value, text);
      input.setAttribute('aria-valuetext', text);
    }
    clean.disabled = effects.every(({ input }) => input.valueAsNumber === 0);
    reset.disabled = effects.every(({ input, initial }) => input.valueAsNumber === initial);
    fillTrack(speed);
    speed.setAttribute(
      'aria-valuetext',
      $('#speed-readout').textContent.replace('×', ' times').replace('st', 'semitones')
    );
    for (const button of speeds) {
      button.setAttribute('aria-pressed', String(Math.abs(+button.dataset.speed - tape.speed) < 0.001));
    }
  }
  controls.addEventListener('input', refresh);
  for (const button of speeds) button.addEventListener('click', refresh);
  for (const button of [clean, reset]) button.addEventListener('click', refresh);
  tape.addEventListener('restore', refresh);
  refresh();
}

function setupTakes(engine, tape) {
  const header = $('.takes-header');
  const toolbar = $('.tape-edit-toolbar');
  const loopLength = $('#tape-loop-bars');
  const oldLabel = loopLength.parentElement;
  loopLength.setAttribute('aria-label', 'Loop length');
  $('#loop').closest('label').after(loopLength);
  oldLabel.remove();
  const source = $('[data-file-for="import-audio"]');
  const exportMix = $('#export-mix');
  const status = header.querySelector('span:nth-child(2)');
  status.id = 'mix-info';
  const count = $('#take-count');
  const slots = document.createElement('div');
  slots.className = 'deck-slots';
  slots.setAttribute('aria-hidden', 'true');
  slots.innerHTML = '<i></i>'.repeat(8);
  toolbar.querySelector('span').remove();
  const mix = document.createElement('div');
  mix.className = 'deck-mix';
  mix.append(status, exportMix);
  header.replaceChildren(count, slots, source, toolbar, mix);
  const format = $('#wav-format');
  const dither = $('#wav-dither');
  format.closest('label').firstChild.nodeValue = 'WAV ';
  format.setAttribute('aria-label', 'WAV format');
  dither.nextSibling.nodeValue = ' Dither';
  dither.closest('label').title =
    'Add a small amount of noise when converting to integer PCM. Float exports never use dither.';
  exportMix.title =
    'Render all unmuted takes with trims, fades, levels and tape effects. Stem downloads keep the original recordings.';
  exportMix.setAttribute('aria-describedby', 'mix-info');
  const root = $('#takes');
  const note = $('.tape-surface .transport p');
  const editors = new WeakMap();
  const paintLevel = (input) => {
    const level = decibels(db(input.valueAsNumber)) + ' dB';
    fillTrack(input);
    setText(input.previousElementSibling, level);
    input.setAttribute('aria-valuetext', level);
  };
  function renderCards() {
    note.textContent = tape.recording
      ? 'Stop to keep this take and include it in the mix.'
      : 'Record a new layer while earlier takes play.';
    const empty = root.querySelector('.empty-tape');
    if (empty) {
      empty.firstChild.nodeValue = tape.recording ? 'Recording the first take…' : 'No recordings yet.';
      empty.querySelector('span').textContent = tape.recording
        ? 'The waveform appears when the recording stops.'
        : 'Press Record to capture the synth. Enable the microphone for a separate voice track.';
    }
    for (const card of root.querySelectorAll('.take')) {
      card.dataset.name = card.querySelector('h3').textContent;
      for (const input of card.querySelectorAll('.take-controls input[type=range]')) {
        input.insertAdjacentHTML('beforebegin', '<span class="take-gain"></span>');
        paintLevel(input);
      }
      for (const stem of card.querySelectorAll('.take-buttons button')) {
        stem.title = 'Download the entire original track without trims, fades or tape effects';
      }
    }
    // The shared trim controls mount in a microtask after transport changes.
    // Keep the user's open editors attached to their takes, even after a deletion.
    queueMicrotask(() =>
      root.querySelectorAll('.take-edit').forEach((panel, index) => {
        const take = tape.takes[index];
        if (!take) return;
        if (editors.get(take)?.open) panel.open = true;
        editors.set(take, panel);
      })
    );
  }
  root.addEventListener('input', (event) => {
    if (event.target.matches('.take-controls input[type=range]')) paintLevel(event.target);
  });
  root.addEventListener('change', (event) => {
    if (!event.target.matches('.take-edit input[type=text]')) return;
    const card = event.target.closest('.take');
    const old = card.dataset.name,
      name = card.querySelector('h3').textContent;
    for (const input of card.querySelectorAll('input[aria-label]')) {
      const label = input.getAttribute('aria-label');
      if (label.startsWith(old + ' ')) input.setAttribute('aria-label', name + label.slice(old.length));
    }
    card.querySelector('.take-controls button:last-child').setAttribute('aria-label', 'Delete ' + name);
    card.dataset.name = name;
  });

  let busy = false;
  const exportAction = exportMix.onclick;
  exportMix.onclick = async (event) => {
    busy = true;
    try {
      await exportAction(event);
    } finally {
      busy = false;
      refresh();
    }
  };
  function refresh() {
    const duration = tape.duration();
    const count = tape.takes.length;
    const rate = engine.ctx?.sampleRate || 48000;
    // The offline renderer adds a 150 ms tail to the mix. Stereo float WAVs
    // have a 12-byte fact chunk in addition to the normal 44-byte PCM header.
    const frames = Math.ceil((duration + 0.15) * rate);
    const bytes = (frames * 2 * tape.exportFormat) / 8 + (tape.exportFormat === 32 ? 56 : 44);
    const tooLong = duration > 720;
    const warning = tooLong ? 'Trim the mix to 12 minutes' : count && !duration ? 'All takes muted' : '';
    status.classList.toggle('warn', !!warning);
    setText(status, warning || (duration ? (frames / rate).toFixed(2) + ' s · ' + megabytes(bytes) : ''));
    status.title = 'Stereo mix length including a 150 ms tail and approximate file size';
    exportMix.disabled = busy || !duration || tooLong;
    for (let i = 0; i < slots.children.length; i++) {
      slots.children[i].classList.toggle('filled', i < count);
      slots.children[i].classList.toggle('recording', i === count && tape.recording);
    }
  }
  tape.addEventListener('change', () => {
    renderCards();
    refresh();
  });
  tape.addEventListener('edit', refresh);
  renderCards();
  refresh();
}

function setupMeters() {
  const line = $('.meter-line');
  const meters = [$('#out-meter'), $('#mic-meter')];
  line.replaceChildren();
  const channels = meters.map((meter, i) => {
    const name = i ? 'Voice' : 'Output';
    const row = document.createElement('div');
    row.className = 'deck-meter';
    row.innerHTML = `<span>${name}</span><div aria-hidden="true"><i></i><b></b></div><span aria-hidden="true" title="Peak level, held for 650 ms">−∞ dBFS</span>`;
    meter.classList.add('sr-only');
    meter.setAttribute('aria-label', name + ' peak');
    row.append(meter);
    line.append(row);
    return {
      meter,
      bar: row.querySelector('i'),
      pin: row.querySelector('b'),
      text: row.querySelector('span:last-of-type'),
      peak: -Infinity,
      hold: 0
    };
  });
  line.insertAdjacentHTML(
    'afterbegin',
    `<div class="deck-scale" aria-hidden="true">
    <span>−60</span><span>−48</span><span>−36</span><span>−24</span><span>−12</span><span>0</span>
  </div>`
  );
  const fraction = (level) => Math.max(0, Math.min(1, 1 + level / 60));
  let last = 0;
  return (now, running) => {
    const interval = now - last;
    if (running && interval < 50) return;
    last = now;
    for (const ch of channels) {
      const level = running ? db(ch.meter.value) : -Infinity;
      if (level >= ch.peak || !running) {
        ch.peak = level;
        ch.hold = now + 650;
      } else if (now > ch.hold) {
        ch.peak = Math.max(level, ch.peak - 0.04 * interval);
      }
      ch.bar.style.transform = 'scaleX(' + (1 - fraction(level)) + ')';
      ch.pin.style.left = fraction(ch.peak) * 100 + '%';
      ch.pin.hidden = ch.peak < -60;
      const value = decibels(Math.max(level, ch.peak > -60 ? ch.peak : -Infinity)) + ' dBFS';
      setText(ch.text, value);
      ch.meter.setAttribute('aria-valuetext', decibels(level) + ' dBFS');
    }
  };
}

function scopePainter(canvas) {
  canvas.width = 960;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  function trace(data, color) {
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    if (!data) ctx.lineTo(width, height / 2);
    else
      for (let i = 0; i < data.length; i++) {
        ctx.lineTo((i * width) / (data.length - 1), height * (0.5 - 0.46 * data[i]));
      }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  return (output, voice) => {
    ctx.clearRect(0, 0, width, height);
    trace(output, output ? '#ffab60' : '#bd8152');
    if (voice) trace(voice, '#73dfc9');
  };
}

function reelPainter(canvas, tape, engine) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  canvas.width = 960;
  canvas.height = 396;
  const ctx = canvas.getContext('2d');
  ctx.scale(3, 3);
  const tau = 2 * Math.PI;
  const steel = ctx.createLinearGradient(0, 5, 0, 103);
  ['#8c9ba8', '#d1d9df', '#7f909f', '#5b6876', '#b1bdc7'].forEach((color, i) => steel.addColorStop(i / 4, color));
  function circle(x, y, r, fill, stroke) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function reel(x, angle, pack) {
    ctx.save();
    ctx.translate(x, 56);
    circle(0, 2, 53, '#06090d');
    circle(0, 0, 52, '#0f161f', '#607080');
    circle(0, 0, pack, '#44322b', '#80523b');
    for (let r = 25; r < pack; r += 3) circle(0, 0, r, 'transparent', '#2f231f');
    circle(0, 0, 23, '#242c34', '#0c1219');
    // Three cutouts reveal the actual amount of tape on each side. The
    // reflection stays fixed to the light as the plate rotates beneath it.
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, tau);
    for (let i = 0; i < 3; i++) {
      const a = angle + (i * tau) / 3;
      const p = (r, delta) => [r * Math.cos(a + delta), r * Math.sin(a + delta)];
      ctx.moveTo(...p(40, -0.65));
      ctx.quadraticCurveTo(...p(44, -0.68), ...p(44, -0.57));
      ctx.arc(0, 0, 44, a - 0.57, a + 0.57);
      ctx.quadraticCurveTo(...p(44, 0.68), ...p(40, 0.65));
      ctx.lineTo(...p(22, 0.51));
      ctx.quadraticCurveTo(...p(19, 0.46), ...p(19, 0.32));
      ctx.arc(0, 0, 19, a + 0.32, a - 0.32, true);
      ctx.quadraticCurveTo(...p(19, -0.46), ...p(22, -0.51));
      ctx.closePath();
    }
    // Canvas gradients are local to the active transform.
    ctx.translate(0, -56);
    ctx.fillStyle = steel;
    ctx.fill('evenodd');
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = '#f8fbfd77';
    ctx.stroke();
    ctx.translate(0, 56);
    circle(0, 0, 48, 'transparent', '#26374655');
    circle(0, 0, 15, '#374451', '#d3dce3');
    circle(0, 0, 10, '#101821', '#657482');
    ctx.rotate(angle);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(tau / 3);
      circle(-32, 0, 2.8, '#34414c', '#aebbc6');
      circle(-32, 0, 1, '#10161a');
      ctx.fillStyle = '#80919d';
      ctx.fillRect(-8, -1.5, 4, 3);
    }
    ctx.fillStyle = '#ff963f';
    ctx.fillRect(-50, -1.6, 11, 3.2);
    circle(0, 0, 5, '#b6c1cc', '#eef2f2');
    ctx.restore();
  }
  const angles = [0.14, -0.25];
  let previous = 0,
    moving = false,
    rendered = false;
  let length = tape.duration();
  const sync = () => {
    length = tape.duration();
  };
  tape.addEventListener('change', sync);
  tape.addEventListener('edit', sync);
  return (now) => {
    const active = (tape.recording || tape.playing) && !reduceMotion.matches;
    if (rendered && !active && !moving) return;
    const dt = moving && active ? Math.min(0.1, (now - previous) / 1000) : 0;
    previous = now;
    moving = active;
    rendered = true;
    const position = tape.recording
      ? (engine.ctx.currentTime - tape.recordStart) / 180
      : tape.playing
        ? tape.position / (length || 1)
        : 0;
    let progress = active ? Math.min(1, Math.max(0, position)) : 0;
    const reverse = !tape.recording && tape.reverse;
    if (reverse) progress = 1 - progress;
    ctx.clearRect(0, 0, 320, 132);
    ctx.lineWidth = 1;
    const packs = [1 - progress, progress].map((t) => Math.sqrt(24 ** 2 + t * (44 ** 2 - 24 ** 2)));
    ctx.beginPath();
    ctx.moveTo(77 - packs[0], 56);
    ctx.lineTo(21, 109);
    ctx.quadraticCurveTo(21, 116, 28, 116);
    ctx.lineTo(106, 125);
    ctx.lineTo(214, 125);
    ctx.lineTo(292, 116);
    ctx.quadraticCurveTo(299, 116, 299, 109);
    ctx.lineTo(243 + packs[1], 56);
    ctx.strokeStyle = '#ec8b41';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const [x, y] of [
      [28, 109],
      [106, 118],
      [214, 118],
      [292, 109]
    ]) {
      circle(x, y, 6.4, '#3b4652', '#7c8896');
      circle(x, y, 2.5, '#bbc5cd');
    }
    ctx.fillStyle = '#4c5b69';
    ctx.fillRect(132, 108, 56, 16);
    for (const x of [136, 153, 170]) {
      ctx.fillStyle = steel;
      ctx.fillRect(x, 111, 14, 12);
      ctx.fillStyle = '#15202a';
      ctx.fillRect(x + 5, 111, 4, 12);
    }
    for (let i = 0; i < 2; i++) {
      angles[i] += (dt * (reverse ? 1 : -1) * (tape.recording ? 1 : tape.speed) * 54) / packs[i];
      reel(i ? 243 : 77, angles[i], packs[i]);
    }
  };
}

export function setupDeckUI({ engine, tape }) {
  const deck = $('#tape');
  deck.querySelector('.eyebrow').remove();
  deck.querySelector('h2').textContent = 'Tape deck';
  deck.querySelector('h2').insertAdjacentHTML('afterend', '<span>8 takes · 3 minutes each</span>');
  $('#tape-time').setAttribute('aria-live', 'off');
  $('#tape-status').setAttribute('role', 'status');
  deck.querySelector('.scope-heading').innerHTML =
    '<h3>Live signal</h3><span class="scope-key">Output <i>Voice</i></span>';
  setupSession(tape);
  setupColor(tape);
  setupTakes(engine, tape);
  const meters = setupMeters();
  const reels = reelPainter($('#reels'), tape, engine);
  const scope = scopePainter($('#scope'));
  let visible = true;
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
  }).observe(deck.querySelector('.tape-surface'));
  meters(0, false);
  reels(0);
  scope();
  return (now, running, output, voice) => {
    meters(now, running);
    if (!visible && running) return;
    reels(now);
    scope(running ? output : null, running && engine.micStream ? voice : null);
  };
}
