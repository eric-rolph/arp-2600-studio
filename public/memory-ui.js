/* The shared library owns collection, storage, loading and preview audio.
 * Keep ARP-specific presentation and navigation on the dialog it creates. */
export function setupMemoryUI({ entries, getSaved }) {
  const dialog = document.getElementById('patch-library');
  const find = (selector) => dialog.querySelector(selector);
  const action = (name) => find('[data-action="' + name + '"]');
  const search = find('#library-search');
  const results = find('#library-results');
  const chosen = () => results.querySelector('[aria-pressed="true"]');
  const filters = find('.library-filters');
  const scope = find('#library-scope');
  const family = find('#library-family');
  const status = find('#library-status');
  const detail = find('.library-detail');
  const actions = detail.querySelector('.library-actions');
  const preview = action('preview');
  const stop = action('stop');
  const save = find('#library-save');
  const factory = new Map(entries.map((e) => [e.id, e.patch]));
  const reset = document.createElement('button');
  reset.id = 'memory-reset';
  reset.textContent = 'Reset filters';
  filters.append(reset);
  reset.addEventListener('click', () => {
    for (const field of filters.querySelectorAll('select')) field.selectedIndex = 0;
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    search.focus();
  });

  find('.library-header small').remove();
  find('#library-title').after(find('#library-count'));
  action('close').insertAdjacentHTML(
    'beforebegin',
    `
    <div class="memory-keys" aria-label="Patch list shortcuts">
      <span><kbd>/</kbd> Search</span><span><kbd>↑</kbd><kbd>↓</kbd> Browse</span>
      <span><kbd>Space</kbd> Preview</span><span><kbd>Enter</kbd> Load</span>
    </div>`
  );
  search.placeholder = 'Name, sound or technique';
  search.setAttribute('aria-controls', 'library-results');
  find('#library-name').setAttribute('aria-live', 'polite');
  find('.library-bank span').textContent = 'Banks include settings and phrases. Export audio takes separately.';
  const endEdit = () => {
    find('#library-save summary').textContent = 'Save current patch with notes';
  };
  endEdit();
  action('edit').addEventListener('click', () => {
    find('#library-save summary').textContent = 'Edit saved patch';
  });
  action('new').addEventListener('click', endEdit);

  // Keep the transport in one place when the patch description changes.
  find('#library-name').after(actions);
  actions.after(status);
  stop.textContent = 'Stop';
  stop.setAttribute('aria-label', 'Stop preview');
  stop.hidden = true;
  preview.insertAdjacentHTML(
    'afterbegin',
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 4v16l13-8Z"/></svg>'
  );
  stop.insertAdjacentHTML(
    'afterbegin',
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5h14v14H5z"/></svg>'
  );
  const plot = document.createElement('figure');
  plot.className = 'memory-envelope';
  plot.innerHTML = `
    <figcaption>ADSR envelope</figcaption>
    <svg viewBox="0 0 400 66" preserveAspectRatio="none" aria-hidden="true">
      <path class="memory-grid" d="M0 4H400 M0 18H400 M0 32H400 M0 46H400 M0 60H400
        M2 0V64 M68 0V64 M134 0V64 M200 0V64 M266 0V64 M332 0V64 M398 0V64"/>
      <path class="memory-trace" vector-effect="non-scaling-stroke"/>
    </svg>
    <dl><div><dt>Attack</dt><dd></dd></div><div><dt>Decay</dt><dd></dd></div>
      <div><dt>Sustain</dt><dd></dd></div><div><dt>Release</dt><dd></dd></div></dl>`;
  status.after(plot);
  find('#library-tags').after(find('.library-footnote'));

  const syncPreview = () => {
    const playing = /^(Rendering preview|Previewing )/.test(status.textContent);
    if (playing === !stop.hidden) return;
    const transferFocus = document.activeElement === (playing ? preview : stop);
    stop.hidden = !playing;
    preview.hidden = playing;
    if (transferFocus) (playing ? stop : preview).focus({ preventScroll: true });
  };
  // Show bank operations and form feedback beside the control that initiated
  // them, including when these controls are below the fold on phones.
  const feedback = (target, anchor) =>
    target.addEventListener(
      'click',
      () => {
        if (!stop.hidden && (target !== action('favorite') || scope.value === 'favorites')) stop.click();
        anchor.after(status);
      },
      true
    );
  feedback(action('export'), find('.library-bank'));
  feedback(action('import'), find('.library-bank'));
  feedback(action('delete'), actions);
  feedback(action('favorite'), actions);
  feedback(preview, actions);
  new MutationObserver(syncPreview).observe(status, { childList: true });
  dialog.addEventListener('close', () => {
    status.textContent = '';
    dialog.scrollTop = 0;
  });

  // The bank module replaces all result buttons after every change. Keep a
  // single tab stop, and reselect a visible row when changing pages.
  function update() {
    if (!dialog.open) return;
    const singleInstrument = family.options.length <= 2 && !family.value;
    family.parentElement.hidden = singleInstrument;
    filters.classList.toggle('memory-single', singleInstrument);
    const filtered =
      search.value.trim() || find('#library-category').value || family.value || find('#library-mode').value;
    reset.disabled = !filtered && scope.value === 'all' && !search.value;
    if (status.parentElement === save && status.textContent.startsWith('Saved ')) {
      // Saving resets the collection but may leave us viewing an earlier
      // page. Find the new row before applying normal page selection.
      while (!chosen() && !action('next').disabled) action('next').click();
      actions.after(status);
      endEdit();
      save.open = false;
      chosen()?.focus();
    }
    const selected = chosen();
    if (results.firstElementChild && !selected) {
      results.firstElementChild.click();
      return;
    }
    let number = (Number(find('#library-page').textContent.match(/\d+/)?.[0]) - 1) * 24;
    for (const button of results.children) {
      button.tabIndex = button === selected ? 0 : -1;
      button.dataset.slot = String(++number).padStart(2, '0');
    }
    const id = selected?.dataset.entry;
    const patch = id?.startsWith('user:') ? getSaved()[id.slice(5)] : factory.get(id);
    plot.hidden = !patch;
    if (patch) drawEnvelope(plot, patch.params);
    detail.querySelector('details').hidden = !selected;
    dialog.classList.toggle('memory-empty', !selected);
    if (!selected) {
      const help =
        !filtered && scope.value === 'saved'
          ? 'Save your current patch below or import a bank to start this collection.'
          : !filtered && scope.value === 'favorites'
            ? 'Choose All patches and mark a sound as a favorite to find it here.'
            : 'Try a shorter search or reset the filters to see all patches.';
      find('#library-description').textContent = help;
    }
    if (selected) {
      const bounds = results.getBoundingClientRect();
      const row = selected.getBoundingClientRect();
      if (row.top < bounds.top) results.scrollTop += row.top - bounds.top;
      if (row.bottom > bounds.bottom) results.scrollTop += row.bottom - bounds.bottom;
    }
  }
  new MutationObserver(update).observe(results, { childList: true });

  function select(button) {
    if (!button) return;
    if (button !== chosen()) button.click();
    chosen()?.focus({ preventScroll: true });
  }
  results.addEventListener('click', (event) => {
    if (event.isTrusted && event.target.closest('.library-result')) chosen()?.focus({ preventScroll: true });
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    const key = event.key;
    const row = event.target.closest('.library-result');
    if (key === '/' && !event.target.matches('input,textarea,select')) {
      event.preventDefault();
      search.focus();
      search.select();
      return;
    }
    if (!row && event.target !== search) return;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      const forward = key === 'ArrowDown';
      if (!row) return select(chosen());
      const adjacent = forward ? row.nextElementSibling : row.previousElementSibling;
      if (adjacent) return select(adjacent);
      const page = action(forward ? 'next' : 'previous');
      if (page.disabled) return;
      page.click();
      select(forward ? results.firstElementChild : results.lastElementChild);
    } else if (key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      if (row) action('load').click();
      else select(chosen());
    } else if (key === ' ' && row) {
      event.preventDefault();
      if (!event.repeat) (stop.hidden ? preview : stop).click();
    }
  });
  find('#library-form').addEventListener(
    'submit',
    () => {
      if (!stop.hidden) stop.click();
      save.querySelector('summary').after(status);
    },
    true
  );
}

function drawEnvelope(plot, { attack, decay, sustain, release }) {
  const seconds = (value) => (value < 1 ? Math.round(value * 1000) + ' ms' : Number(value.toFixed(2)) + ' s');
  const labels = [seconds(attack), seconds(decay), Math.round(sustain * 100) + '%', seconds(release)];
  plot.querySelectorAll('dd').forEach((node, i) => {
    node.textContent = labels[i];
  });
  plot.querySelector('.memory-trace').setAttribute('d', envelopePath({ attack, decay, sustain, release }));
}

export function envelopePath({ attack, decay, sustain, release }, duration) {
  // One illustrative half-second hold. Follow the synth's linear attack
  // and exponential decay/release, keeping the timeline proportional.
  const hold = 0.5;
  const scale = 396 / (duration ?? attack + decay + hold + release);
  const at = (time, level) => (2 + time * scale).toFixed(2) + ' ' + (60 - level * 56).toFixed(2);
  let path = 'M2 60 L' + at(attack, 1);
  for (let i = 1; i <= 32; i++) {
    path += ' L' + at(attack + (decay * i) / 32, sustain + (1 - sustain) * Math.exp((-5 * i) / 32));
  }
  const off = attack + decay + hold;
  path += ' L' + at(off, sustain);
  for (let i = 1; i <= 32; i++) path += ' L' + at(off + (release * i) / 32, sustain * Math.exp((-5 * i) / 32));
  return path;
}
