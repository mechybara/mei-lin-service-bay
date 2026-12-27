import { Vector3 } from 'three';
import type { OpeningId, PartId } from '../assets';
import { cjk, t } from '../i18n';
import { SHEETS } from '../service/parts';
import { NAMES, stageOf } from '../service/rules';
import { OUT, type Service } from '../service/service';
import { PARTS } from '../stage/figure';
import type { Stage } from '../stage/stage';
import { flag, svg } from './dom';

/**
 * where a line meets her, when the middle of the seat would draw it across her body or lose it in her hair. Plate px.
 * The second place is for a line that comes from below, as the panel's does on a phone: up past her hip, not across her
 */
const PIN: Partial<Record<PartId, [number, number][]>> = { top: [[576, 466]], skirt: [[385, 668]], soL: [[310, 331]], port: [[545, 556], [585, 612]] };
/** names that would run over her: the forearm shells hang beside her hands, the shoulder covers beside her arms */
const OUTWARD: Partial<Record<PartId, number>> = { faL: -1, faR: 1 };
const ABOVE: readonly PartId[] = ['soL', 'soR'];
interface P2 { x: number; y: number; z: number }
interface Lead { g: SVGGElement; path: SVGPathElement; pin: SVGRectElement; no: SVGTextElement; name: SVGTextElement; roots: Vector3[]; root: Vector3; o: number; line: number; shown: boolean }
/** something a hairline passes behind: a loose part, or an opening it does not belong to. Corners on screen, x and y in turn */
interface Shape { id: PartId; xy: number[]; x0: number; y0: number; x1: number; y1: number }
const f1 = (n: number) => n.toFixed(1);
/** how far short of a part a line stops, px */
const GAP = 3;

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
  private readonly shapes: Shape[] = [];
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
      no.textContent = SHEETS[id].no; name.textContent = t(NAMES[id]);
      const g = svg('g', { opacity: 0 }, path, pin, no, name);
      g.style.display = 'none';
      this.node.append(g);
      // the line ends on the surface that is there once the part is gone, so it stays put when the table turns
      const { figure } = three, c = figure.parts[id].seatC;
      const roots = (PIN[id] ?? [[c.x, c.y]]).map(([x, y]) => new Vector3(x, y, figure.depth(x, y, id in figure.openings ? (id as OpeningId) : undefined)));
      this.leads[id] = { g, path, pin, no, name, roots, root: roots[0].clone(), o: 0, line: 0, shown: false };
    }
  }

  private at(x: number, y: number, z: number, out: P2): P2 {
    return this.three.view.toScreen(this.three.figure.toWorld(this.v.set(x, y, z), this.v), out);
  }

  /** a point on a loose part, in its own flat coordinates */
  private edge(id: PartId, x: number, y: number, out: P2 = { x: 0, y: 0, z: 0 }): P2 {
    const { figure, view } = this.three;
    return view.toScreen(figure.toWorld(figure.parts[id].floatPoint(x, y, 0, this.v), this.v), out);
  }

  /** everything in the air and every opening, as it stands on the screen now */
  private look(): void {
    const { parts, openings } = this.three.figure, q: P2 = { x: 0, y: 0, z: 0 };
    this.shapes.length = 0;
    const add = (id: PartId, n: number, put: (i: number) => void) => {
      const s: Shape = { id, xy: [], x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (let i = 0; i < n; i++) { put(i); s.xy.push(q.x, q.y); s.x0 = Math.min(s.x0, q.x); s.x1 = Math.max(s.x1, q.x); s.y0 = Math.min(s.y0, q.y); s.y1 = Math.max(s.y1, q.y); }
      this.shapes.push(s);
    };
    for (const id of PARTS) {
      const { rim, outline: o, detached } = parts[id];
      if (!detached) continue;
      add(id, rim.length / 2, (i) => this.edge(id, rim[i * 2], rim[i * 2 + 1], q));
      if (id in openings) add(id, o.length / 9, (i) => this.at(o[i * 9], o[i * 9 + 1], o[i * 9 + 2], q));
    }
  }

  /** a line through the given corners, left out wherever something hangs in front of it. Says whether its end can be seen */
  private trace(own: PartId, c: number[]): [d: string, end: boolean] {
    let d = '', drawing = false, end = true;
    for (let s = 0; s + 3 < c.length; s += 2) {
      const ax = c[s], ay = c[s + 1], dx = c[s + 2] - ax, dy = c[s + 3] - ay, rim = GAP / (Math.hypot(dx, dy) || 1), hidden: [number, number][] = [];
      for (const { id, xy, x0, y0, x1, y1 } of this.shapes) {
        if (id === own || Math.max(ax, ax + dx) < x0 || Math.min(ax, ax + dx) > x1 || Math.max(ay, ay + dy) < y0 || Math.min(ay, ay + dy) > y1) continue;
        const cuts: number[] = [];
        let inside = false;
        for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) {
          const ex = xy[i] - xy[j], ey = xy[i + 1] - xy[j + 1], fx = xy[j] - ax, fy = xy[j + 1] - ay, det = dx * ey - dy * ex, t = (fx * ey - fy * ex) / det, k = (fx * dy - fy * dx) / det;
          if (!(k >= 0 && k < 1)) continue;
          if (t < 0) inside = !inside; else if (t <= 1) cuts.push(t);
        }
        cuts.sort((a, b) => a - b);
        if (inside) cuts.unshift(0);
        for (let i = 0; i < cuts.length; i += 2) hidden.push([cuts[i] - rim, (cuts[i + 1] ?? 1) + rim]);
      }
      hidden.sort((a, b) => a[0] - b[0]);
      end = hidden.every(([, to]) => to - rim < 1);
      let t = 0;
      for (const [from, to] of [...hidden, [1, 2]]) {
        const joined: boolean = t === 0 && drawing;
        drawing = from > t && (joined || from - t > rim); // crumbs between two gaps say nothing
        if (drawing) d += `${joined ? '' : `M${f1(ax + dx * t)} ${f1(ay + dy * t)}`}L${f1(ax + dx * from)} ${f1(ay + dy * from)}`;
        drawing &&= from >= 1; t = Math.max(t, to);
      }
    }
    return [d, end];
  }

  /** screen position of the middle of a part, worn or loose */
  centre(id: PartId): P2 {
    const p = this.three.figure.parts[id];
    return p.detached ? this.at(p.seatC.x + p.pos.x, p.seatC.y + p.pos.y, 40 + p.pos.z, { x: 0, y: 0, z: 0 }) : this.at(p.seatC.x, p.seatC.y, 40, { x: 0, y: 0, z: 0 });
  }

  update(dt: number): void {
    const { three, service } = this, k = three.view.scale, wide = service.layout.wide;
    const S: P2 = { x: 0, y: 0, z: 0 }, C: P2 = { x: 0, y: 0, z: 0 };
    this.look();
    for (const id of PARTS) {
      const l = this.leads[id], p = three.figure.parts[id], st = service.states[id];
      this.at(p.seatC.x + p.pos.x, p.seatC.y + p.pos.y, 40 + p.pos.z, C);
      const hw = (p.floatSize.x * p.scale * k) / 2, hh = (p.floatSize.y * p.scale * k) / 2;
      const seen = C.x > -hw && C.x < three.view.width + hw && C.y > -hh && C.y < three.view.height + hh * 0.4;
      const on = seen && service.isOff(id) && p.morph > 0.25;
      l.o += ((on ? 1 : 0) - l.o) * (1 - Math.exp(-(on ? 5 : 12) * dt));
      if (l.o < 0.01) { if (l.shown) { l.g.style.display = 'none'; l.shown = false; } continue; }
      if (!l.shown) { l.g.style.display = ''; l.shown = true; }
      this.at(l.roots[0].x, l.roots[0].y, l.roots[0].z, S);
      const beside = Math.abs(S.x - C.x) > hw * 0.9 && Math.abs(S.y - C.y) - hh < 2 * (Math.abs(S.x - C.x) - hw);
      l.root.lerp(l.roots[beside ? 0 : 1] ?? l.roots[0], 1 - Math.exp(-8 * dt));
      this.at(l.root.x, l.root.y, l.root.z, S);
      const dx = S.x - C.x, dy = S.y - C.y, sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
      const e = beside ? this.edge(id, p.midX[sx > 0 ? 1 : 0], 0) : this.edge(id, 0, p.midY[sy > 0 ? 1 : 0]);
      if (beside) e.x += sx * 4; else e.y += sy * 4;
      const tail = beside ? Math.min(26, Math.abs(S.x - e.x) * 0.4) : Math.min(20, Math.abs(S.y - e.y) * 0.4);
      const [d, end] = this.trace(id, [e.x, e.y, e.x + (beside ? sx * tail : 0), e.y + (beside ? 0 : sy * tail), S.x, S.y]);
      l.path.setAttribute('d', d);
      l.pin.setAttribute('transform', `translate(${f1(S.x)} ${f1(S.y)})`);
      const { insets, width, height } = three.view, y = wide && ABOVE.includes(id) ? C.y - hh - 22 : C.y + hh + 14;
      const label = t(NAMES[id]);
      if (l.name.textContent !== label) l.name.textContent = label;
      const half = label.length * (cjk() ? 6.2 : 3.5) + 8, x = Math.min(width - half, Math.max(half, C.x + (OUTWARD[id] ?? 0) * Math.max(0, half - 8 - hw)));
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
      l.path.style.opacity = (l.line * 0.7).toFixed(2); l.pin.style.opacity = (end ? l.line : 0).toFixed(2);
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
      const label = g.lastChild as SVGTextElement;
      label.textContent = t('pull'); label.setAttribute('x', f1(x1 + s * 22)); label.setAttribute('y', f1(a.y + 3.5));
    });
  }
}
