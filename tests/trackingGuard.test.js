import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrackingGuard } from '../src/vision/calibration.js';

const neutral = { x: 0.5, width: 0.3 };
const face = { x: 0.5, y: 0.45, width: 0.3 };

test('brief loss holds steering, then latches lost after the grace period', () => {
  const guard = createTrackingGuard();
  assert.equal(guard.arm(face, neutral, 0), true);
  let state = guard.observe(null, 100);
  assert.equal(state.state, 'grace');
  assert.equal(state.steeringAllowed, false);
  assert.equal(guard.snapshot(549).state, 'grace');
  state = guard.snapshot(550);
  assert.equal(state.state, 'lost');
  assert.equal(state.canResume, false);
});

test('short uncertainty must recover stably before normal steering returns', () => {
  const guard = createTrackingGuard();
  guard.arm(face, neutral, 0);
  guard.observe(null, 100);
  assert.equal(guard.observe(face, 200).state, 'grace');
  assert.equal(guard.observe(face, 349).state, 'grace');
  assert.equal(guard.observe(face, 350).state, 'tracking');
});

test('abrupt center and size changes and leaving the calibrated region are uncertain', () => {
  for (const changed of [
    { ...face, x: 0.65 },
    { ...face, x: 0.84 },
    { ...face, width: 0.42 },
    { ...face, width: 0.19 },
  ]) {
    const guard = createTrackingGuard();
    guard.arm(face, neutral, 0);
    assert.equal(guard.observe(changed, 50).state, 'grace');
    assert.equal(guard.snapshot(500).state, 'lost');
  }
});

test('lost tracking requires stable centered reacquisition and explicit resume', () => {
  const guard = createTrackingGuard();
  guard.arm(face, neutral, 0);
  guard.observe(null, 100);
  guard.snapshot(550);
  assert.equal(guard.observe({ ...face, x: 0.7 }, 600).state, 'lost');
  assert.equal(guard.observe(face, 700).state, 'reacquiring');
  assert.equal(guard.observe(face, 1599).state, 'reacquiring');
  let state = guard.observe(face, 1600);
  assert.equal(state.state, 'ready');
  assert.equal(state.canResume, true);
  state = guard.observe(face, 1700);
  assert.equal(state.state, 'ready');
  assert.equal(guard.resume(1701), true);
  assert.equal(guard.snapshot(1701).state, 'tracking');
  assert.equal(guard.resume(1702), false);
});

test('instability during reacquisition resets its progress', () => {
  const guard = createTrackingGuard();
  guard.arm(face, neutral, 0);
  guard.observe(null, 100);
  guard.snapshot(550);
  guard.observe(face, 600);
  assert.ok(guard.observe(face, 1000).progress > 0);
  assert.equal(guard.observe({ ...face, x: 0.7 }, 1050).state, 'lost');
  const restarted = guard.observe(face, 1100);
  assert.equal(restarted.state, 'reacquiring');
  assert.equal(restarted.progress, 0);
});

test('stale video frames become lost and reset clears all session state', () => {
  const guard = createTrackingGuard();
  guard.arm(face, neutral, 100);
  assert.equal(guard.snapshot(299).state, 'tracking');
  assert.equal(guard.snapshot(301).state, 'grace');
  assert.equal(guard.snapshot(750).state, 'lost');
  guard.reset();
  assert.equal(guard.snapshot(1000).state, 'idle');
  assert.equal(guard.resume(1001), false);
});

test('invalid arms and non-monotonic observations cannot advance state', () => {
  const guard = createTrackingGuard();
  assert.equal(guard.arm(null, neutral, 0), false);
  assert.equal(guard.arm(face, neutral, 10), true);
  assert.equal(guard.observe(null, 10).state, 'tracking');
  assert.equal(guard.observe(null, 9).state, 'tracking');
  assert.equal(guard.observe(null, NaN).state, 'tracking');
});
