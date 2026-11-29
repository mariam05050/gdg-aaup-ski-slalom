import { mkdir, copyFile, readFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const asset = new URL('public/assets/vision/', root);
const model = await readFile(new URL('face_landmarker.task', asset));
if (createHash('sha256').update(model).digest('hex') !== '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff') {
  throw new Error('FaceLandmarker checksum mismatch; see public/assets/vision/README.md.');
}
await mkdir(new URL('wasm/', asset), { recursive: true });
await copyFile(new URL('node_modules/@mediapipe/tasks-vision/vision_bundle.js',root),new URL('wasm/vision_bundle.js',asset));
// FilesetResolver.forVisionTasks(path) uses the classic loader. The separate
// ES-module build is only requested by its explicit second argument (true).
for (const ext of ['js','wasm']) {
  await rm(new URL(`wasm/vision_wasm_module_internal.${ext}`, asset),{force:true});
  const name=`vision_wasm_internal.${ext}`;
  await copyFile(new URL(`node_modules/@mediapipe/tasks-vision/wasm/${name}`, root), new URL(`wasm/${name}`, asset));
}
console.log('Local FaceLandmarker verified; installed Tasks Vision WASM copied.');
