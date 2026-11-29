// Observe actual Web Audio sources and the output gain, leaving the synth and
// browser audio graph intact (headless Chrome has no physical speakers).
export async function installSoundProbe(page){
  await page.addInitScript(()=>{
    const log=window.soundProbe={contexts:0,loops:0,music:0,tones:0,fades:[]};
    window.AudioContext=class extends AudioContext {
      constructor(...args){ super(...args); log.contexts++; }
      createGain(){ const node=super.createGain(); log.master??=node; return node; }
      createOscillator(){ log.tones++; return super.createOscillator(); }
      createBufferSource(){
        const node=super.createBufferSource(),start=node.start.bind(node),stop=node.stop.bind(node);
        node.start=(...args)=>{if(node.loop){log.loops++; if(node.buffer.duration>1) log.music++;} return start(...args);};
        node.stop=(...args)=>{if(node.loop){log.loops--; if(node.buffer.duration>1){
          log.music--; log.fades.push((args[0]??this.currentTime)-this.currentTime);
        }} return stop(...args);};
        return node;
      }
    };
  });
}
