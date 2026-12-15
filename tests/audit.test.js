import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine} from '../public/engine.js';
import {Tape} from '../public/tape.js';
import {SynthCore,InstrumentRuntime} from '../public/dsp.js';
import {controls} from '../public/patch-state.js';
import {PatchHistory} from '../public/history.js';

// Send the actual UI messages across a structured-clone boundary, as in
// AudioWorklet, without assuming audio hardware or browser permission.
function connectedSynth(){
  const engine=new Engine(),runtime=new InstrumentRuntime(48000);
  engine.synth={port:{postMessage:m=>runtime.message(structuredClone(m))}};
  engine.configure();
  return {engine,runtime};
}

test('reconfiguring a clip or map preserves held keys and respects muted parts',()=>{
  const {engine,runtime}=connectedSynth();
  engine.on(60);runtime.core.tick();
  const attack=runtime.core.adsr.value;
  engine.configure();runtime.core.tick();
  assert.ok(runtime.core.gate&&runtime.core.adsr.value>attack);
  engine.off(60);
  engine.state.parts.arp.enabled=true;
  engine.state.parts.arp.mute=true;
  engine.configure();
  engine.on(69,1,'note','arp');
  assert.equal(runtime.core.gate,false);
  engine.off('note');
  engine.state.parts.arp.mute=false;
  engine.configure();
  engine.on(69,1,'note','arp');
  assert.equal(runtime.core.gate,true);
  engine.off('note');
  assert.equal(runtime.core.gate,false);
});

test('Stop during transport lead-in cancels a queued start and allows a later restart',()=>{
  const {engine,runtime}=connectedSynth();
  engine.send('transport',{action:'start',frame:4800,tempo:120,beat:0});
  engine.send('transport',{action:'stop',frame:500});
  runtime.tick(500);runtime.tick(4801);
  assert.equal(runtime.transport.running,false);
  assert.equal(runtime.performance.running,false);
  engine.send('transport',{action:'start',frame:4900,tempo:120,beat:0});
  runtime.tick(4900);
  assert.equal(runtime.transport.running,true);
});

test('overdub count-in follows audio time and stopping restores untouched automation lanes',()=>{
  const {engine,runtime}=connectedSynth();
  engine.ctx={sampleRate:48000};
  const clip={...engine.state.performance,lanes:{cutoff:[{at:0,value:350}]}};
  engine.send('performance',{action:'start',clip,options:{startFrame:4800,countIn:4,tempo:120}});
  engine.send('performance',{action:'click',enabled:false});
  assert.equal(engine.captureStart,2.1);
  runtime.tick(100800);
  assert.equal(runtime.core.target.cutoff,350);
  engine.send('performance',{action:'stop',restore:{}});
  assert.equal(runtime.core.target.cutoff,engine.params.cutoff);
  assert.equal(engine.captureStart,null);
});

test('Panic silences drones and clears held notes, pedals, feedback and queued transport',async()=>{
  const {engine,runtime}=connectedSynth();
  engine.set('vcaInitial',.7);engine.patch('adsrGate','clock');
  engine.sustainPedal(true);
  engine.on(60);engine.off(60);
  engine.send('transport',{action:'start',frame:4800,tempo:120,beat:0});
  const render=()=>Array.from({length:6000},(_,i)=>{
    runtime.tick(i);
    const frame=runtime.core.tick(.125,runtime.silenced);
    assert.ok(frame[2]>.12,'dry microphone stem lost');
    return Math.abs(frame[0]);
  });
  engine.panic();
  assert.equal(engine.notes.size,0);assert.equal(engine.sustain,false);
  engine.configure(); // editing the clip must not restart a drone
  assert.equal(Math.max(...render()),0);
  assert.equal(runtime.transport.running,false);
  assert.equal(runtime.core.gate,false);
  engine.ctx={state:'suspended',resume:async()=>{}};
  await engine.start();
  assert.ok(Math.max(...render())>.01,'resume should restore the current drone');
  engine.panic();engine.on(67);
  assert.ok(Math.max(...render())>.01,'a live note should resume sound');
});

test('ARP controller defaults cover resonance, release, attack and cutoff while MIDI Learn takes priority',()=>{
  const engine=new Engine(),input={id:'test',name:'Keyboard'};
  engine.midiAccess={inputs:new Map([[input.id,input]])};
  engine.bindMidi();
  const send=(cc,value)=>input.onmidimessage({data:[176,cc,value]});
  for(const [cc,key] of [[71,'resonance'],[72,'release'],[73,'attack'],[74,'cutoff']]){
    send(cc,127);assert.equal(engine.params[key],controls[key].max);
    send(cc,0);assert.equal(engine.params[key],controls[key].min);
  }
  send(74,64);
  const cutoff=engine.params.cutoff;
  assert.ok(cutoff>600&&cutoff<630,'cutoff follows the logarithmic panel scale');
  engine.addEventListener('midicc',event=>event.preventDefault());
  send(74,127);
  assert.equal(engine.params.cutoff,cutoff);
});

test('unheld note-off is inert; releasing a held key never retriggers the remaining note',()=>{
 const engine=new Engine(),messages=[];engine.send=(type,data)=>messages.push({type,...data});engine.on(60);engine.on(64);messages.length=0;engine.off(99);assert.equal(messages.length,0);engine.off(64);assert.equal(messages.at(-1).note,60);assert.equal(messages.at(-1).retrigger,false);
});
test('removing one MIDI device releases only its notes and preserves another keyboard',()=>{
 const engine=new Engine(),a={id:'a',name:'A'},b={id:'b',name:'B'};engine.midiAccess={inputs:new Map([['a',a],['b',b]])};engine.send=()=>{};engine.bindMidi();a.onmidimessage({data:[144,60,100]});a.onmidimessage({data:[176,64,127]});b.onmidimessage({data:[144,67,100]});engine.midiAccess.inputs.delete('a');engine.bindMidi();assert.equal(engine.notes.size,1);assert.equal(engine.sustain,false);assert.equal([...engine.notes.values()][0].note,67);
});
test('an external gate remains authoritative when the keyboard pitch changes',()=>{
 const core=new SynthCore(24000);core.set({sustain:.3,clock:.1});core.params={...core.target};core.patch({adsrGate:'clock',arGate:'clock'});core.noteOn(60);for(let i=0;i<12000;i++)core.tick();assert.ok(Math.abs(core.adsr.value-.3)<.001);core.noteOn(64);for(let i=0;i<100;i++)core.tick();assert.ok(Math.abs(core.adsr.value-.3)<.001,'keyboard retriggered an external envelope');
});
test('zero tape saturation is linear',()=>{
 const tape=new Tape({});tape.saturation=0;const curve=tape.curve();for(let i=0;i<curve.length;i+=101)assert.ok(Math.abs(curve[i]-(2*i/(curve.length-1)-1))<1e-6);
});
test('ARP pitch and filters stay finite at 44.1, 48 and 96 kHz',()=>{
 for(const rate of [44100,48000,96000]){const core=new SynthCore(rate);core.noteOn(69);let crossings=0,last=0;for(let i=0;i<rate/4;i++){const v=core.tick(.1*Math.sin(i*.17));assert.ok(v.every(Number.isFinite));const sample=core.signals.v2sine;if(last<0&&sample>=0)crossings++;last=sample;}assert.ok(Math.abs(crossings*4-440)<=8,`${rate} Hz: ${crossings*4}`);}
});

test('ARP output DC rejection keeps the same bass response at all tested rates',()=>{
 const energies=[];for(const rate of [44100,48000,96000]){const c=new SynthCore(rate);c.params.vcaInitial=1;c.params.vcaAdsr=0;c.params.reverb=0;c.target={...c.params};c.patch({vcaAudio:'preamp'});let sum=0;for(let i=0;i<rate/3;i++){const y=c.tick(.1*Math.sin(i/rate*Math.PI*2*50))[0];if(i>rate/10)sum+=y*y;}energies.push(Math.sqrt(sum/(rate/3-rate/10)));}assert.ok(Math.max(...energies)/Math.min(...energies)<1.01,energies.join(','));
});

test('audio import reserves the current recording slot and checks the limit after decoding',async()=>{
 const tape=new Tape({ctx:{decodeAudioData:async()=>({duration:1,numberOfChannels:1})}});tape.init=async()=>{};const file={size:1,arrayBuffer:async()=>new ArrayBuffer(1)};tape.takes=Array(7).fill({});tape.recording=true;await assert.rejects(tape.importFile(file),/Maximum eight/);tape.recording=false;let finishDecode;tape.engine.ctx.decodeAudioData=()=>new Promise(resolve=>finishDecode=resolve);const pending=tape.importFile(file);await new Promise(resolve=>setTimeout(resolve,0));tape.takes.push({});finishDecode({duration:1,numberOfChannels:1});await assert.rejects(pending,/Maximum eight/);assert.equal(tape.takes.length,8);
});
test('efGain uses logarithmic control mapping and empty PatchHistory travel is a no-op',()=>{
 assert.equal(controls.efGain.log,true);assert.equal(controls.efGain.min,.1);assert.equal(controls.efGain.max,10);
 let state={cutoff:2200},applied=0;const h=new PatchHistory(()=>state,next=>{state=next;applied++;});
 assert.equal(h.travel(false),false);assert.equal(h.travel(true),false);assert.equal(applied,0);
 state={cutoff:800};h.flush();assert.equal(h.travel(false),true);assert.equal(state.cutoff,2200);assert.equal(h.travel(true),true);assert.equal(state.cutoff,800);
});

test('part mute suppresses drones and an ignored MIDI channel cannot release Panic',()=>{
  const {engine,runtime}=connectedSynth();
  engine.state.parts.arp.enabled=true;
  engine.state.parts.arp.mute=true;
  engine.set('vcaInitial',.8);
  engine.configure();
  for(let i=0;i<1024;i++){
    const [l,r,mic]=runtime.core.tick(.15,runtime.silenced);
    assert.equal(Math.abs(l)+Math.abs(r),0);
    assert.ok(mic>.14);
  }
  engine.state.parts.arp.mute=false;
  engine.configure();
  assert.equal(runtime.silenced,false);
  engine.panic();
  engine.on(56,1,'other-channel',false);
  assert.equal(runtime.silenced,true);
  engine.on(60,1,'part','arp');
  assert.equal(runtime.silenced,false);
});
