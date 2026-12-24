import {
  BufferAttribute, BufferGeometry, Camera, HalfFloatType, LinearFilter, Mesh, NoBlending, RGBAFormat, Scene, ShaderMaterial,
  UnsignedByteType, Vector2, WebGLRenderTarget, type IUniform, type Texture, type TextureDataType, type WebGLRenderer,
} from 'three';
import { GAMMA_GLSL } from './shaders';

const u = <T>(value: T): IUniform<T> => ({ value });
const VERT = `varying vec2 vUv2; void main(){ vUv2 = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const LEVELS = 5;

export class Post {
  readonly back: WebGLRenderTarget;
  readonly refl: WebGLRenderTarget;
  readonly shade: WebGLRenderTarget;
  readonly main: WebGLRenderTarget;
  readonly uniforms = { uBloom: u(0.55), uFade: u(1), uTime: u(0), uWarm: u(0), uVig: u(1) };

  /** width of the two text columns, as fractions of the frame */
  readonly quiet = u(new Vector2(0, 0));

  private readonly backB: WebGLRenderTarget;
  private readonly shadeB: WebGLRenderTarget;
  private readonly down: WebGLRenderTarget[] = [];
  private readonly up: WebGLRenderTarget[] = [];
  private readonly scene = new Scene();
  private readonly quad: Mesh;
  private readonly cam = new Camera();
  private readonly mBokeh: ShaderMaterial;
  private readonly mPlate: ShaderMaterial;
  private readonly mGauss: ShaderMaterial;
  private readonly mDown: ShaderMaterial;
  private readonly mUp: ShaderMaterial;
  private readonly mFinal: ShaderMaterial;
  private aspect = 1;

  constructor(private readonly gl: WebGLRenderer, samples: number) {
    const type: TextureDataType = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float') ? HalfFloatType : UnsignedByteType;
    const rt = (t: TextureDataType, depth: boolean) => {
      const r = new WebGLRenderTarget(4, 4, { type: t, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: depth, stencilBuffer: depth, generateMipmaps: false });
      return r;
    };
    this.back = rt(type, true); this.backB = rt(type, false);
    this.refl = rt(UnsignedByteType, true);
    this.shade = rt(UnsignedByteType, false); this.shadeB = rt(UnsignedByteType, false);
    this.main = rt(type, true);
    this.main.samples = samples;
    this.shade.setSize(236, 418); this.shadeB.setSize(236, 418);
    for (let i = 0; i < LEVELS; i++) { this.down.push(rt(type, false)); this.up.push(rt(type, false)); }

    const mat = (fragmentShader: string, uniforms: Record<string, IUniform>) => new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending });
    this.mBokeh = mat(/* glsl */ `
      uniform sampler2D map; uniform float uR, uAspect; varying vec2 vUv2; ${GAMMA_GLSL}
      void main() {
        vec3 s = vec3(0.0); float w = 0.0;
        for (int i = 0; i < 30; i++) {
          float f = float(i) + 0.5, r = sqrt(f / 30.0), a = f * 2.39996323;
          vec3 c = dec(texture2D(map, vUv2 + vec2(cos(a), sin(a) * uAspect) * r * uR).rgb);
          float k = 1.0 + 1.6 * smoothstep(0.4, 3.0, max(c.r, max(c.g, c.b)));
          s += c * k; w += k;
        }
        gl_FragColor = vec4(enc(s / w), 1.0);
      }`, { map: u<Texture | null>(null), uR: u(0.012), uAspect: u(1) });
    this.mPlate = mat(/* glsl */ `
      uniform sampler2D map; uniform vec2 uQuiet; varying vec2 vUv2;
      void main() {
        // the lamps of the room go down where the interface has something to say
        float l = 1.0 - smoothstep(uQuiet.x * 0.74, uQuiet.x * 1.10 + 0.001, vUv2.x), r = smoothstep(1.0 - uQuiet.y * 1.16 - 0.001, 1.0 - uQuiet.y * 0.84, vUv2.x);
        gl_FragColor = vec4(texture2D(map, vUv2).rgb * (1.0 - 0.80 * max(l * step(0.001, uQuiet.x), r * step(0.001, uQuiet.y))), 1.0);
      }`, { map: u<Texture | null>(null), uQuiet: this.quiet });
    this.mGauss = mat(/* glsl */ `
      uniform sampler2D map; uniform vec2 uD; varying vec2 vUv2;
      void main(){ vec4 s = texture2D(map, vUv2) * 0.227; s += (texture2D(map, vUv2 + uD * 1.385) + texture2D(map, vUv2 - uD * 1.385)) * 0.316; s += (texture2D(map, vUv2 + uD * 3.231) + texture2D(map, vUv2 - uD * 3.231)) * 0.070; gl_FragColor = s; }`,
      { map: u<Texture | null>(null), uD: u(new Vector2()) });
    this.mDown = mat(/* glsl */ `
      uniform sampler2D map; uniform vec2 uPx; uniform float uFirst; varying vec2 vUv2; ${GAMMA_GLSL}
      vec3 tap(vec2 o) {
        vec3 c = texture2D(map, vUv2 + o * uPx).rgb;
        if (uFirst > 0.5) { c = dec(c); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.80, 1.55, l); c /= 1.0 + 0.10 * l; }
        return c;
      }
      void main() {
        vec3 a = tap(vec2(-2, 2)), b = tap(vec2(0, 2)), c = tap(vec2(2, 2)), d = tap(vec2(-2, 0)), e = tap(vec2(0)), f = tap(vec2(2, 0)), g = tap(vec2(-2, -2)), h = tap(vec2(0, -2)), i = tap(vec2(2, -2));
        vec3 j = tap(vec2(-1, 1)), k = tap(vec2(1, 1)), l = tap(vec2(-1, -1)), m = tap(vec2(1, -1));
        gl_FragColor = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
      }`, { map: u<Texture | null>(null), uPx: u(new Vector2()), uFirst: u(0) });
    this.mUp = mat(/* glsl */ `
      uniform sampler2D map, uAdd; uniform vec2 uPx; uniform float uK; varying vec2 vUv2;
      void main() {
        vec3 s = texture2D(map, vUv2).rgb * 4.0;
        s += (texture2D(map, vUv2 + vec2(uPx.x, 0)).rgb + texture2D(map, vUv2 - vec2(uPx.x, 0)).rgb + texture2D(map, vUv2 + vec2(0, uPx.y)).rgb + texture2D(map, vUv2 - vec2(0, uPx.y)).rgb) * 2.0;
        s += texture2D(map, vUv2 + uPx).rgb + texture2D(map, vUv2 - uPx).rgb + texture2D(map, vUv2 + vec2(uPx.x, -uPx.y)).rgb + texture2D(map, vUv2 + vec2(-uPx.x, uPx.y)).rgb;
        gl_FragColor = vec4(texture2D(uAdd, vUv2).rgb + s / 16.0 * uK, 1.0);
      }`, { map: u<Texture | null>(null), uAdd: u<Texture | null>(null), uPx: u(new Vector2()), uK: u(1) });
    this.mFinal = mat(/* glsl */ `
      uniform sampler2D map, uGlow; uniform float uBloom, uFade, uTime, uWarm, uVig, uAspect; varying vec2 vUv2; ${GAMMA_GLSL}
      float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main() {
        vec3 c = dec(texture2D(map, vUv2).rgb) + texture2D(uGlow, vUv2).rgb * uBloom;
        vec2 d = (vUv2 - vec2(0.5, 0.52)) * vec2(min(uAspect, 1.35), 1.0);
        c *= mix(1.0, 1.0 - smoothstep(0.30, 0.95, length(d)) * 0.62, uVig);
        // shoulder only above the painted range, so her skin keeps the values it was drawn with
        vec3 x = max(c - 0.78, 0.0); c = min(c, 0.78) + 0.22 * (1.0 - exp(-x / 0.22));
        float l = dot(c, vec3(0.25, 0.65, 0.10));
        c = mix(c, c * vec3(1.035, 0.995, 0.955), uWarm * 0.8);
        c += vec3(0.0030, 0.0016, 0.0044) * (1.0 - smoothstep(0.0, 0.10, l));
        vec3 o = enc(c * uFade);
        float g = hash(vec3(gl_FragCoord.xy, mod(uTime * 24.0, 97.0))) + hash(vec3(gl_FragCoord.yx + 17.0, mod(uTime * 24.0, 89.0))) - 1.0;
        o += g * (0.0045 + 0.012 * (1.0 - smoothstep(0.0, 0.55, o.g)) * smoothstep(0.0, 0.05, o.g));
        gl_FragColor = vec4(o, 1.0);
      }`, { map: u<Texture | null>(this.main.texture), uGlow: u<Texture | null>(this.up[0].texture), uAspect: u(1), ...this.uniforms });

    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new Mesh(tri, this.mPlate);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  resize(w: number, h: number): void {
    const f = (n: number, d: number) => Math.max(2, Math.round(n / d));
    this.aspect = w / h;
    this.main.setSize(w, h);
    const bh = Math.min(420, f(h, 2.4));
    this.back.setSize(Math.round(bh * this.aspect), bh); this.backB.setSize(Math.round(bh * this.aspect), bh);
    this.refl.setSize(f(w, 2), f(h, 2));
    for (let i = 0; i < LEVELS; i++) { const d = 2 ** (i + 1); this.down[i].setSize(f(w, d), f(h, d)); this.up[i].setSize(f(w, d), f(h, d)); }
  }

  /** edge smoothing is half the cost of a picture when there is no graphics card */
  get smooth(): boolean { return this.main.samples > 0; }
  plain(): void { this.main.samples = 0; this.main.dispose(); }

  private pass(m: ShaderMaterial, target: WebGLRenderTarget | null, clear = false): void {
    this.quad.material = m;
    this.gl.setRenderTarget(target);
    if (clear) this.gl.clear(true, true, true);
    this.gl.render(this.scene, this.cam);
  }

  /** out of focus bay; radius as a fraction of the frame width grows as the lens gets longer */
  blurBack(radius: number): void {
    const m = this.mBokeh.uniforms;
    m.uAspect.value = this.aspect;
    m.map.value = this.back.texture; m.uR.value = radius / this.aspect; this.pass(this.mBokeh, this.backB);
    m.map.value = this.backB.texture; m.uR.value = (radius * 0.42) / this.aspect; this.pass(this.mBokeh, this.back);
  }

  blurShade(): void {
    const m = this.mGauss.uniforms;
    m.map.value = this.shade.texture; m.uD.value.set(1.25 / 236, 0); this.pass(this.mGauss, this.shadeB);
    m.map.value = this.shadeB.texture; m.uD.value.set(0, 1.25 / 418); this.pass(this.mGauss, this.shade);
  }

  plate(): void { this.mPlate.uniforms.map.value = this.back.texture; this.pass(this.mPlate, this.main, true); }

  finish(): void {
    let src = this.main;
    for (let i = 0; i < LEVELS; i++) {
      const m = this.mDown.uniforms;
      m.map.value = src.texture; m.uFirst.value = i === 0 ? 1 : 0; m.uPx.value.set(1 / src.width, 1 / src.height);
      this.pass(this.mDown, this.down[i]); src = this.down[i];
    }
    let acc = this.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) {
      const m = this.mUp.uniforms;
      m.map.value = acc.texture; m.uAdd.value = this.down[i].texture; m.uPx.value.set(1 / acc.width, 1 / acc.height); m.uK.value = 0.92;
      this.pass(this.mUp, this.up[i]); acc = this.up[i];
    }
    this.mFinal.uniforms.uAspect.value = this.aspect;
    this.pass(this.mFinal, null);
  }
}
