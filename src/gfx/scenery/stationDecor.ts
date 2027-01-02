import { PAL } from '../../game/config';
import type { Sector, StationSector } from '../../game/level';
import { seeded, TAU } from '../../game/math';
import type { Kit, V3 } from '../Kit';
import { EDGE } from './structure';

/*
 * Lo que rodea a cada zona de la estación sin que se pueda pisar. Como en la
 * ciudad, lo alto va al norte y a los lados; al sur solo hay cosas por debajo.
 */

const HULL = { color: 0x9aa6b6, metal: 0.5, rough: 0.42 } as const;
const PANEL = { color: 0x5c687a, metal: 0.62, rough: 0.44 } as const;
const GUN = { color: 0x3a4454, metal: 0.72, rough: 0.44 } as const;
const DEEP = { color: 0x1a202b, metal: 0.6, rough: 0.6 } as const;
const STEEL = { color: 0x7f8da3, metal: 0.82, rough: 0.34 } as const;
const GOLD = { color: 0xc9a45a, metal: 0.8, rough: 0.32 } as const;

const beacon = (k: Kit, x: number, y: number, z: number, color = 0xff3a30): void => {
  k.ball(0.14, { color, glow: 4, at: [x, y, z], seg: 10, rings: 6 });
};

/** Viga de celosía entre dos puntos: cuatro largueros y diagonales. `w` es su lado. */
export const truss = (k: Kit, a: V3, b: V3, w: number, bay = w * 1.3): void => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const l = Math.hypot(...d);
  const u = [d[0] / l, d[1] / l, d[2] / l] as const;
  // Base perpendicular a la viga.
  const ref: V3 = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const s = cross(ref, u);
  const sl = Math.hypot(...s);
  const side: V3 = [s[0] / sl, s[1] / sl, s[2] / sl];
  const up = cross(u, side);
  const at = (t: number, i: number): V3 => {
    const [p, q] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]!;
    const h = w / 2;
    return [
      a[0] + d[0] * t + (side[0] * p! + up[0] * q!) * h,
      a[1] + d[1] * t + (side[1] * p! + up[1] * q!) * h,
      a[2] + d[2] * t + (side[2] * p! + up[2] * q!) * h,
    ];
  };
  const rod = { ...STEEL, bevel: 0 } as const;
  for (let i = 0; i < 4; i++) k.limb(at(0, i), at(1, i), w * 0.11, rod);
  const n = Math.max(1, Math.round(l / bay));
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < 4; i++) k.limb(at(j / n, i + (j % 2)), at((j + 1) / n, i + 1 - (j % 2)), w * 0.07, { ...rod, color: 0x5a6678 });
  }
};

/** Bajo cada zona: quilla con ventanas, patas de celosía, radiadores y propulsores. */
export const buildKeel = (k: Kit, s: Sector): void => {
  const glow = EDGE[s.id];
  const rnd = seeded(s.index * 53 + 7);
  const w = s.x1 - s.x0;
  const z = s.z1 - 4.6;
  k.box(w * 0.62, 3.2, 6, { ...PANEL, at: [s.x, -4.9, z - 0.6], bevel: 0.4, taper: [1.14, 1.1] });
  k.box(w * 0.5, 2.6, 4.6, { ...DEEP, at: [s.x, -7.6, z - 0.9], bevel: 0.3, taper: [1.1, 1.1] });
  const n = Math.round(w / 2.2);
  for (let i = 0; i < n; i++) {
    const x = s.x + ((i + 0.5) / n - 0.5) * w * 0.58;
    if (rnd() < 0.8) k.box(0.62, 0.24, 0.06, { color: rnd() < 0.7 ? 0xffe2b0 : glow, glow: 0.9 + rnd(), at: [x, -4.4 - (i % 2) * 0.62, z + 2.62], bevel: 0 });
  }
  k.box(w * 0.6, 0.09, 0.08, { color: glow, glow: 1.8, at: [s.x, -3.72, z + 2.78], bevel: 0 });
  for (const e of [-1, 1]) {
    const x = s.x + e * w * 0.3;
    truss(k, [x, -6, z - 0.4], [x + e * 2.4, -30, z - 3], 1.7, 2.6);
    beacon(k, x + e * 0.8, -11, z + 0.9);
    // Radiadores: alas finas con el canto al rojo.
    k.group({ at: [s.x + e * (w * 0.5 + 1.2), -7.4, z - 5], rot: [0, 0, e * 0.16] }, () => {
      k.box(6.4, 0.12, 7.5, { ...PANEL, bevel: 0 });
      for (let i = 0; i < 5; i++) k.box(6.1, 0.05, 0.16, { color: 0xff6a30, glow: 0.9, at: [0, 0.08, -3 + i * 1.5], bevel: 0 });
      k.limb([-e * 3.2, 0, 0], [-e * 6, 0.6, 0], 0.4, { ...STEEL, bevel: 0 });
    });
    // Propulsores de posición.
    k.cyl(0.95, 0.55, 1.3, 14, { ...GUN, at: [s.x + e * w * 0.13, -9.4, z + 0.5] });
    k.cyl(0.78, 0.78, 0.08, 14, { color: 0x6fd0ff, glow: 2.6, at: [s.x + e * w * 0.13, -10.06, z + 0.5] });
  }
};

/** Ala solar: mástil dorado y paños de células azules. */
const wing = (k: Kit, at: V3, w: number, d: number, tilt: number): void => {
  k.group({ at, rot: [0.1, 0, tilt] }, () => {
    k.box(w, 0.1, d, { ...GOLD, bevel: 0 });
    const n = Math.round(w / 2.4);
    const cw = (w - 0.3) / n;
    for (let i = 0; i < n; i++) {
      for (const j of [-1, 1]) {
        k.box(cw - 0.14, 0.05, d / 2 - 0.3, { color: (i + j) % 3 ? 0x1a3a80 : 0x204689, metal: 0.12, rough: 0.6, at: [-w / 2 + 0.15 + (i + 0.5) * cw, 0.07, (j * d) / 4], bevel: 0 });
        k.box(cw - 0.14, 0.02, 0.06, { color: 0xaebfdc, metal: 0.8, rough: 0.3, at: [-w / 2 + 0.15 + (i + 0.5) * cw, 0.1, (j * d) / 4], bevel: 0 });
      }
    }
    k.box(w + 0.6, 0.26, 0.3, { ...STEEL, at: [0, 0.1, 0], bevel: 0 });
    k.box(w - 0.4, 0.06, 0.08, { color: 0x4f8cff, glow: 1.8, at: [0, 0.02, d / 2 + 0.02], bevel: 0 });
  });
};

/** Costilla curva que nace bajo la plataforma y se cierra por encima. Mira hacia el centro (−Z local). */
const rib = (k: Kit, glow: number): void => {
  const p: readonly V3[] = [[0, -9, -1.6], [0, -3.6, 1.6], [0, 1.6, 2.6], [0, 6, 1.7], [0, 9.2, -0.7]];
  for (let i = 0; i < p.length - 1; i++) {
    const w = 1.7 - i * 0.24;
    k.limb(p[i]!, p[i + 1]!, w, { ...PANEL, bevel: 0.14, taper: 0.86 });
    const mid = (j: number): V3 => [0, p[j]![1], p[j]![2] - w * 0.52];
    if (i > 0) k.limb(mid(i), mid(i + 1), 0.16, { color: glow, glow: 2.4, bevel: 0 });
    k.box(w * 1.12, 0.34, w * 1.12, { ...HULL, at: p[i + 1]!, bevel: 0.08 });
  }
  k.group({ at: [0, 9.2, -0.7], rot: [-0.95, 0, 0] }, () => {
    k.cyl(0.62, 0.3, 1.3, 12, { ...GUN, at: [0, 0.6, 0] });
    k.torus(0.46, 0.08, 18, 6, { color: glow, glow: 2.4, at: [0, 0.8, 0] });
    k.ball(0.3, { color: 0xecd2ff, glow: 3.4, at: [0, 1.3, 0], seg: 10, rings: 6 });
  });
};

export const STATION_DECOR: Record<StationSector, (k: Kit) => void> = {
  hangar(k) {
    const glow = EDGE.hangar;
    // Portón por el que entran las naves: dos torres y un dintel. La cortina de energía va aparte.
    for (const e of [-1, 1]) {
      const x = -37.5 + e * 13.4;
      truss(k, [x, -28, 12.2], [x, -1, 12.2], 2.6, 3.4);
      k.box(3.2, 10.4, 3.4, { ...PANEL, at: [x, 4.2, 12.2], bevel: 0.3, taper: [0.82, 0.9] });
      k.box(2.2, 7.2, 0.14, { ...DEEP, at: [x, 3.8, 13.92], rot: [-0.016, 0, 0], bevel: 0.05 });
      for (let i = 0; i < 6; i++) k.box(1.7, 0.16, 0.06, { color: i % 3 ? glow : 0xffffff, glow: i % 3 ? 1.9 : 0.9, at: [x, 1 + i * 1.1, 14.03 - i * 0.018], bevel: 0 });
      k.box(0.24, 8.6, 0.24, { color: glow, glow: 2.6, at: [x - e * 1.62, 4.2, 12.4], bevel: 0 });
      beacon(k, x, 9.7, 13.2);
    }
    k.box(29, 1.7, 3, { ...HULL, at: [-37.5, 9.6, 11.9], bevel: 0.24 });
    k.box(24, 0.16, 0.1, { color: glow, glow: 2.4, at: [-37.5, 8.9, 13.42], bevel: 0 });
    for (let i = 0; i < 9; i++) k.box(1.2, 0.5, 0.16, { color: i % 2 ? 0x20242c : PAL.yellow, metal: 0.3, rough: 0.5, at: [-46.3 + i * 2.2, 9.75, 13.42], bevel: 0 });
    // Pasillo de luces de aproximación que se pierde hacia el norte.
    k.box(9, 0.3, 26, { ...DEEP, at: [-37.5, -2.2, -2], bevel: 0 });
    for (let i = 0; i < 7; i++) for (const e of [-1, 1]) k.box(0.9, 0.1, 0.4, { color: i % 2 ? 0xffffff : glow, glow: 2.2, at: [-37.5 + e * 3.6, -2, 9 - i * 3.5], bevel: 0 });
    // Muelle bajo al oeste, con una lanzadera amarrada.
    k.box(9, 0.5, 13, { ...GUN, at: [-61.5, -3.6, 29], bevel: 0.1 });
    truss(k, [-61.5, -4, 29], [-56, -14, 29], 1.4);
    for (const z of [23.2, 34.8]) k.box(8.4, 0.08, 0.16, { color: glow, glow: 1.8, at: [-61.5, -3.32, z], bevel: 0 });
    k.group({ at: [-61.8, -2.1, 29], rot: [0, 0.12, 0] }, () => {
      k.box(2.6, 1.5, 6.6, { ...HULL, bevel: 0.5, taper: [0.8, 0.86] });
      k.box(1.7, 0.7, 1.7, { color: 0x0e1a28, metal: 0.8, rough: 0.1, at: [0, 0.5, 2.5], bevel: 0.24, taper: [0.7, 0.5] });
      k.mirrorX(() => {
        k.box(2.3, 0.16, 2.4, { color: 0xd9632a, metal: 0.4, rough: 0.42, at: [2.1, 0, -1.2], bevel: 0.05, taper: [1, 0.7] });
        k.cyl(0.6, 0.5, 1.7, 14, { ...GUN, at: [1.4, 0.2, -2.6], rot: [Math.PI / 2, 0, 0] });
        k.cyl(0.46, 0.46, 0.1, 14, { color: 0x6fd0ff, glow: 2.2, at: [1.4, 0.2, -3.48], rot: [Math.PI / 2, 0, 0] });
      });
      k.box(0.3, 1.2, 1.4, { color: 0xd9632a, metal: 0.4, rough: 0.42, at: [0, 1, -2.4], bevel: 0.06, taper: [1, 0.6] });
    });
  },

  montaje(k) {
    const glow = EDGE.montaje;
    // Raíl del que cuelgan los robots a medio montar (los robots se mueven: van aparte).
    for (const x of [-13.6, 4.5, 22.6]) {
      truss(k, [x, -26, 14.6], [x, 6.6, 14.6], 1.3, 1.9);
      k.box(1.7, 0.7, 2.4, { ...PANEL, at: [x, 6.9, 14.9], bevel: 0.12 });
      beacon(k, x, 7.5, 14.9, 0xffb02e);
    }
    k.box(38.4, 0.7, 0.9, { ...GUN, at: [4.5, 6.4, 15.6], bevel: 0.08 });
    k.box(38, 0.09, 0.1, { color: glow, glow: 2.2, at: [4.5, 6.62, 16.08], bevel: 0 });
    for (let i = 0; i < 16; i++) k.box(0.7, 0.36, 0.06, { color: i % 2 ? 0x20242c : PAL.yellow, metal: 0.3, rough: 0.5, at: [-12.6 + i * 2.28, 6.3, 16.08], bevel: 0 });
    // Tolvas y silos que alimentan la línea.
    for (const [x, hue] of [[-7.4, 0xd9632a], [0.4, 0x2f6f9c], [9.2, 0xd9632a], [16.6, 0x2f6f9c]] as const) {
      k.lathe([[0.5, -2.6], [1.7, -0.6], [1.9, 0], [1.9, 3.1], [1.5, 3.7], [0, 3.9]], 16, { ...HULL, at: [x, 0, 11.6] });
      k.torus(1.93, 0.1, 24, 6, { color: hue, metal: 0.4, rough: 0.45, at: [x, 2.3, 11.6] });
      k.torus(1.93, 0.05, 24, 6, { color: glow, glow: 1.6, at: [x, 0.7, 11.6] });
      k.limb([x, -2.6, 11.6], [x, -14, 11.6], 0.9, { ...DEEP, bevel: 0 });
    }
    k.limb([-10, 1.7, 13.2], [19.4, 1.7, 13.2], 0.5, { color: 0x8a5a34, metal: 0.78, rough: 0.36, round: true });
    k.limb([-10, 0.9, 13.4], [19.4, 0.9, 13.4], 0.32, { color: 0x4f6478, metal: 0.78, rough: 0.36, round: true });
    // Almacén de piezas un piso más abajo, al este.
    k.box(9, 0.5, 9, { ...GUN, at: [29, -5, 37], bevel: 0.1 });
    truss(k, [29, -5.4, 37], [26, -20, 35], 1.5);
    const rnd = seeded(77);
    for (let i = 0; i < 9; i++) {
      const [x, z] = [26.2 + (i % 3) * 2.8, 34.4 + Math.floor(i / 3) * 2.6];
      const h = 0.8 + rnd() * 1.2;
      k.box(1.9, h, 1.7, { color: [0x2f6f9c, 0xc9952e, 0x5c687a][i % 3]!, metal: 0.4, rough: 0.5, at: [x, -4.75 + h / 2, z], bevel: 0.06 });
      k.box(1.3, 0.05, 0.1, { color: glow, glow: 1.4, at: [x, -4.7 + h, z + 0.5], bevel: 0 });
    }
  },

  solar(k) {
    // Las alas de la estación, a ambos lados del campo.
    for (const [x, z, w, tilt] of [[70.5, -1, 21, 0.05], [71.5, 10.5, 23, 0.03], [70, 21.5, 20, 0.06], [16.6, 1.5, 17, -0.05], [15.8, 13, 18, -0.04]] as const) wing(k, [x, -2.6, z], w, 8.6, tilt);
    truss(k, [57, -3.4, 10], [84, -3, 10], 1.5);
    truss(k, [28.5, -3.4, 7.4], [6, -3, 7.4], 1.4);
    // Mástil de instrumentos al noroeste.
    truss(k, [26.4, -14, -9.4], [26.4, 5.4, -9.4], 1.1, 1.6);
    k.box(1.7, 0.4, 1.7, { ...HULL, at: [26.4, 5.6, -9.4], bevel: 0.08 });
    for (const e of [-1, 1]) {
      k.limb([26.4, 4.4, -9.4], [26.4 + e * 2.4, 5.4, -9.4], 0.14, { ...STEEL, bevel: 0 });
      k.box(1.1, 1.1, 0.1, { ...GOLD, at: [26.4 + e * 2.5, 5.7, -9.3], rot: [-0.4, 0, 0], bevel: 0.02 });
    }
    beacon(k, 26.4, 6, -9.4);
    // Faro de aviso de meteoros al noreste.
    truss(k, [58.6, -14, -8.4], [58.6, 4.6, -8.4], 1.1, 1.6);
    k.cyl(0.8, 0.6, 0.6, 14, { ...HULL, at: [58.6, 4.9, -8.4] });
    k.torus(0.72, 0.12, 20, 6, { color: 0xff5a30, glow: 2.6, at: [58.6, 5.2, -8.4] });
    beacon(k, 58.6, 5.6, -8.4, 0xff5a30);
  },

  criolab(k) {
    const ice = EDGE.criolab;
    // Esferas de refrigerante tras las cápsulas.
    for (const [x, r] of [[23.6, 2.6], [31.4, 3.1], [40.6, 3.1], [48.4, 2.6]] as const) {
      const z = -50.2;
      k.ball(r, { ...HULL, color: 0x74818f, at: [x, 1.2, z], seg: 20, rings: 12 });
      k.torus(r * 1.01, 0.13, 32, 6, { ...STEEL, at: [x, 1.2, z] });
      k.torus(r * 0.86, 0.07, 28, 6, { color: ice, glow: 1.8, at: [x, 1.2 + r * 0.54, z] });
      k.cyl(r * 0.36, r * 0.3, 0.5, 14, { ...GUN, at: [x, 1.2 + r, z] });
      truss(k, [x, -24, z], [x, -1, z], 1.8, 2.8);
      k.limb([x, 0.4, z + r], [x, 0.4, -45.4], 0.46, { ...STEEL, round: true });
      beacon(k, x + 0.4, 1.7 + r, z, 0x8cf0ff);
    }
    k.limb([20, 0.4, -46.6], [52, 0.4, -46.6], 0.6, { color: 0xb9c6d2, metal: 0.7, rough: 0.3, round: true });
    k.limb([20, -0.5, -46.9], [52, -0.5, -46.9], 0.4, { color: 0x3f7f98, metal: 0.7, rough: 0.3, round: true });
    // Conducto que baja en espiral al este, con anillos de escarcha.
    for (let i = 0; i < 10; i++) {
      const [a, b] = [i * 0.55, (i + 1) * 0.55];
      const at = (t: number, y: number): V3 => [57.6 + Math.sin(t) * 2.6, y, -31 + Math.cos(t) * 2.6];
      k.limb(at(a, 0.6 - i * 1.5), at(b, -0.9 - i * 1.5), 0.62, { ...(i % 2 ? HULL : PANEL), round: true });
    }
    truss(k, [57.6, -24, -31], [57.6, 1.2, -31], 1.2, 1.9);
    k.box(2.6, 0.5, 2.6, { ...HULL, at: [57.6, 1.4, -31], bevel: 0.1 });
    k.torus(1, 0.08, 24, 6, { color: ice, glow: 2.2, at: [57.6, 1.7, -31] });
  },

  nucleo(k) {
    const glow = EDGE.nucleo;
    // Garras que confinan el reactor. Ninguna al sur: taparía la arena.
    const [cx, cz] = [-19.5, -22.5];
    for (const a of [180, 142, 218, 104, 256]) {
      const t = (a * Math.PI) / 180;
      const r = a === 180 || a === 104 || a === 256 ? 24 : 23.4;
      k.group({ at: [cx + Math.sin(t) * r, 0, cz + Math.cos(t) * r], rot: [0, t, 0] }, () => rib(k, glow));
    }
    // Anillo de contención bajo la plataforma, asomando por los chaflanes.
    k.torus(24.6, 0.7, 64, 8, { ...PANEL, at: [cx, -3.4, cz] });
    k.torus(24.6, 0.16, 64, 5, { color: glow, glow: 2, at: [cx, -2.66, cz] });
    for (let i = 0; i < 16; i++) {
      const t = ((i + 0.5) / 16) * TAU;
      k.group({ at: [cx + Math.sin(t) * 24.6, -3.4, cz + Math.cos(t) * 24.6], rot: [0, t, 0] }, () => k.box(1.5, 1.8, 1.8, { ...HULL, bevel: 0.14 }));
    }
    // Pozo del reactor: se ve por el canto sur.
    k.cyl(5.4, 6.4, 11, 20, { ...DEEP, at: [cx, -9, cz], flat: true });
    for (let i = 0; i < 4; i++) k.torus(6.3 - i * 0.26, 0.14, 36, 5, { color: glow, glow: 1.8, at: [cx, -5 - i * 2.4, cz] });
  },
};
