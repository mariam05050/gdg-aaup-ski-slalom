export function cameraErrorMessage(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access was denied. Allow camera access in your browser settings and retry, or choose keyboard.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No suitable camera was found. Check your built-in camera, or choose keyboard.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera could not start. Close other apps using it and retry, or choose keyboard.';
    default:
      return 'The camera could not start. Retry, or choose keyboard.';
  }
}

export function createCameraController({
  mediaDevices = globalThis.navigator?.mediaDevices,
  secureContext = globalThis.isSecureContext,
  onChange = () => {},
} = {}) {
  let generation = 0;
  let stream = null;
  let pending = false;
  function release(activeStream) {
    activeStream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
  }
  function stop() {
    generation += 1;
    pending = false;
    release(stream);
    stream = null;
  }
  async function start() {
    if (pending || stream) return;
    if (!secureContext || !mediaDevices?.getUserMedia) {
      onChange({ state: 'unsupported', message: 'Camera access is unavailable in this browser. Use HTTPS or localhost in a supported browser, or choose keyboard.' });
      return;
    }
    pending = true;
    const request = ++generation;
    onChange({ state: 'loading', message: 'Waiting for camera access. Respond to your browser’s permission prompt, or choose keyboard.' });
    try {
      const candidate = await mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (request !== generation) {
        release(candidate);
        return;
      }
      stream = candidate;
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          stop();
          onChange({ state: 'error', message: 'Camera disconnected or permission was revoked. Reconnect and retry, or choose keyboard.' });
        };
      });
      onChange({ state: 'ready', stream, message: 'Camera connected. Center your face in the guide, then calibrate your neutral position.' });
    } catch (error) {
      if (request === generation) {
        release(stream);
        stream = null;
        onChange({ state: 'error', message: cameraErrorMessage(error) });
      }
    } finally {
      if (request === generation) pending = false;
    }
  }
  return { start, stop };
}
