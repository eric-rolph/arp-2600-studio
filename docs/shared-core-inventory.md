# Shared Core Inventory

`eric-rolph/tonto-studio` and `eric-rolph/arp-2600-studio` share a common browser-studio runtime for MIDI, tape recording, sessions, crash recovery, calibration, patch libraries, performance sequencing, and patchbay interaction.

## Byte-Identical Core Modules (25 files)

Every file below is byte-for-byte identical (LF-normalized) across both repositories and is pinned by SHA-256 in [`scripts/shared-manifest.json`](../scripts/shared-manifest.json), verified automatically on every `npm run check` and in Cloud CI (`.github/workflows/ci.yml`).

### Tape, Recording & WAV Export
- `public/tape.js` — multitrack tape deck controller, stem recording, and export orchestration
- `public/tape-core.js` — varispeed tape playback & AudioWorklet processor
- `public/tape-edit.js` — reversible trim, fade, and WAV format/dither controls
- `public/tape-render-worker.js` — offline mixdown Web Worker
- `public/wav.js` — 16-bit/24-bit PCM and 32-bit float WAV encoder/decoder

### MIDI & Hardware Setup
- `public/midi-input.js` — Web MIDI input binding, device/channel filtering, CC 1/7/11/64/120/121/123 handling (`expression` / `mod` target auto-detection)
- `public/midi-file.js` — Standard MIDI File parser and writer
- `public/hardware-ui.js` — persistent keyboard, microphone, and output device setup panel

### Performance, Transport & Parts
- `public/performance-model.js` — clip validation, quantization, and `PerformanceClock`
- `public/performance-runtime.js` — worklet-side performance clip & automation scheduler
- `public/performance.css` — performance loop, transport, and clip editor styles
- `public/transport-core.js` — shared audio transport & MIDI clock core
- `public/parts.js` — multi-part clip bank and chain data defaults

### Patch Library & Previews
- `public/library-bank.js` — patch bank search, filter, pack/parse, and cross-studio import helpers
- `public/library.css` — patch library modal styles
- `public/preset-preview.js` — non-destructive Web Worker preset audition player
- `public/preset-preview-worker.js` — preset preview worker entrypoint

### Calibration
- `public/calibration.js` — calibration profile schema, limits, and validation
- `public/calibration-fit.js` — multi-pitch autocorrelation & octave tracking fit
- `public/calibration-ui.js` — calibration profile editor and measurement UI

### Patchbay, Sessions, Recovery & Shared UI
- `public/patchbay.js` — SVG cable rendering and pointer/keyboard patching controller
- `public/session.js` — `.synthsession` portable backup pack/unpack and controls
- `public/recovery.js` — IndexedDB automatic checkpoint and take recovery
- `public/interface.js` — shared accessible file-input and dialog helpers
- `public/studio-upgrade.css` — shared upgrade panel styles

## Intentionally Adapted Modules (Studio-Parameterized)

These modules share the same architecture across both studios but contain small studio-specific differences (candidates for future parameterization if extracted into a shared package):

| File | Studio-Specific Difference |
| --- | --- |
| `public/history.js` | Mount selector (`.patch-memory` vs `.preset-field`) and undo hint text |
| `public/library-ui.js` | User-patch load note copy |
| `public/midi-learn.js` | Controls import (`./model.js` vs `./patch-state.js`), `localStorage` key, default target (`moog.cutoff` vs `cutoff`) |
| `public/parts-ui.js` | Controls import (`./model.js` vs `./patch-state.js`) |
| `public/performance-editor.js` | Controls import (`./model.js` vs `./patch-state.js`) |
| `public/performance-ui.js` | Controls import (`./model.js` vs `./patch-state.js`) |
| `public/preset-preview-render.js` | `ModularCore` + `PerformanceClock` (TONTO) vs `SynthCore` (ARP 2600) |
| `public/transport-ui.js` | Tempo input value sync after clamping (`#transport-tempo`) |
| `public/interface.css` | Instrument theme palette and cabinet-specific layout spacing |
| `public/_headers` | `tonto-studio` allows Google Fonts (`https://fonts.googleapis.com` / `https://fonts.gstatic.com`) for `style.css` and enforces `X-Frame-Options: DENY` + `frame-ancestors 'none'` |

## Keeping Both Studios in Sync

1. When modifying any of the 25 manifest-tracked core modules, apply the same change to both `tonto-studio` and `arp-2600-studio`.
2. Run `node scripts/check.mjs --update-manifest` in both repositories to recompute the LF-normalized SHA-256 hashes in `scripts/shared-manifest.json` identically.
3. Run `npm run check` in both repositories — `scripts/check.mjs` fails immediately if any tracked file diverges from `scripts/shared-manifest.json`.
