import type { BufferGeometry } from 'three';
import type { PowerKind } from '../../entities/PowerUp';
import { POWERS } from '../../entities/PowerUp';
import { PAL } from '../../game/config';
import type { LevelId } from '../../game/level';
import { TAU } from '../../game/math';
import { Kit } from '../Kit';

const BLACK = { color: 0x14171e, metal: 0.5, rough: 0.5 } as const;
const STEEL = { color: 0x8794a8, metal: 0.85, rough: 0.3 } as const;

/** Mina adhesiva: esfera con garras y anillo luminoso. Radio ≈ 0,24 m. */
export const bombGeometry = (mega: boolean): BufferGeometry => {
  const k = new Kit();
  const light = mega ? 0xff48d0 : PAL.amber;
  k.ball(0.22, { color: mega ? 0x4a2a55 : 0x2b3342, metal: 0.7, rough: 0.3, seg: 18, rings: 12 });
  k.torus(0.222, 0.035, 26, 8, { color: light, glow: 3.2 });
  k.cyl(0.1, 0.08, 0.07, 14, { ...STEEL, at: [0, 0.21, 0] });
  k.ball(0.06, { color: light, glow: 5, at: [0, 0.255, 0], seg: 10, rings: 6 });
  const claws = mega ? 6 : 4;
  k.radial(claws, () => {
    k.limb([0, 0.08, 0.2], [0, -0.05, 0.32], 0.07, { ...STEEL, bevel: 0.02 });
    k.limb([0, -0.05, 0.32], [0, -0.2, 0.27], 0.055, { ...BLACK, bevel: 0.015, taper: 0.7 });
  }, Math.PI / 4);
  if (mega) {
    k.radial(6, () => k.cyl(0.05, 0.004, 0.16, 8, { ...STEEL, at: [0, 0.12, 0.26], rot: [1.1, 0, 0], bevel: 0.002 }));
    k.torus(0.17, 0.02, 20, 6, { color: PAL.gold, glow: 2, at: [0, 0.14, 0] });
  }
  return k.build();
};

/** Mina de proximidad de la Araña: disco con púas y núcleo violeta. */
export const mineGeometry = (): BufferGeometry => {
  const k = new Kit();
  k.lathe([[0.36, 0], [0.4, 0.06], [0.3, 0.17], [0.16, 0.23], [0, 0.23]], 12, { color: 0x4d4570, metal: 0.6, rough: 0.36, flat: true });
  k.torus(0.28, 0.03, 22, 6, { color: 0xa468ff, glow: 2, at: [0, 0.16, 0] });
  k.ball(0.11, { color: 0xc9a0ff, glow: 3.4, at: [0, 0.24, 0], seg: 12, rings: 7 });
  k.radial(6, () => {
    k.limb([0, 0.08, 0.32], [0, 0.02, 0.54], 0.07, { ...STEEL, bevel: 0.015, taper: 0.4 });
  });
  return k.build([0, 0.15, 0.35]);
};

/** Bomba del Demoledor: un bidón achaparrado con dientes y mecha al rojo. */
export const chargeGeometry = (): BufferGeometry => {
  const k = new Kit();
  const paint = { color: 0x8c3322, metal: 0.5, rough: 0.4 } as const;
  k.lathe([[0.2, 0], [0.34, 0.06], [0.36, 0.3], [0.24, 0.44], [0, 0.46]], 10, { ...paint, flat: true });
  k.torus(0.355, 0.045, 20, 6, { color: 0xff6a1e, glow: 2.4, at: [0, 0.2, 0] });
  k.radial(5, () => {
    k.box(0.12, 0.36, 0.09, { ...BLACK, at: [0, 0.2, 0.36], bevel: 0.025 });
    k.cyl(0.05, 0.004, 0.16, 6, { ...STEEL, at: [0, 0.2, 0.45], rot: [Math.PI / 2, 0, 0], bevel: 0.002 });
  });
  k.cyl(0.13, 0.16, 0.1, 10, { ...BLACK, at: [0, 0.48, 0] });
  k.ball(0.085, { color: 0xffb060, glow: 4.5, at: [0, 0.56, 0], seg: 10, rings: 6 });
  return k.build([0, 0.2, 0.35]);
};

/** Meteoro: una roca de canto vivo con las grietas incandescentes. */
export const meteorGeometry = (): BufferGeometry => {
  const k = new Kit();
  const rock = { color: 0x6a4a3c, metal: 0.05, rough: 0.9, bevel: 0 } as const;
  const hot = { color: 0xff8430, glow: 3.4, metal: 0, rough: 1, bevel: 0 } as const;
  k.box(0.82, 0.74, 0.78, { ...rock, rot: [0.3, 0.5, 0.2] });
  k.box(0.72, 0.8, 0.68, { ...rock, color: 0x54392f, rot: [0.9, 0.1, 0.7] });
  k.box(0.7, 0.66, 0.84, { ...rock, color: 0x7d5a48, rot: [0.2, 1.3, 1.1] });
  k.box(0.98, 0.5, 0.24, { ...hot, rot: [0.6, 0.9, 0.4] });
  k.box(0.3, 1, 0.34, { ...hot, rot: [1.2, 0.3, 0.8] });
  return k.build();
};

/** Acabado de las cajas de un nivel: cuerpo, bastidor, tapa, cantoneras y piloto. */
interface CrateSkin {
  body: number;
  frame: number;
  lid: number;
  corner: number;
  /** Lo que brillan las cantoneras. */
  shine: number;
  lamp: number;
}
const CRATE: CrateSkin = { body: 0x4f5d72, frame: 0x9aa7ba, lid: 0x36414f, corner: PAL.orange, shine: 0, lamp: PAL.cyan };
const CRATE_SKINS: Partial<Record<LevelId, CrateSkin>> = {
  // De contrabando: negras, con las cantoneras de neón.
  barrio: { body: 0x2b2a3c, frame: 0x6d6b90, lid: 0x1d1c2a, corner: 0xff2f8a, shine: 0.7, lamp: 0x22e6ff },
};

/** Caja de suministros. Celda de 1,5 m, caja de 1,36 m. */
export const crateGeometry = (level: LevelId): BufferGeometry => {
  const k = new Kit();
  const skin = CRATE_SKINS[level] ?? CRATE;
  const s = 1.3;
  const h = 1.16;
  k.box(s - 0.1, h - 0.08, s - 0.1, { color: skin.body, metal: 0.5, rough: 0.5, at: [0, h / 2, 0], bevel: 0.06 });
  const frame = { color: skin.frame, metal: 0.6, rough: 0.4, bevel: 0 } as const;
  const corner = { color: skin.corner, glow: skin.shine, metal: 0.3, rough: 0.45 } as const;
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      k.box(0.17, h, 0.17, { ...frame, at: [(x * (s - 0.14)) / 2, h / 2, (z * (s - 0.14)) / 2] });
      k.box(0.24, 0.2, 0.24, { ...corner, at: [(x * (s - 0.18)) / 2, h - 0.09, (z * (s - 0.18)) / 2], bevel: 0.05 });
    }
  }
  k.radial(4, () => {
    k.box(s - 0.2, 0.13, 0.12, { ...frame, at: [0, 0.08, s / 2 - 0.07] });
    k.box(s - 0.2, 0.13, 0.12, { ...frame, at: [0, h - 0.08, s / 2 - 0.07] });
    k.box(0.62, 0.34, 0.05, { ...BLACK, at: [0, h / 2, s / 2 - 0.04], bevel: 0 });
    k.box(0.44, 0.07, 0.03, { color: skin.lamp, glow: 1.3, at: [0, h / 2, s / 2 - 0.01], bevel: 0 });
  });
  // Tapa con aspa: legible desde la cámara cenital.
  k.box(0.78, 0.05, 0.78, { color: skin.lid, metal: 0.55, rough: 0.5, at: [0, h - 0.02, 0], bevel: 0 });
  for (const a of [Math.PI / 4, -Math.PI / 4]) k.box(1.12, 0.06, 0.12, { ...frame, at: [0, h, 0], rot: [0, a, 0] });
  k.cyl(0.17, 0.17, 0.08, 8, { ...corner, at: [0, h + 0.01, 0], flat: true });
  return k.build([0, 0.5, 0.45], 'above');
};

/** Lo que usan las cajas y los barriles para dar sombra: la misma silueta con una fracción de los triángulos. */
export const crateShadow = (): BufferGeometry => new Kit().box(1.24, 1.12, 1.24, { color: 0, at: [0, 0.56, 0], bevel: 0 }).build();
export const barrelShadow = (): BufferGeometry => new Kit().cyl(0.45, 0.45, 1.06, 10, { color: 0, at: [0, 0.53, 0], bevel: 0 }).build();

/** Barril explosivo: rojo, con aviso, para que nadie lo confunda con una caja. */
export const barrelGeometry = (): BufferGeometry => {
  const k = new Kit();
  const red = { color: 0xd42a1c, metal: 0.45, rough: 0.35 } as const;
  k.cyl(0.46, 0.46, 1.06, 18, { ...red, at: [0, 0.55, 0], bevel: 0.05 });
  for (const y of [0.08, 0.55, 1.02]) k.torus(0.465, 0.04, 18, 5, { ...STEEL, at: [0, y, 0] });
  k.cyl(0.475, 0.475, 0.26, 18, { color: PAL.yellow, metal: 0.2, rough: 0.5, at: [0, 0.78, 0], open: true, bevel: 0.01 });
  for (let i = 0; i < 12; i++) {
    k.group({ rot: [0, (i / 12) * TAU, 0] }, () => k.box(0.1, 0.28, 0.02, { ...BLACK, at: [0, 0.78, 0.478], rot: [0, 0, 0.5], bevel: 0 }));
  }
  k.torus(0.3, 0.05, 18, 6, { color: 0xff6a1a, glow: 2.4, at: [0, 1.09, 0] });
  k.cyl(0.12, 0.12, 0.12, 12, { ...BLACK, at: [0.0, 1.1, 0] });
  k.cyl(0.07, 0.07, 0.04, 12, { color: 0xffb030, glow: 3, at: [0, 1.17, 0] });
  return k.build([0, 0.5, 0.45], 'above');
};

/** Icono 3D de cada power-up, legible de un vistazo mientras gira. */
export const powerGeometry = (kind: PowerKind): BufferGeometry => {
  const k = new Kit();
  const c = POWERS[kind].color;
  const lit = { color: c, glow: 1.25, metal: 0.1, rough: 0.35 } as const;
  const white = { color: 0xffffff, glow: 1.1, metal: 0, rough: 0.4 } as const;
  switch (kind) {
    case 'bomb': {
      k.ball(0.27, { color: 0x323b4c, metal: 0.6, rough: 0.3, at: [-0.06, 0, 0], seg: 18, rings: 12 });
      k.torus(0.28, 0.035, 26, 8, { ...lit, at: [-0.06, 0, 0], rot: [0, 0, 0.35] });
      k.cyl(0.09, 0.09, 0.1, 12, { ...STEEL, at: [0.04, 0.27, 0], rot: [0, 0, -0.35] });
      k.box(0.34, 0.1, 0.1, { ...white, at: [0.32, 0.26, 0], bevel: 0.02 });
      k.box(0.1, 0.34, 0.1, { ...white, at: [0.32, 0.26, 0], bevel: 0.02 });
      break;
    }
    case 'radius': {
      const face = { rot: [Math.PI / 2, 0, 0] } as const;
      k.torus(0.38, 0.045, 32, 8, { ...lit, ...face });
      k.ball(0.12, { ...white, seg: 12, rings: 8 });
      for (let i = 0; i < 4; i++) {
        k.group({ rot: [0, 0, (i * Math.PI) / 2] }, () =>
          k.prism([[-0.09, 0.17], [0.09, 0.17], [0, 0.32]], 0.09, white));
      }
      break;
    }
    case 'speed':
      k.prism([[0.09, 0.44], [-0.27, -0.06], [-0.03, -0.06], [-0.1, -0.44], [0.27, 0.09], [0.03, 0.09]], 0.14, lit);
      break;
    case 'shield':
      k.prism([[0, 0.42], [0.33, 0.29], [0.31, -0.08], [0, -0.42], [-0.31, -0.08], [-0.33, 0.29]], 0.1, lit);
      k.prism([[0, 0.27], [0.2, 0.19], [0.19, -0.05], [0, -0.27], [-0.19, -0.05], [-0.2, 0.19]], 0.17, white);
      break;
    case 'mega': {
      k.ball(0.32, { color: 0x4d2350, metal: 0.6, rough: 0.28, seg: 18, rings: 12 });
      k.torus(0.33, 0.05, 28, 8, { ...lit, glow: 1.8 });
      k.torus(0.33, 0.035, 28, 8, { color: PAL.gold, glow: 1.6, rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 6; i++) {
        k.group({ rot: [0, 0, (i / 6) * TAU] }, () => k.cyl(0.07, 0.005, 0.2, 8, { ...STEEL, at: [0, 0.42, 0], bevel: 0.002 }));
      }
      break;
    }
  }
  return k.build();
};
