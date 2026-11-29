import { GAME } from './config.js';

// Observe the simulation, not the render rate or wall clock. Count transitions
// even while muted so enabling audio never replays old points or countdowns.
export function createRunSound(audio) {
  let phase, beat, gates=0, jumps=0, clears=0, misses=0, seconds=0;
  let airborne=false, icy=false, turning=0;
  return function update(r,direction) {
    const nextBeat=Math.ceil(r.countdownMs/1000);
    if(r.phase==='paused' && phase!=='paused') audio.cue('pause');
    if(r.phase==='countdown'){
      if(phase==='paused') audio.cue('resume');
      if(phase!=='countdown' || beat!==nextBeat) audio.cue('count');
    }
    if(r.phase==='finished'){
      if(phase!=='finished') audio.cue(r.reason==='time'?'finish':'crash');
    } else if(r.phase==='playing'){
      if(phase!=='playing') audio.cue('go');
      if(r.gatesPassed>gates){ audio.cue(r.lastGateColor); audio.cue('point'); }
      if(r.jumpsStarted>jumps) audio.cue('takeoff');
      if(r.jumpsCleared>clears){ audio.cue('clear'); audio.cue('bonus'); }
      if(airborne && !r.airborneMs) audio.cue('land');
      if(r.nearMisses>misses) audio.cue('near');
      if(!icy && r.sliding) audio.cue('ice');
      const side=Math.abs(direction)>.45?Math.sign(direction):Math.abs(direction)<.2?0:turning;
      if(side && side!==turning && !r.airborneMs) audio.cue('turn');
      turning=side;
      const sec=Math.floor(r.activeMs/1000), remaining=Math.ceil((GAME.roundMs-r.activeMs)/1000);
      if(sec>seconds){
        if(remaining<=10) audio.cue('tick');
        else if(r.gatesPassed===gates && r.jumpsCleared===clears) audio.cue('survival');
      }
      seconds=sec;
    }
    audio.motion(r.phase!=='playing'?null:r.airborneMs?'air':r.sliding?'ice':'snow',
      (r.speed-GAME.initialSpeed)/(GAME.maxSpeed-GAME.initialSpeed), Math.abs(direction));
    phase=r.phase; beat=nextBeat; gates=r.gatesPassed; jumps=r.jumpsStarted;
    clears=r.jumpsCleared; misses=r.nearMisses; airborne=r.airborneMs>0; icy=r.sliding;
  };
}
