import { CELL } from '../../game/config';
import type { Level, Prop, SlumProp } from '../../game/level';
import { seeded } from '../../game/math';
import type { Kit } from '../Kit';
import { towerOf } from './tower';

/*
 * Objetos fijos de Barrio Cero. Las aspas, los conos de los altavoces y los
 * hologramas se mueven: están en `slumExtras.ts`.
 */

const DEEP = { color: 0x1a1a26, metal: 0.55, rough: 0.6 } as const;
const BLACK = { color: 0x12131a, metal: 0.4, rough: 0.6 } as const;
const GUN = { color: 0x383c50, metal: 0.72, rough: 0.42 } as const;
const STEEL = { color: 0x808ba3, metal: 0.82, rough: 0.34 } as const;
const RUST = { color: 0x7a4632, metal: 0.5, rough: 0.66 } as const;
const PALE = { color: 0xaab2c2, metal: 0.4, rough: 0.5 } as const;

/** Los neones del barrio. */
export const TUBES = [0xff2f9a, 0x22e6ff, 0xffb02e, 0xb04dff, 0xff3b4a, 0x3dffb0] as const;
export const tube = (n: number): number => TUBES[n % TUBES.length]!;

type Model = (k: Kit, p: Prop, level: Level) => void;

/** Cable que cuelga entre dos puntos. */
const cable = (k: Kit, a: readonly [number, number, number], b: readonly [number, number, number], sag: number, w = 0.045): void => {
  const n = 5;
  const at = (t: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t,
  ];
  for (let i = 0; i < n; i++) k.limb(at(i / n), at((i + 1) / n), w, { ...BLACK, bevel: 0 });
};

/** Farolillo de papel, encendido. */
const lantern = (k: Kit, x: number, y: number, z: number, color = 0xff4a32, r = 0.2): void => {
  k.lathe([[r * 0.45, -r], [r * 0.95, -r * 0.5], [r, 0], [r * 0.95, r * 0.5], [r * 0.45, r]], 8, { color, glow: 1.25, metal: 0, rough: 0.8, at: [x, y, z], smooth: true });
  for (const s of [-1, 1]) k.cyl(r * 0.5, r * 0.5, r * 0.22, 8, { ...BLACK, at: [x, y + s * r, z], bevel: 0 });
};

/** Aparato de aire acondicionado con su rejilla, colgado de una fachada. */
const cooler = (k: Kit, x: number, y: number, z: number): void => {
  k.box(0.78, 0.52, 0.4, { ...PALE, at: [x, y, z + 0.18], bevel: 0.04 });
  k.cyl(0.19, 0.19, 0.03, 12, { ...BLACK, at: [x - 0.14, y, z + 0.39], rot: [Math.PI / 2, 0, 0], bevel: 0 });
  k.box(0.16, 0.34, 0.03, { ...GUN, at: [x + 0.24, y, z + 0.385], bevel: 0 });
};

// ------------------------------------------------------------- cápsula

/** La cápsula en sí, de pie y con el origen en la base. */
const pod = (k: Kit): void => {
  const skin = { color: 0xc9d2de, metal: 0.5, rough: 0.34 } as const;
  const trim = { color: 0xe06a22, metal: 0.35, rough: 0.45 } as const;
  // Escudo térmico, cuerpo y ojiva.
  k.lathe([[0.5, 0.05], [1.02, 0.2], [1.2, 0.46], [1.2, 0.6]], 18, { ...BLACK });
  k.lathe([[1.2, 0.58], [1.18, 1.3], [1.02, 2.1], [0.66, 2.72], [0.3, 2.95], [0, 2.98]], 18, { ...skin, smooth: true });
  k.torus(1.2, 0.07, 30, 6, { ...trim, at: [0, 0.66, 0] });
  k.torus(1.13, 0.045, 30, 6, { color: 0x22e6ff, glow: 2.2, at: [0, 1.62, 0] });
  // Escotilla con ventanilla, mirando al sur.
  k.group({ at: [0, 1.28, 1.06], rot: [-0.1, 0, 0] }, () => {
    k.box(0.98, 1.3, 0.24, { ...trim, bevel: 0.1 });
    k.box(0.78, 1.1, 0.26, { ...skin, at: [0, 0, 0.02], bevel: 0.08 });
    k.cyl(0.25, 0.25, 0.08, 16, { color: 0x9ff2ff, glow: 1.9, at: [0, 0.24, 0.14], rot: [Math.PI / 2, 0, 0] });
    k.box(0.4, 0.07, 0.06, { color: 0x3dffb0, glow: 2.6, at: [0, -0.3, 0.16], bevel: 0 });
  });
  // Propulsores laterales y patines.
  k.radial(4, () => {
    k.box(0.44, 1.1, 0.36, { ...GUN, at: [0, 0.95, 1.2], bevel: 0.08, taper: 0.72 });
    k.cyl(0.2, 0.13, 0.26, 10, { ...BLACK, at: [0, 0.3, 1.24] });
    k.box(0.24, 0.07, 0.05, { color: 0xffb02e, glow: 1.9, at: [0, 1.22, 1.36], bevel: 0 });
  }, Math.PI / 4);
  k.cyl(0.1, 0.05, 0.3, 8, { ...STEEL, at: [0, 3.1, 0] });
  k.ball(0.09, { color: 0xff3a30, glow: 4, at: [0, 3.28, 0], seg: 8, rings: 6 });
};

/** Cápsula de escape: en la estación espera en su lanzadera; en el barrio, ya ha caído. */
const escape: Model = (k, _p, level) => {
  if (level.id !== 'barrio') {
    k.group({ at: [0, 0.12, 0] }, () => pod(k));
    return;
  }
  // Clavada de lado entre losas levantadas, con la escotilla abierta.
  k.group({ at: [0.12, -0.42, -0.1], rot: [-0.3, 0.35, 0.38] }, () => pod(k));
  const rnd = seeded(11);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rnd() * 0.3;
    const r = 1.16 + rnd() * 0.22;
    k.box(0.5 + rnd() * 0.4, 0.16, 0.44 + rnd() * 0.3, {
      color: 0x2c2b38, metal: 0.25, rough: 0.8, at: [Math.sin(a) * r, 0.12 + rnd() * 0.14, Math.cos(a) * r], rot: [0.5 + rnd() * 0.3, a, 0], bevel: 0.03,
    });
  }
  k.cyl(1.28, 1.2, 0.05, 16, { color: 0x0c0b10, metal: 0.1, rough: 0.95, at: [0, 0.03, 0], bevel: 0 });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + 0.4;
    k.limb([Math.sin(a) * 0.9, 0.07, Math.cos(a) * 0.9], [Math.sin(a + 0.3) * 1.42, 0.05, Math.cos(a + 0.3) * 1.42], 0.05, { color: 0xff6a1e, glow: 2, bevel: 0 });
  }
};

// ----------------------------------------------------------------- calle

/** Local de la calle: bajo con cortinas, pisos añadidos a golpe de contenedor y una azotea atestada. */
const local: Model = (k, p, level) => {
  const rnd = seeded(p.seed * 23 + 9);
  const w = p.w * CELL;
  const { h, d, z: back } = towerOf(p, level);
  const tone = [0x322b42, 0x2a3040, 0x3c2c38, 0x28363c][p.seed % 4]!;
  const a = tube(p.seed);
  const b = tube(p.seed + 2);
  k.group({ at: [0, 0, back] }, () => {
    const f = d / 2;
    k.box(w - 0.04, h, d, { color: tone, metal: 0.3, rough: 0.66, at: [0, h / 2, 0], bevel: 0.08 });
    // Bajo: cada hueco es una tienda, un taller cerrado o una puerta.
    const bays = Math.max(3, Math.round(w / 2.3));
    const bw = w / bays;
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (i + 0.5) * bw;
      const hue = i % 2 ? a : b;
      const kind = rnd();
      k.box(bw - 0.3, 2, 0.1, { ...BLACK, at: [x, 1.05, f + 0.02], bevel: 0 });
      if (kind < 0.66) {
        // Interior encendido, estantes y cortinilla de tela.
        k.box(bw - 0.5, 1.5, 0.05, { color: kind < 0.34 ? 0xffb874 : hue, glow: 0.85, at: [x, 1.05, f + 0.06], bevel: 0 });
        for (let j = 0; j < 2; j++) k.box(bw - 0.6, 0.06, 0.08, { ...BLACK, at: [x, 0.66 + j * 0.42, f + 0.1], bevel: 0 });
        for (let j = 0; j < 4; j++) k.box(0.13, 0.2, 0.06, { color: tube(j + p.seed), glow: 0.5, at: [x - bw * 0.3 + j * bw * 0.2, 0.8 + (j % 2) * 0.42, f + 0.12], bevel: 0 });
        const strips = 5;
        for (let j = 0; j < strips; j++) {
          k.box((bw - 0.44) / strips - 0.05, 0.52, 0.03, { color: kind < 0.34 ? 0xa31f2c : 0x24418a, metal: 0.05, rough: 0.8, at: [x + (j - 2) * ((bw - 0.44) / strips), 1.66, f + 0.2 + (j % 2) * 0.03], bevel: 0 });
        }
      } else if (kind < 0.86) {
        for (let j = 0; j < 7; j++) k.box(bw - 0.44, 0.19, 0.06, { ...(j % 3 ? GUN : RUST), at: [x, 0.28 + j * 0.25, f + 0.06 + (j % 2) * 0.02], bevel: 0 });
        k.box(0.5, 0.12, 0.05, { color: 0xff3b4a, glow: 1.8, at: [x, 2.0, f + 0.1], bevel: 0 });
      } else {
        k.box(0.9, 1.7, 0.08, { ...RUST, at: [x, 0.95, f + 0.06], bevel: 0.03 });
        k.box(1, 0.07, 0.07, { color: hue, glow: 2.4, at: [x, 1.9, f + 0.1], bevel: 0 });
        k.box(0.12, 0.16, 0.05, { color: 0x3dffb0, glow: 2.2, at: [x + 0.6, 1.1, f + 0.1], bevel: 0 });
      }
      k.box(0.24, 2.3, 0.3, { ...DEEP, at: [x - bw / 2, 1.15, f + 0.04], bevel: 0.03 });
      if (rnd() < 0.8) lantern(k, x + bw * 0.26, 2.02, f + 0.74, rnd() < 0.6 ? 0xff4a32 : 0xffc07a);
    }
    // Marquesina de chapa con tubo debajo.
    k.box(w + 0.16, 0.12, 1, { ...GUN, at: [0, 2.42, f + 0.42], rot: [0.12, 0, 0], bevel: 0.03 });
    k.box(w, 0.07, 0.07, { color: a, glow: 3, at: [0, 2.33, f + 0.9], bevel: 0 });

    // Pisos añadidos: cajas que sobresalen sin orden, con ventanas y trastos.
    let x = -w / 2;
    while (x < w / 2 - 0.9) {
      const mw = Math.min(w / 2 - x, 1.7 + rnd() * 1.6);
      let y = 2.7;
      while (y < h - 1) {
        const mh = Math.min(h - y, 1.35 + rnd() * 0.8);
        const out = rnd() * 0.5;
        const c = [tone, 0x3f4458, 0x4a3440, 0x2c4048, 0x54462f][Math.floor(rnd() * 5)]!;
        k.box(mw - 0.08, mh - 0.07, 0.5 + out, { color: c, metal: 0.45, rough: 0.55, at: [x + mw / 2, y + mh / 2, f + out / 2], bevel: 0.05 });
        const face = f + 0.25 + out;
        const lit = rnd();
        const glass = lit < 0.5 ? [0xffcf96, 0x9fdcff, a, b][Math.floor(rnd() * 4)]! : 0x0e1119;
        k.box(mw * 0.62, mh * 0.46, 0.04, { color: glass, glow: lit < 0.5 ? 0.75 : 0, metal: 0.6, rough: 0.2, at: [x + mw / 2, y + mh * 0.54, face + 0.02], bevel: 0 });
        k.box(mw * 0.05, mh * 0.48, 0.06, { ...BLACK, at: [x + mw / 2, y + mh * 0.54, face + 0.03], bevel: 0 });
        if (lit >= 0.5 && rnd() < 0.55) cooler(k, x + mw * 0.5, y + mh * 0.4, face);
        else if (rnd() < 0.3) k.box(mw * 0.8, 0.06, 0.06, { color: rnd() < 0.5 ? a : b, glow: 2.2, at: [x + mw / 2, y + 0.1, face + 0.03], bevel: 0 });
        y += mh;
      }
      x += mw;
    }
    // Bajantes y manojo de cables.
    for (const s of [-1, 1]) k.limb([s * (w / 2 - 0.24), 0.1, f + 0.3], [s * (w / 2 - 0.24), h - 0.3, f + 0.3], 0.14, { ...RUST, round: true });
    for (let i = 0; i < 3; i++) cable(k, [-w / 2 + 0.3, h - 0.5 - i * 0.16, f + 0.5], [w / 2 - 0.3, h - 0.9 - i * 0.2, f + 0.56], 0.5 + i * 0.16);

    // Azotea.
    k.box(w + 0.1, 0.24, d + 0.1, { ...DEEP, at: [0, h, 0], bevel: 0.05 });
    k.box(w - 0.3, 0.07, 0.08, { color: b, glow: 2.8, at: [0, h + 0.08, f + 0.07], bevel: 0 });
    for (let i = 0; i < 4; i++) {
      const rx = (rnd() - 0.5) * (w - 2);
      const rz = (rnd() - 0.5) * (d - 1.6);
      const kind = rnd();
      if (kind < 0.34) {
        k.box(1.2, 0.66, 0.9, { ...PALE, at: [rx, h + 0.45, rz], bevel: 0.05 });
        k.cyl(0.32, 0.32, 0.05, 12, { ...BLACK, at: [rx, h + 0.8, rz], bevel: 0 });
      } else if (kind < 0.62) {
        k.cyl(0.52, 0.52, 1, 12, { ...RUST, at: [rx, h + 0.7, rz] });
        k.torus(0.53, 0.04, 16, 4, { color: a, glow: 1.6, at: [rx, h + 0.95, rz] });
      } else {
        k.limb([rx, h, rz], [rx, h + 1.9 + rnd(), rz], 0.07, { ...STEEL, bevel: 0 });
        for (let j = 0; j < 3; j++) k.box(0.8 - j * 0.2, 0.04, 0.04, { ...STEEL, at: [rx, h + 1 + j * 0.34, rz], bevel: 0 });
      }
    }
  });
};

/** Puesto del mercado nocturno: toldo de tela, plancha humeante y taburetes. */
const puesto: Model = (k, p) => {
  const rnd = seeded(p.seed * 7 + 1);
  const w = p.w * CELL - 0.24;
  const d = p.d * CELL;
  const a = tube(p.seed);
  // Lona fina: los farolillos la encienden por debajo.
  const cloth = { color: [0xc01c40, 0x1c62b4, 0xb4600e, 0x7a2cb8][p.seed % 4]!, glow: 0.24, metal: 0.05, rough: 0.75 };
  const band = { color: 0x2a2342, metal: 0.05, rough: 0.75 };
  k.box(w, 0.12, d - 0.3, { ...BLACK, at: [0, 0.06, 0], bevel: 0 });
  // Mostrador en U.
  k.box(w - 0.2, 0.92, 0.62, { color: 0x4a3140, metal: 0.25, rough: 0.6, at: [0, 0.5, 0.62], bevel: 0.05 });
  k.box(w, 0.08, 0.9, { ...STEEL, at: [0, 1, 0.66], bevel: 0.02 });
  k.box(w - 0.5, 0.36, 0.04, { color: a, glow: 0.75, at: [0, 0.56, 0.94], bevel: 0 });
  for (let i = 0; i < 5; i++) k.box(0.05, 0.4, 0.06, { ...BLACK, at: [-w / 2 + 0.5 + (i * (w - 1)) / 4, 0.56, 0.95], bevel: 0 });
  // Trastienda con neveras.
  k.box(w - 0.1, 1.9, 0.5, { ...DEEP, at: [0, 0.95, -d / 2 + 0.42], bevel: 0.04 });
  for (let i = 0; i < 3; i++) k.box(w / 3 - 0.3, 1.1, 0.05, { color: i === p.seed % 3 ? a : 0x9fdcff, glow: 0.7, at: [(i - 1) * (w / 3), 1.1, -d / 2 + 0.69], bevel: 0 });
  // Ollas, plancha y cuencos.
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + 0.6 + (i * (w - 1.2)) / 3;
    if (rnd() < 0.55) {
      k.cyl(0.2, 0.24, 0.28, 12, { ...STEEL, at: [x, 1.18, 0.55] });
      k.cyl(0.2, 0.2, 0.03, 12, { color: 0xffa040, glow: 1.5, at: [x, 1.32, 0.55], bevel: 0 });
    } else {
      k.box(0.6, 0.07, 0.4, { ...BLACK, at: [x, 1.07, 0.55], bevel: 0 });
      for (let j = -1; j <= 1; j++) k.box(0.12, 0.05, 0.3, { color: 0xff5a24, glow: 1.3, at: [x + j * 0.18, 1.12, 0.55], bevel: 0 });
    }
  }
  // Toldo a rayas, inclinado hacia la cámara.
  k.mirrorX(() => k.limb([w / 2 - 0.08, 0, 0.95], [w / 2 - 0.08, 2, 0.95], 0.09, { ...GUN, bevel: 0 }));
  k.group({ at: [0, 2.16, 0.1], rot: [0.2, 0, 0] }, () => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const sw = (w + 0.3) / n;
      k.box(sw, 0.06, d - 0.2, { ...(i % 2 ? band : cloth), at: [-(w + 0.3) / 2 + (i + 0.5) * sw, 0, 0], bevel: 0 });
      k.box(sw - 0.05, 0.24, 0.04, { ...(i % 2 ? band : cloth), at: [-(w + 0.3) / 2 + (i + 0.5) * sw, -0.12, d / 2 - 0.1], bevel: 0 });
    }
    k.box(w + 0.3, 0.06, 0.06, { color: a, glow: 2.8, at: [0, 0.06, d / 2 - 0.1], bevel: 0 });
  });
  for (let i = 0; i < 4; i++) lantern(k, -w / 2 + 0.5 + (i * (w - 1)) / 3, 1.62, 1.28, i % 2 ? 0xffc07a : 0xff4a32, 0.17);
};

const farol: Model = (k, p) => {
  const a = tube(p.seed + 1);
  k.cyl(0.42, 0.32, 0.32, 8, { ...DEEP, at: [0, 0.16, 0], flat: true });
  k.torus(0.36, 0.035, 16, 4, { color: a, glow: 2.4, at: [0, 0.3, 0] });
  k.cyl(0.13, 0.09, 2.9, 8, { ...GUN, at: [0, 1.6, 0] });
  for (let i = 0; i < 3; i++) k.torus(0.13, 0.03, 10, 4, { color: a, glow: 1.6, at: [0, 0.9 + i * 0.5, 0] });
  // Dos brazos curvos con pantalla y un cartelito.
  k.mirrorX(() => {
    k.limb([0, 2.7, 0], [0.5, 3.04, 0.08], 0.08, { ...GUN, bevel: 0 });
    k.limb([0.5, 3.04, 0.08], [0.92, 2.96, 0.16], 0.08, { ...GUN, bevel: 0 });
    k.box(0.5, 0.09, 0.3, { ...DEEP, at: [0.94, 2.92, 0.16], bevel: 0.02 });
    k.box(0.42, 0.04, 0.22, { color: 0xeaf4ff, glow: 3.2, at: [0.94, 2.86, 0.16], bevel: 0 });
  });
  k.box(0.34, 0.8, 0.1, { ...BLACK, at: [0, 1.9, 0.16], bevel: 0.02 });
  for (let i = 0; i < 3; i++) k.box(0.22, 0.14, 0.03, { color: i % 2 ? 0xffffff : a, glow: 1.5, at: [0, 1.66 + i * 0.24, 0.22], bevel: 0 });
};

// --------------------------------------------------------------- azotea

/** Climatizador industrial. Las dos aspas van aparte. */
const clima: Model = (k, p) => {
  const a = tube(p.seed + 3);
  k.box(2.8, 0.2, 2.7, { ...DEEP, at: [0, 0.1, 0], bevel: 0 });
  k.box(2.64, 0.86, 2.5, { color: 0x6d7488, metal: 0.5, rough: 0.5, at: [0, 0.6, 0], bevel: 0.08 });
  for (let i = 0; i < 9; i++) k.box(0.18, 0.56, 0.06, { ...BLACK, at: [-1.04 + i * 0.26, 0.6, 1.25], bevel: 0 });
  k.box(2.3, 0.06, 0.05, { color: a, glow: 2, at: [0, 0.96, 1.27], bevel: 0 });
  for (const x of [-0.62, 0.62]) {
    k.cyl(0.56, 0.56, 0.14, 20, { ...BLACK, at: [x, 1.06, 0], bevel: 0.01 });
    k.torus(0.56, 0.05, 22, 5, { ...STEEL, at: [x, 1.13, 0] });
  }
  k.limb([1.32, 0.5, -0.8], [1.32, 0.5, 0.9], 0.2, { ...RUST, round: true });
  k.box(0.36, 0.26, 0.06, { color: 0xffd23a, metal: 0.2, rough: 0.5, at: [-0.9, 0.86, 1.28], bevel: 0 });
};

/** Depósito de agua sobre patas, como los de las azoteas viejas. */
const deposito: Model = (k, p) => {
  const a = tube(p.seed + 1);
  k.radial(4, () => {
    k.limb([0, 0, 1.24], [0, 1.1, 0.94], 0.2, { ...RUST, bevel: 0.03 });
    k.limb([0.1, 0.2, 1.18], [0.86, 0.95, 0.36], 0.08, { ...RUST, bevel: 0 });
  }, Math.PI / 4);
  k.cyl(1.22, 1.22, 0.14, 16, { ...DEEP, at: [0, 1.12, 0] });
  k.cyl(1.14, 1.1, 1.5, 16, { color: 0x55404a, metal: 0.35, rough: 0.6, at: [0, 1.94, 0], bevel: 0.03 });
  for (const y of [1.44, 2.44]) k.torus(1.13, 0.05, 22, 5, { ...STEEL, at: [0, y, 0] });
  k.torus(1.14, 0.045, 24, 5, { color: a, glow: 2.4, at: [0, 1.94, 0] });
  k.cyl(1.24, 0.12, 0.5, 16, { ...GUN, at: [0, 2.94, 0], bevel: 0.02 });
  k.ball(0.1, { color: 0xff3a30, glow: 4, at: [0, 3.26, 0], seg: 8, rings: 6 });
  k.limb([0.9, 0, 0.9], [0.9, 1.3, 0.9], 0.12, { ...STEEL, round: true });
};

/** Pararrayos: mástil con aisladores. El rayo prefiere caer aquí. */
const pararrayos: Model = (k) => {
  k.box(1.1, 0.3, 1.1, { ...DEEP, at: [0, 0.15, 0], bevel: 0.05 });
  k.box(0.9, 0.1, 0.9, { color: 0xffd23a, metal: 0.2, rough: 0.5, at: [0, 0.32, 0], bevel: 0.02 });
  k.cyl(0.24, 0.16, 1.3, 10, { ...GUN, at: [0, 0.98, 0] });
  for (let i = 0; i < 4; i++) k.cyl(0.34 - i * 0.03, 0.3 - i * 0.03, 0.1, 12, { color: 0xb9c6de, metal: 0.1, rough: 0.25, at: [0, 0.8 + i * 0.24, 0] });
  k.torus(0.4, 0.06, 20, 6, { color: 0x8fd8ff, glow: 2.2, at: [0, 1.78, 0] });
  k.cyl(0.09, 0.03, 2.5, 8, { ...STEEL, at: [0, 3.0, 0] });
  k.radial(3, () => k.limb([0, 2.6, 0], [0, 3.3, 0.34], 0.05, { ...STEEL, bevel: 0 }));
  k.ball(0.11, { color: 0xcfefff, glow: 4, at: [0, 4.28, 0], seg: 8, rings: 6 });
};

/** Valla publicitaria: el anuncio lo pone `Signs`. */
const valla: Model = (k, p) => {
  const w = p.w * CELL - 0.2;
  const a = tube(p.seed);
  k.box(w, 0.3, 0.8, { ...DEEP, at: [0, 0.15, 0], bevel: 0.04 });
  k.mirrorX(() => {
    k.box(0.2, 2.7, 0.2, { ...GUN, at: [w / 2 - 0.3, 1.4, -0.3], bevel: 0.03 });
    k.limb([w / 2 - 0.3, 0.3, 0.3], [w / 2 - 0.3, 1.5, -0.25], 0.12, { ...GUN, bevel: 0 });
  });
  k.group({ at: [0, 1.86, -0.12], rot: [-0.42, 0, 0] }, () => {
    k.box(w, 1.95, 0.18, { ...BLACK, bevel: 0.04 });
    k.box(w + 0.06, 0.08, 0.24, { color: a, glow: 2.8, at: [0, 1, 0], bevel: 0 });
    k.box(w + 0.06, 0.08, 0.24, { color: a, glow: 2.8, at: [0, -1, 0], bevel: 0 });
  });
  for (let i = 0; i < 3; i++) k.box(0.36, 0.1, 0.16, { color: 0xeaf4ff, glow: 2.6, at: [(i - 1) * w * 0.3, 0.36, 0.34], bevel: 0 });
};

// ----------------------------------------------------------------- club

const altavoz: Model = (k) => {
  k.box(2.7, 0.2, 2.5, { ...BLACK, at: [0, 0.1, 0], bevel: 0.04 });
  for (const [x, turn] of [[-0.66, 0.1], [0.66, -0.1]] as const) {
    k.group({ at: [x, 0, 0.1], rot: [0, turn, 0] }, () => {
      for (let i = 0; i < 2; i++) {
        k.box(1.22, 1.14, 1.5, { color: 0x1c1b28, metal: 0.3, rough: 0.55, at: [0, 0.78 + i * 1.16, -i * 0.12], bevel: 0.06 });
        k.torus(0.45, 0.05, 22, 5, { color: i ? 0x22e6ff : 0xff2f9a, glow: 2.6, at: [0, 0.78 + i * 1.16, 0.77 - i * 0.12], rot: [Math.PI / 2, 0, 0] });
        k.mirrorX(() => k.box(0.07, 1.0, 0.07, { ...STEEL, at: [0.57, 0.78 + i * 1.16, 0.72 - i * 0.12], bevel: 0 }));
      }
      // Trompeta de agudos, arriba.
      k.box(1.1, 0.36, 1.1, { ...GUN, at: [0, 2.56, -0.2], rot: [0.2, 0, 0], bevel: 0.05 });
      k.box(0.86, 0.14, 0.05, { color: 0xb04dff, glow: 2, at: [0, 2.52, 0.38], rot: [0.2, 0, 0], bevel: 0 });
    });
  }
};

/** Cabina del DJ: mesa curva, platos y un ecualizador que se mueve aparte. */
const cabina: Model = (k, p) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  k.box(w - 0.1, 0.42, d - 0.1, { ...DEEP, at: [0, 0.21, 0], bevel: 0.07 });
  k.box(w - 0.2, 0.06, 0.07, { color: 0xb04dff, glow: 3, at: [0, 0.36, d / 2 - 0.03], bevel: 0 });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.16;
    k.box(0.78, 0.94, 0.4, { color: 0x211d33, metal: 0.45, rough: 0.35, at: [Math.sin(a) * 4.6, 0.88, Math.cos(a) * 4.6 - 3.9], rot: [0, a, 0], bevel: 0.04 });
    k.box(0.6, 0.6, 0.04, { color: i % 2 ? 0xff2f9a : 0xb04dff, glow: 0.9, at: [Math.sin(a) * 4.82, 0.9, Math.cos(a) * 4.82 - 3.9], rot: [0, a, 0], bevel: 0 });
  }
  k.box(4, 0.1, 1, { ...BLACK, at: [0, 1.4, 0.32], bevel: 0.03 });
  for (const x of [-1.1, 1.1]) {
    k.cyl(0.38, 0.38, 0.06, 20, { ...STEEL, at: [x, 1.48, 0.34], bevel: 0.01 });
    k.torus(0.3, 0.025, 20, 4, { color: 0x22e6ff, glow: 2.6, at: [x, 1.52, 0.34] });
  }
  k.box(0.9, 0.08, 0.66, { ...GUN, at: [0, 1.48, 0.34], bevel: 0.02 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.box(0.09, 0.04, 0.09, { color: tube(i + j), glow: 2, at: [-0.3 + i * 0.2, 1.54, 0.18 + j * 0.17], bevel: 0 });
  // Robot pinchadiscos.
  k.box(0.62, 0.66, 0.4, { color: 0xd8d2ee, metal: 0.4, rough: 0.35, at: [0, 1.5, -0.5], bevel: 0.1, taper: 1.14 });
  k.box(0.5, 0.42, 0.44, { ...BLACK, at: [0, 2.06, -0.48], bevel: 0.1 });
  k.box(0.42, 0.12, 0.05, { color: 0xff2f9a, glow: 4, at: [0, 2.08, -0.25], bevel: 0 });
  k.torus(0.3, 0.07, 14, 6, { ...STEEL, at: [0, 2.1, -0.48], rot: [0, 0, Math.PI / 2], arc: [0, Math.PI] });
  k.mirrorX(() => {
    k.limb([0.38, 1.7, -0.48], [0.62, 1.36, -0.14], 0.13, { ...GUN, bevel: 0.02 });
    k.limb([0.62, 1.36, -0.14], [0.96, 1.54, 0.28], 0.12, { color: 0xd8d2ee, metal: 0.4, rough: 0.35, bevel: 0.02 });
  });
  // Arco de focos detrás.
  k.mirrorX(() => k.limb([w / 2 - 0.4, 0.4, -d / 2 + 0.4], [w / 2 - 0.9, 3.5, -d / 2 + 0.3], 0.16, { ...GUN, bevel: 0 }));
  k.limb([-w / 2 + 0.9, 3.5, -d / 2 + 0.3], [w / 2 - 0.9, 3.5, -d / 2 + 0.3], 0.16, { ...GUN, bevel: 0 });
  for (let i = 0; i < 5; i++) k.cyl(0.14, 0.2, 0.26, 10, { color: tube(i), glow: 2.4, at: [-1.6 + i * 0.8, 3.34, -d / 2 + 0.42], rot: [0.9, 0, 0] });
};

const barra: Model = (k, p) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  const rnd = seeded(p.seed + 40);
  k.box(w - 0.42, 0.9, d - 0.2, { color: 0x241c36, metal: 0.3, rough: 0.4, at: [0, 0.46, 0], bevel: 0.05 });
  k.box(w - 0.16, 0.1, d - 0.06, { color: 0x0d0b16, metal: 0.6, rough: 0.12, at: [0, 0.97, 0], bevel: 0.03 });
  for (const s of [-1, 1]) {
    k.box(0.05, 0.07, d - 0.3, { color: 0xff2f9a, glow: 3, at: [s * (w / 2 - 0.1), 0.9, 0], bevel: 0 });
    k.box(0.05, 0.07, d - 0.4, { color: 0x22e6ff, glow: 2, at: [s * (w / 2 - 0.22), 0.12, 0], bevel: 0 });
  }
  const n = Math.round(d / 0.42);
  for (let i = 0; i < n; i++) {
    const z = -d / 2 + 0.5 + (i * (d - 1)) / (n - 1);
    if (rnd() < 0.35) continue;
    const hue = tube(Math.floor(rnd() * 6));
    const x = (rnd() - 0.5) * 0.7;
    k.cyl(0.07, 0.06, 0.26, 8, { color: hue, glow: 0.9, metal: 0.1, rough: 0.1, at: [x, 1.14, z], bevel: 0 });
    k.cyl(0.025, 0.025, 0.14, 6, { color: hue, glow: 0.6, at: [x, 1.32, z], bevel: 0 });
  }
};

const sofa: Model = (k, p) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  const skin = { color: 0x6a1f5c, metal: 0.15, rough: 0.4 } as const;
  const back = p.x < 6 ? -1 : 1;
  k.box(w - 0.2, 0.14, d - 0.2, { ...BLACK, at: [0, 0.09, 0], bevel: 0 });
  k.box(w - 0.14, 0.05, d - 0.14, { color: 0xb04dff, glow: 2.4, at: [0, 0.17, 0], bevel: 0 });
  for (const z of [-1, 1]) k.box(w - 0.36, 0.3, d / 2 - 0.2, { ...skin, at: [-back * 0.06, 0.36, (z * d) / 4], bevel: 0.1 });
  k.box(0.34, 0.66, d - 0.24, { ...skin, color: 0x541848, at: [back * (w / 2 - 0.28), 0.54, 0], bevel: 0.12 });
  for (const z of [-1, 1]) k.box(w - 0.3, 0.46, 0.28, { ...skin, color: 0x541848, at: [0, 0.44, z * (d / 2 - 0.24)], bevel: 0.1 });
};

// ---------------------------------------------------------------- andén

/** Columna del andén con pantallas de horarios. */
const columna: Model = (k, p) => {
  const a = p.seed % 2 ? 0x22e6ff : 0xff2f9a;
  k.box(1.24, 0.3, 1.24, { ...DEEP, at: [0, 0.15, 0], bevel: 0.05 });
  k.box(0.84, 3, 0.84, { color: 0x4b5468, metal: 0.5, rough: 0.42, at: [0, 1.5, 0], bevel: 0.1 });
  k.box(1.06, 0.07, 1.06, { color: a, glow: 2.6, at: [0, 0.34, 0], bevel: 0 });
  k.box(1.06, 0.07, 1.06, { color: a, glow: 2.6, at: [0, 2.62, 0], bevel: 0 });
  k.box(1.3, 0.34, 1.3, { ...GUN, at: [0, 3, 0], bevel: 0.06 });
  for (let i = 0; i < 4; i++) k.box(0.9, 0.22, 0.06, { color: [0xffd23a, 0x10151f][i % 2]!, metal: 0.2, rough: 0.5, at: [0, 0.66 + i * 0.16, 0.42], rot: [0, 0, 0], bevel: 0 });
  // Pantalla inclinada hacia la cámara.
  k.group({ at: [0, 2.02, 0.5], rot: [-0.3, 0, 0] }, () => {
    k.box(1.1, 0.72, 0.1, { ...BLACK, bevel: 0.03 });
    for (let i = 0; i < 4; i++) k.box(0.9 - ((i * 3 + p.seed) % 4) * 0.14, 0.07, 0.03, { color: i ? 0xffb02e : 0xeaf4ff, glow: 1.9, at: [-((i * 3 + p.seed) % 4) * 0.07, 0.22 - i * 0.15, 0.06], bevel: 0 });
  });
};

const banco: Model = (k, p) => {
  const w = p.w * CELL - 0.3;
  for (let i = 0; i < 3; i++) k.box(w, 0.09, 0.24, { ...STEEL, at: [0, 0.5, -0.3 + i * 0.28], bevel: 0.02 });
  k.mirrorX(() => k.box(0.16, 0.46, 0.8, { ...GUN, at: [w / 2 - 0.34, 0.24, 0], bevel: 0.03 }));
  k.box(w - 0.3, 0.04, 0.05, { color: 0x22e6ff, glow: 2.4, at: [0, 0.4, 0.42], bevel: 0 });
  k.box(w, 0.42, 0.09, { ...GUN, at: [0, 0.78, -0.46], rot: [-0.2, 0, 0], bevel: 0.03 });
};

/** Edificio del túnel: los trenes se pierden por sus dos bocas. Sigue hacia el este, fuera del andén. */
const tunel: Model = (k, p, level) => {
  const w = p.w * CELL;
  const d = p.d * CELL;
  const h = 5.6;
  const east = 9;
  const shell = { color: 0x313a4c, metal: 0.5, rough: 0.5 } as const;
  const mouths = level.tracks.filter((t) => t.sector === p.sector).map((t) => t.z - p.z).sort((a, b) => a - b);
  const half = 1.75;
  const top = 3.3;
  const len = w + east;
  const cx = -w / 2 + len / 2;
  // Muros macizos entre las bocas, y dinteles encima de ellas.
  let z0 = -d / 2;
  for (const m of [...mouths, Infinity]) {
    const z1 = m === Infinity ? d / 2 : m - half;
    k.box(len, h, z1 - z0, { ...shell, at: [cx, h / 2, (z0 + z1) / 2], bevel: 0.1 });
    if (m === Infinity) break;
    k.box(len, h - top, half * 2 + 0.1, { ...shell, at: [cx, top + (h - top) / 2, m], bevel: 0 });
    k.box(0.1, 0.05, half * 2, { ...BLACK, at: [-w / 2 + 0.3, 0.03, m], bevel: 0 });
    // Fondo negro del túnel y embocadura encendida.
    k.box(0.1, top, half * 2, { color: 0x04050a, metal: 0, rough: 1, at: [w / 2 + 3.5, top / 2, m], bevel: 0 });
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 - 0.02 + i * 1.5;
      const c = i ? 0x22e6ff : 0xff2f3c;
      for (const s of [-1, 1]) k.box(0.12, top, 0.12, { color: c, glow: i ? 1.3 - i * 0.3 : 2.8, at: [x, top / 2, m + s * (half - 0.04)], bevel: 0 });
      k.box(0.12, 0.12, half * 2, { color: c, glow: i ? 1.3 - i * 0.3 : 2.8, at: [x, top - 0.05, m], bevel: 0 });
    }
    for (let i = 0; i < 6; i++) k.box(0.05, 0.5, 0.34, { color: i % 2 ? 0x14161e : 0xffd23a, metal: 0.2, rough: 0.5, at: [-w / 2 - 0.05, top + 0.36, m - half + 0.3 + i * 0.58], bevel: 0 });
    z0 = m + half;
  }
  // Cubierta: nervios, respiraderos y tubos de luz que siguen las vías.
  k.box(len + 0.2, 0.26, d + 0.2, { ...DEEP, at: [cx, h + 0.08, 0], bevel: 0.05 });
  for (let i = 0; i < 8; i++) k.box(0.3, 0.34, d, { ...GUN, at: [-w / 2 + 0.8 + i * (len / 8), h + 0.3, 0], bevel: 0.04 });
  for (const m of mouths) for (const s of [-1, 1]) k.box(len, 0.08, 0.1, { color: 0x22e6ff, glow: 2.2, at: [cx, h + 0.26, m + s * half], bevel: 0 });
  for (const s of [-1, 1]) k.box(len, 0.1, 0.12, { color: 0xff2f9a, glow: 2.6, at: [cx, h + 0.2, s * (d / 2 + 0.05)], bevel: 0 });
  k.box(0.12, 0.1, d, { color: 0xff2f9a, glow: 2.6, at: [-w / 2 - 0.05, h + 0.2, 0], bevel: 0 });
  for (const [x, z] of [[1, -1.2], [5.6, -2.4], [1.6, d / 2 - 2.4], [6, d / 2 - 3.2], [0.4, -d / 2 + 2]] as const) {
    k.box(1.9, 0.7, 1.5, { ...GUN, at: [x, h + 0.55, z], bevel: 0.07 });
    k.cyl(0.52, 0.52, 0.1, 16, { ...BLACK, at: [x, h + 0.93, z], bevel: 0 });
    k.torus(0.5, 0.05, 18, 5, { ...STEEL, at: [x, h + 0.98, z] });
  }
};

// ----------------------------------------------------------------- cima

/** Guardián de la cima: un perro-león de hierro con los ojos encendidos. */
const guardian: Model = (k, p) => {
  const jade = { color: 0x3c4658, metal: 0.66, rough: 0.34 } as const;
  const gold = { color: 0xd9a441, metal: 0.8, rough: 0.28 } as const;
  const red = 0xff2a3c;
  const turn = p.x < 34.5 ? 0.35 : -0.35;
  k.box(2.9, 0.34, 2.9, { ...DEEP, at: [0, 0.17, 0], bevel: 0.07 });
  k.box(2.5, 0.5, 2.5, { color: 0x2a2230, metal: 0.4, rough: 0.4, at: [0, 0.56, 0], bevel: 0.1, taper: 0.9 });
  k.box(2.56, 0.07, 2.56, { color: red, glow: 2.6, at: [0, 0.36, 0], bevel: 0 });
  k.group({ at: [0, 0.8, -0.12], rot: [0, turn, 0] }, () => {
    k.box(1.06, 0.9, 1.1, { ...jade, at: [0, 0.5, -0.28], bevel: 0.24 });
    k.box(0.96, 0.9, 0.66, { ...jade, at: [0, 0.8, 0.3], bevel: 0.2 });
    k.mirrorX(() => {
      k.limb([0.34, 0.86, 0.46], [0.4, 0.02, 0.72], 0.3, { ...jade, bevel: 0.07 });
      k.box(0.36, 0.16, 0.44, { ...gold, at: [0.41, 0.08, 0.8], bevel: 0.05 });
      k.box(0.3, 0.5, 0.7, { ...jade, at: [0.54, 0.26, -0.4], bevel: 0.12 });
      // Oreja, colmillo y ojo.
      k.box(0.16, 0.34, 0.2, { ...gold, at: [0.42, 1.96, 0.3], rot: [-0.3, 0, -0.3], bevel: 0.05, taper: 0.4 });
      k.cyl(0.06, 0.01, 0.24, 6, { ...gold, at: [0.2, 1.24, 0.98], rot: [Math.PI, 0, 0], bevel: 0 });
      k.box(0.2, 0.09, 0.08, { color: red, glow: 4.6, at: [0.24, 1.66, 0.86], rot: [0, 0.2, 0.2], bevel: 0.01 });
    });
    k.box(0.86, 0.74, 0.76, { ...jade, at: [0, 1.54, 0.5], bevel: 0.2 });
    k.box(0.64, 0.24, 0.3, { ...gold, at: [0, 1.34, 0.86], bevel: 0.07 });
    k.box(0.44, 0.07, 0.06, { color: red, glow: 2.6, at: [0, 1.3, 1.01], bevel: 0 });
    // Melena de rizos.
    k.radial(8, () => k.ball(0.2, { ...gold, at: [0, 1.5, 0.52], seg: 8, rings: 6 }));
    for (let i = 0; i < 5; i++) k.ball(0.2 - i * 0.02, { ...gold, at: [0, 1.9 - i * 0.24, -0.02 - i * 0.16], seg: 8, rings: 6 });
    k.limb([0, 0.7, -0.76], [0, 1.4, -1.0], 0.22, { ...gold, bevel: 0.05, taper: 1.5 });
  });
};

export const SLUM_MODELS: Record<SlumProp, Model> = {
  escape, local, puesto, farol, clima, deposito, altavoz, cabina, barra, sofa, columna, banco, tunel, pararrayos, valla, guardian,
};
