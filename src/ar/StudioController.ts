import { ARScene } from './ARScene';
import { FaceTrackingEngine } from './FaceTrackingEngine';

export interface Stats {
  fps: number;
  latency: number;
  face: boolean;
  res: string;
}

export type Mode = 'quality' | 'performance';

/** Owns camera, tracking engine, scene, and the render loop. React only calls methods and polls stats. */
export class StudioController {
  readonly scene: ARScene;
  readonly engine = new FaceTrackingEngine();

  private stream?: MediaStream;
  private raf = 0;
  private mode: Mode = 'quality';
  private scale = 1;
  private frames = 0;
  private t0 = performance.now();
  private fps = 0;
  private ro: ResizeObserver;

  constructor(
    private video: HTMLVideoElement,
    private canvas: HTMLCanvasElement,
  ) {
    this.scene = new ARScene(canvas);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
  }

  get stats(): Stats {
    return {
      fps: this.fps,
      latency: this.engine.latency,
      face: this.engine.hasFace,
      res: this.scene.resolution,
    };
  }

  setMode(mode: Mode): void {
    this.mode = mode;
    this.scale = 1;
    this.engine.every = 1; // Never skip tracking frames; it adds visible lag.
    this.resize();
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;

    if (!width || !height) return;

    const base =
      this.mode === 'quality'
        ? Math.min(window.devicePixelRatio || 1, 2)
        : 1;

    this.scene.setSize(width, height, base * this.scale);
  }

  async startCamera(
    facing: 'user' | 'environment',
  ): Promise<{ w: number; h: number }> {
    this.stopCamera();

    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: facing,
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 60 },
      },
      audio: false,
    });

    this.video.srcObject = this.stream;
    await this.video.play();
    await this.engine.init();

    this.engine.start(this.video);
    this.loop();
    this.resize();

    return {
      w: this.video.videoWidth,
      h: this.video.videoHeight,
    };
  }

  stopCamera(): void {
    cancelAnimationFrame(this.raf);
    this.engine.stop();

    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    this.video.srcObject = null;
    this.fps = 0;
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);

    this.scene.setPose(this.engine.hasFace ? this.engine.pose : null);
    this.scene.render();
    this.frames += 1;

    const now = performance.now();

    if (now - this.t0 >= 1000) {
      this.fps = Math.round((this.frames * 1000) / (now - this.t0));
      this.frames = 0;
      this.t0 = now;

      // Reduce render resolution if performance is low.
      if (this.fps < 30 && this.scale > 0.55) {
        this.scale *= 0.85;
        this.resize();
      }
    }
  };

  capture(mirror: boolean): string {
    this.scene.render();

    const canvas = document.createElement('canvas');
    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Could not create a 2D canvas context.');
    }

    if (mirror) {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }

    context.drawImage(this.video, 0, 0, canvas.width, canvas.height);
    context.drawImage(this.canvas, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/png');
  }

  dispose(): void {
    this.stopCamera();
    this.ro.disconnect();
    this.scene.dispose();
  }
}