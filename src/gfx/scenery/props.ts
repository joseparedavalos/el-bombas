import { CELL, PAL } from '../../game/config';
import { COLS, HALF_D, HALF_W, Tile } from '../../game/level';
import type { CityProp, Level, Prop, PropKind } from '../../game/level';
import { seeded } from '../../game/math';
import type { Kit, V3 } from '../Kit';
import { STATION_MODELS } from './stationProps';

/*
 * Objetos fijos del mapa. Cada uno se dibuja centrado en su huella y ocupa
 * justo las celdas que bloquea; lo que sobresale por arriba es decorado.
 */

const DEEP = { color: 0x1c222c, metal: 0.6, rough: 0.6 } as const;
const BLACK = { color: 0x14171e, metal: 0.4, rough: 0.6 } as const;
const STEEL = { color: 0x7f8da3, metal: 0.82, rough: 0.34 } as const;
const GUN = { color: 0x3a4454, metal: 0.72, rough: 0.44 } as const;

type Model = (k: Kit, p: Prop, level: Level) => void;

/** Generador: bloque indestructible con núcleo de energía. */
const generador: Model = (k) => {
  k.box(2.92, 0.4, 2.92, { color: 0x2c343f, metal: 0.65, rough: 0.55, at: [0, 0.2, 0], bevel: 0.08 });
  k.box(2.6, 0.75, 2.6, { color: 0x56637a, metal: 0.72, rough: 0.4, at: [0, 0.72, 0], bevel: 0.12, taper: 0.94 });
  k.box(2.24, 0.16, 2.24, { color: 0x333d4c, metal: 0.7, rough: 0.45, at: [0, 1.16, 0], bevel: 0.06 });
  k.radial(4, () => {
    k.box(1.5, 0.34, 0.08, { ...DEEP, at: [0, 0.7, 1.29], bevel: 0.03, rot: [-0.045, 0, 0] });
    for (let i = -2; i <= 2; i++) k.box(0.16, 0.24, 0.05, { color: PAL.cyan, glow: 1.5, at: [i * 0.28, 0.7, 1.33], bevel: 0 });
    k.group({ at: [1.13, 0, 1.13], rot: [0, Math.PI / 4, 0] }, () => {
      k.box(0.7, 1.12, 0.36, { color: PAL.yellow, metal: 0.25, rough: 0.55, at: [0, 0.6, 0.14], bevel: 0.07 });
      for (const y of [0.44, 0.82]) k.box(0.72, 0.18, 0.38, { ...BLACK, at: [0, y, 0.14], bevel: 0.05 });
    });
  });
  k.lathe([[0.92, 1.2], [0.92, 1.32], [0.8, 1.38], [0.66, 1.38], [0.62, 1.26], [0, 1.26]], 24, { color: 0x67758c, metal: 0.85, rough: 0.3 });
  k.cyl(0.6, 0.6, 0.04, 24, { color: 0x0f8fc4, glow: 0.55, at: [0, 1.27, 0] });
  k.cyl(0.2, 0.2, 0.06, 16, { color: PAL.cyan, glow: 1.8, at: [0, 1.28, 0] });
};

const NEON = [0xff3fc8, 0x2fe6ff, 0xffb02e, 0x9a6bff, 0x46ffa0, 0xff5a4a] as const;

/** Metros libres detrás (al norte) de un objeto hasta el siguiente suelo que se puede pisar. */
const roomBehind = (p: Prop, { tile }: Level): number => {
  const c0 = Math.round((p.x + HALF_W) / CELL - p.w / 2);
  const r0 = Math.round((p.z + HALF_D) / CELL - p.d / 2);
  for (let n = 1; r0 - n >= 0; n++) {
    for (let c = c0 - 1; c <= c0 + p.w; c++) {
      const t = tile[(r0 - n) * COLS + c];
      if (t === Tile.Main || t === Tile.Side || t === Tile.Bridge) return (n - 1) * CELL;
    }
  }
  return 99;
};
/** Altura de la línea de visión de la cámara por metro de distancia. */
const SIGHT = 1.376;

/** Alto y fondo de un edificio, y el centro de ese fondo respecto a su huella. */
export const towerOf = (p: Prop, level: Level): { h: number; d: number; z: number } => {
  const rnd = seeded(p.seed * 31 + 7);
  const h = 6.6 + rnd() * 3.4;
  // Crece hacia el norte, fuera del suelo que se pisa: así parece un edificio y no un tabique.
  // Pero sin acercarse tanto al distrito de detrás como para taparlo.
  const extra = Math.max(0, Math.min(3.4 + rnd() * 1.6, roomBehind(p, level) - (h + 1.6) / SIGHT));
  const d = p.d * CELL + extra;
  return { h, d, z: (p.d * CELL - d) / 2 };
};

/** Bloque de viviendas de la avenida: comercio abajo, ventanas y balcones arriba, azotea con trastos. */
const edificio: Model = (k, p, level) => {
  const rnd = seeded(p.seed * 17 + 3);
  const w = p.w * CELL;
  const { h, d, z: back } = towerOf(p, level);
  const tone = [0x3b3350, 0x2f3b52, 0x46323f, 0x30444a][p.seed % 4]!;
  const a = NEON[p.seed % NEON.length]!;
  const b = NEON[(p.seed + 2) % NEON.length]!;
  k.group({ at: [0, 0, back] }, () => {
    const f = d / 2;
    k.box(w - 0.04, h, d, { color: tone, metal: 0.3, rough: 0.62, at: [0, h / 2, 0], bevel: 0.1 });
    // Planta baja: escaparates entre pilares.
    const bays = Math.max(2, Math.round(w / 2.4));
    const bw = w / bays;
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * bw;
      const open = rnd();
      k.box(bw - 0.4, 1.9, 0.1, { ...BLACK, at: [x, 1.05, f + 0.02], bevel: 0.03 });
      if (open < 0.62) {
        k.box(bw - 0.62, 1.35, 0.06, { color: i % 2 ? b : 0xffc88a, glow: 0.62, at: [x, 1.05, f + 0.06], bevel: 0 });
        for (let j = -1; j <= 1; j++) k.box(0.05, 1.4, 0.05, { ...GUN, at: [x + j * (bw - 0.6) * 0.27, 1.05, f + 0.1], bevel: 0 });
        // Toldo.
        k.box(bw - 0.35, 0.07, 0.8, { color: i % 2 ? a : b, metal: 0.1, rough: 0.6, at: [x, 2.12, f + 0.38], rot: [0.28, 0, 0], bevel: 0.02 });
        k.box(bw - 0.35, 0.05, 0.05, { color: i % 2 ? a : b, glow: 2, at: [x, 2.0, f + 0.77], bevel: 0 });
      } else {
        for (let j = 0; j < 6; j++) k.box(bw - 0.6, 0.17, 0.06, { ...GUN, at: [x, 0.42 + j * 0.24, f + 0.06], bevel: 0 });
        k.box(0.36, 0.1, 0.05, { color: 0xff3a30, glow: 1.6, at: [x, 1.98, f + 0.08], bevel: 0 });
      }
      k.box(0.3, h * 0.96, 0.24, { color: tone, metal: 0.4, rough: 0.5, at: [x - bw / 2, h * 0.48, f + 0.02], bevel: 0.05 });
    }
    k.box(w + 0.1, 0.24, 0.5, { ...GUN, at: [0, 2.42, f + 0.1], bevel: 0.05 });
    // Pisos: ventanas encendidas al azar, balcones y aires acondicionados.
    const floors = Math.floor((h - 3) / 1.45);
    for (let y = 0; y < floors; y++) {
      const cols = bays * 2;
      for (let i = 0; i < cols; i++) {
        const x = -w / 2 + ((i + 0.5) / cols) * w;
        const yy = 3.45 + y * 1.45;
        const lit = rnd();
        const hue = lit < 0.42 ? [0xffd9a0, 0xa8d8ff, 0xffb27a, a][Math.floor(rnd() * 4)]! : 0x10151f;
        k.box((w / cols) * 0.6, 0.82, 0.05, { color: hue, glow: lit < 0.42 ? 0.5 + rnd() * 0.5 : 0, metal: 0.5, rough: 0.2, at: [x, yy, f + 0.03], bevel: 0 });
        if (rnd() < 0.2) {
          k.box((w / cols) * 0.9, 0.09, 0.62, { ...GUN, at: [x, yy - 0.56, f + 0.3], bevel: 0 });
          k.box((w / cols) * 0.9, 0.36, 0.05, { ...STEEL, at: [x, yy - 0.36, f + 0.6], bevel: 0 });
        } else if (rnd() < 0.16) k.box(0.5, 0.36, 0.34, { color: 0x9aa3ad, metal: 0.4, rough: 0.5, at: [x, yy - 0.62, f + 0.2], bevel: 0.04 });
      }
    }
    // Tubo de neón en la cornisa y vertical en una esquina.
    k.box(w + 0.14, 0.32, d + 0.14, { ...GUN, at: [0, h + 0.02, 0], bevel: 0.07 });
    k.box(w - 0.2, 0.08, 0.1, { color: a, glow: 3, at: [0, h - 0.02, f + 0.12], bevel: 0.02 });
    const corner = p.seed % 2 ? 1 : -1;
    k.box(0.09, h - 3.2, 0.09, { color: b, glow: 2.6, at: [corner * (w / 2 - 0.1), 2.8 + (h - 3.2) / 2, f + 0.17], bevel: 0.02 });
    // Azotea.
    k.box(w - 0.7, 0.05, d - 0.7, { color: 0x1a1f2a, metal: 0.3, rough: 0.8, at: [0, h + 0.17, 0], bevel: 0 });
    for (let i = 0; i < 3; i++) {
      const x = (rnd() - 0.5) * (w - 2.4);
      const z = (rnd() - 0.5) * (d - 2);
      const kind = rnd();
      if (kind < 0.5) {
        k.box(1.3, 0.6, 0.9, { color: 0x7e8893, metal: 0.5, rough: 0.5, at: [x, h + 0.46, z], bevel: 0.06 });
        k.cyl(0.3, 0.3, 0.05, 14, { ...BLACK, at: [x, h + 0.78, z] });
      } else if (kind < 0.8) {
        k.cyl(0.55, 0.55, 1, 14, { color: 0x6b5a4a, metal: 0.3, rough: 0.6, at: [x, h + 0.75, z] });
        k.cyl(0.6, 0.05, 0.3, 14, { ...GUN, at: [x, h + 1.4, z] });
      } else {
        k.limb([x, h, z], [x, h + 2.2, z], 0.08, { ...STEEL, round: true });
        k.ball(0.08, { color: 0xff3a30, glow: 3.4, at: [x, h + 2.25, z], seg: 8, rings: 6 });
      }
    }
  });
};

const expendedora: Model = (k, p) => {
  const hue = NEON[(p.seed + 1) % NEON.length]!;
  k.box(1.1, 1.72, 0.78, { color: 0xd8dde6, metal: 0.3, rough: 0.4, at: [0, 0.88, 0], bevel: 0.08 });
  k.box(1.12, 0.3, 0.8, { color: hue, glow: 1.1, at: [0, 1.6, 0.01], bevel: 0.05 });
  k.box(0.72, 1, 0.06, { color: 0xbfe8ff, glow: 0.85, at: [-0.14, 0.92, 0.38], bevel: 0.02 });
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) k.cyl(0.055, 0.055, 0.17, 8, { color: NEON[(x + y) % NEON.length]!, glow: 0.8, at: [-0.41 + x * 0.18, 0.55 + y * 0.24, 0.43] });
  k.box(0.2, 0.5, 0.05, { ...BLACK, at: [0.4, 0.98, 0.39], bevel: 0.02 });
  k.box(0.12, 0.1, 0.05, { color: 0x46ffa0, glow: 2, at: [0.4, 1.12, 0.42], bevel: 0.01 });
  k.box(0.7, 0.2, 0.08, { ...BLACK, at: [-0.1, 0.26, 0.38], bevel: 0.03 });
  k.box(1.2, 0.12, 0.9, { ...GUN, at: [0, 0.06, 0], bevel: 0.03 });
};

/** Quiosco de comida callejera. */
const quiosco: Model = (k, p) => {
  const w = p.w * CELL - 0.2;
  const hue = NEON[(p.seed + 3) % NEON.length]!;
  k.box(w, 0.95, 1.2, { color: 0x5a3f52, metal: 0.3, rough: 0.5, at: [0, 0.5, 0], bevel: 0.07 });
  k.box(w + 0.1, 0.08, 1.35, { ...STEEL, at: [0, 1.0, 0], bevel: 0.03 });
  k.mirrorX(() => k.box(0.1, 0.9, 0.1, { ...GUN, at: [w / 2 - 0.1, 1.4, -0.45], bevel: 0.02 }));
  k.box(w + 0.2, 0.1, 1.3, { color: hue, metal: 0.1, rough: 0.6, at: [0, 1.82, -0.1], rot: [0.16, 0, 0], bevel: 0.03 });
  for (let i = 0; i < 5; i++) k.box(0.2, 0.11, 1.32, { color: 0xf4ead6, metal: 0.1, rough: 0.6, at: [-w / 2 + 0.3 + (i * (w - 0.4)) / 4.4, 1.823, -0.1], rot: [0.16, 0, 0], bevel: 0 });
  k.box(w, 0.06, 0.06, { color: hue, glow: 2.6, at: [0, 1.72, 0.56], bevel: 0.01 });
  k.box(w - 0.4, 0.42, 0.05, { color: hue, glow: 0.7, at: [0, 0.52, 0.61], bevel: 0.03 });
  for (let i = 0; i < 3; i++) k.cyl(0.16, 0.2, 0.2, 12, { ...STEEL, at: [-0.7 + i * 0.7, 1.13, 0.1] });
  k.cyl(0.14, 0.14, 0.03, 12, { color: 0xffb050, glow: 1.6, at: [0, 1.23, 0.1] });
};

/** Aerocoche aparcado. */
const coche: Model = (k, p) => {
  const hue = [0xd8433c, 0x3f7fd0, 0xe0a92e, 0x9a5cd0][p.seed % 4]!;
  const paint = { color: hue, metal: 0.6, rough: 0.28 } as const;
  const lamp = NEON[(p.seed + 1) % NEON.length]!;
  k.box(4.1, 0.42, 1.34, { ...BLACK, at: [0, 0.34, 0], bevel: 0.14 });
  k.box(4.2, 0.4, 1.4, { ...paint, at: [0, 0.6, 0], bevel: 0.16, taper: [0.94, 0.9] });
  k.box(1.95, 0.42, 1.2, { color: 0x0f1622, metal: 0.7, rough: 0.12, at: [0.12, 0.95, 0], bevel: 0.14, taper: [0.66, 0.84] });
  k.box(1.2, 0.05, 0.96, { ...paint, at: [0.12, 1.17, 0], bevel: 0.02 });
  k.box(0.9, 0.04, 0.9, { color: 0x0f1622, metal: 0.7, rough: 0.15, at: [1.5, 0.81, 0], rot: [0, 0, -0.05], bevel: 0.01 });
  for (const z of [-0.45, 0.45]) {
    k.box(0.06, 0.1, 0.32, { color: 0xeaf6ff, glow: 2.6, at: [2.08, 0.62, z], bevel: 0.02 });
    k.box(0.06, 0.09, 0.36, { color: 0xff2a30, glow: 2.4, at: [-2.08, 0.66, z], bevel: 0.02 });
  }
  k.box(3.2, 0.03, 0.03, { color: lamp, glow: 2.2, at: [0, 0.4, 0.7], bevel: 0.005 });
  k.box(3.2, 0.03, 0.9, { color: lamp, glow: 0.8, at: [0, 0.12, 0], bevel: 0.005 });
  for (const x of [-1.35, 1.35]) for (const z of [-0.6, 0.6]) {
    k.cyl(0.34, 0.3, 0.2, 14, { ...GUN, at: [x, 0.2, z] });
    k.torus(0.26, 0.03, 16, 5, { color: lamp, glow: 1.8, at: [x, 0.1, z] });
  }
};

/** Nave de transporte posada en el helipuerto. */
const nave: Model = (k) => {
  const skin = { color: 0x8fa0b4, metal: 0.62, rough: 0.34 } as const;
  const trim = { color: 0xd9632a, metal: 0.4, rough: 0.42 } as const;
  k.box(4.3, 0.95, 2, { ...skin, at: [0, 0.98, 0], bevel: 0.3, taper: [0.82, 0.74] });
  k.box(3.6, 0.4, 1.6, { ...DEEP, at: [0, 0.5, 0], bevel: 0.12 });
  // Cabina, mirando al oeste.
  k.box(1.5, 0.66, 1.4, { color: 0x0e1a28, metal: 0.8, rough: 0.1, at: [-2.15, 1.05, 0], bevel: 0.24, taper: [0.5, 0.7], rot: [0, 0, 0.12] });
  k.box(1.25, 0.05, 0.1, { ...skin, at: [-2.15, 1.36, 0], rot: [0, 0, 0.18], bevel: 0.02 });
  k.box(1.8, 0.07, 0.6, { ...trim, at: [0.4, 1.47, 0], bevel: 0.02 });
  for (const s of [-1, 1]) {
    // Alas con turbinas basculantes.
    k.box(1.3, 0.16, 2.3, { ...skin, at: [0.3, 1.18, s * 1.75], bevel: 0.05, taper: [0.8, 1] });
    k.group({ at: [0.3, 1.16, s * 2.9] }, () => {
      k.cyl(0.82, 0.74, 0.5, 20, { ...GUN, bevel: 0.08 });
      k.torus(0.76, 0.07, 26, 6, { ...trim, at: [0, 0.24, 0] });
      k.cyl(0.62, 0.62, 0.02, 20, { ...BLACK, at: [0, 0.25, 0] });
      k.radial(6, () => k.box(0.16, 0.03, 0.52, { ...STEEL, at: [0, 0.29, 0.34], rot: [0, 0, 0.35], bevel: 0.008 }));
      k.cyl(0.13, 0.1, 0.12, 12, { ...trim, at: [0, 0.32, 0] });
      k.cyl(0.5, 0.5, 0.03, 18, { color: 0x4fb4ff, glow: 1.3, at: [0, -0.26, 0] });
    });
    k.box(0.5, 0.05, 0.2, { color: s > 0 ? 0x3dff7a : 0xff3a30, glow: 3, at: [0.3, 1.3, s * 2.0], bevel: 0.01 });
    k.limb([-0.9, 0.5, s * 0.8], [-1.0, 0.08, s * 1.15], 0.14, { ...STEEL, bevel: 0.03 });
    k.limb([1.3, 0.5, s * 0.8], [1.4, 0.08, s * 1.15], 0.14, { ...STEEL, bevel: 0.03 });
    k.box(3.2, 0.09, 0.18, { ...BLACK, at: [0.2, 0.05, s * 1.18], bevel: 0.03 });
  }
  // Cola.
  k.box(1.9, 0.42, 0.62, { ...skin, at: [2.6, 1.22, 0], bevel: 0.12, taper: 0.7 });
  for (const s of [-1, 1]) k.box(0.8, 0.8, 0.09, { ...trim, at: [3.25, 1.52, s * 0.42], rot: [s * 0.42, 0, -0.2], bevel: 0.03 });
  for (const s of [-1, 1]) k.cyl(0.2, 0.24, 0.3, 14, { color: 0x4fb4ff, glow: 1.6, at: [2.0, 0.95, s * 0.68], rot: [0, 0, -Math.PI / 2] });
};

/** Barrera de hormigón con reflectantes. */
const barrera: Model = (k, p) => {
  const w = p.w * CELL - 0.12;
  k.box(w, 0.5, 0.95, { color: 0x8b9199, metal: 0.1, rough: 0.75, at: [0, 0.25, 0], bevel: 0.08, taper: [1, 0.7] });
  k.box(w, 0.42, 0.52, { color: 0x9aa0a8, metal: 0.1, rough: 0.72, at: [0, 0.62, 0], bevel: 0.07, taper: [1, 0.8] });
  for (let i = 0; i < 6; i++) k.box(0.24, 0.2, 0.55, { color: i % 2 ? PAL.black : PAL.yellow, metal: 0.1, rough: 0.5, at: [-w / 2 + ((i + 0.5) * w) / 6, 0.63, 0.005], bevel: 0, taper: [1, 0.84] });
  k.mirrorX(() => k.box(0.12, 0.12, 0.14, { color: 0xff8a20, glow: 3, at: [w / 2 - 0.22, 0.89, 0], bevel: 0.03 }));
};

/** Alto horno: cuba, bocas al rojo y chimenea. */
const horno: Model = (k, p) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  const iron = { color: 0x5b4a44, metal: 0.62, rough: 0.5 } as const;
  const fire = 0xff6a18;
  k.box(w - 0.1, 1.5, d - 0.1, { ...iron, at: [0, 0.75, 0], bevel: 0.12 });
  k.box(w - 0.5, 1.4, d - 0.5, { color: 0x463a38, metal: 0.62, rough: 0.5, at: [0, 2.1, -0.1], bevel: 0.14, taper: 0.88 });
  const n = Math.max(1, Math.round(w / 2.2));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    // Boca del horno, enrejada.
    k.box(1.2, 0.85, 0.12, { ...BLACK, at: [x, 0.72, d / 2 - 0.04], bevel: 0.05 });
    k.box(0.94, 0.58, 0.06, { color: fire, glow: 2.3, at: [x, 0.7, d / 2 + 0.02], bevel: 0 });
    for (let j = -1; j <= 1; j++) k.box(0.07, 0.66, 0.06, { ...GUN, at: [x + j * 0.27, 0.7, d / 2 + 0.06], bevel: 0 });
    k.box(1.3, 0.12, 0.3, { ...STEEL, at: [x, 1.24, d / 2 + 0.06], bevel: 0.03 });
    k.cyl(0.52, 0.42, 2.6, 16, { ...iron, at: [x, 3.6, -0.2] });
    for (const y of [2.9, 3.7, 4.5]) k.torus(0.5 - (y - 2.9) * 0.03, 0.05, 20, 6, { ...STEEL, at: [x, y, -0.2] });
    k.cyl(0.36, 0.36, 0.06, 16, { color: fire, glow: 2.6, at: [x, 4.88, -0.2] });
    k.torus(0.42, 0.07, 18, 6, { ...BLACK, at: [x, 4.9, -0.2] });
  }
  for (let i = 0; i < 4; i++) k.box(w * 0.8, 0.05, 0.05, { color: fire, glow: 1.1, at: [0, 1.6 + i * 0.32, d / 2 - 0.34 - i * 0.035], bevel: 0 });
  k.limb([-w / 2 + 0.2, 1.7, d / 2 - 0.05], [w / 2 - 0.2, 1.7, d / 2 - 0.05], 0.2, { color: 0x8a5a34, metal: 0.8, rough: 0.35, round: true });
};

/** Crisol lleno de metal fundido. */
const crisol: Model = (k) => {
  k.box(2.86, 0.3, 2.86, { ...DEEP, at: [0, 0.15, 0], bevel: 0.06 });
  k.lathe([[0.95, 0.25], [1.22, 0.7], [1.3, 1.2], [1.28, 1.42], [1.06, 1.42], [1.02, 1.2], [0, 1.2]], 22, { color: 0x6a5148, metal: 0.66, rough: 0.46 });
  k.cyl(1.03, 1.03, 0.05, 24, { color: 0xff5a12, glow: 0.95, at: [0, 1.25, 0] });
  k.cyl(0.46, 0.46, 0.05, 16, { color: 0xffa638, glow: 1.15, at: [0.12, 1.26, -0.1] });
  // Costra de escoria que flota sobre el metal.
  for (const [x, z, w, turn] of [[-0.5, 0.32, 0.5, 0.4], [0.42, 0.5, 0.42, 1.2], [-0.28, -0.6, 0.46, 2.1], [0.68, -0.3, 0.3, 0.9]] as const) {
    k.box(w, 0.05, w * 0.7, { color: 0x3a1c12, metal: 0.2, rough: 0.9, at: [x, 1.28, z], rot: [0, turn, 0], taper: 0.7 });
  }
  k.torus(1.26, 0.07, 30, 6, { ...STEEL, at: [0, 0.92, 0] });
  k.radial(4, () => {
    k.box(0.34, 1.05, 0.3, { color: PAL.yellow, metal: 0.3, rough: 0.5, at: [0, 0.72, 1.24], bevel: 0.06, taper: 0.8 });
    k.box(0.36, 0.16, 0.32, { ...BLACK, at: [0, 0.6, 1.25], bevel: 0.03 });
  }, Math.PI / 4);
  k.box(0.5, 0.14, 0.5, { color: 0xff6a18, glow: 1, at: [0, 1.36, 1.2], rot: [0.5, 0, 0], bevel: 0.03 });
};

const HULLS = [0xb5482a, 0x2f6f9c, 0x4c8a4a, 0xc9952e, 0x7a4f8f, 0x8a939c] as const;

/** Contenedor de carga; los largos en vertical giran 90°. */
const contenedor: Model = (k, p) => {
  const upright = p.d > p.w;
  const l = (upright ? p.d : p.w) * CELL - 0.14;
  const w = (upright ? p.w : p.d) * CELL - 0.14;
  const hue = HULLS[p.seed % HULLS.length]!;
  const h = 1.95;
  k.group({ rot: [0, upright ? Math.PI / 2 : 0, 0] }, () => {
    k.box(l, h - 0.1, w, { color: hue, metal: 0.4, rough: 0.52, at: [0, h / 2, 0], bevel: 0.04 });
    // Costillas del techo y los costados.
    const n = Math.round(l / 0.5);
    for (let i = 0; i < n; i++) {
      const x = -l / 2 + ((i + 0.5) * l) / n;
      k.box(0.2, 0.05, w - 0.36, { color: hue, metal: 0.42, rough: 0.48, at: [x, h - 0.03, 0], bevel: 0 });
      for (const s of [-1, 1]) k.box(0.2, h - 0.5, 0.05, { color: hue, metal: 0.42, rough: 0.48, at: [x, h / 2, (s * w) / 2], bevel: 0 });
    }
    const beam = { color: 0x2b2f38, metal: 0.6, rough: 0.5, bevel: 0 } as const;
    for (const s of [-1, 1]) {
      k.box(l + 0.04, 0.14, 0.14, { ...beam, at: [0, h - 0.04, s * (w / 2 - 0.03)] });
      k.box(l + 0.04, 0.16, 0.14, { ...beam, at: [0, 0.08, s * (w / 2 - 0.03)] });
      for (const t of [-1, 1]) {
        k.box(0.16, h, 0.16, { ...beam, at: [t * (l / 2 - 0.05), h / 2, s * (w / 2 - 0.05)] });
        k.box(0.22, 0.12, 0.22, { ...STEEL, at: [t * (l / 2 - 0.08), h + 0.02, s * (w / 2 - 0.08)], bevel: 0.03 });
      }
    }
    // Número de serie y cerradura encendida.
    k.box(l * 0.3, 0.02, w * 0.4, { color: 0x9c9a90, metal: 0.1, rough: 0.6, at: [-l * 0.2, h + 0.002, 0], bevel: 0 });
    k.box(l * 0.22, 0.02, 0.12, { color: hue, metal: 0.1, rough: 0.6, at: [-l * 0.2, h + 0.012, -0.14], bevel: 0 });
    k.box(l * 0.12, 0.02, 0.12, { color: hue, metal: 0.1, rough: 0.6, at: [-l * 0.245, h + 0.012, 0.14], bevel: 0 });
    k.box(0.05, 0.12, 0.16, { color: p.seed % 3 ? 0x46ffa0 : 0xff3a30, glow: 2.6, at: [l / 2 + 0.03, 1.2, 0.3], bevel: 0 });
    for (const z of [-0.5, -0.17, 0.17, 0.5]) k.limb([l / 2 + 0.04, 0.2, z * w * 0.7], [l / 2 + 0.04, h - 0.2, z * w * 0.7], 0.05, { ...STEEL, bevel: 0 });
  });
};

/** Follaje facetado: racimos de prismas, de más oscuro abajo a más claro arriba. */
const foliage = (k: Kit, at: V3, r: number, hue: readonly [number, number], seed: number): void => {
  const rnd = seeded(seed);
  k.group({ at }, () => {
    k.ball(r, { color: hue[0], metal: 0.05, rough: 0.7, scale: [1, 0.74, 1], seg: 9, rings: 6 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd();
      const d = r * (0.42 + rnd() * 0.45);
      k.ball(r * (0.34 + rnd() * 0.2), {
        color: rnd() < 0.5 ? hue[1] : hue[0], metal: 0.05, rough: 0.65, at: [Math.sin(a) * d, r * (0.22 + rnd() * 0.32), Math.cos(a) * d], seg: 7, rings: 5,
      });
    }
  });
};

/** Jardinera con árbol sintético. */
const arbol: Model = (k, p) => {
  const rnd = seeded(p.seed * 13 + 1);
  const w = p.w * CELL;
  const d = p.d * CELL;
  k.box(w - 0.06, 0.62, d - 0.06, { color: 0x9db0ab, metal: 0.2, rough: 0.45, at: [0, 0.31, 0], bevel: 0.1 });
  k.box(w - 0.5, 0.1, d - 0.5, { color: 0x1e3a26, metal: 0.05, rough: 0.9, at: [0, 0.61, 0], bevel: 0.02 });
  k.box(w + 0.02, 0.05, d + 0.02, { color: 0x34e08c, glow: 1.3, at: [0, 0.4, 0], bevel: 0.01 });
  const pink = p.seed % 2 === 0;
  const hue = pink ? ([0xb0407a, 0xff9ac8] as const) : ([0x1f7a48, 0x6fe08a] as const);
  for (let i = 0; i < 5; i++) {
    k.ball(0.18 + rnd() * 0.12, { color: rnd() < 0.5 ? 0x2f9a58 : 0x6fe08a, metal: 0.05, rough: 0.7, at: [(rnd() - 0.5) * (w - 0.9), 0.7, (rnd() - 0.5) * (d - 0.9)], seg: 7, rings: 5 });
  }
  k.limb([0, 0.55, 0], [0.12, 1.5, -0.06], 0.26, { color: 0x6a564a, metal: 0.2, rough: 0.7, round: true, taper: 0.7 });
  k.limb([0.12, 1.4, -0.06], [-0.28, 2, 0.1], 0.14, { color: 0x6a564a, metal: 0.2, rough: 0.7, round: true, taper: 0.7 });
  // Copa baja y ancha: no debe esconder a nadie detrás.
  foliage(k, [0.1, 2, -0.1], 0.86, hue, p.seed + 3);
  k.ball(0.06, { color: 0x4dffa0, glow: 3, at: [0.62, 1.8, 0.62], seg: 8, rings: 5 });
};

/** Pedestal del árbol holográfico del estanque. */
const holoarbol: Model = (k) => {
  k.lathe([[1.5, -0.5], [1.5, 0.1], [1.32, 0.34], [1.1, 0.42], [0, 0.42]], 8, { color: 0xa9bab6, metal: 0.25, rough: 0.4, flat: true });
  k.torus(1.2, 0.06, 32, 6, { color: 0x34e08c, glow: 2.2, at: [0, 0.4, 0] });
  k.lathe([[0.66, 0.42], [0.56, 0.9], [0.4, 1.05], [0, 1.05]], 8, { ...GUN, flat: true });
  k.cyl(0.32, 0.32, 0.06, 20, { color: 0x9affd0, glow: 3.4, at: [0, 1.07, 0] });
};

const CITY_MODELS: Record<CityProp, Model> = {
  generador, edificio, expendedora, quiosco, coche, nave, barrera, horno, crisol, contenedor, arbol, holoarbol,
};

export const PROP_MODELS: Record<PropKind, Model> = { ...CITY_MODELS, ...STATION_MODELS };
