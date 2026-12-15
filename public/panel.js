import { envelopePath } from './memory-ui.js';
import { cleanName, uniqueName, metadata } from './library-bank.js';

const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];

export function setupPatchSave({ getSaved, save }) {
  const dialog = $('#save-dialog'),
    field = $('#save-name'),
    notes = $('#save-notes'),
    result = $('#save-result');
  const nextName = () => uniqueName(cleanName(field.value), getSaved());
  function preview() {
    result.textContent = '';
    try {
      const name = nextName();
      if (name !== field.value.trim()) result.textContent = 'Name in use. Will save as “' + name + '”.';
    } catch (error) {
      if (field.value) result.textContent = error.message;
    }
  }
  field.oninput = preview;
  $('#save-patch').onclick = () => {
    const current = $('#preset').value;
    field.value = current.startsWith('user:') ? current.slice(5) : 'My patch';
    notes.value = current.startsWith('user:') ? getSaved()[field.value]?.library?.description || '' : '';
    preview();
    dialog.showModal();
    field.select();
  };
  dialog.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    try {
      const current = $('#preset').value;
      const original = current.startsWith('user:') ? getSaved()[current.slice(5)]?.library : {};
      save(nextName(), metadata({ ...original, description: notes.value.trim() }));
      dialog.close();
    } catch (error) {
      result.textContent = error.message;
    }
  };
}

function reveal(target) {
  for (let parent = target; parent; parent = parent.parentElement) {
    if (parent.matches('details')) parent.open = true;
  }
  if (target.matches('details')) target = target.querySelector('summary');
  if (!target.matches('button,input,select,summary,[tabindex]')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: target.matches('.module,details') ? 'start' : 'center', inline: 'nearest' });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    (target.closest('.fader,.jack-wrap,.module') || target).animate(
      [{ boxShadow: 'inset 0 0 0 2px #ff963f', backgroundColor: '#ff963f38' }, {}],
      { duration: 1400, easing: 'ease-in' }
    );
  }
}

function setupGuide() {
  const guide = $('#guide'),
    list = $('#guide-topics'),
    select = $('#guide-select');
  const pages = all('#guide-page section');
  function choose(index) {
    pages.forEach((page, i) => {
      page.hidden = i !== index;
      list.children[i].setAttribute('aria-pressed', String(i === index));
    });
    select.selectedIndex = index;
    $('#guide-page').scrollTop = 0;
  }
  pages.forEach((page, index) => {
    const button = document.createElement('button');
    button.textContent = page.querySelector('h3').textContent;
    button.onclick = () => choose(index);
    list.append(button);
    select.add(new Option(button.textContent));
  });
  select.onchange = () => choose(select.selectedIndex);
  $('#help').onclick = () => {
    choose(0);
    guide.showModal();
  };
  $('#about').onclick = () => {
    choose(pages.length - 1);
    guide.showModal();
  };
}

function setupFinder() {
  const dialog = $('#finder'),
    list = $('#matches'),
    field = $('#query');
  const locations = [];
  function add(name, category, go, terms = '') {
    locations.push({ name, category, go, text: (name + ' ' + category + ' ' + terms).toLowerCase() });
  }
  for (const item of all('.module')) {
    const name = item.getAttribute('aria-label'),
      short = item.querySelector('h2 b').textContent;
    add(name, short, () => reveal(item), item.querySelector('.sub').textContent);
  }
  for (const link of all('.rack-nav nav a')) add(link.textContent, 'Studio', () => link.click());
  for (const [name, selector, aliases] of [
    ['Keyboard & MIDI', '#hardware-midi-input', 'channel devices'],
    ['Microphone', '#hardware-mic-input', 'devices voice audio'],
    ['Audio output', '#hardware-output', 'devices headphones'],
    ['Calibration', '#calibration-panel', 'tuning measurement'],
    ['Signal path', '#route-source', 'routing patch cables'],
    ['Patch library', '#browse-library', 'patches presets'],
    ['Studio guide', '#help', 'help shortcuts']
  ]) {
    add(
      name,
      'Studio',
      () => {
        if (selector === '#route-source' && $('#routing').hidden) $('#show-normals').click();
        const target = $(selector);
        if (target.matches('button')) target.click();
        else reveal(target.disabled ? target.closest('details') : target);
      },
      aliases
    );
  }
  for (const [group, items] of Object.entries({
    Sequencer: {
      'transport-tempo': 'Tempo BPM',
      'performance-bars': 'Loop length',
      'performance-click': 'Metronome',
      'performance-overdub': 'Overdub',
      'performance-count': 'Count-in',
      'performance-record': 'Record loop',
      'midi-learn-panel': 'MIDI learn'
    },
    'Clip editor': {
      'sq-draw': 'Draw notes on piano roll',
      'curve-editor': 'Automation curve',
      'midi-import-button': 'Import MIDI'
    },
    Tape: {
      'tape-speed': 'Tape speed',
      saturation: 'Saturation',
      wow: 'Wow',
      flutter: 'Flutter',
      reverse: 'Reverse',
      loop: 'Loop',
      record: 'Record audio',
      'export-mix': 'Export WAV mix'
    },
    Session: {
      'save-session': 'Save session',
      'open-session-button': 'Open session',
      'recovery-save': 'Save recovery checkpoint'
    },
    Keyboard: {
      'vibrato-speed': 'Vibrato rate',
      vibrato: 'Vibrato depth',
      duo: 'Duophonic mode',
      glide: 'Portamento glide',
      'oct-up': 'Octave up',
      'oct-down': 'Octave down'
    }
  })) {
    for (const [id, label] of Object.entries(items)) {
      const target = document.getElementById(id);
      if (!target) continue;
      add(label, group, () => {
        if (group === 'Keyboard') {
          if ($('#keyboard-deck').hidden) $('#fold-keys').click();
          target.focus({ preventScroll: true });
        } else reveal(target.disabled ? target.parentElement : target);
      });
    }
  }
  for (const target of all('.module [data-param],.module [data-toggle],.module .jack')) {
    const item = target.closest('.module');
    const moduleName = item.getAttribute('aria-label'),
      short = item.querySelector('h2 b').textContent;
    const label =
      target.closest('.fader')?.querySelector('span').textContent ||
      target.getAttribute('aria-label') ||
      target.closest('label').textContent.trim();
    add(label, short, () => reveal(target), moduleName + ' ' + (target.dataset.param || ''));
  }
  let results = [],
    index = 0;
  function select(next) {
    if (!results.length) return;
    index = (next + results.length) % results.length;
    const item = list.children[index];
    list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    item.setAttribute('aria-selected', 'true');
    field.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({ block: 'nearest' });
  }
  function go(chosen) {
    if (!chosen) return;
    dialog.close();
    chosen.go();
  }
  function render() {
    const terms = field.value.trim().toLowerCase().split(/\s+/);
    results = locations.filter((item) => terms.every((term) => item.text.includes(term)));
    const rows = results.map((item, i) => {
      const row = document.createElement('div'),
        category = document.createElement('span');
      row.id = 'match-' + i;
      row.setAttribute('role', 'option');
      row.textContent = item.name;
      category.textContent = item.category;
      row.append(category);
      row.onclick = () => go(item);
      return row;
    });
    list.replaceChildren(...rows);
    $('#match-empty').hidden = results.length > 0;
    field.removeAttribute('aria-activedescendant');
    list.scrollTop = 0;
    select(0);
  }
  field.oninput = render;
  field.onkeydown = (e) => {
    if (e.isComposing) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) e.preventDefault();
    if (e.key === 'ArrowDown') select(index + 1);
    if (e.key === 'ArrowUp') select(index - 1);
    if (e.key === 'Enter') go(results[index]);
    if (e.key === 'Escape') dialog.close();
  };
  $('#find-module').onclick = $('#find').onclick = () => {
    field.value = '';
    dialog.showModal();
    render();
    field.focus();
  };
  window.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.target.matches('input:not([type=range]),textarea,select:not(#preset),[contenteditable]') ||
      $('dialog[open]')
    )
      return;
    if (event.key === '/' || event.key === '?') {
      event.preventDefault();
      $(event.key === '/' ? '#find' : '#help').click();
    }
  });
}

function setupHardwareLayout() {
  const devices = $('#hardware-panel');
  devices.querySelector('summary + p').textContent =
    'Choose a keyboard and channel. Activity includes messages received from other inputs. Set the MIDI clock source in Sequencer.';
  function column(title, first, last) {
    const area = document.createElement('section'),
      heading = document.createElement('h3');
    heading.textContent = title;
    area.append(heading);
    const range = document.createRange();
    range.setStartBefore(first);
    range.setEndAfter(last);
    area.append(range.extractContents());
    return area;
  }
  const group = document.createElement('div');
  group.className = 'device-grid';
  group.append(
    column('MIDI input', devices.querySelector('summary + p'), $('#hardware-midi-log')),
    column('Audio interface', $('#hardware-refresh').parentElement, $('#hardware-output-note'))
  );
  $('#hardware-export').before(group);
  const title = document.createElement('h3');
  title.textContent = 'Reference measurements';
  $('#calibration-nominal').closest('.editor-toolbar').before(title);
}

export function setupPanel(options) {
  for (const close of all('[data-close]')) close.onclick = () => close.closest('dialog').close();
  for (const dialog of all('#guide,#finder,#save-dialog,#parameter-dialog')) {
    dialog.addEventListener('click', (e) => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
  }
  setupGuide();
  setupHardwareLayout();
  setupFinder();
  setupSignalPath(options);
  setupIndicators(options);
}

function setupSignalPath({ engine, sourceNames, destNames, normal }) {
  const dest = $('#route-dest'),
    source = $('#route-source');
  const inputs = all('.jack.input');
  const links = new Map();
  for (const input of inputs) {
    const id = input.dataset.jack;
    const link = document.createElement('button');
    const output = document.createElement('span');
    link.append(destNames[id], output);
    link.onclick = () => reveal(input);
    links.set(id, output);
    $('#path-table div').append(link);
  }
  for (const [section, label] of [
    ['VCO', 'Oscillators'],
    ['VCF', 'Filter'],
    ['VCA', 'Amplifier'],
    ['OUT', 'Output'],
    ['ADSR', 'Envelopes'],
    ['PRE', 'Mic input'],
    ['RM', 'Ring'],
    ['NG', 'Noise'],
    ['S/H', 'S&H'],
    ['VP', 'Processor']
  ]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => reveal($('.module[data-section="' + section + '"]'));
    $('#flow').append(button);
  }
  function describe() {
    const id = dest.value,
      current = engine.routes[id];
    $('#route-source-note').textContent =
      destNames[id] +
      ' receives ' +
      sourceNames[current || normal[id]] +
      (current ? ' via cable.' : ' internally.');
    $('#connect-route').textContent = current ? 'Replace cable' : 'Patch cable';
    $('#connect-route').disabled = current === source.value;
  }
  function update() {
    describe();
    for (const input of inputs) {
      const id = input.dataset.jack,
        src = engine.routes[id];
      const link = links.get(id);
      link.textContent = '← ' + sourceNames[src || normal[id]];
      link.parentElement.classList.toggle('patched', !!src);
      input.title =
        destNames[id] + ' ← ' + sourceNames[src || normal[id]] + (src ? ' · Click to unplug' : ' · Internal');
      input.setAttribute('aria-description', input.title);
      const label = input.parentElement.querySelector('.normal-label');
      const jack = src && $('.jack.output[data-jack="' + src + '"]');
      if (!label.dataset.normal) label.dataset.normal = label.textContent;
      label.textContent = jack
        ? jack.parentElement.querySelector('.jack-label').textContent
        : label.dataset.normal;
    }
  }
  dest.onchange = source.onchange = describe;
  new MutationObserver(update).observe($('#cable-count'), { childList: true });
  update();
}

function setupIndicators({ engine, presets, defaults, getSaved }) {
  const note = $('#input-note'),
    edited = $('#edited'),
    preset = $('#preset');
  const pulses = [];
  for (const schematic of all('.wave-schematic')) {
    schematic.innerHTML =
      '<svg viewBox="0 0 60 22"><path d="M1 20L30 2V20L59 2V20"/></svg><svg viewBox="0 0 60 22"><path/></svg>';
    const width = schematic.closest('.module').querySelector('[data-param$="pw"]');
    pulses.push([width.dataset.param, schematic.querySelector('svg:last-child path')]);
  }
  const schematic = document.createElement('div');
  schematic.className = 'envelope-diagram';
  schematic.title = 'Envelope shapes with a half-second hold. Blue ADSR, dashed orange AR.';
  schematic.innerHTML =
    '<svg viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden="true"><path/><path/></svg>';
  $('.module[data-section=ADSR] .faders').after(schematic);
  const [adsr, ar] = schematic.querySelectorAll('path');
  let previousShapes = '';
  function renderShapes() {
    const p = engine.params;
    const key = [p.v1pw, p.v3pw, p.attack, p.decay, p.sustain, p.release, p.arAttack, p.arRelease].join(',');
    if (key === previousShapes) return;
    previousShapes = key;
    for (const [key, path] of pulses) {
      const high = 29 * p[key];
      path.setAttribute('d', 'M1 20V2h' + high + 'V20H30V2h' + high + 'V20H59');
    }
    const length = Math.max(p.attack + p.decay + p.release, p.arAttack + p.arRelease) + 0.5;
    adsr.setAttribute('d', envelopePath(p, length));
    ar.setAttribute('d', envelopePath({ attack: p.arAttack, decay: 0, sustain: 1, release: p.arRelease }, length));
  }
  function notes() {
    const last = [...engine.notes.values()].at(-1);
    note.hidden = !last;
    if (last) {
      const pitch =
        ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][last.note % 12] +
        (Math.floor(last.note / 12) - 1);
      note.textContent = pitch + ' · ' + Math.round(last.velocity * 127);
    }
  }
  engine.addEventListener('notes', notes);
  engine.addEventListener('panic', notes);
  let frame;
  function refresh() {
    frame = null;
    renderShapes();
    const id = preset.value,
      memory = presets[id] || getSaved()[id.slice(5)];
    const routes = memory?.routes || {};
    edited.hidden =
      !memory ||
      (Object.keys(defaults).every(
        (k) =>
          k === 'master' ||
          k === 'tempo' ||
          k === 'bend' ||
          k === 'mod' ||
          engine.params[k] === (memory.params[k] ?? defaults[k])
      ) &&
        Object.keys(routes).length === Object.keys(engine.routes).length &&
        Object.entries(routes).every(([key, value]) => engine.routes[key] === value));
  }
  const schedule = () => {
    frame ??= requestAnimationFrame(refresh);
  };
  new MutationObserver(schedule).observe($('#patch-number'), { childList: true });
  engine.addEventListener('patchchange', schedule);
  refresh();
}
