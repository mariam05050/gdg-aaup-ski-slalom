import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/game/config.js';
import { createRound,stepRound,pauseRound,resumeRound,finishDistance } from '../src/game/mechanics.js';
import { createRunSound } from '../src/game/runSound.js';

function simulate(){
  const r=createRound(), cues=[], surfaces=new Set();
  let mode;
  const sound=createRunSound({cue:key=>cues.push(key),motion:key=>{mode=key; surfaces.add(key);}});
  let now=0;
  function advance(ms,direction=0){
    for(let i=0;i<ms;i+=25){
      stepRound(r,now,direction,()=>.5); sound(r,direction); now+=25;
    }
  }
  return {r,cues,surfaces,advance,mode:()=>mode};
}
test('active-distance finish, alternating gate chimes and one-shot cues across a pause',()=>{
  const {r,cues,surfaces,advance,mode}=simulate();
  advance(18000);
  const distance=r.distance, active=r.activeMs;
  pauseRound(r); advance(2500);
  assert.equal(mode(),null);
  resumeRound(r); advance(3025);
  assert.equal(r.distance,distance); assert.equal(r.activeMs,active);
  advance(61000);
  assert.equal(r.reason,'time'); assert.equal(r.activeMs,GAME.roundMs);
  assert.ok(Math.abs(r.distance-finishDistance)<1e-6);
  const count=k=>cues.filter(c=>c===k).length;
  assert.equal(count('count'),6); assert.equal(count('go'),2);
  assert.equal(count('tick'),10); assert.equal(count('pause'),1); assert.equal(count('resume'),1);
  assert.equal(count('finish'),1); assert.equal(count('crash'),0);
  const gates=cues.filter(c=>['red','blue'].includes(c));
  assert.deepEqual(gates,Array.from({length:r.gatesPassed},(_,i)=>i%2?'blue':'red'));
  assert.equal(count('point'),r.gatesPassed);
  assert.ok(count('takeoff')>0 && count('land')>0 && count('ice')>0);
  assert.equal(count('takeoff'),r.jumpsStarted); assert.equal(count('clear'),r.jumpsCleared);
  assert.equal(count('bonus'),r.jumpsCleared);
  assert.deepEqual([...surfaces].sort(),[null,'air','ice','snow'].sort());
  assert.equal(mode(),null);
});
test('turns, a near miss, and an early tree crash do not trigger the finish',()=>{
  const {r,cues,advance,mode}=simulate();
  advance(3025); r.nextRow=Infinity;
  r.entities=[{type:'tree',x:45,at:5,radius:25},{type:'tree',x:0,at:180,radius:25}];
  advance(100); advance(50,-1); advance(50,1); advance(2000);
  assert.equal(r.reason,'crash');
  assert.ok(r.distance<finishDistance); assert.equal(mode(),null);
  for(const [key,n] of [['turn',2],['near',1],['crash',1],['finish',0]]){
    assert.equal(cues.filter(c=>c===key).length,n,key);
  }
});
