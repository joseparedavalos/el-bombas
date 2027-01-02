import { CELL } from '../../game/config';
import type { Level, Prop, PropKind } from '../../game/level';
import type { Kit } from '../Kit';
import { towerOf } from './tower';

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

  escape: (k, _p, level) => {
    if (level.id === 'barrio') k.cyl(1.05, 0.8, 2.3, 12, { color: 0, at: [0.5, 1, 0.2], rot: [-0.3, 0.35, 0.38], bevel: 0 });
    else k.cyl(1.14, 0.7, 2.9, 12, { color: 0, at: [0, 1.5, 0], bevel: 0 });
  },
  local: (k, p, level) => {
    const { h, d, z } = towerOf(p, level);
    box(k, p.w * CELL - 0.12, h - 0.1, d - 0.12, 0, h / 2 - 0.05, z);
  },
  puesto: (k, p) => {
    const [w, d] = [p.w * CELL - 0.24, p.d * CELL];
    box(k, w - 0.3, 0.92, 0.7, 0, 0.5, 0.64);
    box(k, w - 0.2, 1.8, 0.44, 0, 0.9, -d / 2 + 0.42);
    k.box(w + 0.2, 0.05, d - 0.3, { color: 0, at: [0, 2.1, 0.1], rot: [0.2, 0, 0], bevel: 0 });
  },
  farol: (k) => {
    drum(k, 0.34, 0.3, 0, 0.15, 0);
    box(k, 0.2, 2.9, 0.2, 0, 1.5, 0);
    box(k, 2.3, 0.08, 0.26, 0, 2.94, 0.14);
  },
  clima: (k) => box(k, 2.56, 0.98, 2.42, 0, 0.5, 0),
  deposito: (k) => {
    drum(k, 1.06, 1.9, 0, 2, 0);
    k.radial(4, () => box(k, 0.18, 1.1, 0.18, 0, 0.56, 1.08), Math.PI / 4);
  },
  altavoz: (k) => box(k, 2.5, 2.5, 1.3, 0, 1.26, 0.04),
  cabina: (k, p) => {
    box(k, p.w * CELL - 1.4, 1.34, 1, 0, 0.68, 0.4);
    box(k, 0.6, 2.1, 0.4, 0, 1.1, -0.5);
    box(k, p.w * CELL - 1.8, 0.14, 0.14, 0, 3.5, -1.2);
  },
  barra: (k, p) => box(k, p.w * CELL - 0.24, 0.96, p.d * CELL - 0.16, 0, 0.49, 0),
  sofa: (k, p) => box(k, p.w * CELL - 0.34, 0.5, p.d * CELL - 0.34, 0, 0.26, 0),
  columna: (k) => {
    box(k, 0.78, 3, 0.78, 0, 1.5, 0);
    box(k, 1.2, 0.3, 1.2, 0, 2.98, 0);
  },
  banco: (k, p) => {
    box(k, p.w * CELL - 0.4, 0.06, 0.74, 0, 0.48, -0.02);
    box(k, p.w * CELL - 0.4, 0.4, 0.06, 0, 0.76, -0.46);
  },
  tunel: (k, p) => box(k, p.w * CELL - 0.2, 5.4, p.d * CELL - 0.1, 0, 2.72, 0),
  pararrayos: (k) => {
    drum(k, 0.28, 1.7, 0, 0.9, 0);
    box(k, 0.1, 2.4, 0.1, 0, 2.9, 0);
  },
  valla: (k, p) => {
    const w = p.w * CELL - 0.2;
    k.box(w - 0.06, 1.9, 0.12, { color: 0, at: [0, 1.86, -0.12], rot: [-0.42, 0, 0], bevel: 0 });
    for (const s of [-1, 1]) box(k, 0.18, 2.5, 0.18, s * (w / 2 - 0.3), 1.3, -0.3);
  },
  guardian: (k) => {
    box(k, 2.4, 0.78, 2.4, 0, 0.4, 0);
    box(k, 1, 1, 1.5, 0, 1.3, -0.1);
    box(k, 0.84, 0.74, 0.76, 0, 2.3, 0.4);
  },
};
