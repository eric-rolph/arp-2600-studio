// Write interleaved samples straight into the RIFF buffer, including for long
// offline renders. No intermediate left/right copies of the mix are needed.
export function renderWav({frames,channels,rate,bits=16,dither=false},nextFrame){
  if(![16,24,32].includes(bits)||!Number.isInteger(channels)||channels<1||channels>8||
     !Number.isInteger(rate)||rate<8000||rate>192000||!Number.isSafeInteger(frames)||frames<0)
    throw new Error('Invalid WAV dimensions.');
  const floating=bits===32,bytes=bits/8,extended=channels>2,fmtSize=extended?40:16;
  const header=12+8+fmtSize+(floating?12:0)+8,dataSize=frames*channels*bytes;
  // RIFF chunks are word-aligned. Odd-length mono 24-bit stems need a pad byte,
  // counted in RIFF size but outside the data chunk.
  const size=header+dataSize+(dataSize%2);
  if(size-8>0xffffffff)throw new Error('Audio exceeds the RIFF size limit.');
  const buffer=new ArrayBuffer(size),v=new DataView(buffer);
  const str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,size-8,true);str(8,'WAVE');str(12,'fmt ');
  v.setUint32(16,fmtSize,true);v.setUint16(20,extended?65534:floating?3:1,true);
  v.setUint16(22,channels,true);v.setUint32(24,rate,true);
  v.setUint32(28,rate*channels*bytes,true);v.setUint16(32,channels*bytes,true);v.setUint16(34,bits,true);
  if(extended){
    v.setUint16(36,22,true);v.setUint16(38,bits,true);v.setUint32(40,channels===4?0x33:0,true);
    v.setUint32(44,floating?3:1,true);v.setUint16(48,0,true);v.setUint16(50,0x10,true);
    new Uint8Array(buffer,52,8).set([0x80,0,0,0xaa,0,0x38,0x9b,0x71]);
  }
  if(floating){
    const pos=20+fmtSize;
    str(pos,'fact');v.setUint32(pos+4,4,true);v.setUint32(pos+8,frames,true);
  }
  str(header-8,'data');v.setUint32(header-4,dataSize,true);
  let seed=816923,peak=0,offset=header;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const scale=2**(bits-1);
  for(let i=0;i<frames;i++){
    const sample=nextFrame(i);
    for(let c=0;c<channels;c++,offset+=bytes){
      const x=sample[c];
      if(!Number.isFinite(x))throw new Error('Cannot export nonfinite audio.');
      peak=Math.max(peak,Math.abs(x));
      if(floating){v.setFloat32(offset,x,true);continue;}
      const integer=Math.max(-scale,Math.min(scale-1,Math.round(x*scale+(dither?random()-random():0))));
      if(bits===16)v.setInt16(offset,integer,true);
      else{
        v.setUint8(offset,integer&255);
        v.setUint8(offset+1,(integer>>8)&255);
        v.setUint8(offset+2,(integer>>16)&255);
      }
    }
  }
  return {blob:new Blob([buffer],{type:'audio/wav'}),frames,rate,peak,bits};
}

export function renderChannels(channels,rate,bits=16,{dither=false}={}){
  if(channels.some(c=>c.length!==channels[0].length))throw new Error('Invalid WAV dimensions.');
  const sample=new Float64Array(channels.length);
  return renderWav({frames:channels[0]?.length,channels:channels.length,rate,bits,dither},i=>{
    for(let c=0;c<channels.length;c++)sample[c]=channels[c][i];
    return sample;
  });
}

export function encodeWav(channels,rate,bits=16,options){
  return renderChannels(channels,rate,bits,options).blob;
}
