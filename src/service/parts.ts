import type { PartId } from '../assets';

/** what a reading listens to: the figure is alive, so several of these move */
export type Signal = 'breath' | 'balance' | 'pulse' | 'still' | 'grip';
export interface Reading { label: string; value: number | string; unit?: string; digits?: number; drift?: number; signal?: Signal; gain?: number }
export interface Sheet { no: string; readings: Reading[]; trace: Signal; traceLabel: string; note: string }

export const SHEETS: Record<PartId, Sheet> = {
  shoeL: {
    no: '11', trace: 'balance', traceLabel: 'weight on this foot',
    readings: [{ label: 'load', value: 272, unit: 'N', digits: 0, signal: 'balance', gain: -9 }, { label: 'sole wear, outer heel', value: 12, unit: '%' }, { label: 'laces', value: 'double knot' }],
    note: 'She stands on this heel when she is thinking.',
  },
  shoeR: {
    no: '12', trace: 'balance', traceLabel: 'weight on this foot',
    readings: [{ label: 'load', value: 268, unit: 'N', digits: 0, signal: 'balance', gain: 9 }, { label: 'sole wear, outer heel', value: 7, unit: '%' }, { label: 'laces', value: 'double knot' }],
    note: 'Retied this morning, and not by us.',
  },
  sockL: {
    no: '13', trace: 'pulse', traceLabel: 'arch sensor',
    readings: [{ label: 'arch sensor', value: 'clear' }, { label: 'skin under', value: 31.2, unit: '°C', digits: 1, drift: 0.1 }, { label: 'elastic', value: 64, unit: '%' }],
    note: 'Roll it down. The arch sensor is ticklish.',
  },
  sockR: {
    no: '14', trace: 'pulse', traceLabel: 'arch sensor',
    readings: [{ label: 'arch sensor', value: 'clear' }, { label: 'skin under', value: 31.4, unit: '°C', digits: 1, drift: 0.1 }, { label: 'elastic', value: 61, unit: '%' }],
    note: 'Elastic is nearly done. Replace them as a pair.',
  },
  top: {
    no: '21', trace: 'breath', traceLabel: 'chest movement',
    readings: [{ label: 'breathing', value: 13, unit: '/min', digits: 0 }, { label: 'drag at the shoulders', value: 1.1, unit: 'N', digits: 1, signal: 'breath', gain: 0.4 }, { label: 'static', value: 0.2, unit: 'kV', digits: 1 }],
    note: 'Stretch the neck, never the hem. Mind her hair.',
  },
  skirt: {
    no: '22', trace: 'balance', traceLabel: 'sway at the hip',
    readings: [{ label: 'waist clip', value: 'left side' }, { label: 'pleats', value: 24 }, { label: 'weight', value: 212, unit: 'g' }],
    note: 'Her own. It is not on the parts list.',
  },
  faL: {
    no: '31', trace: 'grip', traceLabel: 'tendon tension',
    readings: [{ label: 'grip', value: 41, unit: 'N', digits: 0, signal: 'grip', gain: 2 }, { label: 'wrist play', value: 0.3, unit: 'mm', digits: 1 }, { label: 'latch', value: 14, unit: 'N' }],
    note: 'This is the hand she waves with.',
  },
  faR: {
    no: '32', trace: 'grip', traceLabel: 'tendon tension',
    readings: [{ label: 'grip', value: 43, unit: 'N', digits: 0, signal: 'grip', gain: 2 }, { label: 'wrist play', value: 0.2, unit: 'mm', digits: 1 }, { label: 'latch', value: 14, unit: 'N' }],
    note: 'Cable loop was re-dressed in March. Keep it clear of the edge.',
  },
  shL: {
    no: '33', trace: 'balance', traceLabel: 'standing correction',
    readings: [{ label: 'actuator', value: 38.1, unit: '°C', digits: 1, drift: 0.1 }, { label: 'correction', value: 0.4, unit: '°', digits: 2, signal: 'balance', gain: -0.22 }, { label: 'stroke', value: 112, unit: 'mm' }],
    note: 'She is balancing on this while you work.',
  },
  shR: {
    no: '34', trace: 'balance', traceLabel: 'standing correction',
    readings: [{ label: 'actuator', value: 36.9, unit: '°C', digits: 1, drift: 0.1 }, { label: 'correction', value: 0.4, unit: '°', digits: 2, signal: 'balance', gain: 0.22 }, { label: 'stroke', value: 112, unit: 'mm' }],
    note: 'Replaced last spring, so it runs a little cooler than the right.',
  },
  soL: {
    no: '41', trace: 'breath', traceLabel: 'joint angle',
    readings: [{ label: 'holding torque', value: 6.2, unit: 'Nm', digits: 1, signal: 'breath', gain: 0.3 }, { label: 'backlash', value: 0.08, unit: '°', digits: 2 }, { label: 'grease', value: 'fresh' }],
    note: 'It rides up when she shrugs. Give her a second.',
  },
  soR: {
    no: '42', trace: 'breath', traceLabel: 'joint angle',
    readings: [{ label: 'holding torque', value: 6.0, unit: 'Nm', digits: 1, signal: 'breath', gain: 0.3 }, { label: 'backlash', value: 0.11, unit: '°', digits: 2 }, { label: 'grease', value: 'fresh' }],
    note: 'Within limits. Check it again next time.',
  },
  hiL: {
    no: '43', trace: 'balance', traceLabel: 'load across the joint',
    readings: [{ label: 'joint load', value: 241, unit: 'N', digits: 0, signal: 'balance', gain: -11 }, { label: 'bearing', value: 37.2, unit: '°C', digits: 1, drift: 0.1 }, { label: 'steps since service', value: '1.20 M' }],
    note: 'Warm is normal here. It carries most of her.',
  },
  hiR: {
    no: '44', trace: 'balance', traceLabel: 'load across the joint',
    readings: [{ label: 'joint load', value: 238, unit: 'N', digits: 0, signal: 'balance', gain: 11 }, { label: 'bearing', value: 37.0, unit: '°C', digits: 1, drift: 0.1 }, { label: 'steps since service', value: '1.20 M' }],
    note: 'Quiet. Leave it the way you found it.',
  },
  port: {
    no: '51', trace: 'breath', traceLabel: 'core pressure',
    readings: [{ label: 'core', value: 36.6, unit: '°C', digits: 1, drift: 0.05 }, { label: 'main bus', value: 48.1, unit: 'V', digits: 1, signal: 'pulse', gain: 0.2 }, { label: 'pressure', value: 101.6, unit: 'kPa', digits: 1, signal: 'breath', gain: 0.5 }],
    note: 'Two blue lamps. If either goes out, stop and close her up.',
  },
};
