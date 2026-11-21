import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalibration, createSteering, horizontalDisplacement, deadzoneDirection, validFace } from '../src/vision/calibration.js';
const face = { x: 0.5, y: 0.45, width: 0.3 };
const neutral = { x: 0.5, width: 0.3 };

test('neutral needs two uninterrupted stable seconds and returns mean center/size', () => {
  const cal = createCalibration();
  let result;
  for (let timestamp = 0; timestamp < 2000; timestamp += 50) {
    result = cal.sample(face, timestamp);
    assert.equal(result.ready, false);
  }
  result = cal.sample(face, 2000);
  assert.equal(result.ready, true);
  assert.equal(result.progress, 1);
  assert.ok(Math.abs(result.neutral.x - 0.5) < 1e-9);
  assert.ok(Math.abs(result.neutral.width - 0.3) < 1e-9);
});

test('movement, size change, missing face, gaps, and off-center face restart calibration', () => {
  for (const changed of [null, { ...face, x: 0.55 }, { ...face, width: 0.45 }, { ...face, x: 0.7 }]) {
    const cal = createCalibration();
    for (let t = 0; t <= 1800; t += 50) cal.sample(face, t);
    assert.equal(cal.sample(changed, 1850).ready, false);
    assert.equal(cal.sample(face, 2000).ready, false);
  }
  const cal = createCalibration();
  cal.sample(face, 0);
  assert.equal(cal.sample(face, 3000).progress, 0);
  assert.equal(cal.sample(face, NaN).ready, false);
});

test('duplicate timestamps cannot complete calibration and reset clears completed baseline', () => {
  const cal = createCalibration();
  for (let i = 0; i < 100; i += 1) assert.equal(cal.sample(face, 100).ready, false);
  for (let t = 150; t <= 2100; t += 50) cal.sample(face, t);
  assert.ok(cal.neutral);
  cal.reset();
  assert.equal(cal.neutral, null);
  assert.equal(cal.sample(face, 3000).progress, 0);
});

test('mirrored translation maps source x increase to left and decrease to right', () => {
  assert.ok(horizontalDisplacement({ ...face, x: 0.62 }, neutral) < 0);
  assert.ok(horizontalDisplacement({ ...face, x: 0.38 }, neutral) > 0);
  assert.equal(deadzoneDirection(0.07), 0);
  assert.equal(deadzoneDirection(-0.07), 0);
  assert.equal(deadzoneDirection(0), 0);
  assert.equal(deadzoneDirection(20), 1);
  assert.equal(deadzoneDirection(-20), -1);
  assert.equal(deadzoneDirection(horizontalDisplacement({ ...face, y: 0.6 }, neutral)), 0);
});

test('face-width normalization makes equivalent relative movements equal', () => {
  assert.ok(Math.abs(horizontalDisplacement({ ...face, x: 0.56 }, neutral)
    - horizontalDisplacement({ ...face, x: 0.54 }, { x: 0.5, width: 0.2 })) < 1e-9);
});

test('smoothing is gradual, bounded, delta-capped, and reset clears old steering', () => {
  const steering = createSteering();
  assert.equal(steering.update(face, neutral, 0).direction, 0);
  const moved = { ...face, x: 0.25 };
  const first = steering.update(moved, neutral, 50);
  assert.ok(first.direction > 0 && first.direction < 1);
  const afterGap = steering.update(moved, neutral, 50000);
  assert.ok(afterGap.direction < 1);
  for (let t = 50050; t < 52000; t += 50) assert.ok(steering.update(moved, neutral, t).direction <= 1);
  steering.reset();
  assert.equal(steering.update(face, neutral, 0).direction, 0);
  assert.equal(steering.update(null, neutral, 50).valid, false);
  assert.equal(steering.update(face, null, 100).valid, false);
  assert.equal(steering.update(face, { x: 0.5, width: 0 }, 150).valid, false);
  assert.equal(steering.update({ ...face, width: 0.12 }, neutral, 200).valid, false);
  assert.equal(validFace({ ...face, x: NaN }), false);
});
