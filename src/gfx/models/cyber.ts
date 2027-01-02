import { PAL, ROBOTS } from '../../game/config';
import type { Kit } from '../Kit';

/*
 * Piezas de los enemigos cibernéticos. Cada función dibuja una parte móvil con
 * el pivote en el origen; `robots.ts` las monta y las anima cada clase.
 */

type Draw = (k: Kit) => void;

const BLACK = { color: 0x14171e, metal: 0.45, rough: 0.55 } as const;
const STEEL = { color: 0x7b8aa0, metal: 0.8, rough: 0.34 } as const;
const GUN = { color: 0x353e4d, metal: 0.78, rough: 0.4 } as const;

// ------------------------------------------------------------- Cibersabueso

const ICE = ROBOTS.hound.color;
const FUR = { color: 0x93a6bd, metal: 0.62, rough: 0.36 } as const;

export const houndHull: Draw = (k) => {
  k.box(0.46, 0.38, 0.56, { ...FUR, at: [0, 0.05, 0.22], bevel: 0.12, taper: [0.72, 0.9] });
  k.box(0.27, 0.24, 0.52, { ...BLACK, at: [0, 0.03, -0.18], bevel: 0.07 });
  k.box(0.38, 0.32, 0.36, { ...FUR, at: [0, 0.05, -0.44], bevel: 0.1, taper: 0.8 });
  // Lomo de vértebras luminosas: desde arriba se ve hacia dónde mira.
  for (let i = 0; i < 6; i++) {
    const s = 1 - Math.abs(i - 1.6) * 0.13;
    k.prism([[-0.07 * s, 0], [0.07 * s, 0], [-0.03 * s, 0.17 * s]], 0.05, { color: ICE, glow: 1.5, metal: 0, at: [0, 0.2, 0.42 - i * 0.18], rot: [0, Math.PI / 2, 0] });
    k.box(0.16 * s, 0.05, 0.1, { ...GUN, at: [0, 0.21, 0.42 - i * 0.18], bevel: 0.015 });
  }
  k.mirrorX(() => {
    k.cyl(0.14, 0.14, 0.12, 14, { ...GUN, at: [0.25, 0.04, 0.27], rot: [0, 0, Math.PI / 2] });
    k.torus(0.1, 0.02, 16, 6, { color: ICE, glow: 2, at: [0.315, 0.04, 0.27], rot: [0, 0, Math.PI / 2] });
    k.box(0.03, 0.05, 0.42, { color: ICE, glow: 1.1, at: [0.15, 0.09, -0.18], bevel: 0.008 });
  });
  // Cuello, cráneo y mandíbula.
  k.limb([0, 0.12, 0.42], [0, 0.3, 0.64], 0.22, { ...BLACK, bevel: 0.06 });
  k.box(0.3, 0.21, 0.36, { ...FUR, at: [0, 0.37, 0.76], bevel: 0.07, taper: [0.74, 0.86] });
  k.box(0.18, 0.12, 0.3, { ...FUR, at: [0, 0.33, 1.02], bevel: 0.035, taper: [0.7, 0.9] });
  k.box(0.15, 0.05, 0.28, { ...BLACK, at: [0, 0.225, 0.98], rot: [0.2, 0, 0], bevel: 0.015 });
  k.mirrorX(() => {
    k.box(0.11, 0.045, 0.1, { color: ICE, glow: 4.2, at: [0.105, 0.42, 0.9], rot: [0.2, 0.45, -0.25], bevel: 0.012 });
    for (let i = 0; i < 3; i++) k.cyl(0.018, 0.002, 0.07, 5, { color: 0xffffff, metal: 0.2, at: [0.06, 0.255, 0.96 + i * 0.07], rot: [Math.PI, 0, 0], bevel: 0.001 });
    k.prism([[-0.05, 0], [0.06, 0], [-0.03, 0.32]], 0.05, { ...FUR, at: [0.1, 0.44, 0.68], rot: [-0.55, 0.2, -0.16] });
    k.box(0.02, 0.2, 0.03, { color: ICE, glow: 1.6, at: [0.105, 0.57, 0.615], rot: [-0.55, 0.2, -0.16], bevel: 0.004 });
  });
};
export const houndFront: Draw = (k) => k.mirrorX(() => {
  k.limb([0.25, 0.02, 0], [0.29, -0.3, -0.09], 0.15, { ...FUR, bevel: 0.04, taper: 0.8 });
  k.ball(0.07, { ...BLACK, at: [0.29, -0.3, -0.09], seg: 8, rings: 6 });
  k.limb([0.29, -0.3, -0.09], [0.28, -0.58, 0.05], 0.09, { ...GUN, bevel: 0.02 });
  k.box(0.15, 0.08, 0.24, { ...BLACK, at: [0.28, -0.585, 0.1], bevel: 0.025 });
});
export const houndRear: Draw = (k) => k.mirrorX(() => {
  k.limb([0.2, 0.02, 0], [0.27, -0.24, 0.16], 0.18, { ...FUR, bevel: 0.05, taper: 0.75 });
  k.limb([0.27, -0.24, 0.16], [0.27, -0.42, -0.14], 0.1, { ...GUN, bevel: 0.025 });
  k.limb([0.27, -0.42, -0.14], [0.27, -0.6, 0], 0.07, { ...STEEL, bevel: 0.02 });
  k.box(0.14, 0.07, 0.2, { ...BLACK, at: [0.27, -0.59, 0.05], bevel: 0.02 });
});
export const houndTail: Draw = (k) => {
  k.limb([0, 0, 0], [0, 0.08, -0.32], 0.08, { ...GUN, bevel: 0.02, taper: 0.8 });
  k.limb([0, 0.08, -0.32], [0, 0.3, -0.54], 0.06, { ...GUN, bevel: 0.015, taper: 0.5 });
  k.ball(0.045, { color: ICE, glow: 3, at: [0, 0.31, -0.55], seg: 8, rings: 6 });
};

// ----------------------------------------------------------- Araña minadora

const VIOLET = ROBOTS.spider.color;
const CHITIN = { color: 0x6a55a0, metal: 0.55, rough: 0.34 } as const;
const HIP = 0.56;

export const spiderHull: Draw = (k) => k.group({ at: [0, HIP, 0] }, () => {
  k.ball(0.42, { ...CHITIN, at: [0, 0.13, -0.42], scale: [1, 0.78, 1.12], seg: 18, rings: 10 });
  k.ball(0.3, { color: 0x3c3160, metal: 0.6, rough: 0.4, at: [0, 0.01, 0.12], scale: [1.1, 0.72, 1.05], seg: 16, rings: 8 });
  // Sacos de minas a punto de salir.
  for (const [x, z, r] of [[0, -0.42, 0.13], [0.2, -0.3, 0.09], [-0.2, -0.3, 0.09], [0.17, -0.6, 0.08], [-0.17, -0.6, 0.08]] as const) {
    k.ball(r, { color: VIOLET, glow: 2.4, at: [x, 0.4 - (x * x + (z + 0.42) ** 2) * 1.2, z], seg: 10, rings: 6 });
  }
  k.torus(0.4, 0.035, 24, 6, { ...BLACK, at: [0, 0.12, -0.42], scale: [1, 1, 1.1] });
  // Mortero dorsal.
  k.group({ at: [0, 0.24, 0.04], rot: [0.62, 0, 0] }, () => {
    k.cyl(0.13, 0.11, 0.34, 12, { ...GUN, at: [0, 0.12, 0] });
    k.torus(0.115, 0.024, 16, 6, { color: VIOLET, glow: 2.8, at: [0, 0.29, 0] });
    k.cyl(0.085, 0.085, 0.02, 12, { color: 0x030208, metal: 0, rough: 1, at: [0, 0.285, 0] });
  });
  k.box(0.34, 0.2, 0.22, { ...BLACK, at: [0, -0.03, 0.4], bevel: 0.06 });
  k.mirrorX(() => {
    k.ball(0.075, { color: VIOLET, glow: 4, at: [0.085, 0.03, 0.5], seg: 10, rings: 6 });
    k.ball(0.04, { color: VIOLET, glow: 3, at: [0.165, 0.055, 0.455], seg: 8, rings: 5 });
    k.ball(0.03, { color: VIOLET, glow: 3, at: [0.05, 0.11, 0.46], seg: 8, rings: 5 });
    k.limb([0.1, -0.1, 0.48], [0.13, -0.24, 0.66], 0.07, { ...STEEL, bevel: 0.015, taper: 0.6 });
    k.limb([0.13, -0.24, 0.66], [0.05, -0.36, 0.7], 0.045, { ...STEEL, bevel: 0.01, taper: 0.3 });
  });
});
const spiderLegs = (angles: readonly number[]): Draw => (k) => k.group({ at: [0, HIP, 0] }, () => {
  for (const a of angles) {
    k.group({ rot: [0, a, 0] }, () => {
      k.limb([0, 0, 0.2], [0, 0.36, 0.62], 0.115, { ...CHITIN, bevel: 0.03 });
      k.ball(0.075, { color: VIOLET, glow: 1.4, at: [0, 0.36, 0.63], seg: 8, rings: 6 });
      k.limb([0, 0.36, 0.63], [0, -0.16, 0.92], 0.095, { ...GUN, bevel: 0.025, taper: 0.75 });
      k.limb([0, -0.16, 0.92], [0, -HIP, 0.98], 0.06, { ...STEEL, bevel: 0.015, taper: 0.35 });
    });
  }
});
export const spiderLegsA = spiderLegs([0.62, -1.24, 1.92, -2.52]);
export const spiderLegsB = spiderLegs([-0.62, 1.24, -1.92, 2.52]);

// --------------------------------------------------------- Cíborg de asalto

const BLOOD = ROBOTS.cyborg.color;
const PLATE = { color: 0x9c3850, metal: 0.5, rough: 0.38 } as const;
const BONE = { color: 0xe4dcd4, metal: 0.25, rough: 0.42 } as const;
const MESH = { color: 0x221a24, metal: 0.5, rough: 0.55 } as const;

export const cyborgTorso: Draw = (k) => {
  k.box(0.36, 0.2, 0.27, { ...MESH, at: [0, 0, 0], bevel: 0.05 });
  k.box(0.28, 0.22, 0.2, { ...BLACK, at: [0, 0.17, 0], bevel: 0.04 });
  k.box(0.56, 0.4, 0.38, { ...PLATE, at: [0, 0.43, 0], bevel: 0.1, taper: [1.12, 0.92] });
  k.box(0.2, 0.26, 0.06, { ...BLACK, at: [0, 0.42, 0.18], bevel: 0.02 });
  for (let i = -1; i <= 1; i++) k.box(0.13 - Math.abs(i) * 0.03, 0.035, 0.03, { color: BLOOD, glow: 2.4, at: [0, 0.42 + i * 0.07, 0.215], bevel: 0.006 });
  // Máscara de hueso con una rendija: la cara que delata al cíborg.
  k.cyl(0.08, 0.09, 0.1, 10, { ...BLACK, at: [0, 0.67, 0] });
  k.ball(0.18, { ...MESH, at: [0, 0.83, -0.02], seg: 14, rings: 9 });
  k.box(0.27, 0.27, 0.14, { ...BONE, at: [0, 0.82, 0.1], bevel: 0.06, taper: [1.12, 1] });
  k.box(0.25, 0.05, 0.06, { color: BLOOD, glow: 4.4, at: [0, 0.855, 0.155], bevel: 0.012 });
  k.box(0.04, 0.09, 0.05, { ...BLACK, at: [0, 0.755, 0.155], bevel: 0.01 });
  k.box(0.05, 0.11, 0.32, { ...PLATE, at: [0, 1.01, -0.05], bevel: 0.02, rot: [-0.12, 0, 0] });
  k.mirrorX(() => {
    k.box(0.3, 0.2, 0.36, { ...PLATE, at: [0.41, 0.58, 0], bevel: 0.07, rot: [0, 0, -0.28] });
    k.box(0.05, 0.03, 0.26, { color: BLOOD, glow: 1.8, at: [0.44, 0.685, 0], bevel: 0.008, rot: [0, 0, -0.28] });
    // Faldones del abrigo.
    k.prism([[-0.02, 0], [0.24, 0], [0.3, -0.62], [0.06, -0.56]], 0.035, { ...MESH, at: [0.02, 0.06, -0.17], rot: [0.26, 0, 0] });
    k.box(0.015, 0.5, 0.03, { color: BLOOD, glow: 0.9, at: [0.285, -0.22, -0.24], rot: [0.26, 0, 0.1], bevel: 0.004 });
  });
  // Espina dorsal con células de energía.
  k.box(0.2, 0.44, 0.12, { ...GUN, at: [0, 0.42, -0.23], bevel: 0.03 });
  for (let i = 0; i < 3; i++) k.cyl(0.045, 0.045, 0.14, 10, { color: BLOOD, glow: 2, at: [0, 0.29 + i * 0.13, -0.29], rot: [0, 0, Math.PI / 2] });
  // Brazo-fusil y mano de apoyo.
  k.limb([0.44, 0.5, 0], [0.4, 0.24, 0.1], 0.13, { ...MESH, bevel: 0.03 });
  k.limb([0.4, 0.24, 0.1], [0.22, 0.2, 0.34], 0.12, { ...PLATE, bevel: 0.03 });
  k.limb([-0.44, 0.5, 0], [-0.36, 0.24, 0.14], 0.13, { ...MESH, bevel: 0.03 });
  k.limb([-0.36, 0.24, 0.14], [0.1, 0.2, 0.56], 0.1, { ...PLATE, bevel: 0.03 });
  k.group({ at: [0.2, 0.22, 0.42] }, () => {
    k.box(0.13, 0.18, 0.5, { ...GUN, bevel: 0.03 });
    k.box(0.09, 0.09, 0.44, { ...BLACK, at: [0, 0.02, 0.42], bevel: 0.02 });
    k.box(0.05, 0.05, 0.4, { color: BLOOD, glow: 1.7, at: [0, 0.08, 0.2], bevel: 0.01 });
    k.cyl(0.055, 0.055, 0.08, 10, { ...STEEL, at: [0, 0.02, 0.67], rot: [Math.PI / 2, 0, 0] });
    k.box(0.05, 0.16, 0.12, { ...BLACK, at: [0, -0.14, 0.05], bevel: 0.015, rot: [0.2, 0, 0] });
  });
};
export const cyborgLeg: Draw = (k) => {
  k.limb([0, 0, 0], [0.03, -0.42, 0.06], 0.18, { ...MESH, bevel: 0.05, taper: 0.8 });
  k.box(0.17, 0.26, 0.1, { ...PLATE, at: [0.02, -0.2, 0.11], bevel: 0.03, rot: [-0.12, 0, 0] });
  k.box(0.13, 0.12, 0.1, { ...BONE, at: [0.03, -0.43, 0.13], bevel: 0.03 });
  k.limb([0.03, -0.42, 0.06], [0.03, -0.84, -0.02], 0.13, { ...GUN, bevel: 0.03 });
  k.box(0.03, 0.26, 0.03, { color: BLOOD, glow: 1.2, at: [0.09, -0.62, 0.05], bevel: 0.006 });
  k.box(0.19, 0.12, 0.36, { ...BLACK, at: [0.03, -0.88, 0.06], bevel: 0.035 });
};

// --------------------------------------------------------------- Reparador

const HEAL = ROBOTS.medic.color;
const CERAMIC = { color: 0xf0f6f4, metal: 0.12, rough: 0.3 } as const;

export const medicHull: Draw = (k) => {
  k.lathe([[0, -0.4], [0.12, -0.37], [0.24, -0.22], [0.36, 0], [0.37, 0.12], [0.28, 0.26], [0, 0.3]], 20, { ...CERAMIC, smooth: true });
  k.torus(0.365, 0.03, 26, 6, { color: HEAL, glow: 1.8, at: [0, 0.03, 0] });
  // La cruz, bien visible desde arriba.
  k.cyl(0.25, 0.25, 0.04, 20, { ...BLACK, at: [0, 0.285, 0] });
  for (const r of [0, Math.PI / 2]) k.box(0.4, 0.06, 0.13, { color: HEAL, glow: 2.3, at: [0, 0.315, 0], rot: [0, r, 0], bevel: 0.015 });
  // Visor y emisor del rayo.
  k.box(0.36, 0.17, 0.12, { ...BLACK, at: [0, 0.02, 0.32], bevel: 0.05 });
  k.mirrorX(() => k.box(0.08, 0.05, 0.04, { color: HEAL, glow: 4, at: [0.08, 0.035, 0.385], bevel: 0.015 }));
  k.cyl(0.075, 0.05, 0.18, 12, { ...STEEL, at: [0, -0.17, 0.3], rot: [Math.PI / 2 - 0.35, 0, 0] });
  k.ball(0.055, { color: HEAL, glow: 4.5, at: [0, -0.14, 0.4], seg: 10, rings: 6 });
  // Brazos articulados.
  k.mirrorX(() => {
    k.limb([0.22, -0.16, 0.1], [0.42, -0.3, 0.22], 0.06, { ...STEEL, bevel: 0.015 });
    k.limb([0.42, -0.3, 0.22], [0.3, -0.42, 0.46], 0.05, { ...GUN, bevel: 0.012 });
    k.box(0.1, 0.04, 0.09, { ...CERAMIC, at: [0.3, -0.43, 0.49], bevel: 0.012 });
  });
  k.limb([0, 0.28, -0.22], [0, 0.56, -0.34], 0.035, { ...STEEL, round: true });
  k.ball(0.04, { color: HEAL, glow: 3, at: [0, 0.58, -0.345], seg: 8, rings: 6 });
};
export const medicRing: Draw = (k) => {
  k.torus(0.56, 0.035, 30, 6, { ...STEEL });
  k.radial(3, () => {
    k.box(0.2, 0.12, 0.16, { ...CERAMIC, at: [0, 0, 0.56], bevel: 0.035 });
    k.cyl(0.055, 0.075, 0.05, 10, { color: HEAL, glow: 2.4, at: [0, -0.08, 0.56] });
  });
};

// ---------------------------------------------------------------- Espectro

const MINT = ROBOTS.ghost.color;
const CLOAK = { color: 0x4a6a72, metal: 0.3, rough: 0.6 } as const;

export const ghostHull: Draw = (k) => {
  // Capa hecha jirones que flota sin piernas.
  k.lathe([[0.36, 0.34], [0.3, 0.62], [0.27, 0.95], [0.3, 1.12], [0.16, 1.24]], 14, { ...CLOAK, flat: true });
  k.radial(9, (i) => {
    const l = 0.3 + (i % 3) * 0.09;
    k.prism([[-0.11, 0.05], [0.11, 0.05], [0.02, -l]], 0.03, { ...CLOAK, at: [0, 0.36, 0.335], rot: [-0.12, 0, 0] });
  });
  k.cyl(0.07, 0.03, 0.42, 8, { ...GUN, at: [0, 0.28, 0], rot: [Math.PI, 0, 0] });
  for (let i = 0; i < 3; i++) k.torus(0.075 - i * 0.012, 0.018, 12, 5, { color: MINT, glow: 1.8, at: [0, 0.36 - i * 0.12, 0] });
  k.mirrorX(() => {
    k.box(0.24, 0.12, 0.26, { ...GUN, at: [0.25, 1.14, -0.02], bevel: 0.04, rot: [0, 0, -0.35] });
    for (let i = 0; i < 3; i++) k.box(0.16, 0.025, 0.03, { color: MINT, glow: 1.5, at: [0.11, 0.98 - i * 0.1, 0.27 - i * 0.004], rot: [0, 0.35, -0.3], bevel: 0.005 });
  });
  // Capucha: dentro solo hay oscuridad y dos ojos.
  k.ball(0.25, { ...CLOAK, at: [0, 1.42, -0.03], scale: [1, 1.12, 1.1], seg: 16, rings: 10, from: 0.18 });
  k.ball(0.19, { color: 0x020405, metal: 0, rough: 1, at: [0, 1.4, 0.075], seg: 12, rings: 8 });
  k.prism([[-0.1, 0], [0.1, 0], [0, 0.3]], 0.12, { ...CLOAK, at: [0, 1.6, -0.12], rot: [-0.95, 0, 0] });
  k.mirrorX(() => k.box(0.085, 0.035, 0.04, { color: MINT, glow: 4.6, at: [0.072, 1.42, 0.245], rot: [0, 0.25, 0.32], bevel: 0.008 }));
};
export const ghostArm: Draw = (k) => {
  k.limb([0, 0, 0], [0.12, -0.18, 0.16], 0.1, { ...CLOAK, bevel: 0.025 });
  k.limb([0.12, -0.18, 0.16], [0.08, -0.16, 0.42], 0.08, { ...GUN, bevel: 0.02 });
  // Guadaña de luz.
  k.group({ at: [0.08, -0.15, 0.44], rot: [Math.PI / 2, 0, 0] }, () => {
    k.prism([[-0.05, 0], [0.05, 0], [0.09, 0.4], [-0.02, 0.86], [-0.02, 0.44]], 0.03, { ...STEEL });
    k.prism([[0.05, 0.02], [0.085, 0.02], [0.125, 0.42], [-0.02, 0.92], [0.09, 0.4]], 0.045, { color: MINT, glow: 2.6, metal: 0 });
  });
};

// --------------------------------------------------------------- Centinela

const SOL = ROBOTS.turret.color;
const HULL = { color: 0x77803f, metal: 0.45, rough: 0.42 } as const;

export const turretBase: Draw = (k) => {
  k.cyl(0.62, 0.5, 0.2, 18, { ...BLACK, at: [0, 0.1, 0], bevel: 0.05 });
  k.torus(0.53, 0.035, 28, 6, { color: SOL, glow: 1.3, at: [0, 0.2, 0] });
  k.radial(3, () => {
    k.limb([0, 0.42, 0.24], [0, 0.12, 0.78], 0.2, { ...HULL, bevel: 0.05, taper: 0.8 });
    k.box(0.34, 0.14, 0.34, { ...BLACK, at: [0, 0.07, 0.84], bevel: 0.04 });
    k.box(0.12, 0.03, 0.2, { color: PAL.yellow, metal: 0.2, rough: 0.5, at: [0, 0.35, 0.52], rot: [0.5, 0, 0], bevel: 0.008 });
  });
  k.cyl(0.3, 0.24, 0.62, 14, { ...GUN, at: [0, 0.5, 0] });
  for (let i = 0; i < 3; i++) k.torus(0.275 - i * 0.012, 0.02, 20, 5, { ...STEEL, at: [0, 0.4 + i * 0.13, 0] });
};
export const turretHead: Draw = (k) => {
  k.cyl(0.36, 0.42, 0.14, 18, { ...BLACK, at: [0, -0.06, 0] });
  k.lathe([[0.46, 0.02], [0.48, 0.14], [0.42, 0.3], [0.24, 0.42], [0, 0.45]], 10, { ...HULL, flat: true });
  k.mirrorX(() => {
    k.box(0.16, 0.34, 0.62, { ...HULL, at: [0.46, 0.14, 0.05], bevel: 0.06 });
    for (let i = -1; i <= 1; i++) k.box(0.02, 0.2, 0.08, { color: PAL.yellow, metal: 0.2, rough: 0.5, at: [0.545, 0.14, 0.05 + i * 0.17], rot: [0.5, 0, 0], bevel: 0.004 });
    k.box(0.08, 0.1, 0.5, { ...STEEL, at: [0.2, 0.1, 0.5], bevel: 0.025 });
  });
  // Lente del rayo.
  k.cyl(0.2, 0.17, 0.26, 18, { ...GUN, at: [0, 0.1, 0.5], rot: [Math.PI / 2, 0, 0] });
  k.torus(0.16, 0.03, 20, 6, { ...STEEL, at: [0, 0.1, 0.64], rot: [Math.PI / 2, 0, 0] });
  k.cyl(0.13, 0.13, 0.05, 18, { color: SOL, glow: 4.4, at: [0, 0.1, 0.63], rot: [Math.PI / 2, 0, 0] });
  // Disipador que se abre al recargar.
  for (let i = 0; i < 4; i++) k.box(0.42 - i * 0.05, 0.025, 0.05, { color: SOL, glow: 1.4, at: [0, 0.18 + i * 0.075, -0.4 + i * 0.05], rot: [-0.6, 0, 0], bevel: 0.006 });
  k.cyl(0.04, 0.04, 0.12, 8, { ...BLACK, at: [0, 0.48, 0] });
  k.ball(0.06, { color: SOL, glow: 3.4, at: [0, 0.56, 0], seg: 10, rings: 6 });
};
