# 2600 Studio

[![Launch Live Synth](https://img.shields.io/badge/Play%20Live-arp--2600--studio.ericrolph.workers.dev-f59e0b)](https://arp-2600-studio.ericrolph.workers.dev)
[![Web Audio + MIDI](https://img.shields.io/badge/Web%20Audio-Semi--Modular%20%2B%20MIDI-38bdf8)](https://arp-2600-studio.ericrolph.workers.dev)

<p align="center">
  <a href="https://arp-2600-studio.ericrolph.workers.dev">
    <img src="docs/preview.png" alt="2600 Studio semi-modular browser synthesizer" width="780" />
  </a>
</p>

A browser instrument inspired by the ARP 2600, with 64 starting sounds, patch cables, MIDI, live microphone processing and a multitrack tape deck. [Open 2600 Studio](https://arp-2600-studio.ericrolph.workers.dev).

## Studio workflow

Press **/** or use the magnifying glass to find a module, jack, fader or workspace by name. Use the arrow keys to select a result and Enter to jump to it. Press **?** for the studio guide.

- **Synth** keeps the keyboard within reach as you scroll. Select a fader value to enter an exact setting in the displayed unit. Double-click the slider to reset it. Use **Cables** to dim the lines while editing. **Signal path** shows how each input is wired. Select a connection to focus its jack. The printed pulse diagrams follow width, and the envelope plots illustrate the current settings with a half-second hold.
- **Library** lets you search, audition, save and organize sounds. Switching factory sounds keeps the master level, tempo, calibration and clips, including the pass just captured. Saved patches and sessions restore their own settings. The **Edited** indicator tracks changes to the sound and routing. **Save** adds a named copy with optional notes in this browser, preserving earlier patches with the same name.
- **Sequencer** records notes and automation, with a metronome, count-in, overdub, adjustable grids, MIDI clock and clip chains. **Clip editor** has a shared beat ruler for notes and automation, a live playhead, transpose buttons and MIDI import/export. Use **Draw** to add notes with a tap. **Show first note** locates phrases outside the current view.
- **Tape** records the instrument and preamplified microphone separately. On desktop the keyboard deck also has record, stop and play controls. Trim the waveform with the orange handles or enter source times under **Trim, fades & name**. Arrow keys move the selected handle by 1 ms, Shift and arrows by 10 ms, and Page Up or Down by 100 ms. The moving line estimates source position without individual wow and flutter cycles. Mix export applies edits. Stem exports retain the full source.
- **Session** saves a portable backup and manages local recovery. **Devices** selects the MIDI input, channel, microphone and monitor output, and opens the calibration tools. See the [workflow and validation guide](docs/studio-completion.md).
- Switch **Output** between the live waveform and a logarithmic frequency spectrum. The L/R meters show the two monitor channels after the master and limiter. Click the dBFS reading to reset peak hold. The reading is sampled from the browser analysers. It does not measure intersample peaks, loudness or the exported master.

## Play

1. Open the site in current Chrome or Edge and press **Power on**.
2. Play the four-octave keyboard with touch/mouse or computer keys `A W S E D F T G Y H U J K`. `Z/X` shift octaves. MIDI supports note on/off, velocity, ±2-semitone pitch bend, modulation, sustain, and CC 7/71/72/73/74.
3. Select **Droid · voice + circuit**, put on headphones, and enable **Microphone**. Speak and play together. Vocal dynamics control the filter and VCA; the voice is multiplied by VCO 2's sine wave in the ring modulator.
4. Click a jack to draw out a cable that follows the pointer. Green rings mark compatible jacks. Click a target to connect, or drag between the jacks and release. You can start at either end. Click a connected input to remove its cable and restore the internal connection. Escape cancels a loose cable. You can also use Tab and Enter or Space, or the routing form under **Signal path**. An output can feed several inputs. Each input accepts one cable.
5. **Record** preserves stereo synth and a separate mono preamplified voice stem. **Stop** keeps the take. Existing takes can play while recording another pass; the previous take is not destructively baked into the new recording.
6. Tape speed links pitch and duration. Levels, speed, saturation, wow and flutter update during playback without restarting it. Reverse and start-offset changes restart transport. Each layer has an independent speed, offset, reverse and mute. Export a stereo WAV mix or original stems before closing the page.

The keyboard starts monophonic with last-note priority. **DUO** splits lower/upper held notes across oscillator pitches while retaining shared envelopes. **Gate** is a manual envelope trigger. Touch allows multiple fingers. Phones show two octaves with octave switching. **Keys** toggles the keyboard. The studio remembers this choice and folds the keyboard on short screens. Select the Hz value beside Vibrato to set its rate. **Panic** stops playback and silences the synth, including drones. Play a note, adjust the synth or restart playback to resume. Tape recording and the microphone input stay independent. Turning audio off finishes the take and disconnects the microphone.

Audio processing and recordings stay in the browser. No microphone audio is sent to Cloudflare or GitHub. The Worker serves static application files. A session holds eight takes of up to three minutes each. Automatic recovery uses local browser storage, which can be cleared or run out of space. **Save session** downloads the patch, tape settings and all takes as exact 32-bit float audio in a `.synthsession` file. **Open session** restores it in this studio. Save a portable backup before clearing site data or switching devices. Patches can also be stored in localStorage or exported as JSON; patch files alone do not contain recordings.

**Patch a microphone anywhere.** Enable the microphone, then click **Patch mic** in External input and choose any highlighted input. You can also drag **MIC OUT** to an input or select **Microphone** in the routing form. One output can feed several inputs. Mic gain sets its level; the destination's level or modulation fader controls its effect. Use **ENV** for voice-loudness control of envelopes or gates. Disconnecting the microphone keeps its cables for the next session within the page. Existing saved patches retain their microphone connections.

Patch memory contains 64 starting sounds, grouped by type. These include plucked and sine bass, pulse-width and portamento leads, electric piano, strings, kick, snare, hi-hat, random filter modulation, and voice patches. Each patch has a description below the selector. These are presets for this app, not copies of factory patch sheets.

## Patch library

64 entries: the existing 21 patches and 43 new patches for bass, leads, keys, percussion, pads, textures, microphone processing and modulation. Open **Library** to search, filter, preview, favorite, annotate and organize memories. Bank import/export transfers whole collections; 2600 banks also open in TONTO. See the [library guide and full catalog](docs/patch-library.md).

## Interface assets

The app serves the Latin subsets of IBM Plex Sans, IBM Plex Mono and Barlow Semi Condensed from [public/fonts](public/fonts). Each font includes its SIL Open Font License. The controls, patch cables and displays use local CSS, SVG and Canvas.

## Synthesis architecture

- Three oscillators with PolyBLEP saw and pulse edges; VCO 2 also offers sine and integrated triangle. Oscillators, the nonlinear four-pole filter, VCA and final saturation run at 2× the audio context sample rate. A half-band FIR filter reduces aliasing before the spring reverb and adds 12 frames of delay (0.25 ms at 48 kHz). Live audio requests a 48 kHz context; the browser converts to the output device when needed.
- Per-oscillator pitch/FM, low-frequency range, coarse/fine tune, pulse width and VCO 2 PWM.
- Normalled mixer inputs into the VCF; keyboard tracking, envelope and audio-rate cutoff modulation; resonance and input saturation.
- ADSR and AR envelopes with patchable gates. VCA initial gain and separate envelope depths; ring and filter audio inputs.
- Preamplifier, attack/release envelope follower, AC/DC ring multiplier, continuously colored noise, sample-and-hold, internal clock, electronic switch, signed voltage processor and lag.
- A stereo spring-like delay-network reverb, DC rejection, bounded instrument output and a final monitoring limiter.
- AudioWorklet-based capture into three PCM channels, non-destructive tape layers, variable-rate resampling, wow/flutter modulation, saturation, and offline WAV rendering.

The [September audit](docs/audit.md) documents MIDI and envelope fixes, recording/session recovery, signal-meter corrections, sample-rate checks and remaining test limits.

## Fidelity boundary

This independent app models the 2600's routing and controls. ARP and Korg are not affiliated with it. Its sound has not been measured against a physical 2600.

The oscillator spectra, 4012/4072 filter differences, envelope curves, component tolerances, physical spring dispersion and magnetic tape hysteresis are approximations. Arbitrary feedback connections have a causal processing delay. Control scaling and the panel layout are adapted for browser use. Stereo tape layers share the global tape coloration; each take can have its own speed and direction. The keyboard is duophonic, not independently polyphonic. Tape loop scheduling runs in an AudioWorklet; discontinuous audio still needs an appropriate edit or fades. Hardware MIDI and microphone latency depend on device/browser settings.

Reference: [Korg original 2600 manual, patch book, and 3620 manual](https://www.korg.com/us/support/download/product/0/842/). The manual informs behavior; its artwork, scans, and proprietary software are not redistributed. Browser references: [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet), [Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API).

## Local development

Requires Node.js 22+ and npm. These commands use Windows PowerShell. On macOS or Linux, use npm and npx without the .cmd suffix.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:8787. No framework/build step is needed: `public/` is the complete site. `dsp.js` is an ES module used both by AudioWorklet and Node regression tests.

```powershell
npm.cmd run check
npx.cmd playwright install chromium
npm.cmd run test:browser
```

Browser tests start the local server automatically; CI uses port 8788 for its isolated checkout. They use a synthetic microphone. They check mouse and touch cable dragging, keyboard patching, cancellation, target highlights, preset loading, voice input, recording, playback, WAV download and mobile layout. DSP tests check oscillator tuning, envelopes, voice gating, filter attenuation, feedback stability, WAV headers and audible output from every built-in preset. Physical hardware and analog equivalence require separate testing.

Run `npm.cmd run test:stress` separately for real-time three-minute recording, recovery, eight-take capacity and 32-bit float export.

## Deployment

Pushing to `main` triggers the [Cloudflare deployment workflow](.github/workflows/deploy.yml) on a GitHub-hosted Ubuntu runner. It installs the locked dependencies and runs the syntax, shared-module, DSP and Chromium checks before deploying the Worker. A failed check stops deployment. The workflow uses the repository’s Cloudflare API token and account ID secrets. A separate cloud CI workflow runs syntax, shared-module and unit checks for pull requests.
