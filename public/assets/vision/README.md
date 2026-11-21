# Local FaceLandmarker assets

`face_landmarker.task`: Google MediaPipe FaceLandmarker float16 model, version 1.
Downloaded from the URL in the installed official Tasks Vision README:
https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task

SHA-256: `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`.

This is an upstream ML asset, not original game art. Keep it with this attribution.
Google documentation and terms:
https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker

`npm run prepare:vision` verifies the model and copies WASM binaries/loaders from
lockfile-pinned `@mediapipe/tasks-vision` (Apache-2.0) to generated `wasm/`.
The Apache-2.0 license text is included as `LICENSE.apache-2.0.txt`.
`predev` and `prebuild` run it automatically. All runtime requests use the app's
Vite base URL; no runtime CDN is required. The initial model download needs a
network connection; normal dev/build and camera use need no external asset host.
