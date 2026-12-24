/** dev only: puts the stage in any state for looking at it, never part of the build */
import '@fontsource-variable/martian-mono';
import { loadAssets, type PartId } from '../src/assets';
import { PARTS } from '../src/stage/figure';
import { createRenderer, Stage } from '../src/stage/stage';

const canvas = document.querySelector('canvas')!;
const gl = createRenderer(canvas);
await document.fonts.load('500 20px "Martian Mono Variable"');
const assets = await loadAssets(gl.capabilities.getMaxAnisotropy(), () => {});
const q = new URLSearchParams(location.search);
const stage = new Stage(gl, assets, '"Martian Mono Variable"', Number(q.get('aa') ?? 4));
stage.resize(innerWidth, innerHeight, Number(q.get('dpr') ?? devicePixelRatio));
const bench = {
  stage, PARTS,
  off(id: PartId, x: number, y: number, z = 70, scale = 0, yaw = 0, pitch = 0) {
    const p = stage.figure.parts[id];
    p.pos.set(x, y, z); p.morph = 1; p.front = 1; p.scale = scale || p.natural; p.yaw = yaw; p.pitch = pitch;
    const o = (stage.figure.openings as Record<string, { power: { value: number } }>)[id];
    if (o) o.power.value = 1;
  },
  on(id: PartId) { const p = stage.figure.parts[id]; p.pos.set(0, 0, 0); p.morph = 0; p.front = 0; p.scale = p.natural; p.yaw = p.pitch = p.roll = 0; },
  settle(n = 1) { for (let i = 0; i < n; i++) stage.render(1 / 30); gl.getContext().finish(); return gl.info.render.calls; },
  snap() { stage.view.yaw = stage.view.yawGoal; stage.view.pitch = stage.view.pitchGoal; stage.view.swing = 0; },
};
(window as unknown as { bench: typeof bench }).bench = bench;
bench.settle(2);
document.title = 'ready';
