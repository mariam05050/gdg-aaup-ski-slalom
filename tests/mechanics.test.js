import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/game/config.js';
import { createRound, stepRound, spawnRow, scoreOf, collisionFraction, finishRound, pauseRound, resumeRound, speedAt, finishDistance } from '../src/game/mechanics.js';

test('whole ice patches stay uphill of the finish approach on generated courses',()=>{
  for(let seed=1;seed<=32;seed++){
    let state=seed, ice=[];
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
    const r=createRound();
    while(r.nextRow<=finishDistance+GAME.viewDistance) ice.push(...spawnRow(r,random).filter(e=>e.type==='ice'));
    assert.ok(ice.length>0);
    assert.ok(ice.every(e=>e.at+e.length<finishDistance-GAME.finishApproachDistance));
    // A patch starting outside the protected stretch would still overlap it.
    r.rowId=2; r.nextRow=finishDistance-GAME.finishApproachDistance-80-GAME.iceLength/2;
    assert.ok(!spawnRow(r,random).some(e=>e.type==='ice'));
  }
});

function activeRound() {
  const round = createRound();
  stepRound(round, 0);
  for (let time = 50; time <= 3000; time += 50) stepRound(round, time);
  assert.equal(round.phase, 'playing');
  return round;
}
const emptyCourse = (round) => { round.nextRow = Infinity; round.entities = []; return round; };

test('countdown starts at three; no active time or points until GO', () => {
  const round = createRound();
  stepRound(round, 0);
  stepRound(round, 1000);
  assert.equal(round.countdownMs, 2950); // excessive frame delta is capped
  assert.equal(round.activeMs, 0);
  assert.equal(scoreOf(round), 0);
  assert.equal(activeRound().activeMs, 0);
});

test('survival awards completed seconds only and freezes while paused', () => {
  const round = emptyCourse(activeRound());
  for (let now = 3050; now <= 3950; now += 50) stepRound(round, now);
  assert.equal(scoreOf(round), 0);
  stepRound(round, 4000);
  assert.equal(scoreOf(round), 1);
  assert.ok(pauseRound(round));
  assert.equal(pauseRound(round), false);
  stepRound(round, 500_000);
  assert.equal(round.activeMs, 1000);
  assert.equal(scoreOf(round), 1);
  assert.ok(resumeRound(round));
  assert.equal(resumeRound(round), false);
  stepRound(round, 600_000);
  for (let now = 600_050; now <= 603_000; now += 50) stepRound(round, now);
  assert.equal(round.phase, 'playing');
  assert.equal(round.activeMs, 1000);
});

test('passing a gate awards ten exactly once; a miss awards zero', () => {
  for (const [gateX, points, misses] of [[0, 10, 0], [200, 0, 1]]) {
    const round = emptyCourse(activeRound());
    round.entities = [{ type: 'gate', x: gateX, at: 4, width: GAME.gateWidth, judged: false }];
    stepRound(round, 3050);
    assert.equal(scoreOf(round), points);
    assert.equal(round.missedGates, misses);
    for (let now = 3100; now <= 3500; now += 50) stepRound(round, now);
    assert.equal(scoreOf(round), points);
  }
});

test('gate poles are not crash obstacles, including a direct pole crossing', () => {
  const round = emptyCourse(activeRound());
  round.x = GAME.gateWidth / 2;
  round.entities = [{ type: 'gate', x: 0, at: 4, width: GAME.gateWidth, judged: false }];
  stepRound(round, 3050);
  assert.equal(round.phase, 'playing');
  assert.equal(round.gatesPassed, 0);
});

test('first collision ends once at contact, excludes later gates and freezes score/time', () => {
  const round = emptyCourse(activeRound());
  round.entities = [
    { type: 'tree', x: 0, at: 40, radius: 25 },
    { type: 'tree', x: 0, at: 41, radius: 25 },
    { type: 'gate', x: 0, at: 8, width: GAME.gateWidth, judged: false },
  ];
  stepRound(round, 3050);
  assert.equal(round.phase, 'finished');
  assert.equal(round.reason, 'crash');
  assert.ok(round.activeMs > 0 && round.activeMs < 50);
  assert.equal(round.gatesPassed, 0);
  const snapshot = structuredClone(round);
  assert.equal(finishRound(round, 'time'), false);
  stepRound(round, 100000);
  assert.deepEqual(round, snapshot);
});

test('swept collision detects crossing, but a rock on the skier cannot cause a crash', () => {
  assert.equal(collisionFraction(0, 100, 0, -100, 20), 0.4);
  assert.equal(collisionFraction(100, 100, 100, -100, 20), null);
  const round = emptyCourse(activeRound());
  round.entities = [{ type: 'rock', x: 0, at: 0, radius: 20 }];
  stepRound(round, 3050);
  assert.equal(round.phase, 'playing');
  assert.equal(round.reason, null);
});

test('aligned ramp launches the skier, clears a log once, awards five, and lands', () => {
  const round = emptyCourse(activeRound());
  round.entities = [
    { type: 'ramp', id: 'r', x: 0, at: 4, width: GAME.rampWidth, used: false },
    { type: 'log', id: 'l', x: 0, at: 8, width: GAME.logWidth, judged: false },
  ];
  stepRound(round, 3050);
  assert.equal(round.phase, 'playing');
  assert.equal(round.jumpsStarted, 1);
  assert.equal(round.jumpsCleared, 1);
  assert.equal(round.actionBonus, GAME.jumpBonus);
  assert.equal(scoreOf(round), GAME.jumpBonus);
  stepRound(round, 3100);
  assert.equal(round.actionBonus, GAME.jumpBonus);
  for (let now = 3150; now <= 4150; now += 50) stepRound(round, now);
  assert.equal(round.airborneMs, 0);
});

test('a fallen log crashes a grounded skier immediately', () => {
  const round = emptyCourse(activeRound());
  round.entities = [{ type: 'log', id: 'l', x: 0, at: 4, width: GAME.logWidth, judged: false }];
  stepRound(round, 3050);
  assert.equal(round.reason, 'crash');
  assert.equal(round.crashType, 'log');
  assert.equal(round.actionBonus, 0);
});

test('ice reduces steering, adds drift, and restores grip after leaving', () => {
  const clear = emptyCourse(activeRound());
  const icy = emptyCourse(activeRound());
  icy.entities = [{ type: 'ice', id: 'i', x: 0, at: 0, width: 660, length: 500, drift: 90 }];
  stepRound(clear, 3050, 1);
  stepRound(icy, 3050, 1);
  assert.equal(icy.sliding, true);
  assert.ok(icy.x < clear.x);
  assert.ok(icy.x > GAME.iceDriftSpeed * 0.05);
  icy.entities = [];
  const before = icy.x;
  stepRound(icy, 3100, 0);
  assert.equal(icy.sliding, false);
  assert.equal(icy.recovering, true);
  assert.ok(icy.x > before);
});

test('close tree pass counts a near miss without changing score', () => {
  const round = emptyCourse(activeRound());
  round.entities = [{ type: 'tree', x: GAME.treeRadius + GAME.playerRadius + 10, at: 4, radius: GAME.treeRadius, passed: false }];
  stepRound(round, 3050);
  assert.equal(round.phase, 'playing');
  assert.equal(round.nearMisses, 1);
  assert.equal(scoreOf(round), 0);
});

test('60 seconds ends exactly, final survival score is 60 and future steps do nothing', () => {
  const round = emptyCourse(activeRound());
  for (let now = 3050; now <= 63000; now += 50) stepRound(round, now);
  assert.equal(round.activeMs, 60000);
  assert.equal(round.phase, 'finished');
  assert.equal(round.reason, 'time');
  assert.equal(scoreOf(round), 60);
  stepRound(round, 100000);
  assert.equal(scoreOf(round), 60);
});

test('frame caps, invalid/out-of-order timestamps, movement bounds, and delta-time consistency', () => {
  const slow = emptyCourse(activeRound());
  const fast = emptyCourse(activeRound());
  for (let now = 3050; now <= 4000; now += 50) stepRound(slow, now, 1);
  for (let now = 3010; now <= 4000; now += 10) stepRound(fast, now, 1);
  assert.ok(Math.abs(slow.x - fast.x) < 0.0001);
  assert.ok(Math.abs(slow.distance - fast.distance) < 0.0001);
  assert.equal(slow.x, GAME.courseHalfWidth);
  const before = slow.activeMs;
  for (const time of [NaN, Infinity, 3999]) stepRound(slow, time);
  assert.equal(slow.activeMs, before);
  stepRound(slow, 900000, -1);
  assert.equal(slow.activeMs, before + GAME.maxDeltaMs);
  for (let now = 900050; now <= 902000; now += 50) stepRound(slow, now, -1);
  assert.equal(slow.x, -GAME.courseHalfWidth);
});

test('generated rows leave reachable openings with bounded spacing and alternating colors', () => {
  const round = createRound();
  let previousGate = { x: 0, at: GAME.firstRowDistance - GAME.rowSpacing };
  let previousRoute = { x: 0, at: 0 };
  const found = new Set();
  for (let i = 0; i < 500; i += 1) {
    const row = spawnRow(round, () => i % 2 ? 1 : 0);
    const gate = row[0];
    const trees = row.filter((entity) => entity.type === 'tree');
    const route = [{ x: gate.x, at: gate.at }, ...row
      .filter((entity) => Number.isFinite(entity.safeLane) && entity.at > gate.at)
      .map((entity) => ({ x: entity.safeLane, at: entity.at }))
      .filter((point, index, points) => index === 0 || point.at !== points[index - 1].at)];
    assert.ok(Math.abs(gate.x - previousGate.x) <= GAME.maxGateShift);
    assert.equal(gate.at - previousGate.at, GAME.rowSpacing);
    assert.ok(Math.abs(gate.x) + gate.width / 2 < GAME.courseHalfWidth);
    assert.equal(gate.color, i % 2 ? 'blue' : 'red');
    for (const tree of trees) assert.ok(Math.abs(tree.x - gate.x) > gate.width / 2 + tree.radius + GAME.playerRadius);
    for (const point of route) {
      assert.ok(Math.abs(point.x - previousRoute.x) / GAME.steerSpeed <= (point.at - previousRoute.at) / GAME.maxSpeed);
      previousRoute = point;
    }
    for (const entity of row) found.add(entity.type);
    previousGate = gate;
  }
  assert.deepEqual([...found].sort(), ['gate', 'ice', 'log', 'ramp', 'tree']);
});

test('deterministic safe route completes full round with every gate scored and bounded entities', () => {
  const round = activeRound();
  for (let now = 3050; now <= 63000; now += 50) {
    stepRound(round, now, 0, () => 0.5);
    assert.ok(round.entities.length < 40);
  }
  assert.equal(round.reason, 'time');
  assert.ok(round.gatesPassed > 30);
  assert.ok(round.jumpsCleared > 0);
  assert.equal(scoreOf(round), round.gatesPassed * 10 + 60 + round.actionBonus);
  assert.equal(round.missedGates, 0);
  assert.equal(round.speed, GAME.maxSpeed);
  assert.equal(speedAt(100000), GAME.maxSpeed);
});

test('new round resets score, timer, judged gates, and end state', () => {
  const old = activeRound();
  finishRound(old, 'crash');
  old.gatesPassed = 7;
  const fresh = createRound();
  assert.equal(scoreOf(fresh), 0);
  assert.equal(fresh.phase, 'countdown');
  assert.equal(fresh.reason, null);
  assert.equal(fresh.activeMs, 0);
  assert.deepEqual(fresh.entities, []);
});
