import { Camera, LinearSRGBColorSpace, NoToneMapping, Scene, WebGLRenderer } from 'three';
import type { MeiAssets } from '../assets';
import { Bay } from './bay';
import { Figure, REFLECT_LAYER } from './figure';
import { Life } from './life';
import { Post } from './post';
import { View } from './view';

export function createRenderer(canvas: HTMLCanvasElement): WebGLRenderer {
  const gl = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  gl.autoClear = false;
  gl.toneMapping = NoToneMapping;
  gl.outputColorSpace = LinearSRGBColorSpace;
  gl.setClearColor(0x000000, 0);
  gl.info.autoReset = false;
  return gl;
}

/** the light desk: every fader the service can move */
export interface Desk {
  key: number; amb: number; rim: number; face: number;
  arm: number; armY: number;
  /** height the key light is centred on */
  pool: number;
  tube: number; bench: number; ring: number;
  /** 0 clinical, 1 the way the room feels when she trusts you */
  warm: number;
  fade: number;
}

export class Stage {
  readonly view = new View();
  readonly life = new Life();
  readonly figure: Figure;
  readonly bay: Bay;
  readonly post: Post;
  readonly desk: Desk = { key: 1, amb: 1, rim: 1, face: 1, arm: 1, armY: 8, pool: 12, tube: 1, bench: 1, ring: 1, warm: 0, fade: 1 };
  time = 0;

  private readonly scene = new Scene();
  private readonly flat = new Camera();
  private dpr = 1;

  constructor(readonly gl: WebGLRenderer, assets: MeiAssets, font: string, samples = 4) {
    this.figure = new Figure(assets);
    this.bay = new Bay(font);
    this.post = new Post(gl, samples);
    this.scene.add(this.bay.near, this.figure.root);
    this.scene.matrixWorldAutoUpdate = true;
    this.view.mirror.layers.set(REFLECT_LAYER);
    this.figure.shared.uShade.value = this.post.shade.texture;
    this.bay.uniforms.uRefl.value = this.post.refl.texture;
  }

  resize(w: number, h: number, dpr: number): void {
    this.dpr = dpr;
    this.view.width = w; this.view.height = h;
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.post.resize(W, H);
    this.bay.uniforms.uRes.value.set(W, H);
    this.post.quiet.value.set(this.view.insets.l / w, this.view.insets.r / w);
  }

  private light(): void {
    const d = this.desk, s = this.figure.shared, b = this.bay.uniforms, w = d.warm;
    s.uKeyCol.value.set(1.17, 1.105 - 0.035 * w, 1.09 - 0.10 * w).multiplyScalar(d.key);
    s.uAmbTop.value.set(0.155, 0.125, 0.170).multiplyScalar(d.amb);
    s.uAmbLow.value.set(0.105 + 0.03 * w, 0.070 + 0.01 * w, 0.080).multiplyScalar(d.amb);
    s.uRimL.value.set(1.0, 0.70, 0.71).multiplyScalar(1.15 * d.rim * d.tube);
    s.uRimR.value.set(1.0, 0.60 - 0.04 * w, 0.40 - 0.06 * w).multiplyScalar(0.80 * d.rim * d.bench);
    s.uArmCol.value.set(0.36, 0.265, 0.25).multiplyScalar(d.arm);
    s.uArmY.value = d.armY;
    s.uKeyPool.value.x = d.pool;
    s.uFaceFill.value = 0.13 * d.face;
    s.uEye.value.copy(this.view.camera.position);
    b.uKey.value = d.key; b.uKeyTint.value.set(1, 0.93 - 0.03 * w, 0.90 - 0.09 * w);
    b.uTube.value = d.tube; b.uBench.value = d.bench; b.uRing.value = d.ring; b.uArm.value = d.arm;
    b.uWarm.value = w; b.uDim.value = 0.25 + 0.75 * d.key;
    b.uTint.value.set(1, 0.74 - 0.04 * w, 0.70 - 0.13 * w);
    this.post.uniforms.uWarm.value = w; this.post.uniforms.uFade.value = d.fade; this.post.uniforms.uTime.value = this.time;
  }

  render(dt: number): void { this.step(dt); this.draw(); }

  /** time moves on; may run more than once per picture on a slow machine */
  step(dt: number): void {
    const { view, figure } = this, shod = this.bay.uniforms.uShod;
    this.time += dt;
    view.update(dt);
    this.life.update(dt, this.time, figure, view);
    const on = (['shoeL', 'shoeR'] as const).some((k) => figure.parts[k].morph < 0.5);
    shod.value += ((on ? 1 : 0) - shod.value) * Math.min(1, dt * 5);
  }

  draw(): void {
    const { gl, post, view, figure, bay } = this;
    this.light();
    figure.sync(view.spin);
    bay.sync(view.spin, this.desk.armY);
    bay.uniforms.uTime.value = this.life.still ? 0 : this.time;
    bay.uniforms.uPx.value = view.scale * 100 * this.dpr;

    gl.info.reset();
    gl.setRenderTarget(post.back); gl.clear(true, true, false); gl.render(bay.backdrop, view.camera);
    post.blurBack(0.011 * Math.min(2.4, Math.max(0.9, view.reach)));
    gl.setRenderTarget(post.shade); gl.clear(true, false, false); gl.render(figure.shadowScene, this.flat);
    post.blurShade();
    gl.setRenderTarget(post.refl); gl.clear(true, true, true); gl.render(this.scene, view.mirror);
    post.plate();
    gl.render(this.scene, view.camera);
    post.finish();
  }
}
