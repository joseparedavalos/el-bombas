import { ROBOTS } from '../../game/config';
import type { Kit } from '../Kit';

/*
 * Piezas de la gente de Barrio Cero. Como en `cyber.ts` y `orbital.ts`, cada
 * función dibuja una parte móvil con el pivote en el origen. Se les reconoce
 * desde arriba: sombrero, moto, televisor, colas de zorro, garrapata y dron.
 */

type Draw = (k: Kit) => void;

const BLACK = { color: 0x14171e, metal: 0.45, rough: 0.55 } as const;
const STEEL = { color: 0x8a97ab, metal: 0.8, rough: 0.32 } as const;
const GUN = { color: 0x3a4353, metal: 0.76, rough: 0.4 } as const;
const HALF_PI = Math.PI / 2;

// ------------------------------------------------------------------- Ronin

const CRIMSON = ROBOTS.ronin.color;
const LACQUER = { color: 0x98243a, metal: 0.45, rough: 0.34 } as const;
const CLOTH = { color: 0x2b2333, metal: 0.2, rough: 0.75 } as const;
const STRAW = { color: 0xd6c39c, metal: 0.08, rough: 0.62 } as const;

export const roninTorso: Draw = (k) => {
  k.box(0.38, 0.22, 0.3, { ...CLOTH, at: [0, 0, 0], bevel: 0.06 });
  k.box(0.45, 0.12, 0.37, { ...LACQUER, at: [0, 0.13, 0], bevel: 0.03 });
  k.box(0.11, 0.1, 0.05, { color: CRIMSON, glow: 2.6, at: [0, 0.13, 0.2], bevel: 0.015 });
  // Coraza de láminas y faldones.
  k.box(0.56, 0.42, 0.38, { ...LACQUER, at: [0, 0.4, 0], bevel: 0.1, taper: [1.14, 0.94] });
  for (let i = 0; i < 3; i++) k.box(0.5 + i * 0.035, 0.028, 0.41, { ...BLACK, at: [0, 0.28 + i * 0.1, 0], bevel: 0.01 });
  k.radial(6, () => k.box(0.21, 0.34, 0.05, { ...LACQUER, at: [0, -0.16, 0.25], rot: [-0.3, 0, 0], bevel: 0.02 }), Math.PI / 6);
  k.mirrorX(() => {
    for (let i = 0; i < 3; i++) {
      k.box(0.3 - i * 0.02, 0.09, 0.42, { ...(i === 1 ? CLOTH : LACQUER), at: [0.43 + i * 0.05, 0.6 - i * 0.1, 0], rot: [0, 0, -0.5], bevel: 0.03 });
    }
    k.box(0.05, 0.035, 0.38, { color: CRIMSON, glow: 1.9, at: [0.47, 0.645, 0], rot: [0, 0, -0.5], bevel: 0.01 });
  });
  k.cyl(0.08, 0.09, 0.1, 10, { ...BLACK, at: [0, 0.66, 0] });
  k.ball(0.17, { ...BLACK, at: [0, 0.8, 0], seg: 12, rings: 8 });
  k.box(0.25, 0.05, 0.06, { color: CRIMSON, glow: 4.8, at: [0, 0.78, 0.155], bevel: 0.012 });
  // Kasa: el sombrero ancho lo delata desde cualquier tejado.
  k.lathe([[0.3, -0.02], [0.66, -0.015], [0.64, 0.03], [0.34, 0.2], [0.09, 0.34], [0, 0.35]], 20, { ...STRAW, at: [0, 0.87, 0], flat: true });
  k.torus(0.645, 0.026, 32, 6, { color: CRIMSON, glow: 2.3, at: [0, 0.872, 0] });
  k.torus(0.39, 0.018, 24, 5, { ...LACQUER, at: [0, 1.045, 0] });
  k.torus(0.2, 0.014, 18, 5, { ...LACQUER, at: [0, 1.16, 0] });
  k.ball(0.05, { color: CRIMSON, glow: 2.8, at: [0, 1.22, 0], seg: 8, rings: 6 });
  // Brazo que sujeta la vaina, y el pañuelo al viento.
  k.limb([0.42, 0.5, 0], [0.47, 0.22, 0.06], 0.13, { ...CLOTH, bevel: 0.03 });
  k.limb([0.47, 0.22, 0.06], [0.32, 0.06, 0.2], 0.12, { ...LACQUER, bevel: 0.03 });
  k.limb([0.34, 0.13, 0.36], [0.46, -0.16, -0.78], 0.085, { ...BLACK, bevel: 0.02 });
  k.limb([0.365, 0.07, 0.12], [0.375, 0.045, 0.03], 0.1, { color: CRIMSON, glow: 1.4, bevel: 0.02 });
  k.prism([[-0.07, 0], [0.07, 0], [0.12, 0.6], [0.03, 0.74], [-0.02, 0.58]], 0.02, { color: 0xe02746, glow: 0.45, metal: 0, rough: 0.8, at: [0.07, 0.64, -0.16], rot: [-1.9, -0.2, 0] });
  k.prism([[-0.06, 0], [0.06, 0], [0.06, 0.46], [-0.02, 0.56], [-0.05, 0.42]], 0.02, { color: 0xb81c38, glow: 0.35, metal: 0, rough: 0.8, at: [-0.06, 0.64, -0.16], rot: [-2.1, 0.25, 0] });
};
/** Brazo de la espada, con el pivote en el hombro y la hoja hacia delante. */
export const roninArm: Draw = (k) => {
  k.limb([0, 0, 0], [-0.07, -0.26, 0.1], 0.13, { ...CLOTH, bevel: 0.03 });
  k.limb([-0.07, -0.26, 0.1], [0.02, -0.3, 0.42], 0.12, { ...LACQUER, bevel: 0.03 });
  k.box(0.12, 0.12, 0.13, { ...BLACK, at: [0.02, -0.3, 0.46], bevel: 0.03 });
  k.group({ at: [0.02, -0.3, 0.48], rot: [-0.2, 0, 0] }, () => {
    k.box(0.055, 0.065, 0.36, { ...BLACK, at: [0, 0, -0.03], bevel: 0.015 });
    k.cyl(0.105, 0.105, 0.035, 12, { color: 0xe0b25a, metal: 0.8, rough: 0.3, at: [0, 0, 0.17], rot: [HALF_PI, 0, 0] });
    for (let i = 0; i < 3; i++) {
      const at = [0, 0.014 * i * i, 0.41 + i * 0.42] as const;
      k.box(0.045, 0.095 - i * 0.012, 0.44, { color: 0xf1f6fa, metal: 0.85, rough: 0.18, at, rot: [-0.055 * i, 0, 0], bevel: 0.012 });
      k.box(0.085, 0.035, 0.44, { color: CRIMSON, glow: 3, metal: 0, at: [0, at[1] - 0.035 + i * 0.004, at[2]], rot: [-0.055 * i, 0, 0], bevel: 0.012 });
    }
  });
};
export const roninLeg: Draw = (k) => {
  k.box(0.28, 0.58, 0.38, { ...CLOTH, at: [0.03, -0.34, 0], bevel: 0.07, taper: [0.72, 0.64] });
  k.box(0.05, 0.42, 0.03, { color: CRIMSON, glow: 0.9, at: [0.09, -0.36, 0.165], rot: [-0.1, 0, 0], bevel: 0.008 });
  k.limb([0.03, -0.6, 0], [0.03, -0.86, 0], 0.12, { ...BLACK, bevel: 0.03 });
  k.box(0.17, 0.07, 0.35, { ...BLACK, at: [0.03, -0.9, 0.05], bevel: 0.025 });
};

// --------------------------------------------------------------- Motorista

const BLAZE = ROBOTS.biker.color;
const SHELL = { color: 0xe3e8ef, metal: 0.25, rough: 0.28 } as const;
const FAIRING = { color: 0x333c50, metal: 0.6, rough: 0.28 } as const;

export const bikerHull: Draw = (k) => {
  for (const z of [0.8, -0.78]) {
    k.torus(0.31, 0.125, 28, 9, { ...BLACK, at: [0, 0.43, z], rot: [0, 0, HALF_PI] });
    k.mirrorX(() => k.torus(0.31, 0.034, 28, 6, { color: BLAZE, glow: 3, at: [0.1, 0.43, z], rot: [0, 0, HALF_PI] }));
  }
  k.box(0.36, 0.28, 1.3, { ...FAIRING, at: [0, 0.46, -0.02], bevel: 0.1, taper: [0.72, 0.9] });
  // Morro en cuña, con el faro, y colín.
  k.box(0.42, 0.24, 0.72, { ...SHELL, at: [0, 0.74, 0.68], rot: [0.3, 0, 0], bevel: 0.09, taper: [0.62, 0.84] });
  k.box(0.3, 0.07, 0.06, { color: 0xffe2c0, glow: 4.8, at: [0, 0.64, 1.04], bevel: 0.018 });
  k.box(0.1, 0.05, 0.56, { color: BLAZE, glow: 2.2, at: [0, 0.865, 0.68], rot: [0.3, 0, 0], bevel: 0.015 });
  k.box(0.32, 0.17, 0.62, { ...SHELL, at: [0, 0.78, -0.76], rot: [-0.24, 0, 0], bevel: 0.06, taper: [0.6, 0.9] });
  k.box(0.24, 0.05, 0.05, { color: 0xff2222, glow: 3.6, at: [0, 0.86, -1.07], bevel: 0.015 });
  k.mirrorX(() => {
    k.box(0.05, 0.08, 1.02, { color: BLAZE, glow: 2.6, at: [0.19, 0.44, -0.02], bevel: 0.018 });
    k.box(0.12, 0.22, 0.56, { ...FAIRING, at: [0.22, 0.34, -0.28], bevel: 0.05 });
    k.cyl(0.06, 0.075, 0.46, 10, { ...STEEL, at: [0.25, 0.44, -0.78], rot: [-HALF_PI + 0.16, 0, 0] });
    k.limb([0.1, 0.84, 0.46], [0.34, 0.9, 0.36], 0.055, { ...STEEL, bevel: 0.015 });
    // Piloto: brazos y piernas.
    k.limb([0.2, 1.1, 0], [0.34, 0.92, 0.32], 0.12, { ...BLACK, bevel: 0.03 });
    k.limb([0.15, 0.84, -0.38], [0.29, 0.66, 0.02], 0.15, { ...BLACK, bevel: 0.04 });
    k.limb([0.29, 0.66, 0.02], [0.26, 0.34, -0.2], 0.12, { ...FAIRING, bevel: 0.03 });
    k.box(0.16, 0.1, 0.24, { ...SHELL, at: [0.24, 1.12, -0.04], rot: [0.4, 0, -0.4], bevel: 0.035 });
  });
  k.box(0.38, 0.28, 0.6, { ...BLACK, at: [0, 1.0, -0.16], rot: [0.5, 0, 0], bevel: 0.1 });
  k.box(0.2, 0.05, 0.42, { color: BLAZE, glow: 1.9, at: [0, 1.14, -0.24], rot: [0.5, 0, 0], bevel: 0.018 });
  k.ball(0.2, { ...SHELL, at: [0, 1.27, 0.2], seg: 16, rings: 10, scale: [1, 0.95, 1.16] });
  k.box(0.29, 0.11, 0.14, { color: BLAZE, glow: 3.8, at: [0, 1.25, 0.37], bevel: 0.04 });
  k.box(0.06, 0.08, 0.38, { color: BLAZE, glow: 2.2, at: [0, 1.45, 0.14], rot: [-0.12, 0, 0], bevel: 0.018 });
};

// ------------------------------------------------------------------ Hacker

const NEON = ROBOTS.hacker.color;
const COAT = { color: 0x4a3b6b, metal: 0.25, rough: 0.5 } as const;
const PLASTIC = { color: 0xd3cbb8, metal: 0.04, rough: 0.55 } as const;

export const hackerHull: Draw = (k) => {
  // Gabardina hasta los pies, con el forro encendido.
  k.lathe([[0.4, 0.06], [0.34, 0.3], [0.23, 0.74], [0.26, 1.0], [0.31, 1.18], [0.14, 1.3]], 9, { ...COAT, flat: true });
  k.torus(0.395, 0.026, 9, 5, { color: NEON, glow: 1.7, at: [0, 0.08, 0] });
  k.box(0.09, 0.84, 0.05, { color: NEON, glow: 1.3, at: [0, 0.6, 0.285], rot: [-0.14, 0, 0], bevel: 0.012 });
  k.box(0.76, 0.17, 0.36, { ...COAT, at: [0, 1.2, 0], bevel: 0.07 });
  k.mirrorX(() => k.prism([[0, 0], [0.18, 0.02], [0.16, 0.28], [0.04, 0.2]], 0.05, { ...COAT, at: [0.12, 1.24, 0.1], rot: [0.25, -0.5, 0] }));
  // Por cabeza, un televisor viejo con cara de píxeles.
  k.cyl(0.08, 0.09, 0.14, 10, { ...BLACK, at: [0, 1.34, 0] });
  k.box(0.56, 0.44, 0.34, { ...PLASTIC, at: [0, 1.62, 0.04], bevel: 0.055 });
  k.box(0.42, 0.34, 0.26, { ...PLASTIC, color: 0xb5ad9a, at: [0, 1.62, -0.2], bevel: 0.06, taper: 0.94 });
  k.box(0.46, 0.33, 0.04, { ...BLACK, at: [0, 1.62, 0.205], bevel: 0.03 });
  const px = (x: number, y: number, w = 1, h = 1): void => {
    k.box(0.042 * w, 0.042 * h, 0.02, { color: NEON, glow: 4.2, at: [x * 0.042, 1.63 + y * 0.042, 0.23], bevel: 0 });
  };
  k.mirrorX(() => {
    // Ojos en aspa y sonrisa torcida.
    for (const [x, y] of [[1.2, 2], [3.2, 2], [2.2, 1], [1.2, 0], [3.2, 0]] as const) px(x, y);
    px(0.5, -2.4);
    px(1.5, -2.4);
    px(2.5, -1.4);
    k.limb([0.05, 1.82, -0.04], [0.24, 2.18, -0.12], 0.026, { ...STEEL, bevel: 0.006 });
    k.ball(0.04, { color: NEON, glow: 3.2, at: [0.24, 2.19, -0.12], seg: 8, rings: 6 });
  });
  // Servidor a la espalda.
  k.box(0.46, 0.52, 0.22, { ...GUN, at: [0, 1.0, -0.36], bevel: 0.045 });
  for (let i = 0; i < 4; i++) {
    k.box(0.36, 0.07, 0.03, { ...BLACK, at: [0, 0.83 + i * 0.11, -0.475], bevel: 0.01 });
    for (let j = 0; j < 4; j++) k.box(0.03, 0.03, 0.02, { color: (i + j) % 3 ? NEON : 0x37f5ff, glow: 3, at: [-0.12 + j * 0.08, 0.83 + i * 0.11, -0.493], bevel: 0 });
  }
  k.box(0.38, 0.05, 0.14, { color: NEON, glow: 1.8, at: [0, 1.28, -0.36], bevel: 0.015 });
  k.limb([0.14, 1.28, -0.38], [0.18, 1.62, -0.32], 0.045, { ...BLACK, bevel: 0.012 });
  // El brazo izquierdo sostiene el teclado.
  k.limb([0.37, 1.16, 0], [0.42, 0.9, 0.1], 0.13, { ...COAT, bevel: 0.035 });
  k.limb([0.42, 0.9, 0.1], [0.24, 0.94, 0.42], 0.11, { ...COAT, bevel: 0.03 });
  k.box(0.5, 0.03, 0.2, { color: NEON, glow: 1.5, at: [0.08, 0.99, 0.48], rot: [0.25, -0.1, 0], bevel: 0.008 });
};
export const hackerArm: Draw = (k) => {
  k.limb([0, 0, 0], [-0.05, -0.27, 0.06], 0.13, { ...COAT, bevel: 0.035 });
  k.limb([-0.05, -0.27, 0.06], [0.04, -0.34, 0.36], 0.11, { ...COAT, bevel: 0.03 });
  k.ball(0.075, { color: NEON, glow: 2.8, at: [0.05, -0.35, 0.42], seg: 10, rings: 7 });
};
/** Ventanas flotantes: solo el marco y unas líneas de código, para que se vea a través. */
export const hackerRing: Draw = (k) => k.radial(3, (i) => k.group({ at: [0, (i - 1) * 0.1, 0.72], rot: [-0.3, 0, 0] }, () => {
  const c = i === 1 ? 0x37f5ff : NEON;
  for (const y of [-0.16, 0.16]) k.box(0.48, y > 0 ? 0.05 : 0.02, 0.014, { color: c, glow: 2, at: [0, y, 0], bevel: 0 });
  for (const x of [-0.23, 0.23]) k.box(0.02, 0.32, 0.014, { color: c, glow: 2, at: [x, 0, 0], bevel: 0 });
  for (let j = 0; j < 4; j++) {
    const w = [0.3, 0.18, 0.34, 0.12][(j + i) % 4]!;
    k.box(w, 0.026, 0.01, { color: c, glow: 1.5, at: [-0.19 + w / 2, 0.085 - j * 0.06, 0], bevel: 0 });
  }
}));

// --------------------------------------------------------------- Espejismo

const HOLO = ROBOTS.mirage.color;
const SILK = { color: 0x86b8e8, metal: 0.15, rough: 0.34 } as const;
const MASK = { color: 0xf6fbff, metal: 0.05, rough: 0.3 } as const;
const INK = { color: 0xff3a6c, metal: 0 } as const;

export const mirageHull: Draw = (k) => {
  // Túnica que acaba en punta, sin tocar el suelo.
  k.lathe([[0.02, 0.06], [0.2, 0.4], [0.31, 0.72], [0.26, 0.96], [0.33, 1.16], [0.14, 1.29]], 10, { ...SILK, flat: true });
  k.torus(0.215, 0.026, 20, 5, { color: HOLO, glow: 2, at: [0, 0.42, 0] });
  k.torus(0.3, 0.05, 20, 6, { color: 0x2a4a78, metal: 0.3, rough: 0.5, at: [0, 0.9, 0], scale: [1, 1.6, 1] });
  k.torus(0.325, 0.02, 20, 5, { color: HOLO, glow: 2.6, at: [0, 0.9, 0] });
  k.mirrorX(() => {
    // Mangas de quimono.
    k.prism([[0, 0], [0.3, 0.02], [0.44, -0.5], [0.16, -0.54]], 0.16, { ...SILK, at: [0.22, 1.2, 0.06], rot: [-0.2, -0.45, 0] });
    k.prism([[0.15, -0.5], [0.45, -0.46], [0.46, -0.53], [0.15, -0.57]], 0.18, { color: HOLO, glow: 2.2, metal: 0, at: [0.22, 1.2, 0.06], rot: [-0.2, -0.45, 0] });
    // Orejas, ojos rasgados y bigotes de tinta.
    k.prism([[-0.1, 0], [0.09, 0], [0.05, 0.36]], 0.07, { ...MASK, at: [0.14, 1.6, -0.03], rot: [-0.2, 0.25, -0.24] });
    k.prism([[-0.045, 0.03], [0.05, 0.03], [0.035, 0.25]], 0.03, { ...INK, glow: 1.6, at: [0.15, 1.6, 0.015], rot: [-0.2, 0.25, -0.24] });
    k.box(0.12, 0.036, 0.04, { ...INK, glow: 4.2, at: [0.1, 1.5, 0.165], rot: [0, 0.35, 0.42], bevel: 0.01 });
    k.box(0.09, 0.018, 0.02, { ...INK, glow: 1.6, at: [0.14, 1.41, 0.15], rot: [0, 0.5, 0.1], bevel: 0 });
    k.box(0.09, 0.018, 0.02, { ...INK, glow: 1.6, at: [0.135, 1.375, 0.15], rot: [0, 0.5, -0.15], bevel: 0 });
  });
  k.box(0.34, 0.3, 0.32, { ...MASK, at: [0, 1.48, 0], bevel: 0.1, taper: [0.9, 0.9] });
  k.box(0.15, 0.12, 0.26, { ...MASK, at: [0, 1.41, 0.24], rot: [0.1, 0, 0], bevel: 0.045, taper: [0.7, 0.9] });
  k.ball(0.032, { ...BLACK, at: [0, 1.44, 0.375], seg: 8, rings: 6 });
  k.ball(0.04, { ...INK, glow: 3.2, at: [0, 1.6, 0.13], seg: 8, rings: 6 });
};
/** Abanico de cinco colas, con el pivote en la espalda. */
export const mirageTail: Draw = (k) => {
  for (let i = -2; i <= 2; i++) {
    k.group({ rot: [0, i * 0.46, 0] }, () => k.group({ rot: [-1.05 - Math.abs(i) * 0.14, 0, 0] }, () => {
      k.lathe([[0.02, 0], [0.07, 0.14], [0.135, 0.52], [0.11, 0.8], [0.02, 0.98]], 8, { ...SILK, flat: true });
      k.lathe([[0.125, 0.74], [0.085, 0.92], [0.0, 1.12]], 8, { color: HOLO, glow: 2, flat: true });
    }));
  }
};

// ---------------------------------------------------------------- Parásito

const LIME = ROBOTS.leech.color;
const TICK = { color: 0x5b6b3a, metal: 0.45, rough: 0.4 } as const;

export const leechHull: Draw = (k) => {
  k.ball(0.29, { ...TICK, at: [0, 0.25, -0.06], scale: [1, 0.6, 1.16], seg: 14, rings: 9 });
  k.ball(0.2, { color: LIME, glow: 2.8, at: [0, 0.33, -0.13], scale: [1, 0.72, 1.18], seg: 14, rings: 8 });
  k.mirrorX(() => k.limb([0.05, 0.47, -0.3], [0.05, 0.47, 0.06], 0.045, { ...BLACK, bevel: 0.01 }));
  k.box(0.22, 0.13, 0.18, { ...BLACK, at: [0, 0.2, 0.28], bevel: 0.045 });
  k.mirrorX(() => {
    k.ball(0.04, { color: LIME, glow: 4.4, at: [0.065, 0.25, 0.35], seg: 8, rings: 6 });
    k.limb([0.07, 0.17, 0.34], [0.14, 0.13, 0.48], 0.05, { ...STEEL, bevel: 0.012, taper: 0.8 });
    k.limb([0.14, 0.13, 0.48], [0.03, 0.11, 0.57], 0.04, { ...STEEL, bevel: 0.01, taper: 0.3 });
    for (const [a, l] of [[0.75, 0.48], [1.5, 0.52], [2.25, 0.52]] as const) {
      k.group({ at: [0, 0.2, -0.02], rot: [0, a, 0] }, () => {
        k.limb([0, 0, 0.16], [0, 0.17, 0.34], 0.055, { ...TICK, bevel: 0.014 });
        k.limb([0, 0.17, 0.34], [0, -0.19, l], 0.04, { ...GUN, bevel: 0.01, taper: 0.4 });
      });
    }
  });
};

// ------------------------------------------------------------------- Vigía

const BEAM = ROBOTS.watcher.color;
const NAVY = { color: 0x35466e, metal: 0.5, rough: 0.36 } as const;

export const watcherHull: Draw = (k) => {
  k.lathe([[0, -0.2], [0.3, -0.2], [0.52, -0.06], [0.54, 0.05], [0.38, 0.17], [0.15, 0.23], [0, 0.23]], 14, { ...NAVY, flat: true });
  k.torus(0.53, 0.03, 28, 6, { color: BEAM, glow: 1.5, at: [0, 0, 0] });
  k.box(0.2, 0.05, 0.86, { ...SHELL, at: [0, 0.185, 0], bevel: 0.02 });
  // Sirena: rojo y azul.
  k.box(0.56, 0.06, 0.16, { ...BLACK, at: [0, 0.24, -0.02], bevel: 0.02 });
  k.box(0.22, 0.11, 0.13, { color: 0xff2436, glow: 3.6, at: [0.16, 0.3, -0.02], bevel: 0.035 });
  k.box(0.22, 0.11, 0.13, { color: 0x2f6bff, glow: 3.6, at: [-0.16, 0.3, -0.02], bevel: 0.035 });
  k.prism([[-0.3, 0], [0.14, 0], [-0.24, 0.34]], 0.05, { ...SHELL, at: [0, 0.14, -0.5], rot: [0, HALF_PI + Math.PI, 0] });
  k.mirrorX(() => {
    k.limb([0.4, 0.02, 0], [0.86, 0.06, 0], 0.15, { ...GUN, bevel: 0.04 });
    k.torus(0.36, 0.055, 24, 8, { ...SHELL, at: [1.12, 0.06, 0] });
    k.torus(0.36, 0.02, 24, 5, { color: BEAM, glow: 1.6, at: [1.12, 0.115, 0] });
    k.cyl(0.32, 0.32, 0.012, 20, { color: 0xa8d4ff, glow: 0.3, at: [1.12, 0.07, 0] });
    k.cyl(0.075, 0.06, 0.14, 10, { ...BLACK, at: [1.12, 0.07, 0] });
  });
};
/** Foco, con el eje a lo largo de Z. */
export const watcherLens: Draw = (k) => k.group({ rot: [HALF_PI, 0, 0] }, () => {
  k.cyl(0.16, 0.24, 0.26, 16, { ...BLACK, at: [0, 0.08, 0] });
  k.torus(0.225, 0.03, 22, 6, { ...STEEL, at: [0, 0.2, 0] });
  k.cyl(0.2, 0.2, 0.03, 18, { color: BEAM, glow: 5, at: [0, 0.205, 0] });
});
