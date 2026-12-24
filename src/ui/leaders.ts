import { Vector3 } from 'three';
import type { OpeningId, PartId } from '../assets';
import { SHEETS } from '../service/parts';
import { NAMES, stageOf } from '../service/rules';
import { OUT, type Service } from '../service/service';
import { PARTS } from '../stage/figure';
import type { Stage } from '../stage/stage';
import { flag, svg } from './dom';

/** where a line meets her, when the middle of the seat would draw it across her body or lose it in her hair. Plate px */
const PIN: Partial<Record<PartId, [number, number]>> = { top: [366, 466], skirt: [604, 668], soL: [310, 331] };
/** names that would run over her: the forearm shells hang beside her hands, the shoulder covers beside her arms */
const OUTWARD: Partial<Record<PartId, number>> = { faL: -1, faR: 1 };
const ABOVE: readonly PartId[] = ['soL', 'soR'];
interface P2 { x: number; y: number; z: number }
interface Lead { g: SVGGElement; path: SVGPathElement; pin: SVGRectElement; no: SVGTextElement; name: SVGTextElement; root: Vector3; o: number; line: number; shown: boolean }
const f1 = (n: number) => n.toFixed(1);

/** hairlines from every loose part back to where it lives, and the seams they leave from */
export class Leaders {
  readonly node = svg('svg', { class: 'leaders ui', 'aria-hidden': 'true' });
  private readonly leads = {} as Record<PartId, Lead>;
  private readonly seam = svg('path', { class: 'seam' });
  private readonly pulls: SVGGElement[] = [];
  private seamO = 0;
  private readonly pullO = [0, 0];
  private readonly pullAt: PartId[] = ['shoeL', 'shoeR'];
  private readonly v = new Vector3();
  /** show where to pull until it has been understood */
  teach = true;
  /** her words: a label under them steps back until they are gone */
  words: DOMRect | null = null;

  constructor(private readonly three: Stage, private readonly service: Service) {
    this.node.append(this.seam);
    for (let i = 0; i < 2; i++) {
      const g = svg('g', { class: 'pull', opacity: 0 }, svg('path'), svg('text', { class: 'no' }));
      this.pulls.push(g); this.node.append(g);
    }
    for (const id of PARTS) {
      const path = svg('path', { class: 'lead' }), pin = svg('rect', { class: 'pin', width: 7, height: 7, x: -3.5, y: -3.5 });
      const no = svg('text', { class: 'no' }), name = svg('text', { class: 'name' });
      no.textContent = SHEETS[id].no; name.textContent = NAMES[id];
      const g = svg('g', { opacity: 0 }, path, pin, no, name);
      g.style.display = 'none';
      this.node.append(g);
      // the line ends on the surface that is there once the part is gone, so it stays put when the table turns
      const { figure } = three, c = figure.parts[id].seatC, [x, y] = PIN[id] ?? [c.x, c.y];
      const root = new Vector3(x, y, figure.depth(x, y, id in figure.openings ? (id as OpeningId) : undefined));
      this.leads[id] = { g, path, pin, no, name, root, o: 0, line: 0, shown: false };
    }
  }

  private at(x: number, y: number, z: number, out: P2): P2 {
    return this.three.view.toScreen(this.three.figure.toWorld(this.v.set(x, y, z), this.v), out);
  }

  /** a point on a loose part, in its own flat coordinates */
  private edge(id: PartId, x: number, y: number): P2 {
    const { figure, view } = this.three;
    return view.toScreen(figure.toWorld(figure.parts[id].floatPoint(x, y, 0, this.v), this.v), { x: 0, y: 0, z: 0 });
  }

  /** screen position of the middle of a part, worn or loose */
  centre(id: PartId): P2 {
    const p = this.three.figure.parts[id];
    return p.detached ? this.at(p.seatC.x + p.pos.x, p.seatC.y + p.pos.y, 40 + p.pos.z, { x: 0, y: 0, z: 0 }) : this.at(p.seatC.x, p.seatC.y, 40, { x: 0, y: 0, z: 0 });
  }

  update(dt: number): void {
    const { three, service } = this, k = three.view.scale, wide = service.layout.wide;
    const S: P2 = { x: 0, y: 0, z: 0 }, C: P2 = { x: 0, y: 0, z: 0 };
    for (const id of PARTS) {
      const l = this.leads[id], p = three.figure.parts[id], st = service.states[id];
      this.at(p.seatC.x + p.pos.x, p.seatC.y + p.pos.y, 40 + p.pos.z, C);
      const hw = (p.floatSize.x * p.scale * k) / 2, hh = (p.floatSize.y * p.scale * k) / 2;
      const seen = C.x > -hw && C.x < three.view.width + hw && C.y > -hh && C.y < three.view.height + hh * 0.4;
      const on = seen && service.isOff(id) && p.morph > 0.25;
      l.o += ((on ? 1 : 0) - l.o) * (1 - Math.exp(-(on ? 5 : 12) * dt));
      if (l.o < 0.01) { if (l.shown) { l.g.style.display = 'none'; l.shown = false; } continue; }
      if (!l.shown) { l.g.style.display = ''; l.shown = true; }
      this.at(l.root.x, l.root.y, l.root.z, S);
      const dx = S.x - C.x, dy = S.y - C.y;
      let d: string;
      if (Math.abs(dx) > hw * 0.9) {
        const sx = Math.sign(dx), e = this.edge(id, p.midX[sx > 0 ? 1 : 0], 0), x0 = e.x + sx * 4, room = Math.max(0, Math.abs(S.x - x0));
        const x1 = x0 + sx * Math.min(26, room * 0.4);
        d = `M${f1(x0)} ${f1(e.y)}H${f1(x1)}L${f1(S.x)} ${f1(S.y)}`;
      } else {
        const sy = Math.sign(dy) || 1, e = this.edge(id, 0, p.midY[sy > 0 ? 1 : 0]), y0 = e.y + sy * 4, room = Math.max(0, Math.abs(S.y - y0));
        d = `M${f1(e.x)} ${f1(y0)}V${f1(y0 + sy * Math.min(20, room * 0.4))}L${f1(S.x)} ${f1(S.y)}`;
      }
      l.path.setAttribute('d', d);
      l.pin.setAttribute('transform', `translate(${f1(S.x)} ${f1(S.y)})`);
      const { insets, width, height } = three.view, y = wide && ABOVE.includes(id) ? C.y - hh - 22 : C.y + hh + 14;
      const half = NAMES[id].length * 3.5 + 8, x = Math.min(width - half, Math.max(half, C.x + (OUTWARD[id] ?? 0) * Math.max(0, half - 8 - hw)));
      l.no.setAttribute('x', f1(C.x)); l.no.setAttribute('y', f1(y));
      l.name.setAttribute('x', f1(x)); l.name.setAttribute('y', f1(y + 14));
      const hot = service.focus === id || st.phase === 'held';
      // on a phone the sheet at the bottom carries the name
      const named = wide && (hot || (!service.overview && stageOf(id) === service.stage));
      const b = this.words, under = b !== null && x + half > b.left - 12 && x - half < b.right + 12 && y + 16 > b.top - 4 && y - 10 < b.bottom;
      // the columns belong to the order of service and the readings, also when she is close and parts drift under them
      const r = named ? half : 12, column = wide && (Math.max(C.x + 12, x + r) > width - insets.r || Math.min(C.x - 12, x - r) < insets.l);
      flag(l.g, 'data-mute', under || column || (!wide && (y > height - insets.b + 40 || y < insets.t)));
      l.g.setAttribute('opacity', l.o.toFixed(2));
      // no line while the part still covers the place it would point to
      const clear = Math.abs(dx) > hw * 1.02 + 8 || Math.abs(dy) > hh * 1.02 + 8;
      l.line += ((clear ? 1 : 0) - l.line) * (1 - Math.exp(-(clear ? 7 : 16) * dt));
      l.path.style.opacity = (l.line * 0.7).toFixed(2); l.pin.style.opacity = l.line.toFixed(2);
      flag(l.g, 'data-hot', hot);
      flag(l.g, 'data-named', named);
    }
    this.seams(dt);
    this.teachPull(dt);
  }

  private outline(id: PartId): string {
    const o = this.three.figure.parts[id].outline, p = this.three.figure.parts[id], q: P2 = { x: 0, y: 0, z: 0 };
    const gx = p.detached ? 0 : p.give.x, gy = p.detached ? 0 : p.give.y;
    let d = '';
    for (let i = 0; i < o.length; i += 3) { this.at(o[i] + gx, o[i + 1] + gy, o[i + 2] + 1, q); d += `${i ? 'L' : 'M'}${f1(q.x)} ${f1(q.y)}`; }
    return `${d}Z`;
  }

  /** the seam under the pointer, or the empty seat while its part is on the way home */
  private seams(dt: number): void {
    const { service, three } = this, held = service.holding, h = service.hover;
    let id: PartId | null = null, home = false, want = 0;
    if (held && service.isOff(held) && service.can(held)) {
      const p = three.figure.parts[held].pos, d = Math.hypot(p.x, p.y);
      id = held; home = true; want = service.dir === 'close' || d < 170 ? 0.35 + 0.65 * Math.max(0, 1 - d / 150) : 0;
    } else if (h && service.isOff(h) && service.can(h)) { id = h; home = true; want = 0.55; }
    else if (h && !service.isOff(h)) { id = h; want = service.can(h) ? 0.95 : 0.22; }
    this.seamO += (want - this.seamO) * (1 - Math.exp(-14 * dt));
    if (id && want > 0) { this.seam.setAttribute('d', this.outline(id)); flag(this.seam, 'data-home', home); }
    this.seam.style.opacity = this.seamO.toFixed(2);
  }

  /** arrows on the first two parts until one is free, and on any part being pulled the wrong way */
  private teachPull(dt: number): void {
    const { service } = this, first = this.teach && !service.overview && service.off.size === 0 && !service.holding;
    this.pulls.forEach((g, i) => {
      const id: PartId | null = i === 0 && service.wrong ? service.wrong : first ? (i ? 'shoeR' : 'shoeL') : null;
      if (id) this.pullAt[i] = id;
      this.pullO[i] += ((id ? 1 : 0) - this.pullO[i]) * (1 - Math.exp(-(id ? 5 : 9) * dt));
      const o = this.pullO[i];
      g.setAttribute('opacity', o.toFixed(2));
      if (o < 0.02) return;
      const at = this.pullAt[i], p = this.three.figure.parts[at], s = (OUT[at]?.[0] ?? 1) < 0 ? -1 : 1;
      const a = this.at(p.seatC.x + s * p.seatSize.x * 0.42, p.seatC.y + (at.startsWith('sho') ? 18 : 0), 40, { x: 0, y: 0, z: 0 });
      const slide = service.still ? 6 : 5 + 7 * (0.5 - 0.5 * Math.cos(this.three.time * 2.1));
      const x0 = a.x + s * (6 + slide), x1 = x0 + s * 38;
      (g.firstChild as SVGPathElement).setAttribute('d', `M${f1(x0)} ${f1(a.y)}H${f1(x1)}m${-s * 6} -4.5l${s * 6} 4.5l${-s * 6} 4.5`);
      const t = g.lastChild as SVGTextElement;
      t.textContent = 'pull'; t.setAttribute('x', f1(x1 + s * 22)); t.setAttribute('y', f1(a.y + 3.5));
    });
  }
}
