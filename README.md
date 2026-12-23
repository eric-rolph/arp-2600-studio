# 2600 Studio

A playable synthesizer in your browser, inspired by the ARP 2600. It has 64 starting sounds, patch cables, MIDI, live microphone processing and a multitrack tape deck.

[![Launch Live Synth](https://img.shields.io/badge/Play%20Live-arp--2600--studio.ericrolph.workers.dev-f59e0b)](https://arp-2600-studio.ericrolph.workers.dev)
[![Web Audio + MIDI](https://img.shields.io/badge/Web%20Audio-Semi--Modular%20%2B%20MIDI-38bdf8)](https://arp-2600-studio.ericrolph.workers.dev)

<p align="center">
  <a href="https://arp-2600-studio.ericrolph.workers.dev">
    <img src="docs/preview.png" alt="2600 Studio playing the Keys · soft organ patch: three oscillators, a filter and an amplifier joined by patch cables, with a piano keyboard and tape buttons below" width="780" />
  </a>
</p>

## Make a sound

1. [Open 2600 Studio](https://arp-2600-studio.ericrolph.workers.dev) in current Chrome or Edge. There is nothing to install.
2. Hold **A** on your computer keyboard, or press a piano key on screen. The first note turns the audio on.
3. Keep holding it and drag **Cutoff** in the filter.
4. Use the arrows beside **Patch memory** to step through the sounds. The line below describes each one.

**To play your voice through the synth,** put on headphones first, because speakers can feed back into the microphone. Select **Droid · voice + circuit**, enable **Microphone**, then speak while you hold a note.

Press **?** in the app for the studio guide, or **/** to find any control by name.

## What's in the studio

| Part | What it does |
| --- | --- |
| **Synth** | Play and patch the instrument. **Output** switches between the live waveform and a logarithmic frequency spectrum |
| **Library** | Search, preview, save and organize sounds |
| **Sequencer** and **Clip editor** | Record notes and control movements, then edit them. Metronome, count-in, overdub, MIDI clock, clip chains and MIDI file import and export |
| **Tape** | Record the synth and your voice as separate tracks, layer takes, then export WAV |
| **Session** | Save a portable backup and manage local recovery |
| **Devices** | Choose the MIDI input and channel, microphone and output. Holds the calibration tools |

The [workflow and validation guide](docs/studio-completion.md) covers each part in depth.

## Play and patch

### Keyboard

| Keys | Action |
| --- | --- |
| `A S D F G H J K` | White keys, C to C. `L ; '` carry on upward |
| `W E T Y U` | Black keys in the same octave. `O P` carry on upward |
| `Z` / `X` | Shift down or up an octave |
| `Esc` | Cancel a loose cable, stop playback and silence notes |

- The on-screen keyboard has four octaves and accepts several fingers. Phones show two octaves with octave switching. **Keys** shows or hides it. The studio remembers this choice and folds the keyboard on short screens.
- The synth starts monophonic with last-note priority. **DUO** splits the lower and upper held notes across oscillator pitches, with shared envelopes. **Gate** triggers the envelopes by hand.
- Select the Hz value beside **Vibrato** to set its rate.
- **Panic** stops playback and silences the synth, including drones. Play a note, adjust the synth or restart playback to resume. Tape recording and the microphone stay independent. Turning audio off finishes the take and disconnects the microphone.
- MIDI supports note on/off, velocity, ±2-semitone pitch bend, modulation and sustain. It also responds to CC 7 (volume), 71 (resonance), 72 (release), 73 (attack) and 74 (cutoff).

### Faders and meters

Select a fader's value to type an exact setting. Double-click the fader to reset it. The printed pulse diagrams follow width, and the envelope plots illustrate the current settings with a half-second hold.

The L/R meters show the two monitor channels after the master and limiter. Click the dBFS reading to reset peak hold. The reading is sampled from the browser analysers and does not measure intersample peaks, loudness or the exported master.

### Patch cables

- **Connect:** click a jack to draw out a cable, then click a target. You can also drag between jacks, starting at either end. Green rings mark compatible jacks.
- **Disconnect:** click a connected input. This restores its internal connection. **Escape** cancels a loose cable.
- **Without a mouse:** use Tab and Enter or Space, or the routing form under **Signal path**.
- **See the wiring:** **Signal path** shows how each input is wired. Select a connection there to focus its jack. **Cables** dims the lines while you edit.

An output can feed several inputs. Each input accepts one cable.

### Microphone

In **Droid · voice + circuit**, vocal dynamics control the filter and the amplifier (VCA). The ring modulator multiplies your voice by oscillator 2's sine wave.

To route the microphone yourself, enable it, click **Patch mic** in External input and choose any highlighted input. You can also drag **MIC OUT** to an input, or select **Microphone** in the routing form. **Mic gain** sets its level, and the destination's level or modulation fader controls its effect. Use **ENV** to control envelopes or gates with the loudness of your voice.

Disconnecting the microphone keeps its cables for the next session within the page. Existing saved patches retain their microphone connections.

### Tape

- **Record** keeps the stereo synth and a separate mono, preamplified voice track. **Stop** keeps the take. You can play existing takes while recording another pass. The previous take is not baked into the new recording.
- A session holds eight takes of up to three minutes each. Each has its own speed, offset, reverse and mute.
- Tape speed changes pitch and duration together. Levels, speed, saturation, wow and flutter update during playback. Reverse and start-offset changes restart it.
- To trim, drag the orange handles or enter source times under **Trim, fades & name**. Arrow keys move the selected handle by 1 ms, Shift and arrows by 10 ms, and Page Up or Down by 100 ms. The moving line estimates source position without individual wow and flutter cycles.
- The mix export is stereo WAV with your edits applied. Stem exports retain the full original tracks.

### Clips

**Clip editor** has a shared beat ruler for notes and automation, a live playhead, adjustable grids and transpose buttons. Use **Draw** to add notes with a tap. **Show first note** finds phrases outside the current view.

## Patch library

There are 64 sounds: 21 original patches and 43 added later. They cover bass, leads, keys, percussion, pads, textures, microphone processing and modulation. These are presets for this app, not copies of factory patch sheets.

- Open **Library** to search, filter, preview, favorite and annotate them. The **Edited** indicator tracks changes to the sound and routing.
- **Save** adds a named copy with optional notes in this browser. It preserves earlier patches with the same name.
- Switching factory sounds keeps the master level, tempo, calibration and clips, including the pass just captured. Saved patches and sessions restore their own settings.
- Bank import and export move whole collections. 2600 banks also open in [TONTO Studio](https://github.com/eric-rolph/tonto-studio), the five-cabinet sister project.

See the [library guide and full catalog](docs/patch-library.md).

## Keep your work

Audio processing and recordings stay in the browser. No microphone audio is sent to Cloudflare or GitHub. The Worker serves static application files.

> [!IMPORTANT]
> Automatic recovery uses local browser storage, which can be cleared or run out of space. Use **Save session** before you clear site data or switch devices.

| Save as | Contains |
| --- | --- |
| **Save session** (`.synthsession`) | The patch, tape settings and all takes as exact 32-bit float audio. **Open session** restores it in this studio |
| Patch, in the browser or as JSON | Controls, routing and clips. No recordings |
| WAV export | The stereo mix or the original tracks |

## Fidelity boundary

This independent app models the 2600's routing and controls. Its sound has not been measured against a physical 2600.

- The oscillator spectra, 4012/4072 filter differences, envelope curves, component tolerances, physical spring dispersion and magnetic tape hysteresis are approximations.
- Arbitrary feedback connections have a causal processing delay.
- Control scaling and the panel layout are adapted for browser use.
- The keyboard is duophonic, not independently polyphonic.
- Stereo tape layers share the global tape coloration. Tape loop scheduling runs in an AudioWorklet, but discontinuous audio still needs an appropriate edit or fades.
- Hardware MIDI and microphone latency depend on device and browser settings.

## Synthesis architecture

- **Oscillators:** three, with PolyBLEP saw and pulse edges. VCO 2 also offers sine and integrated triangle. Each has pitch/FM, a low-frequency range, coarse and fine tune and pulse width. VCO 2 adds PWM.
- **Filter:** normalled mixer inputs, keyboard tracking, envelope and audio-rate cutoff modulation, resonance and input saturation.
- **Envelopes and VCA:** ADSR and AR envelopes with patchable gates. VCA initial gain and separate envelope depths, with ring and filter audio inputs.
- **Utilities:** preamplifier, attack/release envelope follower, AC/DC ring multiplier, continuously colored noise, sample-and-hold, internal clock, electronic switch, signed voltage processor and lag.
- **Output:** a stereo spring-like delay-network reverb, DC rejection, bounded instrument output and a final monitoring limiter.
- **Sample rate:** oscillators, the nonlinear four-pole filter, VCA and final saturation run at 2× the audio context sample rate. A half-band FIR filter reduces aliasing before the spring reverb and adds 12 frames of delay (0.25 ms at 48 kHz). Live audio requests a 48 kHz context; the browser converts to the output device when needed.
- **Tape:** AudioWorklet-based capture into three PCM channels, non-destructive layers, variable-rate resampling, wow/flutter modulation, saturation and offline WAV rendering.

The [September audit](docs/audit.md) documents MIDI and envelope fixes, recording/session recovery, signal-meter corrections, sample-rate checks and remaining test limits.

## Local development

You need Node.js 22+ and npm. These commands use Windows PowerShell. On macOS or Linux, use npm and npx without the .cmd suffix.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:8787. There is no framework or build step: `public/` is the complete site. `dsp.js` is an ES module used both by AudioWorklet and Node regression tests.

### Tests

```powershell
npm.cmd run check
npx.cmd playwright install chromium
npm.cmd run test:browser
```

| Command | Checks |
| --- | --- |
| `check` | Syntax, shared modules, oscillator tuning, envelopes, voice gating, filter attenuation, feedback stability, WAV headers and audible output from every built-in preset |
| `test:browser` | Mouse and touch cable dragging, keyboard patching, cancellation, target highlights, preset loading, voice input, recording, playback, WAV download and mobile layout |
| `test:stress` | Real-time three-minute recording, recovery, eight-take capacity and 32-bit float export. Run it separately |

Browser tests start the local server automatically and use a synthetic microphone. CI uses port 8788 for its isolated checkout. Physical hardware and analog equivalence require separate testing.

### Deployment

Pushing to `main` triggers the [Cloudflare deployment workflow](.github/workflows/deploy.yml) on a GitHub-hosted Ubuntu runner. It installs the locked dependencies and runs the syntax, shared-module, DSP and Chromium checks before deploying the Worker. A failed check stops deployment. The workflow uses the repository's Cloudflare API token and account ID secrets. A separate cloud CI workflow runs syntax, shared-module and unit checks for pull requests.

## Credits and license

The code is [MIT licensed](LICENSE). ARP and Korg are not affiliated with this project.

The app serves the Latin subsets of IBM Plex Sans, IBM Plex Mono and Barlow Semi Condensed from [public/fonts](public/fonts). Each font includes its SIL Open Font License. The controls, patch cables and displays use local CSS, SVG and Canvas.

The [Korg original 2600 manual, patch book and 3620 manual](https://www.korg.com/us/support/download/product/0/842/) inform behavior. Their artwork, scans and proprietary software are not redistributed. Browser references: [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) and [Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API).
