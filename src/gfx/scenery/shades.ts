import { CELL } from '../../game/config';
import type { Level, Prop, PropKind } from '../../game/level';
import type { Kit } from '../Kit';
import { towerOf } from './props';

/*
 * Siluetas de los objetos fijos para el mapa de sombras. Un pelo más pequeñas
 * que el modelo, para que nunca se hagan sombra a sí mismos.
 */

const box = (k: Kit, w: number, h: number, d: number, x: number, y: number, z: number): void => {
  k.box(w, h, d, { color: 0, at: [x, y, z], bevel: 0 });
};
const drum = (k: Kit, r: number, h: number, x: number, y: number, z: number): void => {
  k.cyl(r, r, h, 12, { color: 0, at: [x, y, z], bevel: 0 });
};

export const PROP_SHADES: Record<PropKind, (k: Kit, p: Prop, level: Level) => void> = {
  generador: (k) => {
    box(k, 2.8, 0.36, 2.8, 0, 0.19, 0);
    box(k, 2.4, 1.12, 2.4, 0, 0.6, 0);
    drum(k, 0.86, 1.3, 0, 0.66, 0);
  },
  edificio: (k, p, level) => {
    const { h, d, z } = towerOf(p, level);
    box(k, p.w * CELL - 0.12, h - 0.1, d - 0.12, 0, h / 2 - 0.05, z);
  },
  expendedora: (k) => box(k, 1.02, 1.62, 0.7, 0, 0.84, 0),
  quiosco: (k, p) => {
    const w = p.w * CELL - 0.2;
    box(k, w - 0.08, 0.95, 1.12, 0, 0.5, 0);
    box(k, w + 0.1, 0.06, 1.2, 0, 1.8, -0.1);
  },
  coche: (k) => {
    box(k, 4, 0.55, 1.26, 0, 0.48, 0);
    box(k, 1.5, 0.36, 1.02, 0.12, 0.94, 0);
  },
  nave: (k) => {
    box(k, 4, 0.8, 1.6, 0, 0.98, 0);
    box(k, 1.2, 0.1, 5, 0.3, 1.17, 0);
    box(k, 1.3, 0.5, 1.1, -2.1, 1.02, 0);
    box(k, 1.8, 0.34, 0.5, 2.6, 1.2, 0);
    for (const s of [-1, 1]) drum(k, 0.74, 0.44, 0.3, 1.14, s * 2.9);
  },
  barrera: (k, p) => box(k, p.w * CELL - 0.2, 0.76, 0.5, 0, 0.4, 0),
  horno: (k, p) => {
    const [w, d] = [p.w * CELL, p.d * CELL];
    box(k, w - 0.2, 1.44, d - 0.2, 0, 0.72, 0);
    box(k, w - 0.9, 1.3, d - 0.9, 0, 2.1, -0.1);
    const n = Math.max(1, Math.round(w / 2.2));
    for (let i = 0; i < n; i++) drum(k, 0.4, 2.5, -w / 2 + ((i + 0.5) * w) / n, 3.6, -0.2);
  },
  crisol: (k) => {
    box(k, 2.76, 0.26, 2.76, 0, 0.14, 0);
    drum(k, 1.2, 1.3, 0, 0.68, 0);
  },
  contenedor: (k, p) => box(k, p.w * CELL - 0.24, 1.84, p.d * CELL - 0.24, 0, 0.93, 0),
  arbol: (k, p) => {
    box(k, p.w * CELL - 0.16, 0.58, p.d * CELL - 0.16, 0, 0.29, 0);
    k.ball(0.92, { color: 0, at: [0.1, 2.05, -0.1], scale: [1, 0.72, 1], seg: 9, rings: 5 });
    box(k, 0.2, 1.2, 0.2, 0.06, 1.1, 0);
  },
  holoarbol: (k) => drum(k, 0.6, 1, 0, 0.5, 0),

  brazo: (k) => {
    box(k, 2.8, 0.22, 2.8, 0, 0.12, 0);
    drum(k, 1.1, 0.9, 0, 0.5, 0);
  },
  prensa: (k, p) => {
    const [w, d] = [p.w * CELL, p.d * CELL];
    box(k, w - 0.2, 0.9, d - 0.3, 0, 0.45, 0);
    for (const s of [-1, 1]) box(k, 0.95, 2.7, d - 0.6, s * (w / 2 - 0.68), 1.4, 0);
    box(k, w - 0.6, 0.5, d - 0.6, 0, 3.05, 0);
  },
  panel: (k, p) => {
    k.box(p.w * CELL - 0.26, 0.06, p.d * CELL - 0.2, { color: 0, at: [0, 0.7, 0], rot: [0.32, 0, 0], bevel: 0 });
  },
  antena: (k) => {
    box(k, 4.2, 0.3, 4.2, 0, 0.16, 0);
    drum(k, 1.5, 1.3, 0, 0.68, 0);
  },
  capsula: (k, p) => {
    const [w, d] = [p.w * CELL, p.d * CELL];
    box(k, w - 0.24, 3, 0.6, 0, 1.55, -d / 2 + 0.5);
    for (let i = 0; i < p.w; i++) drum(k, 0.52, 2.4, -w / 2 + ((i + 0.5) * w) / p.w, 1.3, 0.1);
  },
  tanque: (k) => {
    box(k, 2.76, 0.2, 2.76, 0, 0.11, 0);
    drum(k, 1.16, 1.8, 0, 1, 0);
  },
  bobina: (k) => {
    box(k, 2.8, 0.3, 2.8, 0, 0.16, 0);
    drum(k, 0.98, 0.6, 0, 0.6, 0);
    drum(k, 0.74, 2.4, 0, 1.6, 0);
  },
  consola: (k, p) => box(k, p.w * CELL - 0.26, 0.86, 1.04, 0, 0.44, -0.08),
};
