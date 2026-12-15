import { locateClip } from './parts.js';

const $ = (selector) => document.querySelector(selector);
const pitchName = (note) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][note % 12] + (Math.floor(note / 12) - 1);
const position = (beat) => 'Bar ' + (Math.floor(beat / 4) + 1) + ' · Beat ' + (1 + (beat % 4));
const symbols = {
  play: 'M5 3v18l15-9z',
  stop: 'M4 4h16v16H4z',
  record: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  next: 'M4 5l10 7-10 7zM17 5h3v14h-3z',
  pencil: 'M4 16L16 4l4 4L8 20H4zM13 7l4 4',
  roll: 'M3 4h18v16H3zM9 14v6m6-6v6M7 4v10h3V4m4 0v10h3V4',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  up: 'M12 15V3M7 8l5-5 5 5M4 16v4h16v-4'
};
function icon(target, name) {
  $(target).insertAdjacentHTML(
    'afterbegin',
    '<svg class="icon sq-' +
      name +
      '" aria-hidden="true" viewBox="0 0 24 24"><path d="' +
      symbols[name] +
      '"/></svg>'
  );
}

function setupTransportRail() {
  const heading = $('#studio-transport h2');
  heading.textContent = 'Sequencer';
  $('#transport-stop').after($('#transport-position'));
  $('#transport-tempo').after(' BPM');
  $('#clock-status').textContent = 'Play together runs the active part or shared phrase with the selected tape.';
  $('#instrument-parts > p').textContent = 'Choose ARP 2600 to arrange clips in a chain or assign a MIDI channel.';
  const memory = $('#performance-memory');
  memory.querySelector('.eyebrow').remove();
  const tip = memory.querySelector('.performance-help');
  tip.textContent =
    'Record replaces the loop after the count-in. Overdub adds a pass. The metronome stays out of the recording.';
  memory.querySelector('.performance-editor p').textContent =
    'Beat 0 starts the first bar. MIDI 60 is C4. Velocity ranges from 0.01 to 1.';
  const preview = memory.querySelector('.performance-preview');
  preview.insertAdjacentHTML(
    'beforeend',
    '<div class="sq-empty" id="sq-empty-phrase">Record a loop or draw notes in the piano roll</div>'
  );
  $('#performance-summary').insertAdjacentHTML(
    'afterend',
    '<a class="sq-edit" href="#clip-editor">Open piano roll</a>'
  );
  for (const [key, name] of Object.entries({
    '#transport-play': 'play',
    '#transport-stop': 'stop',
    '#transport-continue': 'next',
    '#performance-play': 'play',
    '#performance-stop': 'stop',
    '#performance-record': 'record',
    '.sq-edit': 'roll',
    '#midi-import-button': 'down',
    '#midi-export-button': 'up'
  }))
    icon(key, name);
}

// The shared studio paints these three canvases directly. Map its existing
// pitch shading, note highlights and curve points to the 2600 panel palette.
function setupTimelineColors() {
  $('#arrange').insertAdjacentHTML(
    'beforeend',
    `
    <svg class="sq-filters" width="0" height="0" aria-hidden="true"><defs>
      <filter id="sq-notes" color-interpolation-filters="sRGB">
        <feColorMatrix values="1.4 -.22 0 0 -.014  .11 .86 0 0 -.024  -.60 .30 1.05 0 .047  0 0 0 1 0"/>
      </filter>
      <filter id="sq-curve" color-interpolation-filters="sRGB">
        <feColorMatrix values="1.72 -.43 -.54 0 .028  -.60 1.22 .40 0 -.062  -1.1 .65 1.55 0 -.02  0 0 0 1 0"/>
      </filter>
    </defs></svg>`
  );
}

function buildEditor() {
  const editor = $('#clip-editor'),
    heading = editor.querySelector('h2');
  const tools = $('#roll-down').parentElement;
  tools.classList.add('sq-tools');
  const help = tools.nextElementSibling;
  help.textContent =
    'Double-click to add. Drag to move or drag the right edge to resize. Arrow keys move a selected note. Shift + left or right changes its length.';
  $('#curve-editor').nextElementSibling.textContent =
    'Double-click to add a point. Drag to adjust it or right-click to remove it. Use the table for exact values.';
  heading.insertAdjacentHTML(
    'afterend',
    `
    <div class="sq-editor-head">
      <span id="sq-clip-name"></span>
      <button id="sq-listen">Play loop</button>
      <button id="sq-stop" disabled>Stop</button>
      <output id="sq-position" aria-live="off">STOPPED</output>
    </div>`
  );
  const header = $('.sq-editor-head');
  header.prepend(heading);
  const files = $('#midi-import-button').parentElement;
  const narrow = matchMedia('(max-width:610px)');
  const placeFiles = () => {
    (narrow.matches ? editor : header).append(files);
  };
  narrow.addEventListener('change', placeFiles);
  placeFiles();
  icon('#sq-listen', 'play');
  icon('#sq-stop', 'stop');
  tools.insertAdjacentHTML(
    'afterbegin',
    `
    <button id="sq-draw" aria-pressed="false" title="Add a note with one click or tap">Draw</button>
    <label>Snap <select id="sq-grid"></select></label>`
  );
  icon('#sq-draw', 'pencil');
  for (const option of $('#performance-grid').options) $('#sq-grid').add(option.cloneNode(true));
  $('#roll-delete').insertAdjacentHTML(
    'beforebegin',
    `
    <span class="sq-transpose">Transpose
      <button id="sq-lower" aria-label="−1 semitone, transpose all notes down" title="Transpose all notes down one semitone">−1</button>
      <button id="sq-raise" aria-label="+1 semitone, transpose all notes up" title="Transpose all notes up one semitone">+1</button>
    </span>`
  );
  $('#roll-start').title = 'Beat 0 is the beginning of bar 1';
  $('#roll-up').title = 'View one octave higher';
  $('#roll-down').title = 'View one octave lower';
  const octaves = document.createElement('span');
  octaves.className = 'sq-octaves';
  $('#roll-up').after(octaves);
  octaves.append($('#roll-down'), $('#roll-up'));

  const roll = $('#note-editor'),
    curve = $('#curve-editor');
  roll.insertAdjacentHTML(
    'beforebegin',
    `
    <div class="sq-roll-head">
      <h3>Piano roll</h3>
      <button id="sq-find" hidden>Show first note</button>
      <output id="sq-note-value" aria-live="off"></output>
    </div>
    <div class="sq-plot sq-roll">
      <div class="sq-meter">4/4</div>
      <div id="sq-ruler" aria-hidden="true"></div>
      <div id="sq-pitches" aria-hidden="true"></div>
      <div class="sq-plot-area">
        <div class="sq-empty" id="sq-empty-notes">Double-click the grid to add your first note</div>
        <div id="sq-cursor" hidden></div><div class="sq-playhead" hidden></div>
      </div>
    </div>`
  );
  $('.sq-roll .sq-plot-area').prepend(roll);
  $('.sq-plot.sq-roll').after(help);
  const automation = $('#curve-control').closest('.inline');
  automation.classList.add('sq-lane');
  automation.insertAdjacentHTML('beforeend', '<output id="sq-lane-value" aria-live="off"></output>');
  curve.insertAdjacentHTML(
    'beforebegin',
    `
    <div class="sq-plot sq-automation">
      <div id="sq-axis" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="sq-plot-area">
        <div class="sq-empty" id="sq-empty-lane">Double-click to draw automation</div>
        <div class="sq-playhead" hidden></div>
      </div>
    </div>`
  );
  $('.sq-automation .sq-plot-area').prepend(curve);
  for (const option of $('#curve-control').options) {
    const input = $('[data-param="' + option.value + '"]');
    const module = input?.closest('.module')?.getAttribute('aria-label');
    const label = input?.closest('.fader')?.querySelector('span')?.textContent;
    if (module && label) option.textContent = label + ' · ' + module;
  }
}

export function setupSequencerUI({ engine, performanceUI, status, controls }) {
  setupTransportRail();
  setupTimelineColors();
  buildEditor();

  const editor = $('#clip-editor'),
    roll = $('#note-editor'),
    curve = $('#curve-editor');
  const ruler = $('#sq-ruler'),
    pitches = $('#sq-pitches'),
    cursor = $('#sq-cursor');
  const phraseGrid = $('#performance-grid'),
    grid = $('#sq-grid');
  const view = $('#roll-span'),
    offset = $('#roll-start'),
    control = $('#curve-control');
  const state = () => engine.state.performance;
  const total = () => state().bars * 4;
  const span = () => Number(view.value) || total();
  const start = () => Number(offset.value) || 0;
  const writing = () => $('#sq-draw').getAttribute('aria-pressed') === 'true';
  const busy = () => !!performanceUI.mode || engine.transport.running;
  // Keep the labels beside the two-octave window in the shared piano roll.
  let lower = 48;
  function checkWindow() {
    const notes = state().notes;
    const visible = notes.some(
      (n) => n.note >= lower && n.note < lower + 24 && n.at < start() + span() && n.at + n.length > start()
    );
    $('#sq-find').hidden = !notes.length || visible;
  }
  $('#sq-find').onclick = () => {
    const first = state().notes[0];
    if (!first) return;
    offset.value = Math.floor(first.at);
    offset.dispatchEvent(new Event('change'));
    const down = $('#roll-down'),
      up = $('#roll-up');
    while (first.note < lower && !down.disabled) down.click();
    while (first.note >= lower + 24 && !up.disabled) up.click();
  };
  function labelKeys() {
    pitches.replaceChildren();
    for (let n = lower + 23; n >= lower; n--) {
      const key = document.createElement('span');
      key.textContent = pitchName(n);
      key.className = n % 12 === 0 ? 'sq-c' : key.textContent.includes('♯') ? 'sq-black' : '';
      pitches.append(key);
    }
    $('#roll-down').disabled = lower === 0;
    $('#roll-up').disabled = lower === 104;
    $('#sq-note-value').textContent = pitchName(lower) + ' – ' + pitchName(lower + 23);
    checkWindow();
  }
  $('#roll-down').addEventListener('click', () => {
    lower = Math.max(0, lower - 12);
    labelKeys();
  });
  $('#roll-up').addEventListener('click', () => {
    lower = Math.min(104, lower + 12);
    labelKeys();
  });
  labelKeys();

  function labelTime() {
    const width = span();
    ruler.replaceChildren();
    for (let i = 0; i < width; i++) {
      const tick = document.createElement('span'),
        beat = start() + i;
      tick.textContent = 1 + Math.floor(beat / 4) + '.' + (1 + (beat % 4));
      if (beat % 4 === 0) tick.className = 'sq-bar';
      ruler.append(tick);
    }
    ruler.classList.toggle('sq-coarse', ruler.clientWidth / width < 34);
    editor.style.setProperty('--sq-beat', 100 / width + '%');
    editor.style.setProperty('--sq-start', (-(start() % 4) * 100) / width + '%');
    editor.style.setProperty('--sq-unit', (100 * Number(grid.value)) / width + '%');
    checkWindow();
  }
  function syncRange() {
    for (const option of view.options) option.disabled = Number(option.value) > total();
    if (Number(view.value) > total()) {
      view.value = '0';
      view.dispatchEvent(new Event('change'));
    }
    const limit = total() - span();
    offset.max = limit;
    offset.disabled = !limit;
    const value = Math.max(0, Math.min(limit, Math.round(start())));
    if (value !== start()) {
      offset.value = value;
      offset.dispatchEvent(new Event('change'));
    }
    labelTime();
  }
  grid.value = phraseGrid.value;
  grid.onchange = () => {
    phraseGrid.value = grid.value;
    labelTime();
  };
  phraseGrid.addEventListener('change', () => {
    grid.value = phraseGrid.value;
    labelTime();
  });
  view.addEventListener('change', syncRange);
  offset.addEventListener('change', syncRange);
  new ResizeObserver(labelTime).observe(roll);

  function laneValue(t) {
    const c = controls[control.value];
    const v = c.log ? c.min * (c.max / c.min) ** t : c.min + (c.max - c.min) * t;
    if (!c.unit) return +(v * 100).toFixed(1) + '%';
    if (c.unit === 'Hz' && v >= 1000) return +(v / 1000).toFixed(2) + 'k';
    if (c.unit === 's' && v < 1) return +(v * 1000).toFixed(1) + 'ms';
    return +v.toFixed(2) + c.unit;
  }
  function labelLane() {
    const points = state().lanes[control.value] || [];
    const labels = $('#sq-axis').children;
    for (let i = 0; i < 3; i++) labels[i].textContent = laneValue(1 - i / 2);
    $('#sq-empty-lane').hidden = points.length > 0;
    $('#sq-lane-value').textContent = points.length + (points.length === 1 ? ' point' : ' points');
    $('#curve-add').disabled = busy() || points.length > 0;
  }
  control.addEventListener('change', labelLane);

  // The overlay shares the editor's origin and quantization grid. Never
  // intercept its pointer capture, drag-to-resize or keyboard commands.
  // On a partly visible roll, implicit focus can scroll the page between
  // pointerdown and click and land a tap several semitones from its target.
  for (const canvas of [roll, curve]) {
    canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }), true);
  }
  function inspect(e) {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const unit = Number(grid.value),
      beat = start() + ((e.clientX - left) / width) * span();
    const at = Math.max(
      0,
      Math.min(total() - (e.currentTarget === roll ? unit : 0), Math.round(beat / unit) * unit)
    );
    if (e.currentTarget === roll) {
      const row = Math.min(23, Math.max(0, Math.floor(((e.clientY - top) / height) * 24)));
      const pitch = lower + 23 - row;
      $('#sq-note-value').textContent = pitchName(pitch) + ' · ' + position(at);
      cursor.hidden = busy();
      cursor.style.left = ((at - start()) / span()) * 100 + '%';
      cursor.style.top = (row / 24) * 100 + '%';
      for (let i = 0; i < 24; i++) pitches.children[i].classList.toggle('sq-hover', i === row);
    } else {
      const value = Math.max(0, Math.min(1, 1 - (e.clientY - top - 8) / (height - 16)));
      $('#sq-lane-value').textContent = laneValue(value) + ' · ' + position(at);
    }
  }
  roll.addEventListener('pointermove', inspect);
  curve.addEventListener('pointermove', inspect);
  roll.addEventListener('pointerleave', () => {
    cursor.hidden = true;
    pitches.querySelector('.sq-hover')?.classList.remove('sq-hover');
    $('#sq-note-value').textContent = pitchName(lower) + ' – ' + pitchName(lower + 23);
  });
  curve.addEventListener('pointerleave', labelLane);

  $('#sq-draw').onclick = () => {
    $('#sq-draw').setAttribute('aria-pressed', String(!writing()));
    $('#sq-empty-notes').textContent = writing()
      ? 'Click or tap the grid to add a note'
      : 'Double-click the grid to add your first note';
  };
  let press;
  roll.addEventListener('pointerdown', (e) => {
    const r = roll.getBoundingClientRect();
    const time = start() + ((e.clientX - r.left) / r.width) * span();
    const note = lower + 23 - Math.floor(((e.clientY - r.top) / r.height) * 24);
    const snapped = Math.min(total() - Number(grid.value), Math.round(time / grid.value) * grid.value);
    const overNote = state().notes.some(
      (n) => n.note === note && (n.at === snapped || (time >= n.at && time < n.at + n.length))
    );
    press = writing() && !overNote && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  });
  roll.addEventListener('click', (e) => {
    if (!press || !writing() || busy() || e.detail > 1 || Math.hypot(press.x - e.clientX, press.y - e.clientY) > 5)
      return;
    press = null;
    if (state().notes.length >= 512) return status('This loop holds up to 512 notes.', true);
    // Share the existing insert path, including validation, history and snapping.
    roll.ondblclick(e);
  });
  roll.addEventListener(
    'dblclick',
    (e) => {
      if (writing()) e.stopImmediatePropagation();
    },
    true
  );

  function transpose(semitones) {
    const notes = state().notes;
    if (busy() || !notes.length || notes.some((n) => n.note + semitones < 0 || n.note + semitones > 127)) return;
    engine.history.flush();
    for (const n of notes) n.note += semitones;
    engine.configure();
    performanceUI.render();
    engine.history.flush();
    status('Transposed the clip ' + (semitones > 0 ? 'up' : 'down') + ' one semitone.');
  }
  $('#sq-lower').onclick = () => transpose(-1);
  $('#sq-raise').onclick = () => transpose(1);
  $('#sq-listen').onclick = () => $('#performance-play').click();
  $('#sq-stop').onclick = () => $(performanceUI.mode ? '#performance-stop' : '#transport-stop').click();
  function syncActions() {
    const active = busy(),
      notes = state().notes;
    const empty = !notes.length && !Object.keys(state().lanes).length;
    $('#sq-listen').disabled = active || empty;
    $('#sq-stop').disabled = !active;
    $('#roll-delete').disabled = active || !notes.length;
    $('#curve-shape').disabled = $('#midi-import-button').disabled = active;
    $('#sq-lower').disabled = active || !notes.length || notes.some((n) => n.note === 0);
    $('#sq-raise').disabled = active || !notes.length || notes.some((n) => n.note === 127);
    grid.disabled = $('#sq-draw').disabled = active;
    $('#sq-empty-phrase').hidden = active || !empty;
    $('#sq-empty-notes').hidden = active || !!notes.length;
    if (!active) {
      $('#sq-position').textContent = 'STOPPED';
      for (const line of editor.querySelectorAll('.sq-playhead')) line.hidden = true;
    }
    labelLane();
  }
  const watch = new MutationObserver(syncActions);
  for (const el of [$('#performance-stop'), $('#transport-play')])
    watch.observe(el, { attributes: true, attributeFilter: ['disabled'] });

  const heads = editor.querySelectorAll('.sq-playhead');
  engine.addEventListener('meter', ({ detail }) => {
    if (!busy() || !detail.performance || !detail.transport) return;
    let beat = detail.performance.position;
    if (engine.transport.running) {
      beat = detail.transport.beat % total();
      const part = engine.state.parts.arp;
      if (part.enabled) {
        const playing = locateClip(part, detail.transport.beat);
        beat = engine.activePart && part.active === playing.clip.id ? playing.beat : -1;
      } else if (engine.activePart) beat = -1;
    }
    const x = (beat - start()) / span();
    for (const line of heads) {
      line.hidden = x < 0 || x >= 1;
      if (!line.hidden) line.style.left = x * 100 + '%';
    }
    const readout = $(performanceUI.mode ? '#performance-position' : '#transport-position').textContent;
    if ($('#sq-position').textContent !== readout) $('#sq-position').textContent = readout;
  });
  function refresh() {
    syncRange();
    syncActions();
    const part = engine.state.parts.arp;
    $('#sq-clip-name').textContent = engine.activePart
      ? part.clips.find((c) => c.id === part.active)?.name
      : 'Shared keyboard';
  }
  engine.addEventListener('patchchange', (event) => {
    if (!event.detail?.parameter) refresh();
  });
  refresh();
}
