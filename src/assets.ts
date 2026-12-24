import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Texture } from 'three';

export type PartId =
  | 'shoeL' | 'shoeR' | 'sockL' | 'sockR'
  | 'top' | 'skirt'
  | 'faL' | 'faR' | 'shL' | 'shR'
  | 'soL' | 'soR' | 'hiL' | 'hiR'
  | 'port';
export type OpeningId = 'faL' | 'faR' | 'shL' | 'shR' | 'soL' | 'soR' | 'hiL' | 'hiR' | 'port';

type Slice = [offset: number, count: number];
type Box = [number, number, number, number];

interface MeshInfo { n: number; idx: Slice; wide: boolean }
interface LayerInfo extends MeshInfo { box: Box; pos: Slice }
interface PartInfo extends MeshInfo {
  seatBox: Box; floatBox: Box; seatC: [number, number]; floatC: [number, number];
  scale: number; rot: number; seat: Slice; float: Slice; pick: Slice; outline: Slice; seatUV: Box; floatUV: Box;
}
interface InnerInfo extends LayerInfo { rim: Slice; leds: [number, number][]; uv: Box }
interface Manifest {
  q: number; body: LayerInfo; head: LayerInfo;
  parts: Record<PartId, PartInfo>; inner: Record<OpeningId, InnerInfo>;
}

export interface MeiAssets {
  man: Manifest;
  tex: Record<'body' | 'bodyN' | 'head' | 'headN' | 'inner' | 'innerN' | 'parts' | 'partsN', Texture>;
  i16(s: Slice): Int16Array;
  u8(s: Slice): Uint8Array;
  index(m: MeshInfo): Uint16Array | Uint32Array;
}

const FILES = {
  body: ['body.webp', 247], bodyN: ['body-n.webp', 185], head: ['head.webp', 127], headN: ['head-n.webp', 67],
  inner: ['inner.webp', 276], innerN: ['inner-n.webp', 200], parts: ['parts.webp', 598], partsN: ['parts-n.webp', 377],
} as const;

async function grab(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r;
}

async function loadTexture(url: string, premultiply: boolean, anisotropy: number): Promise<Texture> {
  const blob = await (await grab(url)).blob();
  const src = URL.createObjectURL(blob);
  const img = new Image();
  img.src = src;
  await img.decode();
  URL.revokeObjectURL(src);
  const t = new Texture(img);
  t.flipY = false;
  t.colorSpace = NoColorSpace;
  // straight colour in the file, premultiplied on upload: filtering stays halo-free at hair and hem edges
  t.premultiplyAlpha = premultiply;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

export async function loadAssets(anisotropy: number, onProgress: (f: number) => void): Promise<MeiAssets> {
  const base = `${import.meta.env.BASE_URL}assets/`;
  const total = Object.values(FILES).reduce((s, f) => s + f[1], 0) + 1145;
  let done = 0;
  const step = (kb: number) => { done += kb; onProgress(Math.min(1, done / total)); };

  const manP = grab(`${base}mei.json`).then((r) => r.json() as Promise<Manifest>);
  const binP = grab(`${base}mei.bin`).then((r) => r.arrayBuffer()).then((b) => { step(1145); return b; });
  const texP = Promise.all(
    (Object.keys(FILES) as (keyof typeof FILES)[]).map(async (k) => {
      const t = await loadTexture(base + FILES[k][0], !k.endsWith('N'), anisotropy);
      step(FILES[k][1]);
      return [k, t] as const;
    }),
  );
  const [man, bin, tex] = await Promise.all([manP, binP, texP]);
  return {
    man,
    tex: Object.fromEntries(tex) as MeiAssets['tex'],
    i16: ([o, n]) => new Int16Array(bin, o, n),
    u8: ([o, n]) => new Uint8Array(bin, o, n),
    index: (m) => (m.wide ? new Uint32Array(bin, m.idx[0], m.idx[1]) : new Uint16Array(bin, m.idx[0], m.idx[1])),
  };
}
