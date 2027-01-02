import { Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, IUniform, Object3D } from 'three';
import { ELITE, PAL, ROBOTS, isBossKind, isLimbKind } from '../../game/config';
import type { RobotKind } from '../../game/config';
import { Kit } from '../Kit';
import type { V3 } from '../Kit';
import { premultiplied } from '../batches';
import { rgb } from '../color';
import { SurfaceMaterial } from '../materials';
import {
  cyborgLeg, cyborgTorso, ghostArm, ghostHull, houndFront, houndHull, houndRear, houndTail, medicHull, medicRing,
  spiderHull, spiderLegsA, spiderLegsB, turretBase, turretHead,
} from './cyber';
import {
  aegisLeg, aegisRing, aegisTorso, bomberArm, bomberLeg, bomberLoad, bomberTorso, drillCone, drillHull, leviathanHead,
  leviathanHood, leviathanJaw, magnetLeg, magnetTorso, shardHull, splitterHull, stingerHull, teslaHull, teslaRing,
  vertebraHull,
} from './orbital';
import { handFingers, handHull, shogunHalo, shogunHull, shogunJaw, shogunTorso } from './shogun';
import { barracksDoor, barracksHull, convoyHatch, convoyHull, convoyJaw, gatlingTurret, gunnerHull, howitzerTurret } from './convoy';
import { ROBOT_SHADES, castShade, sewShade } from './shades';
import {
  bikerHull, hackerArm, hackerHull, hackerRing, leechHull, mirageHull, mirageTail, roninArm, roninLeg, roninTorso, watcherHull,
  watcherLens,
} from './slum';

type Draw = (k: Kit) => void;

export type PartName =
  | 'hull' | 'torso' | 'legL' | 'legR' | 'armL' | 'armR' | 'turret' | 'ring' | 'leg0' | 'leg1' | 'leg2' | 'leg3'
  | 'front' | 'rear' | 'tail' | 'legA' | 'legB';

export interface RobotModel {
  readonly kind: RobotKind;
  readonly root: Group;
  /** Todo menos lo que va clavado al suelo: aquí se aplican flotación e inclinación. */
  readonly body: Group;
  readonly mat: SurfaceMaterial;
  readonly parts: Partial<Record<PartName, Object3D>>;
  readonly shield: ShieldMesh | null;
}

const BLACK = { color: 0x14171e, metal: 0.45, rough: 0.55 } as const;
const STEEL = { color: 0x6d7b90, metal: 0.8, rough: 0.36 } as const;
const GUN = { color: 0x353e4d, metal: 0.78, rough: 0.4 } as const;

// Las geometrías se construyen una vez y las comparten todos los robots.
const cache = new Map<string, BufferGeometry>();
const geo = (key: string, draw: Draw, ao?: V3): BufferGeometry => {
  let g = cache.get(key);
  if (!g) {
    const k = new Kit();
    draw(k);
    g = k.build(ao);
    const shade = ROBOT_SHADES[key];
    if (shade) sewShade(g, shade);
    cache.set(key, g);
  }
  return g;
};

// ------------------------------------------------------------ Drone Explorador

const DRONE = ROBOTS.drone.color;
const drone: Draw = (k) => {
  const shell = { color: 0xa9b78f, metal: 0.45, rough: 0.4 } as const;
  k.lathe([[0, -0.17], [0.2, -0.17], [0.38, -0.05], [0.42, 0.03], [0.34, 0.13], [0.14, 0.21], [0, 0.21]], 12, { ...shell, flat: true });
  k.torus(0.4, 0.04, 24, 8, { color: DRONE, glow: 2.1, at: [0, 0.015, 0] });
  k.ball(0.19, { ...BLACK, at: [0, 0, 0.3], seg: 14, rings: 8 });
  k.ball(0.12, { color: DRONE, glow: 3.6, at: [0, 0, 0.4], seg: 12, rings: 8 });
  k.mirrorX(() => k.box(0.24, 0.07, 0.2, { ...BLACK, at: [0.1, 0.15, 0.36], rot: [0.25, 0, -0.35], bevel: 0.02 }));
  k.radial(4, () => {
    k.limb([0, 0.03, 0.3], [0, 0.1, 0.7], 0.1, { ...GUN, bevel: 0.03, taper: 0.8 });
    k.torus(0.25, 0.035, 18, 6, { ...STEEL, at: [0, 0.12, 0.76] });
    // Disco borroso: sugiere las hélices girando sin animar geometría.
    k.cyl(0.225, 0.225, 0.012, 18, { color: DRONE, glow: 0.34, at: [0, 0.13, 0.76] });
    k.cyl(0.06, 0.05, 0.12, 10, { ...BLACK, at: [0, 0.14, 0.76] });
  }, Math.PI / 4);
  k.prism([[-0.12, 0], [0.12, 0], [0.03, 0.3], [-0.03, 0.3]], 0.05, { ...shell, at: [0, 0.14, -0.28], rot: [-0.5, 0, 0] });
  k.cyl(0.07, 0.02, 0.2, 8, { ...GUN, at: [0, -0.24, 0.1], rot: [Math.PI, 0, 0] });
};

// ------------------------------------------------------------------- Kamikaze

const KAMI = ROBOTS.kamikaze.color;
const kamikaze: Draw = (k) => {
  k.ball(0.43, { color: 0xb8231a, metal: 0.45, rough: 0.35, seg: 20, rings: 12 });
  k.cyl(0.445, 0.445, 0.13, 22, { ...BLACK, bevel: 0.03 });
  for (let i = 0; i < 11; i++) {
    k.group({ rot: [0, (i / 11) * Math.PI * 2, 0] }, () =>
      k.box(0.09, 0.1, 0.02, { color: PAL.yellow, glow: 0.35, metal: 0.1, at: [0, 0, 0.445], rot: [0, 0, 0.5], bevel: 0.006 }));
  }
  // Ojo-núcleo: es lo que parpadea cuando va a estallar.
  k.cyl(0.2, 0.2, 0.1, 18, { ...BLACK, at: [0, 0.12, 0.37], rot: [Math.PI / 2 - 0.3, 0, 0] });
  k.cyl(0.145, 0.145, 0.06, 18, { color: KAMI, glow: 3.4, at: [0, 0.135, 0.41], rot: [Math.PI / 2 - 0.3, 0, 0] });
  k.cyl(0.19, 0.16, 0.1, 14, { ...GUN, at: [0, 0.43, 0] });
  k.cyl(0.12, 0.12, 0.05, 14, { color: KAMI, glow: 3, at: [0, 0.48, 0] });
  k.radial(6, () => {
    k.group({ at: [0, 0.2, 0.36], rot: [0.95, 0, 0] }, () => {
      k.cyl(0.085, 0.07, 0.06, 10, { ...GUN, at: [0, 0.03, 0] });
      k.cyl(0.05, 0.005, 0.19, 8, { ...STEEL, at: [0, 0.15, 0], bevel: 0.002 });
    });
  }, Math.PI / 6);
};
const kamiLeg: Draw = (k) => {
  k.limb([0, 0, 0], [0.05, -0.2, 0.1], 0.12, { ...GUN, bevel: 0.03 });
  k.limb([0.05, -0.2, 0.1], [0.04, -0.38, -0.02], 0.1, { ...STEEL, bevel: 0.03 });
  k.box(0.17, 0.08, 0.3, { ...BLACK, at: [0.04, -0.4, 0.05], bevel: 0.03 });
};

// --------------------------------------------------------------- Francotirador

const SNIPE = ROBOTS.sniper.color;
const sniperTorso: Draw = (k) => {
  const plate = { color: 0x8d7bb0, metal: 0.5, rough: 0.4 } as const;
  const under = { color: 0x2f2740, metal: 0.6, rough: 0.5 } as const;
  k.cyl(0.17, 0.2, 0.2, 10, { ...under, at: [0, -0.06, 0], flat: true });
  k.box(0.52, 0.46, 0.44, { ...plate, at: [0, 0.24, -0.04], bevel: 0.08, taper: 1.24 });
  k.box(0.3, 0.3, 0.1, { ...under, at: [0, 0.24, 0.19], bevel: 0.03 });
  k.box(0.05, 0.24, 0.05, { color: SNIPE, glow: 2, at: [0, 0.24, 0.24], bevel: 0.01 });
  // Cabeza alta con una única lente y "orejas" de sensor: silueta inconfundible.
  k.box(0.26, 0.34, 0.34, { ...under, at: [0, 0.66, 0.02], bevel: 0.07, taper: 0.8 });
  k.cyl(0.135, 0.12, 0.14, 16, { ...BLACK, at: [0, 0.68, 0.2], rot: [Math.PI / 2, 0, 0] });
  k.cyl(0.095, 0.095, 0.05, 16, { color: SNIPE, glow: 4.2, at: [0, 0.68, 0.265], rot: [Math.PI / 2, 0, 0] });
  k.mirrorX(() => {
    k.prism([[0, 0], [0.13, 0.03], [0.3, 0.56], [0.17, 0.4]], 0.06, { ...plate, at: [0.09, 0.66, -0.08], rot: [-0.35, 0.3, 0] });
    k.box(0.26, 0.2, 0.42, { ...plate, at: [0.4, 0.46, -0.03], bevel: 0.06, rot: [0, 0, -0.3] });
    k.box(0.08, 0.05, 0.3, { color: SNIPE, glow: 1.6, at: [0.42, 0.565, -0.03], bevel: 0.012, rot: [0, 0, -0.3] });
    k.box(0.07, 0.42, 0.2, { ...under, at: [0.12, 0.3, -0.27], bevel: 0.02, rot: [0.35, 0, -0.2] });
    k.box(0.03, 0.34, 0.06, { color: SNIPE, glow: 1.5, at: [0.12, 0.31, -0.375], bevel: 0.01, rot: [0.35, 0, -0.2] });
  });
  k.limb([0.34, 0.4, 0], [0.18, 0.1, 0.36], 0.11, { ...under, bevel: 0.03 });
  k.limb([-0.34, 0.4, 0], [-0.3, 0.12, 0.12], 0.11, { ...under, bevel: 0.03 });
  // Cañón de raíles.
  k.group({ at: [-0.18, 0.16, 0.2] }, () => {
    k.box(0.2, 0.24, 0.56, { ...GUN, at: [0, 0, 0], bevel: 0.05 });
    for (const s of [-1, 1]) k.box(0.045, 0.12, 1.3, { ...STEEL, at: [s * 0.07, 0.02, 0.85], bevel: 0.015 });
    for (let i = 0; i < 5; i++) k.box(0.1, 0.07, 0.09, { color: SNIPE, glow: 2.2, at: [0, 0.02, 0.42 + i * 0.23], bevel: 0.01 });
    k.box(0.24, 0.18, 0.12, { ...BLACK, at: [0, 0.02, 1.5], bevel: 0.03 });
    k.cyl(0.05, 0.05, 0.3, 10, { ...BLACK, at: [0, 0.19, 0.1], rot: [Math.PI / 2, 0, 0] });
  });
};
const sniperLeg: Draw = (k) => {
  k.limb([0, 0, 0], [0.1, -0.44, -0.26], 0.13, { color: 0x8d7bb0, metal: 0.5, rough: 0.4, bevel: 0.035 });
  k.ball(0.09, { ...BLACK, at: [0.1, -0.44, -0.26], seg: 8, rings: 6 });
  k.limb([0.1, -0.44, -0.26], [0.13, -0.92, 0.04], 0.09, { ...GUN, bevel: 0.025, taper: 0.7 });
  k.box(0.15, 0.07, 0.34, { ...BLACK, at: [0.13, -0.95, 0.08], bevel: 0.025 });
};

// ------------------------------------------------------------- Robot Blindado

const TANK = ROBOTS.tank.color;
const tankHull: Draw = (k) => {
  const plate = { color: 0x6f8cc8, metal: 0.5, rough: 0.4 } as const;
  k.mirrorX(() => {
    k.box(0.44, 0.52, 1.72, { ...BLACK, at: [0.68, 0.28, 0], bevel: 0.17 });
    for (let i = -4; i <= 4; i++) k.box(0.47, 0.07, 0.09, { ...GUN, at: [0.68, 0.53, i * 0.175], bevel: 0.02 });
    for (let i = -1; i <= 1; i++) k.cyl(0.16, 0.16, 0.06, 14, { ...STEEL, at: [0.9, 0.27, i * 0.48], rot: [0, 0, Math.PI / 2] });
    k.box(0.52, 0.12, 1.5, { ...plate, at: [0.66, 0.62, -0.03], bevel: 0.05 });
    k.box(0.06, 0.05, 1.1, { color: TANK, glow: 1.6, at: [0.9, 0.66, -0.03], bevel: 0.015 });
  });
  k.box(0.98, 0.46, 1.36, { color: 0x3c4a68, metal: 0.6, rough: 0.45, at: [0, 0.5, 0], bevel: 0.1 });
};
const tankTorso: Draw = (k) => {
  const plate = { color: 0x7d9bdb, metal: 0.48, rough: 0.38 } as const;
  k.cyl(0.4, 0.36, 0.16, 16, { ...BLACK, at: [0, 0.06, 0] });
  k.box(1.22, 0.62, 0.98, { ...plate, at: [0, 0.42, -0.04], bevel: 0.14, taper: 0.84 });
  k.box(0.72, 0.34, 0.12, { color: 0x2b3550, metal: 0.6, rough: 0.5, at: [0, 0.4, 0.45], bevel: 0.05, rot: [-0.14, 0, 0] });
  k.ball(0.27, { ...BLACK, at: [0, 0.76, 0.12], from: 0.42, seg: 16, rings: 7 });
  k.box(0.36, 0.08, 0.12, { color: TANK, glow: 4, at: [0, 0.83, 0.33], bevel: 0.03, rot: [-0.2, 0, 0] });
  k.mirrorX(() => {
    k.box(0.36, 0.5, 0.62, { ...plate, at: [0.76, 0.44, 0], bevel: 0.1 });
    k.box(0.38, 0.12, 0.64, { color: PAL.yellow, metal: 0.3, rough: 0.5, at: [0.76, 0.56, 0], bevel: 0.03 });
    // Horquillas que proyectan el escudo.
    k.limb([0.78, 0.36, 0.2], [0.7, 0.26, 0.94], 0.17, { ...GUN, bevel: 0.05, taper: 0.8 });
    k.ball(0.13, { color: TANK, glow: 3, at: [0.69, 0.26, 0.98], seg: 12, rings: 8 });
  });
  // Punto débil: el reactor trasero al descubierto.
  k.box(0.84, 0.44, 0.1, { ...BLACK, at: [0, 0.42, -0.52], bevel: 0.03 });
  for (let i = -2; i <= 2; i++) k.box(0.1, 0.34, 0.06, { color: 0xff7a20, glow: 2.4, at: [i * 0.16, 0.42, -0.57], bevel: 0.02 });
};

// -------------------------------------------------------------------- COLOSO

const LAVA = ROBOTS.colossus.color;
/** El Coloso y el Titán comparten cuerpo; cambian la pintura y la luz. */
interface Livery {
  readonly light: number;
  readonly eye: number;
  readonly plate: number;
  readonly dark: number;
  readonly trim: number;
}
const FURNACE: Livery = { light: LAVA, eye: 0xffd060, plate: 0xb8441a, dark: 0x96381a, trim: PAL.yellow };
const FROST: Livery = { light: ROBOTS.titan.color, eye: 0xd8f6ff, plate: 0x3c5c9a, dark: 0x2f4a80, trim: 0xe6eef8 };

const colossusLeg = (c: Livery): Draw => (k) => {
  k.box(0.7, 0.62, 0.8, { ...GUN, at: [0, -0.2, 0], bevel: 0.1 });
  k.box(0.78, 0.4, 0.3, { color: c.dark, metal: 0.45, rough: 0.42, at: [0, -0.25, 0.36], bevel: 0.08 });
  k.box(0.96, 0.4, 1.36, { ...BLACK, at: [0, -0.78, 0.1], bevel: 0.12 });
  k.box(0.98, 0.12, 0.4, { color: c.trim, metal: 0.3, rough: 0.5, at: [0, -0.68, 0.62], bevel: 0.03 });
};
const colossusTorso = (c: Livery): Draw => (k) => {
  const plate = { color: c.plate, metal: 0.48, rough: 0.38 } as const;
  k.box(1.25, 0.4, 0.95, { ...BLACK, at: [0, 0.05, 0], bevel: 0.1 });
  k.box(2.1, 1.15, 1.4, { ...plate, at: [0, 0.8, -0.05], bevel: 0.24, taper: 1.14 });
  k.box(1.3, 0.8, 0.16, { ...GUN, at: [0, 0.82, 0.68], bevel: 0.08 });
  k.cyl(0.4, 0.4, 0.14, 24, { ...BLACK, at: [0, 0.84, 0.76], rot: [Math.PI / 2, 0, 0] });
  k.cyl(0.29, 0.29, 0.1, 24, { color: c.light, glow: 2.8, at: [0, 0.84, 0.82], rot: [Math.PI / 2, 0, 0] });
  k.radial(3, () => k.box(0.07, 0.5, 0.05, { ...BLACK, at: [0, 0, 0], bevel: 0.01 }));
  k.mirrorX(() => {
    for (let i = 0; i < 3; i++) k.box(0.34, 0.06, 0.05, { color: c.light, glow: 2.2, at: [0.62, 0.6 + i * 0.2, 0.77], bevel: 0.01, rot: [0, 0.18, 0.28] });
    k.box(0.8, 0.5, 1.1, { ...plate, at: [1.24, 1.25, -0.05], bevel: 0.16, rot: [0, 0, -0.16] });
    k.box(0.84, 0.12, 0.72, { color: c.trim, metal: 0.3, rough: 0.5, at: [1.26, 1.38, -0.05], bevel: 0.03, rot: [0, 0, -0.16] });
    for (const z of [-0.5, -0.78]) {
      k.cyl(0.13, 0.13, 0.8, 12, { ...GUN, at: [0.55, 1.6, z], rot: [-0.2, 0, 0] });
      k.cyl(0.1, 0.1, 0.05, 12, { color: c.light, glow: 3, at: [0.55, 2.0, z - 0.08], rot: [-0.2, 0, 0] });
    }
  });
  k.box(0.66, 0.42, 0.6, { ...BLACK, at: [0, 1.55, 0.32], bevel: 0.1, taper: 0.8 });
  k.box(0.46, 0.1, 0.08, { color: c.eye, glow: 4.4, at: [0, 1.57, 0.63], bevel: 0.02 });
  k.mirrorX(() => k.prism([[0, 0], [0.12, 0], [0.34, 0.5]], 0.1, { ...STEEL, at: [0.24, 1.68, 0.3] }));
};
const colossusArm = (c: Livery): Draw => (k) => {
  k.ball(0.36, { ...BLACK, seg: 14, rings: 9 });
  k.box(0.44, 0.7, 0.46, { ...GUN, at: [0.12, -0.4, 0.1], bevel: 0.08 });
  k.box(0.82, 0.92, 0.88, { color: c.dark, metal: 0.5, rough: 0.4, at: [0.18, -0.98, 0.42], bevel: 0.16 });
  k.box(0.86, 0.2, 0.92, { color: c.trim, metal: 0.3, rough: 0.5, at: [0.18, -0.72, 0.42], bevel: 0.04 });
  for (let i = -1; i <= 1; i++) k.box(0.18, 0.3, 0.12, { color: c.light, glow: 2.4, at: [0.18 + i * 0.25, -1.08, 0.86], bevel: 0.04 });
};
/** Lo que el Titán lleva de más: el proyector de su cúpula y una corona de antenas. */
const titanTorso: Draw = (k) => {
  colossusTorso(FROST)(k);
  k.cyl(0.46, 0.56, 0.18, 6, { ...BLACK, at: [0, 1.5, -0.42] });
  k.ball(0.36, { color: FROST.light, glow: 2.4, at: [0, 1.62, -0.42], seg: 16, rings: 8, scale: [1, 0.62, 1] });
  k.radial(6, () => k.box(0.2, 0.1, 0.14, { color: FROST.trim, metal: 0.3, rough: 0.35, at: [0, 0, 0.5], bevel: 0.03 }));
  k.mirrorX(() => {
    k.limb([1.2, 1.5, -0.3], [1.46, 2.1, -0.52], 0.14, { ...STEEL, bevel: 0.03, taper: 0.4 });
    k.ball(0.11, { color: FROST.light, glow: 3.4, at: [1.47, 2.14, -0.53], seg: 10, rings: 7 });
  });
};

// --------------------------------------------------------------------- HIDRA

const TOXIC = ROBOTS.hydra.color;
const hydraLeg: Draw = (k) => {
  const plate = { color: 0x2f8f6a, metal: 0.5, rough: 0.4 } as const;
  k.limb([0, 0, 0.1], [0, 0.42, 0.72], 0.34, { ...plate, bevel: 0.09 });
  k.ball(0.23, { ...BLACK, at: [0, 0.42, 0.74], seg: 12, rings: 8 });
  k.limb([0, 0.42, 0.74], [0, -0.92, 1.12], 0.26, { ...GUN, bevel: 0.07, taper: 0.6 });
  k.box(0.05, 0.5, 0.05, { color: TOXIC, glow: 2, at: [0, -0.05, 1.03], bevel: 0.01, rot: [-0.27, 0, 0] });
  k.cyl(0.26, 0.17, 0.14, 12, { ...BLACK, at: [0, -0.95, 1.13] });
};
const hydraHull: Draw = (k) => {
  const plate = { color: 0x3aa87e, metal: 0.48, rough: 0.38 } as const;
  k.lathe([[0, -0.3], [0.8, -0.3], [1.15, -0.05], [1.2, 0.12], [0.95, 0.3], [0, 0.3]], 8, { ...plate, flat: true });
  k.torus(1.17, 0.06, 32, 8, { color: TOXIC, glow: 1.9, at: [0, 0.05, 0] });
  k.radial(8, () => k.box(0.42, 0.08, 0.3, { ...BLACK, at: [0, 0.27, 0.92], bevel: 0.03, rot: [0.42, 0, 0] }), Math.PI / 8);
};
const hydraTurret: Draw = (k) => {
  const plate = { color: 0x46c495, metal: 0.45, rough: 0.38 } as const;
  k.cyl(0.66, 0.58, 0.2, 20, { ...BLACK, at: [0, 0.08, 0] });
  k.box(1.36, 0.56, 1.05, { ...plate, at: [0, 0.42, -0.1], bevel: 0.16, taper: 0.88 });
  k.box(0.7, 0.13, 0.1, { color: TOXIC, glow: 3.8, at: [0, 0.45, 0.44], bevel: 0.03 });
  // Tres cuellos: los morteros que le dan nombre.
  for (const x of [-0.46, 0, 0.46]) {
    const len = x === 0 ? 1.3 : 1.1;
    k.group({ at: [x, 0.6, 0.02], rot: [0.62, x * 0.35, 0] }, () => {
      k.cyl(0.2, 0.17, len, 14, { ...GUN, at: [0, len / 2 - 0.1, 0] });
      k.cyl(0.235, 0.235, 0.16, 14, { ...plate, at: [0, len - 0.2, 0] });
      k.torus(0.18, 0.035, 18, 6, { color: TOXIC, glow: 2.8, at: [0, len - 0.09, 0] });
      k.cyl(0.14, 0.14, 0.02, 14, { color: 0x020503, metal: 0, rough: 1, at: [0, len - 0.105, 0] });
    });
  }
  k.mirrorX(() => k.cyl(0.24, 0.24, 0.7, 14, { ...STEEL, at: [0.5, 0.46, -0.6], rot: [Math.PI / 2, 0, 0] }));
  k.mirrorX(() => k.cyl(0.17, 0.17, 0.05, 14, { color: TOXIC, glow: 2, at: [0.5, 0.46, -0.96], rot: [Math.PI / 2, 0, 0] }));
};

// -------------------------------------------------------------------- NODRIZA

const ROSE = ROBOTS.mothership.color;
const motherHull: Draw = (k) => {
  const plate = { color: 0xb34a78, metal: 0.5, rough: 0.36 } as const;
  k.lathe([[0, -0.42], [0.62, -0.42], [0.8, -0.26], [1.45, -0.1], [1.72, 0.06], [1.45, 0.2], [0.95, 0.34], [0.72, 0.5], [0, 0.5]], 20, { ...plate, flat: true });
  k.cyl(0.6, 0.6, 0.08, 24, { color: ROSE, glow: 2.4, at: [0, -0.44, 0] });
  k.ball(0.66, { ...BLACK, at: [0, 0.44, 0], from: 0.5, seg: 20, rings: 8 });
  k.radial(3, () => k.ball(0.2, { color: ROSE, glow: 3.6, at: [0, 0.78, 0.44], seg: 12, rings: 8 }));
  k.radial(10, () => k.box(0.24, 0.05, 0.34, { color: 0x3a2030, metal: 0.6, rough: 0.5, at: [0, 0.19, 1.36], rot: [0.24, 0, 0], bevel: 0.015 }));
  k.radial(10, () => k.box(0.12, 0.05, 0.12, { color: ROSE, glow: 1.8, at: [0, 0.16, 1.55], rot: [0.5, 0, 0], bevel: 0.015 }), Math.PI / 10);
};
const motherRing: Draw = (k) => {
  k.torus(2.05, 0.09, 44, 8, { ...STEEL });
  k.radial(6, () => {
    k.box(0.42, 0.34, 0.5, { ...GUN, at: [0, 0, 2.05], bevel: 0.09 });
    k.ball(0.13, { color: ROSE, glow: 3, at: [0, 0, 2.33], seg: 10, rings: 6 });
    k.limb([0, 0.02, 1.5], [0, 0, 1.95], 0.1, { ...BLACK, bevel: 0.02 });
  });
};

// ------------------------------------------------------- escudo del Blindado

export type ShieldMesh = Mesh<BufferGeometry, ShaderMaterial>;

const SHIELD_ARC = 1.12;
const makeShield = (): ShieldMesh => {
  const key = 'shield';
  let g = cache.get(key);
  if (!g) {
    const k = new Kit();
    k.lathe([[1.28, 0.12], [1.42, 0.5], [1.44, 1.1], [1.3, 1.7]], 20, { color: 0xffffff, arc: [-SHIELD_ARC, SHIELD_ARC * 2], smooth: true });
    g = k.build();
    cache.set(key, g);
  }
  const uHit: IUniform<number> = { value: 0 };
  const mat = premultiplied(
    /* glsl */ `
    varying vec3 vO; varying vec3 vN; varying vec3 vV;
    void main() {
      vec4 w = modelMatrix * vec4( position, 1.0 );
      vO = position; vN = mat3( modelMatrix ) * normal; vV = cameraPosition - w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    /* glsl */ `
    uniform float uTime; uniform float uHit; uniform vec3 uColor;
    varying vec3 vO; varying vec3 vN; varying vec3 vV;
    float hex( vec2 p ) {
      p.x *= 1.1547; p.y += mod( floor( p.x ), 2.0 ) * 0.5;
      p = abs( mod( p, 1.0 ) - 0.5 );
      return abs( max( p.x * 1.5 + p.y, p.y * 2.0 ) - 1.0 );
    }
    void main() {
      float a = atan( vO.x, vO.z );
      float edge = smoothstep( ${SHIELD_ARC.toFixed(2)}, ${(SHIELD_ARC - 0.1).toFixed(2)}, abs( a ) );
      float rim = 1.0 - edge * smoothstep( 0.12, 0.24, vO.y ) * smoothstep( 1.7, 1.56, vO.y );
      float h = smoothstep( 0.12, 0.0, hex( vec2( a * 3.4, vO.y * 2.8 ) ) );
      float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
      float sweep = smoothstep( 0.9, 1.0, sin( vO.y * 3.0 - uTime * 3.0 ) );
      float l = h * 0.34 + f * f * 0.5 + rim * 0.9 + sweep * 0.22 + 0.07 + uHit * ( 0.6 + h );
      gl_FragColor = vec4( mix( uColor, vec3( 1.0 ), uHit * 0.55 ) * l, 0.06 );
    }`,
    { uHit, uColor: { value: new Vector3(...rgb(TANK, 1.15)) } },
  );
  const m = new Mesh(g, mat);
  m.renderOrder = 4;
  return m;
};

// ------------------------------------------------------------------- montaje

/** Ajuste de tamaño para que cada silueta pese lo mismo vista desde arriba. */
const MODEL_SCALE: Record<RobotKind, number> = {
  drone: 1, kamikaze: 1.08, sniper: 1.24, tank: 1, hound: 1.18, spider: 1.05, cyborg: 1.14, medic: 1.15, ghost: 1.14,
  turret: 1.1, colossus: 1, hydra: 1.2, mothership: 1,
  // El Divisor y su fragmento ruedan: su tamaño lo fija la simulación.
  splitter: 1, shard: 1, bomber: 1.1, drill: 1.1, tesla: 1.05, aegis: 1.12, magnet: 1.14, titan: 1, leviathan: 1.06,
  vertebra: 1.04, stinger: 1.04,
  ronin: 1.14, biker: 1.08, hacker: 1.12, mirage: 1.1, echo: 1.1, leech: 1.15, watcher: 1.12,
  convoy: 1, gatling: 1, howitzer: 1, barracks: 1, shogun: 1, hand: 1,
};

const build = (kind: RobotKind): RobotModel => {
  const mat = new SurfaceMaterial({ color: ROBOTS[kind].color, strength: 0.75 });
  const root = new Group();
  const frame = new Group();
  const body = new Group();
  frame.scale.setScalar(MODEL_SCALE[kind]);
  frame.add(body);
  root.add(frame);
  const parts: RobotModel['parts'] = {};
  let shield: ShieldMesh | null = null;

  const add = (name: PartName, key: string, draw: Draw, at: V3 = [0, 0, 0], parent: Object3D = body, ao?: V3, mirrored = false): Mesh => {
    const m = new Mesh(geo(key, draw, ao), mat);
    m.position.set(...at);
    if (mirrored) m.scale.x = -1;
    // Los jefes salen de uno en uno: su sombra es la del modelo completo, salvo que su casco traiga silueta.
    if (kind === 'echo') m.castShadow = false;
    else if (key in ROBOT_SHADES) castShade(m);
    else m.castShadow = isBossKind(kind) && !(`${kind}Hull` in ROBOT_SHADES);
    parent.add(m);
    parts[name] = m;
    return m;
  };

  switch (kind) {
    case 'drone':
      add('hull', 'drone', drone);
      break;
    case 'kamikaze':
      add('hull', 'kami', kamikaze, [0, 0.68, 0]);
      add('legL', 'kamiLeg', kamiLeg, [0.2, 0.42, 0], frame);
      add('legR', 'kamiLeg', kamiLeg, [-0.2, 0.42, 0], frame, undefined, true);
      break;
    case 'sniper':
      add('torso', 'sniperTorso', sniperTorso, [0, 1.06, 0]);
      add('legL', 'sniperLeg', sniperLeg, [0.16, 0.98, 0], frame, [-1, -0.2, 0.4]);
      add('legR', 'sniperLeg', sniperLeg, [-0.16, 0.98, 0], frame, [-1, -0.2, 0.4], true);
      break;
    case 'tank':
      add('hull', 'tankHull', tankHull, [0, 0, 0], frame, [0, 0.6, 0.4]);
      add('torso', 'tankTorso', tankTorso, [0, 0.72, 0]);
      shield = makeShield();
      frame.add(shield);
      break;
    case 'hound':
      add('hull', 'houndHull', houndHull, [0, 0.62, 0]);
      add('front', 'houndFront', houndFront, [0, 0.62, 0.27]);
      add('rear', 'houndRear', houndRear, [0, 0.62, -0.42]);
      add('tail', 'houndTail', houndTail, [0, 0.76, -0.58]);
      break;
    case 'spider':
      add('hull', 'spiderHull', spiderHull);
      add('legA', 'spiderLegsA', spiderLegsA, [0, 0, 0], frame, [0, 0.4, 0.4]);
      add('legB', 'spiderLegsB', spiderLegsB, [0, 0, 0], frame, [0, 0.4, 0.4]);
      break;
    case 'cyborg':
      add('torso', 'cyborgTorso', cyborgTorso, [0, 0.98, 0]);
      add('legL', 'cyborgLeg', cyborgLeg, [0.13, 0.94, 0], frame, [-0.95, -0.2, 0.4]);
      add('legR', 'cyborgLeg', cyborgLeg, [-0.13, 0.94, 0], frame, [-0.95, -0.2, 0.4], true);
      break;
    case 'medic':
      add('hull', 'medicHull', medicHull);
      add('ring', 'medicRing', medicRing, [0, -0.04, 0]);
      break;
    case 'ghost':
      // Siempre en modo transparente: camuflarse no debe compilar nada en plena partida.
      mat.transparent = true;
      add('hull', 'ghostHull', ghostHull, [0, 0, 0], body, [0, 0.6, 0.5]);
      add('armL', 'ghostArm', ghostArm, [0.3, 1.13, 0.02]);
      add('armR', 'ghostArm', ghostArm, [-0.3, 1.13, 0.02], body, undefined, true);
      break;
    case 'turret':
      add('hull', 'turretBase', turretBase, [0, 0, 0], frame, [0, 0.4, 0.4]);
      add('turret', 'turretHead', turretHead, [0, 0.98, 0]);
      break;
    case 'splitter':
      add('hull', 'splitterHull', splitterHull);
      break;
    case 'shard':
      add('hull', 'shardHull', shardHull);
      break;
    case 'bomber':
      add('legL', 'bomberLeg', bomberLeg, [0.18, 0.675, 0], frame, [-0.7, -0.1, 0.4]);
      add('legR', 'bomberLeg', bomberLeg, [-0.18, 0.675, 0], frame, [-0.7, -0.1, 0.4], true);
      add('torso', 'bomberTorso', bomberTorso, [0, 0.72, 0]);
      add('front', 'bomberLoad', bomberLoad, [0, 0, 0], add('armR', 'bomberArm', bomberArm, [-0.6, 1.36, 0]));
      break;
    case 'drill':
      add('hull', 'drillHull', drillHull, [0, 0, 0], body, [0, 0.4, 0.4]);
      add('front', 'drillCone', drillCone, [0, 0.5, 0.6]);
      break;
    case 'tesla':
      add('hull', 'teslaHull', teslaHull, [0, 0, 0], body, [0, 0.6, 0.5]);
      add('ring', 'teslaRing', teslaRing, [0, 1.02, 0]);
      break;
    case 'aegis':
      add('legL', 'aegisLeg', aegisLeg, [0.24, 0.61, 0], frame, [-0.62, -0.1, 0.4]);
      add('legR', 'aegisLeg', aegisLeg, [-0.24, 0.61, 0], frame, [-0.62, -0.1, 0.4], true);
      add('torso', 'aegisTorso', aegisTorso, [0, 0.64, 0]);
      add('ring', 'aegisRing', aegisRing, [0, 1.4, 0]);
      break;
    case 'magnet':
      add('legL', 'magnetLeg', magnetLeg, [0.27, 0.71, 0], frame, [-0.72, -0.1, 0.4]);
      add('legR', 'magnetLeg', magnetLeg, [-0.27, 0.71, 0], frame, [-0.72, -0.1, 0.4], true);
      add('torso', 'magnetTorso', magnetTorso, [0, 0.72, 0]);
      break;
    case 'ronin':
      add('legL', 'roninLeg', roninLeg, [0.13, 0.94, 0], frame, [-0.95, -0.2, 0.4]);
      add('legR', 'roninLeg', roninLeg, [-0.13, 0.94, 0], frame, [-0.95, -0.2, 0.4], true);
      add('torso', 'roninTorso', roninTorso, [0, 0.98, 0]);
      add('armR', 'roninArm', roninArm, [-0.42, 0.5, 0], parts.torso);
      break;
    case 'biker':
      add('hull', 'bikerHull', bikerHull, [0, 0, 0], body, [0, 0.6, 0.4]);
      break;
    case 'hacker':
      add('hull', 'hackerHull', hackerHull, [0, 0, 0], body, [0, 0.6, 0.45]);
      add('armR', 'hackerArm', hackerArm, [-0.37, 1.16, 0]);
      add('ring', 'hackerRing', hackerRing, [0, 1.12, 0]);
      break;
    case 'mirage':
    case 'echo':
      // Siempre en modo transparente, el de verdad también: que no se distingan por eso.
      mat.transparent = true;
      add('hull', 'mirageHull', mirageHull, [0, 0, 0], body, [0, 0.5, 0.35]);
      add('tail', 'mirageTail', mirageTail, [0, 0.82, -0.2]);
      break;
    case 'leech':
      add('hull', 'leechHull', leechHull);
      break;
    case 'watcher':
      add('hull', 'watcherHull', watcherHull);
      add('turret', 'watcherLens', watcherLens, [0, -0.16, 0.16]);
      break;
    case 'colossus':
    case 'titan': {
      const c = kind === 'titan' ? FROST : FURNACE;
      add('legL', `${kind}Leg`, colossusLeg(c), [0.62, 0.98, 0], frame, [-1, 0, 0.45]);
      add('legR', `${kind}Leg`, colossusLeg(c), [-0.62, 0.98, 0], frame, [-1, 0, 0.45], true);
      add('torso', `${kind}Torso`, kind === 'titan' ? titanTorso : colossusTorso(c), [0, 1.2, 0]);
      add('armL', `${kind}Arm`, colossusArm(c), [1.42, 2.3, 0]);
      add('armR', `${kind}Arm`, colossusArm(c), [-1.42, 2.3, 0], body, undefined, true);
      break;
    }
    // Las piezas del Leviatán giran sobre su propio centro.
    case 'leviathan':
      body.position.y = 0.72;
      add('hull', 'leviathanHead', leviathanHead);
      add('front', 'leviathanJaw', leviathanJaw, [0, -0.26, 0.12]);
      add('armL', 'leviathanHood', leviathanHood, [0.62, 0.1, -0.42]);
      add('armR', 'leviathanHood', leviathanHood, [-0.62, 0.1, -0.42], body, undefined, true);
      break;
    case 'vertebra':
      body.position.y = 0.7;
      add('hull', 'vertebraHull', vertebraHull);
      break;
    case 'stinger':
      body.position.y = 0.56;
      add('hull', 'stingerHull', stingerHull);
      break;
    // El Convoy: las compuertas y las puertas giran sobre su bisagra.
    case 'convoy':
      add('hull', 'convoyHull', convoyHull, [0, 0, 0], body, [0, 1.2, 0.4]);
      add('front', 'convoyJaw', convoyJaw, [0, 1, 2.1]);
      add('armL', 'convoyHatch', convoyHatch, [0.86, 2.44, -1.55]);
      add('armR', 'convoyHatch', convoyHatch, [-0.86, 2.44, -1.55], body, undefined, true);
      break;
    case 'gatling':
    case 'howitzer':
      add('hull', 'gunnerHull', gunnerHull, [0, 0, 0], body, [0, 1.2, 0.4]);
      add('turret', `${kind}Turret`, kind === 'gatling' ? gatlingTurret : howitzerTurret, [0, 2.06, 0]);
      break;
    case 'barracks':
      add('hull', 'barracksHull', barracksHull, [0, 0, 0], body, [0, 1.2, 0.4]);
      add('armL', 'barracksDoor', barracksDoor, [1.34, 1.98, 0]);
      add('armR', 'barracksDoor', barracksDoor, [-1.34, 1.98, 0], body, undefined, true);
      break;
    // El Shogun: la máscara se inclina; el pecho, no.
    case 'shogun':
      add('hull', 'shogunHull', shogunHull);
      add('front', 'shogunJaw', shogunJaw, [0, -1.16, 0.36]);
      add('ring', 'shogunHalo', shogunHalo, [0, 0.9, -1.3]);
      add('torso', 'shogunTorso', shogunTorso, [0, -2.3, -0.5], frame);
      break;
    case 'hand':
      add('hull', 'handHull', handHull);
      add('front', 'handFingers', handFingers, [0, 0.72, 0.5]);
      break;
    case 'hydra':
      add('hull', 'hydraHull', hydraHull, [0, 1.1, 0]);
      add('turret', 'hydraTurret', hydraTurret, [0, 1.4, 0]);
      for (let i = 0; i < 4; i++) {
        const leg = add(`leg${i as 0 | 1 | 2 | 3}`, 'hydraLeg', hydraLeg, [0, 1.02, 0], frame, [-1, 0.2, 0.4]);
        leg.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
      }
      break;
    case 'mothership':
      add('hull', 'motherHull', motherHull);
      add('ring', 'motherRing', motherRing, [0, -0.02, 0]);
      break;
  }
  return { kind, root, body, mat, parts, shield };
};

// Reutilizar modelos evita tirones: ni geometría ni programas nuevos en combate.
const pool = new Map<RobotKind, RobotModel[]>();

export const acquireRobotModel = (kind: RobotKind, elite: boolean): RobotModel => {
  const m = pool.get(kind)?.pop() ?? build(kind);
  m.mat.glow = 1;
  m.mat.opacity = 1;
  m.mat.flash = 0;
  m.mat.setFlashColor(PAL.white, 1.6);
  if (elite) m.mat.setRim(ELITE.color, 2.1);
  else m.mat.setRim(ROBOTS[kind].color, kind === 'leviathan' || isLimbKind(kind) ? 0.42 : 0.75);
  m.root.visible = true;
  return m;
};

export const releaseRobotModel = (m: RobotModel): void => {
  m.root.removeFromParent();
  const list = pool.get(m.kind);
  if (list) list.push(m);
  else pool.set(m.kind, [m]);
};
