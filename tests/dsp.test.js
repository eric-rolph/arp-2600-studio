import test from 'node:test';
import assert from 'node:assert/strict';
import {SynthCore,Envelope,Ladder} from '../public/dsp.js';
import {presets,defaults} from '../public/model.js';
import {encodeWav} from '../public/tape.js';
const rms=a=>Math.sqrt(a.reduce((n,v)=>n+v*v,0)/a.length);

test('first attack uses the recalled patch, then control smoothing is time-based',()=>{
  const transitions=[];
  for(const rate of [24000,48000,96000]){
    const s=new SynthCore(rate);
    s.set({attack:.001,cutoff:800,v1coarse:-24});
    s.noteOn(60);
    for(let i=0;i<rate/1000;i++)s.tick();
    assert.ok(s.adsr.value>.999,'1 ms attack was softened on recall');
    assert.equal(s.params.v1coarse,-24);
    assert.equal(s.params.cutoff,800);
    s.set({cutoff:1800});
    for(let i=0;i<rate/250;i++)s.tick();
    assert.ok(s.params.cutoff>800&&s.params.cutoff<1800);
    transitions.push(s.params.cutoff);
  }
  assert.ok(Math.max(...transitions)-Math.min(...transitions)<1e-8);
});

test('downsampling rejects foldback from raw oscillator and VCA saturation',()=>{
  const rate=48000;
  // Exact 100 ms windows put the test frequencies on discrete Fourier bins.
  function measure(source,hz,level){
    const synth=new SynthCore(rate);
    synth.set({vcaInitial:level,vcaAdsr:0,reverb:0,v2fine:0});
    synth.patch({vcaAudio:source});
    synth.noteOn(69+12*Math.log2(hz/440));
    for(let i=0;i<rate/10;i++)synth.tick();
    const data=Float32Array.from({length:rate/10},()=>synth.tick()[0]);
    return frequency=>{
      let real=0,imag=0;
      for(let i=0;i<data.length;i++){
        const angle=2*Math.PI*i*frequency/rate;
        real+=data[i]*Math.cos(angle);imag+=data[i]*Math.sin(angle);
      }
      return 2*Math.hypot(real,imag)/data.length;
    };
  }
  const pulse=measure('v2pulse',7000,.2);
  assert.ok(pulse(7000)>.2);
  assert.ok(pulse(13000)/pulse(7000)<.001,'35 kHz fifth harmonic folded to 13 kHz');
  const saturated=measure('v2sine',9000,.9);
  assert.ok(saturated(9000)>.55);
  assert.ok(saturated(21000)/saturated(9000)<.01,'27 kHz saturation harmonic folded to 21 kHz');
  assert.ok(measure('v2sine',16000,.02)(16000)>.016,'audible high frequencies were lost');
});

test('DUO sends upper pitch to VCO 2 by default, respecting explicit pitch cables',()=>{
  const s=new SynthCore(48000);
  s.set({duo:1,v2fine:0});
  s.noteOn(57,1,true,57,69);
  function pitch(){
    let rising=0,previous=0;
    for(let i=0;i<12000;i++){
      s.tick();
      if(previous<0&&s.signals.v2sine>=0)rising++;
      previous=s.signals.v2sine;
    }
    return rising*4;
  }
  assert.ok(Math.abs(pitch()-440)<=4);
  s.patch({v2pitch:'keyboard'});
  assert.ok(Math.abs(pitch()-220)<=4);
  s.patch({});
  assert.ok(Math.abs(pitch()-440)<=4);
  s.patch({v2pitch:'keyboardUpper'});
  s.set({duo:0});
  for(let i=0;i<2000;i++)s.tick();
  assert.ok(Math.abs(pitch()-220)<=4,'turning DUO off should restore last-note priority');
});

test('unpatched instrument is silent until gated, then responds to notes and release',()=>{
  const s=new SynthCore(48000);let out=Array.from({length:4800},()=>s.tick()[0]);assert.equal(rms(out),0);
  s.noteOn(60);out=Array.from({length:24000},()=>s.tick()[0]);assert.ok(rms(out)>.03);
  s.noteOff();for(let i=0;i<192000;i++)s.tick();assert.ok(Math.abs(s.signals.vca)<.0001);
});
test('oscillator tuning doubles per octave',()=>{
  for(const [note,hz] of [[57,220],[69,440],[81,880]]){const s=new SynthCore(48000);s.noteOn(note);for(let i=0;i<2000;i++)s.tick();let crossings=0,prev=0;for(let i=0;i<48000;i++){s.tick();const v=s.signals.v1saw;if(prev<0&&v>=0)crossings++;prev=v;}assert.ok(Math.abs(crossings-hz)<=1,`${note}: ${crossings}`);}
});
test('voice envelope opens the droid patch and silence releases it',()=>{
  const s=new SynthCore(48000),p=presets['Droid · voice + circuit'];s.set(p.params);s.patch(p.routes);s.noteOn(60);
  let out=Array.from({length:8000},()=>s.tick(0)[0]);assert.equal(rms(out),0);
  out=Array.from({length:24000},(_,i)=>s.tick(Math.sin(i/48000*2*Math.PI*170)*.35)[0]);assert.ok(s.signals.ef>.5);assert.ok(rms(out)>.003);
  for(let i=0;i<48000;i++)s.tick(0);assert.ok(s.signals.ef<.01);
});
test('patching overrides normal routing and unpatching restores it',()=>{const s=new SynthCore();s.signals.v1saw=.25;s.signals.preamp=.7;assert.equal(s.input('ringA'),.25);s.patch({ringA:'preamp'});assert.equal(s.input('ringA'),.7);s.patch({});assert.equal(s.input('ringA'),.25);});
test('duophonic mode exposes distinct lower and upper keyboard CV',()=>{const s=new SynthCore();s.set({duo:1});s.noteOn(67,1,true,60,67);for(let i=0;i<8000;i++)s.tick();assert.ok(Math.abs(s.signals.keyboard-1)<.001);assert.ok(Math.abs(s.signals.keyboardUpper-19/12)<.001);});
test('ADSR sustains and releases; a held gate does not continuously retrigger',()=>{const e=new Envelope();for(let i=0;i<48000;i++)e.tick(true,.01,.1,.4,.1,48000);assert.ok(Math.abs(e.value-.4)<.001);for(let i=0;i<48000;i++)e.tick(false,.01,.1,.4,.1,48000);assert.equal(e.value,0);});
test('resonant filter and audio feedback stay finite at extreme settings',()=>{const s=new SynthCore();s.set({...defaults,cutoff:18000,resonance:.98,vcaInitial:1,filterFM:3,drive:1});s.patch({filter1:'vca',filter2:'noise',filterFM:'vcf'});for(let i=0;i<48000;i++){const out=s.tick();assert.ok(out.every(Number.isFinite));assert.ok(Math.abs(out[0])<=1);}});
test('four-pole filter attenuates high frequencies',()=>{function energy(hz){const f=new Ladder();let sum=0;for(let i=0;i<48000;i++){const y=f.tick(Math.sin(i/48000*2*Math.PI*hz)*.1,800,0,48000,0);if(i>10000)sum+=y*y;}return sum;}assert.ok(energy(6000)<energy(100)*.002);});
test('WAV export has correct PCM format, channels, length and clipping',async()=>{const blob=encodeWav([new Float32Array([0,1,-2]),new Float32Array([.5,-1,0])],48000);const v=new DataView(await blob.arrayBuffer());assert.equal(v.byteLength,56);assert.equal(v.getUint16(22,true),2);assert.equal(v.getUint32(24,true),48000);assert.equal(v.getInt16(52,true),-32768);});
test('VCO 2 triangle waveform stays bounded within ±1 without DC drift across octaves',()=>{
  for(const note of [33,57,69,93,108]){
    const s=new SynthCore(48000);s.noteOn(note);let min=Infinity,max=-Infinity,sum=0,count=0;
    for(let i=0;i<24000;i++){s.tick();if(i>=4800){const v=s.signals.v2tri;min=Math.min(min,v);max=Math.max(max,v);sum+=v;count++;}}
    assert.ok(min>=-1.001&&max<=1.001,`${note}: [${min},${max}]`);
    assert.ok(max-min>1.5,`${note}: full swing`);
    assert.ok(Math.abs(sum/count)<.02,`${note}: DC=${sum/count}`);
  }
});
test('every built-in preset produces finite, audible output',()=>{
  for(const [name,patch]of Object.entries(presets)){
    const synth=new SynthCore(48000);synth.params={...defaults,...patch.params};synth.target={...synth.params};synth.patch(patch.routes);synth.noteOn(60);
    let energy=0,peak=0;
    const needsMic=name.toLowerCase().includes('voice');
    for(let i=0;i<60000;i++){const mic=needsMic?.2*Math.sin(i/48000*Math.PI*2*170):0;const [value]=synth.tick(mic);energy+=value*value;peak=Math.max(peak,Math.abs(value));}
    assert.ok(Number.isFinite(energy),`${name}: finite samples`);assert.ok(peak<=1,`${name}: bounded output`);assert.ok(Math.sqrt(energy/60000)>.0005,`${name}: audible output`);
  }
});
