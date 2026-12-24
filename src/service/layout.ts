import type { PartId } from '../assets';
import { AXIS_X } from '../stage/frame';
import type { Rect } from '../stage/view';

/** where a freed part comes to rest: x from her axis, y on the plate, z in front of it, s relative to its worn size */
export interface Dock { x: number; y: number; z: number; s: number; yaw: number; roll: number }
export interface Layout {
  wide: boolean;
  whole: Rect;
  frames: Rect[];
  /** while its own stage is being worked on */
  near: Record<PartId, Dock>;
  /** once the work has moved on */
  stow: Record<PartId, Dock>;
  /** all of it in one picture: room for the panel's line to pass over the forearm shell instead of behind it */
  spread: Partial<Record<PartId, Dock>>;
}

const d = (x: number, y: number, s: number, yaw = 0, roll = 0, z = 70): Dock => ({ x, y, z, s, yaw, roll });
const r = (x0: number, x1: number, y0: number, y1: number): Rect => ({ x0: AXIS_X + x0, x1: AXIS_X + x1, y0, y1 });
/** mirrored pair */
function pair<L extends PartId, R extends PartId>(l: L, rr: R, x: number, y: number, s: number, yaw = 0, roll = 0, z = 70): Record<L | R, Dock> {
  return { [l]: d(-x, y, s, yaw, -roll, z), [rr]: d(x, y, s, -yaw, roll, z) } as Record<L | R, Dock>;
}

const WIDE: Layout = {
  wide: true,
  whole: r(-700, 700, -20, 1706),
  frames: [r(-400, 400, 930, 1700), r(-575, 575, 40, 1000), r(-450, 450, 20, 1480), r(-440, 440, 20, 1090), r(-330, 545, 40, 860)],
  near: {
    ...pair('shoeL', 'shoeR', 285, 1425, 1, 0.25, 0.05), ...pair('sockL', 'sockR', 275, 1165, 0.9, 0.2, 0.06),
    top: d(428, 400, 0.80, -0.18, 0.03), skirt: d(-432, 700, 0.74, 0.18, -0.03),
    ...pair('faL', 'faR', 345, 632, 0.94, 0.3, 0.05), ...pair('shL', 'shR', 300, 1232, 0.96, 0.3, 0.03),
    ...pair('soL', 'soR', 285, 262, 1.12, 0.3, 0.08), ...pair('hiL', 'hiR', 325, 905, 1.1, 0.3, 0.06),
    port: d(448, 420, 0.98, -0.2, 0.02, 90),
  },
  stow: {
    ...pair('shoeL', 'shoeR', 480, 1432, 0.95, 0.3, 0.06), ...pair('sockL', 'sockR', 462, 1180, 0.75, 0.25, 0.07),
    top: d(560, 330, 0.72, -0.22, 0.04), skirt: d(-570, 330, 0.68, 0.22, -0.04),
    ...pair('faL', 'faR', 345, 640, 0.90, 0.3, 0.05), ...pair('shL', 'shR', 300, 1225, 0.92, 0.3, 0.03),
    ...pair('soL', 'soR', 285, 255, 1.0, 0.3, 0.08), ...pair('hiL', 'hiR', 330, 925, 1.0, 0.3, 0.06),
    port: d(560, 566, 0.90, -0.24, 0.02, 80),
  },
  spread: {
    top: d(560, 310, 0.72, -0.22, 0.04), skirt: d(-570, 310, 0.68, 0.22, -0.04),
    ...pair('faL', 'faR', 345, 712, 0.90, 0.3, 0.05), ...pair('hiL', 'hiR', 330, 945, 1.0, 0.3, 0.06),
  },
};

const TALL: Layout = {
  wide: false,
  whole: r(-472, 472, -10, 1700),
  frames: [r(-318, 318, 1010, 1696), r(-420, 420, 20, 1110), r(-392, 392, 40, 1450), r(-372, 372, 20, 1100), r(-292, 292, 70, 1090)],
  near: {
    ...pair('shoeL', 'shoeR', 226, 1440, 0.95, 0.2, 0.05), ...pair('sockL', 'sockR', 222, 1190, 0.82, 0.2, 0.06),
    top: d(298, 985, 0.62, -0.15, 0.04), skirt: d(-306, 990, 0.58, 0.15, -0.04),
    ...pair('faL', 'faR', 330, 640, 0.84, 0.3, 0.05), ...pair('shL', 'shR', 268, 1232, 0.86, 0.3, 0.03),
    ...pair('soL', 'soR', 282, 258, 1.0, 0.3, 0.08), ...pair('hiL', 'hiR', 292, 960, 0.98, 0.3, 0.06),
    port: d(222, 1050, 0.72, -0.12, 0.03, 120),
  },
  stow: {
    ...pair('shoeL', 'shoeR', 400, 1440, 0.84, 0.3, 0.06), ...pair('sockL', 'sockR', 398, 1190, 0.64, 0.25, 0.07),
    top: d(400, 420, 0.52, -0.2, 0.05), skirt: d(-402, 420, 0.48, 0.2, -0.05),
    ...pair('faL', 'faR', 288, 650, 0.78, 0.3, 0.05), ...pair('shL', 'shR', 262, 1225, 0.80, 0.3, 0.03),
    ...pair('soL', 'soR', 272, 250, 0.9, 0.3, 0.08), ...pair('hiL', 'hiR', 276, 876, 0.84, 0.3, 0.06),
    port: d(428, 604, 0.62, -0.2, 0.03, 80),
  },
  spread: {
    top: d(400, 410, 0.52, -0.2, 0.05), skirt: d(-402, 410, 0.48, 0.2, -0.05),
    ...pair('faL', 'faR', 288, 730, 0.78, 0.3, 0.05), ...pair('hiL', 'hiR', 276, 950, 0.84, 0.3, 0.06),
  },
};

export const layoutFor = (w: number, h: number): Layout => (w / h < 0.82 ? TALL : WIDE);
