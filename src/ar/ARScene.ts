import * as THREE from 'three';
import { OVERLAYS, Settings } from './overlays';

export class ARScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000); // vertical FOV ~ MediaPipe's default face-geometry camera
  private anchor = new THREE.Group();
  private occluder: THREE.Mesh;
  private axes = new THREE.AxesHelper(7);
  private built = new Map<string, THREE.Group>();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setClearColor(0x000000, 0);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x555566, 1.4));
    const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 4, 8); this.scene.add(d);
    this.anchor.matrixAutoUpdate = false; this.anchor.visible = false; this.scene.add(this.anchor);
    // Depth-only head proxy: hides temple arms and mask edges that pass behind the head.
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.occluder = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
    this.occluder.scale.set(7.2, 10, 8); this.occluder.position.set(0, 1, -5); this.occluder.renderOrder = -1;
    this.anchor.add(this.occluder);
    this.axes.visible = false; this.anchor.add(this.axes);
  }
  setSize(w: number, h: number, pixelRatio: number) {
    this.renderer.setPixelRatio(pixelRatio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  get resolution() { const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); return `${s.x}×${s.y}`; }
  setOcclusion(on: boolean) { this.occluder.visible = on; }
  setDebug(on: boolean) { this.axes.visible = on; }
  setPose(m: THREE.Matrix4 | null) {
    if (!m) { this.anchor.visible = false; return; }
    this.anchor.matrix.copy(m); this.anchor.matrixWorldNeedsUpdate = true; this.anchor.visible = true;
  }
  /** Shows the selected overlays (building each lazily, once) and hides the rest. */
  sync(sel: Record<string, Settings>) {
    for (const def of OVERLAYS) {
      const s = sel[def.id]; let obj = this.built.get(def.id);
      if (!s) { if (obj) obj.visible = false; continue; }
      if (!obj) {
        obj = def.build(); this.built.set(def.id, obj); this.anchor.add(obj);
        obj.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.userData.base = m.opacity; });
      }
      obj.visible = true; obj.position.set(0, s.y, s.z); obj.scale.setScalar(s.scale);
      obj.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.transparent = m.transparent || s.opacity < 1; m.opacity = (m.userData.base ?? 1) * s.opacity; } });
    }
  }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | undefined; mt?.dispose(); });
    this.renderer.dispose();
  }
}
