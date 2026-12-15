const $ = selector => document.querySelector(selector);

// The same paths are used for the compact and full-width control surfaces.
const glyphs = {
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  close:'M6 6l12 12M6 18 18 6',
  mic:'M8 6a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-3 0h6',
  midi:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M6 12h.2M8 8h.2M12 6.5h.2M16 8h.2M18 12h.2M12 22v-3',
  synth:'M4 3v8m0 4v6M2 11h4v4H2zM12 3v3m0 4v11M10 6h4v4h-4zM20 3v11m0 4v3m-2-7h4v4h-4z',
  sequence:'M2 18h5v-3H2zM9 12h6V9H9zM17 6h5V3h-5zM17 18h5v-3h-5z',
  piano:'M3 4h18v16H3zM9 14v6m6-6v6M7 4v10h3V4m4 0v10h3V4',
  keys:'M2 5h20v14H2zM7 14v5m5-5v5m5-5v5M6 5v9h2V5m3 0v9h2V5m3 0v9h2V5',
  tape:'M2 6Q2 4 4 4H20Q22 4 22 6V18Q22 20 20 20H4Q2 20 2 18ZM9 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0M19 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0M6 20l2-5h8l2 5',
  session:'M2 5h7l2 2h11v12H2zM2 10h20',
  devices:'M4 14v-3a8 8 0 0 1 16 0v3M4 13h4v8H6q-2 0-2-2zM20 13h-4v8h2q2 0 2-2z',
  power:'M12 2v10M6.5 5a9 9 0 1 0 11 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.1',
  save:'M3 3h14l4 4v14H3zM8 3v6h8V3M7 21v-7h10v7',
  previous:'M15 5l-7 7 7 7', next:'M9 5l7 7-7 7', down:'M5 9l7 7 7-7',
  library:'M4 4v16m5-16v16m5-16 6 16',
  undo:'M9 4 3 10l6 6M3 10h11q7 0 7 9', redo:'M15 4l6 6-6 6m6-6H10q-7 0-7 9',
  cable:'M6 3v4m12 10v4M4 7h4v3H4zM16 14h4v3h-4zM6 10v5a3 3 0 0 0 6 0V9a3 3 0 0 1 6 0v5',
  route:'M3 3h6v6H3zM15 15h6v6h-6zM9 6h9v9M6 9v9h9',
  play:'M6 4v16l13-8z', stop:'M5 5h14v14H5z', record:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0'
};

function icon(el, name) {
  el.insertAdjacentHTML('afterbegin', '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[name]+'"/></svg>');
}

export function setupConsole({engine,tape,controls,defaults,syncControls}) {
  const library=$('#browse-library');
  $('#library-slot').append(library);
  library.title=library.textContent;
  library.textContent='Library';
  icon(library,'library');
  for (const el of document.querySelectorAll('[data-icon]')) icon(el,el.dataset.icon);
  for (const action of ['undo','redo']) {
    const button=$('#patch-'+action);
    button.setAttribute('aria-label',button.textContent);
    button.textContent='';
    icon(button,action);
  }
  const select=$('#preset');
  for (const [id,delta] of [['previous',-1],['next',1]]) {
    $('#'+id).onclick=()=>{
      const total=select.options.length;
      if (!total) return;
      select.selectedIndex=select.selectedIndex===-1 ? (delta===1?0:total-1)
        : (select.selectedIndex+total+delta)%total;
      select.dispatchEvent(new Event('change'));
    };
  }
  const toggle=$('#show-cables');
  toggle.onclick=()=>{
    const dim=$('#rack').classList.toggle('dimmed');
    toggle.setAttribute('aria-pressed',String(!dim));
  };
  const deck=$('.keyboard-deck'),fold=$('#fold-keys'),keys=$('#dock-keys');
  function showKeyboard(visible) {
    $('#keyboard-deck').hidden=!visible;
    fold.setAttribute('aria-expanded',String(visible));
    keys.setAttribute('aria-pressed',String(visible));
  }
  const shortScreen=matchMedia('(max-height:580px)');
  const keyboardPreference=()=> {
    try { return localStorage.getItem('2600-keyboard')!=='hidden'; }
    catch { return true; }
  };
  fold.onclick=keys.onclick=()=>{
    showKeyboard($('#keyboard-deck').hidden);
    if (!shortScreen.matches) {
      try { localStorage.setItem('2600-keyboard',$('#keyboard-deck').hidden?'hidden':'visible'); } catch {}
    }
  };
  function fitKeyboard(){showKeyboard(!shortScreen.matches && keyboardPreference());}
  shortScreen.addEventListener('change',fitKeyboard);
  fitKeyboard();
  new ResizeObserver(()=>{
    document.documentElement.style.setProperty('--deck-height',deck.offsetHeight+'px');
  }).observe(deck);
  $('a[href="#devices"]').addEventListener('click',()=>{$('#hardware-panel').open=true;});
  for (const [shortcut,original] of [['record','record'],['stop','tape-stop'],['play','tape-play']]) {
    $('#quick-'+shortcut).onclick=()=>$('#'+original).click();
  }
  const transportState=()=>{
    $('#quick-record').setAttribute('aria-pressed',String(tape.recording));
    $('#quick-play').setAttribute('aria-pressed',String(tape.playing));
    $('#quick-play').disabled=!tape.takes.some(t=>!t.muted);
    $('a[href="#tape"]').classList.toggle('recording',tape.recording);
  };
  tape.addEventListener('change',transportState);
  tape.addEventListener('edit',transportState);
  transportState();
  setupExactValues(engine,controls,defaults,syncControls);
}

// The slider travels in normalized space for log controls. Accept the physical
// value directly here so a precise setting survives save / recall unrounded.
function setupExactValues(engine, controls, defaults, syncControls) {
  const dialog=$('#parameter-dialog'), field=$('#parameter-value');
  let target;
  function open(key) {
    target=key;
    const c=controls.get(key), range=$('[data-param="'+key+'"]');
    const name=range?.closest('.module')?.getAttribute('aria-label')||'Keyboard';
    const scale=c.unit?1:100;
    $('#parameter-title').textContent=name+' · '+c.label;
    $('#parameter-unit').textContent=({st:'semitones',ct:'cents',s:'seconds',x:'×',pan:'−1 left, +1 right'})[c.unit]||c.unit||'%';
    field.min=+(c.min*scale).toPrecision(10);
    field.max=+(c.max*scale).toPrecision(10);
    field.value=+(engine.params[key]*scale).toPrecision(10);
    $('#parameter-limits').textContent=field.min+' to '+field.max;
    dialog.showModal();
    field.select();
  }
  for(const button of document.querySelectorAll('.fader [data-value],#vibrato-speed')) {
    button.onclick=()=>open(button.dataset.value);
  }
  $('#parameter-cancel').onclick=()=>dialog.close();
  $('#parameter-default').onclick=()=>{field.value=+(defaults[target]*(controls.get(target).unit?1:100)).toPrecision(10);};
  dialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const value=field.valueAsNumber/(controls.get(target).unit?1:100);
    engine.history.flush();
    engine.set(target,value);
    syncControls();
    engine.history.flush();
    dialog.close();
  };
}

// Read the actual post-limiter channels separately. A mono downmix can cancel
// a stereo signal completely when the channels are out of phase.
export function setupMonitor(engine) {
  const bars=[$('#peak-l'),$('#peak-r')], db=$('#peak-db');
  const buffer=new Float32Array(2048), levels=[0,0];
  const trace=$('#monitor'), pen=trace.getContext('2d');
  let analysers=[], hold=0, last=0, awake=false;
  engine.addEventListener('ready',()=>{
    const split=engine.ctx.createChannelSplitter(2);
    engine.limiter.connect(split);
    analysers=bars.map((_,index)=>{
      const analyser=engine.ctx.createAnalyser();
      analyser.fftSize=buffer.length;
      split.connect(analyser,index);
      return analyser;
    });
  });
  function reset(){hold=0;db.textContent='−∞';db.classList.remove('over');}
  $('#peak-reset').onclick=reset;
  function draw(data) {
    const w=trace.width,h=trace.height;
    pen.clearRect(0,0,w,h);
    if (spectrum) {
      if(!data)return;
      // Use logarithmic spacing and keep the loudest bin in each band.
      engine.analyser.getFloatFrequencyData(bins);
      const hzPerBin=engine.ctx.sampleRate/engine.analyser.fftSize;
      const nyquist=Math.min(engine.ctx.sampleRate/2,20000);
      const steps=40;
      pen.fillStyle='#73dfc9';
      for(let i=0;i<steps;i++){
        const lo=Math.max(1,Math.floor(30*(nyquist/30)**(i/steps)/hzPerBin));
        const hi=Math.floor(30*(nyquist/30)**((i+1)/steps)/hzPerBin);
        let level=bins[lo];
        for(let j=lo+1;j<hi;j++)level=Math.max(level,bins[j]);
        const height=Math.min(1,Math.max(0,1+level/90))*h;
        pen.fillRect(i*w/steps,h-height,w/steps-2,height);
      }
      return;
    }
    pen.beginPath();
    pen.lineWidth=2.5;
    pen.strokeStyle=data?'#89efce':'#649e90';
    for(let x=0;x<w;x++){
      const sample=data?data[Math.floor(x*data.length/w)]:0;
      pen.lineTo(x,h*(.5-.46*sample));
    }
    pen.stroke();
  }
  const bins=new Float32Array(buffer.length/2);
  let spectrum=false;
  for (const mode of document.querySelectorAll('[data-monitor]')) {
    mode.onclick=()=>{
      spectrum=mode.dataset.monitor==='spectrum';
      for(const item of document.querySelectorAll('[data-monitor]'))item.setAttribute('aria-pressed',String(item===mode));
      $('#spectrum-scale').hidden=!spectrum;
      trace.setAttribute('aria-label',spectrum?'Output spectrum in logarithmic bands':'Monitor waveform');
      draw();
    };
  }
  draw();
  return (now,running,data)=>{
    if(!running&&!awake)return;
    const decay=Math.pow(.1,(now-last)/800);
    last=now;
    awake=running;
    if(!running) reset();
    draw(running?data:null);
    let max=0;
    for(let ch=0;ch<analysers.length;ch++) {
      let peak=0;
      if(running) {
        analysers[ch].getFloatTimeDomainData(buffer);
        for(let i=0;i<buffer.length;i++) peak=Math.max(peak,Math.abs(buffer[i]));
      }
      levels[ch]=running?Math.max(peak,levels[ch]*decay):0;
      bars[ch].style.transform='scaleX('+Math.min(1,Math.max(0,1+Math.log10(levels[ch])/3))+')';
      max=Math.max(max,peak);
    }
    if(max>hold && max>.00001) {
      hold=max;
      db.textContent=(20*Math.log10(hold)).toFixed(1);
      db.classList.toggle('over',hold>=1);
    }
    return max;
  };
}
