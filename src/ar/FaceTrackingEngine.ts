import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as THREE from 'three';

/** Runs MediaPipe detection on its own loop (video-frame paced) and keeps a smoothed pose. No React dependency. */
export class FaceTrackingEngine {
  readonly pose = new THREE.Matrix4();
  hasFace = false; latency = 0; enabled = true; every = 1;
  private lm?: FaceLandmarker; private running = false; private lastTime = -1; private frame = 0; private miss = 0;
  private tmp = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private s = new THREE.Vector3();
  private sp = new THREE.Vector3(); private sq = new THREE.Quaternion(); private ss = new THREE.Vector3(); private seeded = false; private lastT = 0;

  async init() {
    if (this.lm) return;
    const base = import.meta.env.BASE_URL;
    const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
    const make = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: base + 'models/face_landmarker.task', delegate },
      runningMode: 'VIDEO', numFaces: 1,
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
      minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { this.lm = await make('GPU'); } catch { this.lm = await make('CPU'); }
  }
  start(video: HTMLVideoElement) {
    this.running = true; this.lastTime = -1; this.hasFace = false; this.seeded = false;
    const tick = () => {
      if (!this.running) return;
      if (this.enabled && video.readyState >= 2 && video.currentTime !== this.lastTime && ++this.frame % this.every === 0) {
        this.lastTime = video.currentTime;
        const t0 = performance.now();
        const r = this.lm!.detectForVideo(video, t0);
        this.latency = this.latency * 0.8 + (performance.now() - t0) * 0.2;
        const m = r.facialTransformationMatrixes?.[0];
        if (m) { this.apply(m.data); this.hasFace = true; this.miss = 0; }
        else if (++this.miss > 6) this.hasFace = false;
      } else if (!this.enabled) this.hasFace = false;
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
    };
    tick();
  }
  stop() { this.running = false; this.hasFace = false; }
  // Adaptive (One Euro style) smoothing: heavy when the head is still, almost none when it moves fast, so quick shakes follow without lag.
  private static alpha(cutoff: number, dt: number) { const tau = 1 / (2 * Math.PI * cutoff); return dt / (dt + tau); }
  private apply(data: ArrayLike<number>) {
    const now = performance.now(), dt = Math.min(Math.max((now - this.lastT) / 1000, 0.004), 0.1); this.lastT = now;
    this.tmp.fromArray(data as number[]).decompose(this.p, this.q, this.s);
    if (!this.seeded) { this.sp.copy(this.p); this.sq.copy(this.q); this.ss.copy(this.s); this.seeded = true; }
    else {
      const pSpeed = this.p.distanceTo(this.sp) / dt;               // cm/s
      const rSpeed = 2 * Math.acos(Math.min(1, Math.abs(this.q.dot(this.sq)))) / dt; // rad/s
      this.sp.lerp(this.p, FaceTrackingEngine.alpha(2 + 0.6 * pSpeed, dt));
      this.sq.slerp(this.q, FaceTrackingEngine.alpha(2 + 8 * rSpeed, dt));
      this.ss.lerp(this.s, 0.2);
    }
    this.pose.compose(this.sp, this.sq, this.ss);
  }
}