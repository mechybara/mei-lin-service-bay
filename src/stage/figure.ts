import {
  AlwaysStencilFunc, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, EqualStencilFunc, Group, KeepStencilOp, Matrix3, Mesh,
  NoBlending, OneFactor, OneMinusSrcAlphaFactor, MaxEquation, ReplaceStencilOp, Scene, ShaderMaterial, ShapeUtils, Texture, Vector2,
  Vector3, Vector4, type IUniform,
} from 'three';
import type { MeiAssets, OpeningId, PartId } from '../assets';
import { pxToWorld } from './frame';
import {
  BODY_FRAG, HEAD_FRAG, INNER_FRAG, LAYER_VERT, LID_VERT, PART_FRAG, PART_VERT, SHADOW_FRAG, SHADOW_VERT, WALL_FRAG, WALL_VERT,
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
/**
 * Worn layers never swap places, but their reliefs graze each other. Each layer is pulled a little further forward in
 * depth only (not in position), so what lies over what is decided by the outfit and never by noise in the relief.
 */
const BIAS: Record<PartId, number> = {
  faL: 0.05, faR: 0.05, shL: 0.05, shR: 0.05, soL: 0.05, soR: 0.05, hiL: 0.05, hiR: 0.05, port: 0.05,
  sockL: 0.24, sockR: 0.24, shoeL: 0.48, shoeR: 0.48, skirt: 0.2, top: 0.24,
};
const HEAD_BIAS = 0.4;
const FRONT_BIAS = 0.5;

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

/** solid core first, soft fringe second, on the same vertices */
function split(geo: BufferGeometry, cut: number, make: (defines: Record<string, string>, depthWrite: boolean) => ShaderMaterial): Mesh {
  if (!geo.groups.length) { geo.addGroup(0, geo.index!.count, 0); geo.addGroup(0, geo.index!.count, 1); }
  const CUT = cut.toFixed(2);
  const m = new Mesh(geo, [make({ CUT }, true), make({ CUT, FRINGE: '' }, false)]);
  m.frustumCulled = false;
  return m;
}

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
  /** left and right edge of the loose part at half height; top and bottom edge at half width */
  readonly midX: [number, number];
  readonly midY: [number, number];
  /** roughly the shape of the loose part, x and y in turn, in its own flat coordinates */
  readonly rim: Float32Array;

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
      uMorph: u(0), uCross: u(0), uScale: u(this.scale), uBias: u(BIAS[id]), uSoft: u(this.cloth),
      uFlutter: u(0), uPos: u(this.pos), uGive: u(this.give), uVel: u(this.vel), uRot: u(this.rot),
      uHot: u(0), uCloth: u(this.cloth > 0 ? 1 : 0), uLift: u(0), uCast: u(0), uHide: u(0),
    };
    const mesh = (alpha: IUniform<number>) => split(geo, id === 'top' ? 0.26 : 0.6, (defines, depthWrite) => new ShaderMaterial({
      vertexShader: PART_VERT, fragmentShader: PART_FRAG, uniforms: { ...shared, ...this.own, uAlpha: alpha }, defines, ...premultiplied, depthWrite,
    }));
    this.seatMesh = mesh(this.seatAlpha);
    this.frontMesh = mesh(this.frontAlpha);
    this.seatMesh.renderOrder = SEAT_ORDER[id];
    const plain = geo.clone();
    plain.clearGroups();
    this.shadowMesh = new Mesh(plain, new ShaderMaterial({
      vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: this.own, depthTest: false, depthWrite: false,
      transparent: true, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor, side: DoubleSide,
    }));
    this.shadowMesh.frustumCulled = false;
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
    // how far its body really reaches at half height and half width, for lines that start on its edge
    const reach = (along: 0 | 1, span: number): [number, number] => {
      const c = along ? 0 : 1; let lo = 0, hi = 0;
      for (let i = 0; i < f.length; i += 3) if (Math.abs(f[i + c]) < span * 0.07) { lo = Math.min(lo, f[i + along]); hi = Math.max(hi, f[i + along]); }
      return [lo, hi];
    };
    this.midX = reach(0, this.floatSize.y); this.midY = reach(1, this.floatSize.x);
    // its silhouette row by row, a little wide of the outermost solid points
    const rows = 14, step = this.floatSize.y / rows, right: number[] = [], left: number[] = [];
    for (let r = 0; r < rows; r++) {
      const y = (r - rows / 2) * step; let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < f.length; i += 3) if (f[i + 1] >= y && f[i + 1] < y + step) { lo = Math.min(lo, f[i]); hi = Math.max(hi, f[i]); }
      if (hi > lo) { right.push(hi + 4, y, hi + 4, y + step); left.unshift(lo - 4, y + step, lo - 4, y); }
    }
    this.rim = new Float32Array([...right, ...left]);
    const o = assets.i16(p.outline);
    this.outline = Float32Array.from(o, (v) => v / 16);
  }

  get detached(): boolean { return this.morph > 0.5; }

  /** 1 while worn, gone after the first few pixels of travel */
  get worn(): number { return Math.max(0, 1 - (this.pos.length() + this.give.length()) / 10 - this.morph * 20); }

  /** hides what is inside another worn part */
  set hidden(v: number) { this.own.uHide.value = v; }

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
    this.own.uBias.value = BIAS[this.id] + (FRONT_BIAS - BIAS[this.id]) * this.front;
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

/** the opening itself as a lid: marks where a cavity may be seen, a hair wider than the cut so its soft edge has something behind it */
function lidGeometry(rim: Int16Array): BufferGeometry {
  const n = rim.length / 3, p: Vector2[] = [];
  for (let i = 0; i < n; i++) p.push(new Vector2(rim[i * 3] / 16, rim[i * 3 + 1] / 16));
  const flip = ShapeUtils.area(p) > 0 ? 1 : -1;
  const pos = new Float32Array(n * 3);
  p.forEach((q, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    pos.set([q.x + ((b.y - a.y) / l) * 1.4 * flip, q.y - ((b.x - a.x) / l) * 1.4 * flip, rim[i * 3 + 2] / 16], i * 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(ShapeUtils.triangulateShape(p, []).flat());
  return g;
}

interface Opening { inner: Mesh; wall: Mesh; lid: Mesh; power: IUniform<number>; lamps: number[] }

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

  private readonly foot = u(new Vector2());
  private readonly lampPx: { p: Vector3; opening: OpeningId }[] = [];

  constructor(assets: MeiAssets) {
    const { man, tex } = assets;
    const layer = (info: { box: [number, number, number, number]; pos: [number, number] } & Parameters<MeiAssets['index']>[0], frag: string, map: Texture, nmap: Texture, rect: Vector4, extra: Uniforms, opts: { bias?: number; head?: boolean; through?: object } = {}) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(assets.i16(info.pos), 3));
      g.setIndex(new BufferAttribute(assets.index(info), 1));
      const uniforms = { ...this.shared, map: u(map), nmap: u(nmap), uBox: u(new Vector4(...info.box)), uRect: u(rect), uBias: u(opts.bias ?? 0), ...extra };
      const m = opts.through
        ? new Mesh(g, new ShaderMaterial({ vertexShader: LAYER_VERT, fragmentShader: frag, uniforms, blending: NoBlending, side: DoubleSide, ...opts.through }))
        : split(g, 0.6, (defines, depthWrite) => new ShaderMaterial({ vertexShader: LAYER_VERT, fragmentShader: frag, uniforms, defines: opts.head ? { ...defines, HEAD: '' } : defines, ...premultiplied, depthWrite }));
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    const full = new Vector4(0, 0, 1, 1);

    OPENINGS.forEach((k, n) => {
      const info = man.inner[k];
      const power = u(0);
      const through = { stencilWrite: true, stencilRef: n + 1, stencilFunc: EqualStencilFunc, stencilZPass: KeepStencilOp };
      const inner = layer(info, INNER_FRAG, tex.inner, tex.innerN, new Vector4(...info.uv), { uPower: power }, { through });
      inner.renderOrder = 10;
      const wall = new Mesh(wallGeometry(assets.i16(info.rim)), new ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, uniforms: this.shared, side: DoubleSide, blending: NoBlending, ...through }));
      wall.renderOrder = 11;
      const lid = new Mesh(lidGeometry(assets.i16(info.rim)), new ShaderMaterial({
        vertexShader: LID_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', uniforms: this.shared, side: DoubleSide, colorWrite: false, depthWrite: false,
        stencilWrite: true, stencilRef: n + 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp,
      }));
      // an arm can swing in front of the torso, never the other way round
      lid.renderOrder = k === 'port' ? 8 : 9;
      wall.frustumCulled = lid.frustumCulled = false;
      this.root.add(wall, lid);
      const lamps: number[] = [];
      this.openings[k] = { inner, wall, lid, power, lamps };
      for (const [lx, ly] of info.leds) {
        lamps.push(this.lampPx.length);
        this.lampPx.push({ p: new Vector3(lx, ly, this.depth(lx, ly, k) + 7), opening: k });
      }
      if (/^sh[LR]/.test(k)) for (const m of [inner, wall, lid]) m.layers.enable(REFLECT_LAYER);
    });

    this.body = layer(man.body, BODY_FRAG, tex.body, tex.bodyN, full, { uGloss: u(1), uFoot: this.foot });
    this.body.renderOrder = 12;
    this.body.layers.enable(REFLECT_LAYER);
    this.head = layer(man.head, HEAD_FRAG, tex.head, tex.headN, full, { ...this.face }, { head: true, bias: HEAD_BIAS });
    this.head.renderOrder = HEAD_ORDER;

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
    const { sockL, sockR, shoeL, shoeR } = this.parts;
    this.foot.value.set(sockL.worn, sockR.worn);
    sockL.hidden = Math.min(sockL.worn, shoeL.worn);
    sockR.hidden = Math.min(sockR.worn, shoeR.worn);
    for (const id of PARTS) this.parts[id].sync();
    for (const k of OPENINGS) {
      const o = this.openings[k];
      const p = this.parts[k];
      const open = p.morph > 0 || p.pos.lengthSq() > 0.5 || p.give.lengthSq() > 0.5;
      o.inner.visible = o.wall.visible = o.lid.visible = open;
    }
    const v = new Vector3();
    this.lampPx.forEach(({ p, opening }, i) => {
      pxToWorld(p.x, p.y, p.z, v);
      const o = this.openings[opening];
      this.lamps[i].set(c * v.x + s * v.z, v.y, -s * v.x + c * v.z, o.inner.visible ? o.power.value : 0);
    });
  }

  /** how far the relief comes forward at a place on the front plate: her body, or the inside of one of the openings */
  depth(x: number, y: number, opening?: OpeningId): number {
    const pos = (opening ? this.openings[opening].inner : this.body).geometry.getAttribute('position').array;
    let best = Infinity, z = 0;
    for (let i = 0; i < pos.length; i += 3) { const d = (pos[i] / 16 - x) ** 2 + (pos[i + 1] / 16 - y) ** 2; if (d < best) { best = d; z = pos[i + 2] / 16; } }
    return z;
  }

  /** a front-plate point in the bay */
  toWorld(v: Vector3, out = new Vector3()): Vector3 {
    return pxToWorld(v.x, v.y, v.z, out).applyMatrix4(this.root.matrixWorld);
  }
}
