import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFace, createFrameLoop, visionAssetUrls } from '../src/vision/faceTracking.js';

function result() {
  const landmarks = [];
  landmarks[33] = { x: 0.43, y: 0.4 };
  landmarks[263] = { x: 0.57, y: 0.4 };
  landmarks[234] = { x: 0.35, y: 0.5 };
  landmarks[454] = { x: 0.65, y: 0.5 };
  return { faceLandmarks: [landmarks] };
}

test('stable paired eye/cheek landmarks produce a normalized face center and width', () => {
  const extracted = extractFace(result(), 640, 480);
  assert.equal(extracted.x, 0.5);
  assert.equal(extracted.y, 0.45);
  assert.ok(Math.abs(extracted.width - 0.3) < 1e-9);
  const tilted = result();
  for (const i of [33, 263, 234, 454]) {
    const p = tilted.faceLandmarks[0][i];
    const x = (p.x - 0.5) * 640;
    const y = (p.y - 0.45) * 480;
    p.x = 0.5 + (x * Math.cos(0.3) - y * Math.sin(0.3)) / 640;
    p.y = 0.45 + (x * Math.sin(0.3) + y * Math.cos(0.3)) / 480;
  }
  assert.ok(Math.abs(extractFace(tilted).x - 0.5) < 1e-9);
  assert.ok(Math.abs(extractFace(tilted).width - 0.3) < 1e-9);
});

test('missing, multiple, malformed, and out-of-region faces are rejected', () => {
  assert.equal(extractFace({ faceLandmarks: [] }), null);
  assert.equal(extractFace({ faceLandmarks: [[], []] }), null);
  assert.equal(extractFace({ faceLandmarks: [[]] }), null);
  const shifted = result();
  for (const i of [33, 263, 234, 454]) shifted.faceLandmarks[0][i].x += 0.4;
  assert.equal(extractFace(shifted), null);
});

test('model and WASM URL paths respect root and repository subpaths', () => {
  assert.equal(visionAssetUrls('/').model, '/assets/vision/face_landmarker.task');
  assert.equal(visionAssetUrls('/ski/').wasm, '/ski/assets/vision/wasm');
});

test('inference runs once per fresh video frame with monotonic timestamps and cancels cleanly', () => {
  let scheduled;
  let calls = 0;
  let busy = false;
  const timestamps = [];
  const video = { readyState: 2, currentTime: 0, videoWidth: 640, videoHeight: 480 };
  const loop = createFrameLoop({
    detector: { detectForVideo: (_, now) => { assert.equal(busy, false); busy = true; calls += 1; timestamps.push(now); busy = false; return result(); } },
    onFrame: ({ face }) => assert.equal(face.x, 0.5), onError: assert.fail,
    request: (callback) => { scheduled = callback; return 1; }, cancel: () => { scheduled = null; },
  });
  loop.attach(video);
  scheduled(100);
  scheduled(150); // same frame
  video.currentTime = 0.033;
  scheduled(200);
  video.currentTime = 0.066;
  scheduled(199); // old timestamp
  assert.equal(calls, 2);
  assert.deepEqual(timestamps, [100, 200]);
  loop.stop();
  assert.equal(scheduled, null);
});

test('runtime inference failure stops scheduling and reports recoverable error', () => {
  let scheduled;
  let reported = false;
  const loop = createFrameLoop({ detector: { detectForVideo: () => { throw new Error('inference'); } },
    onFrame: assert.fail, onError: () => { reported = true; },
    request: (callback) => { scheduled = callback; return 1; }, cancel: () => { scheduled = null; } });
  loop.attach({ readyState: 2, currentTime: 1 });
  scheduled(100);
  assert.equal(reported, true);
  assert.equal(scheduled, null);
});
