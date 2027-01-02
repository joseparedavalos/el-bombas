import { CELL, PAL } from '../../game/config';
import type { Level, Prop, StationProp } from '../../game/level';
import { seeded } from '../../game/math';
import type { Kit } from '../Kit';

/*
 * Objetos fijos de la estación. Los brazos, el pistón de la prensa y el plato
 * de la antena se mueven: están en `stationExtras.ts`.
 */

const HULL = { color: 0xa8b3c2, metal: 0.5, rough: 0.4 } as const;
const PANEL = { color: 0x6c788a, metal: 0.62, rough: 0.42 } as const;
const GUN = { color: 0x3a4454, metal: 0.72, rough: 0.44 } as const;
const DEEP = { color: 0x1c222c, metal: 0.6, rough: 0.6 } as const;
const STEEL = { color: 0x7f8da3, metal: 0.82, rough: 0.34 } as const;
const BLACK = { color: 0x14171e, metal: 0.4, rough: 0.6 } as const;
const WARN = { color: PAL.yellow, metal: 0.25, rough: 0.55 } as const;

type Model = (k: Kit, p: Prop, level: Level) => void;

/** Peana de un brazo robótico, con su plataforma giratoria. */
const brazo: Model = (k) => {
  k.box(2.9, 0.26, 2.9, { ...DEEP, at: [0, 0.13, 0], bevel: 0.06 });
  k.lathe([[1.3, 0.24], [1.2, 0.62], [0.96, 0.8], [0.9, 1.02], [0, 1.02]], 16, { ...PANEL, flat: true });
  k.torus(1.06, 0.05, 28, 6, { color: 0xd8f23c, glow: 1.9, at: [0, 0.72, 0] });
  k.radial(4, () => {
    k.box(0.5, 0.5, 0.42, { ...WARN, at: [0, 0.42, 1.18], bevel: 0.06, taper: 0.8 });
    k.box(0.52, 0.14, 0.44, { ...BLACK, at: [0, 0.4, 1.19], bevel: 0.03 });
  }, Math.PI / 4);
  k.radial(8, () => k.box(0.12, 0.1, 0.12, { ...STEEL, at: [0, 1.04, 0.78], bevel: 0.02 }));
};

/** Prensa: yunque con una pieza al rojo entre dos columnas. */
const prensa: Model = (k, p) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  k.box(w - 0.1, 0.5, d - 0.1, { ...DEEP, at: [0, 0.25, 0], bevel: 0.08 });
  k.box(w - 1.5, 0.42, d - 0.7, { ...PANEL, at: [0, 0.68, 0], bevel: 0.08 });
  k.box(2.1, 0.12, 1.1, { ...BLACK, at: [0, 0.94, 0], bevel: 0.03 });
  k.box(1.7, 0.2, 0.74, { color: 0xff6a18, glow: 1.7, at: [0, 1.08, 0], bevel: 0.05 });
  k.mirrorX(() => {
    k.box(1.15, 2.9, d - 0.35, { ...PANEL, at: [w / 2 - 0.68, 1.45, 0], bevel: 0.12, taper: [0.86, 0.9] });
    k.box(0.72, 1.5, 0.08, { ...DEEP, at: [w / 2 - 0.7, 1.4, d / 2 - 0.24], rot: [-0.05, 0, 0], bevel: 0.03 });
    for (let i = 0; i < 4; i++) k.box(0.5, 0.09, 0.05, { color: 0xd8f23c, glow: i % 2 ? 0.8 : 1.8, at: [w / 2 - 0.7, 0.92 + i * 0.32, d / 2 - 0.17 - i * 0.016], bevel: 0 });
    k.box(1.18, 0.2, d - 0.3, { ...WARN, at: [w / 2 - 0.68, 0.6, 0], bevel: 0.04 });
    // Hidráulica.
    for (const z of [-0.7, 0.7]) k.limb([w / 2 - 1.3, 0.8, z], [w / 2 - 1.3, 2.8, z], 0.2, { ...STEEL, round: true });
  });
  k.box(w - 0.5, 0.62, d - 0.5, { ...GUN, at: [0, 3.05, 0], bevel: 0.12 });
  k.box(w - 0.9, 0.08, 0.1, { color: 0xffae1c, glow: 2.2, at: [0, 3.02, d / 2 - 0.22], bevel: 0.02 });
  k.cyl(0.62, 0.62, 0.3, 18, { ...PANEL, at: [0, 3.48, 0] });
  k.mirrorX(() => k.box(0.7, 0.34, 1.1, { ...HULL, at: [w / 2 - 1.1, 3.5, 0], bevel: 0.07 }));
};

/** Mesa de paneles solares, inclinada hacia la cámara. */
const panel: Model = (k, p) => {
  const w = p.w * CELL - 0.16;
  const d = p.d * CELL - 0.1;
  k.box(w * 0.86, 0.14, d * 0.7, { ...DEEP, at: [0, 0.07, 0], bevel: 0 });
  k.mirrorX(() => {
    k.box(0.36, 0.24, d * 0.86, { ...GUN, at: [w * 0.34, 0.14, 0], bevel: 0.05 });
    k.limb([w * 0.34, 0.2, -d * 0.3], [w * 0.34, 1, -d * 0.3], 0.18, { ...STEEL, bevel: 0 });
    k.limb([w * 0.34, 0.2, d * 0.32], [w * 0.34, 0.44, d * 0.32], 0.18, { ...STEEL, bevel: 0 });
  });
  k.group({ at: [0, 0.74, 0], rot: [0.32, 0, 0] }, () => {
    const l = d * 1.03;
    k.box(w, 0.12, l, { color: 0xc9b27a, metal: 0.72, rough: 0.34, bevel: 0.03 });
    const n = p.w * 2;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 2; j++) {
        const x = -w / 2 + 0.08 + ((i + 0.5) * (w - 0.16)) / n;
        const shade = [0x1c3f8c, 0x22499c, 0x193878][(i * 2 + j + p.seed) % 3]!;
        k.box((w - 0.16) / n - 0.06, 0.03, l / 2 - 0.14, { color: shade, metal: 0.12, rough: 0.62, at: [x, 0.07, (j - 0.5) * (l / 2 - 0.02)], bevel: 0 });
        k.box(0.025, 0.012, l / 2 - 0.2, { color: 0xb7c6de, metal: 0.8, rough: 0.3, at: [x, 0.09, (j - 0.5) * (l / 2 - 0.02)], bevel: 0 });
      }
    }
    k.box(w - 0.5, 0.05, 0.06, { color: 0x4f8cff, glow: 2.4, at: [0, 0, l / 2 + 0.02], bevel: 0 });
  });
};

/** Peana del radiotelescopio. */
const antena: Model = (k, p) => {
  const w = p.w * CELL;
  k.box(w - 0.1, 0.34, w - 0.1, { ...DEEP, at: [0, 0.17, 0], bevel: 0.08 });
  k.lathe([[1.75, 0.32], [1.6, 0.9], [1.16, 1.12], [1.05, 1.5], [0, 1.5]], 12, { ...HULL, flat: true });
  k.torus(1.36, 0.06, 32, 6, { color: 0x4f8cff, glow: 2, at: [0, 1.05, 0] });
  k.radial(4, () => {
    k.box(0.8, 0.62, 0.55, { ...PANEL, at: [0, 0.62, 1.72], bevel: 0.08 });
    k.box(0.5, 0.1, 0.05, { color: 0x4f8cff, glow: 1.6, at: [0, 0.7, 2.01], bevel: 0 });
  });
  k.cyl(0.6, 0.5, 0.5, 16, { ...GUN, at: [0, 1.7, 0] });
};

/** Batería de cápsulas criogénicas: dentro duermen robots a medio terminar. */
const capsula: Model = (k, p) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  const n = p.w;
  const rnd = seeded(p.seed * 11 + 5);
  k.box(w - 0.08, 0.3, d - 0.08, { ...DEEP, at: [0, 0.15, 0], bevel: 0.06 });
  k.box(w - 0.2, 3.1, 0.7, { ...PANEL, at: [0, 1.6, -d / 2 + 0.5], bevel: 0.1 });
  k.box(w - 0.1, 0.3, 1.1, { ...HULL, at: [0, 3.1, -d / 2 + 0.66], bevel: 0.08 });
  k.box(w - 0.5, 0.07, 0.08, { color: 0x8cf0ff, glow: 2.4, at: [0, 3.02, -d / 2 + 1.24], bevel: 0 });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    const z = 0.1;
    const lit = rnd() < 0.82;
    k.cyl(0.66, 0.6, 0.42, 16, { ...HULL, at: [x, 0.5, z] });
    k.torus(0.56, 0.05, 20, 6, { color: 0x8cf0ff, glow: lit ? 2.2 : 0.3, at: [x, 0.74, z] });
    k.cyl(0.5, 0.5, 1.5, 16, { color: lit ? 0x1f6f8c : 0x1a2c38, glow: lit ? 0.42 : 0.05, metal: 0.4, rough: 0.12, at: [x, 1.48, z] });
    // Silueta helada, visible a contraluz en la cara de delante.
    const body = { color: lit ? 0x0d3646 : 0x0b1a22, metal: 0.3, rough: 0.5, bevel: 0 } as const;
    k.box(0.34, 0.5, 0.06, { ...body, at: [x, 1.42, z + 0.49] });
    k.box(0.22, 0.2, 0.06, { ...body, at: [x, 1.8, z + 0.49] });
    k.box(0.12, 0.42, 0.06, { ...body, at: [x - 0.12, 0.98, z + 0.49] });
    k.box(0.12, 0.42, 0.06, { ...body, at: [x + 0.12, 0.98, z + 0.49] });
    k.box(0.05, 0.05, 0.03, { color: 0xff5a4a, glow: lit ? 2 : 0, at: [x + 0.05, 1.82, z + 0.53], bevel: 0 });
    // Escarcha y tapa.
    k.cyl(0.52, 0.52, 0.14, 16, { color: 0xe4f7ff, metal: 0.05, rough: 0.7, at: [x, 0.84, z] });
    k.group({ at: [x, 0, z] }, () => k.lathe([[0.62, 2.2], [0.62, 2.46], [0.4, 2.66], [0, 2.7]], 16, { ...HULL }));
    k.limb([x, 2.6, z], [x, 2.9, -d / 2 + 0.8], 0.2, { ...STEEL, round: true });
  }
};

/** Depósito a presión. En el laboratorio lleva refrigerante; en el hangar, combustible. */
const tanque: Model = (k, p, level) => {
  const cold = level.sectors[p.sector]!.liquid === 'coolant';
  const hue = cold ? 0x8cf0ff : 0xff8a3a;
  k.box(2.86, 0.24, 2.86, { ...DEEP, at: [0, 0.12, 0], bevel: 0.05 });
  k.lathe([[1.12, 0.22], [1.24, 0.42], [1.24, 1.66], [1.12, 1.9], [0.72, 2.12], [0, 2.16]], 22, { ...HULL });
  for (const y of [0.62, 1.46]) k.torus(1.25, 0.05, 28, 6, { ...STEEL, at: [0, y, 0] });
  k.torus(1.26, 0.045, 28, 6, { color: hue, glow: 1.8, at: [0, 1.04, 0] });
  k.cyl(0.42, 0.34, 0.24, 14, { ...GUN, at: [0, 2.24, 0] });
  k.torus(0.3, 0.05, 16, 6, { color: 0xd9632a, metal: 0.4, rough: 0.45, at: [0, 2.42, 0] });
  // Indicador de nivel, de cara a la cámara.
  k.box(0.42, 1.06, 0.12, { ...BLACK, at: [0, 1.04, 1.24], bevel: 0.03 });
  for (let i = 0; i < 5; i++) k.box(0.26, 0.12, 0.04, { color: i < 4 ? hue : 0xff3a30, glow: i < 4 ? 1.6 : 0.4, at: [0, 0.68 + i * 0.18, 1.31], bevel: 0 });
  k.radial(4, () => {
    k.box(0.32, 0.72, 0.3, { ...WARN, at: [0, 0.5, 1.28], bevel: 0.05, taper: 0.8 });
    k.box(0.34, 0.14, 0.32, { ...BLACK, at: [0, 0.46, 1.29], bevel: 0.02 });
  }, Math.PI / 4);
  if (cold) k.lathe([[1.27, 0.24], [1.27, 0.44], [1.24, 0.5]], 22, { color: 0xe9f9ff, metal: 0.05, rough: 0.8 });
};

/** Bobina del reactor: columna con anillos que contiene el plasma. */
const bobina: Model = (k) => {
  const violet = 0xc06bff;
  k.box(2.9, 0.34, 2.9, { ...DEEP, at: [0, 0.17, 0], bevel: 0.08 });
  k.box(2.3, 0.62, 2.3, { ...PANEL, at: [0, 0.62, 0], bevel: 0.14, taper: 0.8 });
  k.radial(4, () => {
    k.box(1.2, 0.08, 0.06, { color: violet, glow: 1.9, at: [0, 0.62, 1.08], bevel: 0 });
    k.group({ at: [0.92, 0, 0.92], rot: [0, Math.PI / 4, 0] }, () => {
      k.box(0.44, 1.5, 0.3, { ...HULL, at: [0, 0.9, 0.06], rot: [-0.14, 0, 0], bevel: 0.06, taper: 0.7 });
    });
  });
  k.cyl(0.62, 0.44, 2, 14, { ...GUN, at: [0, 1.86, 0] });
  [0.92, 0.8, 0.68].forEach((r, i) => {
    k.torus(r, 0.13, 26, 8, { color: 0xb87a4a, metal: 0.85, rough: 0.3, at: [0, 1.3 + i * 0.52, 0] });
    k.torus(r + 0.015, 0.05, 26, 6, { color: violet, glow: 2.4, at: [0, 1.56 + i * 0.52, 0] });
  });
  k.cyl(0.5, 0.3, 0.26, 14, { ...HULL, at: [0, 2.98, 0] });
  k.ball(0.34, { color: 0xe2b8ff, glow: 3, at: [0, 3.3, 0], seg: 14, rings: 8 });
};

/** Consola de control con pantallas. */
const consola: Model = (k, p) => {
  const w = p.w * CELL - 0.16;
  k.box(w, 0.72, 1.16, { ...PANEL, at: [0, 0.36, -0.06], bevel: 0.09, taper: [1, 0.86] });
  k.box(w + 0.06, 0.1, 1.24, { ...HULL, at: [0, 0.76, -0.02], bevel: 0.03 });
  k.group({ at: [0, 0.92, -0.3], rot: [0.62, 0, 0] }, () => {
    k.box(w - 0.1, 0.1, 0.78, { ...BLACK, bevel: 0.03 });
    const hues = [0x2ff0ff, 0xd8f23c, 0xffae1c, 0x46ffa0];
    const n = p.w * 2;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.12 + ((i + 0.5) * (w - 0.24)) / n;
      const hue = hues[(i + p.seed) % hues.length]!;
      k.box((w - 0.24) / n - 0.08, 0.02, 0.58, { color: hue, glow: 0.38, at: [x, 0.06, 0], bevel: 0 });
      for (let j = 0; j < 3; j++) k.box(((w - 0.24) / n - 0.2) * (0.5 + ((i * 7 + j * 5) % 5) / 10), 0.012, 0.06, { color: hue, glow: 1.7, at: [x, 0.076, -0.16 + j * 0.16], bevel: 0 });
    }
  });
  for (let i = 0; i < 5; i++) k.box(0.1, 0.05, 0.1, { color: i % 2 ? 0xff5a4a : 0x46ffa0, glow: 1.8, at: [-w / 2 + 0.3 + i * 0.2, 0.83, 0.4], bevel: 0 });
  k.box(w - 0.4, 0.07, 0.05, { color: 0xd8f23c, glow: 1.4, at: [0, 0.4, 0.55], bevel: 0 });
};

export const STATION_MODELS: Record<StationProp, Model> = { brazo, prensa, panel, antena, capsula, tanque, bobina, consola };
