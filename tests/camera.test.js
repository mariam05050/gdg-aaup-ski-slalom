import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraController } from '../src/vision/camera.js';

function fakeStream() {
  const track = { stopped: false, onended: null, stop() { this.stopped = true; } };
  return { track, getTracks: () => [track], getVideoTracks: () => [track] };
}

test('camera requires explicit start, requests video only, and stops on exit', async () => {
  const stream = fakeStream();
  const states = [];
  let calls = 0;
  const camera = createCameraController({ secureContext: true,
    mediaDevices: { getUserMedia: async (constraints) => {
      calls += 1;
      assert.equal(constraints.audio, false);
      return stream;
    } }, onChange: (event) => states.push(event.state) });
  assert.equal(calls, 0);
  await camera.start();
  await camera.start();
  assert.equal(calls, 1);
  assert.deepEqual(states, ['loading', 'ready']);
  camera.stop();
  assert.equal(stream.track.stopped, true);
  assert.equal(stream.track.onended, null);
});

test('late camera approval after leaving is released without activating preview', async () => {
  let resolve;
  const states = [];
  const stream = fakeStream();
  const camera = createCameraController({ secureContext: true,
    mediaDevices: { getUserMedia: () => new Promise((done) => { resolve = done; }) },
    onChange: (event) => states.push(event.state) });
  const pending = camera.start();
  camera.stop();
  resolve(stream);
  await pending;
  assert.equal(stream.track.stopped, true);
  assert.deepEqual(states, ['loading']);
});

test('an older request cannot replace a newer camera session', async () => {
  const resolvers = [];
  const seen = [];
  const camera = createCameraController({ secureContext: true,
    mediaDevices: { getUserMedia: () => new Promise((resolve) => resolvers.push(resolve)) },
    onChange: (event) => { if (event.stream) seen.push(event.stream); } });
  const first = camera.start();
  camera.stop();
  const second = camera.start();
  const oldStream = fakeStream();
  const newStream = fakeStream();
  resolvers[1](newStream);
  await second;
  resolvers[0](oldStream);
  await first;
  assert.deepEqual(seen, [newStream]);
  assert.equal(oldStream.track.stopped, true);
  assert.equal(newStream.track.stopped, false);
  camera.stop();
});

test('unsupported browsers do not request a camera', async () => {
  for (const secureContext of [false, true]) {
    const states = [];
    const camera = createCameraController({ secureContext, mediaDevices: {}, onChange: (event) => states.push(event.state) });
    await camera.start();
    assert.deepEqual(states, ['unsupported']);
  }
});

test('permission, missing device, busy device, and unexpected errors offer recovery', async () => {
  for (const [name, message] of [['NotAllowedError', /denied/], ['NotFoundError', /No suitable camera/], ['NotReadableError', /Close other apps/], ['UnknownError', /could not start/]]) {
    const states = [];
    const camera = createCameraController({ secureContext: true,
      mediaDevices: { getUserMedia: async () => { throw { name }; } },
      onChange: (event) => states.push(event) });
    await camera.start();
    assert.equal(states.at(-1).state, 'error');
    assert.match(states.at(-1).message, message);
    assert.match(states.at(-1).message, /keyboard/);
  }
});

test('device disconnection releases tracks and allows retry', async () => {
  const streams = [fakeStream(), fakeStream()];
  const states = [];
  let calls = 0;
  const camera = createCameraController({ secureContext: true,
    mediaDevices: { getUserMedia: async () => streams[calls++] },
    onChange: (event) => states.push(event.state) });
  await camera.start();
  streams[0].track.onended();
  assert.equal(streams[0].track.stopped, true);
  assert.equal(states.at(-1), 'error');
  await camera.start();
  assert.equal(states.at(-1), 'ready');
  camera.stop();
});
