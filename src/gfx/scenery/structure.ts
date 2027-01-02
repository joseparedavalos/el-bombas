import { CELL, PAL } from '../../game/config';
import { COLS, HALF_D, HALF_W, LEVELS, Tile } from '../../game/level';
import type { Bridge, Level, Sector, SectorId } from '../../game/level';
import { seeded } from '../../game/math';
import type { Kit } from '../Kit';
import type { Run } from './edges';

/** Color de las luces de borde de cada distrito. */
export const EDGE = Object.fromEntries(LEVELS.flatMap((l) => l.sectors).map((s) => [s.id, s.color])) as Record<SectorId, number>;

const BODY: Record<SectorId, number> = {
  plaza: 0x4a5668, neon: 0x4d4560, helipuerto: 0x566475, fundicion: 0x5b463c, muelles: 0x565c50, jardin: 0x5f7370,
  hangar: 0x6d7888, montaje: 0x5d644e, solar: 0x4d5a76, criolab: 0x6c8292, nucleo: 0x534a6e,
  mercado: 0x4a3a52, anden: 0x3e4c60, club: 0x3c3058, azoteas: 0x504a5a, cima: 0x4a2c36,
};

const DEEP = { color: 0x171d28, metal: 0.55, rough: 0.6 } as const;

/** Bordillo con tubo de luz, dibujado a lo largo de X y mirando hacia +Z (el vacío). */
const kerb = (k: Kit, l: number, body: number, glow: number, liquid: boolean): void => {
  k.box(l + 0.24, 0.2, 0.26, { color: body, metal: 0.66, rough: 0.42, at: [0, 0.1, 0.03], bevel: 0.045 });
  k.box(l - 0.1, 0.035, 0.07, { color: glow, glow: liquid ? 1.5 : 2.5, at: [0, 0.205, 0.05], bevel: 0 });
  if (liquid) return;
  // Postes cada dos celdas, con una baliza. El del final lo pone el tramo siguiente: los bordes dan la vuelta entera.
  const n = Math.max(1, Math.round(l / (CELL * 2)));
  for (let i = 0; i < n; i++) {
    const x = -l / 2 + (i / n) * l;
    k.box(0.24, 0.36, 0.34, { color: body, metal: 0.7, rough: 0.38, at: [x, 0.18, 0.04], bevel: 0.05 });
    k.box(0.1, 0.05, 0.12, { color: glow, glow: 3.2, at: [x, 0.375, 0.04], bevel: 0 });
  }
};

/** Canto de la losa visto desde el sur: paneles, tuberías y ventanas de servicio. */
const skirt = (k: Kit, l: number, body: number, glow: number, seed: number): void => {
  const rnd = seeded(seed);
  k.box(l + 0.1, 1.05, 0.3, { color: body, metal: 0.62, rough: 0.48, at: [0, -0.52, 0.02], bevel: 0.05 });
  k.box(l - 0.3, 0.9, 0.4, { ...DEEP, at: [0, -1.5, -0.3], bevel: 0 });
  k.box(l - 0.9, 1.6, 0.4, { ...DEEP, color: 0x121722, at: [0, -2.7, -0.9], bevel: 0 });
  const n = Math.max(1, Math.round(l / 3));
  for (let i = 0; i < n; i++) {
    const x = -l / 2 + ((i + 0.5) / n) * l;
    const w = l / n;
    k.box(w * 0.72, 0.4, 0.06, { ...DEEP, at: [x, -0.52, 0.17], bevel: 0 });
    const lit = rnd() < 0.75;
    k.box(w * 0.6, 0.075, 0.04, { color: glow, glow: lit ? 1.4 : 0.25, at: [x, -0.42, 0.2], bevel: 0 });
    if (rnd() < 0.5) k.box(w * 0.3, 0.05, 0.04, { color: 0xffe2b0, glow: 0.9, at: [x, -1.45, -0.085], bevel: 0 });
    k.box(0.16, 1.9, 0.22, { color: body, metal: 0.7, rough: 0.4, at: [x - w / 2, -0.95, 0.12], bevel: 0.03 });
  }
  k.limb([-l / 2, -1.12, 0.1], [l / 2, -1.12, 0.1], 0.16, { color: 0x6a5140, metal: 0.8, rough: 0.35, round: true });
  k.limb([-l / 2, -1.98, -0.1], [l / 2, -1.98, -0.1], 0.12, { color: 0x3f5266, metal: 0.8, rough: 0.35, round: true });
};

const sideSkirt = (k: Kit, l: number, body: number, glow: number): void => {
  k.box(l + 0.1, 1.05, 0.3, { color: body, metal: 0.62, rough: 0.48, at: [0, -0.52, 0.02], bevel: 0.05 });
  k.box(l - 0.4, 2, 0.4, { ...DEEP, at: [0, -2, -0.4], bevel: 0 });
  k.box(l * 0.7, 0.07, 0.04, { color: glow, glow: 1, at: [0, -0.5, 0.19], bevel: 0 });
};

/** Orilla de un canal: pared corta que baja hasta el líquido. */
const bank = (k: Kit, l: number, body: number): void => {
  k.box(l, 0.8, 0.16, { color: body, metal: 0.6, rough: 0.5, at: [0, -0.38, 0.02], bevel: 0 });
};

const TURN: Record<Run['side'], number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

/** Bordillos y cantos de un distrito. */
export const buildEdges = (k: Kit, runs: readonly Run[], { id, index }: Sector): void => {
  const body = BODY[id];
  const glow = EDGE[id];
  runs.forEach((run, i) => {
    if (run.sector !== index) return;
    k.group({ at: [run.x, 0, run.z], rot: [0, TURN[run.side], 0] }, () => {
      if (run.over === Tile.Bridge) return skirtOnly(k, run, body, glow, i);
      const liquid = run.over === Tile.Liquid;
      kerb(k, run.length, body, glow, liquid);
      if (liquid) bank(k, run.length, body);
      else if (run.side === 's') skirt(k, run.length, body, glow, i);
      else if (run.side !== 'n') sideSkirt(k, run.length, body, glow);
    });
  });
};

/** En los embarcaderos de los puentes no hay bordillo, pero sí canto y dos pilonas. */
const skirtOnly = (k: Kit, run: Run, body: number, glow: number, seed: number): void => {
  if (run.side === 's') skirt(k, run.length, body, glow, seed);
  else if (run.side !== 'n') sideSkirt(k, run.length, body, glow);
  k.box(run.length, 0.03, 0.3, { color: PAL.yellow, metal: 0.2, rough: 0.55, at: [0, 0.012, -0.16], bevel: 0 });
  for (const s of [-1, 1]) {
    k.group({ at: [(s * run.length) / 2, 0, -0.06] }, () => {
      k.box(0.44, 0.9, 0.44, { color: body, metal: 0.7, rough: 0.38, at: [0, 0.45, 0], bevel: 0.08, taper: 0.8 });
      k.box(0.4, 0.09, 0.4, { color: glow, glow: 2.2, at: [0, 0.62, 0], bevel: 0.02 });
      k.box(0.2, 0.12, 0.2, { ...DEEP, at: [0, 0.94, 0], bevel: 0.03 });
      k.ball(0.09, { color: glow, glow: 3.6, at: [0, 1.06, 0], seg: 10, rings: 6 });
    });
  }
};

/** Pilares que sostienen cada plataforma y se pierden en la bruma. */
export const buildPylons = (k: Kit, s: Sector): void => {
  const glow = EDGE[s.id];
  const n = Math.max(2, Math.round((s.x1 - s.x0) / 10));
  for (let i = 0; i < n; i++) {
    const x = s.x0 + ((i + 0.5) / n) * (s.x1 - s.x0);
    const z = s.z1 - 4.2;
    k.box(2.6, 34, 2.6, { ...DEEP, color: 0x131925, at: [x, -20.5, z], bevel: 0.2 });
    for (let j = 0; j < 7; j++) k.box(0.9, 0.12, 0.05, { color: j % 3 === 0 ? glow : 0xffdca8, glow: 1, at: [x + (j % 2 ? 0.5 : -0.4), -5 - j * 2.6, z + 1.33], bevel: 0 });
    k.limb([x - 1.2, -8, z + 0.6], [x - 5, -3.4, z + 0.4], 0.5, { ...DEEP, bevel: 0 });
    k.limb([x + 1.2, -8, z + 0.6], [x + 5, -3.4, z + 0.4], 0.5, { ...DEEP, bevel: 0 });
  }
};

/** Boca de un puente en uno de sus distritos: centro, ancho y hacia dónde sale. */
export interface Mouth {
  bridge: number;
  sector: number;
  x: number;
  z: number;
  width: number;
  heading: number;
}

export const findMouths = ({ bridges }: Level, runs: readonly Run[]): Mouth[] => {
  const owner = (x: number, z: number): Bridge | undefined => {
    const i = Math.floor((z + HALF_D) / CELL) * COLS + Math.floor((x + HALF_W) / CELL);
    return bridges.find((b) => b.cells.includes(i));
  };
  const out: Mouth[] = [];
  for (const r of runs) {
    if (r.over !== Tile.Bridge) continue;
    const h = TURN[r.side];
    const b = owner(r.x + Math.sin(h) * 0.7, r.z + Math.cos(h) * 0.7);
    if (b) out.push({ bridge: b.index, sector: r.sector, x: r.x, z: r.z, width: r.length, heading: h });
  }
  return out;
};
