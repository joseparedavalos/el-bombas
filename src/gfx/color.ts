import { Color } from 'three';
import type { RGB } from './batches';

const _c = new Color();

/** Hex sRGB → tripleta lineal, con ganancia opcional para que florezca el bloom. */
export const rgb = (hex: number, gain = 1): RGB => {
  _c.setHex(hex);
  return [_c.r * gain, _c.g * gain, _c.b * gain];
};

export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
