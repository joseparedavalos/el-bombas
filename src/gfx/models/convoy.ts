import { ROBOTS } from '../../game/config';
import type { Kit, Placement } from '../Kit';

/*
 * El CONVOY: la máquina con cara de oni y sus vagones. Miran hacia +Z, con el
 * origen en el suelo y en mitad del coche; son simétricos, porque según la vía
 * se ve un costado o el otro.
 */

type Draw = (k: Kit) => void;

const AMBER = ROBOTS.convoy.color;
const BLACK = { color: 0x12151d, metal: 0.5, rough: 0.5 } as const;
const GUN = { color: 0x313a4b, metal: 0.76, rough: 0.4 } as const;
const PLATE = { color: 0x56617a, metal: 0.7, rough: 0.34 } as const;
const STEEL = { color: 0x97a3b6, metal: 0.82, rough: 0.3 } as const;
const LACQUER = { color: 0xb02338, metal: 0.45, rough: 0.28 } as const;
const IVORY = { color: 0xf0e6cf, metal: 0.1, rough: 0.35 } as const;
const HALF_PI = Math.PI / 2;
/** Media anchura de la caja. */
const W = 1.3;

/** Franjas de peligro en diagonal sobre una chapa vertical de `w` × `h`, mirando hacia +X. */
const hazard = (k: Kit, at: Placement['at'], w: number, h: number): void => {
  k.group({ at }, () => {
    k.box(0.05, h, w, { ...BLACK, bevel: 0 });
    const n = Math.round(w / 0.42);
    for (let i = 0; i < n; i++) {
      const z = (i + 0.5) * (w / n) - w / 2;
      k.prism([[-0.11 - h / 2, -h / 2], [0.07 - h / 2, -h / 2], [0.11 + h / 2, h / 2], [-0.07 + h / 2, h / 2]], 0.07, {
        color: AMBER, glow: 0.75, metal: 0.1, rough: 0.5, at: [0, 0, z], rot: [0, HALF_PI, 0], scale: [0.62, 1, 1],
      });
    }
  });
};

/** Un cañón del costado, asomando por su tronera. */
const gun = (k: Kit, z: number): void => {
  k.box(0.14, 0.46, 0.56, { ...GUN, at: [W - 0.02, 1.16, z], bevel: 0.05 });
  k.cyl(0.13, 0.15, 0.3, 10, { ...STEEL, at: [W + 0.14, 1.16, z], rot: [0, 0, -HALF_PI] });
  k.cyl(0.1, 0.1, 0.02, 10, { color: AMBER, glow: 3, metal: 0, at: [W + 0.3, 1.16, z], rot: [0, 0, -HALF_PI] });
};

/** Bajos, ruedas y caja blindada, comunes a todos los coches. `l` = largo; `z` = centro. */
const chassis = (k: Kit, l: number, z: number): void => {
  k.box(W * 2 - 0.36, 0.4, l - 0.1, { ...BLACK, at: [0, 0.42, z], bevel: 0.05 });
  k.mirrorX(() => {
    for (const s of [-1, 1]) {
      for (const o of [-0.36, 0.36]) {
        k.cyl(0.3, 0.3, 0.16, 14, { ...STEEL, at: [W - 0.2, 0.3, z + s * (l / 2 - 0.85) + o], rot: [0, 0, HALF_PI] });
      }
    }
    // Faldón inclinado y tubo de luz en la junta.
    k.box(0.1, 0.5, l - 0.3, { ...PLATE, at: [W - 0.06, 0.66, z], rot: [0, 0, 0.2], bevel: 0.03 });
    k.box(0.06, 0.07, l - 0.24, { color: AMBER, glow: 2.4, at: [W + 0.01, 0.95, z], bevel: 0 });
    for (const s of [-1, 1]) k.box(0.1, 1.0, 0.16, { ...STEEL, at: [W, 1.46, z + s * (l / 2 - 0.14)], bevel: 0.03 });
  });
  k.box(W * 2, 1.06, l, { ...GUN, at: [0, 1.46, z], bevel: 0.1 });
};

const LOCO = 6.4;

export const convoyHull: Draw = (k) => {
  const back = -0.55;
  chassis(k, LOCO - 1.3, back);
  // Lomo blindado, con el hueco del reactor abierto detrás.
  k.box(2.1, 0.5, 2.1, { ...PLATE, at: [0, 2.2, 0.72], bevel: 0.14, taper: [0.8, 0.92] });
  k.box(2.1, 0.5, 0.42, { ...PLATE, at: [0, 2.2, -2.88], bevel: 0.1, taper: [0.8, 1] });
  k.mirrorX(() => {
    k.box(0.28, 0.5, 2.5, { ...PLATE, at: [0.94, 2.2, -1.55], rot: [0, 0, 0.14], bevel: 0.06 });
    hazard(k, [W + 0.02, 1.62, -1.55], 2.1, 0.52);
    for (const z of [-1.15, 1.15]) gun(k, z);
    // Chimeneas y tendones de escape.
    k.cyl(0.2, 0.24, 0.66, 12, { ...STEEL, at: [0.56, 2.66, 1.16], rot: [-0.3, 0, 0] });
    k.torus(0.2, 0.035, 16, 6, { color: AMBER, glow: 3, at: [0.56, 2.98, 1.06], rot: [-0.3, 0, 0] });
    k.cyl(0.14, 0.17, 0.5, 12, { ...STEEL, at: [0.56, 2.58, 0.5], rot: [-0.3, 0, 0] });
    k.torus(0.14, 0.03, 14, 6, { color: AMBER, glow: 2.6, at: [0.56, 2.82, 0.42], rot: [-0.3, 0, 0] });
  });
  // El reactor: núcleo, jaula y agujas.
  k.box(1.5, 0.12, 2.3, { ...BLACK, at: [0, 2.02, -1.55], bevel: 0.02 });
  k.cyl(0.52, 0.6, 0.26, 20, { ...STEEL, at: [0, 2.16, -1.55] });
  k.ball(0.44, { color: 0xffdf9a, glow: 4.6, metal: 0, at: [0, 2.28, -1.55], seg: 18, rings: 10, scale: [1, 0.62, 1] });
  k.torus(0.62, 0.05, 24, 6, { color: AMBER, glow: 3.2, at: [0, 2.14, -1.55] });
  for (const z of [-0.72, -2.38]) k.cyl(0.2, 0.24, 0.24, 12, { color: AMBER, glow: 2.4, at: [0, 2.14, z] });

  // Frontal: un oni de laca roja, ceño bajo y cuernos de marfil.
  k.box(2.3, 0.72, 0.9, { ...BLACK, at: [0, 0.62, 2.45], bevel: 0.12 });
  k.box(2.24, 0.92, 0.9, { ...LACQUER, at: [0, 1.5, 2.38], rot: [-0.2, 0, 0], bevel: 0.2, taper: [0.84, 0.86] });
  k.box(0.46, 0.42, 0.46, { ...LACQUER, at: [0, 1.28, 2.86], bevel: 0.14, taper: [0.7, 0.8] });
  k.mirrorX(() => {
    k.box(0.72, 0.19, 0.42, { ...LACQUER, at: [0.56, 1.76, 2.76], rot: [0.1, 0.16, 0.42], bevel: 0.07 });
    k.box(0.5, 0.17, 0.2, { color: 0xfff0c4, glow: 5.2, metal: 0, at: [0.57, 1.52, 2.86], rot: [0, 0.2, 0.34], bevel: 0.04 });
    k.ball(0.24, { ...LACQUER, at: [0.78, 1.16, 2.72], seg: 12, rings: 8 });
    // Cuerno: tres tramos que se curvan hacia delante.
    k.limb([0.66, 1.98, 2.3], [0.98, 2.44, 2.34], 0.34, { ...IVORY, bevel: 0.07, taper: 0.76 });
    k.limb([0.98, 2.42, 2.34], [1.08, 2.86, 2.66], 0.25, { ...IVORY, bevel: 0.05, taper: 0.66 });
    k.limb([1.08, 2.84, 2.65], [0.98, 3.06, 3.1], 0.165, { ...IVORY, bevel: 0.03, taper: 0.12 });
    k.torus(0.2, 0.045, 14, 6, { color: AMBER, glow: 2.6, at: [0.7, 2.05, 2.3], rot: [0, 0, -0.6] });
    // Colmillos de arriba.
    k.cyl(0.09, 0.008, 0.42, 7, { ...IVORY, at: [0.44, 0.9, 2.98], rot: [Math.PI + 0.1, 0, 0], bevel: 0.002 });
    k.cyl(0.055, 0.006, 0.24, 6, { ...IVORY, at: [0.18, 0.95, 3.02], rot: [Math.PI, 0, 0], bevel: 0.002 });
  });
  // Cresta sobre la frente, con su gema.
  k.box(0.3, 0.16, 1.2, { ...LACQUER, at: [0, 2.06, 2.0], rot: [0.12, 0, 0], bevel: 0.05 });
  k.ball(0.13, { color: AMBER, glow: 3.6, at: [0, 1.96, 2.78], seg: 12, rings: 8 });
};

/** Mandíbula con el quitapiedras: cuchillas que apartan lo que haya en la vía. La bisagra, en el origen. */
export const convoyJaw: Draw = (k) => {
  k.box(1.9, 0.3, 0.9, { ...LACQUER, at: [0, -0.34, 0.5], bevel: 0.1, taper: [0.9, 0.86] });
  k.box(1.2, 0.06, 0.6, { color: AMBER, glow: 2.6, metal: 0, at: [0, -0.17, 0.42], bevel: 0.015 });
  k.mirrorX(() => {
    k.cyl(0.08, 0.008, 0.4, 7, { ...IVORY, at: [0.62, -0.05, 0.84], bevel: 0.002 });
    k.cyl(0.05, 0.006, 0.22, 6, { ...IVORY, at: [0.3, -0.1, 0.9], bevel: 0.002 });
    k.prism([[0, 0], [1.24, 0], [1.24, 0.2], [0, 0.46]], 0.09, { ...STEEL, at: [0.02, -0.92, 1.16], rot: [-0.5, 0.56, 0] });
    for (let i = 0; i < 3; i++) k.box(0.05, 0.05, 0.14, { color: AMBER, glow: 2, at: [0.22 + i * 0.36, -0.7, 1.04 - i * 0.22], rot: [-0.5, 0.56, 0], bevel: 0 });
  });
};

/** Media compuerta del reactor, con la bisagra en el origen y la chapa hacia el centro. */
export const convoyHatch: Draw = (k) => {
  k.box(0.86, 0.12, 2.3, { ...PLATE, at: [-0.44, 0.04, 0], bevel: 0.04 });
  for (let i = -2; i <= 2; i++) k.box(0.62, 0.05, 0.14, { ...(i % 2 ? GUN : BLACK), at: [-0.44, 0.12, i * 0.42], bevel: 0.01 });
  k.box(0.05, 0.06, 2.1, { color: AMBER, glow: 2.4, at: [-0.84, 0.1, 0], bevel: 0 });
  k.cyl(0.07, 0.07, 2.2, 8, { ...STEEL, rot: [HALF_PI, 0, 0] });
};

const CAR = 4.3;

/** Enganche de delante, oculto entre coche y coche. */
const coupler = (k: Kit): void => {
  k.box(0.9, 0.9, 0.5, { ...BLACK, at: [0, 1.2, CAR / 2 + 0.1], bevel: 0.05 });
  for (let i = 0; i < 3; i++) k.box(1.02, 1.0, 0.06, { ...GUN, at: [0, 1.2, CAR / 2 - 0.02 + i * 0.12], bevel: 0 });
};

/** Vagón con plataforma de tiro: lleva una torreta en el techo. */
export const gunnerHull: Draw = (k) => {
  chassis(k, CAR, 0);
  coupler(k);
  k.mirrorX(() => {
    for (const z of [-0.78, 0.78]) gun(k, z);
    hazard(k, [W + 0.02, 1.68, 0], 2.7, 0.3);
    k.box(0.3, 0.16, CAR - 0.5, { ...PLATE, at: [1.02, 2.0, 0], rot: [0, 0, 0.3], bevel: 0.05 });
  });
  for (const s of [-1, 1]) {
    k.box(1.7, 0.16, 0.5, { ...PLATE, at: [0, 2.03, s * 1.72], bevel: 0.05 });
    for (const x of [-0.5, 0, 0.5]) k.box(0.26, 0.05, 0.34, { ...BLACK, at: [x, 2.13, s * 1.72], bevel: 0 });
  }
  k.cyl(1.02, 1.1, 0.14, 24, { ...BLACK, at: [0, 2.02, 0] });
  k.torus(1.0, 0.045, 32, 6, { color: AMBER, glow: 2.2, at: [0, 2.09, 0] });
};
/** Torreta de la ametralladora; gira alrededor del origen. */
export const gatlingTurret: Draw = (k) => {
  k.cyl(0.74, 0.66, 0.24, 20, { ...STEEL, at: [0, 0.14, 0] });
  k.box(1.06, 0.5, 1.0, { ...PLATE, at: [0, 0.48, -0.12], bevel: 0.13, taper: 0.86 });
  k.box(0.56, 0.1, 0.08, { color: AMBER, glow: 4, at: [0, 0.56, 0.42], bevel: 0.02 });
  k.mirrorX(() => {
    k.box(0.2, 0.44, 0.9, { ...LACQUER, at: [0.62, 0.5, -0.06], rot: [0, 0, -0.14], bevel: 0.06 });
    k.cyl(0.3, 0.3, 0.26, 14, { ...GUN, at: [0.4, 0.5, -0.76], rot: [HALF_PI, 0, 0] });
  });
  // Seis cañones en tambor.
  k.group({ at: [0, 0.4, 0.3], rot: [HALF_PI, 0, 0] }, () => {
    k.radial(6, () => k.cyl(0.055, 0.055, 1.3, 8, { ...STEEL, at: [0, 0.72, 0.15] }));
    for (const y of [0.3, 0.86, 1.3]) k.cyl(0.25, 0.25, 0.08, 14, { ...(y > 1 ? LACQUER : BLACK), at: [0, y, 0] });
    k.cyl(0.06, 0.06, 0.03, 8, { color: AMBER, glow: 3.4, at: [0, 1.36, 0] });
  });
};
/** Mortero: caña corta y gorda que apunta al cielo. */
export const howitzerTurret: Draw = (k) => {
  k.cyl(0.8, 0.72, 0.26, 20, { ...STEEL, at: [0, 0.14, 0] });
  k.mirrorX(() => {
    k.prism([[-0.5, 0], [0.5, 0], [0.3, 0.72], [-0.24, 0.82]], 0.2, { ...LACQUER, at: [0.52, 0.22, 0], rot: [0, -HALF_PI, 0] });
    k.cyl(0.14, 0.14, 0.1, 12, { color: AMBER, glow: 2.6, at: [0.65, 0.66, 0.02], rot: [0, 0, HALF_PI] });
  });
  k.group({ at: [0, 0.62, -0.06], rot: [0.72, 0, 0] }, () => {
    k.cyl(0.4, 0.34, 1.2, 18, { ...PLATE, at: [0, 0.34, 0] });
    k.cyl(0.44, 0.44, 0.2, 18, { ...GUN, at: [0, 0.14, 0] });
    k.cyl(0.43, 0.46, 0.2, 18, { ...STEEL, at: [0, 0.9, 0] });
    k.torus(0.35, 0.05, 24, 6, { color: AMBER, glow: 3.4, at: [0, 1.0, 0] });
    k.cyl(0.3, 0.3, 0.03, 18, { color: 0x0a0705, metal: 0, rough: 1, at: [0, 0.99, 0] });
  });
};

/** Vagón de tropas: el interior encendido se ve cuando sube la puerta. */
export const barracksHull: Draw = (k) => {
  chassis(k, CAR, 0);
  coupler(k);
  k.mirrorX(() => {
    k.box(0.04, 1.0, 2.0, { color: 0xffc46a, glow: 1.9, metal: 0, rough: 1, at: [W + 0.01, 1.42, 0], bevel: 0 });
    k.box(0.14, 1.16, 0.16, { ...STEEL, at: [W + 0.03, 1.44, 1.14], bevel: 0.03 });
    k.box(0.14, 1.16, 0.16, { ...STEEL, at: [W + 0.03, 1.44, -1.14], bevel: 0.03 });
    hazard(k, [W + 0.02, 1.44, 1.68], 0.72, 0.9);
    hazard(k, [W + 0.02, 1.44, -1.68], 0.72, 0.9);
    k.box(0.5, 0.18, CAR - 0.3, { ...LACQUER, at: [0.8, 2.08, 0], rot: [0, 0, 0.4], bevel: 0.06 });
  });
  // Tejado a dos aguas con lomera de luz: se distingue desde arriba.
  k.box(1.1, 0.2, CAR - 0.24, { ...LACQUER, at: [0, 2.16, 0], bevel: 0.07, taper: [0.6, 1] });
  k.box(0.16, 0.08, CAR - 0.5, { color: AMBER, glow: 2.8, at: [0, 2.3, 0], bevel: 0.02 });
  for (const z of [-1.3, 0, 1.3]) {
    k.box(1.3, 0.1, 0.16, { ...BLACK, at: [0, 2.24, z], bevel: 0.02 });
    k.cyl(0.1, 0.13, 0.2, 8, { ...STEEL, at: [0, 2.36, z] });
  }
};
/** Puerta corredera que sube sobre su bisagra, en el origen. */
export const barracksDoor: Draw = (k) => {
  k.box(0.1, 1.06, 2.06, { ...PLATE, at: [0.05, -0.56, 0], bevel: 0.03 });
  for (const z of [-0.62, 0, 0.62]) k.box(0.05, 0.86, 0.34, { ...GUN, at: [0.11, -0.56, z], bevel: 0.015 });
  k.box(0.05, 0.1, 1.9, { color: 0xff3048, glow: 2.8, at: [0.12, -0.16, 0], bevel: 0.01 });
  k.cyl(0.06, 0.06, 2.1, 8, { ...STEEL, rot: [HALF_PI, 0, 0] });
};
