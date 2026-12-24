import {
  BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, Matrix3, Mesh, NoBlending, OneFactor,
  OneMinusSrcAlphaFactor, MaxEquation, Scene, ShaderMaterial, Texture, Vector2, Vector3, Vector4, type IUniform,
} from 'three';
import type { MeiAssets, OpeningId, PartId } from '../assets';
import { pxToWorld } from './frame';
import {
  BODY_FRAG, HEAD_FRAG, INNER_FRAG, LAYER_VERT, PART_FRAG, PART_VERT, SHADOW_FRAG, SHADOW_VERT, WALL_FRAG, WALL_VERT,
} from './shaders';

export const PARTS: PartId[] = [
  'shoeL', 'shoeR', 'sockL', 'sockR', 'top', 'skirt', 'faL', 'faR', 'shL', 'shR', 'soL', 'soR', 'hiL', 'hiR', 'port',
];
export const OPENINGS: OpeningId[] = ['faL', 'faR', 'shL', 'shR', 'soL', 'soR', 'hiL', 'hiR', 'port'];
const CLOTH: Partial<Record<PartId, number>> = { top: 1, skirt: 0.8, sockL: 0.7, sockR: 0.7 };
const SEAT_ORDER: Record<PartId, number> = {
  faL: 14, faR: 14, shL: 14, shR: 14, soL: 14, soR: 14, hiL: 14, hiR: 14, port: 14,
  sockL: 20, sockR: 20, shoeL: 21, shoeR: 21, skirt: 22, top: 23,
};
const HEAD_ORDER = 30;

/** objects drawn into the wet-floor reflection */
export const REFLECT_LAYER = 1;

type Uniforms = Record<string, IUniform>;
const u = <T>(value: T): IUniform<T> => ({ value });

const premultiplied = {
  transparent: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  side: DoubleSide,
} as const;

export class PartMesh {
  readonly seatMesh: Mesh;
  readonly frontMesh: Mesh;
  readonly shadowMesh: Mesh;
  readonly cloth: number;
  /** middle of the seat on the front plate */
  readonly seatC: Vector2;
  readonly seatSize: Vector2;
  readonly floatSize: Vector2;
  /** the scale at which the floating art matches the worn size */
  readonly natural: number;
  readonly outline: Float32Array;

  // pose, written by the service every frame (px on the front plate)
  readonly pos = new Vector3();
  readonly give = new Vector3();
  readonly vel = new Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  scale = 1;
  morph = 0;
  /** 0 painted order, 1 in front of everything */
  front = 0;
  hot = 0;
  flutter = 0;

  private readonly own: Uniforms;
  private readonly seatAlpha = u(1);
  private readonly frontAlpha = u(0);
  private readonly rot = new Matrix3();
  private readonly pickSeat: Float32Array;
  private readonly pickFloat: Float32Array;

  constructor(readonly id: PartId, assets: MeiAssets, shared: Uniforms) {
    const p = assets.man.parts[id];
    this.cloth = CLOTH[id] ?? 0;
    this.seatC = new Vector2((p.seatBox[0] + p.seatBox[2]) / 2, (p.seatBox[1] + p.seatBox[3]) / 2);
    this.seatSize = new Vector2(p.seatBox[2] - p.seatBox[0], p.seatBox[3] - p.seatBox[1]);
    this.floatSize = new Vector2(p.floatBox[2] - p.floatBox[0], p.floatBox[3] - p.floatBox[1]);
    this.natural = p.scale;
    this.scale = p.scale;

    const seat = assets.i16(p.seat);
    const flo = assets.i16(p.float);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(seat, 3));
    geo.setAttribute('aFloat', new BufferAttribute(flo, 3));
    geo.setIndex(new BufferAttribute(assets.index(p), 1));

    this.own = {
      map: u<Texture>(assets.tex.parts), nmap: u<Texture>(assets.tex.partsN),
      uSeatBox: u(new Vector4(...p.seatBox)), uSeatRect: u(new Vector4(...p.seatUV)),
      uFloatBox: u(new Vector4(...p.floatBox)), uFloatRect: u(new Vector4(...p.floatUV)),
      uFloatC: u(new Vector2(...p.floatC)),
      uMorph: u(0), uCross: u(0), uScale: u(this.scale), uBias: u(id === 'top' ? 0.02 : 0.03), uSoft: u(this.cloth),
      uFlutter: u(0), uPos: u(this.pos), uGive: u(this.give), uVel: u(this.vel), uRot: u(this.rot),
      uHot: u(0), uCloth: u(this.cloth > 0 ? 1 : 0), uLift: u(0), uCast: u(0),
    };
    const material = (alpha: IUniform<number>) => new ShaderMaterial({
      vertexShader: PART_VERT, fragmentShader: PART_FRAG, uniforms: { ...shared, ...this.own, uAlpha: alpha }, ...premultiplied,
    });
    this.seatMesh = new Mesh(geo, material(this.seatAlpha));
    this.frontMesh = new Mesh(geo, material(this.frontAlpha));
    this.seatMesh.renderOrder = SEAT_ORDER[id];
    this.shadowMesh = new Mesh(geo, new ShaderMaterial({
      vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: this.own, depthTest: false, depthWrite: false,
      transparent: true, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor, side: DoubleSide,
    }));
    for (const m of [this.seatMesh, this.frontMesh, this.shadowMesh]) m.frustumCulled = false;
    if (/^(shoe|sock|sh[LR])/.test(id)) { this.seatMesh.layers.enable(REFLECT_LAYER); this.frontMesh.layers.enable(REFLECT_LAYER); }

    // a thinned cloud of solid vertices is enough for touch: the nearest projected point wins
    const flags = assets.u8(p.pick);
    const s: number[] = [];
    const f: number[] = [];
    for (let i = 0; i < p.n; i += 2) {
      if (flags[i] & 1) s.push(seat[i * 3] / 16, seat[i * 3 + 1] / 16, seat[i * 3 + 2] / 16);
      if (flags[i] & 2) f.push(flo[i * 3] / 16, flo[i * 3 + 1] / 16, flo[i * 3 + 2] / 16);
    }
    this.pickSeat = new Float32Array(s);
    this.pickFloat = new Float32Array(f);
    const o = assets.i16(p.outline);
    this.outline = Float32Array.from(o, (v) => v / 16);
  }

  get detached(): boolean { return this.morph > 0.5; }

  /** a point given in the part's own float coordinates, on the front plate */
  floatPoint(x: number, y: number, z: number, out: Vector3): Vector3 {
    const m = this.rot.elements;
    const s = this.scale;
    const fx = x * s, fy = y * s, fz = z * s;
    return out.set(
      m[0] * fx + m[3] * fy + m[6] * fz + this.seatC.x + this.pos.x + this.give.x,
      m[1] * fx + m[4] * fy + m[7] * fz + this.seatC.y + this.pos.y + this.give.y,
      m[2] * fx + m[5] * fy + m[8] * fz + 40 + this.pos.z + this.give.z,
    );
  }

  /** visits the solid points of the part in its current pose, on the front plate */
  eachPoint(fn: (v: Vector3) => void): void {
    const v = new Vector3();
    if (this.morph < 0.5) {
      const a = this.pickSeat;
      for (let i = 0; i < a.length; i += 3) fn(v.set(a[i] + this.pos.x + this.give.x, a[i + 1] + this.pos.y + this.give.y, a[i + 2] + this.pos.z));
    } else {
      const a = this.pickFloat;
      for (let i = 0; i < a.length; i += 3) fn(this.floatPoint(a[i], a[i + 1], a[i + 2], v));
    }
  }

  sync(): void {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cx = Math.cos(this.pitch), sx = Math.sin(this.pitch), cz = Math.cos(this.roll), sz = Math.sin(this.roll);
    this.rot.set(
      cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
      sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
      -sy, cy * sx, cy * cx,
    );
    const m = this.morph;
    const t = Math.min(1, Math.max(0, (m - 0.10) / 0.55));
    this.own.uMorph.value = m;
    this.own.uCross.value = t * t * (3 - 2 * t);
    this.own.uScale.value = this.scale;
    this.own.uHot.value = this.hot;
    this.own.uFlutter.value = this.flutter;
    const lift = Math.max(0, this.pos.z + this.give.z);
    this.own.uLift.value = Math.min(1, lift / 12);
    this.own.uBias.value = this.front > 0 ? 0.02 + 0.03 * this.front : this.id === 'top' ? 0.02 : 0.03;
    // no shadow while seated (it is painted in), strongest just off the skin, gone once the part is far
    const h = lift + Math.hypot(this.pos.x, this.pos.y) * 0.12;
    this.own.uCast.value = Math.min(1, h / 9) * Math.exp(-h / 95) * 0.95;
    this.shadowMesh.visible = this.own.uCast.value > 0.02;
    this.seatAlpha.value = 1 - this.front;
    this.frontAlpha.value = this.front;
    this.seatMesh.visible = this.front < 0.999;
    this.frontMesh.visible = this.front > 0.001;
    this.frontMesh.renderOrder = 40 + Math.min(18, Math.max(0, (this.pos.z + 40) / 14));
  }
}

function wallGeometry(rim: Int16Array): BufferGeometry {
  const n = rim.length / 3;
  const x = (i: number) => rim[((i + n) % n) * 3] / 16, y = (i: number) => rim[((i + n) % n) * 3 + 1] / 16, z = (i: number) => rim[((i + n) % n) * 3 + 2] / 16;
  let area = 0;
  for (let i = 0; i < n; i++) area += x(i) * y(i + 1) - x(i + 1) * y(i);
  const inward = area > 0 ? 1 : -1;
  const rows = [0, 3.5, 5, 7, 12, 30];
  const pos: number[] = [], nor: number[] = [], edge: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const tx = x(i + 1) - x(i - 1), ty = y(i + 1) - y(i - 1), l = Math.hypot(tx, ty) || 1;
    for (const d of rows) {
      pos.push(x(i), y(i), z(i) - d);
      nor.push((-ty / l) * inward, (tx / l) * inward, 0.25);
      edge.push(d, i);
    }
  }
  const r = rows.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < r - 1; j++) {
    const a = i * r + j, b = a + 1, c = a + r, d = c + 1;
    idx.push(a, b, c, c, b, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 2));
  g.setIndex(idx);
  return g;
}

interface Opening { inner: Mesh; wall: Mesh; power: IUniform<number>; lamps: number[]; centre: Vector3 }

/** Mei: two relief layers, nine cavities and fifteen parts, all standing on one turntable */
export class Figure {
  readonly root = new Group();
  readonly shadowScene = new Scene();
  readonly parts = {} as Record<PartId, PartMesh>;
  readonly openings = {} as Record<OpeningId, Opening>;
  readonly lamps: Vector4[] = Array.from({ length: 6 }, () => new Vector4(0, -50, 0, 0));
  readonly body: Mesh;
  readonly head: Mesh;

  /** rig and light, shared by every material on her */
  readonly shared = {
    uTime: u(0), uBreath: u(0), uSwing: u(0), uHead: u(new Vector3()),
    uSpin: u(new Vector2(1, 0)),
    uKeyDir: u(new Vector3(-0.42, 0.62, 0.78).normalize()), uKeyCol: u(new Vector3(1, 1, 1)), uKeyPool: u(new Vector3(12, 0.5, 5)),
    uAmbTop: u(new Vector3()), uAmbLow: u(new Vector3()), uRimL: u(new Vector3()), uRimR: u(new Vector3()),
    uArmCol: u(new Vector3()), uArmY: u(8), uLamp: u(this.lamps), uLampCol: u(new Vector3(0.36, 0.62, 1.25)),
    uEye: u(new Vector3(0, 8.5, 42)), uFaceFill: u(0.12), uGlobal: u(1), uShade: u<Texture | null>(null),
  };
  readonly face = { uBlink: u(0), uSmile: u(0), uBlush: u(0), uGaze: u(new Vector2()) };

  private readonly lampPx: { p: Vector3; opening: OpeningId }[] = [];

  constructor(assets: MeiAssets) {
    const { man, tex } = assets;
    const layer = (info: { box: [number, number, number, number]; pos: [number, number] } & Parameters<MeiAssets['index']>[0], frag: string, map: Texture, nmap: Texture, rect: Vector4, extra: Uniforms, defines: Record<string, string> = {}, opaque = false) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(assets.i16(info.pos), 3));
      g.setIndex(new BufferAttribute(assets.index(info), 1));
      const m = new Mesh(g, new ShaderMaterial({
        vertexShader: LAYER_VERT, fragmentShader: frag, defines,
        uniforms: { ...this.shared, map: u(map), nmap: u(nmap), uBox: u(new Vector4(...info.box)), uRect: u(rect), uBias: u(0), ...extra },
        ...(opaque ? { blending: NoBlending, side: DoubleSide } : premultiplied),
      }));
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    const full = new Vector4(0, 0, 1, 1);

    for (const k of OPENINGS) {
      const info = man.inner[k];
      const power = u(0);
      const inner = layer(info, INNER_FRAG, tex.inner, tex.innerN, new Vector4(...info.uv), { uPower: power }, {}, true);
      inner.renderOrder = 10;
      const wall = new Mesh(wallGeometry(assets.i16(info.rim)), new ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, uniforms: this.shared, side: DoubleSide, blending: NoBlending }));
      wall.renderOrder = 11;
      wall.frustumCulled = false;
      this.root.add(wall);
      const pos = assets.i16(info.pos);
      const lamps: number[] = [];
      for (const [lx, ly] of info.leds) {
        let best = 1e9, z = 0;
        for (let i = 0; i < pos.length; i += 3) { const d = (pos[i] / 16 - lx) ** 2 + (pos[i + 1] / 16 - ly) ** 2; if (d < best) { best = d; z = pos[i + 2] / 16; } }
        lamps.push(this.lampPx.length);
        this.lampPx.push({ p: new Vector3(lx, ly, z + 7), opening: k });
      }
      const b = info.box;
      this.openings[k] = { inner, wall, power, lamps, centre: new Vector3((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 20) };
      if (/^sh[LR]/.test(k)) { inner.layers.enable(REFLECT_LAYER); wall.layers.enable(REFLECT_LAYER); }
    }

    this.body = layer(man.body, BODY_FRAG, tex.body, tex.bodyN, full, { uGloss: u(1) });
    this.body.renderOrder = 12;
    this.body.layers.enable(REFLECT_LAYER);
    this.head = layer(man.head, HEAD_FRAG, tex.head, tex.headN, full, { ...this.face }, { HEAD: '' });
    this.head.renderOrder = HEAD_ORDER;
    (this.head.material as ShaderMaterial).uniforms.uBias.value = 0.025;

    for (const id of PARTS) {
      const p = new PartMesh(id, assets, this.shared);
      this.parts[id] = p;
      this.root.add(p.seatMesh, p.frontMesh);
      this.shadowScene.add(p.shadowMesh);
    }
  }

  /** after poses are written: push uniforms, hide what cannot be seen, move the lamps with the turntable */
  sync(spin: number): void {
    this.root.rotation.y = spin;
    const c = Math.cos(spin), s = Math.sin(spin);
    this.shared.uSpin.value.set(c, s);
    for (const id of PARTS) this.parts[id].sync();
    for (const k of OPENINGS) {
      const o = this.openings[k];
      const p = this.parts[k];
      const open = p.morph > 0 || p.pos.lengthSq() > 0.5 || p.give.lengthSq() > 0.5;
      o.inner.visible = open;
      o.wall.visible = open;
    }
    const v = new Vector3();
    this.lampPx.forEach(({ p, opening }, i) => {
      pxToWorld(p.x, p.y, p.z, v);
      const o = this.openings[opening];
      this.lamps[i].set(c * v.x + s * v.z, v.y, -s * v.x + c * v.z, o.inner.visible ? o.power.value : 0);
    });
  }

  /** a front-plate point in the bay */
  toWorld(v: Vector3, out = new Vector3()): Vector3 {
    return pxToWorld(v.x, v.y, v.z, out).applyMatrix4(this.root.matrixWorld);
  }
}
