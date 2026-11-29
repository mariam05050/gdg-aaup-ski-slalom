import './style.css';
import { mountParticles } from './particles.js';
import { validatePlayerName } from './playerName.js';
import { createLeaderboard } from './leaderboard.js';
import { createCameraController } from './vision/camera.js';
import { createCalibration, createSteering, createTrackingGuard } from './vision/calibration.js';
import { loadFaceTracker } from './vision/faceTracking.js';

const app = document.querySelector('#app');
let screen = 'home';
let playerName = '';
let muted = true;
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
const leaderboard = createLeaderboard({ storage: () => window.localStorage });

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
        <li><b>Steer.</b> Move your head left or right, or use ← → or A / D. Press P to pause.</li>
        <li><b>Score.</b> Ski between the poles for +10. Take yellow ramps over logs for +5.</li>
        <li><b>Dodge.</b> Trees, rocks and unjumped logs end your run. Steer against a slide on blue ice.</li>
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
            <button class="secondary" data-screen="keyboard">Play with Keyboard</button>
          </div>
          <div class="actions">
            <button id="calibrate" class="text-button" hidden>Recalibrate</button>
            <button id="stop-camera" class="text-button" hidden>Turn Camera Off</button>
          </div>
          <p class="small">Video stays here. No recording or microphone.</p>
    </section>`,
  keyboard: `
    <section class="panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">Keyboard mode</h1>
      <p>Use <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> to steer. Press <kbd>P</kbd> to pause.</p>
      <p class="notice">Aim between the poles. Watch out for trees and rocks!</p>
      <button class="primary" data-screen="game">Start Run</button>
      <div class="actions"><button class="secondary" data-screen="camera">Camera Setup</button><button class="secondary" data-screen="home">Back to Home</button></div>
    </section>`,
  game: `
    <section class="game-panel" aria-labelledby="screen-title">
      <div class="run-heading"><h1 id="screen-title" tabindex="-1">Head-Tilt Ski Slalom</h1><span id="run-mode">KEYBOARD RUN</span></div>
      <div class="hud" aria-label="Run status">
        <div>Score <strong id="hud-score">0</strong></div>
        <div>Time <strong id="hud-time">60s</strong></div>
        <div>Speed <strong id="hud-speed">220 px/s</strong></div>
        <div>Action <strong id="hud-action">Ready</strong></div>
        <div>Tracking <strong id="hud-tracking">Keyboard · camera off</strong></div>
      </div>
      <aside id="run-camera" class="run-camera" hidden>
        <div class="camera-preview"><video id="run-video" autoplay muted playsinline aria-label="Your mirrored camera preview"></video><div class="face-guide" aria-hidden="true"></div></div>
        <div><p id="run-tracking-status" role="status">Camera steering</p><label for="run-head-meter">Left ← Head position → Right</label><meter id="run-head-meter" min="-1" max="1" value="0">Center</meter>
        <label id="reacquire-label" for="reacquire-progress" hidden>Hold centered to reacquire</label><progress id="reacquire-progress" max="1" value="0" hidden></progress>
        <button id="switch-keyboard" class="secondary">Use Keyboard Now</button><button class="text-button" data-screen="camera">Recalibrate — new run</button></div>
      </aside>
      <div class="slope-stage">
        <div id="game-host"></div>
        <span id="action-feedback" class="action-feedback" role="status" hidden></span>
        <div id="run-overlay" class="run-overlay"><span id="run-announcement" role="status">Loading slope…</span></div>
      </div>
      <div class="run-controls">
        <p><kbd>←</kbd> <kbd>→</kbd> / <kbd>A</kbd> <kbd>D</kbd> steer · <kbd>P</kbd> pause</p>
        <div><button id="pause-run" class="secondary" disabled>Pause</button> <button class="secondary" data-screen="home">Home</button></div>
      </div>
      <label class="position-label" for="skier-position">Skier position <meter id="skier-position" min="-330" max="330" value="0">Center</meter></label>
    </section>`,
  results: `
    <section class="panel results-panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">Your run</h1>
      <p id="result-player"></p><p id="result-reason" class="notice"></p>
      <dl class="result-stats"><div><dt>Score</dt><dd id="result-score"></dd></div><div><dt>Gates passed</dt><dd id="result-gates"></dd></div><div><dt>Clean jumps</dt><dd id="result-jumps"></dd></div><div><dt>Action bonus</dt><dd id="result-bonus"></dd></div><div><dt>Active survival</dt><dd id="result-time"></dd></div></dl>
      <p id="result-save-status" class="save-status" role="status"></p>
      <div class="actions"><button id="play-again" class="primary">Play Again</button><button class="secondary" data-screen="home">Home</button><button class="secondary" data-screen="leaderboard">Leaderboard</button></div>
    </section>`,
  leaderboard: `
    <section class="panel" aria-labelledby="screen-title">
      <h1 id="screen-title" tabindex="-1">Leaderboard</h1>
      <p>Personal bests on this browser.</p>
      <p id="leaderboard-status" class="save-status" role="status" aria-live="polite"></p>
      <div id="leaderboard-content"></div>
      <nav id="pages" class="actions" aria-label="Score pages" hidden><button id="prev-page" class="secondary">Previous</button><span id="page-number" role="status"></span><button id="next-page" class="secondary">Next</button></nav>
      <div class="actions"><button class="primary" data-screen="home">Back to Home</button><button id="clear-leaderboard" class="danger-button">Clear Leaderboard</button></div>
      <div id="clear-confirmation" class="clear-confirmation" role="alertdialog" aria-labelledby="clear-title" aria-describedby="clear-description" hidden>
        <h2 id="clear-title">Clear this browser’s leaderboard?</h2>
        <p id="clear-description">This deletes only Head-Tilt Ski Slalom scores from this browser. It cannot be undone.</p>
        <div class="actions"><button id="confirm-clear" class="danger-button">Confirm Clear</button><button id="cancel-clear" class="secondary">Cancel</button></div>
      </div>
    </section>`,
};

function render(next = 'home', focus = true) {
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
  app.innerHTML = `
    <div class="app-shell${next === 'game' ? ' is-playing' : ''}">
      <header class="site-header">
        <button class="home-link" data-screen="home" aria-label="Home">GDG AAUP</button>
        <button id="sound-toggle" class="sound-toggle" aria-pressed="${!muted}" aria-describedby="sound-help">${muted ? 'Sound: Off' : 'Sound: On'}</button>
      </header>
      <span id="sound-help" hidden>Sound preference only; effects are disabled.</span>
      <div class="screen-content">${next === 'home' ? homeMarkup : screens[next]}</div>
    </div>`;
  if (next === 'home') {
    removeParticles = mountParticles(app.querySelector('.app-shell'));
    document.querySelector('#player-name').value = playerName;
    updateName(false);
  }
  if (next === 'camera') document.querySelector('#player-greeting').textContent = `Ready, ${playerName}?`;
  if (next === 'game') {
    if (preserveVision) {
      document.querySelector('#run-mode').textContent = 'CAMERA RUN';
      document.querySelector('#run-camera').hidden = false;
      const video = document.querySelector('#run-video');
      video.srcObject = cameraStream;
      void video.play().then(() => { if (video.isConnected) tracker?.attach(video); }).catch(() => {
        if (video.isConnected && video.srcObject === cameraStream) visionFailure();
      });
    }
    void startGame(gameGeneration);
  }
  if (next === 'results' && lastResult) {
    document.querySelector('#result-player').textContent = playerName;
    const crashLabels = { tree: 'Tree', rock: 'Rock', log: 'Fallen log' };
    document.querySelector('#result-reason').textContent = lastResult.reason === 'crash'
      ? `${crashLabels[lastResult.crashType] ?? 'Obstacle'} crash — your run ended at first contact.`
      : 'Time’s up — 60 active seconds completed!';
    document.querySelector('#result-score').textContent = String(lastResult.score);
    document.querySelector('#result-gates').textContent = String(lastResult.gatesPassed);
    document.querySelector('#result-jumps').textContent = String(lastResult.jumpsCleared);
    document.querySelector('#result-bonus').textContent = `+${lastResult.actionBonus}`;
    document.querySelector('#result-time').textContent = `${(lastResult.activeMs / 1000).toFixed(2)}s`;
    document.querySelector('#result-save-status').textContent = resultSaveMessage(lastResult.save);
  }
  if (next === 'leaderboard') { scorePage = 0; updateLeaderboardScreen(); }
  if (focus) document.querySelector('#screen-title').focus();
}

function resultSaveMessage(save) {
  if (!save?.ok) return `This result was not saved. ${save?.error ?? 'Browser storage is unavailable.'}`;
  if (save.status === 'saved') return 'Saved as your first local best on this browser.';
  if (save.status === 'updated') return 'New personal best saved on this browser.';
  return 'Completed result recorded, but your existing local best remains higher.';
}

let scorePage = 0;
function updateLeaderboardScreen(message = '') {
  if (screen !== 'leaderboard') return;
  const status = document.querySelector('#leaderboard-status');
  const content = document.querySelector('#leaderboard-content');
  const loaded = leaderboard.load();
  const pageSize = 4;
  const pages = Math.ceil(loaded.entries.length / pageSize);
  scorePage = Math.max(0, Math.min(scorePage, pages - 1));
  document.querySelector('#pages').hidden = pages <= 1;
  document.querySelector('#page-number').textContent = `${scorePage + 1} / ${pages}`;
  document.querySelector('#prev-page').disabled = scorePage === 0;
  document.querySelector('#next-page').disabled = scorePage >= pages - 1;
  status.textContent = message || loaded.error;
  content.replaceChildren();
  if (!loaded.ok || loaded.entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const mark = document.createElement('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '—';
    const heading = document.createElement('h2');
    heading.textContent = loaded.ok ? 'The mountain is waiting.' : 'Leaderboard unavailable.';
    const copy = document.createElement('p');
    copy.textContent = loaded.ok ? 'Finish a run to set the first local score.' : 'No saved scores are being displayed until the storage issue is resolved or cleared.';
    empty.append(mark, heading, copy);
    content.append(empty);
    return;
  }
  const table = document.createElement('table');
  table.className = 'leaderboard-table';
  table.innerHTML = '<thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Score</th><th scope="col">Survival</th></tr></thead>';
  const body = document.createElement('tbody');
  for (const entry of loaded.entries.slice(scorePage * pageSize, (scorePage + 1) * pageSize)) {
    const row = document.createElement('tr');
    if (entry.rank <= 5) row.className = 'top-rank';
    const rank = document.createElement('th');
    rank.scope = 'row';
    rank.textContent = `#${entry.rank}`;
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
      getControl: () => inputMode === 'camera' ? currentHeadControl() : null,
      onSnapshot: updateRun,
      onFinish: (result) => {
        if (finishHandled || generation !== gameGeneration || screen !== 'game') return;
        finishHandled = true;
        const save = leaderboard.saveAttempt({ name: playerName, score: result.score, activeMs: result.activeMs });
        lastResult = Object.freeze({ ...result, save });
        render('results');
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
  setText('hud-speed', `${Math.round(snapshot.speed)} px/s`);
  setText('hud-action', snapshot.airborne ? 'Airborne' : snapshot.sliding ? 'Ice slide'
    : snapshot.recovering ? 'Recovering' : 'Ready');
  document.querySelector('#skier-position').value = snapshot.x;
  const stage = document.querySelector('.slope-stage');
  stage.dataset.phase = snapshot.phase;
  stage.dataset.activeMs = String(snapshot.activeMs);
  stage.dataset.gates = String(snapshot.gatesPassed);
  stage.dataset.actionBonus = String(snapshot.actionBonus);
  stage.dataset.jumps = String(snapshot.jumpsCleared);
  const pause = document.querySelector('#pause-run');
  pause.disabled = snapshot.phase === 'finished';
  pause.textContent = snapshot.phase === 'paused' ? 'Resume' : 'Pause';
  const head = inputMode === 'camera' ? currentHeadControl() : null;
  setText('hud-tracking', head ? (head.valid ? 'Head position' : 'Tracking unavailable') : 'Keyboard · camera off');
  if (head) {
    const descriptions = {
      tracking: 'Tracking face position · identity not verified',
      grace: 'Tracking uncertain — steering held at center during the brief grace period.',
      lost: 'Tracking lost — return to the center. Keep other faces out of frame.',
      reacquiring: 'Tracking lost — return to the center. Hold centered and still until reacquisition completes.',
      ready: 'Tracking reacquired. Select Resume to continue with a 3-2-1 countdown.',
    };
    setText('run-tracking-status', descriptions[head.state] ?? 'Tracking unavailable. Use keyboard or recalibrate.');
    document.querySelector('#run-head-meter').value = head.state === 'tracking' ? head.direction : 0;
    const reacquireProgress = document.querySelector('#reacquire-progress');
    const reacquireLabel = document.querySelector('#reacquire-label');
    const showProgress = ['lost', 'reacquiring', 'ready'].includes(head.state);
    reacquireProgress.hidden = !showProgress;
    reacquireLabel.hidden = !showProgress;
    reacquireProgress.value = head.progress;
    if (snapshot.phase === 'paused') pause.disabled = !(head.canResume || head.state === 'tracking');
  }
  const message = snapshot.phase === 'countdown' ? String(snapshot.countdown)
    : snapshot.phase === 'paused' ? (head && !head.canResume && head.state !== 'tracking'
      ? 'Tracking lost — return to the center' : 'Paused — select Resume')
      : snapshot.phase === 'finished' ? (snapshot.reason === 'crash' ? 'CRASH!' : 'FINISH!')
        : snapshot.activeMs < 700 ? 'GO!' : '';
  document.querySelector('#run-overlay').hidden = !message;
  setText('run-announcement', message);
  const feedback = document.querySelector('#action-feedback');
  const showFeedback = snapshot.phase === 'playing' && Boolean(snapshot.feedback?.text);
  feedback.hidden = !showFeedback;
  if (showFeedback) {
    feedback.textContent = snapshot.feedback.text;
    feedback.dataset.tone = snapshot.feedback.tone;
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
  const video = document.querySelector('#camera-video');
  const enable = document.querySelector('#enable-camera');
  status.textContent = message;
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
  render('camera');
});
app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.screen) {
    render(button.dataset.screen);
  } else if (button.id === 'next-page' || button.id === 'prev-page') {
    scorePage += button.id === 'next-page' ? 1 : -1;
    updateLeaderboardScreen();
    if (button.disabled) document.querySelector('#pages button:enabled').focus();
  } else if (button.id === 'play-again') {
    lastResult = null;
    render(inputMode === 'camera' ? 'camera' : 'game');
  } else if (button.id === 'clear-leaderboard') {
    const confirmation = document.querySelector('#clear-confirmation');
    confirmation.hidden = false;
    document.querySelector('#cancel-clear').focus();
  } else if (button.id === 'cancel-clear') {
    document.querySelector('#clear-confirmation').hidden = true;
    document.querySelector('#leaderboard-status').textContent = 'Clear cancelled. Scores were not changed.';
    document.querySelector('#clear-leaderboard').focus();
  } else if (button.id === 'confirm-clear') {
    const cleared = leaderboard.clear();
    document.querySelector('#clear-confirmation').hidden = true;
    updateLeaderboardScreen(cleared.ok ? 'Leaderboard cleared from this browser.' : cleared.error);
    document.querySelector('#clear-leaderboard').focus();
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
    document.querySelector('#run-video').srcObject = null;
    document.querySelector('#run-camera').hidden = true;
    document.querySelector('#run-mode').textContent = 'KEYBOARD RUN';
  } else if (button.id === 'sound-toggle') {
    muted = !muted;
    button.textContent = muted ? 'Sound: Off' : 'Sound: On';
    button.setAttribute('aria-pressed', String(!muted));
  }
});
window.addEventListener('pagehide', () => { stopVision(); camera.stop(); activeGame?.destroy(); activeGame = null; gameGeneration += 1; });
window.addEventListener('pageshow', (event) => { if (event.persisted) render('home'); });
if (import.meta.hot) import.meta.hot.dispose(() => { stopVision(); camera.stop(); activeGame?.destroy(); removeParticles(); gameGeneration += 1; });
render('home', false);
