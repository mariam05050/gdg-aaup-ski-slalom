import { validFace } from './calibration.js';
export function visionAssetUrls(base = import.meta.env?.BASE_URL ?? '/') {
  const prefix = `${base.replace(/\/$/u, '')}/assets/vision`;
  return { wasm: `${prefix}/wasm`, model: `${prefix}/face_landmarker.task` };
}
export function extractFace(result, videoWidth = 640, videoHeight = 480) {
  if (result.faceLandmarks?.length !== 1) return null;
  const landmarks = result.faceLandmarks[0];
  const points = [33, 263, 234, 454].map((index) => landmarks[index]);
  if (points.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
  const face = {
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
    width: Math.hypot((points[2].x - points[3].x) * videoWidth,
      (points[2].y - points[3].y) * videoHeight) / videoWidth,
  };
  return validFace(face) ? face : null;
}
// One synchronous inference at a time, fresh video frames only. Landmarks are
// reduced immediately to a center/size; no frames or landmarks are retained.
export function createFrameLoop({ detector, onFrame, onError, request = requestAnimationFrame, cancel = cancelAnimationFrame }) {
  let running = false;
  let frame = null;
  let previousVideoTime = -1;
  let lastTimestamp = -1;
  let video = null;
  function tick(now) {
    if (!running) return;
    try {
      if (video.readyState >= 2 && video.currentTime !== previousVideoTime && now > lastTimestamp) {
        previousVideoTime = video.currentTime;
        lastTimestamp = now;
        onFrame({ face: extractFace(detector.detectForVideo(video, now), video.videoWidth, video.videoHeight), timestamp: now });
      }
    } catch (error) { stop(); onError(error); }
    if (running) frame = request(tick);
  }
  function stop() { running = false; if (frame !== null) cancel(frame); frame = null; video = null; }
  function attach(nextVideo) { stop(); video = nextVideo; previousVideoTime = -1; running = true; frame = request(tick); }
  return { attach, stop };
}
export async function loadFaceTracker({ onFrame, onError, base } = {}) {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const urls = visionAssetUrls(base);
  const files = await FilesetResolver.forVisionTasks(urls.wasm);
  const detector = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: urls.model, delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1,
    outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false,
    minFaceDetectionConfidence: 0.6, minFacePresenceConfidence: 0.6, minTrackingConfidence: 0.6,
  });
  const loop = createFrameLoop({ detector, onFrame, onError });
  return { ...loop, close() { loop.stop(); detector.close(); } };
}
