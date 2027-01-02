import { CELL, PAL } from '../../game/config';
import { COLS, HALF_D, HALF_W, NO_SECTOR, ROWS, Solid } from '../../game/level';
import type { Level, Sector } from '../../game/level';
import { seeded, TAU } from '../../game/math';
import type { Kit } from '../Kit';
import { EDGE } from './structure';

const DEEP = { color: 0x171e2a, metal: 0.55, rough: 0.6 } as const;
const GUN = { color: 0x3a4454, metal: 0.72, rough: 0.44 } as const;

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
      k.ball(0.13, { color: 0xff3a30, glow: 4, at: [x + w * 0.3, y + 0.5, z + d * 0.28], seg: 10, rings: 6 });
    }
    for (let j = 0; j < 3; j++) k.box(w * (0.3 + rnd() * 0.45), 0.16, 0.06, { color: hue, glow: 0.9, at: [x, y - 1.1 - j * 1.5, z + d / 2 + 0.02], bevel: 0 });
  }
};
