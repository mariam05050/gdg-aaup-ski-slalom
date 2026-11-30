import './style.css';
import { createAudio } from './audio.js';
import { mountParticles } from './particles.js';
import { validatePlayerName } from './playerName.js';
import { createCameraController } from './vision/camera.js';
import { createCalibration, createSteering, createTrackingGuard } from './vision/calibration.js';
import { loadFaceTracker } from './vision/faceTracking.js';

const app = document.querySelector('#app');
const touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
const manual = touch ? 'Touch' : 'Keyboard';
const touchHint = 'Hold the left or right button to steer. Lift to go straight. Tap Pause to rest.';
let screen = 'home';
let playerName = '';
let muted = false;
const audio = createAudio();
// Browsers require a gesture before starting Web Audio. A first click on
// the speaker should mute silently rather than unlocking the mix.
const unlock = new AbortController();
function unlockAudio(event) {
  if (!event.isTrusted || navigator.userActivation?.isActive === false) return;
  if (event.type === 'keydown' && event.target.closest?.('#sound-toggle')) return;
  unlock.abort();
  if (event.target.closest?.('#sound-toggle')) return;
  muted = !audio.enable(true);
  if (muted) {
    const button = document.querySelector('#sound-toggle');
    button?.setAttribute('aria-label', 'Sound: Off');
    button?.setAttribute('aria-pressed', 'false');
  }
}
for (const type of ['click','keydown']) app.addEventListener(type, unlockAudio, { capture:true, signal:unlock.signal });
let resultsTimer;
let removeParticles = () => {};
let activeGame = null;
let gameGeneration = 0;
let lastResult = null;
let inputMode = 'keyboard';
let cameraStream = null;
let tracker = null;
let visionGeneration = 0;
let calibrating = false;
let needsCalibration = true;
let tracking = { valid: false, direction: 0, timestamp: -Infinity };
let latestFace = null;
const calibration = createCalibration();
const steering = createSteering();
const trackingGuard = createTrackingGuard();
const camera = createCameraController({ onChange: updateCamera });
let pendingSubmission = Promise.resolve();
let boardRequest = 0;
async function api(path, options) {
  const response = await fetch(`/api/${path}`, { ...options, signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error('Shared scores unavailable');
  return response.json();
}
const speaker = `<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/>
  <path class="waves" d="M16 8q4 4 0 8m3-11q7 7 0 14"/><path class="mute-x" d="m16 9 6 6m0-6-6 6"/></svg>`;
const soundButton = () => `<button id="sound-toggle" aria-label="Sound: ${muted ? 'Off':'On'}" aria-pressed="${!muted}" aria-describedby="sound-help">${speaker}</button>`;

const homeMarkup = `
  <section class="landing" aria-labelledby="screen-title">
    <svg class="gdg-logo" viewBox="0 0 280 136" role="img" aria-label="GDG logo" fill="none" stroke-width="45" stroke-linecap="round">
      <path stroke="#ea4335" d="M101 23 23 68"/><path stroke="#4285f4" d="m23 68 78 45"/>
      <path stroke="#fbbc05" d="m179 113 78-45"/><path stroke="#0f9d58" d="m257 68-78-45"/>
    </svg>
    <h1 id="screen-title" class="arcade-title" tabindex="-1">Head-Tilt<br><em>Ski Slalom</em></h1>
    <form id="player-form" class="entry-card" novalidate>
      <label for="player-name">Enter your first name</label>
      <input id="player-name" name="playerName" autocomplete="given-name" aria-describedby="name-error" required>
      <p id="name-error" class="field-error" aria-live="polite"></p>
      <button class="primary" id="play" type="submit" disabled>Play <span aria-hidden="true">↗</span></button>
    </form>
    <nav class="landing-nav" aria-label="Game information">
      <button class="secondary" data-screen="instructions">How to Play</button>
      <button class="secondary" data-screen="leaderboard">Leaderboard</button>
    </nav>
  </section>`;

const screens = {
  instructions: `
    <section class="panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">How to Play</h1>
      <ol class="instructions">
        <li><b>Steer.</b> Move your head left or right. ${touch ? touchHint : 'Or use ← → or A / D. Press P to pause.'}</li>
        <li><b>Score.</b> Ski between the poles for +10. Take yellow ramps over logs for +5.</li>
        <li><b>Dodge.</b> Trees and unjumped logs end your run. Steer against a slide on blue ice.</li>
        <li><b>Finish.</b> Earn +1 each second. Reach 60 seconds to finish!</li>
      </ol>
      <button class="primary" data-screen="home">Back to Home</button>
    </section>`,
  camera: `
    <section class="camera-panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">Set up your camera</h1>
      <p id="player-greeting"></p>
          <div class="camera-preview" aria-label="Mirrored camera preview with centered face guide">
            <video id="camera-video" autoplay muted playsinline aria-label="Your mirrored camera preview"></video>
            <div class="face-guide" aria-hidden="true"></div>
          </div>
          <p id="camera-status" role="status">Center your face</p>
          <p id="tracking-status" role="status"></p>
          <progress id="calibration-progress" aria-label="Calibration" max="1" value="0" hidden></progress>
          <label id="meter-label" hidden>Left ← <meter id="head-meter" min="-1" max="1" value="0">Center</meter> → Right</label>
          <div class="actions">
            <button id="enable-camera" class="primary">Enable Camera</button>
            <button id="start-camera-run" class="primary" hidden disabled>Start Skiing</button>
            <button class="secondary" data-screen="keyboard">Play with ${manual}</button>
          </div>
          <div class="actions">
            <button id="calibrate" class="text-button" hidden>Recalibrate</button>
            <button id="stop-camera" class="text-button" hidden>Turn Camera Off</button>
          </div>
          <p class="small">Video stays here. No recording or microphone.</p>
    </section>`,
  keyboard: `
    <section class="panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">${manual} mode</h1>
      <p>${touch ? touchHint : 'Use <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> to steer. Press <kbd>P</kbd> to pause.'}</p>
      <p class="notice">Aim between the poles. Watch out for trees!</p>
      <button class="primary" data-screen="game">Start Run</button>
      <div class="actions"><button class="secondary" data-screen="camera">Camera Setup</button><button class="secondary" data-screen="home">Back to Home</button></div>
    </section>`,
  game: `
    <section class="game-panel" aria-labelledby="screen-title">
      <h1 id="screen-title" class="sr-only" tabindex="-1">Head-Tilt Ski Slalom</h1>
      <div class="slope-stage">
        <video id="run-video" autoplay muted playsinline hidden></video>
        <div id="game-host"></div>
        <div id="run-overlay" class="run-overlay"><span id="run-announcement" role="status">Loading slope…</span></div>
      </div>
      <div class="hud"><span>Score <strong id="hud-score">0</strong></span><span>Time <strong id="hud-time">60s</strong></span></div>
      <div class="run-controls"><button id="pause-run" disabled>Pause</button><span id="run-sound"></span></div>
      <div class="run-exits"><button id="switch-keyboard" hidden>${touch?'Switch to Touch':'Use Keyboard Now'}</button><button data-screen="home">Home</button></div>
      <div class="steering" hidden><button data-steer="-1" aria-label="Steer left">◀</button><button data-steer="1" aria-label="Steer right">▶</button></div>
      <aside class="recovery" hidden><p id="run-tracking-status" role="status"></p><progress id="reacquire-progress" aria-label="Hold centered" max="1" value="0" hidden></progress>
      <button class="text-button" data-screen="camera">Recalibrate</button></aside>
    </section>`,
  results: `
    <section class="panel results-panel" aria-labelledby="result-title">
      <h1 id="result-title" tabindex="-1"></h1>
      <p id="result-player"></p><p id="result-reason" class="notice"></p>
      <dl class="result-stats"><div><dt>Score</dt><dd id="result-score"></dd></div><div><dt>Gates passed</dt><dd id="result-gates"></dd></div><div><dt>Clean jumps</dt><dd id="result-jumps"></dd></div><div><dt>Action bonus</dt><dd id="result-bonus"></dd></div><div><dt>Active survival</dt><dd id="result-time"></dd></div></dl>
      <button class="primary" data-screen="leaderboard">Continue to Leaderboard</button>
      <p id="result-save-status" class="save-status" role="status"></p>
      <div class="actions"><button id="retry-score" hidden>Retry save</button><button id="play-again">Play Again</button><button data-screen="home">Home</button></div>
    </section>`,
  leaderboard: `
    <section class="panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">Leaderboard</h1>
      <p id="board-source">Shared scores · all players</p>
      <p id="leaderboard-status" class="save-status" role="status" aria-live="polite"></p>
      <div id="leaderboard-content"></div>
      <nav id="pages" class="actions" aria-label="Score pages" hidden><button id="prev-page" class="secondary">Previous</button><span id="page-number" role="status"></span><button id="next-page" class="secondary">Next</button></nav>
      <div class="actions"><button id="retry-board" hidden>Retry leaderboard</button><button class="primary" data-screen="home">Back to Home</button></div>
    </section>`,
};

function render(next = 'home', focus = true) {
  clearTimeout(resultsTimer);
  if (next === 'game' && validatePlayerName(playerName).error) next = 'home';
  if (next === 'home') {
    playerName = '';
    lastResult = null;
    inputMode = 'keyboard';
  }
  if (next === 'keyboard' || next === 'home') inputMode = 'keyboard';
  if (next === 'game' && inputMode === 'camera' && (!cameraStream || !calibration.neutral)) next = 'camera';
  const preserveVision = next === 'game' && inputMode === 'camera';
  if (preserveVision) tracker?.stop();
  else stopVision();
  if (next === 'camera') inputMode = 'camera';
  gameGeneration += 1;
  activeGame?.destroy();
  activeGame = null;
  if (!preserveVision) camera.stop();
  const oldVideo = document.querySelector('video');
  if (oldVideo) oldVideo.srcObject = null;
  removeParticles();
  screen = next;
  boardRequest++;
  app.innerHTML = `
    <div class="app-shell${next === 'game' ? ' is-playing' : ''}">
      ${next === 'game' ? '' : `<header class="site-header">
        <button class="home-link" data-screen="home" aria-label="Home">GDG AAUP</button>
        ${soundButton()}
      </header>`}
      <span id="sound-help" hidden>Toggle game sounds</span>
      <div class="screen-content">${next === 'home' ? homeMarkup : screens[next]}</div>
    </div>`;
  if (next === 'home') {
    removeParticles = mountParticles(app.querySelector('.app-shell'));
    document.querySelector('#player-name').value = playerName;
    updateName(false);
  }
  if (next === 'camera') document.querySelector('#player-greeting').textContent = `Ready, ${playerName}?`;
  if (next === 'game') {
    document.querySelector('.steering').hidden=!touch || preserveVision;
    document.querySelector('#run-sound').innerHTML = soundButton();
    if (preserveVision) {
      document.querySelector('#switch-keyboard').hidden = false;
      const video = document.querySelector('#run-video');
      video.srcObject = cameraStream;
      void video.play().then(() => { if (video.isConnected) tracker?.attach(video); }).catch(() => {
        if (video.isConnected && video.srcObject === cameraStream) visionFailure();
      });
    }
    void startGame(gameGeneration);
  }
  if (next === 'leaderboard') { scorePage = 0; void loadShared(); }
  if (focus) document.querySelector('#screen-title').focus();
}

function showResults(result) {
    screen = 'results';
    stopVision(); camera.stop();
    document.querySelector('#run-video').srcObject = null;
    const game = document.querySelector('.game-panel');
    game.inert = true;
    game.classList.add('ended');
    const layer = document.createElement('div');
    layer.className = `finish-layer ${result.reason === 'crash' ? 'crashed' : 'finished'}`;
    layer.innerHTML = screens.results;
    game.after(layer);
    lastResult = {...result, name:playerName, submission:'idle'};
    const title = document.querySelector('#result-title');
    title.textContent = result.reason === 'crash' ? 'CRASHED' : 'FINISHED!';
    // Keep the speaker reachable during the crossing and on the results card.
    const toggle = document.querySelector('#sound-toggle');
    layer.append(toggle);
    if(result.reason==='time'){
      const panel=layer.querySelector('.results-panel');
      panel.hidden=true;
      const burst=document.createElement('div');
      burst.className='finish-burst';
      burst.setAttribute('role','status');
      burst.textContent='★  Across the line!  ★';
      layer.append(burst);
      resultsTimer=setTimeout(()=>{
        burst.remove(); panel.hidden=false; title.focus(); audio.cue('results');
      },800);
    } else {
      title.focus();
      resultsTimer=setTimeout(()=>audio.cue('results'),380);
    }
    document.querySelector('#result-player').textContent = playerName;
    const crashLabels = { tree: 'Hit a tree', log: 'Hit a fallen log' };
    document.querySelector('#result-reason').textContent = lastResult.reason === 'crash'
      ? crashLabels[lastResult.crashType]
      : 'You skied for 60 active seconds!';
    document.querySelector('#result-score').textContent = String(lastResult.score);
    document.querySelector('#result-gates').textContent = String(lastResult.gatesPassed);
    document.querySelector('#result-jumps').textContent = String(lastResult.jumpsCleared);
    document.querySelector('#result-bonus').textContent = `+${lastResult.actionBonus}`;
    document.querySelector('#result-time').textContent = `${(lastResult.activeMs / 1000).toFixed(2)}s`;
    submitScore(lastResult);
}

function submitScore(run) {
  if (!run || !['idle','failed'].includes(run.submission)) return;
  run.submission = 'pending';
  const label = document.querySelector('#result-save-status');
  const retry = document.querySelector('#retry-score');
  retry.hidden = true;
  label.textContent = 'Sending score…';
  pendingSubmission = api('runs', { method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:run.name,score:run.score,activeMs:Math.round(run.activeMs)}) })
    .then(reply => {
      if (reply.ok !== true || typeof reply.improved !== 'boolean') throw new Error();
      run.submission = 'confirmed';
      label.textContent = reply.improved ? 'Best score saved!' : 'Your shared best stays on the board.';
    }).catch(() => {
      run.submission = 'failed';
      label.textContent = 'Couldn’t confirm your score.';
      retry.hidden = false;
    });
}

let scorePage = 0;
async function loadShared() {
  const request = ++boardRequest;
  const status = document.querySelector('#leaderboard-status');
  const content = document.querySelector('#leaderboard-content');
  content.replaceChildren();
  status.textContent = 'Loading shared scores…';
  document.querySelector('#pages').hidden = true;
  document.querySelector('#retry-board').hidden = true;
  try {
    await pendingSubmission;
    const data = await api(`leaderboard?page=${scorePage}`);
    if (request !== boardRequest) return;
    if (!Array.isArray(data.entries) || !Number.isSafeInteger(data.total)) throw new Error();
    updateLeaderboardScreen(data);
  } catch {
    if (request !== boardRequest) return;
    status.textContent = 'Shared scores unavailable.';
    document.querySelector('#retry-board').hidden = false;
  }
}
function updateLeaderboardScreen(data) {
  if (screen !== 'leaderboard') return;
  const status = document.querySelector('#leaderboard-status');
  const content = document.querySelector('#leaderboard-content');
  const pageSize = 4;
  const pages = Math.ceil(data.total / pageSize);
  scorePage = Math.max(0, Math.min(scorePage, pages - 1));
  document.querySelector('#pages').hidden = pages <= 1;
  document.querySelector('#page-number').textContent = `${scorePage + 1} / ${pages}`;
  document.querySelector('#prev-page').disabled = scorePage === 0;
  document.querySelector('#next-page').disabled = scorePage >= pages - 1;
  status.textContent = '';
  content.replaceChildren();
  if (!data.entries.length) {
    status.textContent = 'Finish a run to set the first shared score.';
    return;
  }
  const table = document.createElement('table');
  table.className = 'leaderboard-table';
  table.innerHTML = '<thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Score</th><th scope="col">Survival</th></tr></thead>';
  const body = document.createElement('tbody');
  for (const entry of data.entries) {
    const row = document.createElement('tr');
    if (entry.rank <= 5) row.className = 'top-rank';
    const rank = document.createElement('th');
    rank.scope = 'row';
    const lastTwo = entry.rank % 100;
    const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : (['th','st','nd','rd'][entry.rank % 10] ?? 'th');
    rank.textContent = `${entry.rank}${suffix}`;
    const name = document.createElement('td');
    name.textContent = entry.name;
    const score = document.createElement('td');
    score.textContent = String(entry.score);
    const survival = document.createElement('td');
    survival.textContent = `${(entry.activeMs / 1000).toFixed(2)}s`;
    row.append(rank, name, score, survival);
    body.append(row);
  }
  table.append(body);
  content.append(table);
}

async function startGame(generation) {
  try {
    const { mountSkiGame } = await import('./game/SkiGame.js');
    if (generation !== gameGeneration || screen !== 'game') return;
    let finishHandled = false;
    activeGame = mountSkiGame(document.querySelector('#game-host'), {
      audio,
      getControl: () => inputMode === 'camera' ? currentHeadControl() : null,
      onSnapshot: updateRun,
      onFinish: (result) => {
        if (finishHandled || generation !== gameGeneration || screen !== 'game') return;
        finishHandled = true;
        showResults(result);
      },
    });
  } catch {
    if (generation !== gameGeneration || screen !== 'game') return;
    document.querySelector('#run-announcement').textContent = 'The slope could not load. Return Home and retry.';
  }
}

function updateRun(snapshot) {
  if (screen !== 'game') return;
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element.textContent !== value) element.textContent = value;
  };
  setText('hud-score', String(snapshot.score));
  setText('hud-time', `${Math.ceil(snapshot.remainingMs / 1000)}s`);
  const stage = document.querySelector('.slope-stage');
  stage.dataset.x = String(snapshot.x);
  stage.dataset.speed = String(snapshot.speed);
  stage.dataset.phase = snapshot.phase;
  stage.dataset.activeMs = String(snapshot.activeMs);
  stage.dataset.gates = String(snapshot.gatesPassed);
  stage.dataset.actionBonus = String(snapshot.actionBonus);
  stage.dataset.jumps = String(snapshot.jumpsCleared);
  const pause = document.querySelector('#pause-run');
  pause.disabled = snapshot.phase === 'finished';
  pause.textContent = snapshot.phase === 'paused' ? 'Resume' : 'Pause';
  const head = inputMode === 'camera' ? currentHeadControl() : null;
  document.querySelector('.recovery').hidden = !head || head.state === 'tracking';
  if (head) {
    const descriptions = {
      grace: 'Center your face.',
      lost: 'Tracking lost. Center your face.',
      reacquiring: 'Hold centered and still.',
      ready: 'Ready! Select Resume.',
    };
    const prompt=descriptions[head.state] ?? `Tracking unavailable. Use ${manual.toLowerCase()} or recalibrate.`;
    if (head.state !== stage.dataset.tracking && ['lost','ready'].includes(head.state))
      audio.cue(head.state==='ready'?'ready':'retry');
    stage.dataset.tracking=head.state;
    setText('run-tracking-status', prompt);
    const reacquireProgress = document.querySelector('#reacquire-progress');
    const showProgress = ['lost', 'reacquiring', 'ready'].includes(head.state);
    reacquireProgress.hidden = !showProgress;
    reacquireProgress.value = head.progress;
    if (snapshot.phase === 'paused') pause.disabled = !(head.canResume || head.state === 'tracking');
  }
  const counting = snapshot.phase === 'countdown';
  if (counting) stage.dataset.startAt = String(snapshot.activeMs);
  const elapsed = snapshot.activeMs - Number(stage.dataset.startAt);
  const go = snapshot.phase === 'playing' && elapsed < 1000;
  const message = counting ? String(snapshot.countdown) : go ? 'GO!'
    : snapshot.phase === 'paused' ? 'Paused' : '';
  document.querySelector('#run-overlay').hidden = !message;
  const announcement = document.querySelector('#run-announcement');
  if (announcement.textContent !== message) {
    announcement.textContent = message;
    announcement.classList.toggle('start-signal', message === 'GO!');
  }
  if (counting || go) {
    const beat = go ? elapsed/1000 : 1 - (snapshot.countdownMs - (snapshot.countdown-1)*1000)/1000;
    const opacity = Math.min(1,beat*10,(1-beat)*5);
    announcement.style.setProperty('--beat-opacity',String(opacity));
    announcement.style.setProperty('--beat-scale',String(.94+.06*Math.min(1,beat*6)));
  }
}

function updateName(showError = true) {
  const input = document.querySelector('#player-name');
  const result = validatePlayerName(input.value);
  document.querySelector('#play').disabled = Boolean(result.error);
  document.querySelector('#name-error').textContent = showError ? result.error : '';
  input.setAttribute('aria-invalid', String(showError && Boolean(result.error)));
  return result;
}

function updateCamera({ state, message, stream }) {
  if (screen === 'game' && inputMode === 'camera' && state !== 'ready') { visionFailure(); return; }
  if (screen !== 'camera') return;
  const status = document.querySelector('#camera-status');
  if (state==='error' || state==='unsupported') audio.cue('retry');
  const video = document.querySelector('#camera-video');
  const enable = document.querySelector('#enable-camera');
  status.textContent = touch ? message.replace(/keyboard/gi,'touch controls') : message;
  status.dataset.state = state;
  enable.disabled = state === 'loading' || state === 'ready';
  enable.hidden = enable.disabled;
  document.querySelector('#stop-camera').hidden = !['loading', 'ready'].includes(state);
  video.srcObject = stream ?? null;
  if (state === 'ready') {
    cameraStream = stream;
    video.play().then(() => { if (video.isConnected && video.srcObject === stream) void beginTracking(video); }).catch(() => {
      if (screen === 'camera' && video.isConnected && video.srcObject === stream) {
        camera.stop();
        updateCamera({ state: 'error', message: 'The video preview could not start. Retry or choose keyboard.' });
      }
    });
  } else {
    stopVision();
    document.querySelector('#calibrate').hidden = true;
    document.querySelector('#meter-label').hidden = true;
    document.querySelector('#calibration-progress').hidden = true;
    document.querySelector('#start-camera-run').hidden = true;
    document.querySelector('#start-camera-run').disabled = true;
    document.querySelector('#calibration-progress').value = 0;
    document.querySelector('#head-meter').value = 0;
    document.querySelector('#tracking-status').textContent = '';
  }
}

function stopVision() {
  visionGeneration += 1;
  try { tracker?.close(); } catch { /* A failed WASM runtime must not prevent camera cleanup. */ }
  tracker = null;
  cameraStream = null;
  calibration.reset();
  steering.reset();
  trackingGuard.reset();
  calibrating = false;
  needsCalibration = true;
  latestFace = null;
  tracking = { valid: false, direction: 0, timestamp: -Infinity };
}

function currentHeadControl() {
  const guard = trackingGuard.snapshot(performance.now());
  return {
    ...guard,
    valid: guard.state === 'tracking' || guard.state === 'grace',
    direction: guard.state === 'tracking' && tracking.valid ? tracking.direction : 0,
  };
}

function visionFailure() {
  stopVision();
  camera.stop();
  activeGame?.pause();
  if (screen === 'camera') {
    updateCamera({ state: 'error', message: 'Tracking failed. Enable Camera to retry.' });
  } else if (screen === 'game') {
    document.querySelector('#run-video').srcObject = null;
  }
}

async function beginTracking(video) {
  const generation = ++visionGeneration;
  document.querySelector('#tracking-status').textContent = 'Loading face tracking…';
  try {
    const loaded = await loadFaceTracker({ onFrame: receiveFace, onError: visionFailure });
    if (generation !== visionGeneration || !video.isConnected) { loaded.close(); return; }
    tracker?.close();
    tracker = loaded;
    beginCalibration();
    tracker.attach(video);
  } catch { if (generation === visionGeneration) visionFailure(); }
}

function beginCalibration() {
  calibration.reset(); steering.reset(); calibrating = true; needsCalibration = true;
  document.querySelector('#tracking-status').textContent = 'Center your face';
  document.querySelector('#calibration-progress').hidden = false;
  document.querySelector('#calibration-progress').value = 0;
  document.querySelector('#start-camera-run').disabled = true;
  document.querySelector('#start-camera-run').hidden = true;
  document.querySelector('#calibrate').hidden = true;
  document.querySelector('#meter-label').hidden = true;
}

function receiveFace({ face, timestamp }) {
  if (!['camera', 'game'].includes(screen)) return;
  latestFace = face;
  if (screen === 'camera' && calibrating) {
    const result = calibration.sample(face, timestamp);
    document.querySelector('#calibration-progress').value = result.progress;
    if (result.ready) {
      audio.cue('ready');
      calibrating = false; needsCalibration = false; steering.reset();
      document.querySelector('#calibration-progress').hidden = true;
      document.querySelector('#meter-label').hidden = false;
      document.querySelector('#calibrate').hidden = false;
      document.querySelector('#start-camera-run').hidden = false;
    }
  }
  const mapped = steering.update(face, calibration.neutral, timestamp);
  tracking = { ...mapped, timestamp };
  if (screen === 'camera') {
    document.querySelector('#head-meter').value = mapped.valid ? mapped.direction : 0;
    document.querySelector('#start-camera-run').disabled = !mapped.valid || needsCalibration;
    const status = document.querySelector('#tracking-status');
    const prompt = calibrating
      ? (document.querySelector('#calibration-progress').value > 0 ? 'Hold still for 2 seconds' : 'Center your face')
      : mapped.valid ? 'Move your head left or right to steer.' : 'Center your face';
    if (status.textContent !== prompt) status.textContent = prompt;
  } else {
    trackingGuard.observe(face, timestamp);
  }
}

app.addEventListener('input', (event) => {
  if (event.target.id === 'player-name') {
    playerName = event.target.value;
    updateName();
  }
});
app.addEventListener('focusout', (event) => {
  if (event.target.id === 'player-name') {
    const result = updateName();
    event.target.value = result.name;
    playerName = result.name;
  }
});
app.addEventListener('submit', (event) => {
  event.preventDefault();
  const result = updateName();
  if (result.error) return;
  playerName = result.name;
  audio.cue('button');
  render('camera');
});
app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (!['sound-toggle','pause-run','play'].includes(button.id)) audio.cue('button');
  if (button.dataset.screen) {
    render(button.dataset.screen);
  } else if (button.id === 'retry-board') {
    void loadShared();
  } else if (button.id === 'retry-score') {
    submitScore(lastResult);
  } else if (button.id === 'next-page' || button.id === 'prev-page') {
    scorePage += button.id === 'next-page' ? 1 : -1;
    void loadShared();
  } else if (button.id === 'play-again') {
    lastResult = null;
    render(inputMode === 'camera' ? 'camera' : 'game');
  } else if (button.id === 'pause-run') {
    if (inputMode === 'camera' && document.querySelector('.slope-stage')?.dataset.phase === 'paused') {
      const guard = trackingGuard.snapshot(performance.now());
      if (guard.canResume) {
        trackingGuard.resume(performance.now());
        steering.reset();
        activeGame?.togglePause();
      } else if (guard.state === 'tracking') {
        activeGame?.togglePause();
      }
    } else {
      activeGame?.togglePause();
    }
  } else if (button.id === 'enable-camera') {
    void camera.start();
  } else if (button.id === 'stop-camera') {
    camera.stop();
    updateCamera({ state: 'idle', message: 'Center your face' });
  } else if (button.id === 'calibrate') {
    beginCalibration();
  } else if (button.id === 'start-camera-run') {
    if (!needsCalibration && tracking.valid
      && trackingGuard.arm(latestFace, calibration.neutral, performance.now())) {
      render('game');
    }
  } else if (button.id === 'switch-keyboard') {
    inputMode = 'keyboard'; stopVision(); camera.stop();
    document.querySelector('.steering').hidden=!touch;
    document.querySelector('#run-video').srcObject = null;
    button.hidden = true;
  } else if (button.id === 'sound-toggle') {
    muted = !audio.enable(muted);
    if (!muted) audio.cue('button');
    button.setAttribute('aria-label', muted ? 'Sound: Off' : 'Sound: On');
    button.setAttribute('aria-pressed', String(!muted));
  }
});
window.addEventListener('pagehide', () => { clearTimeout(resultsTimer); audio.silence(); stopVision(); camera.stop(); activeGame?.destroy(); activeGame = null; gameGeneration += 1; });
window.addEventListener('pageshow', (event) => { if (event.persisted) render('home'); });
if (import.meta.hot) import.meta.hot.dispose(() => { clearTimeout(resultsTimer); stopVision(); camera.stop(); activeGame?.destroy(); audio.dispose(); removeParticles(); gameGeneration += 1; });
render('home', false);
