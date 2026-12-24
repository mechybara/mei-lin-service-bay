type Attrs = Record<string, string | number | boolean | undefined>;

/** el('button.mark', { type: 'button' }, 'text', child) */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, attrs: Attrs = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const [name, ...cls] = tag.split('.');
  const n = document.createElement(name) as HTMLElementTagNameMap[K];
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : String(v));
  n.append(...kids);
  return n;
}

const NS = 'http://www.w3.org/2000/svg';
export function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Attrs = {}, ...kids: Node[]): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : String(v));
  n.append(...kids);
  return n;
}

/** writes only when something changed: this runs every frame */
export function flag(n: Element, name: string, on: boolean): void { if (n.hasAttribute(name) !== on) n.toggleAttribute(name, on); }
export function text(n: Element, v: string): void { if (n.textContent !== v) n.textContent = v; }
