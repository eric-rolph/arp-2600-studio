import {setupConsole,setupMonitor} from './console.js';
import {createTakeWaveform,updatePlayheads} from './waveform.js';
import {setupHardware} from './hardware-ui.js';
import {setupCalibration} from './calibration-ui.js';
import {setupParts} from './parts-ui.js';
import {setupTransport} from './transport-ui.js';
import {setupPerformanceEditor} from './performance-editor.js';
import {setupTapeEditing} from './tape-edit.js';
import {setupRecovery} from './recovery.js';
import {setupPerformance} from './performance-ui.js';
import {setupHistory} from './history.js';
import {validatePatch as validateState,controls as patchControls,families} from './patch-state.js';
import {setupLibrary} from './library-ui.js';
import {cleanName,uniqueName} from './library-bank.js';
import {setupInterface} from './interface.js';
import {setupSessions} from './session.js';
import {Engine} from './engine.js';
import {Tape,download} from './tape.js';
import {PatchBay} from './patchbay.js';
import {defaults,sources,destinations,normal,presets,presetNotes,arpLibrary} from './model.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const engine=new Engine(),tape=new Tape(engine),controls=new Map();
let startingAudio,lastMeter={peak:0,mic:0,ef:0},userPresets=Object.create(null);
const sourceNames=Object.fromEntries(sources),destNames=Object.fromEntries(destinations.map(([id,name])=>[id,name]));
function status(message,error=false){$('#status').textContent=message;$('#status').style.color=error?'#ffae90':'';}
function safe(fn){return async(...args)=>{try{await fn(...args);}catch(e){status(e.message||String(e),true);}};}
function fmt(v,unit){if(unit==='Hz')return v>=1000?+(v/1000).toFixed(2)+'k':+(v.toFixed(v<30?2:0))+'Hz';if(unit==='s')return v<1?Math.round(v*1000)+'ms':v.toFixed(1)+'s';if(unit==='st'||unit==='ct')return (v>0?'+':'')+Number(v.toFixed(1))+(unit==='ct'?'¢':'');if(unit==='V')return v.toFixed(1)+'V';if(unit==='pan')return Math.abs(v)<.005?'C':Math.round(Math.abs(v)*100)+(v<0?'L':'R');if(unit==='x'||unit==='×')return v.toFixed(1)+'×';return Math.round(v*100)+'%';}
function fader(key,label,min=0,max=1,unit='',log=false){
  controls.set(key,{min,max,unit,log,label});const value=defaults[key];const position=log?Math.log(value/min)/Math.log(max/min):value;
  return `<div class="fader"><span>${label}</span><div class="slot"><input type="range" title="Double-click to reset" data-param="${key}" aria-label="${key}: ${label}" min="${log?0:min}" max="${log?1:max}" step="${log?.001:(max-min)/1000}" value="${position}"></div><button type="button" aria-label="Set ${key}: ${label}" data-value="${key}" title="Enter exact value">${fmt(value,unit)}</button></div>`;
}
function jack(id,type,label){return `<div class="jack-wrap"><button class="jack ${type}" data-jack="${id}" data-type="${type}" aria-label="${type==='output'?'Output':'Input'}: ${(type==='output'?sourceNames:destNames)[id]}" title="${(type==='output'?sourceNames:destNames)[id]}${type==='input'?' · normal: '+sourceNames[normal[id]]:''}"></button><span class="jack-label">${label||id}</span>${type==='input'?`<span class="normal-label">${normal[id].replace('keyboard','KYBD').replace('preamp','PRE').replace('filter','VCF')}</span>`:''}</div>`;}
const jacks=(arr,type)=>`<div class="jacks">${arr.map(([id,label])=>jack(id,type,label)).join('')}</div>`;
const row=(...items)=>`<div class="faders">${items.join('')}</div>`;
const module=(name,id,span,sub,content)=>`<section class="module span${span}" data-section="${id.split(' ')[0]}" aria-label="${name}"><h2>${name}<b>${id}</b></h2><div class="sub">${sub}</div>${content}</section>`;
function osc(n){const b='v'+n;return module('Oscillator '+n,'VCO '+n,4,n===2?'SINE / TRIANGLE / SAW / PULSE':'SAWTOOTH / PULSE',`<label class="module-toggle"><input type="checkbox" aria-label="Oscillator ${n} low frequency range" data-toggle="${b}lf"> LOW FREQUENCY RANGE</label>`+row(fader(b+'coarse','Coarse',-48,48,'st'),fader(b+'fine','Fine',-100,100,'ct'),fader(b+'fm','FM',0,3,'V'),fader(b+'pw','Width',.03,.97))+ (n===2?`<label class="module-toggle">PWM <input type="range" data-param="v2pwm" aria-label="VCO 2 pulse-width modulation" min="0" max="1" step=".01" value="0"></label>`:'<div class="wave-schematic" aria-hidden="true"></div>')+jacks(n===2?[[b+'saw','Saw'],[b+'pulse','Pulse'],[b+'sine','Sine'],[b+'tri','Tri']]:[[b+'saw','Saw'],[b+'pulse','Pulse']],'output')+jacks(n===2?[[b+'pitch','KYBD'],[b+'fm','FM'],['v2pwm','PWM']]:[[b+'pitch','KYBD'],[b+'fm','FM']],'input'));}
$('#modules').innerHTML=
 [1,2,3].map(osc).join('')+
 module('Voltage controlled filter','VCF',6,'24 dB/OCT · RESONANT LOW PASS',row(fader('cutoff','Cutoff',20,18000,'Hz',true),fader('resonance','Reson.',0,.98),fader('filterEnv','Env',-4,6,'V'),fader('filterFM','FM',0,3,'V'),fader('filterKey','Track',0,1),fader('drive','Drive',0,1))+`<div class="faders small">${fader('v1level','VCO 1')}${fader('v2level','VCO 2')}${fader('v3level','VCO 3')}${fader('noiseLevel','Noise')}${fader('ringLevel','Ring')}${fader('micLevel','Preamp')}</div>`+jacks([['filter1','1'],['filter2','2'],['filter3','3'],['filterNoise','NOISE'],['filterRing','RING'],['filterMic','MIC']],'input')+'<div class="mixed-jacks">'+jacks([['filterPitch','KYBD'],['filterEnv','ENV'],['filterFM','FM']],'input')+jacks([['vcf','VCF OUT']],'output')+'</div>')+
 module('Amplifier','VCA',3,'ENVELOPE / INITIAL GAIN',row(fader('vcaInitial','Initial'),fader('vcaAdsr','ADSR'),fader('vcaAr','AR'))+`<div class="faders small">${fader('vcaRing','Ring mix')}</div>`+jacks([['vcaAudio','AUDIO'],['vcaRing','RING']],'input')+'<div class="mixed-jacks">'+jacks([['vcaCV','ENV'],['vcaAR','AR']],'input')+jacks([['vca','OUT']],'output')+'</div>')+
 module('Output','OUT',3,'SPRING REVERB / STEREO',`<canvas id="monitor" width="400" height="210" aria-label="Monitor waveform"></canvas><div class="faders small">${fader('reverb','Spring')}${fader('reverbTime','Decay')}${fader('pan','Pan',-1,1,'pan')}${fader('master','Level')}</div><div class="monitor-label">LIMITER <span>−3 dB</span></div><span id="sample-rate">AUDIO ENGINE OFF</span>`)+
 module('External input','PRE',4,'MIC PREAMP / FOLLOWER',
   row(fader('preamp','Mic gain',.1,30,'x',true),fader('efGain','EF gain',.1,10,'x',true),fader('efAttack','Attack',.001,.2,'s',true),fader('efRelease','Release',.01,2,'s',true))+
   '<div class="module-meter"><span id="ef-meter"></span></div><div class="mixed-jacks">'+
   jacks([['preamp','MIC OUT'],['ef','ENV']],'output')+jacks([['efInput','EF IN']],'input')+'</div>'+`<div class="mic-patch-controls"><button id="mic-enable">Enable mic</button><button id="patch-mic">Patch mic</button></div><p id="mic-patch-status" class="mic-patch-note">Microphone off. Enable it to send a signal.</p>`)+
 module('Ring modulator','RM',3,'FOUR-QUADRANT MULTIPLIER',`<label class="module-toggle"><input type="checkbox" data-toggle="ringAC" checked> AC COUPLING</label><div class="faders small">${fader('ringX','Input A')}${fader('ringY','Input B')}</div>`+jacks([['ringA','INPUT A'],['ringB','INPUT B']],'input')+jacks([['ring','RING OUT']],'output'))+
 module('Envelope generators','ADSR / AR',6,'KEYBOARD / PATCHABLE GATE',`<div class="faders small">${fader('attack','Attack',.001,5,'s',true)}${fader('decay','Decay',.005,8,'s',true)}${fader('sustain','Sustain')}${fader('release','Release',.005,10,'s',true)}${fader('arAttack','AR atk',.001,5,'s',true)}${fader('arRelease','AR rel',.005,10,'s',true)}</div>`+jacks([['adsr','ADSR'],['ar','AR'],['gate','GATE'],['keyboard','LOW'],['keyboardUpper','HIGH'],['lfo','LFO']],'output')+jacks([['adsrGate','ADSR GATE'],['arGate','AR GATE']],'input'))+
 module('Noise generator','NG',3,'WHITE → PINK → LOW',`<div class="faders small">${fader('noiseColor','Color')}</div>`+jacks([['noise','NOISE OUT']],'output'))+
 module('Sample & hold','S/H',4,'INTERNAL CLOCK / SWITCH',`<div class="faders small">${fader('clock','Clock',.2,30,'Hz',true)}${fader('shLevel','Level',0,4,'V')}</div>`+jacks([['sh','S/H'],['clock','CLOCK'],['switch','SWITCH']],'output')+jacks([['shInput','SIGNAL'],['shClock','CLOCK'],['switchA','A'],['switchB','B']],'input'))+
 module('Voltage processor','VP',4,'ATTENUATE / INVERT / LAG',`<div class="faders small">${fader('procA','A',-1,1,'x')}${fader('procB','B',-1,1,'x')}${fader('offset','Offset',-5,5,'V')}${fader('lag','Lag',.001,2,'s',true)}</div>`+jacks([['processor','SUM'],['lag','LAG']],'output')+jacks([['procA','A'],['procB','B'],['lagInput','LAG IN']],'input'));
controls.set('v2pwm',{min:0,max:1});
function syncControls(){
  for(const el of $$('[data-param]')){const key=el.dataset.param,v=engine.params[key],cfg=controls.get(key);el.value=cfg?.log?Math.log(v/cfg.min)/Math.log(cfg.max/cfg.min):v;const out=$(`[data-value="${key}"]`);if(out){out.textContent=fmt(v,cfg.unit);el.setAttribute('aria-valuetext',out.textContent);}}
  for(const el of $$('[data-toggle]'))el.checked=engine.params[el.dataset.toggle]>.5;
  $('#duo').checked=engine.params.duo>.5;$('#glide').value=engine.params.glide;$('#vibrato').value=engine.params.vibrato;$('#octave').textContent='OCT '+(engine.params.octave>0?'+':'')+engine.params.octave;
}
for(const el of $$('[data-param]')){
  el.addEventListener('input',()=>{const key=el.dataset.param,cfg=controls.get(key),raw=Number(el.value),v=cfg.log?cfg.min*(cfg.max/cfg.min)**raw:raw;engine.set(key,v);const out=$(`[data-value="${key}"]`);if(out){out.textContent=fmt(v,cfg.unit);el.setAttribute('aria-valuetext',out.textContent);}});
  el.addEventListener('dblclick',()=>{engine.set(el.dataset.param,defaults[el.dataset.param]);syncControls();});
}
for(const el of $$('[data-toggle]'))el.onchange=()=>engine.set(el.dataset.toggle,el.checked?1:0);
$('#glide').oninput=e=>engine.set('glide',+e.target.value);$('#vibrato').oninput=e=>engine.set('vibrato',+e.target.value);

try{for(const [name,p]of Object.entries(JSON.parse(localStorage.getItem('2600-patches')||'{}')))try{userPresets[cleanName(name)]={...validatedPatch(p),...(p.library?{library:p.library}:{})};}catch{}}catch{}
function fillPresets(){
  const select=$('#preset');select.replaceChildren();
  const groups=new Map();
  for(const name of Object.keys(presets)){
    const category=name.startsWith('Warm ·')?'Pad':name.startsWith('Metal ·')?'Percussion':name.split(' · ')[0];
    if(!groups.has(category)){const group=document.createElement('optgroup');group.label=category;groups.set(category,group);select.append(group);}
    const option=new Option(name,name);option.title=presetNotes[name]||'Saved in this browser.';groups.get(category).append(option);
  }
  if(Object.keys(userPresets).length){const group=document.createElement('optgroup');group.label='Saved in this browser';for(const name of Object.keys(userPresets))group.append(new Option(name,'user:'+name));select.append(group);}
}
function updatePresetIndex(){
  const i=$('#preset').selectedIndex;
  $('#patch-number').textContent=i<0?'':String(i+1).padStart(2,'0');
  $('#unnamed-patch').hidden=i>=0;
}
function describePreset(){updatePresetIndex();const name=$('#preset').value;$('#preset-note').textContent=presetNotes[name]||userPresets[name.slice(5)]?.library?.description||'Saved in this browser.';}

// History and recovery store the sound, not the selector index. Show a
// matching memory only when all of its controls and routes still agree.
function identifyPatch(fallback) {
  const sameSound=patch=>{
    const settings=patch.params;
    return Object.keys(defaults).every(k=>k==='master'||engine.params[k]===(settings[k]??defaults[k]))
      && Object.keys(patch.routes).length===Object.keys(engine.routes).length
      && Object.entries(patch.routes).every(([key,id])=>engine.routes[key]===id);
  };
  const match=Object.keys(presets).find(name=>sameSound(presets[name]));
  const saved=match?null:Object.keys(userPresets).find(name=>sameSound(userPresets[name]));
  if(match||saved){
    $('#preset').value=match||'user:'+saved;
    describePreset();
  }else{
    $('#preset').selectedIndex=-1;
    updatePresetIndex();
    $('#preset-note').textContent=fallback;
  }
}
function validatedPatch(patch){return validateState(patch);}

// Factory recalls swap the sound. Saved patches and sessions restore the whole state.
function recallPatch(patch, value, message) {
  const p=validatedPatch(patch);
  engine.stopPerformance?.();
  engine.history?.flush();
  if (value && !value.startsWith('user:')) {
    for (const key of ['performance','sharedPerformance','parts','partFocus','calibration']) {
      p[key]=engine.state[key];
    }
    p.params.tempo=engine.params.tempo;
    p.params.master=engine.params.master;
  }
  engine.load(p.params,p.routes,p);
  patchBay.cancel();
  syncControls();
  drawCables();
  renderRoutes();
  $('#preset').value=value;
  if (value) describePreset();
  else identifyPatch(message);
  engine.history?.flush();
  status(message);
}
$('#preset').onchange=()=>{
  const value=$('#preset').value;
  const patch=value.startsWith('user:')?userPresets[value.slice(5)]:presets[value];
  if(patch)recallPatch(patch,value,'Loaded '+$('#preset').selectedOptions[0].textContent+'.');
};
function writeMemories(next){const current=$('#preset').value;localStorage.setItem('2600-patches',JSON.stringify(next));userPresets=next;fillPresets();$('#preset').value=current;updatePresetIndex();if(!$('#preset').value)$('#preset-note').textContent='Current patch';}
$('#save-patch').onclick=safe(()=>{const requested=prompt('Name this patch:','My patch');if(!requested?.trim())return;const name=uniqueName('User · '+cleanName(requested),userPresets),next=Object.assign(Object.create(null),userPresets,{[name]:validatedPatch(engine.state)});writeMemories(next);$('#preset').value='user:'+name;describePreset();status('Patch saved in this browser.');});
window.addEventListener('storage',e=>{if(e.key!=='2600-patches')return;try{const next=Object.create(null),current=$('#preset').value;for(const [name,p]of Object.entries(JSON.parse(e.newValue||'{}')))try{next[cleanName(name)]={...validatedPatch(p),...(p.library?{library:p.library}:{})};}catch{}userPresets=next;fillPresets();$('#preset').value=current;updatePresetIndex();if(!$('#preset').value)$('#preset-note').textContent='Current patch';}catch{}});
setupLibrary({
  studio:'arp-2600-studio',entries:arpLibrary,getSaved:()=>userPresets,writeSaved:writeMemories,
  capture:()=>{engine.stopPerformance?.();return validatedPatch(engine.state);},
  validate:validatedPatch,routeName:id=>sourceNames[id]||destNames[id]||id,
  userLoadNote:'Loads the saved sound, level, tempo, clips and patch cables.',
  load:entry=>recallPatch(entry.patch,entry.user?'user:'+entry.name:entry.name,'Loaded '+entry.name+'.')
});
$('#export-patch').onclick=()=>download(new Blob([JSON.stringify(engine.state,null,2)],{type:'application/json'}),'2600-patch.json');
$('#import-patch').onchange=safe(async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  if(file.size>16000000)throw new Error('Patch file is too large.');
  recallPatch(JSON.parse(await file.text()),'','Imported patch.');
});
fillPresets();

for(const [id,name]of sources)$('#route-source').add(new Option(name,id));for(const [id,name]of destinations)$('#route-dest').add(new Option(name,id));
function doPatch(dest,src){patchBay.cancel();engine.patch(dest,src);drawCables();renderRoutes();const micHint=(src==='preamp'||src==='ef')&&!engine.micStream?' Enable Microphone to send a signal.':'';status(src?`Connected ${sourceNames[src]} to ${destNames[dest]}.${micHint}`:`${destNames[dest]} restored to ${sourceNames[normal[dest]]}.`);}
const patchBay=new PatchBay({rack:$('#rack'),cables:$('#cables'),hint:$('#patch-hint'),routes:()=>engine.routes,onPatch:doPatch,status,sourceNames,destNames});
$('#patch-mic').onclick=()=>{patchBay.begin($('[data-jack="preamp"][data-type="output"]'));if(!engine.micStream)status('Choose any green-ringed input. Enable Microphone to send a signal.');};
$('#connect-route').onclick=()=>doPatch($('#route-dest').value,$('#route-source').value);
$('#clear-patch').onclick=()=>{engine.routes={};engine.configure();patchBay.cancel();drawCables();renderRoutes();status('All patch cables removed. Internal connections restored.');};

$('#show-normals').onclick=()=>{const open=$('#routing').hidden;$('#routing').hidden=!open;$('#show-normals').setAttribute('aria-pressed',String(open));};
function renderRoutes(){
  const count=Object.keys(engine.routes).length;
  $('#cable-count').textContent=count;
  $('#clear-patch').disabled=count===0;
  const container=$('#route-list');container.replaceChildren();for(const [dest,src] of Object.entries(engine.routes)){const chip=document.createElement('span');chip.className='route-chip';chip.append(document.createTextNode(`${sourceNames[src]} → ${destNames[dest]}`));const button=document.createElement('button');button.textContent='×';button.setAttribute('aria-label',`Remove ${sourceNames[src]} to ${destNames[dest]}`);button.onclick=()=>doPatch(dest,null);chip.append(button);container.append(chip);}}
function drawCables(){patchBay.draw();}

async function power(){
  if (!startingAudio) {
    startingAudio=engine.start().finally(()=>{startingAudio=null;});
  }
  await startingAudio;
}
$('#power').onclick=safe(async()=>{
  const button=$('#power');
  button.disabled=true;
  try {
    if(engine.ctx?.state==='running'){
      engine.panic();
      engine.stopMicrophone();
      await tape.stopRecord();
      await engine.ctx.suspend();
      status('Audio suspended. Microphone disconnected.');
    }else{
      await power();
      status('Audio ready. Play a key or connect a microphone.');
    }
  }finally{button.disabled=false;}
});
$('#panic').onclick=()=>{
  engine.panic();
  status('Playback stopped and synth silenced. Play a note or adjust the synth to resume.');
};
engine.addEventListener('ready',()=>{const update=()=>{const running=engine.ctx.state==='running';$('#power-label').textContent=running?'Audio on':'Power on';$('#power').classList.toggle('active',running);$('#power').setAttribute('aria-pressed',String(running));$('#audio-state').textContent=running?'ENGINE RUNNING':'AUDIO SUSPENDED';$('#sample-rate').textContent=`${engine.ctx.sampleRate/1000} kHz / 2× OSC`;};engine.ctx.onstatechange=update;update();if($('#status').textContent==='Play a key to start audio.')status('Audio ready.');});
engine.addEventListener('meter',e=>{lastMeter=e.detail;});engine.addEventListener('error',e=>status(e.detail,true));
engine.addEventListener('control',syncControls);engine.addEventListener('notes',highlightKeys);
function syncMicrophone(){
  const live=!!engine.micStream, pending=!!engine.micPending;
  $('#mic-state').textContent=live?'●':pending?'…':'○';
  $('#mic').title=pending?'Cancel microphone request':'Toggle microphone';
  $('#mic').setAttribute('aria-pressed',String(live));
  $('#mic').classList.toggle('active',live);
  $('#mic-enable').textContent=pending?'Cancel mic':live?'Disable mic':'Enable mic';
  $('#mic-enable').classList.toggle('active',live);
  $('#mic-patch-status').textContent=pending?'Waiting for microphone permission.':
    live?'Microphone live. MIC OUT can feed any input.':'Microphone off. Enable it to send a signal.';
}
$('#mic').onclick=$('#mic-enable').onclick=safe(async()=>{
  if(engine.micPending||engine.micStream){
    const pending=engine.micPending;
    engine.stopMicrophone();
    status(pending?'Microphone request canceled.':'Microphone disconnected. Its patch cables are kept.');
    return;
  }
  if(await engine.microphone($('#mic-device').value)){
    status('Microphone live. Patch MIC OUT to any input. Use headphones.');
    await hardware.refresh();
  }
});
$('#mic-device').onchange=safe(async()=>{if(engine.micStream||engine.micPending){try{if(await engine.microphone($('#mic-device').value))status('Microphone input changed.');}finally{syncMicrophone();}}});
engine.addEventListener('micended',()=>{syncMicrophone();status('Microphone disconnected. Its patch cables are kept.');});
$('#midi').onclick=safe(async()=>{await power();const n=await engine.midi();status(n?`${n} MIDI input${n>1?'s':''} connected.`:'MIDI enabled. Connect a keyboard to begin.');});
engine.addEventListener('midistate',e=>{$('#midi').classList.add('active');$('#midi-state').textContent='●';$('#midi-status').textContent=e.detail.length?e.detail.join(' · '):'MIDI ENABLED · NO DEVICE';});

const keymap={'a':0,'w':1,'s':2,'e':3,'d':4,'f':5,'t':6,'g':7,'y':8,'h':9,'u':10,'j':11,'k':12,'o':13,'l':14,'p':15,';':16,"'":17};
const blackNotes=new Set([1,3,6,8,10]);let whiteIndex=0;const whiteCount=29;
for(let n=48;n<=96;n++){const black=blackNotes.has(n%12),button=document.createElement('button');button.className='key '+(black?'black':'white');button.dataset.note=n;button.setAttribute('aria-label',`${['C','C sharp','D','D sharp','E','F','F sharp','G','G sharp','A','A sharp','B'][n%12]}${Math.floor(n/12)-1}`);button.style.width=(black?.61:1)*100/whiteCount+'%';button.style.left=(black?whiteIndex-.305:whiteIndex)*100/whiteCount+'%';if(!black)whiteIndex++;const hint=Object.keys(keymap).find(k=>keymap[k]===n-60);button.innerHTML=`<span>${hint?.toUpperCase()||((n%12===0)?'C'+(Math.floor(n/12)-1):'')}</span>`;$('#keyboard').append(button);}
const pointers=new Map(),pendingKeys=new Set();
function sizeKeyboard(){const compact=matchMedia('(max-width:560px)').matches;let pos=0;const count=compact?15:29;for(const key of $$('.key')){const n=+key.dataset.note,black=blackNotes.has(n%12);key.hidden=compact&&n>72;key.style.width=(black?.61:1)*100/count+'%';key.style.left=(black?pos-.305:pos)*100/count+'%';if(!black)pos++;}$('#keyboard').setAttribute('aria-label',compact?'Two octave keyboard; use octave buttons for other registers':'Four octave keyboard');}
sizeKeyboard();window.addEventListener('resize',sizeKeyboard);
function highlightKeys(){const active=new Set([...engine.notes.values()].map(n=>n.note));for(const k of $$('.key'))k.classList.toggle('pressed',active.has(+k.dataset.note));}
$('#keyboard').addEventListener('pointerdown',safe(async e=>{const key=e.target.closest('.key');if(!key)return;e.preventDefault();const id='pointer-'+e.pointerId;pointers.set(e.pointerId,+key.dataset.note);key.setPointerCapture(e.pointerId);await engine.start();if(pointers.get(e.pointerId)!==+key.dataset.note)return;engine.on(+key.dataset.note,1,id);highlightKeys();}));
$('#keyboard').addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('.key');if(key&&+key.dataset.note!==pointers.get(e.pointerId)){engine.off('pointer-'+e.pointerId);pointers.set(e.pointerId,+key.dataset.note);engine.on(+key.dataset.note,1,'pointer-'+e.pointerId);highlightKeys();}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('#keyboard').addEventListener(event,e=>{if(pointers.has(e.pointerId)){engine.off('pointer-'+e.pointerId);pointers.delete(e.pointerId);highlightKeys();}});
function octave(delta){engine.set('octave',Math.max(-3,Math.min(3,engine.params.octave+delta)));syncControls();}
$('#duo').onchange=e=>{engine.set('duo',e.target.checked?1:0);engine.trigger(false);};
let manualHeld=false;engine.addEventListener('panic',()=>{pendingKeys.clear();pointers.clear();manualHeld=false;highlightKeys();});
$('#manual-gate').onpointerdown=safe(async e=>{manualHeld=true;e.target.setPointerCapture(e.pointerId);await engine.start();if(manualHeld)engine.on(60,1,'manual');highlightKeys();});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('#manual-gate').addEventListener(ev,()=>{manualHeld=false;engine.off('manual');highlightKeys();});
// Keyboard activation of the piano keys and manual gate must release on
// keyup even if focus moves while the audio worklet is starting.
const heldButtons=new Map();
window.addEventListener('keydown',safe(async e=>{
  if(!['Enter',' '].includes(e.key)||!e.target.matches('.key,#manual-gate'))return;
  e.preventDefault();
  if(e.repeat)return;
  const id='button-'+e.code;
  heldButtons.set(id,e.target);
  await engine.start();
  if(heldButtons.get(id)===e.target)engine.on(Number(e.target.dataset.note)||60,1,id);
}));
window.addEventListener('keyup',e=>{
  const id='button-'+e.code;
  if(heldButtons.delete(id))engine.off(id);
});
engine.addEventListener('panic',()=>heldButtons.clear());
$('#oct-down').onclick=()=>octave(-1);$('#oct-up').onclick=()=>octave(1);
window.addEventListener('keydown',safe(async e=>{if(e.target.matches('input:not([type=range]):not([type=checkbox]),select:not(#preset),textarea,[contenteditable]')||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return;const key=shiftedKeys[e.key]||e.key.toLowerCase();if(key in keymap||key==='z'||key==='x')e.preventDefault();if(e.repeat)return;if(key==='escape'){patchBay.cancel();$('#panic').click();return;}if(key==='z')return octave(-1);if(key==='x')return octave(1);if(key in keymap){pendingKeys.add(key);await engine.start();if(pendingKeys.has(key))engine.on(60+keymap[key],1,'key-'+key);highlightKeys();}}));
const shiftedKeys={':':';','"':"'"};
window.addEventListener('keyup',e=>{const key=shiftedKeys[e.key]||e.key.toLowerCase();pendingKeys.delete(key);if(key in keymap){engine.off('key-'+key);highlightKeys();}});
window.addEventListener('blur',()=>{pendingKeys.clear();pointers.clear();heldButtons.clear();engine.dropNotes(id=>String(id).startsWith('button-')||String(id).startsWith('key-')||String(id).startsWith('pointer-')||id==='manual');manualHeld=false;highlightKeys();});
window.addEventListener('beforeunload',e=>{if(tape.takes.length||tape.recording){e.preventDefault();e.returnValue='';}});

function time(t){return `${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}.${Math.floor(t%1*100).toString().padStart(2,'0')}`;}
$('#record').onclick=safe(async()=>{if(tape.recording){tape.stopRecord();return;}const request=tape.recordRequest;await power();if(request!==tape.recordRequest)return;if(await tape.record())status(engine.micStream?'Recording synth and microphone separately. Stop to keep the take.':'Recording synth. Stop to keep the take.');});
$('#tape-stop').onclick=()=>{tape.stopRecord();tape.stop();};$('#tape-play').onclick=safe(async()=>{const request=tape.playRequest;await power();if(request!==tape.playRequest)return;if(await tape.play()!==false)status('Tape playback started. Play or record another pass over it.');});
function tapeChange(){tape.updatePlayback();}
function setSpeed(speed){tape.speed=speed;$('#tape-speed').value=Math.log2(speed);$('#speed-readout').textContent=`${speed.toFixed(2)}× · ${(12*Math.log2(speed)>=0?'+':'')+(12*Math.log2(speed)).toFixed(1)} st`;$$('[data-speed]').forEach(b=>b.classList.toggle('active',Math.abs(+b.dataset.speed-speed)<.001));tapeChange();}
$('#tape-speed').oninput=e=>{setSpeed(2**Number(e.target.value));};$$('[data-speed]').forEach(b=>b.onclick=()=>setSpeed(+b.dataset.speed));
for(const key of ['saturation','wow','flutter'])$('#'+key).oninput=e=>{tape[key]=+e.target.value;tapeChange();};
for(const key of ['loop','reverse'])$('#'+key).onchange=e=>{tape[key]=e.target.checked;tapeChange();};
$('#import-audio').onchange=safe(async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;await tape.importFile(file);status('Audio imported into the tape deck.');});
$('#export-mix').onclick=safe(async()=>{const button=$('#export-mix');button.disabled=true;button.textContent='Rendering…';try{download(await tape.export(),'2600-tape-mix.wav');status('Stereo WAV exported with tape speed and effects.');}finally{button.disabled=false;button.textContent='↓ Export mix WAV';}});
tape.addEventListener('notice',e=>status(e.detail));
tape.addEventListener('recordend',()=>{
  const recorded=tape.takes.find(t=>t.id===tape.recordId);
  status(recorded?recorded.name+' kept on tape.':'Recording stopped before any audio was captured.');
});
tape.addEventListener('change',()=>{
  if(!tape.playing && $('#status').textContent.startsWith('Tape playback started.'))status('Tape playback stopped.');
  renderTakes();
});
function renderTakes(){
  $('#record').classList.toggle('active',tape.recording);$('#record').setAttribute('aria-pressed',String(tape.recording));$('#tape-play').setAttribute('aria-pressed',String(tape.playing));$('#record').textContent=tape.recording?'● Recording':'● Record';$('#tape-play').classList.toggle('active',tape.playing);$('#tape-lamp').classList.toggle('recording',tape.recording);$('#tape-status').textContent=tape.recording?'RECORDING':tape.playing?'PLAYING':'STOPPED';$('#take-count').textContent=`${tape.takes.length} TAKE${tape.takes.length===1?'':'S'}`;
  const root=$('#takes');root.replaceChildren();if(!tape.takes.length){root.innerHTML='<div class="empty-tape">No recordings yet.<span>Press Record to capture the synth and microphone.</span></div>';return;}
  for(const take of tape.takes){const card=document.createElement('div');card.className='take';const title=document.createElement('div'),heading=document.createElement('h3');heading.textContent=take.name;const meta=document.createElement('small');meta.textContent=`${time(take.wet.duration)} / ${take.dry?'2 STEMS':'IMPORTED'}`;title.append(heading,meta);const buttons=document.createElement('div');buttons.className='take-buttons';for(const [kind,label]of [['wet','Synth WAV'],['dry','Voice WAV']]){if(kind==='dry'&&!take.dry)continue;const b=document.createElement('button');b.textContent=label;b.onclick=safe(()=>download(tape.stem(take,kind),`${take.name}-${kind}.wav`));buttons.append(b);}title.append(buttons);const canvas=createTakeWaveform(tape,take);const ctrl=document.createElement('div');ctrl.className='take-controls';
    for(const [key,label,min,max,step]of [['wetGain','SYNTH',0,1.5,.01],['dryGain','DRY VOICE',0,1.5,.01],['rate','SPEED ×',.25,4,.01],['offset','START s',0,60,.1]]){if(key==='dryGain'&&!take.dry)continue;const l=document.createElement('label');l.textContent=label;const input=document.createElement('input');input.type=(key==='offset'||key==='rate')?'number':'range';input.min=min;input.max=max;input.step=step;input.value=take[key];input.setAttribute('aria-label',`${take.name} ${label}`);input.oninput=()=>{const value=input.valueAsNumber;if(!Number.isFinite(value))return;take[key]=Math.max(min,Math.min(max,value));tapeChange();};
      input.onchange=()=>{input.value=take[key];};
      l.append(input);ctrl.append(l);}
    for(const [key,label]of [['muted','Mute'],['reverse','Reverse']]){const button=document.createElement('button');button.textContent=label;button.classList.toggle('active',take[key]);button.setAttribute('aria-pressed',String(take[key]));button.onclick=()=>{take[key]=!take[key];tapeChange();button.classList.toggle('active',take[key]);button.setAttribute('aria-pressed',String(take[key]));};ctrl.append(button);}const del=document.createElement('button');del.textContent='×';del.setAttribute('aria-label','Delete '+take.name);del.onclick=()=>{if(!confirm(`Remove ${take.name}? Export it first if you want to keep it.`))return;tape.stop();tape.takes=tape.takes.filter(t=>t!==take);tape.changed();};ctrl.append(del);card.append(title,canvas,ctrl);root.append(card);}
}
const monitor=setupMonitor(engine);
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const scope=$('#scope'),ctx=scope.getContext('2d'),scopeData=new Float32Array(2048),micData=new Float32Array(2048),reels=$('#reels'),rc=reels.getContext('2d');let lastFrame=0,idleFrame=false;
function animate(now){requestAnimationFrame(animate);if(now-lastFrame<33)return;
  const activity=engine.ctx?.state==='running'||tape.recording||tape.playing;
  if(lastFrame&&!activity&&idleFrame)return;
  idleFrame=!activity;
  lastFrame=now;if(tape.playing)updatePlayheads(tape);const w=scope.width,h=scope.height;ctx.clearRect(0,0,w,h);ctx.strokeStyle='#63784b25';ctx.lineWidth=1;ctx.beginPath();for(let x=0;x<w;x+=26){ctx.moveTo(x,0);ctx.lineTo(x,h);}for(let y=0;y<h;y+=20){ctx.moveTo(0,y);ctx.lineTo(w,y);}ctx.stroke();
  const running=engine.ctx?.state==='running';if(running&&engine.analyser){engine.analyser.getFloatTimeDomainData(scopeData);engine.micAnalyser.getFloatTimeDomainData(micData);for(const [data,color]of [[scopeData,'#ec9b59'],[micData,'#a5cbb3']]){ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.beginPath();for(let x=0;x<w;x++){const y=h/2-data[Math.floor(x*data.length/w)]*h*.42;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}}
  const peak=monitor(now,running,scopeData);
  $('#out-meter').value=running?Math.min(1,peak||0):0;$('#mic-meter').value=running?Math.min(1,micData.reduce((peak,v)=>Math.max(peak,Math.abs(v)),0)):0;$('#ef-meter').style.width=(running?Math.min(100,lastMeter.ef*10):0)+'%';
  const elapsed=tape.recording?engine.ctx.currentTime-tape.recordStart:tape.playing?Math.max(0,engine.ctx.currentTime-tape.playStart):0;const stamp=time(elapsed);
  if($('#tape-time').textContent!==stamp)$('#quick-time').textContent=$('#tape-time').textContent=stamp;
  rc.clearRect(0,0,300,112);const angle=!reduceMotion.matches&&(tape.playing||tape.recording)?now*.0015*tape.speed*(tape.reverse?-1:1):0;for(const x of [79,221]){rc.save();rc.translate(x,56);rc.rotate(angle);rc.strokeStyle='#747a81';rc.lineWidth=1;rc.fillStyle='#16181a';rc.beginPath();rc.arc(0,0,46,0,Math.PI*2);rc.fill();rc.stroke();rc.beginPath();rc.arc(0,0,34,0,Math.PI*2);rc.stroke();for(let i=0;i<3;i++){rc.rotate(Math.PI*2/3);rc.fillStyle='#6e747b';rc.beginPath();rc.roundRect(-8,-37,16,28,6);rc.fill();}rc.fillStyle='#ffab60';rc.beginPath();rc.arc(0,0,5,0,Math.PI*2);rc.fill();rc.restore();}rc.strokeStyle='#e18b43';rc.beginPath();rc.moveTo(80,102);rc.lineTo(220,102);rc.stroke();}
requestAnimationFrame(animate);
for(const id of ['help','about'])$('#'+id).onclick=()=>$('#guide').showModal();$('.close-dialog').onclick=()=>$('#guide').close();$('#guide').onclick=e=>{if(e.target===$('#guide')){const r=$('#guide').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('#guide').close();}};
syncControls();renderRoutes();describePreset();
// Diagnostic handle is enabled only on local development origins.
if(['localhost','127.0.0.1'].includes(location.hostname))window.studio={engine,tape,defaults,controls};

setupSessions({app:'arp-2600-studio',engine,tape,status,getPatch:()=>engine.state,validatePatch:validatedPatch,loadPatch:p=>recallPatch(p,'','Restored session.')});

const memory=document.createElement('section');memory.id='performance-memory';$('.tape-deck').before(memory);
let performanceRequest=0;
engine.addEventListener('panic',()=>{performanceRequest++;});
async function startPerformanceAudio(){
  const request=++performanceRequest;
  await power();
  if(request!==performanceRequest)throw new Error('Loop start canceled.');
}
const performanceUI=setupPerformance({engine,root:memory,power:startPerformanceAudio,safe,status,syncControls,format:(value,c)=>fmt(value,c.unit),controls:patchControls,families,midiStorageKey:'arp-2600-midi-mappings',midiDefaultTarget:'cutoff'});
const history=setupHistory({engine,load:p=>{
  engine.load(p.params,p.routes,p);
  patchBay.cancel();syncControls();drawCables();renderRoutes();
  identifyPatch('Restored from patch history.');
},status,mountSelector:'.preset-field',hint:'Controls, cables & performance loop'});
if(window.studio)Object.assign(window.studio,{performanceUI,history});
// The old phrase remains recoverable until recording actually begins.
const snapshotPerformance=engine.snapshotPerformance;
engine.snapshotPerformance=()=>engine.captureStart!=null && engine.ctx.currentTime<engine.captureStart
  ? structuredClone(engine.state.performance) : snapshotPerformance();
setupRecovery({app:'arp-2600-studio',engine,tape,getPatch:()=>engine.state,loadPatch:p=>{
  engine.load(p.params,p.routes,p);
  syncControls();
  drawCables();
  renderRoutes();
  identifyPatch('Recovered session');
},status});

setupTapeEditing({tape});

// MIDI CCs and panel moves must still reach history and recovery. They never
// change the stored clip, so avoid rebuilding thousands of point inputs for
// each fader event. Keep the shared editor on its existing engine contract.
const editorEngine={
  get activePart(){return engine.activePart;},
  get state(){return engine.state;},
  get params(){return engine.params;},
  get performanceTempo(){return engine.performanceTempo;},
  get transport(){return engine.transport;},
  history,
  configure:()=>engine.configure(),
  set:(key,value)=>engine.set(key,value),
  importMidi:file=>engine.importMidi(file),
  exportMidi:()=>engine.exportMidi(),
  addEventListener(type,listener){
    engine.addEventListener(type,event=>{
      if(type!=='patchchange'||!event.detail?.parameter)listener(event);
    });
  }
};
setupPerformanceEditor({engine:editorEngine,performanceUI,status,controls:patchControls});

setupParts({engine,performanceUI,status,controls:patchControls,ids:['arp']});
setupTransport({engine,tape,performanceUI,power,safe,status});

setupCalibration({engine,tape,status,ids:['arp','tape']});

const hardware=setupHardware({app:'arp-2600-studio',engine,power,safe,status});
$('#instrument-parts h2').textContent='Clips & chains';
$('#instrument-parts > p').textContent='Select ARP 2600 to edit up to 16 clips and arrange them into a 32-slot chain. Enable the independent part to play it on its MIDI channel.';
$('#performance-memory .performance-help').textContent='Record a phrase and fader moves. Turn on Overdub to add another pass. With Overdub off, recording replaces the loop after the count-in. Undo restores the previous pass. The metronome stays out of the recording.';
$('#arrange').append($('#studio-transport'),$('#instrument-parts'),$('#performance-memory'));
$('#devices').append($('#hardware-panel'),$('#calibration-panel'));
$('#session').append($('.session-controls'),$('.recovery-controls'));
setupConsole({engine,tape,controls,defaults,syncControls});
setupInterface();

engine.addEventListener('micstate',syncMicrophone);
syncMicrophone();
