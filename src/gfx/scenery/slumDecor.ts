import { CELL, TRAIN } from '../../game/config';
import type { Level, Sector, SlumSector } from '../../game/level';
import { seeded } from '../../game/math';
import type { Kit } from '../Kit';
import { buildDecks } from './decks';
import { TUBES, tube } from './slumProps';
import { EDGE } from './structure';

/*
 * Lo que rodea a cada distrito de Barrio Cero sin que se pueda pisar. Cada
 * plataforma es la azotea de una torre: por el sur se le ven los pisos.
 */

const DEEP = { color: 0x181824, metal: 0.5, rough: 0.62 } as const;
const BLACK = { color: 0x101118, metal: 0.4, rough: 0.6 } as const;
const GUN = { color: 0x383c50, metal: 0.72, rough: 0.42 } as const;
const STEEL = { color: 0x808ba3, metal: 0.82, rough: 0.34 } as const;
const RUST = { color: 0x7a4632, metal: 0.5, rough: 0.66 } as const;
const DOWN = -30;

const beacon = (k: Kit, x: number, y: number, z: number, color = 0xff3a30): void => {
  k.ball(0.13, { color, glow: 4, at: [x, y, z], seg: 8, rings: 6 });
};

/** Torre de viviendas que sube desde el fondo: ventanas, tubos y trastos en la cara sur. */
const tower = (k: Kit, x: number, z: number, w: number, d: number, top: number, seed: number): void => {
  const rnd = seeded(seed);
  const h = top - DOWN;
  k.box(w, h, d, { color: [0x1f1c2e, 0x1b2230, 0x2a1d2a][seed % 3]!, metal: 0.35, rough: 0.6, at: [x, DOWN + h / 2, z], bevel: 0 });
  const f = z + d / 2;
  const floors = Math.min(9, Math.floor((top + 11) / 1.5));
  const cols = Math.max(2, Math.round(w / 1.5));
  for (let i = 0; i < floors; i++) {
    for (let j = 0; j < cols; j++) {
      if (rnd() < 0.42) continue;
      const hue = [0xffcf96, 0x9fdcff, tube(seed), tube(seed + 2)][Math.floor(rnd() * 4)]!;
      k.box((w / cols) * 0.6, 0.66, 0.05, { color: hue, glow: 0.35 + rnd() * 0.6, at: [x - w / 2 + ((j + 0.5) * w) / cols, top - 1.2 - i * 1.5, f + 0.02], bevel: 0 });
    }
  }
  k.box(w + 0.16, 0.22, d + 0.16, { ...DEEP, at: [x, top, z], bevel: 0.04 });
  k.box(w, 0.08, 0.08, { color: tube(seed), glow: 2.6, at: [x, top + 0.08, f + 0.06], bevel: 0 });
  const s = rnd() < 0.5 ? 1 : -1;
  k.box(0.1, Math.min(9, h * 0.5), 0.1, { color: tube(seed + 1), glow: 2.2, at: [x + s * (w / 2 - 0.12), top - Math.min(9, h * 0.5) / 2 - 0.3, f + 0.07], bevel: 0 });
  // Trastos de la azotea.
  if (w > 2.6) {
    k.box(w * 0.4, 0.7, d * 0.36, { ...GUN, at: [x - w * 0.18, top + 0.45, z - d * 0.1], bevel: 0.05 });
    k.limb([x + w * 0.24, top, z], [x + w * 0.24, top + 2.2, z], 0.07, { ...STEEL, bevel: 0 });
    beacon(k, x + w * 0.24, top + 2.3, z);
  }
};

/** El cuerpo del edificio que hay debajo de cada distrito. */
const buildHive = (k: Kit, s: Sector): void => {
  const rnd = seeded(s.index * 41 + 5);
  const [w, d] = [s.x1 - s.x0 - 4.5, s.z1 - s.z0 - 4];
  const f = s.z1 - 2.1;
  k.box(w, 34, d, { ...DEEP, at: [s.x, -19.6, s.z - 0.1], bevel: 0 });
  const a = EDGE[s.id];
  const cols = Math.round(w / 2.3);
  for (let i = 0; i < 9; i++) {
    const y = -3.7 - i * 1.75;
    for (let j = 0; j < cols; j++) {
      const x = s.x - w / 2 + ((j + 0.5) * w) / cols;
      const r = rnd();
      if (r < 0.5) k.box(1.2, 0.74, 0.05, { color: r < 0.2 ? 0xffcf96 : r < 0.36 ? 0x9fdcff : a, glow: (0.35 + rnd() * 0.6) * (1 - i * 0.07), at: [x, y, f + 0.03], bevel: 0 });
      else if (r < 0.6) k.box(1.5, 0.5, 0.6, { ...GUN, at: [x, y - 0.4, f + 0.3], bevel: 0 });
      else if (r < 0.66) k.box(1.9, 0.07, 0.07, { color: tube(j), glow: 1.6, at: [x, y + 0.7, f + 0.05], bevel: 0 });
    }
  }
  for (const e of [-1, 1]) k.box(0.14, 15, 0.14, { color: a, glow: 1.7, at: [s.x + e * (w / 2 - 0.1), -11.2, f + 0.06], bevel: 0 });
  for (let i = 0; i < 4; i++) {
    const x = s.x + (rnd() - 0.5) * w * 0.9;
    k.limb([x, -3, f + 0.2], [x, -18, f + 0.2], 0.24, { ...RUST, bevel: 0 });
  }
};

/** Vía del tren: lecho hundido, traviesas y dos carriles. Por el oeste sigue por un viaducto. */
const buildTracks = (k: Kit, level: Level, s: Sector): void => {
  for (const t of level.tracks) {
    if (t.sector !== s.index) continue;
    const west = t.x0 - 54;
    const len = t.x1 - west;
    const x = (t.x1 + west) / 2;
    k.box(len, 0.1, CELL * 2, { color: 0x15171f, metal: 0.4, rough: 0.7, at: [x, -0.046, t.z], bevel: 0 });
    for (let u = west + 0.5; u < t.x1; u += 0.94) k.box(0.34, 0.05, 2.5, { color: 0x2b303d, metal: 0.45, rough: 0.6, at: [u, 0.012, t.z], bevel: 0 });
    for (const e of [-1, 1]) {
      k.box(len, 0.08, 0.1, { ...STEEL, at: [x, 0.04, t.z + e * 0.74], bevel: 0 });
      k.box(len, 0.04, 0.07, { color: 0x22e6ff, glow: 1.3, at: [x, 0.02, t.z + e * (TRAIN.half + 0.16)], bevel: 0 });
    }
    // Viaducto.
    k.box(54, 0.7, 3.5, { ...DEEP, at: [t.x0 - 27, -0.45, t.z], bevel: 0.05 });
    for (const e of [-1, 1]) {
      k.box(54, 0.4, 0.22, { ...GUN, at: [t.x0 - 27, 0.08, t.z + e * 1.66], bevel: 0 });
      k.box(54, 0.06, 0.06, { color: 0xff2f9a, glow: 2.2, at: [t.x0 - 27, 0.3, t.z + e * 1.66], bevel: 0 });
    }
    for (let i = 0; i < 5; i++) {
      k.box(1.3, 30, 2.2, { ...DEEP, at: [t.x0 - 5 - i * 11, -15.8, t.z], bevel: 0 });
      k.box(2.2, 0.8, 3, { ...DEEP, at: [t.x0 - 5 - i * 11, -1.1, t.z], bevel: 0 });
      k.box(1.36, 0.14, 0.05, { color: 0x22e6ff, glow: 1.4, at: [t.x0 - 5 - i * 11, -2.4, t.z + 1.12], bevel: 0 });
    }
  }
};

export const buildSlums = (k: Kit, level: Level, s: Sector): void => {
  buildHive(k, s);
  buildDecks(k, level, s);
  buildTracks(k, level, s);
};

export const SLUM_DECOR: Record<SlumSector, (k: Kit) => void> = {
  mercado(k) {
    // Torres de cápsulas a los dos lados de la calle.
    tower(k, -60.2, 24, 6.4, 7, 6.2, 3);
    tower(k, -61, 33, 5, 6, 2.2, 4);
    tower(k, -60.4, 41, 5.4, 6, -2, 5);
    tower(k, -13.2, 21.2, 4, 4.6, 3.4, 7);
    tower(k, -13.4, 38.4, 3.8, 6, -3.4, 8);
    // Arco de entrada sobre el puente del andén.
    for (const x of [-39.6, -32.4]) {
      k.box(0.7, 6.2, 0.7, { color: 0xa8203a, metal: 0.35, rough: 0.45, at: [x, 3.1, 17.1], bevel: 0.08 });
      k.box(0.9, 0.5, 0.9, { ...BLACK, at: [x, 0.25, 17.1], bevel: 0.05 });
    }
    k.box(10.2, 0.5, 0.9, { color: 0xa8203a, metal: 0.35, rough: 0.45, at: [-36, 6.3, 17.1], bevel: 0.1 });
    k.box(11, 0.26, 1.2, { ...BLACK, at: [-36, 6.66, 17.1], bevel: 0.08, taper: 1.06 });
    k.box(8.4, 0.3, 0.6, { color: 0xa8203a, metal: 0.35, rough: 0.45, at: [-36, 5.2, 17.1], bevel: 0.06 });
    k.box(10, 0.07, 0.07, { color: 0xffb02e, glow: 3, at: [-36, 6.02, 17.58], bevel: 0 });
    for (let i = 0; i < 7; i++) {
      const x = -39 + i;
      k.lathe([[0.1, -0.26], [0.24, -0.13], [0.26, 0], [0.24, 0.13], [0.1, 0.26]], 8, { color: i % 2 ? 0xffc07a : 0xff4a32, glow: 1.5, metal: 0, rough: 0.8, at: [x, 4.66, 17.5], smooth: true });
    }
  },

  anden(k) {
    // Nave de la estación al norte: costillas de acero sobre un muro de cristal.
    k.box(50, 0.5, 4, { ...DEEP, at: [-24, -0.4, -17.4], bevel: 0.06 });
    k.box(50, 5, 0.5, { color: 0x1c2738, metal: 0.6, rough: 0.3, at: [-24, 2.3, -18.8], bevel: 0 });
    for (let i = 0; i < 17; i++) {
      const x = -47.5 + i * 2.95;
      k.box(2.2, 2.6, 0.06, { color: i % 3 ? 0x2f86a8 : 0xb04d8a, glow: 0.34, metal: 0.4, rough: 0.2, at: [x, 2.1, -18.5], bevel: 0 });
      k.box(1.8, 0.16, 0.08, { color: i % 4 ? 0xeaf4ff : 0xffb02e, glow: 1.3, at: [x, 3.9, -18.48], bevel: 0 });
    }
    for (let i = 0; i < 9; i++) {
      const x = -48.8 + i * 6.2;
      k.limb([x, 0, -18.4], [x, 5.4, -18.2], 0.44, { ...GUN, bevel: 0.05 });
      k.limb([x, 5.4, -18.2], [x, 6.3, -15.6], 0.36, { ...GUN, bevel: 0.05, taper: 0.6 });
      k.ball(0.13, { color: 0x22e6ff, glow: 3.4, at: [x, 6.26, -15.5], seg: 8, rings: 6 });
    }
    k.box(50, 0.12, 0.14, { color: 0x22e6ff, glow: 2.8, at: [-24, 5.5, -18.1], bevel: 0 });
    k.box(50, 0.12, 0.14, { color: 0xff2f9a, glow: 2.4, at: [-24, 0.5, -18.4], bevel: 0 });
    tower(k, -44, -24, 7, 7, 8.6, 11);
    tower(k, -33, -25, 6, 7, 5.6, 12);
    tower(k, -20, -25.4, 9, 7, 9.8, 13);
    tower(k, -6, -24.6, 7, 7, 7, 14);
    tower(k, 7, -22.4, 6, 7, 4.4, 15);
    tower(k, -56, -2.6, 5, 6.6, -3.2, 16);
  },

  club(k) {
    // Fachada del club al norte: muro de ledes, trompas y focos. Lo que se mueve va en los extras.
    const z = 16.6;
    k.box(25, 7.4, 1.2, { color: 0x1d1730, metal: 0.45, rough: 0.5, at: [9.8, 3.4, z - 0.5], bevel: 0.1 });
    k.box(25.4, 0.4, 1.7, { ...BLACK, at: [9.8, 7.2, z - 0.4], bevel: 0.08 });
    for (const y of [0.3, 6.9]) k.box(25, 0.1, 0.1, { color: 0xff2f9a, glow: 3, at: [9.8, y, z + 0.2], bevel: 0 });
    for (const x of [-2.4, 22]) {
      k.box(0.6, 7.6, 0.7, { ...GUN, at: [x, 3.6, z + 0.1], bevel: 0.08 });
      k.box(0.1, 7, 0.1, { color: 0x22e6ff, glow: 2.8, at: [x, 3.6, z + 0.5], bevel: 0 });
    }
    tower(k, -14.4, 29, 4, 6, -2.2, 21);
    tower(k, 27.4, 34.6, 6, 7, -1.6, 22);
    tower(k, 27, 42.4, 5, 5, -4.4, 23);
    // Cabezas de foco sobre el muro.
    for (let i = 0; i < 5; i++) {
      k.box(0.7, 0.34, 0.5, { ...BLACK, at: [0.6 + i * 4.6, 7.56, z], bevel: 0.05 });
      k.cyl(0.2, 0.26, 0.34, 10, { color: TUBES[i % TUBES.length]!, glow: 2, at: [0.6 + i * 4.6, 7.8, z + 0.16], rot: [0.9, 0, 0] });
    }
  },

  azoteas(k) {
    // Casetas de escalera, bosque de antenas y una valla grande entre tejados.
    k.box(4.4, 3.2, 3.4, { color: 0x3a3344, metal: 0.35, rough: 0.6, at: [28.6, 1.5, -14], bevel: 0.1 });
    k.box(4.8, 0.3, 3.8, { ...DEEP, at: [28.6, 3.2, -14], bevel: 0.06 });
    k.box(1.1, 1.9, 0.08, { ...RUST, at: [27.8, 1, -12.28], bevel: 0.02 });
    k.box(1.3, 0.09, 0.1, { color: 0xff3b4a, glow: 3, at: [27.8, 2.1, -12.24], bevel: 0 });
    k.box(0.9, 0.5, 0.06, { color: 0xffcf96, glow: 1.2, at: [29.7, 1.7, -12.27], bevel: 0 });
    for (const [x, h] of [[38.6, 5.4], [41.4, 7.2], [43.4, 4.6]] as const) {
      k.box(1.2, 30, 1.2, { ...DEEP, at: [x, -15.2, -15.4], bevel: 0 });
      k.limb([x, 0, -15.4], [x, h, -15.4], 0.18, { ...STEEL, bevel: 0 });
      for (let i = 0; i < 4; i++) k.box(1.5 - i * 0.28, 0.06, 0.06, { ...STEEL, at: [x, h * 0.45 + i * 0.62, -15.4], rot: [0, i * 0.5, 0], bevel: 0 });
      beacon(k, x, h + 0.1, -15.4);
    }
    // Andamio de la valla.
    for (const x of [47.6, 51.8, 56]) {
      k.box(0.9, 30, 0.9, { ...DEEP, at: [x, -15.2, -14.6], bevel: 0 });
      k.limb([x, -0.2, -14.6], [x, 4.4, -15.6], 0.24, { ...GUN, bevel: 0.03 });
      k.limb([x, 0.2, -14.6], [x, 1.2, -13.5], 0.16, { ...GUN, bevel: 0 });
    }
    k.group({ at: [51.8, 2.9, -14.7], rot: [-0.5, 0, 0] }, () => {
      k.box(10.4, 3.8, 0.24, { ...BLACK, bevel: 0.05 });
      for (const y of [-1.94, 1.94]) k.box(10.5, 0.1, 0.3, { color: 0xf4f03a, glow: 2.6, at: [0, y, 0], bevel: 0 });
    });
    k.box(10.6, 0.14, 1.1, { ...GUN, at: [51.8, 0.84, -13.4], bevel: 0 });
    tower(k, 62.8, -6, 5, 7, 1.8, 31);
    tower(k, 62.4, 5, 5, 6, -3, 32);
    tower(k, 21, -4, 5, 6, -4.2, 33);
  },

  cima(k) {
    // Plataforma del trono: dos pilonos rojos y vigas que se pierden hacia el norte.
    k.box(33, 0.7, 2.4, { color: 0x1d1218, metal: 0.55, rough: 0.4, at: [34.5, -0.9, -35.9], bevel: 0.08 });
    k.box(33, 0.1, 0.12, { color: 0xff2a3c, glow: 3, at: [34.5, -0.5, -34.74], bevel: 0 });
    for (const e of [-1, 1]) {
      const x = 34.5 + e * 17.6;
      k.box(2.4, 34, 2.4, { ...DEEP, at: [x, -17, -33], bevel: 0 });
      k.box(1.7, 6.4, 1.7, { color: 0x8c1620, metal: 0.45, rough: 0.36, at: [x, 3.2, -33], bevel: 0.14, taper: 0.8 });
      k.box(2.2, 0.6, 2.2, { ...BLACK, at: [x, 0.3, -33], bevel: 0.08 });
      for (let i = 0; i < 3; i++) k.box(1.9 - i * 0.12, 0.12, 1.9 - i * 0.12, { color: 0xff2a3c, glow: 2.6, at: [x, 1.6 + i * 1.5, -33], bevel: 0 });
      k.box(2.6, 0.34, 2.6, { color: 0xd9a441, metal: 0.8, rough: 0.28, at: [x, 6.5, -33], bevel: 0.1, taper: 0.7 });
      beacon(k, x, 6.9, -33, 0xff4a54);
      // Cables gruesos del pilono a la máquina del fondo.
      for (let i = 0; i < 3; i++) k.limb([x, 5.6 - i * 0.7, -33.6], [34.5 + e * (9 - i), -4 - i, -46], 0.34, { ...BLACK, bevel: 0 });
    }
  },
};
