import { GAME } from './config.js';

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const speedAt = (activeMs) => GAME.initialSpeed + (GAME.maxSpeed - GAME.initialSpeed) * clamp(activeMs / GAME.roundMs, 0, 1);
export const scoreOf = (round) => round.gatesPassed * GAME.gatePoints
  + Math.floor(round.activeMs / 1000) + round.actionBonus;

function setFeedback(round, text, tone = 'blue', duration = 700) {
  round.feedback = { text, tone };
  round.feedbackMs = duration;
}

export function createRound() {
  return {
    phase: 'countdown', countdownMs: GAME.countdownMs, activeMs: 0,
    x: 0, distance: 0, gatesPassed: 0, missedGates: 0,
    speed: GAME.initialSpeed, lastTimestamp: null, reason: null,
    entities: [], nextRow: GAME.firstRowDistance, previousGateX: 0, rowId: 0,
    courseLane: 0, courseLaneAt: 0, actionBonus: 0, jumpsStarted: 0,
    jumpsCleared: 0, nearMisses: 0, airborneMs: 0, airborneTotalMs: 0,
    sliding: false, recovering: false, slideVelocity: 0, feedback: null, feedbackMs: 0,
    crashType: null,
  };
}

function reachableShift(distance, margin = 0.78) {
  return GAME.steerSpeed * distance / GAME.maxSpeed * margin;
}

function reachableLane(from, at, desired, min = -170, max = 170) {
  const reach = reachableShift(Math.max(0, at.distance - from.distance));
  return clamp(desired, Math.max(min, from.x - reach), Math.min(max, from.x + reach));
}

function rockWall(at, safeLane, id, section = 'weave') {
  return [-225, -100, 100, 225]
    .map((offset, index) => ({
      type: 'rock', id: `${id}-${index}`, patternId: id, section,
      x: safeLane + offset, at, radius: GAME.rockRadius, safeLane, passed: false,
    }))
    .filter((rock) => Math.abs(rock.x) <= GAME.courseHalfWidth - GAME.rockRadius);
}

function spawnActionPattern(round, gate, random) {
  if (gate.id < GAME.actionStartRow) return [];
  const actions = [];
  const fromGate = { x: gate.x, distance: gate.at };
  const randomShift = (random() * 2 - 1) * 120;

  if (gate.id >= GAME.denseStartRow && gate.id % 5 === 0) {
    const firstAt = gate.at + 115;
    const firstLane = reachableLane(fromGate, { distance: firstAt }, gate.x + randomShift);
    actions.push(...rockWall(firstAt, firstLane, `dense-${gate.id}-a`, 'dense'));
    const secondAt = gate.at + 260;
    const secondLane = reachableLane({ x: firstLane, distance: firstAt }, { distance: secondAt }, gate.x - randomShift * 0.55);
    actions.push(...rockWall(secondAt, secondLane, `dense-${gate.id}-b`, 'dense'));
    round.courseLane = secondLane;
    round.courseLaneAt = secondAt;
    return actions;
  }

  if (gate.id % 3 === 0) {
    const at = gate.at + 190;
    const safeLane = reachableLane(fromGate, { distance: at }, gate.x + randomShift);
    actions.push(...rockWall(at, safeLane, `rocks-${gate.id}`));
    round.courseLane = safeLane;
    round.courseLaneAt = at;
  } else if (gate.id % 3 === 1) {
    const rampAt = gate.at + 105;
    const logAt = gate.at + 265;
    actions.push(
      { type: 'ramp', id: `ramp-${gate.id}`, x: gate.x, at: rampAt, width: GAME.rampWidth, used: false, safeLane: gate.x },
      { type: 'log', id: `log-${gate.id}`, x: 0, at: logAt, width: GAME.logWidth, judged: false, safeLane: gate.x },
    );
    round.courseLane = gate.x;
    round.courseLaneAt = logAt;
  } else {
    const at = gate.at + 80;
    const drift = (random() * 2 - 1) * GAME.iceDriftSpeed;
    actions.push({
      type: 'ice', id: `ice-${gate.id}`, x: gate.x, at, width: GAME.iceWidth,
      length: GAME.iceLength, drift, safeLane: gate.x,
    });
    round.courseLane = gate.x;
    round.courseLaneAt = at + GAME.iceLength;
  }
  return actions;
}

// Each row keeps the original gate/tree rules, then optionally adds an action
// pattern with a route capped against maximum speed and steering capability.
export function spawnRow(round, random = Math.random) {
  const gateAt = round.nextRow;
  const desired = round.previousGateX + (random() * 2 - 1) * GAME.maxGateShift;
  const laneReach = reachableShift(gateAt - round.courseLaneAt);
  const lower = Math.max(-170, round.previousGateX - GAME.maxGateShift, round.courseLane - laneReach);
  const upper = Math.min(170, round.previousGateX + GAME.maxGateShift, round.courseLane + laneReach);
  const x = clamp(desired, lower, upper);
  const id = round.rowId++;
  const gate = { type: 'gate', id, x, at: gateAt, width: GAME.gateWidth, judged: false, color: id % 2 ? 'blue' : 'red' };
  const clearance = GAME.gateWidth / 2 + GAME.treeRadius + GAME.playerRadius + 24;
  const trees = [-1, 1].map((side) => ({
    type: 'tree', id: `tree-${id}-${side}`, x: clamp(x + side * clearance, -GAME.courseHalfWidth, GAME.courseHalfWidth),
    at: gateAt, radius: GAME.treeRadius, passed: false,
  }));
  round.previousGateX = x;
  round.courseLane = x;
  round.courseLaneAt = gateAt;
  const actions = spawnActionPattern(round, gate, random);
  round.nextRow += GAME.rowSpacing;
  return [gate, ...trees, ...actions];
}

// Earliest segment/circle contact (0..1); relative longitudinal distance lets
// fast movement collide without tunneling between rendered frames.
export function collisionFraction(x0, y0, x1, y1, radius) {
  const c = x0 * x0 + y0 * y0 - radius * radius;
  if (c <= 0) return 0;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const a = dx * dx + dy * dy;
  if (!a) return null;
  const b = 2 * (x0 * dx + y0 * dy);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const t = (-b - Math.sqrt(discriminant)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

export function finishRound(round, reason) {
  if (round.phase === 'finished') return false;
  round.phase = 'finished';
  round.reason = reason;
  return true;
}

export function pauseRound(round) {
  if (!['playing', 'countdown'].includes(round.phase)) return false;
  round.phase = 'paused';
  round.lastTimestamp = null;
  return true;
}

export function resumeRound(round) {
  if (round.phase !== 'paused') return false;
  round.phase = 'countdown';
  round.countdownMs = GAME.countdownMs;
  round.lastTimestamp = null;
  return true;
}

function crossingFraction(entity, distance, travel) {
  if (!travel) return null;
  const crossing = (entity.at - distance) / travel;
  return crossing >= 0 && crossing <= 1 ? crossing : null;
}

export function stepRound(round, timestamp, direction = 0, random = Math.random) {
  if (!Number.isFinite(timestamp) || round.phase === 'finished' || round.phase === 'paused') return round;
  if (round.lastTimestamp === null) { round.lastTimestamp = timestamp; return round; }
  if (timestamp <= round.lastTimestamp) return round;
  const delta = Math.min(timestamp - round.lastTimestamp, GAME.maxDeltaMs);
  round.lastTimestamp = timestamp;
  if (round.phase === 'countdown') {
    round.countdownMs = Math.max(0, round.countdownMs - delta);
    if (round.countdownMs === 0) round.phase = 'playing';
    return round;
  }

  const dt = Math.min(delta, GAME.roundMs - round.activeMs);
  if (round.feedbackMs > 0) {
    round.feedbackMs = Math.max(0, round.feedbackMs - dt);
    if (round.feedbackMs === 0) round.feedback = null;
  }
  const wasAirborne = round.airborneMs > 0;
  round.airborneMs = Math.max(0, round.airborneMs - dt);
  if (wasAirborne && round.airborneMs === 0) setFeedback(round, 'LANDED', 'green', 520);
  const nextActive = round.activeMs + dt;
  // Integrate the linear speed ramp over the accepted active-time interval.
  const travel = (speedAt(round.activeMs) + speedAt(nextActive)) / 2 * dt / 1000;
  while (round.nextRow <= round.distance + travel + GAME.viewDistance) {
    round.entities.push(...spawnRow(round, random));
  }

  const sampleDistance = round.distance + travel / 2;
  const ice = round.entities.find((entity) => entity.type === 'ice'
    && sampleDistance >= entity.at && sampleDistance <= entity.at + entity.length
    && Math.abs(round.x - entity.x) <= entity.width / 2);
  if (ice) {
    if (!round.sliding) setFeedback(round, 'ICE SLIDE', 'blue', 650);
    round.sliding = true;
    round.recovering = false;
    round.slideVelocity = ice.drift;
  } else {
    if (round.sliding) {
      round.sliding = false;
      round.recovering = true;
      setFeedback(round, 'GRIP RESTORED', 'green', 520);
    }
    round.slideVelocity *= Math.exp(-dt / GAME.iceRecoveryMs);
    if (Math.abs(round.slideVelocity) < 1) {
      round.slideVelocity = 0;
      round.recovering = false;
    }
  }
  const steeringFactor = ice ? GAME.iceSteerFactor : 1;
  const lateralVelocity = clamp(direction, -1, 1) * GAME.steerSpeed * steeringFactor + round.slideVelocity;
  const nextX = clamp(round.x + lateralVelocity * dt / 1000, -GAME.courseHalfWidth, GAME.courseHalfWidth);

  for (const ramp of round.entities.filter((entity) => entity.type === 'ramp' && !entity.used)) {
    const crossing = crossingFraction(ramp, round.distance, travel);
    if (crossing === null) continue;
    ramp.used = true;
    const crossingX = round.x + (nextX - round.x) * crossing;
    if (Math.abs(crossingX - ramp.x) <= ramp.width / 2 - GAME.playerRadius) {
      round.airborneMs = GAME.jumpMs;
      round.airborneTotalMs = GAME.jumpMs;
      round.jumpsStarted += 1;
      setFeedback(round, 'AIRBORNE', 'blue', 480);
    }
  }

  let crashAt = null;
  let crashType = null;
  for (const entity of round.entities) {
    if (entity.type !== 'tree' && entity.type !== 'rock') continue;
    const t = collisionFraction(round.x - entity.x, entity.at - round.distance,
      nextX - entity.x, entity.at - round.distance - travel, (entity.radius ?? GAME.treeRadius) + GAME.playerRadius);
    if (t !== null && (crashAt === null || t < crashAt)) {
      crashAt = t;
      crashType = entity.type;
    }
  }
  for (const log of round.entities.filter((entity) => entity.type === 'log' && !entity.judged)) {
    const crossing = crossingFraction(log, round.distance, travel);
    if (crossing === null) continue;
    log.judged = true;
    const crossingX = round.x + (nextX - round.x) * crossing;
    if (Math.abs(crossingX - log.x) > log.width / 2 + GAME.playerRadius) continue;
    if (round.airborneMs > 0) {
      round.actionBonus += GAME.jumpBonus;
      round.jumpsCleared += 1;
      setFeedback(round, `CLEAN JUMP +${GAME.jumpBonus}`, 'yellow', 850);
    } else if (crashAt === null || crossing < crashAt) {
      crashAt = crossing;
      crashType = 'log';
    }
  }
  const fraction = crashAt ?? 1;
  for (const gate of round.entities) {
    if (gate.type !== 'gate' || gate.judged || !travel) continue;
    const crossing = crossingFraction(gate, round.distance, travel);
    if (crossing === null || crossing > fraction || (crashAt !== null && crossing === crashAt)) continue;
    gate.judged = true;
    const crossingX = round.x + (nextX - round.x) * crossing;
    if (Math.abs(crossingX - gate.x) <= gate.width / 2 - GAME.playerRadius) round.gatesPassed += 1;
    else round.missedGates += 1;
  }
  for (const obstacle of round.entities) {
    if (!['tree', 'rock'].includes(obstacle.type) || obstacle.passed || !travel) continue;
    const crossing = crossingFraction(obstacle, round.distance, travel);
    if (crossing === null || crossing > fraction) continue;
    obstacle.passed = true;
    const crossingX = round.x + (nextX - round.x) * crossing;
    const clearance = Math.abs(crossingX - obstacle.x)
      - ((obstacle.radius ?? GAME.treeRadius) + GAME.playerRadius);
    if (clearance > 0 && clearance <= GAME.nearMissMargin) {
      round.nearMisses += 1;
      setFeedback(round, 'NEAR MISS', 'red', 650);
    }
  }
  round.x += (nextX - round.x) * fraction;
  round.distance += travel * fraction;
  round.activeMs = Math.min(GAME.roundMs, round.activeMs + dt * fraction);
  round.speed = speedAt(round.activeMs);
  round.entities = round.entities.filter((entity) => entity.at + (entity.length ?? 0) > round.distance - 200);
  if (crashAt !== null) {
    round.crashType = crashType;
    setFeedback(round, `${crashType?.toUpperCase() ?? 'OBSTACLE'} CRASH`, 'red', 900);
    finishRound(round, 'crash');
  }
  else if (round.activeMs >= GAME.roundMs) finishRound(round, 'time');
  return round;
}
