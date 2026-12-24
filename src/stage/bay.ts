import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, DoubleSide, Group,
  LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, PlaneGeometry, Points, Scene, ShaderMaterial, Texture, Vector2,
  Vector3, type IUniform,
} from 'three';
import { GAMMA_GLSL } from './shaders';

const u = <T>(value: T): IUniform<T> => ({ value });
type RGB = [number, number, number];

export const GROUND = -0.26;
export const TABLE_R = 3.42;
const ARM_R = 4.2;

/** boxes only: everything back there is out of focus, silhouettes and lamps are what count */
class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private emi: number[] = [];
  private idx: number[] = [];

  box(x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, e: RGB = [0, 0, 0]): this {
    const faces: [RGB, RGB, RGB][] = [
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    ];
    const s: RGB = [w / 2, h / 2, d / 2];
    for (const [n, a, b] of faces) {
      const i = this.pos.length / 3;
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        this.pos.push(x + (n[0] + a[0] * p + b[0] * q) * s[0], y + (n[1] + a[1] * p + b[1] * q) * s[1], z + (n[2] + a[2] * p + b[2] * q) * s[2]);
        this.nor.push(...n); this.col.push(...c); this.emi.push(...e);
      }
      this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    return this;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    const f = (a: number[]) => new BufferAttribute(new Float32Array(a), 3);
    g.setAttribute('position', f(this.pos)); g.setAttribute('normal', f(this.nor));
    g.setAttribute('aCol', f(this.col)); g.setAttribute('aEmi', f(this.emi));
    g.setIndex(this.idx);
    return g;
  }
}

function room(): BufferGeometry {
  const k = new Kit();
  const wall: RGB = [0.115, 0.095, 0.125], steel: RGB = [0.13, 0.115, 0.14], dark: RGB = [0.05, 0.042, 0.055];
  k.box(0, 13, -20.5, 70, 27, 1, wall);
  // roller door
  for (let i = 0; i < 27; i++) k.box(0, 0.3 + i * 0.56, -19.8, 12.4, 0.46, 0.3 + (i % 2) * 0.05, [0.16, 0.135, 0.165]);
  k.box(0, 15.9, -19.4, 13.6, 1.3, 1.2, dark).box(-6.7, 7.5, -19.4, 0.7, 16, 0.9, dark).box(6.7, 7.5, -19.4, 0.7, 16, 0.9, dark);
  // the two tubes that frame her
  for (const s of [-1, 1]) k.box(s * 6.7, 7.9, -18.75, 0.62, 12.6, 0.2, [0.2, 0.17, 0.19]).box(s * 6.7, 7.9, -18.55, 0.17, 11.8, 0.1, [0, 0, 0], [5.2, 3.75, 3.6]);
  // left: racks, spare shells in soft bags, a rail of clothes
  for (let i = 0; i < 5; i++) k.box(-16.2, 1.2 + i * 3.1, -16.2, 8.6, 0.16, 2.6, steel);
  for (const x of [-20.4, -12]) k.box(x, 7.4, -15, 0.2, 15.4, 0.2, steel);
  const boxes: [number, number, number, number, RGB][] = [
    [-18.9, 0, 1.9, 1.9, [0.20, 0.14, 0.13]], [-16.3, 0, 2.3, 1.3, [0.13, 0.12, 0.17]], [-13.6, 0, 1.4, 2.0, [0.17, 0.13, 0.15]],
    [-19.2, 1, 1.2, 1.4, [0.15, 0.14, 0.18]], [-17.2, 1, 1.7, 2.1, [0.22, 0.10, 0.11]], [-14.4, 1, 2.4, 1.2, [0.15, 0.12, 0.13]],
    [-18.3, 2, 2.8, 1.0, [0.12, 0.11, 0.14]], [-14.2, 2, 1.7, 1.9, [0.20, 0.15, 0.15]], [-16.9, 3, 1.4, 1.7, [0.17, 0.13, 0.16]], [-13.9, 3, 1.8, 1.2, [0.13, 0.12, 0.15]],
  ];
  for (const [x, row, w, h, c] of boxes) k.box(x, 1.3 + row * 3.1 + h / 2, -15.8, w, h, 1.6, c);
  k.box(-10, 12.6, -14.6, 3.6, 0.1, 0.1, steel);
  [[-11.2, 5.6, [0.30, 0.25, 0.28]], [-10.3, 4.9, [0.26, 0.06, 0.08]], [-9.5, 6.2, [0.22, 0.19, 0.23]], [-8.8, 5.2, [0.13, 0.11, 0.15]]].forEach(([x, h, c]) => k.box(x as number, 12.5 - (h as number) / 2, -14.6, 0.62, h as number, 1.3, c as RGB));
  // right: a bench somebody just left
  k.box(16, 4.3, -13.6, 11.4, 0.28, 3.2, [0.24, 0.16, 0.13]).box(11, 2, -13.6, 0.3, 4.4, 2.8, dark).box(18.4, 2.1, -13.6, 3.6, 3.9, 2.8, [0.10, 0.085, 0.11]);
  k.box(12.3, 6.5, -14.4, 0.12, 4.2, 0.12, dark).box(12.75, 8.6, -14.0, 1.1, 0.1, 0.1, dark).box(13.2, 8.25, -13.7, 1.25, 0.55, 1.0, [0.12, 0.09, 0.08], [0.16, 0.08, 0.035]).box(13.2, 7.93, -13.7, 0.95, 0.12, 0.8, [0, 0, 0], [15, 8.4, 3.9]);
  k.box(17.0, 6.7, -14.6, 3.3, 2.1, 0.16, dark, [0.05, 0.03, 0.06]).box(17.0, 5.0, -14.5, 0.4, 1.2, 0.3, dark).box(14.7, 4.75, -13.1, 0.55, 0.65, 0.5, [0.42, 0.34, 0.33]).box(20.2, 5.1, -13.6, 1.7, 1.3, 1.2, [0.2, 0.1, 0.1]);
  for (let i = 0; i < 6; i++) k.box(11.4 + i * 1.35, 11.9 - (i % 3) * 0.22, -19.7, 0.24, 2.3 - (i % 2) * 0.6, 0.2, [0.22, 0.19, 0.22]);
  k.box(14.8, 13.2, -19.8, 9.2, 0.14, 0.3, steel);
  // ceiling rails
  k.box(0, 20.6, -12, 50, 0.4, 0.4, steel).box(0, 20.9, -6, 50, 0.4, 0.4, dark);
  return k.build();
}

const ROOM_VERT = /* glsl */ `
attribute vec3 aCol, aEmi;
varying vec3 vP, vN, vC, vE;
void main() {
  vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal; vC = aCol; vE = aEmi;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const ROOM_FRAG = /* glsl */ `
uniform float uTubeL, uTubeR, uBench, uWarm, uDim;
varying vec3 vP, vN, vC, vE;
${GAMMA_GLSL}
vec3 tube(float x0, vec3 n) {
  vec2 d = vec2(x0 - vP.x, -18.5 - vP.z); float r = length(d);
  float h = smoothstep(17.0, 11.0, vP.y) * smoothstep(-3.0, 2.0, vP.y);
  return vec3(1.0, 0.72, 0.70) * (0.16 + 0.84 * max(0.0, dot(n.xz, d / (r + 0.01)))) * mix(0.35, 1.0, h) * 2.6 / (1.0 + r * r * 0.34);
}
void main() {
  vec3 n = vN;
  vec3 L = vec3(0.040, 0.031, 0.050) * (0.6 + 0.4 * n.y);
  L += tube(-6.7, n) * uTubeL + tube(6.7, n) * uTubeR;
  vec3 d = vec3(13.2, 7.9, -13.4) - vP; float r2 = dot(d, d);
  L += vec3(1.0, 0.55, 0.25) * (0.2 + 0.8 * max(0.0, dot(n, d / sqrt(r2 + 0.01)))) * 9.0 / (1.0 + r2 * 0.42) * uBench * step(vP.y, 8.4);
  L += vec3(0.30, 0.26, 0.34) * exp(-dot(vP.xz, vP.xz) * 0.006) * max(0.0, n.y) * uDim;
  float on = vE.r > 10.0 ? uBench : vE.r > 1.0 ? (vP.x < 0.0 ? uTubeL : uTubeR) : uDim;
  vec3 o = vC * L + vE * on * mix(vec3(1.0), vec3(1.12, 0.96, 0.86), uWarm);
  gl_FragColor = vec4(enc(o), 1.0);
}`;

const SHEET_VERT = /* glsl */ `
varying vec3 vP; varying vec2 vUv2; varying vec3 vN2;
void main() { vUv2 = uv; vN2 = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const REFLECT_GLSL = /* glsl */ `
uniform sampler2D uRefl;
uniform vec2 uRes;
/** mirrored figure, sharp at the soles, softer the further it reaches along the floor */
vec3 mirror(float away) {
  vec2 p = gl_FragCoord.xy / uRes; float r = clamp(away, 0.0, 6.0) * 0.0021 + 0.0004;
  vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    float k = exp(-0.38 * float(i * i + j * j)); vec2 o = vec2(float(i), float(j) * 1.5) * r * vec2(uRes.y / uRes.x, 1.0);
    s += texture2D(uRefl, p + o) * k; w += k;
  }
  return s.rgb / w;
}`;

const FLOOR_FRAG = /* glsl */ `
uniform float uKey, uRing, uArmY, uArm, uYaw; uniform vec3 uKeyTint;
varying vec3 vP;
${GAMMA_GLSL}
${REFLECT_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = length(vP.xz); float a = 1.0 - smoothstep(6.6, 11.5, r);
  if (a < 0.003) discard;
  float grain = noise(vP.xz * 1.3) * 0.5 + noise(vP.xz * 5.1) * 0.3 + noise(vP.xz * 19.0) * 0.2;
  vec3 base = vec3(0.034, 0.028, 0.038) * (0.75 + 0.5 * grain);
  float pool = exp(-r * r * 0.022);
  vec3 o = base * (uKeyTint * uKey * 1.5 * pool + 0.18);
  // light spilling from the table edge
  float e = max(0.0, r - ${TABLE_R.toFixed(2)});
  o += vec3(1.0, 0.70, 0.68) * uRing * (0.055 * exp(-e * 2.4) + 0.012 * exp(-e * 0.55)) * (0.8 + 0.4 * grain);
  o += dec(mirror(max(0.0, vP.z - 0.7))) * 0.10 * (0.7 + 0.6 * grain);
  o *= smoothstep(-0.02, 0.45, e) * 0.75 + 0.25;
  // painted index the table is read against
  float w = fwidth(vP.x) * 0.9, wz = fwidth(vP.z);
  float mark = (1.0 - smoothstep(0.028 - w, 0.028 + w, abs(vP.x))) * smoothstep(3.60 - wz, 3.60 + wz, vP.z) * (1.0 - smoothstep(4.28 - wz, 4.28 + wz, vP.z));
  o += vec3(0.42, 0.045, 0.075) * mark * (0.25 + uKey);
  gl_FragColor = vec4(enc(o) * a, a);
}`;

const TABLE_FRAG = /* glsl */ `
uniform sampler2D uEtch; uniform float uKey, uRing, uShod; uniform vec3 uKeyTint; uniform vec2 uSpin;
varying vec3 vP; varying vec2 vUv2;
${GAMMA_GLSL}
${REFLECT_GLSL}
float sole(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d) * 1.15); }
void main() {
  float r = length(vP.xz);
  float etch = texture2D(uEtch, vUv2).r;
  vec2 q = vec2(uSpin.x * vP.x - uSpin.y * vP.z, uSpin.y * vP.x + uSpin.x * vP.z);
  float ang = atan(vP.x, vP.z);
  float brushed = 0.5 + 0.5 * cos(ang * 2.0 + 0.5);
  vec3 base = vec3(0.050, 0.042, 0.054);
  float pool = exp(-r * r * 0.05);
  vec3 o = base * (uKeyTint * uKey * (1.35 * pool + 0.55 * pow(brushed, 5.0)) + 0.16);
  vec2 s = mix(vec2(0.40, 0.50), vec2(0.56, 0.72), uShod);
  float sh = max(sole(q, vec2(-0.55, 0.38), s), sole(q, vec2(0.52, 0.38), s));
  o *= 1.0 - 0.80 * sh;
  o += dec(mirror(max(0.0, vP.z - 0.75))) * (0.17 + 0.10 * pow(brushed, 3.0)) * (1.0 - 0.35 * sh);
  o += vec3(0.95, 0.80, 0.82) * etch * (0.055 + 0.20 * uKey * (0.35 + 0.65 * pow(brushed, 2.0))) * (1.0 - 0.7 * sh);
  float w = fwidth(r);
  o += vec3(1.0, 0.72, 0.70) * uRing * 0.35 * smoothstep(${(TABLE_R - 0.05).toFixed(3)} - w, ${(TABLE_R - 0.05).toFixed(3)} + w, r);
  float a = 1.0 - smoothstep(${TABLE_R.toFixed(3)} - w, ${TABLE_R.toFixed(3)}, r);
  gl_FragColor = vec4(enc(o), a);
}`;

const EDGE_FRAG = /* glsl */ `
uniform float uKey, uRing; varying vec3 vP; varying vec3 vN2; varying vec2 vUv2;
${GAMMA_GLSL}
void main() {
  float y = vP.y; float w = fwidth(y) * 0.8;
  float strip = smoothstep(-0.150 - w, -0.150 + w, y) * (1.0 - smoothstep(-0.085 - w, -0.085 + w, y));
  vec3 o = vec3(0.030, 0.026, 0.034) * (0.3 + 1.6 * uKey * max(0.0, vN2.z));
  o += vec3(0.5, 0.45, 0.48) * (1.0 - smoothstep(0.0, 0.014 + w, -y)) * 0.12 * uKey;
  o += vec3(1.0, 0.70, 0.67) * strip * (2.3 * uRing + 0.02);
  gl_FragColor = vec4(enc(o), 1.0);
}`;

const ARM_VERT = /* glsl */ `
attribute vec3 aSide;
varying vec3 vP, vN, vS;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vS = aSide; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ARM_FRAG = /* glsl */ `
uniform float uArm, uKey, uArmY; uniform vec3 uTint;
varying vec3 vP, vN, vS;
${GAMMA_GLSL}
void main() {
  // vS.x: 1 inner face, 0 other faces, 2 mast; vS.y across the face -1..1; vS.z along
  vec3 n = normalize(vN);
  vec3 o = vec3(0.075, 0.066, 0.082) * (0.10 + 0.9 * uKey * max(0.0, dot(n, normalize(vec3(-0.4, 0.75, 0.55)))) + 0.05 * uArm);
  if (vS.x > 1.5) {
    float near = exp(-pow((vP.y - uArmY) / 1.5, 2.0));
    o *= 0.5; o += vec3(1.0, 0.76, 0.74) * uArm * near * 0.055 * max(0.0, n.z);
    float f = abs(fract(vP.y * 2.0) - 0.5); float w = fwidth(vP.y * 2.0);
    float major = step(abs(fract(vP.y * 0.2 + 0.0001) - 0.5), 0.0) ;
    float tick = (1.0 - smoothstep(0.03, 0.03 + w, 0.5 - f)) * step(0.0, vS.y) * step(0.5, n.z);
    o += vec3(0.85, 0.72, 0.74) * tick * (0.035 + 0.25 * near * uArm) + major * 0.0;
  } else if (vS.x > 0.5) {
    float w = fwidth(vS.y);
    float s = 1.0 - smoothstep(0.34 - w, 0.34 + w, abs(vS.y));
    o += uTint * s * uArm * 3.1 * smoothstep(0.0, 0.05, vS.z) * smoothstep(1.0, 0.95, vS.z);
    o += uTint * (1.0 - s) * uArm * 0.05;
  }
  gl_FragColor = vec4(enc(o), 1.0);
}`;

const HAZE_FRAG = /* glsl */ `
uniform float uKey; uniform vec3 uTintA; varying vec2 vUv2;
void main() { vec2 p = (vUv2 - vec2(0.5, 0.60)) * vec2(2.0, 2.0); float d = dot(p, p); float a = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(uTintA * a * uKey, 1.0); }`;

function etching(font: string): Texture {
  const S = 2048, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const k = S / 2 / TABLE_R;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  const ring = (r: number, w: number, a: number) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * k, 0, Math.PI * 2); g.stroke(); };
  ring(3.02, 2.2, 0.8); ring(2.42, 1.6, 0.35); ring(1.5, 1.6, 0.22);
  for (let d = 0; d < 360; d += 2) {
    const l = d % 30 === 0 ? 0.24 : d % 10 === 0 ? 0.15 : 0.075;
    g.save(); g.rotate((d * Math.PI) / 180); g.globalAlpha = d % 10 === 0 ? 1 : 0.6; g.lineWidth = d % 30 === 0 ? 4 : 2.4;
    g.beginPath(); g.moveTo(0, 3.05 * k); g.lineTo(0, (3.05 + l) * k); g.stroke(); g.restore();
  }
  g.globalAlpha = 0.95; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `500 ${0.2 * k}px ${font}`;
  for (let d = 0; d < 360; d += 30) {
    // numerals read upright from the operator's side
    g.save(); g.rotate((-d * Math.PI) / 180); g.translate(0, 2.76 * k); g.fillText(String(d).padStart(3, '0'), 0, 0); g.restore();
  }
  // where to stand
  for (const x of [-0.55, 0.52]) {
    g.globalAlpha = 0.5; g.lineWidth = 2.2; g.beginPath(); g.ellipse(x * k, 0.42 * k, 0.47 * k, 0.92 * k, x * 0.12, 0, Math.PI * 2); g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 8;
  return t;
}

function armGeometry(): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], side: number[] = [], idx: number[] = [];
  const h = 0.13, t = 0.17, N = 96, a0 = (97 * Math.PI) / 180, a1 = (263 * Math.PI) / 180;
  // inner, outer, top, bottom faces of a flat bar bent behind her
  const faces: [number, (r: number) => [number, number][], (s: number, c: number) => RGB][] = [
    [1, () => [[0, -h], [0, h]], (s, c) => [-s, 0, -c]],
    [0, () => [[t, -h], [t, h]], (s, c) => [s, 0, c]],
    [0, () => [[0, h], [t, h]], () => [0, 1, 0]],
    [0, () => [[0, -h], [t, -h]], () => [0, -1, 0]],
  ];
  for (const [kind, prof, normal] of faces) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const a = a0 + ((a1 - a0) * i) / N, s = Math.sin(a), c = Math.cos(a);
      prof(0).forEach(([dr, y], j) => { pos.push((ARM_R + dr) * s, y, (ARM_R + dr) * c); nor.push(...normal(s, c)); side.push(kind, j ? 1 : -1, i / N); });
      if (i < N) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    }
  }
  for (const a of [a0, a1]) {
    const s = Math.sin(a), c = Math.cos(a), b = pos.length / 3;
    for (const [dr, y] of [[0, -h], [t, -h], [t, h], [0, h]]) { pos.push((ARM_R + dr) * s, y, (ARM_R + dr) * c); nor.push(0, 0, 1); side.push(0, 0, 0); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 3));
  g.setIndex(idx);
  return g;
}

function mastGeometry(): BufferGeometry {
  const k = new Kit(), z = -2.92, x = 3.1;
  for (const s of [-1, 1]) k.box(s * x, 12, z, 0.17, 25, 0.17, [2, 0, 0]);
  const g = k.build();
  const n = g.getAttribute('position').count, side = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { side[i * 3] = 2; side[i * 3 + 1] = Math.sign(g.getAttribute('position').getX(i)) * (Math.abs(g.getAttribute('position').getX(i)) > x ? -1 : 1); }
  g.setAttribute('aSide', new BufferAttribute(side, 3));
  return g;
}

function carriageGeometry(): BufferGeometry {
  const k = new Kit();
  for (const s of [-1, 1]) k.box(s * 3.1, 0, -2.92, 0.40, 0.56, 0.34, [0, 0, 0]);
  const g = k.build();
  g.setAttribute('aSide', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3));
  return g;
}

export class Bay {
  /** rendered small, blurred, and used as the plate behind everything */
  readonly backdrop = new Scene();
  /** sharp things around her */
  readonly near = new Group();
  readonly uniforms = {
    uTubeL: u(1), uTubeR: u(1), uBench: u(1), uWarm: u(0), uDim: u(1),
    uKey: u(1), uKeyTint: u(new Vector3(1, 0.93, 0.9)), uRing: u(1), uShod: u(1), uYaw: u(0), uSpin: u(new Vector2(1, 0)),
    uArm: u(1), uArmY: u(8), uTint: u(new Vector3(1, 0.74, 0.70)), uTintA: u(new Vector3(0.115, 0.082, 0.108)),
    uRefl: u<Texture | null>(null), uRes: u(new Vector2(1, 1)), uTime: u(0), uPx: u(1),
  };
  private readonly arm: Group;
  private readonly table: Mesh;

  constructor(font: string) {
    const U = this.uniforms;
    const roomGeo = room();
    const roomMat = new ShaderMaterial({ vertexShader: ROOM_VERT, fragmentShader: ROOM_FRAG, uniforms: U, side: DoubleSide });
    const upright = new Mesh(roomGeo, roomMat);
    const mirrored = new Mesh(roomGeo, roomMat);
    mirrored.scale.y = -1; mirrored.position.y = GROUND * 2;
    const far = new Mesh(new PlaneGeometry(90, 60).rotateX(-Math.PI / 2), new ShaderMaterial({
      vertexShader: SHEET_VERT, transparent: true, uniforms: U,
      fragmentShader: `uniform float uDim; varying vec3 vP; ${GAMMA_GLSL} void main(){ float d = clamp((vP.z + 22.0) / 26.0, 0.0, 1.0); vec3 o = vec3(0.020, 0.016, 0.023) * (0.5 + uDim); gl_FragColor = vec4(enc(o), mix(0.70, 0.90, d)); }`,
    }));
    far.position.y = GROUND; far.renderOrder = 2; mirrored.renderOrder = 0; upright.renderOrder = 1;
    this.backdrop.add(mirrored, far, upright);

    const sheet = (g: BufferGeometry, frag: string, order: number, extra: object = {}) => {
      const m = new Mesh(g, new ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: frag, uniforms: U, transparent: true, depthWrite: false, ...extra }));
      m.renderOrder = order; m.frustumCulled = false; return m;
    };
    const haze = sheet(new PlaneGeometry(17, 24), HAZE_FRAG, 1, { blending: AdditiveBlending, depthTest: false });
    haze.position.set(0, 10.4, -4.6);
    const floor = sheet(new CircleGeometry(11.6, 72).rotateX(-Math.PI / 2), FLOOR_FRAG, 2, { premultipliedAlpha: true });
    floor.position.y = GROUND;
    const edge = sheet(new CylinderGeometry(TABLE_R, TABLE_R + 0.04, -GROUND, 144, 1, true), EDGE_FRAG, 3, { transparent: false, depthWrite: true });
    edge.position.y = GROUND / 2;
    this.table = sheet(new CircleGeometry(TABLE_R, 144).rotateX(-Math.PI / 2), TABLE_FRAG, 4, { uniforms: { ...U, uEtch: u(etching(font)) }, depthWrite: true });
    this.near.add(haze, floor, edge, this.table);

    this.arm = new Group();
    const armMat = new ShaderMaterial({ vertexShader: ARM_VERT, fragmentShader: ARM_FRAG, uniforms: U, side: DoubleSide });
    const arc = new Mesh(armGeometry(), armMat), carriage = new Mesh(carriageGeometry(), armMat), mast = new Mesh(mastGeometry(), armMat);
    arc.renderOrder = 7; carriage.renderOrder = 6; mast.renderOrder = 5;
    this.arm.add(arc, carriage);
    this.near.add(this.arm, mast);
    this.near.add(this.dust());
  }

  private dust(): Points {
    const n = 80, p = new Float32Array(n * 3), s = new Float32Array(n);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - 0.5) * 17; p[i * 3 + 1] = rnd() * 17; p[i * 3 + 2] = -4 + rnd() * 10; s[i] = rnd(); }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aSeed', new BufferAttribute(s, 1));
    const m = new Points(g, new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uTime, uPx, uKey; varying float vA;
        void main(){ vec3 p = position; float t = uTime * (0.05 + aSeed * 0.06); p.y = mod(p.y - t * 1.6, 17.0); p.x += sin(t * 2.0 + aSeed * 40.0) * 0.6; p.z += cos(t * 1.7 + aSeed * 21.0) * 0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float off = abs(p.z - 0.6);
          gl_PointSize = uPx * (0.022 + 0.018 * aSeed + off * 0.012); float cone = exp(-p.x * p.x * 0.030);
          vA = uKey * cone * (0.30 + 0.5 * aSeed) / (1.0 + off * off * 0.55) * smoothstep(0.0, 1.5, p.y) * smoothstep(17.0, 15.0, p.y); }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.86, 0.82) * vA * 0.42 * smoothstep(1.0, 0.35, d), 1.0); }`,
    }));
    m.renderOrder = 70; m.frustumCulled = false;
    return m;
  }

  sync(spin: number, armY: number): void {
    this.arm.position.y = armY;
    this.uniforms.uArmY.value = armY;
    this.table.rotation.y = spin;
    this.uniforms.uYaw.value = spin;
    this.uniforms.uSpin.value.set(Math.cos(spin), Math.sin(spin));
  }
}
