import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { BLOCKS } from '../game/ArenaGrid';
import { ARENA, PAL } from '../game/config';
import { seeded } from '../game/math';
import { Kit } from './Kit';
import { SurfaceMaterial } from './materials';
import { makeFloorTextures } from './textures';

const { halfW, halfD } = ARENA;
const SEG = 3;

const DARK = { color: 0x39424f, metal: 0.7, rough: 0.5 } as const;
const DEEP = { color: 0x1c222c, metal: 0.6, rough: 0.6 } as const;

/** Un tramo de muro de `n` segmentos con la cara interior hacia +Z. */
const wall = (k: Kit, n: number, h: number, gateAt: number): void => {
  const len = n * SEG;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * SEG;
    const gate = i === gateAt || i === n - 1 - gateAt;
    k.group({ at: [x, 0, 0] }, () => {
      k.box(SEG - 0.05, h, 0.55, { ...DARK, at: [0, h / 2, 0], bevel: 0.07 });
      k.box(SEG - 0.5, h * 0.42, 0.08, { ...DEEP, at: [0, h * 0.36, 0.27], bevel: 0.02 });
      // Franjas de peligro retroiluminadas.
      const sh = h * 0.3;
      for (let s = -4; s <= 4; s++) {
        const c = s * 0.29;
        k.prism([[c - 0.14, -sh / 2], [c, -sh / 2], [c + 0.14, sh / 2], [c, sh / 2]], 0.03, {
          color: gate ? PAL.red : PAL.yellow, glow: gate ? 1.5 : 0.75, metal: 0, rough: 0.6, at: [0, h * 0.36, 0.32],
        });
      }
      // Tubo de neón superior.
      k.box(SEG - 0.42, 0.07, 0.09, { color: gate ? 0xff3a30 : 0xff7a20, glow: 3.4, at: [0, h + 0.05, 0.16], bevel: 0.02 });
      k.box(SEG - 0.3, 0.06, 0.2, { ...DEEP, at: [0, h + 0.01, 0.14], bevel: 0.02 });
      k.box(0.24, h + 0.16, 0.7, { color: 0x4d5868, metal: 0.75, rough: 0.42, at: [-SEG / 2, (h + 0.16) / 2, 0], bevel: 0.05 });
      k.box(0.1, 0.1, 0.1, { color: PAL.cyan, glow: 2.4, at: [-SEG / 2, h + 0.02, 0.36], bevel: 0.02 });
    });
  }
  k.box(0.24, h + 0.16, 0.7, { color: 0x4d5868, metal: 0.75, rough: 0.42, at: [len / 2, (h + 0.16) / 2, 0], bevel: 0.05 });
};

/** Generador: bloque indestructible con núcleo de energía. */
const generator = (k: Kit): void => {
  k.box(2.92, 0.4, 2.92, { color: 0x2c343f, metal: 0.65, rough: 0.55, at: [0, 0.2, 0], bevel: 0.08 });
  k.box(2.6, 0.75, 2.6, { color: 0x56637a, metal: 0.72, rough: 0.4, at: [0, 0.72, 0], bevel: 0.12, taper: 0.94 });
  k.box(2.24, 0.16, 2.24, { color: 0x333d4c, metal: 0.7, rough: 0.45, at: [0, 1.16, 0], bevel: 0.06 });
  k.radial(4, () => {
    k.box(1.5, 0.34, 0.08, { ...DEEP, at: [0, 0.7, 1.29], bevel: 0.03, rot: [-0.045, 0, 0] });
    for (let i = -2; i <= 2; i++) k.box(0.16, 0.24, 0.05, { color: PAL.cyan, glow: 1.5, at: [i * 0.28, 0.7, 1.33], bevel: 0.02 });
    k.group({ at: [1.13, 0, 1.13], rot: [0, Math.PI / 4, 0] }, () => {
      k.box(0.7, 1.12, 0.36, { color: PAL.yellow, metal: 0.25, rough: 0.55, at: [0, 0.6, 0.14], bevel: 0.07 });
      k.box(0.72, 0.18, 0.38, { color: 0x14171d, metal: 0.3, rough: 0.6, at: [0, 0.44, 0.14], bevel: 0.05 });
      k.box(0.72, 0.18, 0.38, { color: 0x14171d, metal: 0.3, rough: 0.6, at: [0, 0.82, 0.14], bevel: 0.05 });
    });
  });
  k.lathe([[0.92, 1.2], [0.92, 1.32], [0.8, 1.38], [0.66, 1.38], [0.62, 1.26], [0, 1.26]], 24, { color: 0x67758c, metal: 0.85, rough: 0.3 });
  k.cyl(0.6, 0.6, 0.04, 24, { color: 0x0f8fc4, glow: 0.55, at: [0, 1.27, 0] });
  k.cyl(0.2, 0.2, 0.06, 16, { color: PAL.cyan, glow: 1.8, at: [0, 1.28, 0] });
};

/** Todo lo que rodea la arena: pasarela, tuberías y torres que se hunden en la niebla. */
const surroundings = (k: Kit): void => {
  const rnd = seeded(7);
  const ring = (d: number, y: number, w: number): void => {
    k.box(halfW * 2 + d * 2 + w, 0.3, w, { ...DEEP, color: 0x161c26, at: [0, y, -halfD - d], bevel: 0.05 });
    k.box(halfW * 2 + d * 2 + w, 0.3, w, { ...DEEP, color: 0x161c26, at: [0, y, halfD + d], bevel: 0.05 });
    k.box(w, 0.3, halfD * 2 + d * 2 - w, { ...DEEP, color: 0x161c26, at: [-halfW - d, y, 0], bevel: 0.05 });
    k.box(w, 0.3, halfD * 2 + d * 2 - w, { ...DEEP, color: 0x161c26, at: [halfW + d, y, 0], bevel: 0.05 });
  };
  ring(2.1, -0.45, 3.4);
  for (const [d, r, y, hex] of [[1.25, 0.2, -0.12, 0x5a4a3a], [1.8, 0.13, -0.18, 0x3f5266], [3.2, 0.28, -0.05, 0x38414f]] as const) {
    const px = halfW + d;
    const pz = halfD + d;
    const pipe = { color: hex, metal: 0.8, rough: 0.35, round: true } as const;
    k.limb([-px, y, -pz], [px, y, -pz], r * 2, pipe);
    k.limb([-px, y, pz], [px, y, pz], r * 2, pipe);
    k.limb([-px, y, -pz], [-px, y, pz], r * 2, pipe);
    k.limb([px, y, -pz], [px, y, pz], r * 2, pipe);
  }
  for (let x = -halfW; x <= halfW; x += SEG) {
    for (const s of [-1, 1]) {
      k.box(0.3, 0.55, 2.6, { color: 0x2b3340, metal: 0.7, rough: 0.5, at: [x, -0.2, s * (halfD + 2.3)], bevel: 0.05 });
      k.box(0.12, 0.05, 0.5, { color: PAL.cyan, glow: 1.1, at: [x, 0.09, s * (halfD + 2.5)], bevel: 0.01 });
    }
  }
  for (let z = -halfD + SEG; z < halfD; z += SEG) {
    for (const s of [-1, 1]) {
      k.box(2.6, 0.55, 0.3, { color: 0x2b3340, metal: 0.7, rough: 0.5, at: [s * (halfW + 2.3), -0.2, z], bevel: 0.05 });
      k.box(0.5, 0.05, 0.12, { color: PAL.cyan, glow: 1.1, at: [s * (halfW + 2.5), 0.09, z], bevel: 0.01 });
    }
  }
  // Torres de esquina con foco.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.group({ at: [sx * (halfW + 0.5), 0, sz * (halfD + 0.5)] }, () => {
        const h = sz > 0 ? 1.1 : 2.1;
        k.box(1.3, h, 1.3, { color: 0x465163, metal: 0.72, rough: 0.42, at: [0, h / 2, 0], bevel: 0.12, taper: 0.86 });
        k.box(1.22, 0.12, 1.22, { color: 0xff7a20, glow: 2.6, at: [0, h * 0.72, 0], bevel: 0.03 });
        k.cyl(0.34, 0.26, 0.3, 14, { color: 0x20262f, metal: 0.7, rough: 0.4, at: [0, h + 0.15, 0] });
        k.ball(0.22, { color: 0xbfeaff, glow: 4, at: [0, h + 0.32, 0], seg: 12, rings: 6 });
      });
    }
  }
  // Torres del fondo, solo al norte: es donde la cámara ve el horizonte.
  for (let i = 0; i < 30; i++) {
    const a = Math.PI + ((i - 14.5) / 14.5) * 1.32 + (rnd() - 0.5) * 0.07;
    const d = 25 + rnd() * 22;
    const x = Math.sin(a) * d * 1.2;
    const z = Math.cos(a) * d;
    if (Math.abs(x) < halfW + 6 && Math.abs(z) < halfD + 6) continue;
    const w = 2.5 + rnd() * 4;
    const dp = 2.5 + rnd() * 4;
    const top = -3 + rnd() * (d > 34 ? 6 : 1.5);
    const h = 9 + rnd() * 5;
    k.box(w, h, dp, { color: 0x1d2531, metal: 0.55, rough: 0.6, at: [x, top - h / 2, z], bevel: 0.12 });
    k.box(w * 0.6, 0.5, dp * 0.6, { color: 0x2a3443, metal: 0.6, rough: 0.5, at: [x, top + 0.25, z], bevel: 0.08 });
    const hex = rnd() < 0.55 ? 0x39c8ff : 0xff8a30;
    for (let j = 0; j < 4; j++) {
      const y = top - 0.8 - j * 1.1;
      k.box(w * (0.3 + rnd() * 0.5), 0.13, 0.06, { color: hex, glow: 0.7 + rnd() * 1.3, at: [x, y, z + dp / 2 + 0.02], bevel: 0 });
    }
  }
  decks(k, rnd);
};

/** Cubiertas inferiores: lo que se ve más allá del borde sur y de los laterales. */
const decks = (k: Kit, rnd: () => number): void => {
  const STEP = 5.4;
  for (let ix = -8; ix <= 8; ix++) {
    for (let iz = -2; iz <= 7; iz++) {
      const x = ix * STEP;
      const z = iz * STEP;
      // Empiezan bajo la pasarela: vistas desde arriba asoman justo tras el borde.
      const out = Math.max(Math.abs(x) - halfW, z - halfD);
      if (out < 0.1 || out > 24) continue;
      const w = 3.5 + rnd() * 1.3;
      const d = 3.5 + rnd() * 1.3;
      const top = -3.6 - out * 0.12 - rnd() * 2.6;
      k.box(w, 7, d, { color: 0x1b232f, metal: 0.55, rough: 0.6, at: [x, top - 3.5, z], bevel: 0.14 });
      k.box(w * 0.74, 0.22, d * 0.74, { color: 0x263040, metal: 0.65, rough: 0.5, at: [x, top + 0.11, z], bevel: 0 });
      const hex = rnd() < 0.6 ? 0x2fb4ea : 0xff8a30;
      const y = top + 0.25;
      const kind = rnd();
      if (kind < 0.4) {
        for (const e of [-1, 1]) k.box(w * 0.5, 0.05, 0.12, { color: hex, glow: 0.85, at: [x, y, z + e * d * 0.3], bevel: 0 });
      } else if (kind < 0.72) {
        for (let j = -1.5; j <= 1.5; j++) k.box(w * 0.5, 0.12, d * 0.09, { color: 0x0c1118, metal: 0.5, rough: 0.7, at: [x, y, z + j * d * 0.16], bevel: 0 });
        k.box(0.22, 0.12, 0.22, { color: 0xff3a30, glow: 1.6, at: [x + w * 0.42, top + 0.06, z + d * 0.42], bevel: 0 });
      } else {
        k.cyl(d * 0.25, d * 0.25, 0.3, 14, { color: 0x2f3b4d, metal: 0.7, rough: 0.4, at: [x, y, z] });
        k.torus(d * 0.17, 0.06, 18, 5, { color: hex, glow: 0.5, at: [x, y + 0.17, z] });
      }
      // Ventanas de la cara que mira a la cámara.
      for (let j = 0; j < 2; j++) k.box(w * (0.3 + rnd() * 0.4), 0.14, 0.06, { color: hex, glow: 0.7, at: [x, top - 0.9 - j * 1.2, z + d / 2 + 0.02], bevel: 0 });
    }
  }
  // Tráfico entre los bloques, muy abajo.
  for (let i = -8; i < 8; i++) {
    const c = (i + 0.5) * STEP;
    const hex = i % 2 ? 0xff7a22 : 0x2a9fe0;
    if (Math.abs(c) > halfW + 5) k.box(0.16, 0.05, 74, { color: hex, glow: 0.5, at: [c, -11, 8], bevel: 0 });
    if (c > halfD + 5 && c < halfD + 26) k.box(96, 0.05, 0.16, { color: hex, glow: 0.5, at: [0, -11, c], bevel: 0 });
  }
};

const fanBlades = (): Kit => {
  const k = new Kit();
  k.radial(7, () => k.box(0.62, 0.06, 1.9, { color: 0x4a5668, metal: 0.8, rough: 0.35, at: [0, 0, 1.15], rot: [0, 0, 0.42], bevel: 0.02 }));
  return k.cyl(0.42, 0.34, 0.34, 16, { color: PAL.yellow, metal: 0.4, rough: 0.5, at: [0, 0.06, 0] });
};

const coreRing = (): Kit => {
  const k = new Kit();
  k.torus(0.62, 0.045, 28, 8, { color: PAL.cyan, glow: 1.7 });
  k.radial(3, () => k.box(0.2, 0.16, 0.2, { color: 0xcfd9e6, metal: 0.9, rough: 0.25, at: [0, 0, 0.62], bevel: 0.04 }));
  return k;
};

/** Parte visual y estática de la arena más sus pequeñas animaciones. */
export class ArenaView {
  readonly root = new Group();
  private readonly floorMat: MeshStandardMaterial;
  private readonly fans: Mesh[] = [];
  private readonly rings: InstancedMesh;
  private readonly emissive = new Color(1, 1, 1);
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3(1, 1, 1);
  private t = 0;
  /** 0 = calma, 1 = alarma (oleada con mini-jefe): tiñe las luces del suelo. */
  alarm = 0;

  constructor(high: boolean, anisotropy: number) {
    const tex = makeFloorTextures(high ? 'high' : 'low', anisotropy, BLOCKS);
    this.floorMat = new MeshStandardMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      roughnessMap: tex.ormMap,
      metalnessMap: tex.ormMap,
      emissiveMap: tex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 1,
      metalness: 1,
      roughness: 1,
    });
    this.floorMat.normalScale.set(0.9, 0.9);
    const floor = new Mesh(new PlaneGeometry(halfW * 2, halfD * 2).rotateX(-Math.PI / 2), this.floorMat);
    floor.receiveShadow = true;
    this.root.add(floor);

    const mat = new SurfaceMaterial({ color: 0x6f9cff, strength: 0.1 });
    const solid = new Kit();
    const nx = (halfW * 2) / SEG;
    const nz = (halfD * 2) / SEG;
    solid.group({ at: [0, 0, -halfD - 0.28] }, () => wall(solid, nx, 1.05, 4));
    solid.group({ at: [0, 0, halfD + 0.28], rot: [0, Math.PI, 0] }, () => wall(solid, nx, 0.5, 4));
    solid.group({ at: [-halfW - 0.28, 0, 0], rot: [0, Math.PI / 2, 0] }, () => wall(solid, nz, 0.85, 4));
    solid.group({ at: [halfW + 0.28, 0, 0], rot: [0, -Math.PI / 2, 0] }, () => wall(solid, nz, 0.85, 4));
    for (const b of BLOCKS) solid.group({ at: [b.x, 0, b.z] }, () => generator(solid));
    const structure = new Mesh(solid.build([0, 0.7, 0.45]), mat);
    structure.castShadow = true;
    structure.receiveShadow = true;
    this.root.add(structure);

    const far = new Kit();
    surroundings(far);
    for (const x of [-7.5, 7.5]) {
      far.torus(2.6, 0.22, 30, 8, { color: 0x4a5566, metal: 0.8, rough: 0.35, at: [x, -0.5, -halfD - 6.6] });
      far.cyl(2.5, 2.5, 0.1, 30, { color: 0xff6a1a, glow: 0.7, at: [x, -2.4, -halfD - 6.6] });
    }
    this.root.add(new Mesh(far.build(), mat));

    const blades = fanBlades().build();
    for (const x of [-7.5, 7.5]) {
      const fan = new Mesh(blades, mat);
      fan.position.set(x, -0.75, -halfD - 6.6);
      this.fans.push(fan);
      this.root.add(fan);
    }

    this.rings = new InstancedMesh(coreRing().build(), mat, BLOCKS.length);
    this.rings.frustumCulled = false;
    this.root.add(this.rings);

    this.root.traverse((o) => {
      if (o instanceof Mesh && !(o instanceof InstancedMesh)) {
        o.updateMatrix();
        o.matrixAutoUpdate = this.fans.includes(o);
      }
    });
    this.update(0);
  }

  update(dt: number): void {
    this.t += dt;
    for (const [i, f] of this.fans.entries()) f.rotation.y = this.t * (i ? -3.1 : 3.6);
    BLOCKS.forEach((b, i) => {
      const bob = Math.sin(this.t * 1.7 + i * 1.4) * 0.07;
      this.q.setFromAxisAngle(this.p.set(0, 1, 0), this.t * (i % 2 ? 1.1 : -1.1));
      this.m.compose(this.p.set(b.x, 1.62 + bob, b.z), this.q, this.s);
      this.rings.setMatrixAt(i, this.m);
    });
    this.rings.instanceMatrix.needsUpdate = true;

    const pulse = 0.9 + 0.1 * Math.sin(this.t * 1.9);
    const siren = 0.5 + 0.5 * Math.sin(this.t * 5.5);
    const a = this.alarm;
    this.emissive.setRGB(1 + a * siren * 1.6, 1 - a * 0.45, 1 - a * 0.7);
    this.floorMat.emissive.copy(this.emissive);
    this.floorMat.emissiveIntensity = pulse;
  }
}
