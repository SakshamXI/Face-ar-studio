// Copies MediaPipe WASM from node_modules and downloads the Face Landmarker model (needs network once, e.g. on Vercel build).
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('public/models', { recursive: true });
cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'public/wasm', { recursive: true });
const f = 'public/models/face_landmarker.task';
if (!existsSync(f)) {
  const url = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const r = await fetch(url);
  if (!r.ok) throw new Error('Model download failed: ' + r.status);
  writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  console.log('Downloaded face_landmarker.task');
}
