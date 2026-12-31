import { PAL, ROBOTS } from '../../game/config';
import type { Kit } from '../Kit';

/*
 * Piezas de los enemigos de la estación orbital. Como en `cyber.ts`, cada
 * función dibuja una parte móvil con el pivote en el origen.
 */

type Draw = (k: Kit) => void;

const BLACK = { color: 0x14171e, metal: 0.45, rough: 0.55 } as const;
const STEEL = { color: 0x8a97ab, metal: 0.8, rough: 0.32 } as const;
const GUN = { color: 0x3a4353, metal: 0.76, rough: 0.4 } as const;
const HALF_PI = Math.PI / 2;

// ----------------------------------------------------------------- Divisor

const PINK = ROBOTS.splitter.color;

/** Un cubo de ocho bloques con la luz por dentro: por esas ranuras se parte. `lost` = bloques que ya le faltan. */
const cube = (lost: readonly number[]): Draw => (k) => {
  const s = 1.02;
  k.box(s * 0.8, s * 0.8, s * 0.8, { color: PINK, glow: 1.9, metal: 0, rough: 1, bevel: 0 });
  let i = 0;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        if (lost.includes(i++)) continue;
        const light = (x + y + z) % 4 === 1;
        k.box(s * 0.455, s * 0.455, s * 0.455, {
          color: light ? 0xd9c3dc : 0x8d6f9c, metal: 0.45, rough: 0.36, at: [x * s * 0.27, y * s * 0.27, z * s * 0.27], bevel: 0.075,
        });
      }
    }
  }
  // Un ojo en cada cara: siempre hay uno mirando.
  for (const rot of [[0, 0, 0], [HALF_PI, 0, 0], [Math.PI, 0, 0], [-HALF_PI, 0, 0], [0, 0, HALF_PI], [0, 0, -HALF_PI]] as const) {
    k.group({ rot }, () => {
      k.cyl(0.19, 0.19, 0.05, 14, { ...BLACK, at: [0, s * 0.5, 0] });
      k.cyl(0.115, 0.115, 0.03, 12, { color: PINK, glow: 4, at: [0, s * 0.53, 0] });
    });
  }
};
export const splitterHull: Draw = cube([]);
export const shardHull: Draw = (k) => k.group({ scale: 0.6 }, () => cube([1, 6])(k));

// --------------------------------------------------------------- Demoledor

const FIRE = ROBOTS.bomber.color;
const BRICK = { color: 0xab4c2e, metal: 0.42, rough: 0.4 } as const;
const DRUM = { color: 0x8c3322, metal: 0.5, rough: 0.4 } as const;

export const bomberTorso: Draw = (k) => {
  k.box(0.5, 0.24, 0.36, { ...BLACK, at: [0, 0.02, 0], bevel: 0.06 });
  k.box(0.86, 0.6, 0.6, { ...BRICK, at: [0, 0.4, 0], bevel: 0.16, taper: 1.08 });
  k.box(0.54, 0.36, 0.1, { ...GUN, at: [0, 0.38, 0.3], bevel: 0.04 });
  for (let i = 0; i < 3; i++) k.box(0.38 - i * 0.05, 0.05, 0.04, { color: FIRE, glow: 2.3, at: [0, 0.49 - i * 0.1, 0.355], bevel: 0.01 });
  // Casco de artificiero.
  k.cyl(0.18, 0.2, 0.12, 12, { ...BLACK, at: [0, 0.7, 0.02] });
  k.ball(0.27, { ...BRICK, at: [0, 0.86, 0.02], scale: [1.05, 0.92, 1.08], seg: 16, rings: 9 });
  k.torus(0.275, 0.035, 20, 5, { ...BLACK, at: [0, 0.83, 0.02] });
  k.box(0.36, 0.11, 0.1, { color: FIRE, glow: 4.2, at: [0, 0.85, 0.27], bevel: 0.03 });
  k.box(0.09, 0.07, 0.5, { color: PAL.yellow, metal: 0.2, rough: 0.5, at: [0, 1.09, 0], bevel: 0.02 });
  k.mirrorX(() => {
    k.box(0.34, 0.27, 0.48, { ...BRICK, at: [0.53, 0.62, 0], rot: [0, 0, -0.2], bevel: 0.08 });
    k.box(0.35, 0.05, 0.16, { color: PAL.yellow, metal: 0.2, rough: 0.5, at: [0.545, 0.745, 0], rot: [0, 0, -0.2], bevel: 0.015 });
    // Bidones de repuesto a la espalda.
    k.cyl(0.16, 0.16, 0.5, 12, { ...DRUM, at: [0.2, 0.42, -0.42] });
    k.torus(0.162, 0.026, 16, 5, { color: FIRE, glow: 1.9, at: [0.2, 0.5, -0.42] });
    k.cyl(0.05, 0.05, 0.05, 8, { color: 0xffb060, glow: 3.4, at: [0.2, 0.69, -0.42] });
  });
  // El brazo libre, por delante para guardar el equilibrio.
  k.limb([-0.54, 0.52, 0], [-0.64, 0.22, 0.14], 0.17, { ...GUN, bevel: 0.04 });
  k.limb([-0.64, 0.22, 0.14], [-0.5, 0.14, 0.48], 0.16, { ...BRICK, bevel: 0.04 });
  k.box(0.18, 0.15, 0.18, { ...BLACK, at: [-0.47, 0.14, 0.54], bevel: 0.04 });
};
/** Brazo lanzador, colgando del hombro. */
export const bomberArm: Draw = (k) => {
  k.ball(0.14, { ...BLACK, seg: 10, rings: 7 });
  k.limb([0, 0, 0], [0.04, -0.34, 0.02], 0.17, { ...GUN, bevel: 0.04 });
  k.limb([0.04, -0.34, 0.02], [0, -0.66, 0.08], 0.16, { ...BRICK, bevel: 0.04 });
  k.box(0.26, 0.1, 0.24, { ...BLACK, at: [0, -0.72, 0.09], bevel: 0.03 });
};
/** La carga que lleva en la mano, algo menor que la que cae. */
export const bomberLoad: Draw = (k) => k.group({ at: [0, -0.92, 0.09], rot: [Math.PI, 0, 0], scale: 0.86 }, () => {
  k.lathe([[0.2, -0.16], [0.34, -0.1], [0.36, 0.14], [0.24, 0.28], [0, 0.3]], 10, { ...DRUM, flat: true });
  k.torus(0.355, 0.045, 20, 6, { color: FIRE, glow: 2.4, at: [0, 0.04, 0] });
  k.radial(5, () => k.box(0.12, 0.34, 0.09, { ...BLACK, at: [0, 0.04, 0.36], bevel: 0.025 }));
  k.ball(0.085, { color: 0xffb060, glow: 4.5, at: [0, 0.38, 0], seg: 10, rings: 6 });
});
export const bomberLeg: Draw = (k) => {
  k.limb([0, 0, 0], [0.03, -0.3, 0.05], 0.23, { ...GUN, bevel: 0.06 });
  k.box(0.25, 0.26, 0.14, { ...BRICK, at: [0.03, -0.24, 0.13], bevel: 0.05 });
  k.limb([0.03, -0.3, 0.05], [0.03, -0.56, 0], 0.18, { ...BLACK, bevel: 0.05 });
  k.box(0.28, 0.15, 0.44, { ...BLACK, at: [0.03, -0.6, 0.06], bevel: 0.05 });
  k.box(0.29, 0.05, 0.12, { color: PAL.yellow, metal: 0.2, rough: 0.5, at: [0.03, -0.56, 0.22], bevel: 0.015 });
};

// ----------------------------------------------------------------- Taladro

const AMBER = ROBOTS.drill.color;
const OCHRE = { color: 0xbb8230, metal: 0.42, rough: 0.4 } as const;

export const drillHull: Draw = (k) => {
  k.box(0.8, 0.5, 1.08, { ...OCHRE, at: [0, 0.52, -0.12], bevel: 0.16, taper: [0.78, 0.9] });
  k.cyl(0.4, 0.45, 0.24, 18, { ...BLACK, at: [0, 0.5, 0.48], rot: [HALF_PI, 0, 0] });
  k.torus(0.41, 0.04, 24, 6, { color: AMBER, glow: 2.2, at: [0, 0.5, 0.58], rot: [HALF_PI, 0, 0] });
  // Aleta: lo único que asoma cuando va enterrado.
  k.prism([[-0.4, 0], [0.5, 0], [0.56, 0.62], [0.36, 0.7]], 0.1, { ...STEEL, at: [0, 0.68, -0.06], rot: [0, HALF_PI, 0] });
  k.prism([[-0.34, 0.06], [-0.24, 0.06], [0.42, 0.74], [0.32, 0.76]], 0.13, { color: AMBER, glow: 3, metal: 0, at: [0, 0.68, -0.06], rot: [0, HALF_PI, 0] });
  k.mirrorX(() => {
    k.box(0.28, 0.46, 1.24, { ...BLACK, at: [0.5, 0.25, -0.08], bevel: 0.13 });
    for (let i = 0; i < 3; i++) k.cyl(0.13, 0.13, 0.05, 12, { ...STEEL, at: [0.645, 0.24, -0.46 + i * 0.38], rot: [0, 0, HALF_PI] });
    k.box(0.05, 0.05, 0.9, { color: AMBER, glow: 1.4, at: [0.64, 0.46, -0.08], bevel: 0.012 });
    k.box(0.13, 0.09, 0.07, { color: AMBER, glow: 4.4, at: [0.22, 0.72, 0.36], rot: [-0.2, 0.3, 0], bevel: 0.02 });
    k.cyl(0.07, 0.07, 0.42, 10, { ...GUN, at: [0.27, 0.6, -0.72], rot: [-0.7, 0, 0] });
  });
};
/** La broca, con el eje a lo largo de Z. */
export const drillCone: Draw = (k) => k.group({ rot: [HALF_PI, 0, 0] }, () => {
  k.lathe([[0.38, 0], [0.37, 0.12], [0.03, 0.88], [0, 0.88]], 9, { ...STEEL, flat: true });
  for (let i = 0; i < 5; i++) {
    const r = 0.375 - i * 0.075;
    k.torus(r, 0.05 - i * 0.005, 16, 5, { ...(i % 2 ? { color: AMBER, glow: 1.7 } : GUN), at: [0, 0.1 + i * 0.155, 0], rot: [0.32, i * 1.1, 0] });
  }
});

// ------------------------------------------------------------------- Tesla

const VOLT = ROBOTS.tesla.color;
const BRASS = { color: 0xc0a04a, metal: 0.6, rough: 0.32 } as const;

export const teslaHull: Draw = (k) => {
  k.lathe([[0.1, 0.02], [0.3, 0.06], [0.43, 0.2], [0.34, 0.34], [0.18, 0.42]], 12, { ...GUN, flat: true });
  k.torus(0.41, 0.032, 24, 6, { color: VOLT, glow: 1.7, at: [0, 0.2, 0] });
  k.radial(3, () => {
    k.limb([0, 0.24, 0.3], [0, 0.02, 0.58], 0.11, { ...BRASS, bevel: 0.03, taper: 0.6 });
    k.ball(0.06, { color: VOLT, glow: 2.4, at: [0, 0.02, 0.59], seg: 8, rings: 6 });
  });
  k.cyl(0.12, 0.17, 1.05, 12, { ...BLACK, at: [0, 0.92, 0] });
  for (let i = 0; i < 7; i++) k.torus(0.168 - i * 0.006, 0.036, 16, 5, { ...BRASS, color: i % 2 ? 0xc0a04a : 0x7d6a34, at: [0, 0.52 + i * 0.12, 0] });
  // Un solo ojo, que mira a su pareja.
  k.box(0.24, 0.22, 0.16, { ...BLACK, at: [0, 0.98, 0.17], bevel: 0.05 });
  k.ball(0.08, { color: VOLT, glow: 4.2, at: [0, 0.98, 0.26], seg: 10, rings: 7 });
  // Electrodo.
  k.torus(0.31, 0.09, 26, 8, { ...STEEL, at: [0, 1.5, 0] });
  k.torus(0.31, 0.032, 26, 6, { color: VOLT, glow: 1.9, at: [0, 1.59, 0] });
  k.ball(0.18, { color: VOLT, glow: 2.6, at: [0, 1.66, 0], seg: 16, rings: 10 });
  k.cyl(0.022, 0.004, 0.24, 6, { ...STEEL, at: [0, 1.92, 0] });
};
export const teslaRing: Draw = (k) => {
  k.torus(0.37, 0.022, 26, 5, { color: VOLT, glow: 1.5 });
  k.radial(4, () => {
    k.box(0.12, 0.28, 0.07, { ...BRASS, at: [0, 0, 0.37], bevel: 0.025 });
    k.box(0.04, 0.2, 0.03, { color: VOLT, glow: 2.4, at: [0, 0, 0.41], bevel: 0.008 });
  });
};

// ------------------------------------------------------------------- Égida

const WARD = ROBOTS.aegis.color;
const COBALT = { color: 0x4a6cb4, metal: 0.48, rough: 0.34 } as const;
const PALE = { color: 0xd2deef, metal: 0.25, rough: 0.34 } as const;

export const aegisTorso: Draw = (k) => {
  k.box(0.6, 0.26, 0.5, { ...BLACK, at: [0, 0.02, 0], bevel: 0.08 });
  k.lathe([[0.34, 0.1], [0.62, 0.2], [0.66, 0.42], [0.5, 0.62], [0.2, 0.7], [0, 0.7]], 6, { ...COBALT, flat: true });
  k.radial(6, () => k.box(0.36, 0.15, 0.08, { ...PALE, at: [0, 0.32, 0.56], rot: [-0.12, 0, 0], bevel: 0.03 }), Math.PI / 6);
  // Proyector de la cúpula.
  k.cyl(0.27, 0.31, 0.12, 6, { ...BLACK, at: [0, 0.72, 0] });
  k.ball(0.21, { color: WARD, glow: 2.8, at: [0, 0.79, 0], seg: 14, rings: 8, scale: [1, 0.72, 1] });
  k.box(0.5, 0.16, 0.12, { ...BLACK, at: [0, 0.47, 0.57], bevel: 0.04 });
  k.box(0.4, 0.07, 0.06, { color: WARD, glow: 4.4, at: [0, 0.48, 0.63], bevel: 0.02 });
  // Escudos en los antebrazos.
  k.mirrorX(() => {
    k.limb([0.5, 0.42, 0], [0.76, 0.24, 0.12], 0.17, { ...GUN, bevel: 0.04 });
    k.box(0.11, 0.62, 0.56, { ...PALE, at: [0.84, 0.18, 0.14], rot: [0, 0, 0.12], bevel: 0.045 });
    k.box(0.05, 0.42, 0.09, { color: WARD, glow: 2, at: [0.905, 0.19, 0.14], rot: [0, 0, 0.12], bevel: 0.015 });
  });
};
export const aegisRing: Draw = (k) => {
  k.torus(0.62, 0.05, 6, 6, { ...PALE });
  k.radial(6, () => {
    k.box(0.2, 0.09, 0.18, { ...COBALT, at: [0, 0, 0.62], bevel: 0.03 });
    k.box(0.1, 0.03, 0.12, { color: WARD, glow: 2.8, at: [0, 0.055, 0.62], bevel: 0.01 });
  });
};
export const aegisLeg: Draw = (k) => {
  k.limb([0, 0, 0], [0.05, -0.28, 0.06], 0.25, { ...COBALT, bevel: 0.06 });
  k.limb([0.05, -0.28, 0.06], [0.05, -0.5, 0], 0.2, { ...GUN, bevel: 0.05 });
  k.box(0.34, 0.16, 0.5, { ...BLACK, at: [0.05, -0.53, 0.06], bevel: 0.06 });
  k.box(0.2, 0.05, 0.1, { color: WARD, glow: 1.5, at: [0.05, -0.47, 0.27], bevel: 0.015 });
};

// -------------------------------------------------------------------- Imán

const LURE = ROBOTS.magnet.color;
const PLUM = { color: 0x6247c4, metal: 0.45, rough: 0.32 } as const;
const COPPER = { color: 0xd98f45, metal: 0.65, rough: 0.3 } as const;

export const magnetTorso: Draw = (k) => {
  k.cyl(0.38, 0.44, 0.3, 14, { ...BLACK, at: [0, 0.02, 0] });
  k.box(0.78, 0.42, 0.66, { ...GUN, at: [0, 0.27, -0.06], bevel: 0.13 });
  k.box(0.34, 0.22, 0.26, { ...BLACK, at: [0, 0.32, 0.36], bevel: 0.06 });
  k.box(0.26, 0.075, 0.05, { color: LURE, glow: 4.6, at: [0, 0.34, 0.5], bevel: 0.018 });
  // Una herradura enorme, tumbada, con los polos hacia delante.
  k.group({ at: [0, 0.74, 0] }, () => {
    for (let i = 0; i < 7; i++) {
      k.group({ rot: [0, HALF_PI + (i / 6) * Math.PI, 0] }, () => k.box(0.34, 0.42, 0.38, { ...PLUM, at: [0, 0, 0.56], bevel: 0.075 }));
    }
    k.mirrorX(() => {
      k.box(0.38, 0.42, 0.46, { ...PLUM, at: [0.56, 0, 0.24], bevel: 0.075 });
      k.box(0.4, 0.44, 0.22, { color: 0xf6f3ff, metal: 0.15, rough: 0.28, at: [0.56, 0, 0.56], bevel: 0.055 });
      k.box(0.28, 0.3, 0.05, { color: LURE, glow: 3.4, at: [0.56, 0, 0.68], bevel: 0.02 });
      for (let j = 0; j < 3; j++) k.box(0.44, 0.48, 0.05, { ...COPPER, at: [0.56, 0, 0.08 + j * 0.11], bevel: 0.018 });
    });
    k.cyl(0.24, 0.28, 0.2, 12, { ...BLACK, at: [0, -0.1, -0.04] });
    k.ball(0.22, { color: LURE, glow: 2.6, at: [0, 0.06, -0.04], seg: 16, rings: 10 });
  });
};
export const magnetLeg: Draw = (k) => {
  k.limb([0, 0, 0], [0.06, -0.32, 0.06], 0.29, { ...GUN, bevel: 0.07 });
  k.box(0.32, 0.3, 0.18, { ...PLUM, at: [0.06, -0.26, 0.16], bevel: 0.06 });
  k.limb([0.06, -0.32, 0.06], [0.06, -0.58, 0], 0.23, { ...BLACK, bevel: 0.05 });
  k.box(0.42, 0.18, 0.6, { ...BLACK, at: [0.06, -0.62, 0.06], bevel: 0.07 });
  k.box(0.43, 0.05, 0.12, { ...COPPER, at: [0.06, -0.57, 0.28], bevel: 0.015 });
};

// --------------------------------------------------------------- LEVIATÁN

const ACID = ROBOTS.leviathan.color;
const SCALE = { color: 0x5d7a3c, metal: 0.42, rough: 0.36 } as const;
const HIDE = { color: 0x1c241f, metal: 0.55, rough: 0.45 } as const;
const FANG = { color: 0xf4f7e8, metal: 0.15, rough: 0.28 } as const;

export const leviathanHead: Draw = (k) => {
  k.ball(0.46, { ...HIDE, at: [0, 0, -0.95], seg: 14, rings: 9 });
  k.box(1.56, 0.66, 1.3, { ...SCALE, at: [0, 0.12, -0.25], bevel: 0.2, taper: [0.7, 0.86] });
  k.box(1.14, 0.46, 1.12, { ...SCALE, at: [0, 0.07, 0.76], bevel: 0.16, taper: [0.62, 0.8] });
  k.box(1.02, 0.14, 1.0, { ...HIDE, at: [0, -0.18, 0.78], bevel: 0.05 });
  // Cresta: marca el rumbo vista desde arriba.
  for (let i = 0; i < 5; i++) {
    const s = 1 - Math.abs(i - 1.8) * 0.16;
    k.prism([[-0.16 * s, 0], [0.2 * s, 0], [0.26 * s, 0.44 * s]], 0.09, { color: ACID, glow: 1.8, metal: 0, at: [0, 0.36 - i * 0.012, 0.62 - i * 0.36], rot: [0, HALF_PI, 0] });
    k.box(0.4 * s, 0.1, 0.3, { ...HIDE, at: [0, 0.4 - i * 0.012, 0.62 - i * 0.36], bevel: 0.03 });
  }
  k.mirrorX(() => {
    k.box(0.36, 0.13, 0.22, { color: ACID, glow: 4.8, at: [0.45, 0.27, 0.74], rot: [0.12, 0.55, -0.32], bevel: 0.035 });
    k.ball(0.075, { color: ACID, glow: 3.8, at: [0.66, 0.16, 0.36], seg: 10, rings: 6 });
    k.box(0.46, 0.12, 0.5, { ...HIDE, at: [0.46, 0.37, 0.6], rot: [0.05, 0.5, -0.32], bevel: 0.04 });
    k.limb([0.52, 0.36, -0.3], [0.94, 0.62, -1.0], 0.23, { ...HIDE, bevel: 0.06, taper: 0.65 });
    k.limb([0.94, 0.62, -1.0], [0.9, 1.0, -1.5], 0.14, { ...STEEL, bevel: 0.03, taper: 0.12 });
    for (let i = 0; i < 3; i++) k.box(0.06, 0.3, 0.1, { color: ACID, glow: 2, at: [0.755, 0.08, -0.6 + i * 0.22], bevel: 0.015 });
    k.cyl(0.075, 0.006, 0.42, 7, { ...FANG, at: [0.36, -0.38, 1.18], rot: [Math.PI + 0.18, 0, 0], bevel: 0.002 });
    for (let i = 0; i < 3; i++) k.cyl(0.045, 0.005, 0.22, 6, { ...FANG, at: [0.47, -0.31, 0.92 - i * 0.24], rot: [Math.PI, 0, 0], bevel: 0.002 });
    k.cyl(0.05, 0.05, 0.05, 8, { color: 0x05070a, metal: 0, rough: 1, at: [0.17, 0.14, 1.3], rot: [HALF_PI, 0, 0] });
  });
};
/** Mandíbula, con la bisagra en el origen. */
export const leviathanJaw: Draw = (k) => {
  k.box(0.94, 0.2, 1.28, { ...HIDE, at: [0, -0.1, 0.62], bevel: 0.08, taper: [0.84, 0.92] });
  k.box(0.98, 0.1, 0.4, { ...SCALE, at: [0, -0.16, 1.0], bevel: 0.04 });
  k.box(0.46, 0.08, 0.92, { color: ACID, glow: 2.8, metal: 0, at: [0, 0.02, 0.56], bevel: 0.03 });
  k.mirrorX(() => {
    for (let i = 0; i < 3; i++) k.cyl(0.05, 0.005, 0.26, 6, { ...FANG, at: [0.38, 0.08, 1.12 - i * 0.26], bevel: 0.002 });
  });
};
/** Ala de la gola, plegada hacia atrás desde el cuello. */
export const leviathanHood: Draw = (k) => {
  k.prism([[-0.12, 0.1], [0.3, 0.1], [0.62, -0.72], [0.36, -1.22], [0.02, -1.0]], 0.1, { ...SCALE, rot: [HALF_PI, 0, 0] });
  for (let i = 0; i < 3; i++) {
    k.limb([0.04 + i * 0.05, 0.06, -0.1], [0.16 + i * 0.16, 0.06, -0.94 + i * 0.12], 0.07, { color: ACID, glow: 2, bevel: 0.012, taper: 0.5 });
  }
};

export const vertebraHull: Draw = (k) => {
  k.group({ rot: [HALF_PI, 0, 0] }, () => {
    k.lathe([[0.26, -0.66], [0.46, -0.58], [0.74, -0.32], [0.79, 0], [0.74, 0.32], [0.46, 0.58], [0.26, 0.66]], 10, { ...SCALE, flat: true });
    for (const y of [-0.52, 0.52]) k.torus(0.54, 0.05, 20, 6, { color: ACID, glow: 1.6, at: [0, y, 0] });
  });
  k.box(0.9, 0.18, 0.66, { ...HIDE, at: [0, 0.66, 0], bevel: 0.06, taper: [0.8, 0.8] });
  // Respiradero: por aquí dispara.
  k.cyl(0.27, 0.33, 0.2, 10, { ...GUN, at: [0, 0.82, 0] });
  k.torus(0.24, 0.035, 18, 6, { ...STEEL, at: [0, 0.92, 0] });
  k.cyl(0.19, 0.19, 0.04, 12, { color: ACID, glow: 3.2, at: [0, 0.92, 0] });
  k.mirrorX(() => {
    k.box(0.16, 0.5, 0.74, { ...HIDE, at: [0.74, 0.04, 0], rot: [0, 0, 0.16], bevel: 0.05 });
    k.box(0.05, 0.08, 0.5, { color: ACID, glow: 1.8, at: [0.83, 0.1, 0], rot: [0, 0, 0.16], bevel: 0.015 });
    k.limb([0.78, -0.12, 0.1], [1.12, -0.36, -0.22], 0.17, { ...HIDE, bevel: 0.04, taper: 0.7 });
    k.limb([1.12, -0.36, -0.22], [1.2, -0.58, -0.62], 0.11, { ...STEEL, bevel: 0.025, taper: 0.15 });
  });
};
export const stingerHull: Draw = (k) => {
  k.group({ rot: [HALF_PI, 0, 0] }, () => {
    k.lathe([[0.1, -0.7], [0.3, -0.4], [0.52, 0.1], [0.5, 0.4], [0.26, 0.6]], 9, { ...SCALE, flat: true });
    k.torus(0.46, 0.045, 18, 6, { color: ACID, glow: 1.7, at: [0, 0.36, 0] });
    k.torus(0.34, 0.035, 16, 6, { color: ACID, glow: 1.4, at: [0, -0.28, 0] });
  });
  k.ball(0.17, { color: ACID, glow: 3, at: [0, 0.05, -0.74], seg: 12, rings: 8 });
  k.radial(3, () => {
    k.limb([0, 0.08, 0], [0, 0.34, 0], 0.12, { ...HIDE, bevel: 0.03 });
  });
  // Tridente.
  k.limb([0, 0.05, -0.6], [0, 0.16, -1.62], 0.16, { ...STEEL, bevel: 0.03, taper: 0.1 });
  k.mirrorX(() => {
    k.limb([0.14, 0.04, -0.4], [0.5, 0.06, -0.86], 0.14, { ...HIDE, bevel: 0.03 });
    k.limb([0.5, 0.06, -0.86], [0.42, 0.08, -1.42], 0.11, { ...STEEL, bevel: 0.02, taper: 0.12 });
  });
};
