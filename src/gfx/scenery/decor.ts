import { CELL, PAL } from '../../game/config';
import { COLS, HALF_D, HALF_W, NO_SECTOR, ROWS, Solid } from '../../game/level';
import type { Level, Sector, SectorId } from '../../game/level';
import { seeded, TAU } from '../../game/math';
import type { Kit } from '../Kit';
import { STATION_DECOR } from './stationDecor';
import { EDGE } from './structure';

/*
 * Lo que rodea a cada distrito de la ciudad sin que se pueda pisar. Solo al norte y a los
 * lados: al sur taparía a los personajes. Todo cuelga de la ciudad de abajo.
 */

const DEEP = { color: 0x171e2a, metal: 0.55, rough: 0.6 } as const;
const GUN = { color: 0x3a4454, metal: 0.72, rough: 0.44 } as const;
const STEEL = { color: 0x7f8da3, metal: 0.82, rough: 0.34 } as const;
const BLACK = { color: 0x14171e, metal: 0.4, rough: 0.6 } as const;
const DOWN = -26;

/** Columna que sube desde el fondo hasta `top`. */
const pillar = (k: Kit, x: number, z: number, w: number, top: number): void => {
  k.box(w, top - DOWN, w, { ...DEEP, at: [x, (top + DOWN) / 2, z], bevel: 0 });
};

const beacon = (k: Kit, x: number, y: number, z: number, color = 0xff3a30): void => {
  k.ball(0.13, { color, glow: 4, at: [x, y, z], seg: 10, rings: 6 });
};

export const DECOR: Record<SectorId, (k: Kit) => void> = {
  ...STATION_DECOR,

  plaza(k) {
    // Focos en las esquinas recortadas.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const h = sz < 0 ? 2.6 : 0.7;
        const [x, z] = [sx * 13.6, sz * 11];
        pillar(k, x, z, 1.2, 0);
        k.box(1.35, h, 1.35, { color: 0x465163, metal: 0.72, rough: 0.42, at: [x, h / 2, z], bevel: 0.12, taper: 0.8 });
        k.box(1.24, 0.1, 1.24, { color: EDGE.plaza, glow: 2.4, at: [x, h * 0.6, z], bevel: 0.03 });
        k.cyl(0.36, 0.28, 0.26, 14, { ...BLACK, at: [x, h + 0.12, z] });
        k.ball(0.24, { color: 0xcfeeff, glow: 3.4, at: [x, h + 0.26, z], seg: 12, rings: 6 });
      }
    }
    // Pantalla del holograma.
    for (const x of [5.6, 12.8]) {
      pillar(k, x, -16, 0.6, 0.6);
      k.limb([x, 0.4, -16], [x, 4.1, -16.5], 0.3, { ...GUN, bevel: 0.06 });
      k.limb([x, 1.1, -16], [x, 1.35, -14.7], 0.18, { ...STEEL, bevel: 0.04 });
    }
    k.box(8.4, 0.2, 0.5, { ...GUN, at: [9.2, 1.3, -14.5], bevel: 0.05 });
    k.box(8, 0.07, 0.24, { color: 0xffa62e, glow: 2, at: [9.2, 1.42, -14.5], bevel: 0.02 });
    // Antena y proyector de la bomba holográfica al noroeste.
    pillar(k, -9.4, -16, 4.6, -0.8);
    k.box(6.4, 0.3, 3.2, { ...GUN, at: [-9.4, -0.65, -15.8], bevel: 0.06 });
    k.lathe([[1.15, -0.5], [1.05, -0.05], [0.78, 0.12], [0, 0.12]], 12, { color: 0x6b7c94, metal: 0.72, rough: 0.35, at: [-10.4, 0, -15.8], flat: true });
    k.torus(0.92, 0.05, 26, 6, { color: 0xffa62e, glow: 2.4, at: [-10.4, 0.08, -15.8] });
    k.limb([-7.6, -0.5, -15.8], [-7.6, 3.6, -15.8], 0.16, { ...STEEL, round: true, taper: 0.5 });
    for (const [y, w] of [[1.4, 1.3], [2.1, 1], [2.8, 0.7]] as const) k.box(w, 0.06, 0.06, { ...STEEL, at: [-7.6, y, -15.8], bevel: 0.01 });
    beacon(k, -7.6, 3.7, -15.8);
  },

  neon(k) {
    // Terrazas un piso más abajo, al sur y al este.
    for (const [x, z, w, d, y, hue] of [[27, 13.6, 8, 5, -4.6, 0xff48d6], [38.5, 14.6, 9, 6, -6.2, 0x2fe6ff], [50.5, 13.2, 7, 5, -4.2, 0xffb02e], [59.6, 1, 5, 10, -5.2, 0x9a6bff]] as const) {
      pillar(k, x, z, Math.min(w, d) * 0.7, y);
      k.box(w, 0.4, d, { color: 0x2b2740, metal: 0.4, rough: 0.6, at: [x, y, z], bevel: 0.08 });
      k.box(w - 0.3, 0.08, 0.1, { color: hue, glow: 2.2, at: [x, y + 0.24, z + d / 2 - 0.1], bevel: 0.02 });
      k.box(w - 0.3, 0.08, 0.1, { color: hue, glow: 2.2, at: [x, y + 0.24, z - d / 2 + 0.1], bevel: 0.02 });
      for (let i = 0; i < 3; i++) {
        const px = x - w / 2 + ((i + 0.5) * w) / 3;
        if (i % 2) k.cyl(0.9, 1.05, 0.12, 8, { color: hue, metal: 0.1, rough: 0.6, at: [px, y + 1.5, z], flat: true });
        else k.box(1.5, 0.7, 1.1, { color: 0x7e8893, metal: 0.5, rough: 0.5, at: [px, y + 0.55, z - 0.6], bevel: 0.06 });
        k.limb([px, y + 0.2, z], [px, y + 1.45, z], 0.08, { ...STEEL, round: true });
      }
    }
  },

  helipuerto(k) {
    // Torre de control.
    const [x, z] = [20.2, -47.4];
    pillar(k, x, z, 3.2, 0);
    k.box(3.4, 4.6, 3, { color: 0x5b6a7e, metal: 0.6, rough: 0.45, at: [x, 2.3, z], bevel: 0.16, taper: 0.82 });
    for (let i = 0; i < 4; i++) k.box(1.8, 0.1, 0.08, { color: EDGE.helipuerto, glow: 1.6, at: [x, 1 + i * 0.85, z + 1.47 - i * 0.05], bevel: 0.02 });
    k.box(4.6, 0.3, 4, { ...GUN, at: [x, 4.7, z], bevel: 0.08 });
    k.box(4.3, 1.3, 3.6, { color: 0x16293a, metal: 0.85, rough: 0.08, at: [x, 5.5, z], bevel: 0.2, taper: 1.1 });
    k.box(4.36, 0.08, 3.66, { color: 0xbfe2ff, glow: 1.3, at: [x, 5.05, z], bevel: 0.02 });
    k.box(5, 0.3, 4.3, { color: 0xd9632a, metal: 0.4, rough: 0.45, at: [x, 6.3, z], bevel: 0.1 });
    for (const sx of [-1, 1]) {
      k.limb([x + sx * 1.8, 6.4, z - 1], [x + sx * 1.8, 8.4, z - 1], 0.1, { ...STEEL, round: true });
      beacon(k, x + sx * 1.8, 8.5, z - 1);
    }
    // Pedestal del radar.
    pillar(k, 35.4, -47.2, 1.8, 1.6);
    k.cyl(1.1, 0.8, 0.6, 16, { ...GUN, at: [35.4, 1.8, -47.2] });
    // Depósitos de combustible al este, sobre una ménsula.
    k.box(6, 0.4, 9, { ...GUN, at: [46, -1.6, -31], bevel: 0.08 });
    for (const zz of [-34, -31, -28]) pillar(k, 46, zz, 1, -1.6);
    for (const zz of [-34, -31, -28]) {
      k.limb([44, -0.3, zz], [48, -0.3, zz], 2, { color: 0xa9b6c6, metal: 0.55, rough: 0.35, round: true });
      k.torus(1.02, 0.07, 22, 6, { color: 0xd9632a, metal: 0.3, rough: 0.5, at: [45, -0.3, zz], rot: [0, 0, Math.PI / 2] });
      k.torus(1.02, 0.07, 22, 6, { color: EDGE.helipuerto, glow: 1.2, at: [47, -0.3, zz], rot: [0, 0, Math.PI / 2] });
    }
    // Manga de viento.
    pillar(k, 11, -41.5, 0.6, 0);
    k.limb([11, 0, -41.5], [11, 3.4, -41.5], 0.12, { ...STEEL, round: true });
    for (let i = 0; i < 4; i++) k.cyl(0.3 - i * 0.05, 0.25 - i * 0.05, 0.42, 10, { color: i % 2 ? 0xf4ead6 : 0xff6a1f, metal: 0.05, rough: 0.7, at: [11.3 + i * 0.42, 3.2 - i * 0.05, -41.5], rot: [0, 0, -Math.PI / 2 - 0.1], bevel: 0.01 });
  },

  fundicion(k) {
    // Chimeneas y colectores detrás de los hornos.
    for (const [x, h, r] of [[-24.5, 9.5, 1], [-18.2, 7.4, 0.75], [-12, 11, 1.15], [-5.8, 7.8, 0.75], [0.6, 9.8, 1]] as const) {
      pillar(k, x, -47.4, r * 2.1, 0);
      k.cyl(r * 1.15, r * 0.8, h, 16, { color: 0x54423c, metal: 0.55, rough: 0.55, at: [x, h / 2, -47.4], bevel: 0.08 });
      for (let i = 0; i < 3; i++) k.torus(r * (1.1 - i * 0.09), 0.07, 22, 6, { color: i === 2 ? 0xff7224 : 0x8a7468, glow: i === 2 ? 1.8 : 0, metal: 0.7, rough: 0.4, at: [x, h * (0.3 + i * 0.28), -47.4] });
      k.cyl(r * 0.66, r * 0.66, 0.06, 16, { color: 0xff6a18, glow: 2.4, at: [x, h + 0.01, -47.4] });
      beacon(k, x + r * 0.8, h - 0.4, -46.7);
    }
    k.limb([-27, 5.4, -46.3], [3, 5.4, -46.3], 0.7, { color: 0x8a5a34, metal: 0.78, rough: 0.36, round: true });
    k.limb([-27, 3.6, -46], [3, 3.6, -46], 0.4, { color: 0x5b6470, metal: 0.78, rough: 0.36, round: true });
    // Rampa de escoria que se pierde hacia el oeste.
    for (let i = 0; i < 5; i++) {
      const y = -0.8 - i * 1.5;
      k.box(3.1, 0.35, 4.4, { ...GUN, at: [-30.8 - i * 2.9, y, -31], rot: [0, 0, 0.46], bevel: 0.06 });
      k.box(2.9, 0.08, 1.7, { color: 0xff6a18, glow: 1.9, at: [-30.85 - i * 2.9, y + 0.22, -31], rot: [0, 0, 0.46], bevel: 0.01 });
    }
    pillar(k, -36, -31, 2, -4);
  },

  muelles(k) {
    // Grúa pórtico al norte.
    const YELLOW = { color: 0xe2a017, metal: 0.4, rough: 0.45 } as const;
    for (const x of [-52, -34.5]) {
      for (const z of [-14.2, -18.4]) {
        pillar(k, x, z, 0.9, 0);
        k.box(0.7, 7.8, 0.7, { ...YELLOW, at: [x, 3.9, z], bevel: 0.08 });
        for (let i = 0; i < 3; i++) k.box(0.74, 0.36, 0.74, { ...BLACK, at: [x, 0.7 + i * 0.8, z], bevel: 0.05 });
      }
      k.limb([x, 1.6, -14.2], [x, 6.8, -18.4], 0.26, { ...YELLOW, bevel: 0.04 });
      k.limb([x, 6.8, -14.2], [x, 1.6, -18.4], 0.26, { ...YELLOW, bevel: 0.04 });
      k.box(0.9, 0.7, 5.4, { ...YELLOW, at: [x, 8, -16.3], bevel: 0.08 });
      beacon(k, x, 8.5, -14, 0xffb02e);
    }
    for (const z of [-14.6, -18]) {
      k.box(19.4, 0.8, 0.5, { ...YELLOW, at: [-43.25, 8, z], bevel: 0.06 });
      for (let i = 0; i < 9; i++) k.box(0.1, 0.62, 0.52, { ...BLACK, at: [-51.5 + i * 2.06, 8, z], rot: [0, 0, 0.5], bevel: 0.02 });
    }
    // Carro y contenedor colgado.
    k.box(2.4, 0.7, 4.2, { ...GUN, at: [-40, 8.3, -16.3], bevel: 0.08 });
    for (const [dx, dz] of [[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]] as const) k.limb([-40 + dx * 0.6, 8, -16.3 + dz], [-40 + dx, 5, -16.3 + dz], 0.05, { ...STEEL, round: true });
    k.box(5.4, 2, 2.3, { color: 0xb5482a, metal: 0.4, rough: 0.52, at: [-40, 3.9, -16.3], bevel: 0.06 });
    for (let i = 0; i < 10; i++) k.box(0.22, 1.7, 0.06, { color: 0xb5482a, metal: 0.42, rough: 0.48, at: [-42.4 + i * 0.53, 3.9, -15.13], bevel: 0 });
    // Plataforma de descarga, más baja, al oeste.
    k.box(6.5, 0.5, 15, { ...GUN, at: [-61.2, -3, 1], bevel: 0.08 });
    for (const z of [-4, 5]) pillar(k, -61.2, z, 1.6, -3);
    [[-60.6, -3.4, 0x2f6f9c], [-61.4, 0.4, 0xc9952e], [-60.8, 4.4, 0x7a4f8f]].forEach(([x, z, hue]) => {
      k.box(4.6, 2, 2.4, { color: hue!, metal: 0.4, rough: 0.52, at: [x!, -1.75, z!], bevel: 0.05 });
      for (let i = 0; i < 8; i++) k.box(0.2, 0.05, 2.1, { color: hue!, metal: 0.42, rough: 0.48, at: [x! - 2 + i * 0.57, -0.73, z!], bevel: 0 });
    });
  },

  jardin(k) {
    // Invernaderos geodésicos a los lados.
    for (const [x, z, r] of [[-19, 29.4, 4.4], [22.4, 22, 3.6]] as const) {
      pillar(k, x, z, r * 0.9, -1.2);
      k.cyl(r * 0.5, r * 1.08, 1.4, 20, { color: 0xdfe8e6, metal: 0.2, rough: 0.4, at: [x, -1.6, z], bevel: 0.1 });
      k.cyl(r, r, 0.2, 24, { color: 0x1e3a26, metal: 0.05, rough: 0.9, at: [x, -0.85, z] });
      k.torus(r * 1.02, 0.1, 36, 6, { color: EDGE.jardin, glow: 1.8, at: [x, -0.75, z] });
      const rnd = seeded(Math.round(r * 10));
      for (let i = 0; i < 12; i++) {
        const a = rnd() * TAU;
        const d = Math.sqrt(rnd()) * r * 0.72;
        const s = 0.5 + rnd() * 0.55;
        k.ball(s, { color: [0x2f9a58, 0x6fe08a, 0xff8ac0, 0x1f7a48][i % 4]!, metal: 0.05, rough: 0.7, at: [x + Math.sin(a) * d, -0.5 + s * 0.7, z + Math.cos(a) * d], scale: [1, 1.2, 1], seg: 8, rings: 6 });
      }
      // Nervaduras de la cúpula.
      const rib = { color: 0xe8f4f0, metal: 0.4, rough: 0.35, bevel: 0 } as const;
      const at = (a: number, b: number): [number, number, number] => [x + Math.sin(a) * Math.cos(b) * r, -0.75 + Math.sin(b) * r * 0.9, z + Math.cos(a) * Math.cos(b) * r];
      const n = 9;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 3; j++) {
          const [b0, b1] = [(j / 3) * 1.45, ((j + 1) / 3) * 1.45];
          const a0 = ((i + j * 0.5) / n) * TAU;
          const half = TAU / n / 2;
          k.limb(at(a0, b0), at(a0 + half, b1), 0.09, rib);
          k.limb(at(a0, b0), at(a0 - half, b1), 0.09, rib);
          if (j) k.limb(at(a0, b0), at(a0 + half * 2, b0), 0.07, rib);
        }
      }
      beacon(k, x, -0.75 + r * 0.92, z, 0x9affd0);
    }
  },
};

/** Terrazas técnicas a distintas alturas alrededor de un distrito: dan profundidad al abismo. */
export const buildDecks = (k: Kit, { ground, tile, sectorOf }: Level, s: Sector): void => {
  const rnd = seeded(s.index * 97 + 13);
  const glow = EDGE[s.id];
  /** ¿Hay suelo o puente cerca de este punto? */
  const under = (x: number, z: number, r: number): boolean => {
    for (let dz = -r; dz <= r; dz += CELL) {
      for (let dx = -r; dx <= r; dx += CELL) {
        const c = Math.floor((x + dx + HALF_W) / CELL);
        const w = Math.floor((z + dz + HALF_D) / CELL);
        if (c < 0 || w < 0 || c >= COLS || w >= ROWS) continue;
        const i = w * COLS + c;
        if (tile[i] !== 0 || (sectorOf[i] !== NO_SECTOR && ground[i] !== Solid.Void)) return true;
      }
    }
    return false;
  };
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd() * 0.7) / n) * TAU;
    const out = 3 + rnd() * 6;
    const x = s.x + Math.sin(a) * ((s.x1 - s.x0) / 2 + out);
    const z = s.z + Math.cos(a) * ((s.z1 - s.z0) / 2 + out);
    if (under(x, z, 1.5)) continue;
    const w = 3 + rnd() * 3.2;
    const d = 3 + rnd() * 3.2;
    const y = -4.5 - rnd() * 9;
    k.box(w, 14, d, { ...DEEP, color: 0x161d29, at: [x, y - 7, z], bevel: 0 });
    k.box(w * 0.82, 0.24, d * 0.82, { color: 0x2a3546, metal: 0.65, rough: 0.5, at: [x, y + 0.12, z], bevel: 0 });
    const hue = rnd() < 0.7 ? glow : 0xffc890;
    const kind = rnd();
    if (kind < 0.35) for (const e of [-1, 1]) k.box(w * 0.6, 0.06, 0.12, { color: hue, glow: 1.5, at: [x, y + 0.27, z + e * d * 0.32], bevel: 0 });
    else if (kind < 0.7) {
      k.cyl(d * 0.24, d * 0.24, 0.34, 14, { ...GUN, at: [x, y + 0.4, z] });
      k.torus(d * 0.17, 0.06, 18, 5, { color: hue, glow: 1.3, at: [x, y + 0.58, z] });
    } else {
      k.box(w * 0.4, 0.8, d * 0.34, { color: PAL.steel, metal: 0.5, rough: 0.5, at: [x - w * 0.14, y + 0.62, z], bevel: 0.06 });
      beacon(k, x + w * 0.3, y + 0.5, z + d * 0.28);
    }
    for (let j = 0; j < 3; j++) k.box(w * (0.3 + rnd() * 0.45), 0.16, 0.06, { color: hue, glow: 0.9, at: [x, y - 1.1 - j * 1.5, z + d / 2 + 0.02], bevel: 0 });
  }
};
