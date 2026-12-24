import { Vector3 } from 'three';

/**
 * Two coordinate systems meet here.
 *
 * "px" is the front plate of the source art: x right, y down, z towards the viewer, one unit per source pixel.
 * "world" is the bay: metres-ish units of 100 px, y up, the turntable surface at y = 0 and its axis at x = z = 0.
 *
 * Every relief vertex is pushed back along the ray of the lens the art was drawn with, so at the home view the
 * layers land on exactly the pixels they were cut from, whatever their depth.
 */
export const AXIS_X = 471;
export const EYE_Y = 760;
export const LENS = 4200;
export const FLOOR = 846;
export const UNIT = 0.01;

export function pxToWorld(x: number, y: number, z: number, out = new Vector3()): Vector3 {
  const s = 1 - z / LENS;
  return out.set((x - AXIS_X) * s * UNIT, ((EYE_Y - y) * s + FLOOR) * UNIT, z * UNIT);
}

export function worldToPx(v: Vector3, out = new Vector3()): Vector3 {
  const z = v.z / UNIT;
  const s = 1 - z / LENS;
  return out.set(v.x / UNIT / s + AXIS_X, EYE_Y - (v.y / UNIT - FLOOR) / s, z);
}

/** world height of a source row at the figure's mean depth */
export const rowToY = (y: number): number => (EYE_Y - y + FLOOR) * UNIT;

export const PLACE_GLSL = /* glsl */ `
vec3 place(vec3 q) {
  float s = 1.0 - q.z / ${LENS.toFixed(1)};
  return vec3((q.x - ${AXIS_X.toFixed(1)}) * s, (${EYE_Y.toFixed(1)} - q.y) * s + ${FLOOR.toFixed(1)}, q.z) * ${UNIT};
}
`;
