export function cameraErrorMessage(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access denied. Allow it in browser settings or use keyboard.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No suitable camera. Connect one or use keyboard.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Camera busy. Close other apps or use keyboard.';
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
      onChange({ state: 'unsupported', message: 'Camera unavailable in this browser. Try keyboard.' });
      return;
    }
    pending = true;
    const request = ++generation;
    onChange({ state: 'loading', message: 'Waiting for camera access. Choose Allow in your browser.' });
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
          onChange({ state: 'error', message: 'Camera disconnected. Reconnect and retry.' });
        };
      });
      onChange({ state: 'ready', stream, message: 'Camera connected' });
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
