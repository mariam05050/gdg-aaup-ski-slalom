import { GAME } from './config.js';
import { createRound, spawnRow, stepRound, scoreOf, pauseRound, resumeRound } from './mechanics.js';
import { createSlope } from './slope.js';
import { createRunSound } from './runSound.js';

export function mountSkiGame(host, { onSnapshot, onFinish, getControl, audio }) {
  const slope = createSlope(host);
  const round = createRound();
  const updateSound=createRunSound(audio);
  while (round.nextRow <= GAME.viewDistance) round.entities.push(...spawnRow(round));
  const held = new Set();
  const events = new AbortController();
  const options = { signal: events.signal };
  const pointers=new Map();
  const pad=host.closest('.game-panel').querySelector('.steering');
  function clearInput(){
    held.clear(); pointers.clear();
    for(const b of pad.children) b.classList.remove('held');
  }
  for(const b of pad.children){
    b.addEventListener('pointerdown',e=>{
      if(pad.hidden || round.phase!=='playing' || e.button!==0) return;
      e.preventDefault(); b.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,Number(b.dataset.steer)); b.classList.add('held');
    },options);
    function release(e){
      pointers.delete(e.pointerId);
      b.classList.toggle('held',[...pointers.values()].includes(Number(b.dataset.steer)));
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(type,release,options);
    b.addEventListener('contextmenu',e=>e.preventDefault(),options);
  }
  matchMedia('(orientation: portrait)').addEventListener('change',clearInput,options);
  let frame;
  function pause() { clearInput(); if(pauseRound(round)) updateSound(round,0); }
  function togglePause() {
    clearInput();
    if (round.phase === 'paused' && getControl()?.valid !== false) resumeRound(round);
    else pause();
  }
  window.addEventListener('keydown', event => {
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) {
      event.preventDefault();
      held.add(event.code);
    }
    if (event.code === 'KeyP' && !event.repeat) document.querySelector('#pause-run')?.click();
  }, options);
  window.addEventListener('keyup', event => held.delete(event.code), options);
  window.addEventListener('blur', pause, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, options);

  function tick(now) {
    const control = getControl();
    if (control?.valid === false) pause();
    const direction = control ? (control.valid ? control.direction : 0)
      : !pad.hidden ? Math.sign([...pointers.values()].reduce((sum,v)=>sum+v,0))
      : Number(held.has('ArrowRight') || held.has('KeyD')) - Number(held.has('ArrowLeft') || held.has('KeyA'));
    stepRound(round, now, direction);
    updateSound(round,direction);
    const score = scoreOf(round);
    onSnapshot({ ...round, score, remainingMs: GAME.roundMs - round.activeMs,
      countdown: Math.ceil(round.countdownMs / 1000) });
    slope.draw(round, direction, now);
    if (round.phase === 'finished') {
      const { gatesPassed, missedGates, activeMs, reason, actionBonus, jumpsCleared, nearMisses, crashType } = round;
      events.abort();
      onFinish({ score, gatesPassed, missedGates, activeMs, reason,
        actionBonus, jumpsCleared, nearMisses, crashType });
    } else frame = requestAnimationFrame(tick);
  }
  // Upload meshes/compile shaders before starting the countdown. On software
  // WebGL the first draw can block long enough to age the prior video frame.
  // Give the video loop a paint to observe the new run preview first.
  slope.draw(round,0,performance.now());
  frame = requestAnimationFrame(() => { frame = requestAnimationFrame(tick); });
  return { pause, togglePause, destroy() {
    cancelAnimationFrame(frame); events.abort(); audio.silence(); slope.dispose();
  } };
}
