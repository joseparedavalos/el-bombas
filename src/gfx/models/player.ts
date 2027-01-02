import { Color, Group, InstancedMesh, Matrix4, Mesh, Object3D } from 'three';
import type { BufferGeometry } from 'three';
import { PAL } from '../../game/config';
import { Kit } from '../Kit';
import { SurfaceMaterial } from '../materials';

const SUIT = { color: 0x2a3550, metal: 0.25, rough: 0.7 } as const;
const ARMOR = { color: PAL.orange, metal: 0.3, rough: 0.38 } as const;
const TRIM = { color: 0xcdbf9f, metal: 0.2, rough: 0.5 } as const;
const GEAR = { color: 0x3a4456, metal: 0.75, rough: 0.38 } as const;
const BLACK = { color: 0x12151c, metal: 0.4, rough: 0.6 } as const;

const leg = (k: Kit): void => {
  k.box(0.23, 0.32, 0.27, { ...SUIT, at: [0, -0.15, 0], bevel: 0.05 });
  k.box(0.22, 0.16, 0.1, { ...ARMOR, at: [0, -0.27, 0.13], bevel: 0.04 });
  k.box(0.21, 0.2, 0.24, { ...GEAR, at: [0, -0.37, 0], bevel: 0.04 });
  k.box(0.29, 0.2, 0.44, { color: 0x1d2430, metal: 0.4, rough: 0.55, at: [0, -0.51, 0.05], bevel: 0.06 });
  k.box(0.3, 0.13, 0.16, { ...ARMOR, at: [0, -0.52, 0.2], bevel: 0.05 });
  k.box(0.31, 0.05, 0.48, { ...BLACK, at: [0, -0.595, 0.05], bevel: 0.015 });
};

const pelvis = (k: Kit): void => {
  k.box(0.48, 0.2, 0.34, { ...SUIT, at: [0, 0.68, 0], bevel: 0.06 });
  k.box(0.52, 0.08, 0.38, { ...BLACK, at: [0, 0.755, 0], bevel: 0.03 });
  k.mirrorX(() => k.box(0.12, 0.15, 0.14, { color: 0x8a5a2a, metal: 0.1, rough: 0.8, at: [0.27, 0.7, 0.06], bevel: 0.03 }));
  k.box(0.14, 0.1, 0.05, { color: PAL.yellow, metal: 0.6, rough: 0.3, at: [0, 0.755, 0.19], bevel: 0.02 });
};

const chest = (k: Kit): void => {
  k.box(0.48, 0.18, 0.34, { ...SUIT, at: [0, 0.07, 0], bevel: 0.05 });
  k.box(0.74, 0.46, 0.5, { ...ARMOR, at: [0, 0.33, 0], bevel: 0.1, taper: 1.05 });
  k.box(0.48, 0.27, 0.1, { ...TRIM, at: [0, 0.35, 0.235], bevel: 0.045 });
  k.cyl(0.1, 0.1, 0.05, 16, { ...BLACK, at: [0, 0.35, 0.285], rot: [Math.PI / 2, 0, 0] });
  k.cyl(0.07, 0.07, 0.05, 16, { color: PAL.cyan, glow: 2.6, at: [0, 0.35, 0.3], rot: [Math.PI / 2, 0, 0] });
  k.mirrorX(() => {
    k.box(0.1, 0.48, 0.53, { ...BLACK, at: [0.27, 0.33, 0], bevel: 0.03 });
    k.ball(0.205, { ...ARMOR, at: [0.46, 0.43, 0], scale: [1, 0.8, 1.08], from: 0.35, seg: 14, rings: 6 });
    k.torus(0.185, 0.035, 16, 6, { ...TRIM, at: [0.46, 0.37, 0] });
    k.ball(0.15, { ...SUIT, at: [0.45, 0.36, 0], seg: 10, rings: 6 });
  });
  k.cyl(0.23, 0.2, 0.1, 16, { ...BLACK, at: [0, 0.58, 0] });

  // Mochila de explosivos.
  k.box(0.66, 0.6, 0.26, { ...GEAR, at: [0, 0.36, -0.36], bevel: 0.07 });
  k.box(0.7, 0.12, 0.3, { color: PAL.yellow, metal: 0.25, rough: 0.5, at: [0, 0.63, -0.36], bevel: 0.04 });
  for (let i = -2; i <= 2; i++) k.box(0.06, 0.125, 0.31, { ...BLACK, at: [i * 0.14, 0.631, -0.36], bevel: 0.01, rot: [0, 0, 0.35] });
  k.box(0.68, 0.07, 0.24, { ...BLACK, at: [0, 0.1, -0.44], bevel: 0.02 });
  k.mirrorX(() => {
    k.cyl(0.11, 0.07, 0.14, 12, { ...GEAR, at: [0.2, 0.02, -0.42] });
    k.cyl(0.075, 0.075, 0.03, 10, { color: 0xffa030, glow: 1.8, at: [0.2, -0.05, -0.42] });
  });
};

const helmet = (k: Kit): void => {
  k.ball(0.37, { ...ARMOR, at: [0, 0.27, 0], scale: [1, 0.94, 1.05], seg: 22, rings: 14 });
  const visorArc = (a: number): [number, number] => [-a, a * 2];
  k.ball(0.385, { ...BLACK, at: [0, 0.265, 0.004], scale: [1, 0.94, 1.05], from: 0.36, to: 0.74, arc: visorArc(1.4), seg: 18, rings: 6 });
  k.ball(0.398, { color: 0x19d3f5, glow: 0.95, metal: 0, rough: 0.1, at: [0, 0.262, 0.006], scale: [1, 0.94, 1.05], from: 0.41, to: 0.68, arc: visorArc(1.18), seg: 18, rings: 5 });
  k.box(0.11, 0.08, 0.6, { ...TRIM, at: [0, 0.6, -0.05], bevel: 0.035 });
  k.box(0.06, 0.05, 0.5, { ...BLACK, at: [0, 0.645, -0.06], bevel: 0.02 });
  k.mirrorX(() => {
    k.cyl(0.13, 0.13, 0.1, 14, { ...GEAR, at: [0.37, 0.25, -0.02], rot: [0, 0, Math.PI / 2] });
    k.cyl(0.06, 0.06, 0.03, 12, { color: PAL.cyan, glow: 2.4, at: [0.425, 0.25, -0.02], rot: [0, 0, Math.PI / 2] });
  });
  k.limb([0.37, 0.34, -0.06], [0.42, 0.72, -0.16], 0.03, { ...BLACK, bevel: 0.008 });
  k.ball(0.045, { color: 0xff3b30, glow: 4, at: [0.42, 0.74, -0.165], seg: 8, rings: 5 });
  k.box(0.32, 0.13, 0.14, { ...GEAR, at: [0, 0.04, 0.3], bevel: 0.04 });
  k.mirrorX(() => k.cyl(0.055, 0.055, 0.08, 10, { ...TRIM, at: [0.13, 0.03, 0.37], rot: [Math.PI / 2, 0, 0] }));
};

const launcher = (k: Kit): void => {
  const along = { rot: [Math.PI / 2, 0, 0] } as const;
  k.cyl(0.15, 0.15, 0.98, 16, { ...GEAR, ...along, at: [0, 0, 0.22] });
  k.cyl(0.18, 0.18, 0.34, 16, { ...TRIM, ...along, at: [0, 0, 0.1], bevel: 0.04 });
  k.cyl(0.185, 0.185, 0.06, 16, { color: PAL.orangeDeep, metal: 0.3, rough: 0.5, ...along, at: [0, 0, 0.1] });
  k.cyl(0.19, 0.2, 0.13, 16, { ...BLACK, ...along, at: [0, 0, 0.66] });
  k.torus(0.155, 0.028, 18, 6, { color: 0xff7a1f, glow: 2.6, ...along, at: [0, 0, 0.735] });
  k.cyl(0.13, 0.13, 0.01, 16, { color: 0x020203, metal: 0, rough: 1, ...along, at: [0, 0, 0.728] });
  k.cyl(0.19, 0.19, 0.17, 16, { color: PAL.yellow, metal: 0.4, rough: 0.45, rot: [0, 0, Math.PI / 2], at: [0, -0.17, 0.2], bevel: 0.04 });
  k.cyl(0.1, 0.1, 0.19, 12, { ...BLACK, rot: [0, 0, Math.PI / 2], at: [0, -0.17, 0.2] });
  k.box(0.1, 0.1, 0.26, { ...BLACK, at: [0, 0.21, 0.32], bevel: 0.025 });
  k.ball(0.04, { color: 0xff2a36, glow: 5, at: [0, 0.21, 0.46], seg: 8, rings: 5 });
  k.box(0.16, 0.2, 0.24, { ...BLACK, at: [0, -0.02, -0.33], bevel: 0.05 });
  // Brazos: van con el arma para que el retroceso los arrastre.
  k.limb([-0.12, 0.08, -0.06], [-0.2, -0.16, 0.02], 0.17, { ...SUIT, bevel: 0.05 });
  k.limb([-0.2, -0.16, 0.02], [-0.02, -0.2, 0.1], 0.15, { ...ARMOR, bevel: 0.045 });
  k.box(0.17, 0.15, 0.17, { ...TRIM, at: [-0.02, -0.18, 0.08], bevel: 0.05 });
  k.limb([0.78, 0.08, -0.06], [0.66, -0.17, 0.2], 0.17, { ...SUIT, bevel: 0.05 });
  k.limb([0.66, -0.17, 0.2], [0.16, -0.16, 0.44], 0.15, { ...ARMOR, bevel: 0.045 });
  k.box(0.18, 0.15, 0.18, { ...TRIM, at: [0.1, -0.13, 0.46], bevel: 0.05 });
};

const canister = (): BufferGeometry => {
  const k = new Kit();
  k.cyl(0.062, 0.062, 0.2, 10, { color: 0xffffff, glow: 1.5, metal: 0.1, rough: 0.3 });
  k.cyl(0.07, 0.07, 0.045, 10, { ...BLACK, at: [0, 0.1, 0] });
  k.cyl(0.07, 0.07, 0.045, 10, { ...BLACK, at: [0, -0.1, 0] });
  return k.build();
};

const TANKS = 8;
const HIP = 0.62;
const WAIST = 0.72;
const NECK = 0.62;
const GUN = [-0.34, 0.34, 0.1] as const;

/** El Bombas: casco naranja, visor cian, mochila con cartuchos que muestran las bombas disponibles. */
export class PlayerModel {
  readonly root = new Group();
  readonly hips = new Group();
  readonly torso = new Group();
  readonly gun = new Group();
  readonly legL: Mesh;
  readonly legR: Mesh;
  readonly head: Mesh;
  readonly muzzle = new Object3D();
  readonly laser = new Object3D();
  readonly mat = new SurfaceMaterial({ color: 0xffd9a8, strength: 0.55 });
  /** Silueta completa en pose neutra para la estela del dash. */
  readonly ghost: BufferGeometry;

  private readonly tanks: InstancedMesh;
  private readonly full = new Color(1.25, 0.62, 0.1);
  private readonly spent = new Color(0.03, 0.035, 0.05);
  private shown = -1;

  constructor() {
    const part = (draw: (k: Kit) => void, ao?: readonly [number, number, number]): Mesh => {
      const k = new Kit();
      draw(k);
      const m = new Mesh(k.build(ao), this.mat);
      m.castShadow = true;
      return m;
    };
    this.legL = part(leg, [-0.62, 0.1, 0.35]);
    this.legR = new Mesh(this.legL.geometry, this.mat);
    this.legR.castShadow = true;
    this.legL.position.set(0.16, HIP, 0);
    this.legR.position.set(-0.16, HIP, 0);
    this.hips.add(this.legL, this.legR, part(pelvis));

    this.torso.position.y = WAIST;
    this.head = part(helmet);
    this.head.position.y = NECK;
    this.gun.position.set(...GUN);
    this.gun.add(part(launcher));
    this.muzzle.position.set(0, 0, 0.78);
    this.laser.position.set(0, 0.21, 0.48);
    this.gun.add(this.muzzle, this.laser);

    this.tanks = new InstancedMesh(canister(), this.mat, TANKS);
    this.tanks.frustumCulled = false;
    this.torso.add(part(chest), this.head, this.gun, this.tanks);
    this.root.add(this.hips, this.torso);

    const g = new Kit();
    g.group({ at: [0.16, HIP, 0] }, () => leg(g));
    g.group({ at: [-0.16, HIP, 0] }, () => leg(g));
    g.group({ at: [0, WAIST, 0] }, () => {
      chest(g);
      g.group({ at: [0, NECK, 0] }, () => helmet(g));
      g.group({ at: GUN }, () => launcher(g));
    });
    this.ghost = g.build();
    this.setAmmo(4, 4);
  }

  /** Enciende tantos cartuchos como bombas queden por lanzar. */
  setAmmo(available: number, max: number): void {
    const key = available * 100 + max;
    if (key === this.shown) return;
    this.shown = key;
    const m = new Matrix4();
    const cols = 4;
    const count = Math.min(max, TANKS);
    for (let i = 0; i < TANKS; i++) {
      const row = Math.floor(i / cols);
      const y = count > cols ? 0.5 - row * 0.26 : 0.37;
      if (i < count) m.makeTranslation(-0.225 + (i % cols) * 0.15, y, -0.54);
      else m.makeScale(0, 0, 0);
      this.tanks.setMatrixAt(i, m);
      this.tanks.setColorAt(i, i < available ? this.full : this.spent);
    }
    this.tanks.instanceMatrix.needsUpdate = true;
    if (this.tanks.instanceColor) this.tanks.instanceColor.needsUpdate = true;
  }
}
