import { validFace } from './calibration.js';
export function visionAssetUrls(base = import.meta.env?.BASE_URL ?? '/') {
  const prefix = `${base.replace(/\/$/u, '')}/assets/vision`;
  return { wasm: `${prefix}/wasm`, model: `${prefix}/face_landmarker.task` };
}
export function extractFace(result, videoWidth = 640, videoHeight = 480) {
  if (result.faceLandmarks?.length !== 1) return null;
  const landmarks = result.faceLandmarks[0];
  const points = [33, 263, 234, 454].map((index) => landmarks[index]);
  return measureFace(points,videoWidth,videoHeight);
}
function measureFace(points,videoWidth,videoHeight){
  if (!points || points.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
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
      // During skiing, sample steering at up to 14 Hz, still well within the
      // 200 ms tracking freshness window. Calibration retains full cadence.
      if (video.readyState >= 2 && video.currentTime !== previousVideoTime && now > lastTimestamp
        && (video.id!=='run-video' || previousVideoTime<0 || now-lastTimestamp>=70)) {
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
const options={
  runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:false,
  minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6,
};

function workerTracker(urls,onFrame,onError){
  const worker=new Worker(new URL('face-worker.js',new URL(urls.model,location.href)));
  let session=0, busy=false,video,raf,lastTime,closed=false;
  function stop(){session++; cancelAnimationFrame(raf); video=null;}
  function close(){stop(); closed=true; worker.terminate();}
  async function tick(timestamp){
    if(!video)return;
    raf=requestAnimationFrame(tick);
    if(busy || video.readyState<2 || video.currentTime===lastTime)return;
    const id=session;
    lastTime=video.currentTime; busy=true;
    let frame;
    try{
      frame=typeof VideoFrame==='function'?new VideoFrame(video):await createImageBitmap(video);
      if(id!==session){frame.close();busy=false;return;}
      worker.postMessage({frame,timestamp,session:id},[frame]);
    }catch(error){frame?.close(); busy=false; if(id===session){close();onError(error);}}
  }
  return new Promise((resolve,reject)=>{
    let ready=false;
    function fail(){if(closed)return; close(); const err=Error('Face tracking worker failed'); if(ready)onError(err);else reject(err);}
    worker.onerror=fail;
    worker.onmessage=({data})=>{
      if(data.error){fail();return;}
      if(data.ready){
        ready=true;
        resolve({attach(next){stop();video=next;lastTime=-1;raf=requestAnimationFrame(tick);},stop,close});
      }else{
        busy=false;
        if(data.session===session && video)onFrame({face:measureFace(data.points,data.width,data.height),timestamp:data.timestamp});
      }
    };
    worker.postMessage({options});
  });
}
export async function loadFaceTracker({ onFrame, onError, base } = {}) {
  const urls = visionAssetUrls(base);
  if(typeof Worker==='function' && typeof OffscreenCanvas==='function' &&
    (typeof VideoFrame==='function' || typeof createImageBitmap==='function')){
    try{return await workerTracker(urls,onFrame,onError);}catch{ /* Try the window runtime if worker initialization is unsupported. */ }
  }
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(urls.wasm);
  const detector = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: urls.model, delegate: 'CPU' },
    ...options,
  });
  const loop = createFrameLoop({ detector, onFrame, onError });
  return { ...loop, close() { loop.stop(); detector.close(); } };
}
