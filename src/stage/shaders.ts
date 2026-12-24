import { PLACE_GLSL } from './frame';

/** the art is blended in its own gamma space, so sheer fabric and hair composite exactly as they were painted */
export const GAMMA_GLSL = /* glsl */ `
vec3 dec(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
vec3 enc(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
`;

/** everything that is alive in the pose is a function of the front-plate position, so layers can never drift apart */
export const RIG_GLSL = /* glsl */ `
uniform float uTime;
uniform float uBreath;
uniform float uSwing;
uniform vec3 uHead;
float bump(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }
vec3 rig(vec3 q) {
  float chest = bump(q.xy, vec2(475.0, 385.0), vec2(150.0, 95.0));
  float belly = bump(q.xy, vec2(475.0, 590.0), vec2(120.0, 70.0));
  float up = 1.0 - smoothstep(420.0, 690.0, q.y);
  q.z += uBreath * (2.6 * chest + 1.0 * belly);
  q.y -= uBreath * (0.85 * up + 0.8 * chest);
  q.x += uBreath * (q.x - 471.0) * 0.0024 * chest;
  return q;
}
vec3 turnHead(vec3 q, float w) {
  vec2 d = q.xy - vec2(486.0, 252.0);
  float a = uHead.z * w, c = cos(a), s = sin(a);
  q.xy = vec2(486.0, 252.0) + vec2(c * d.x - s * d.y, s * d.x + c * d.y) + uHead.xy * w;
  return q;
}
`;

export const LIGHT_GLSL = /* glsl */ `
uniform vec2 uSpin;
uniform vec3 uKeyDir, uKeyCol;
uniform vec3 uKeyPool;
uniform vec3 uAmbTop, uAmbLow, uRimL, uRimR;
uniform vec3 uArmCol;
uniform float uArmY;
uniform vec4 uLamp[6];
uniform vec3 uLampCol;
uniform vec3 uEye;
uniform float uFaceFill;
uniform float uGlobal;
${GAMMA_GLSL}
vec3 unpackN(vec3 t) { vec2 n = t.xy * 2.0 - 1.0; return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))); }
vec3 spinN(vec3 n) { return vec3(uSpin.x * n.x + uSpin.y * n.z, n.y, -uSpin.y * n.x + uSpin.x * n.z); }

/** irradiance on the figure; the painted light stays, this decides how much of it the bay lets through */
vec3 irradiance(vec3 n, vec3 w, vec3 v, float shade) {
  float k = max(0.0, (dot(n, uKeyDir) + 0.34) / 1.34);
  k = mix(k, k * k, 0.45);
  // the highlights are painted already: lift the half tones, hold the peak
  k *= 1.32 - 0.50 * k;
  float pool = uKeyPool.y + (1.0 - uKeyPool.y) * exp(-pow((w.y - uKeyPool.x) / uKeyPool.z, 2.0));
  vec3 L = uKeyCol * k * pool * (1.0 - 0.72 * shade);
  L += mix(uAmbLow, uAmbTop, n.y * 0.5 + 0.5) * (1.0 - 0.35 * shade);
  float dy = w.y - uArmY;
  float side = 0.30 + 0.70 * smoothstep(0.05, 0.95, abs(n.x));
  L += uArmCol * side / (1.0 + dy * dy * 1.1);
  float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.4);
  L += uRimL * f * smoothstep(-0.1, 0.75, -n.x) + uRimR * f * smoothstep(-0.1, 0.75, n.x);
  L += vec3(1.0, 0.93, 0.90) * uFaceFill * exp(-pow((w.y - 14.4) / 1.7, 2.0)) * max(0.0, n.z);
  for (int i = 0; i < 6; i++) {
    vec3 d = uLamp[i].xyz - w; float r2 = dot(d, d);
    L += uLampCol * uLamp[i].w * (0.35 + 0.65 * max(0.0, dot(n, d) / sqrt(r2 + 1e-4))) * exp(-r2 * 2.6) / (1.0 + r2 * 22.0);
  }
  return L;
}
float sheen(vec3 n, vec3 v, float p) { vec3 h = normalize(uKeyDir + v); return pow(max(dot(n, h), 0.0), p); }
`;

/**
 * Each relief is drawn twice: the solid core writes depth, then the soft fringe is laid over without writing any.
 * Otherwise a nearly invisible edge pixel would claim its depth and punch a hole into whatever lies behind it.
 */
const CUT_GLSL = /* glsl */ `
void cut(float a) {
  #ifdef FRINGE
    if (a < 0.004 || a >= CUT) discard;
  #else
    if (a < CUT) discard;
  #endif
}
`;

export const LAYER_VERT = /* glsl */ `
uniform vec4 uBox;
uniform vec4 uRect;
uniform float uBias;
varying vec2 vUv;
varying vec2 vPx;
varying vec3 vW;
${RIG_GLSL}
${PLACE_GLSL}
void main() {
  vec3 q = position / 16.0;
  vPx = q.xy;
  vUv = uRect.xy + (q.xy - uBox.xy) / (uBox.zw - uBox.xy) * (uRect.zw - uRect.xy);
  float turn = 0.0;
  #ifdef HEAD
    float fall = smoothstep(236.0, 492.0, q.y);
    turn = mix(1.0, 0.28, fall);
    q.x += fall * (1.5 * sin(uTime * 0.83 + q.y * 0.017) + 0.8 * sin(uTime * 1.31 + q.y * 0.031 + q.x * 0.02) - uSwing * 30.0);
  #else
    turn = 1.0 - smoothstep(204.0, 264.0, q.y);
  #endif
  q = turnHead(rig(q), turn);
  vec4 w = modelMatrix * vec4(place(q), 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  vec4 b = projectionMatrix * (mv + vec4(0.0, 0.0, uBias, 0.0));
  gl_Position.z = b.z / b.w * gl_Position.w;
}
`;

export const BODY_FRAG = /* glsl */ `
uniform sampler2D map, nmap, uShade;
uniform float uGloss;
uniform vec2 uFoot;
varying vec2 vUv;
varying vec2 vPx;
varying vec3 vW;
${LIGHT_GLSL}
${CUT_GLSL}
void main() {
  vec4 t = texture2D(map, vUv);
  // a foot inside a sock would show beside it once the table turns
  float a = t.a * (1.0 - smoothstep(1371.0, 1378.0, vPx.y) * (vPx.x < 470.5 ? uFoot.x : uFoot.y));
  cut(a);
  vec3 c = dec(t.rgb / max(t.a, 1e-3));
  vec3 n = normalize(spinN(unpackN(texture2D(nmap, vUv).xyz)));
  vec3 v = normalize(uEye - vW);
  float sh = texture2D(uShade, vec2(vPx.x / 944.0, 1.0 - vPx.y / 1672.0)).r;
  float skin = smoothstep(0.02, 0.10, c.r - c.b) * smoothstep(0.10, 0.35, c.g);
  vec3 L = irradiance(n, vW, v, sh);
  vec3 o = c * L;
  float hi = sheen(n, v, 22.0) * 0.045 + sheen(n, v, 90.0) * 0.06;
  o += uKeyCol * hi * mix(0.25, 1.0, skin) * uGloss * (1.0 - sh);
  gl_FragColor = vec4(enc(o * uGlobal) * a, a);
}
`;

/** her face: lids, gaze and the corners of the mouth are small warps of the painted pixels, nothing is redrawn */
export const HEAD_FRAG = /* glsl */ `
uniform sampler2D map, nmap;
uniform vec4 uBox;
uniform vec4 uRect;
uniform float uBlink, uSmile, uBlush;
uniform vec2 uGaze;
varying vec2 vUv;
varying vec2 vPx;
varying vec3 vW;
${LIGHT_GLSL}
${CUT_GLSL}
const float LU[9] = float[9](149.4, 145.6, 142.6, 140.7, 139.9, 140.2, 141.9, 144.8, 148.6);
const float LD[9] = float[9](149.4, 150.7, 151.9, 152.3, 151.6, 150.1, 149.1, 148.6, 148.6);
const float RU[9] = float[9](141.2, 136.5, 132.3, 129.6, 128.2, 127.6, 128.0, 128.9, 130.0);
const float RD[9] = float[9](141.2, 139.7, 139.0, 138.7, 138.4, 137.3, 135.4, 132.6, 130.0);
vec2 curve(float u, bool left) {
  float f = clamp(u, 0.0, 1.0) * 8.0; int i = int(min(floor(f), 7.0)); float t = f - float(i);
  return left ? vec2(mix(LU[i], LU[i + 1], t), mix(LD[i], LD[i + 1], t)) : vec2(mix(RU[i], RU[i + 1], t), mix(RD[i], RD[i + 1], t));
}
vec2 eye(vec2 p, float x0, float x1, bool left, float blink, vec2 gaze) {
  float u = (p.x - x0) / (x1 - x0);
  if (u <= 0.0 || u >= 1.0) return p;
  vec2 k = curve(u, left);
  float edge = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.84, u);
  float top = k.x - 2.0 - 8.5 * edge;
  float lid = mix(k.x, k.y + 0.25, blink);
  if (p.y < lid && p.y > top) {
    float lash = 2.3, d = lid - p.y, total = max(lid - top, 0.5), src = k.x - top;
    float s = d < lash ? d : lash + (d - lash) * max(src - lash, 0.0) / max(total - lash, 0.01);
    p.y = k.x - min(s, src);
  } else if (p.y >= lid && p.y < k.y) {
    float g = smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.7, u);
    float h = (p.y - k.x) / max(k.y - k.x, 0.5);
    float x = p.x - gaze.x * g;
    vec2 k2 = curve((x - x0) / (x1 - x0), left);
    p = vec2(x, mix(k2.x, k2.y, clamp(h - gaze.y * g * h * (1.0 - h) * 0.35, 0.0, 1.0)));
  }
  return p;
}
const vec2 TUCK[12] = vec2[12](vec2(545.0, 256.0), vec2(556.0, 264.5), vec2(560.0, 267.0), vec2(564.0, 269.5), vec2(568.0, 271.3), vec2(572.0, 272.8), vec2(580.0, 274.6), vec2(588.0, 277.0), vec2(596.0, 278.6), vec2(604.0, 279.6), vec2(614.0, 281.2), vec2(626.0, 283.4));
float tucked(vec2 p) {
  if (p.x < 553.0 || p.y < 262.0) return 1.0;
  float y = TUCK[11].y;
  for (int i = 0; i < 11; i++) if (p.x >= TUCK[i].x && p.x < TUCK[i + 1].x) y = mix(TUCK[i].y, TUCK[i + 1].y, (p.x - TUCK[i].x) / (TUCK[i + 1].x - TUCK[i].x));
  return 1.0 - smoothstep(-0.3, 1.1, p.y - y) * smoothstep(553.0, 558.0, p.x);
}
void main() {
  vec2 p = vPx;
  if (p.y > 118.0 && p.y < 160.0) {
    if (p.x < 465.0) p = eye(p, 420.5, 451.5, true, uBlink, uGaze);
    else p = eye(p, 478.5, 503.5, false, uBlink, uGaze);
  }
  vec2 a = (p - vec2(457.5, 197.0)) / vec2(8.0, 7.0), b = (p - vec2(497.0, 187.4)) / vec2(8.0, 7.0);
  float sa = exp(-dot(a, a)), sb = exp(-dot(b, b));
  p += uSmile * (sa * vec2(0.55, 1.25) + sb * vec2(-0.55, 1.35));
  vec2 uv = uRect.xy + (p - uBox.xy) / (uBox.zw - uBox.xy) * (uRect.zw - uRect.xy);
  vec4 t = texture2D(map, uv);
  vec3 c = dec(t.rgb / max(t.a, 1e-3));
  // on her left the hair falls behind the shoulder: it stops at the contour it was painted against
  t.a = texture2D(map, vUv).a * tucked(vPx);
  cut(t.a);
  vec2 ch1 = (vPx - vec2(432.0, 168.0)) / vec2(15.0, 11.0), ch2 = (vPx - vec2(511.0, 155.0)) / vec2(16.0, 12.0);
  float flush = uBlush * (exp(-dot(ch1, ch1)) + exp(-dot(ch2, ch2)));
  c *= mix(vec3(1.0), vec3(1.06, 0.80, 0.82), flush);
  vec3 n = normalize(spinN(unpackN(texture2D(nmap, vUv).xyz)));
  vec3 v = normalize(uEye - vW);
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  float skin = smoothstep(0.12, 0.26, lum) * step(vPx.y, 236.0);
  vec3 L = irradiance(n, vW, v, 0.0);
  vec3 o = c * L;
  o += uKeyCol * (sheen(n, v, 26.0) * 0.045 + sheen(n, v, 110.0) * 0.05) * skin;
  o += uKeyCol * c * sheen(n, v, 9.0) * 0.55 * (1.0 - skin);
  gl_FragColor = vec4(enc(o * uGlobal) * t.a, t.a);
}
`;

export const INNER_FRAG = /* glsl */ `
uniform sampler2D map, nmap;
uniform float uPower;
varying vec2 vUv;
varying vec2 vPx;
varying vec3 vW;
${LIGHT_GLSL}
void main() {
  vec3 c = dec(texture2D(map, vUv).rgb);
  vec3 t = texture2D(nmap, vUv).xyz;
  vec3 n = normalize(spinN(unpackN(t)));
  vec3 v = normalize(uEye - vW);
  float metal = smoothstep(0.06, 0.32, dot(c, vec3(0.33))) * (1.0 - smoothstep(0.12, 0.34, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))));
  vec3 L = irradiance(n, vW, v, 0.10) * 0.94;
  vec3 o = c * L * 1.12;
  o += (uKeyCol * (sheen(n, v, 34.0) * 0.34 + sheen(n, v, 160.0) * 0.55) + uArmCol * 0.10) * metal * (0.25 + c);
  float e = t.z;
  o = mix(o, o * 0.25, e * (1.0 - uPower));
  o += (vec3(0.22, 0.46, 1.0) * 2.6 * e + vec3(0.75, 0.88, 1.0) * 3.4 * e * e * e) * uPower;
  gl_FragColor = vec4(enc(o * uGlobal), 1.0);
}
`;

/** cut edge of an opening: silicone skin, a foam line, a brushed frame, then the dark of the cavity */
export const WALL_VERT = /* glsl */ `
attribute vec2 aEdge;
varying vec2 vEdge;
varying vec3 vW;
varying vec3 vN;
${RIG_GLSL}
${PLACE_GLSL}
void main() {
  vEdge = aEdge;
  vec3 q = rig(position);
  vec4 w = modelMatrix * vec4(place(q), 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * vec3(normal.x, -normal.y, normal.z));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const LID_VERT = /* glsl */ `
${RIG_GLSL}
${PLACE_GLSL}
void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(place(rig(position)), 1.0); }
`;
export const WALL_FRAG = /* glsl */ `
varying vec2 vEdge;
varying vec3 vW;
varying vec3 vN;
${LIGHT_GLSL}
void main() {
  // from straight ahead the wall is seen edge on and is thinner than a pixel. One sample of it would be a bright dot:
  // what such a pixel holds is a sliver of the light stripes and mostly the dark below them
  float slope = fwidth(vEdge.x), thin = min(1.0, 7.0 / max(slope, 0.001));
  if (slope > 110.0) discard;
  float d = clamp(vEdge.x, 0.0, 30.0);
  vec3 skin = vec3(0.62, 0.33, 0.23), foam = vec3(0.70, 0.62, 0.60), steel = vec3(0.30, 0.29, 0.32), dark = vec3(0.020, 0.016, 0.022);
  float w = slope + 0.05;
  vec3 c = mix(skin, foam, smoothstep(3.6 - w, 3.6 + w, d));
  c = mix(c, steel, smoothstep(4.8 - w, 4.8 + w, d));
  c = mix(dark, mix(c, dark, smoothstep(6.6 - w, 8.4 + w, d)), thin * thin);
  vec3 n = normalize(vN);
  vec3 v = normalize(uEye - vW);
  vec3 L = irradiance(n, vW, v, 0.25);
  vec3 o = c * L * (1.0 - 0.75 * smoothstep(2.0, 16.0, d));
  o += uKeyCol * sheen(n, v, 30.0) * 0.4 * thin * thin * smoothstep(4.6, 5.0, d) * (1.0 - smoothstep(6.4, 7.0, d));
  gl_FragColor = vec4(enc(o * uGlobal), 1.0);
}
`;

/** a removable part: worn pixels while seated, the art's own floating piece once it is free */
export const PART_VERT = /* glsl */ `
attribute vec3 aFloat;
uniform vec4 uSeatBox, uSeatRect, uFloatBox, uFloatRect;
uniform vec2 uFloatC;
uniform float uMorph, uScale, uBias, uSoft, uFlutter;
uniform vec3 uPos, uGive, uVel;
uniform mat3 uRot;
varying vec2 vSeatUv, vFloatUv;
varying vec2 vPx;
varying vec3 vW;
varying float vDrape;
${RIG_GLSL}
${PLACE_GLSL}
void main() {
  vec3 seat = position / 16.0, flo = aFloat / 16.0;
  vPx = seat.xy;
  vSeatUv = uSeatRect.xy + (seat.xy - uSeatBox.xy) / (uSeatBox.zw - uSeatBox.xy) * (uSeatRect.zw - uSeatRect.xy);
  vFloatUv = uFloatRect.xy + (flo.xy + uFloatC - uFloatBox.xy) / (uFloatBox.zw - uFloatBox.xy) * (uFloatRect.zw - uFloatRect.xy);
  float size = length(uFloatBox.zw - uFloatBox.xy) * 0.5;
  float far = clamp(length(flo.xy) / size, 0.0, 1.0);
  vec3 body = uRot * (flo * uScale);
  // cloth trails behind the hand and settles; shells are rigid
  vec3 lag = -uVel * uSoft * far * far;
  lag.z += uSoft * uFlutter * far * 14.0 * sin(uTime * 2.1 + flo.x * 0.05 + flo.y * 0.035);
  vDrape = uSoft * uFlutter * far * 0.35 * cos(uTime * 2.1 + flo.x * 0.05 + flo.y * 0.035);
  vec3 a = rig(seat) + uPos + uGive * (0.35 + 0.65 * far);
  vec3 b = vec3((uSeatBox.xy + uSeatBox.zw) * 0.5, 40.0) + uPos + uGive + body + lag;
  vec3 q = mix(a, b, uMorph);
  vec4 w = modelMatrix * vec4(place(q), 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  vec4 e = projectionMatrix * (mv + vec4(0.0, 0.0, uBias, 0.0));
  gl_Position.z = e.z / e.w * gl_Position.w;
}
`;
export const PART_FRAG = /* glsl */ `
uniform sampler2D map, nmap, uShade;
uniform vec4 uSeatRect, uFloatRect;
uniform float uMorph, uCross, uAlpha, uHot, uCloth, uLift, uHide;
uniform mat3 uRot;
varying vec2 vSeatUv, vFloatUv;
varying vec2 vPx;
varying vec3 vW;
varying float vDrape;
${LIGHT_GLSL}
${CUT_GLSL}
void main() {
  vec4 s = texture2D(map, clamp(vSeatUv, uSeatRect.xy, uSeatRect.zw));
  vec4 f = texture2D(map, clamp(vFloatUv, uFloatRect.xy, uFloatRect.zw));
  vec4 t = mix(s, f, uCross);
  float a = t.a * (1.0 - uHide * smoothstep(1514.0, 1530.0, vPx.y));
  cut(a);
  a *= uAlpha;
  vec3 c = dec(t.rgb / max(t.a, 1e-3));
  vec3 ns = unpackN(texture2D(nmap, vSeatUv).xyz), nf = unpackN(texture2D(nmap, vFloatUv).xyz);
  // the part turns in plate space, where y points down
  nf = (uRot * (nf * vec3(1.0, -1.0, 1.0))) * vec3(1.0, -1.0, 1.0);
  nf.x += vDrape;
  vec3 n = normalize(spinN(mix(ns, nf, uCross)));
  vec3 v = normalize(uEye - vW);
  float sh = texture2D(uShade, vec2(vPx.x / 944.0, 1.0 - vPx.y / 1672.0)).r * (1.0 - uLift);
  vec3 L = irradiance(n, vW, v, sh);
  vec3 o = c * L;
  o += uKeyCol * (sheen(n, v, 22.0) * 0.06 + sheen(n, v, 90.0) * 0.08) * (1.0 - uCloth) * smoothstep(0.0, 0.2, c.r);
  float edge = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.0);
  o += uHot * vec3(0.95, 0.42, 0.46) * (0.035 + 0.55 * edge);
  gl_FragColor = vec4(enc(o * uGlobal) * a, a);
}
`;

/** parts throw a soft shadow back onto the front plate, along the key light */
export const SHADOW_VERT = /* glsl */ `
attribute vec3 aFloat;
uniform vec4 uSeatBox, uSeatRect, uFloatBox, uFloatRect;
uniform vec2 uFloatC;
uniform float uMorph, uScale;
uniform vec3 uPos, uGive;
uniform mat3 uRot;
varying vec2 vSeatUv, vFloatUv;
void main() {
  vec3 seat = position / 16.0, flo = aFloat / 16.0;
  vSeatUv = uSeatRect.xy + (seat.xy - uSeatBox.xy) / (uSeatBox.zw - uSeatBox.xy) * (uSeatRect.zw - uSeatRect.xy);
  vFloatUv = uFloatRect.xy + (flo.xy + uFloatC - uFloatBox.xy) / (uFloatBox.zw - uFloatBox.xy) * (uFloatRect.zw - uFloatRect.xy);
  vec3 a = seat + uPos + uGive, b = vec3((uSeatBox.xy + uSeatBox.zw) * 0.5, 40.0) + uPos + uGive + uRot * (flo * uScale);
  vec3 q = mix(a, b, uMorph);
  float h = max(0.0, uPos.z + uGive.z);
  q.xy += h * vec2(0.34, 0.52);
  gl_Position = vec4(q.x / 944.0 * 2.0 - 1.0, 1.0 - q.y / 1672.0 * 2.0, 0.0, 1.0);
}
`;
export const SHADOW_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec4 uSeatRect, uFloatRect;
uniform float uCross, uCast;
varying vec2 vSeatUv, vFloatUv;
void main() {
  float a = mix(texture2D(map, clamp(vSeatUv, uSeatRect.xy, uSeatRect.zw)).a, texture2D(map, clamp(vFloatUv, uFloatRect.xy, uFloatRect.zw)).a, uCross);
  gl_FragColor = vec4(vec3(a * uCast), 1.0);
}
`;
