// Original eight-bar tune for Ski Slalom. Render once, bundle the mono WAV.
import {writeFileSync} from 'node:fs';
const rate=22050, beat=.5, pcm=new Float32Array(rate*16);
const melody=[
  [74,0,78,81,0,78,76,0],[71,74,0,78,0,76,74,0],
  [67,0,71,74,0,78,76,0],[73,0,76,81,0,76,73,0],
  [74,78,0,81,83,0,81,78],[78,0,74,71,0,74,76,0],
  [79,0,78,74,71,0,74,0],[76,0,73,69,0,73,76,0]
];
function pluck(time,note,len,amp){
  if(!note) return;
  const hz=440*2**((note-69)/12), start=Math.round(time*rate);
  for(let i=0;i<len*rate;i++){
    const t=i/rate,p=2*Math.PI*hz*t;
    const env=Math.min(1,t/.012,(len-t)/.04)*Math.exp(-4*t);
    pcm[(start+i)%pcm.length]+=amp*env*(Math.sin(p)+.22*Math.sin(2*p)+.1*Math.sin(3*p));
  }
}
melody.forEach((bar,b)=>{
  const at=b*4*beat,root=[50,47,43,45,50,47,43,45][b];
  bar.forEach((n,i)=>pluck(at+i*beat/2,n,.47,.36));
  for(let i=0;i<4;i++) pluck(at+i*beat,i%2?root+7:root,.4,i%2?.14:.22);
});
const wav=Buffer.alloc(44+pcm.length*2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32);
wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(pcm.length*2,40);
pcm.forEach((v,i)=>wav.writeInt16LE(Math.round(v*32767),44+i*2));
writeFileSync(new URL('../src/snow-loop.wav',import.meta.url),wav);
