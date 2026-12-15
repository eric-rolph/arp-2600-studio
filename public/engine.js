import {bindMidiInputs,setMidiSelection} from './midi-input.js';
import {controllerValue} from './midi-learn.js';
import {freshPatch,validatePatch,controls} from './patch-state.js';
const synthControllers={71:'resonance',72:'release',73:'attack',74:'cutoff'};
export class Engine extends EventTarget {
  constructor(){super();this.state=freshPatch();this.app='arp-2600-studio';this.notes=new Map();this.sustain=false;this.released=new Set();this.micStream=null;}
  get params(){return this.state.params;}set params(value){this.state.params=value;}get routes(){return this.state.routes;}set routes(value){this.state.routes=value;}
  configure(){this.send('configure',{state:this.state});this.dispatchEvent(new Event('patchchange'));}
  async start(){
    if(this.starting)return this.starting;
    this.starting=this.initialize();
    try{return await this.starting;}finally{this.starting=null;}
  }
  async initialize(){await this.recoveryReady;
    if(this.ctx){
      const suspended=this.ctx.state!=='running';
      await this.ctx.resume();
      if(suspended)this.send('resume');
      return;
    }
    if(!window.AudioContext)throw new Error('This browser does not support Web Audio. Try current Chrome or Edge.');
    const ctx=this.ctx=new AudioContext({latencyHint:'interactive',sampleRate:48000});
    try{await this.prepareOutput?.(ctx);await ctx.audioWorklet.addModule('/dsp.js');}catch(e){await ctx.close();this.ctx=null;throw e;}
    this.synth=new AudioWorkletNode(ctx,'synth-2600',{numberOfInputs:1,numberOfOutputs:3,outputChannelCount:[2,1,1]});
    this.bus=ctx.createGain();this.master=ctx.createGain();this.master.gain.value=this.params.master;
    this.limiter=ctx.createDynamicsCompressor();this.limiter.threshold.value=-3;this.limiter.knee.value=0;this.limiter.ratio.value=20;this.limiter.attack.value=.002;this.limiter.release.value=.12;
    this.analyser=ctx.createAnalyser();this.analyser.fftSize=2048;
    this.micAnalyser=ctx.createAnalyser();this.micAnalyser.fftSize=2048;
    this.clickMonitor=ctx.createGain();this.clickMonitor.gain.value=.65;this.synth.connect(this.clickMonitor,2);this.clickMonitor.connect(this.master);
    this.synth.connect(this.bus,0);this.synth.connect(this.micAnalyser,1);
    this.bus.connect(this.master).connect(this.limiter).connect(this.analyser).connect(ctx.destination);
    this.synth.port.onmessage=({data})=>this.dispatchEvent(new CustomEvent('meter',{detail:data}));
    this.synth.onprocessorerror=()=>this.dispatchEvent(new CustomEvent('error',{detail:'The audio processor stopped. Reload the page to restart it.'}));
    this.configure();if(this.notes.size)this.trigger(true);await ctx.resume();
    this.dispatchEvent(new Event('ready'));
  }
  send(type,data={}){
    if(type==='performance'){
      if(data.action==='start'){
        const {startFrame=0,countIn=0,tempo=this.params.tempo}=data.options||{};
        this.captureStart=startFrame/(this.ctx?.sampleRate||48000)+countIn*60/tempo;
      }else if(data.action==='stop'){
        this.captureStart=null;
        // Overdub can play existing automation while recording a new pass.
        // Restore even those lanes that were not touched during this pass.
        data={...data,restore:{...this.params,...data.restore}};
      }
    }
    this.synth?.port.postMessage({type,...data});
  }
  set(key,value){if(key==='tempo'&&this.performanceTempo!=null)return;const c=controls[key];if(!c||!Number.isFinite(value))return;value=Math.max(c.min,Math.min(c.max,value));const previous=this.params[key];this.params[key]=value;if(key==='master')this.master?.gain.setTargetAtTime(value,this.ctx.currentTime,.015);this.send('params',{values:{[key]:value},resume:key!=='tempo'});this.dispatchEvent(new CustomEvent('parameter',{detail:{key,value,previous}}));this.dispatchEvent(new CustomEvent('patchchange',{detail:{parameter:key}}));}
  load(params,routes,extra={}){
    const patch=validatePatch({...extra,params,routes});
    this.panic();
    this.stopPerformance?.();
    this.state=patch;
    if(this.master)this.master.gain.setTargetAtTime(this.params.master,this.ctx.currentTime,.02);
    this.configure();
    this.send('resume');
    this.dispatchEvent(new Event('patchload'));
  }
  patch(dest,source){if(source) this.routes[dest]=source;else delete this.routes[dest];this.send('routes',{routes:this.routes});this.dispatchEvent(new Event('patchchange'));}
 trigger(retrigger=true,changedPart){const groups=[null,...Object.keys(this.state.parts||{}).filter(id=>this.state.parts[id].enabled)];for(const part of groups){if(changedPart!==undefined&&part!==changedPart)continue;const notes=[...this.notes.values()].filter(n=>(n.part||null)===part),last=notes.at(-1),data=last?{...last,retrigger,lower:Math.min(...notes.map(n=>n.note)),upper:Math.max(...notes.map(n=>n.note))}:null;if(part)this.send('part-live',{part,note:data});else if(data)this.send('on',data);else this.send('off');}}
  on(note,velocity=1,id=note,target){const part=target===false?null:target??(this.state.parts?.[this.activePart]?.enabled?this.activePart:null);this.notes.delete(id);this.notes.set(id,{note,velocity,part});this.released.delete(id);this.trigger(true,part);this.dispatchEvent(new CustomEvent('noteaction',{detail:{on:true,note,velocity,id,part}}));this.dispatchEvent(new Event('notes'));}
  off(id){if(!this.notes.has(id))return;const part=this.notes.get(id).part||null;if(this.isSustained(id)){this.released.add(id);return;}this.notes.delete(id);this.released.delete(id);this.trigger(false,part);this.dispatchEvent(new CustomEvent('noteaction',{detail:{on:false,id}}));this.dispatchEvent(new Event('notes'));}
 isSustained(id){return [...(this.pedals||[])].some(owner=>!owner.startsWith('midi-')||String(id).startsWith(owner+'-'));}
 sustainPedal(on,owner='manual'){this.pedals??=new Set();if(on)this.pedals.add(owner);else this.pedals.delete(owner);this.sustain=this.pedals.size>0;for(const id of this.released)if(!this.isSustained(id))this.off(id);}
  panic(){
    this.notes.clear();this.released.clear();this.sustain=false;this.pedals?.clear();
    this.captureStart=null;
    // Flush the UI's final transport and recording messages before silencing.
    this.dispatchEvent(new Event('panic'));
    this.send('panic',{values:this.params,routes:this.routes});
  }
  async microphone(deviceId){
    this.stopMicrophone();const request=this.micRequest;this.micPending=true;this.dispatchEvent(new Event('micstate'));let stream,source;
    try{
      await this.start();if(request!==this.micRequest)return false;
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Microphone access needs HTTPS and browser permission.');
      stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:deviceId?{exact:deviceId}:undefined,echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1},video:false});
      if(request!==this.micRequest){stream.getTracks().forEach(track=>track.stop());return false;}
      source=this.ctx.createMediaStreamSource(stream);source.connect(this.synth);this.micStream=stream;this.micSource=source;
      this.send('resume');
      for(const track of stream.getAudioTracks())track.onended=()=>{if(this.micStream!==stream)return;this.stopMicrophone();this.dispatchEvent(new Event('micended'));};
      return true;
    }catch(error){source?.disconnect();stream?.getTracks().forEach(track=>track.stop());if(request!==this.micRequest)return false;throw error;}
    finally{if(request===this.micRequest){this.micPending=false;this.dispatchEvent(new Event('micstate'));}}
  }
  stopMicrophone(){this.micRequest=(this.micRequest||0)+1;this.micPending=false;this.micSource?.disconnect();this.micStream?.getTracks().forEach(t=>{t.onended=null;t.stop();});this.micStream=null;this.micSource=null;this.dispatchEvent(new Event('micstate'));}
  async midi(){
    await this.start();if(!navigator.requestMIDIAccess)throw new Error('Web MIDI is unavailable here. Use Chrome or Edge, or the on-screen keyboard.');
    this.midiAccess??=await navigator.requestMIDIAccess({sysex:false});this.bindMidi();this.midiAccess.onstatechange=()=>this.bindMidi();return this.midiAccess.inputs.size;
  }
  dropNotes(predicate){let changed=false;for(const id of this.notes.keys())if(predicate(id)){this.notes.delete(id);this.released.delete(id);this.dispatchEvent(new CustomEvent('noteaction',{detail:{on:false,id}}));changed=true;}if(changed){this.trigger(false);this.dispatchEvent(new Event('notes'));}}
  dispatchEvent(event){
    const allowed=super.dispatchEvent(event);
    // MIDI Learn can consume a CC. Only apply the instrument's defaults after
    // all listeners have had a chance to cancel it, regardless of bind order.
    if(allowed&&event.type==='midicc'){
      const key=synthControllers[event.detail.cc];
      if(key)this.set(key,controllerValue(key,event.detail.value,controls));
    }
    return allowed;
  }
 bindMidi(){bindMidiInputs(this);}
 setMidiFilter(selection){setMidiSelection(this,selection);}
}
