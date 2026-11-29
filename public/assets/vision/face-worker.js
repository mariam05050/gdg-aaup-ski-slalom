// Classic worker: MediaPipe's pinned classic WASM loader uses importScripts.
// Only the four coordinates needed for steering leave this local worker.
let detector;
self.onmessage=async ({data})=>{
  const {frame,timestamp,session}=data;
  try{
    if(!frame){
      importScripts('./wasm/vision_bundle.js');
      const files=await Vision.FilesetResolver.forVisionTasks(new URL('./wasm',location.href).href);
      detector=await Vision.FaceLandmarker.createFromOptions(files,{
        ...data.options,baseOptions:{delegate:'CPU',modelAssetPath:new URL('./face_landmarker.task',location.href).href}
      });
      postMessage({ready:true});
      return;
    }
    const faces=detector.detectForVideo(frame,timestamp).faceLandmarks;
    postMessage({session,timestamp,points:faces?.length===1?[33,263,234,454].map(i=>faces[0][i]):null,
      width:frame.displayWidth??frame.width,height:frame.displayHeight??frame.height});
  }catch{postMessage({error:true});}
  finally{frame?.close();}
};
