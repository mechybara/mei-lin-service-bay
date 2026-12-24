import { Euler, PerspectiveCamera, Vector3 } from 'three';
import { AXIS_X, EYE_Y, FLOOR, UNIT, worldToPx } from './frame';
import type { Object3D } from 'three';

/** a region of the front plate, px */
export interface Rect { x0: number; y0: number; x1: number; y1: number }
export interface Insets { t: number; r: number; b: number; l: number }

export const YAW_MAX = 0.48;
const PITCH_MIN = -0.06, PITCH_MAX = 0.20;
const EYE = FLOOR * UNIT;
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const soft = (v: number, lo: number, hi: number, give: number) => (v > hi ? hi + give * (1 - Math.exp((hi - v) / give)) : v < lo ? lo - give * (1 - Math.exp((v - lo) / give)) : v);

/**
 * The operator's eye. Framing is done by shifting the lens, not by tilting it, so at rest the layers keep the exact
 * registration of the art in every close-up. Dragging turns the table and walks the camera a little the other way.
 */
export class View {
  readonly camera = new PerspectiveCamera();
  readonly mirror = new PerspectiveCamera();
  width = 1;
  height = 1;
  insets: Insets = { t: 0, r: 0, b: 0, l: 0 };
  /** css px at the bottom edge that belong to the interface alone */
  foot = 0;

  /** where the hand wants the table */
  yawGoal = 0;
  pitchGoal = 0;
  yaw = 0;
  pitch = 0;
  /** table speed, rad/s: hair and hanging things react to it */
  swing = 0;
  idle = 0;
  spin = 0;

  zoomGoal = 1;
  zoom = 1;
  readonly panGoal = { x: 0, y: 0 };
  private readonly pan = { x: 0, y: 0 };
  private goal: Rect = { x0: 0, y0: 0, x1: 944, y1: 1672 };
  private rect: Rect = { ...this.goal };
  private rate = 2.6;
  /** css px per plate px */
  scale = 1;
  private readonly tmp = new Vector3();

  constructor() {
    this.mirror.matrixAutoUpdate = false;
    this.mirror.matrixWorldAutoUpdate = false;
  }

  frame(r: Rect, opts: { snap?: boolean; rate?: number } = {}): void {
    this.goal = r;
    this.rate = opts.rate ?? 2.6;
    this.zoomGoal = 1; this.panGoal.x = 0; this.panGoal.y = 0;
    if (opts.snap) { this.rect = { ...r }; this.zoom = 1; this.pan.x = this.pan.y = 0; }
  }

  turn(dx: number, dy: number): void {
    const k = 0.0046 * Math.min(1.6, 900 / Math.max(500, this.width));
    this.yawGoal = soft(this.yawGoal + dx * k, -YAW_MAX, YAW_MAX, 0.12);
    this.pitchGoal = soft(this.pitchGoal + dy * k * 0.45, PITCH_MIN, PITCH_MAX, 0.05);
  }

  /** zoom about a screen point */
  dolly(f: number, x: number, y: number): void {
    const z0 = this.zoomGoal, z1 = Math.min(3.4, Math.max(0.8, z0 * f)), a = this.area(), s0 = this.fit(this.goal) * z0, s1 = this.fit(this.goal) * z1;
    this.panGoal.x += (x - a.cx) * (1 / s0 - 1 / s1);
    this.panGoal.y += (y - a.cy) * (1 / s0 - 1 / s1);
    this.zoomGoal = z1;
    this.limitPan();
  }

  shift(dx: number, dy: number): void { this.panGoal.x -= dx / this.scale; this.panGoal.y -= dy / this.scale; this.limitPan(); }

  private limitPan(): void {
    const g = this.goal, m = Math.max(0, this.zoomGoal - 0.8) * 0.5;
    const lx = (g.x1 - g.x0) * m, ly = (g.y1 - g.y0) * m;
    this.panGoal.x = Math.min(lx, Math.max(-lx, this.panGoal.x));
    this.panGoal.y = Math.min(ly, Math.max(-ly, this.panGoal.y));
  }

  private area() {
    const { t, r, b, l } = this.insets;
    const w = Math.max(80, this.width - l - r), h = Math.max(80, this.height - t - b);
    return { w, h, cx: l + w / 2, cy: t + h / 2 };
  }

  private fit(r: Rect): number { const a = this.area(); return Math.min(a.w / (r.x1 - r.x0), a.h / (r.y1 - r.y0)); }

  /** the piece of the plate a frame leaves clear of the interface, and the whole window. px, x from her axis */
  room(r: Rect): { x0: number; x1: number; w0: number; w1: number; h0: number; h1: number } {
    const a = this.area(), s = this.fit(r), c = (r.x0 + r.x1) / 2 - AXIS_X, m = (r.y0 + r.y1) / 2;
    return { x0: c - a.w / 2 / s, x1: c + a.w / 2 / s, w0: c - a.cx / s, w1: c + (this.width - a.cx) / s, h0: m - a.cy / s, h1: m + (this.height - this.foot - a.cy) / s };
  }

  update(dt: number): void {
    const k = this.rate, r = this.rect, g = this.goal;
    r.x0 = damp(r.x0, g.x0, k, dt); r.y0 = damp(r.y0, g.y0, k, dt); r.x1 = damp(r.x1, g.x1, k, dt); r.y1 = damp(r.y1, g.y1, k, dt);
    this.zoom = damp(this.zoom, this.zoomGoal, 9, dt);
    this.pan.x = damp(this.pan.x, this.panGoal.x, 9, dt); this.pan.y = damp(this.pan.y, this.panGoal.y, 9, dt);
    const y0 = this.yaw;
    this.yaw = damp(this.yaw, this.yawGoal, 7, dt);
    this.pitch = damp(this.pitch, this.pitchGoal, 7, dt);
    const w = dt > 0 ? (this.yaw - y0) / dt : 0;
    this.swing = damp(this.swing, Math.max(-1.6, Math.min(1.6, w)), 5, dt);
    this.spin = this.yaw * 0.70 + this.idle;

    const a = this.area(), s = this.fit(r) * this.zoom;
    this.scale = s;
    const cx = (r.x0 + r.x1) / 2 + this.pan.x - (a.cx - this.width / 2) / s;
    const cy = (r.y0 + r.y1) / 2 + this.pan.y - (a.cy - this.height / 2) / s;
    const wy = (EYE_Y - cy + FLOOR) * UNIT, wx = (cx - AXIS_X) * UNIT;
    const hw = (this.width / 2 / s) * UNIT, hh = (this.height / 2 / s) * UNIT;
    const near = Math.min(1, Math.max(0, (8.6 - hh) / 6));
    const D = 42 - 9 * near, n = D - 15, f = D + 32, q = n / D;
    const az = -this.yaw * 0.30, el = this.pitch;
    const cam = this.camera;
    cam.quaternion.setFromEuler(new Euler(-el, az, 0, 'YXZ'));
    const pivot = this.tmp.set(0, wy, 0.35);
    cam.position.set(0, EYE, D).sub(pivot).applyQuaternion(cam.quaternion).add(pivot);
    cam.projectionMatrix.makePerspective((wx - hw) * q, (wx + hw) * q, (wy - EYE + hh) * q, (wy - EYE - hh) * q, n, f);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.near = n; cam.far = f;
    cam.updateMatrixWorld(true);

    const m = this.mirror;
    m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    m.matrixWorldInverse.copy(cam.matrixWorldInverse).scale(new Vector3(1, -1, 1));
    m.matrixWorld.copy(m.matrixWorldInverse).invert();
  }

  /** how far the picture still has to travel, css px */
  get restless(): number {
    const r = this.rect, g = this.goal, d = Math.max(Math.abs(r.x0 - g.x0), Math.abs(r.x1 - g.x1), Math.abs(r.y0 - g.y0), Math.abs(r.y1 - g.y1));
    return d * this.scale + Math.abs(this.zoom - this.zoomGoal) * 400 + Math.abs(this.yaw - this.yawGoal) * 300;
  }

  /** how much longer the lens is than at the full figure, 1 at rest */
  get reach(): number { return this.scale / (this.height / 1800); }

  toScreen(world: Vector3, out: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    const v = this.tmp.copy(world).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
    out.x = (v.x * 0.5 + 0.5) * this.width; out.y = (0.5 - v.y * 0.5) * this.height; out.z = v.z;
    return out;
  }

  /** the plate point under a screen point, at depth z on the turntable */
  pick(x: number, y: number, z: number, table: Object3D, out = new Vector3()): Vector3 {
    const a = new Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, -1).unproject(this.camera);
    const b = new Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.9).unproject(this.camera);
    table.worldToLocal(a); table.worldToLocal(b);
    const t = (z * UNIT - a.z) / (b.z - a.z);
    return worldToPx(a.lerp(b, t), out);
  }
}
