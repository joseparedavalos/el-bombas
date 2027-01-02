import { ROBOTS } from '../../game/config';
import { TAU } from '../../game/math';
import type { Kit, V3 } from '../Kit';

/*
 * EL SHOGUN: una máscara de porcelana del tamaño de una casa bajo un casco de
 * laca negra, y las dos manos con las que se agarra a la cima. La máscara mira
 * hacia +Z con el origen entre los ojos; las manos, con los dedos hacia +Z y el
 * origen en el suelo. El pulgar va hacia −X: la otra mano es su reflejo.
 */

type Draw = (k: Kit) => void;

const RED = ROBOTS.shogun.color;
const LACQUER = { color: 0x10131c, metal: 0.55, rough: 0.3 } as const;
const CRIMSON = { color: 0x94182b, metal: 0.4, rough: 0.3 } as const;
const PORCELAIN = { color: 0xa89d92, metal: 0.03, rough: 0.46 } as const;
const GOLD = { color: 0xd8a143, metal: 0.88, rough: 0.3 } as const;
const STEEL = { color: 0x8c98ad, metal: 0.82, rough: 0.32 } as const;
const VOID = { color: 0x05060a, metal: 0.2, rough: 0.8 } as const;
const NEON = { color: RED, metal: 0 } as const;
const HALF_PI = Math.PI / 2;

/** La cara es media elipsoide. */
const FACE = { r: 1.52, tall: 1.95, y: -0.2, z: 0.16 };
/** Punto de la cara visto de frente: a qué profundidad está la piel en (x, y). */
const skin = (x: number, y: number): V3 => [
  x, y, FACE.z + FACE.r * Math.sqrt(Math.max(0, 1 - (x / FACE.r) ** 2 - ((y - FACE.y) / FACE.tall) ** 2)) + 0.03,
];

/** Trazo de maquillaje kabuki sobre la porcelana, por puntos (x, y): se afina hacia la punta. */
const stroke = (k: Kit, points: readonly (readonly [number, number])[], w: number): void => {
  for (let i = 0; i < points.length - 1; i++) {
    const t = 1 - i / (points.length - 1);
    k.limb(skin(...points[i]!), skin(...points[i + 1]!), w * (0.4 + 0.6 * t), { color: 0xd60014, glow: 0.55, metal: 0, rough: 0.5, bevel: 0 });
  }
};

/** Media luna en el plano XY: cuerno derecho de la cimera. */
const horn = (grow: number): [number, number][] => {
  const out: [number, number][] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = -1.25 + t * 2.05;
    out.push([1.0 + Math.cos(a) * (1.7 + grow), 1.55 + Math.sin(a) * (1.75 + grow)]);
  }
  for (let i = n; i >= 0; i--) {
    const t = i / n;
    const a = -1.25 + t * 2.05;
    const w = 0.52 * Math.sin(Math.PI * (0.16 + 0.84 * (1 - t))) + 0.015;
    out.push([1.0 + Math.cos(a) * (1.7 - w - grow), 1.55 + Math.sin(a) * (1.75 - w - grow)]);
  }
  return out;
};

export const shogunHull: Draw = (k) => {
  // ---- máscara
  k.ball(FACE.r, { ...PORCELAIN, at: [0, FACE.y, FACE.z], scale: [1, FACE.tall / FACE.r, 1], seg: 22, rings: 14, arc: [-HALF_PI, Math.PI] });
  k.mirrorX(() => {
    // Cuencas, ojos y ceño: bajos por dentro, altos por fuera.
    k.box(1.12, 0.56, 0.5, { ...VOID, at: [0.74, 0.27, 1.36], rot: [0, 0.42, 0.26], bevel: 0.14 });
    k.box(0.8, 0.25, 0.14, { color: 0xff0d1c, glow: 2.2, metal: 0, at: [0.75, 0.26, 1.58], rot: [0, 0.42, 0.27], bevel: 0.06 });
    k.box(0.5, 0.07, 0.06, { color: 0xffb09a, glow: 4.5, metal: 0, at: [0.76, 0.27, 1.66], rot: [0, 0.42, 0.27], bevel: 0.02 });
    k.box(1.34, 0.3, 0.46, { ...LACQUER, at: [0.78, 0.68, 1.45], rot: [0.16, 0.4, 0.37], bevel: 0.1, taper: [0.94, 0.66] });
    // Maquillaje de guerra: cejas que se abren, pómulos y comisuras.
    stroke(k, [[0.1, 0.52], [0.2, 0.98], [0.52, 1.3], [0.92, 1.36]], 0.2);
    stroke(k, [[0.36, -0.12], [0.72, -0.22], [1.08, -0.06], [1.34, 0.34]], 0.21);
    stroke(k, [[0.38, -0.46], [0.76, -0.56], [1.1, -0.42], [1.38, -0.1]], 0.17);
    stroke(k, [[0.86, -1.02], [1.12, -0.86], [1.3, -0.6]], 0.14);
    // Aleta de la nariz, bigote de acero y colmillo.
    k.ball(0.15, { ...PORCELAIN, at: [0.2, -0.62, 1.8], seg: 10, rings: 6 });
    k.limb([0.16, -0.86, 1.86], [0.78, -0.94, 1.78], 0.19, { ...STEEL, bevel: 0.03, taper: 0.8 });
    k.limb([0.76, -0.94, 1.78], [1.34, -0.74, 1.44], 0.15, { ...STEEL, bevel: 0.025, taper: 0.7 });
    k.limb([1.32, -0.75, 1.45], [1.82, -0.24, 1.2], 0.11, { ...STEEL, bevel: 0.02, taper: 0.12 });
    k.cyl(0.12, 0.01, 0.52, 8, { ...GOLD, at: [0.52, -1.3, 1.62], rot: [Math.PI + 0.06, 0, 0.06], bevel: 0.002 });
    for (let i = 0; i < 2; i++) k.box(0.2, 0.24, 0.16, { ...PORCELAIN, at: [0.12 + i * 0.2, -1.12, 1.68 - i * 0.03], bevel: 0.05 });
  });
  k.box(0.4, 1.0, 0.44, { ...PORCELAIN, at: [0, -0.22, 1.72], rot: [-0.14, 0, 0], bevel: 0.13, taper: [0.5, 0.56] });
  // La boca, abierta sobre el horno que lleva dentro.
  k.box(1.5, 0.66, 0.5, { ...VOID, at: [0, -1.34, 1.2], bevel: 0.1 });
  k.box(1.1, 0.16, 0.1, { ...NEON, glow: 3.4, at: [0, -1.36, 1.46], bevel: 0.03 });

  // ---- casco
  k.ball(1.86, { ...LACQUER, at: [0, 0.72, -0.22], scale: [1.04, 0.98, 1.12], seg: 28, rings: 9, from: 0.5, to: 1 });
  k.group({ at: [0, 0.72, -0.22], scale: [1.04, 0.98, 1.12] }, () => {
    k.radial(12, () => {
      for (let i = 0; i < 4; i++) {
        const a = 0.08 + (i * 1.4) / 4;
        const b = a + 1.4 / 4;
        k.limb([0, Math.sin(a) * 1.87, Math.cos(a) * 1.87], [0, Math.sin(b) * 1.87, Math.cos(b) * 1.87], 0.075, { ...GOLD, bevel: 0 });
      }
    }, TAU / 24);
    k.cyl(0.34, 0.26, 0.14, 16, { ...GOLD, at: [0, 1.86, 0] });
    k.ball(0.17, { ...NEON, glow: 4, at: [0, 1.95, 0], seg: 12, rings: 6 });
  });
  // Visera con ribete.
  const brow = [-1.22, 2.44] as const;
  k.lathe([[1.9, 0.02], [2.36, -0.22], [2.34, -0.3], [1.88, -0.08]], 22, { ...LACQUER, at: [0, 0.98, -0.16], arc: brow, scale: [1, 1, 1.06] });
  k.torus(2.35, 0.055, 26, 6, { ...GOLD, at: [0, 0.72, -0.16], arc: brow, scale: [1, 1, 1.06] });
  k.torus(1.99, 0.035, 26, 5, { ...NEON, glow: 2.6, at: [0, 1.02, -0.16], arc: brow, scale: [1, 1, 1.06] });
  // Guardanuca: cuatro faldas de láminas que se abren hacia los lados.
  const nape = [0.98, TAU - 1.96] as const;
  for (let i = 0; i < 4; i++) {
    const r0 = 1.9 + i * 0.17;
    const r1 = r0 + 0.36;
    const y = 0.72 - i * 0.44;
    k.lathe([[r0, y], [r1, y - 0.46], [r1 - 0.1, y - 0.5], [r0 - 0.1, y - 0.04], [r0, y]], 20, { ...(i % 2 ? CRIMSON : LACQUER), at: [0, 0, -0.1], arc: nape });
    k.torus(r1, 0.036, 26, 5, { ...NEON, glow: 1.9, at: [0, y - 0.47, -0.1], arc: nape });
  }
  k.mirrorX(() => {
    // Orejeras vueltas, con su emblema.
    k.group({ at: [1.94, 0.58, 1.06], rot: [0, 0.5, -0.1] }, () => {
      k.box(0.98, 1.06, 0.14, { ...GOLD, bevel: 0.06, taper: [1.12, 1] });
      k.box(0.84, 0.92, 0.1, { ...CRIMSON, at: [0, 0, 0.05], bevel: 0.05, taper: [1.12, 1] });
      k.cyl(0.26, 0.26, 0.05, 18, { ...NEON, glow: 1.5, at: [0, 0, 0.11], rot: [HALF_PI, 0, 0] });
      k.cyl(0.13, 0.13, 0.06, 12, { ...LACQUER, at: [0, 0, 0.13], rot: [HALF_PI, 0, 0] });
    });
    // Cimera: la media luna, de oro por fuera y encendida por dentro.
    k.group({ at: [0, 1.18, 1.62], rot: [-0.16, 0, 0] }, () => {
      k.prism(horn(0), 0.16, { ...GOLD, at: [-0.35, -0.1, 0] });
      k.prism(horn(-0.11), 0.22, { ...NEON, glow: 0.85, at: [-0.35, -0.1, 0] });
    });
  });
  // Y el sol entre los cuernos.
  k.group({ at: [0, 1.5, 1.86], rot: [HALF_PI - 0.16, 0, 0] }, () => {
    k.cyl(0.52, 0.52, 0.14, 26, { ...GOLD });
    k.cyl(0.4, 0.4, 0.2, 24, { ...NEON, glow: 1.25 });
  });
};

/** Barbilla de la armadura, con los dientes de abajo y una barba de fibra óptica. Bisagra en el origen. */
export const shogunJaw: Draw = (k) => {
  k.box(2.1, 0.72, 1.3, { ...CRIMSON, at: [0, -0.5, 0.56], bevel: 0.24, taper: [1.1, 1.06] });
  k.box(1.5, 0.3, 0.6, { ...LACQUER, at: [0, -0.9, 0.86], bevel: 0.12 });
  k.box(1.62, 0.1, 0.1, { ...GOLD, at: [0, -0.19, 1.2], bevel: 0.03 });
  k.mirrorX(() => {
    for (let i = 0; i < 3; i++) k.box(0.19, 0.22, 0.14, { ...PORCELAIN, at: [0.11 + i * 0.21, -0.08, 1.16 - i * 0.05], bevel: 0.05 });
    k.cyl(0.11, 0.01, 0.44, 8, { ...GOLD, at: [0.72, 0.06, 1.02], bevel: 0.002 });
    k.box(0.3, 0.9, 0.9, { ...CRIMSON, at: [1.02, -0.12, 0.2], rot: [0, 0, -0.1], bevel: 0.1 });
    k.cyl(0.15, 0.15, 0.1, 14, { ...GOLD, at: [1.2, 0.06, 0.1], rot: [0, 0, -HALF_PI] });
  });
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.19;
    const l = 1.15 - Math.abs(i) * 0.17;
    k.limb([x, -0.92, 1.0], [x * 1.5, -0.92 - l * 0.55, 1.16], 0.13, { ...STEEL, bevel: 0 });
    k.limb([x * 1.5, -0.92 - l * 0.55, 1.16], [x * 1.3, -0.92 - l, 1.02], 0.1, { ...NEON, glow: 2.2, bevel: 0, taper: 0.2 });
  }
};

/** Halo de sol naciente que gira a su espalda, en el plano XY. */
export const shogunHalo: Draw = (k) => {
  k.group({ rot: [HALF_PI, 0, 0] }, () => {
    k.torus(3.34, 0.08, 56, 6, { ...NEON, glow: 1.25 });
    k.torus(3.02, 0.035, 48, 5, { ...GOLD });
    k.radial(24, (i) => {
      const long = i % 3 === 0;
      const r = long ? 1.15 : 0.5;
      k.box(long ? 0.2 : 0.13, 0.07, r, { ...NEON, glow: long ? 1.15 : 0.9, at: [0, 0, 3.5 + r / 2], bevel: 0, taper: 1 });
      if (long) k.cyl(0.2, 0.2, 0.1, 14, { ...GOLD, at: [0, 0, 3.34] });
    });
  });
};

/** Peto y hombreras: lo que asoma del abismo bajo la máscara. */
export const shogunTorso: Draw = (k) => {
  k.box(4.3, 2.5, 1.9, { ...LACQUER, at: [0, -1.3, -0.2], bevel: 0.36, taper: [1.14, 0.9] });
  for (let i = 0; i < 4; i++) {
    k.box(3.5 - i * 0.16, 0.5, 0.5, { ...(i % 2 ? LACQUER : CRIMSON), at: [0, -0.34 - i * 0.54, 0.74 - i * 0.04], rot: [0.16, 0, 0], bevel: 0.08 });
    k.box(3.3 - i * 0.16, 0.05, 0.06, { ...NEON, glow: 1.8, at: [0, -0.6 - i * 0.54, 1.02 - i * 0.04], bevel: 0 });
  }
  k.cyl(0.62, 0.62, 0.2, 26, { ...GOLD, at: [0, -1.1, 1.06], rot: [HALF_PI, 0, 0] });
  k.cyl(0.46, 0.46, 0.26, 24, { ...NEON, glow: 3, at: [0, -1.1, 1.08], rot: [HALF_PI, 0, 0] });
  k.cyl(0.9, 0.8, 1.1, 16, { ...VOID, at: [0, 0.3, -0.3] });
  k.mirrorX(() => {
    for (const x of [0.34, 0.66]) k.limb([x, 0.9, 0.36], [x * 1.5, -0.1, 0.62], 0.16, { ...NEON, glow: 1.6, round: true, bevel: 0 });
    // Hombrera: cinco láminas en cascada.
    k.group({ at: [3.3, 0.15, -0.1], rot: [0.1, 0.16, -0.3] }, () => {
      for (let i = 0; i < 5; i++) {
        k.box(2.1 + i * 0.1, 0.56, 1.5, { ...(i % 2 ? LACQUER : CRIMSON), at: [0.1 + i * 0.12, -i * 0.44, i * 0.05], bevel: 0.1, taper: [0.94, 0.86] });
        k.box(2.06 + i * 0.1, 0.05, 0.06, { ...NEON, glow: 1.7, at: [0.1 + i * 0.12, -0.25 - i * 0.44, 0.76 + i * 0.05], bevel: 0 });
      }
      k.box(2.0, 0.14, 1.3, { ...LACQUER, at: [0.1, 0.32, -0.02], bevel: 0.05 });
      k.box(1.5, 0.1, 0.8, { ...CRIMSON, at: [0.1, 0.4, -0.02], bevel: 0.04 });
      k.box(1.94, 0.06, 0.08, { ...GOLD, at: [0.1, 0.36, 0.64], bevel: 0.02 });
      k.cyl(0.24, 0.24, 0.06, 16, { ...NEON, glow: 1.6, at: [0.1, 0.46, -0.02] });
    });
  });
};

/** Dorso, muñeca y pulgar. */
export const handHull: Draw = (k) => {
  k.box(2.06, 0.66, 1.62, { ...LACQUER, at: [0, 0.6, -0.3], bevel: 0.2, taper: [0.88, 0.92] });
  k.box(1.5, 0.16, 1.2, { ...CRIMSON, at: [0, 0.96, -0.34], bevel: 0.07, taper: [0.9, 0.9] });
  // Emblema encendido en el dorso: se ve desde arriba y dice dónde pegar.
  k.cyl(0.5, 0.5, 0.1, 24, { ...GOLD, at: [0, 1.05, -0.34] });
  k.cyl(0.38, 0.38, 0.14, 22, { ...NEON, glow: 3.2, at: [0, 1.06, -0.34] });
  k.cyl(0.16, 0.16, 0.17, 14, { ...LACQUER, at: [0, 1.06, -0.34] });
  for (const x of [-0.78, -0.26, 0.26, 0.78]) {
    k.cyl(0.25, 0.25, 0.4, 14, { ...GOLD, at: [x, 0.72, 0.5], rot: [0, 0, HALF_PI] });
    k.box(0.1, 0.1, 0.56, { ...NEON, glow: 1.9, at: [x * 0.86, 0.96, 0.24], bevel: 0 });
  }
  // Muñequera de dos anillos.
  k.group({ at: [0, 0.62, -1.3], rot: [HALF_PI, 0, 0] }, () => {
    k.cyl(0.86, 0.72, 0.62, 18, { ...CRIMSON, scale: [1.1, 1, 0.78] });
    k.torus(0.84, 0.07, 24, 6, { ...GOLD, at: [0, -0.3, 0], scale: [1.1, 1, 0.78] });
    k.torus(0.8, 0.05, 24, 6, { ...NEON, glow: 2.6, at: [0, 0.06, 0], scale: [1.1, 1, 0.78] });
    k.cyl(0.5, 0.56, 0.4, 14, { ...VOID, at: [0, -0.46, 0] });
  });
  // Pulgar.
  k.limb([-0.86, 0.56, -0.5], [-1.38, 0.5, 0.06], 0.46, { ...LACQUER, bevel: 0.1, taper: 0.9 });
  k.ball(0.25, { ...GOLD, at: [-1.38, 0.5, 0.06], seg: 12, rings: 8 });
  k.limb([-1.38, 0.5, 0.06], [-1.34, 0.34, 0.66], 0.38, { ...CRIMSON, bevel: 0.08, taper: 0.8 });
  k.cyl(0.15, 0.02, 0.46, 8, { ...STEEL, at: [-1.3, 0.26, 0.84], rot: [HALF_PI + 0.2, 0, 0], bevel: 0.004 });
};

/** Los cuatro dedos, con la bisagra en los nudillos. */
export const handFingers: Draw = (k) => {
  [-0.78, -0.26, 0.26, 0.78].forEach((x, i) => {
    const l = [0.86, 1, 0.96, 0.76][i]!;
    const out = x * 0.16;
    k.limb([x, 0, 0], [x + out, 0.02, 0.84 * l], 0.42, { ...LACQUER, bevel: 0.09, taper: 0.92 });
    k.box(0.3, 0.08, 0.5 * l, { ...CRIMSON, at: [x + out * 0.5, 0.22, 0.44 * l], rot: [0, 0.16 * Math.sign(x) * 0.5, 0], bevel: 0.03 });
    k.cyl(0.21, 0.21, 0.4, 12, { ...GOLD, at: [x + out, 0.02, 0.86 * l], rot: [0, 0, HALF_PI] });
    k.limb([x + out, 0.02, 0.86 * l], [x + out * 1.5, -0.3, 1.5 * l], 0.36, { ...LACQUER, bevel: 0.08, taper: 0.82 });
    k.box(0.07, 0.06, 0.4 * l, { ...NEON, glow: 2.2, at: [x + out * 1.25, 0.07, 1.16 * l], rot: [0.46, 0, 0], bevel: 0 });
    k.cyl(0.16, 0.015, 0.56, 8, { ...STEEL, at: [x + out * 1.6, -0.5, 1.68 * l], rot: [HALF_PI + 0.72, 0, 0], bevel: 0.004 });
  });
};
