export const HEAD = Object.freeze({
  calibrationMs: 2000, minSamples: 20, maxSampleGapMs: 250,
  centerTolerance: 0.14, stableCenterRange: 0.018, stableWidthRatio: 0.12,
  minFaceWidth: 0.12, maxFaceWidth: 0.62,
  deadzone: 0.08, fullSteering: 0.6, smoothingMs: 120,
  maxDeltaMs: 100, staleMs: 200,
  lossGraceMs: 450, graceRecoveryMs: 150, reacquireMs: 900,
  maxPlayerOffset: 1.05, abruptCenterRatio: 0.42,
  abruptSizeRatio: 0.18, minTrackedSizeRatio: 0.68, maxTrackedSizeRatio: 1.42,
  reacquireCenterRatio: 0.32, reacquireSizeRatio: 0.22,
});
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export function validFace(face) {
  return Boolean(face && [face.x, face.y, face.width].every(Number.isFinite)
    && face.x >= 0.18 && face.x <= 0.82 && face.y >= 0.15 && face.y <= 0.85
    && face.width >= HEAD.minFaceWidth && face.width <= HEAD.maxFaceWidth);
}
export function createCalibration(options = {}) {
  const config = { ...HEAD, ...options };
  let samples = [];
  let neutral = null;
  function reset() { samples = []; neutral = null; }
  function sample(face, timestamp) {
    if (!validFace(face) || Math.abs(face.x - 0.5) > config.centerTolerance || !Number.isFinite(timestamp)) {
      reset();
      return { ready: false, progress: 0, message: 'Center your face in the guide, about an arm’s length away.' };
    }
    if (neutral) return { ready: true, progress: 1, neutral, message: 'Neutral position calibrated.' };
    const last = samples.at(-1);
    if (last && timestamp <= last.timestamp) return { ready: false, progress: (last.timestamp - samples[0].timestamp) / config.calibrationMs, message: 'Hold steady…' };
    if (last && timestamp - last.timestamp > config.maxSampleGapMs) samples = [];
    const first = samples[0];
    if (first && (Math.abs(face.x - first.x) > config.stableCenterRange || Math.abs(face.width / first.width - 1) > config.stableWidthRatio)) samples = [];
    samples.push({ ...face, timestamp });
    const progress = Math.min(1, (timestamp - samples[0].timestamp) / config.calibrationMs);
    if (progress >= 1 && samples.length >= config.minSamples) {
      neutral = { x: samples.reduce((sum, item) => sum + item.x, 0) / samples.length,
        width: samples.reduce((sum, item) => sum + item.width, 0) / samples.length };
      samples = [];
    }
    if (samples.length > 300) samples.splice(1, 1);
    return { ready: Boolean(neutral), progress, neutral, message: neutral ? 'Calibrated. Shift your head left and right to check the meter.' : 'Face forward and hold comfortably still for two seconds…' };
  }
  return { sample, reset, get neutral() { return neutral; } };
}
export function horizontalDisplacement(face, neutral) {
  // Unmirrored source video: mirrored screen-left is larger source x. No angles.
  return -(face.x - neutral.x) / neutral.width;
}
export function deadzoneDirection(displacement, config = HEAD) {
  const amount = Math.max(0, Math.abs(displacement) - config.deadzone);
  if (amount === 0) return 0;
  return Math.sign(displacement) * clamp(amount / (config.fullSteering - config.deadzone), 0, 1);
}
export function createSteering(options = {}) {
  const config = { ...HEAD, ...options };
  let direction = 0;
  let lastTime = null;
  function reset() { direction = 0; lastTime = null; }
  function update(face, neutral, timestamp) {
    if (!validFace(face) || !Number.isFinite(neutral?.x) || !(neutral?.width > 0) || face.width / neutral.width < 0.6 || face.width / neutral.width > 1.6 || !Number.isFinite(timestamp)) {
      reset();
      return { valid: false, direction: 0 };
    }
    const target = deadzoneDirection(horizontalDisplacement(face, neutral), config);
    const dt = lastTime === null ? 0 : clamp(timestamp - lastTime, 0, config.maxDeltaMs);
    direction += (target - direction) * (1 - Math.exp(-dt / config.smoothingMs));
    direction = clamp(direction, -1, 1);
    lastTime = timestamp;
    return { valid: true, direction, displacement: horizontalDisplacement(face, neutral) };
  }
  return { update, reset };
}

function uncertainReason(face, neutral, previous, config) {
  if (!validFace(face)) return 'Face missing or outside the player region.';
  const sizeRatio = face.width / neutral.width;
  if (sizeRatio < config.minTrackedSizeRatio || sizeRatio > config.maxTrackedSizeRatio) {
    return 'Face distance changed too much.';
  }
  if (Math.abs(face.x - neutral.x) / neutral.width > config.maxPlayerOffset) {
    return 'Face moved outside the calibrated player region.';
  }
  if (previous) {
    if (Math.abs(face.x - previous.x) / neutral.width > config.abruptCenterRatio) {
      return 'Face position changed abruptly.';
    }
    if (Math.abs(face.width / previous.width - 1) > config.abruptSizeRatio) {
      return 'Face size changed abruptly.';
    }
  }
  return '';
}

function centeredForReacquisition(face, neutral, previous, config) {
  if (uncertainReason(face, neutral, previous, config)) return false;
  return Math.abs(face.x - neutral.x) / neutral.width <= config.reacquireCenterRatio
    && Math.abs(face.width / neutral.width - 1) <= config.reacquireSizeRatio;
}

// Conservative booth state. It cannot identify a person; it only rejects
// discontinuities and requires a stable return near the calibrated baseline.
export function createTrackingGuard(options = {}) {
  const config = { ...HEAD, ...options };
  let state = 'idle';
  let neutral = null;
  let lastFrameAt = null;
  let lastAccepted = null;
  let candidate = null;
  let suspectSince = null;
  let recoverySince = null;
  let reacquireSince = null;
  let reason = '';

  function snapshot(now = lastFrameAt) {
    if (state === 'tracking' && lastFrameAt !== null && Number.isFinite(now)
      && now - lastFrameAt > config.staleMs) {
      beginGrace(lastFrameAt + config.staleMs, 'Video frames stopped arriving.');
    }
    if (state === 'grace' && Number.isFinite(now) && now - suspectSince >= config.lossGraceMs) {
      state = 'lost';
      recoverySince = null;
      reacquireSince = null;
      candidate = null;
    }
    return {
      state,
      reason,
      steeringAllowed: state === 'tracking',
      canResume: state === 'ready',
      progress: state === 'reacquiring' && Number.isFinite(now)
        ? clamp((now - reacquireSince) / config.reacquireMs, 0, 1) : state === 'ready' ? 1 : 0,
    };
  }

  function beginGrace(timestamp, nextReason) {
    if (state !== 'grace') suspectSince = timestamp;
    state = 'grace';
    reason = nextReason;
    recoverySince = null;
  }

  function arm(face, baseline, timestamp) {
    reset();
    if (!validFace(face) || !baseline || !Number.isFinite(timestamp)) return false;
    neutral = { ...baseline };
    lastFrameAt = timestamp;
    lastAccepted = { ...face };
    candidate = { ...face };
    state = 'tracking';
    return true;
  }

  function observe(face, timestamp) {
    if (state === 'idle' || !Number.isFinite(timestamp) || timestamp <= lastFrameAt) {
      return snapshot(timestamp);
    }
    lastFrameAt = timestamp;
    if (state === 'tracking' || state === 'grace') {
      const nextReason = uncertainReason(face, neutral, lastAccepted, config);
      if (nextReason) {
        beginGrace(timestamp, nextReason);
        return snapshot(timestamp);
      }
      if (state === 'grace') {
        if (recoverySince === null) recoverySince = timestamp;
        if (timestamp - recoverySince < config.graceRecoveryMs) return snapshot(timestamp);
      }
      state = 'tracking';
      reason = '';
      suspectSince = null;
      recoverySince = null;
      lastAccepted = { ...face };
      candidate = { ...face };
      return snapshot(timestamp);
    }

    const centered = centeredForReacquisition(face, neutral, candidate, config);
    if (!centered) {
      state = 'lost';
      reason = validFace(face)
        ? 'Return to the calibrated center and hold still.'
        : 'Face missing or outside the player region.';
      reacquireSince = null;
      candidate = null;
      return snapshot(timestamp);
    }
    if (state === 'ready') {
      candidate = { ...face };
      reason = 'Tracking reacquired. Select Resume to continue.';
      return snapshot(timestamp);
    }
    if (state !== 'reacquiring') {
      state = 'reacquiring';
      reacquireSince = timestamp;
    }
    candidate = { ...face };
    reason = 'Hold centered and still to reacquire tracking.';
    if (timestamp - reacquireSince >= config.reacquireMs) {
      state = 'ready';
      reason = 'Tracking reacquired. Select Resume to continue.';
    }
    return snapshot(timestamp);
  }

  function resume(timestamp) {
    if (state !== 'ready' || !candidate || !Number.isFinite(timestamp)) return false;
    state = 'tracking';
    reason = '';
    lastFrameAt = timestamp;
    lastAccepted = { ...candidate };
    suspectSince = null;
    recoverySince = null;
    reacquireSince = null;
    return true;
  }

  function reset() {
    state = 'idle';
    neutral = null;
    lastFrameAt = null;
    lastAccepted = null;
    candidate = null;
    suspectSince = null;
    recoverySince = null;
    reacquireSince = null;
    reason = '';
  }

  return { arm, observe, snapshot, resume, reset, get state() { return state; } };
}
