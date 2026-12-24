import type { PartId } from '../assets';

export interface StageInfo { title: string; short: string; parts: PartId[] }

/** outside in; coming back together is this list read from the bottom */
export const STAGES: StageInfo[] = [
  { title: 'sneakers and socks', short: 'feet', parts: ['shoeL', 'shoeR', 'sockL', 'sockR'] },
  { title: 'crop top and skirt', short: 'outfit', parts: ['top', 'skirt'] },
  { title: 'forearm and shin shells', short: 'limbs', parts: ['faL', 'faR', 'shL', 'shR'] },
  { title: 'shoulder and hip covers', short: 'joints', parts: ['soL', 'soR', 'hiL', 'hiR'] },
  { title: 'abdominal panel', short: 'port', parts: ['port'] },
];

/** ids go by the side of the picture; names go by hers, and she is facing us */
export const NAMES: Record<PartId, string> = {
  shoeL: 'right sneaker', shoeR: 'left sneaker', sockL: 'right sock', sockR: 'left sock', top: 'crop top', skirt: 'plaid skirt',
  faL: 'right forearm shell', faR: 'left forearm shell', shL: 'right shin shell', shR: 'left shin shell',
  soL: 'right shoulder cover', soR: 'left shoulder cover', hiL: 'right hip cover', hiR: 'left hip cover', port: 'abdominal panel',
};

export const stageOf = (id: PartId): number => STAGES.findIndex((s) => s.parts.includes(id));

/** what has to come off before this can */
export function needsOff(id: PartId, off: ReadonlySet<PartId>): PartId[] {
  const n: PartId[] = [];
  for (let i = 0; i < stageOf(id); i++) for (const p of STAGES[i].parts) if (!off.has(p)) n.push(p);
  if (id === 'sockL' && !off.has('shoeL')) n.push('shoeL');
  if (id === 'sockR' && !off.has('shoeR')) n.push('shoeR');
  return n;
}

/** what has to be back on before this can go back */
export function needsOn(id: PartId, off: ReadonlySet<PartId>): PartId[] {
  const n: PartId[] = [];
  for (let i = STAGES.length - 1; i > stageOf(id); i--) for (const p of STAGES[i].parts) if (off.has(p)) n.push(p);
  if (id === 'shoeL' && off.has('sockL')) n.push('sockL');
  if (id === 'shoeR' && off.has('sockR')) n.push('sockR');
  return n;
}

/** the stage being worked on: the first with something still on, or on the way back the last with something still off */
export function stageNow(off: ReadonlySet<PartId>, dir: 'open' | 'close'): number {
  if (dir === 'open') { const i = STAGES.findIndex((s) => s.parts.some((p) => !off.has(p))); return i < 0 ? STAGES.length - 1 : i; }
  for (let i = STAGES.length - 1; i >= 0; i--) if (STAGES[i].parts.some((p) => off.has(p))) return i;
  return 0;
}
