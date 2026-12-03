# Face AR Studio
Live webcam 3D face overlays: 4 glasses + 3 masks, built with React, Vite, TypeScript, Tailwind, MediaPipe Face Landmarker and Three.js. Fully client-side.

## Run
    npm install
    npm run dev        # predev copies MediaPipe WASM to public/wasm and downloads face_landmarker.task (needs internet once)
    npm run build && npm run preview

Open the HTTPS/localhost URL, press **Start camera**.

## Deploy to Vercel
Push to GitHub, import the repo in Vercel (framework Vite, build `npm run build`, output `dist`). The build script fetches the WASM and model itself; no keys or server.

## How it works
- `ar/FaceTrackingEngine.ts`: MediaPipe VIDEO mode, 1 face, blendshapes + transformation matrix; decomposes the matrix and smooths position/rotation/scale. Runs on its own video-frame loop.
- `ar/ARScene.ts`: Three.js scene; overlays are children of an anchor that receives the matrix. A depth-only head ellipsoid hides arms/mask edges behind the head.
- `ar/StudioController.ts`: camera, render loop, measured FPS, adaptive resolution (drops pixel ratio below 30 fps).
- `ar/overlays.ts`: procedural 3D glasses and masks in canonical-face cm units.
Fit is tuned with the Up/Forward/Size sliders; the camera FOV in `ARScene.ts` (60°) can be adjusted if overlays drift when you move closer or farther.
