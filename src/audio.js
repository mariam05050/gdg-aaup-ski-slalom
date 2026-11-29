import musicURL from './snow-loop.wav?url';
// A small synthesized sound bank. Notes are [Hz, end Hz, duration, offset].
// No network requests, microphone input, or audio context before sound is enabled.
const bank = {
  button: ['sine', .075, [[510,660,.07]]],
  ready: ['sine', .12, [[523,523,.11],[784,784,.16,.10]]],
  retry: ['sine', .10, [[392,330,.15]]],
  pause: ['sine', .13, [[523,392,.14]]],
  resume: ['sine', .10, [[392,523,.1]]],
  count: ['sine', .18, [[440,440,.16]]],
  go: ['triangle', .16, [[659,784,.11],[988,988,.22,.1]]],
  red: ['triangle', .12, [[523,659,.11],[784,784,.12,.09]]],
  blue: ['sine', .17, [[880,880,.12],[659,659,.15,.09]]],
  point: ['sine', .036, [[990,1100,.08,.19]]],
  survival: ['sine', .021, [[520,520,.045]]],
  turn: ['sine', .045, [[330,165,.11]]],
  ice: ['sine', .085, [[1380,1660,.13]]],
  takeoff: ['triangle', .11, [[310,690,.19]]],
  clear: ['sine', .15, [[784,784,.12],[1047,1047,.18,.1]]],
  bonus: ['sine', .07, [[1319,1319,.16,.23]]],
  land: ['sine', .20, [[175,65,.14]]],
  near: ['sine', .075, [[745,460,.13]]],
  tick: ['triangle', .06, [[760,570,.048]]],
  crash: ['triangle', .20, [[240,68,.20],[120,88,.14,.16]]],
  finish: ['triangle', .15, [[523,523,.15],[659,659,.15,.12],[784,784,.16,.24],[1047,1047,.34,.39]]],
  results: ['sine', .095, [[587,587,.10],[740,740,.18,.10]]],
};

export function createAudio() {
  let ctx, master, noise, bed, enabled=false;
  const voices=new Set();
  let tune, loading, music, skiing=false;
  function stopMusic(fade){
    if(!music) return;
    const {source,gain}=music; music=null;
    const now=ctx.currentTime;
    gain.gain.cancelAndHoldAtTime(now);
    gain.gain.linearRampToValueAtTime(0,now+fade);
    source.stop(now+fade);
  }
  function startMusic(){
    if(!enabled || !skiing || !tune || music) return;
    const source=ctx.createBufferSource(), gain=ctx.createGain();
    source.buffer=tune; source.loop=true;
    source.connect(gain); gain.connect(master);
    gain.gain.setValueAtTime(0,ctx.currentTime);
    gain.gain.linearRampToValueAtTime(.083,ctx.currentTime+.36);
    source.onended=()=>{source.disconnect(); gain.disconnect();};
    music={source,gain}; source.start();
  }
  function stopMotion() {
    if(!bed) return;
    bed.source.stop(); bed.source.disconnect(); bed.filter.disconnect(); bed.gain.disconnect();
    bed=null;
  }
  function silenceEffects(){
    stopMotion();
    for(const src of voices){ src.stop(); src.disconnect(); }
    voices.clear();
  }
  function silence(){skiing=false; stopMusic(0); silenceEffects();}
  function enable(on){
    if(!on){
      enabled=false;
      if(master) master.gain.value=0;
      silence();
      return false;
    }
    try {
      if(!ctx){
        ctx=new AudioContext();
        master=ctx.createGain();
        master.connect(ctx.destination);
        noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        // Independent noise generator: sound must never influence course RNG.
        let seed=4231;
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++){
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          data[i]=seed/2147483648-1;
        }
      }
      master.gain.value=.58;
      enabled=true;
      if(!loading) loading=fetch(musicURL).then(r=>r.arrayBuffer()).then(bytes=>ctx.decodeAudioData(bytes))
        .then(buffer=>{tune=buffer; startMusic();}).catch(()=>{loading=null;});
      void ctx.resume().catch(()=>{});
      return true;
    } catch { return false; }
  }
  function cue(name){
    if(!enabled || !bank[name]) return;
    if(['go','finish','crash','pause'].includes(name)) silenceEffects();
    const [wave,volume,notes]=bank[name], now=ctx.currentTime;
    for(const [from,to,duration,offset=0] of notes){
      if(voices.size>=18) break;
      const osc=ctx.createOscillator(), gain=ctx.createGain(), at=now+offset;
      osc.type=wave; osc.frequency.setValueAtTime(from,at);
      osc.frequency.exponentialRampToValueAtTime(to,at+duration);
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(volume,at+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
      osc.connect(gain); gain.connect(master);
      voices.add(osc);
      osc.onended=()=>{voices.delete(osc); osc.disconnect(); gain.disconnect();};
      osc.start(at); osc.stop(at+duration+.01);
    }
  }
  function motion(mode,speed,turn){
    skiing=Boolean(mode);
    if(!skiing) stopMusic(.28);
    else startMusic();
    if(!enabled || !mode){ stopMotion(); return; }
    if(!bed){
      const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
      source.buffer=noise; source.loop=true; filter.type='bandpass';
      gain.gain.value=0;
      source.connect(filter); filter.connect(gain); gain.connect(master);
      bed={source,filter,gain}; source.start();
    }
    // Crossfade timbre on the same looping source; no per-frame voices.
    const icy=mode==='ice', air=mode==='air', at=ctx.currentTime;
    bed.filter.frequency.setTargetAtTime(air?2050:icy?2700+400*turn:580+550*speed+800*turn,at,.075);
    bed.filter.Q.setTargetAtTime(icy?2.6:air?.48:.82,at,.075);
    bed.gain.gain.setTargetAtTime(air?.044:icy?.12:.08+.045*speed+.11*turn,at,.055);
  }
  return {enable,cue,motion,silence,dispose(){
    enable(false); if(ctx) void ctx.close().catch(()=>{}); ctx=master=noise=null;
  }};
}
