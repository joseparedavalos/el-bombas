import type { BufferGeometry } from 'three';
import { TRAIN } from '../../game/config';
import { Kit } from '../Kit';

/*
 * El tren que cruza el andén. Cada coche mira hacia +Z y está centrado en el
 * origen; se dibujan instanciados desde `TrainSystem`.
 */

const SKIN = { color: 0x39435a, metal: 0.72, rough: 0.3 } as const;
const PALE = { color: 0xb9c4d6, metal: 0.6, rough: 0.28 } as const;
const BLACK = { color: 0x12151d, metal: 0.5, rough: 0.5 } as const;
const GUN = { color: 0x2c3444, metal: 0.72, rough: 0.42 } as const;
const MAGENTA = 0xff2f9a;
const CYAN = 0x2ff0ff;

const L = TRAIN.car - 0.26;
const W = TRAIN.half * 2;

/** Lo que comparten todos los coches: bajos, ventanas encendidas y tubos de neón. `l` = largo de la caja. */
const shell = (k: Kit, l: number, z: number): void => {
  k.box(W - 0.3, 0.42, l - 0.3, { ...BLACK, at: [0, 0.36, z], bevel: 0.06 });
  k.box(W, 1.6, l, { ...SKIN, at: [0, 1.36, z], bevel: 0.16 });
  k.box(W - 0.34, 0.56, l - 0.08, { ...PALE, at: [0, 2.34, z], bevel: 0.2, taper: [0.72, 1] });
  k.mirrorX(() => {
    k.box(0.05, 0.56, l - 0.7, { color: 0xffe3b4, glow: 1.15, metal: 0.2, rough: 0.2, at: [W / 2, 1.58, z], bevel: 0 });
    const n = Math.max(2, Math.round(l / 1.15));
    for (let i = 0; i <= n; i++) k.box(0.07, 0.62, 0.16, { ...BLACK, at: [W / 2 + 0.01, 1.58, z - (l - 0.7) / 2 + (i * (l - 0.7)) / n], bevel: 0 });
    k.box(0.06, 0.09, l - 0.16, { color: MAGENTA, glow: 3, at: [W / 2 + 0.01, 1.06, z], bevel: 0 });
    k.box(0.06, 0.05, l - 0.16, { color: CYAN, glow: 2.6, at: [W / 2 + 0.01, 0.84, z], bevel: 0 });
    k.box(0.05, 0.05, l - 0.3, { color: CYAN, glow: 1.8, at: [W * 0.37, 2.58, z], bevel: 0 });
  });
};

/** Maquinaria del techo, lo que más se ve desde arriba. */
const roof = (k: Kit, z: number): void => {
  k.box(1.1, 0.16, 1.5, { ...GUN, at: [0, 2.68, z], bevel: 0.05 });
  for (let i = -2; i <= 2; i++) k.box(0.9, 0.05, 0.1, { ...BLACK, at: [0, 2.78, z + i * 0.26], bevel: 0 });
};

export const trainCar = (): BufferGeometry => {
  const k = new Kit();
  shell(k, L, 0);
  roof(k, 1.9);
  roof(k, -1.9);
  // Número de coche, en luz, sobre el techo.
  k.box(0.9, 0.04, 0.16, { color: MAGENTA, glow: 2.2, at: [0, 2.66, 0], bevel: 0 });
  k.box(0.9, 0.04, 0.16, { color: MAGENTA, glow: 2.2, at: [0, 2.66, 0.36], bevel: 0 });
  k.box(0.9, 0.7, 0.5, { ...BLACK, at: [0, 1.1, L / 2 + 0.1], bevel: 0.05 });
  return k.build([0, 1.2, 0.4], 'above');
};

/** Coche de cabeza, con el morro afilado hacia delante. También cierra el tren, del revés. */
export const trainHead = (): BufferGeometry => {
  const k = new Kit();
  const nose = 1.9;
  const l = L - nose;
  shell(k, l, -nose / 2);
  roof(k, -1.4);
  // Morro por láminas que bajan y se cierran.
  const slices = 7;
  for (let i = 0; i < slices; i++) {
    const t = (i + 0.5) / slices;
    const top = 2.5 - 1.35 * t * t;
    const w = W * (1 - 0.3 * t * t);
    k.box(w, top - 0.3, nose / slices + 0.05, { ...(i % 2 ? SKIN : PALE), at: [0, 0.3 + (top - 0.3) / 2, l / 2 - nose / 2 + t * nose], bevel: 0.05 });
  }
  const tip = L / 2;
  k.box(1.5, 0.5, 0.7, { color: 0x0c1420, metal: 0.8, rough: 0.08, at: [0, 2.02, tip - 1.05], rot: [0.62, 0, 0], bevel: 0.08 });
  k.box(1.66, 0.1, 0.16, { color: CYAN, glow: 3.4, at: [0, 1.28, tip - 0.06], bevel: 0.02 });
  k.mirrorX(() => {
    k.box(0.44, 0.2, 0.2, { color: 0xeefaff, glow: 5, at: [0.62, 0.92, tip - 0.02], rot: [0, 0.3, 0], bevel: 0.03 });
    k.box(0.06, 0.07, nose, { color: MAGENTA, glow: 3, at: [W / 2 - 0.2, 1.1, tip - nose * 0.55], rot: [0, -0.2, 0], bevel: 0 });
  });
  // Quitapiedras.
  k.box(1.9, 0.36, 0.5, { ...BLACK, at: [0, 0.32, tip - 0.06], rot: [-0.4, 0, 0], bevel: 0.05 });
  return k.build([0, 1.2, 0.4], 'above');
};

export const trainShade = (): BufferGeometry => new Kit().box(W - 0.16, 2.2, L, { color: 0, at: [0, 1.35, 0], bevel: 0 }).build();
