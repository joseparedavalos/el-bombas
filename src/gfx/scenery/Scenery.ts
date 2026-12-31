import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, Texture } from 'three';
import { PAL } from '../../game/config';
import { LEVEL } from '../../game/level';
import { damp } from '../../game/math';
import type { Span } from '../../systems/SectorSystem';
import { fxTime, premultiplied } from '../batches';
import { Kit } from '../Kit';
import { SurfaceMaterial, shadowOnly } from '../materials';
import type { Stage } from '../Stage';
import { Bridges } from './Bridges';
import { City } from './City';
import { DECOR, buildDecks } from './decor';
import { Decals } from './Decals';
import { findRuns } from './edges';
import { Floor } from './Floor';
import { Liquids } from './Liquids';
import { PROP_MODELS } from './props';
import { PROP_SHADES } from './shades';
import { Signs } from './Signs';
import { buildEdges, buildPylons, findMouths } from './structure';

const coreRing = (): BufferGeometry => {
  const k = new Kit();
  k.torus(0.62, 0.045, 28, 8, { color: PAL.cyan, glow: 1.7 });
  k.radial(3, () => k.box(0.2, 0.16, 0.2, { color: 0xcfd9e6, metal: 0.9, rough: 0.25, at: [0, 0, 0.62], bevel: 0.04 }));
  return k.build();
};

const radarDish = (): BufferGeometry => {
  const k = new Kit();
  k.box(0.5, 0.8, 0.5, { color: 0x5b6a7e, metal: 0.7, rough: 0.4, at: [0, 0.4, 0], bevel: 0.08 });
  k.group({ at: [0, 1.5, 0.1], rot: [0.35, 0, 0] }, () => {
    k.box(4.4, 1.1, 0.16, { color: 0xd3dde8, metal: 0.45, rough: 0.35, bevel: 0.05, taper: [0.9, 1] });
    for (let i = -3; i <= 3; i++) k.box(0.07, 1.12, 0.22, { color: 0x7f8da3, metal: 0.8, rough: 0.35, at: [i * 0.6, 0, -0.04], bevel: 0.015 });
    k.box(4.2, 0.07, 0.06, { color: 0x86c4ff, glow: 2.2, at: [0, 0.5, 0.1], bevel: 0.01 });
    k.limb([0, -0.3, 0.1], [0, 0, 1], 0.1, { color: 0x7f8da3, metal: 0.8, rough: 0.35, bevel: 0.02 });
    k.ball(0.14, { color: 0xff3a30, glow: 3, at: [0, 0, 1], seg: 10, rings: 6 });
  });
  return k.build();
};

/** Holograma sólido: solo se ven los bordes y las líneas de barrido. */
const hologram = (): ShaderMaterial => premultiplied(
  /* glsl */ `
  attribute vec3 color;
  varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vY;
  void main() {
    vec4 w = modelMatrix * vec4( position, 1.0 );
    vN = mat3( modelMatrix ) * normal; vV = cameraPosition - w.xyz; vC = color; vY = w.y;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  /* glsl */ `
  uniform float uTime;
  varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vY;
  void main() {
    float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
    float scan = 0.62 + 0.38 * sin( vY * 34.0 - uTime * 5.0 );
    float bar = exp( -pow( ( fract( vY * 0.24 - uTime * 0.22 ) - 0.5 ) * 8.0, 2.0 ) );
    gl_FragColor = vec4( vC * ( ( 0.16 + f * f * 1.5 ) * scan + bar * 0.4 ), 0.12 );
  }`,
);

const holoTree = (): BufferGeometry => {
  const k = new Kit();
  const leaf = [0x3dffa0, 0x8affd0, 0xff9ad0] as const;
  k.limb([0, 0, 0], [0.1, 1.2, 0], 0.34, { color: 0x6affc0, round: true, taper: 0.6 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.256;
    k.limb([0.1, 1.1, 0], [Math.sin(a) * 1, 1.9 + (i % 2) * 0.3, Math.cos(a) * 1], 0.14, { color: 0x6affc0, round: true, taper: 0.5 });
    k.ball(0.62 + (i % 3) * 0.1, { color: leaf[i % 3]!, at: [Math.sin(a) * 1.05, 2.25 + (i % 2) * 0.3, Math.cos(a) * 1.05], scale: [1, 0.72, 1], seg: 12, rings: 7 });
  }
  k.ball(0.85, { color: leaf[0], at: [0, 2.9, 0], scale: [1, 0.75, 1], seg: 14, rings: 8 });
  return k.build();
};

const holoBomb = (): BufferGeometry => {
  const k = new Kit();
  k.ball(1, { color: 0xffa62e, seg: 22, rings: 14 });
  k.cyl(0.34, 0.34, 0.3, 14, { color: 0xffd08a, at: [0, 1.05, 0] });
  k.limb([0, 1.15, 0], [0.35, 1.6, 0], 0.09, { color: 0xffd08a, round: true });
  k.limb([0.35, 1.6, 0], [0.8, 1.7, 0], 0.09, { color: 0xffd08a, round: true });
  k.ball(0.2, { color: 0xff4a1e, at: [0.86, 1.72, 0], seg: 10, rings: 8 });
  return k.build();
};

/** Todo lo que se ve y no se mueve por las reglas: distritos, puentes, ciudad y sus animaciones. */
export class Scenery {
  readonly root = new Group();
  /** 0 = calma, 1 = alarma (oleada con mini-jefe): tiñe las luces del suelo. */
  alarm = 0;

  private readonly floor: Floor;
  private readonly city: City;
  private readonly bridges: Bridges;
  private readonly signs: Signs;
  private readonly rings: InstancedMesh;
  private readonly cores: readonly { x: number; z: number }[];
  private readonly radar: Mesh;
  private readonly tree: Mesh;
  private readonly bomb: Mesh;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3(1, 1, 1);
  private t = 0;

  constructor(private readonly stage: Stage, private readonly spans: readonly Span[], noise: Texture) {
    const anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy());
    const runs = findRuns();
    const mouths = findMouths(runs);
    const mat = new SurfaceMaterial({ color: 0x8fb0ff, strength: 0.1 });

    this.floor = new Floor(stage.highDetail, anisotropy);
    this.city = new City(stage.haze, stage.cityGlow);
    this.signs = new Signs(anisotropy, fxTime, mouths);
    this.bridges = new Bridges(spans, mat);
    this.root.add(this.floor.mesh, this.city.root, new Liquids(noise).mesh, new Decals(noise, anisotropy, runs, mouths).mesh, this.signs.mesh, this.bridges.root);

    // Dos mallas por distrito: lo que se apoya en el suelo y lo que rodea y cuelga de la plataforma.
    for (const sector of LEVEL.sectors) {
      const solid = new Kit();
      for (const p of LEVEL.props) {
        if (p.sector === sector.index) solid.group({ at: [p.x, 0, p.z] }, () => PROP_MODELS[p.kind](solid, p));
      }
      const around = new Kit();
      buildEdges(around, runs, sector.index);
      buildPylons(around, sector.index);
      buildDecks(around, sector.index);
      DECOR[sector.id](around);
      for (const g of [solid.build([0, 0.7, 0.45], 'south'), around.build(undefined, 'south')]) {
        const mesh = new Mesh(g, mat);
        mesh.receiveShadow = true;
        this.root.add(mesh);
      }
    }

    const shades = new Kit();
    for (const p of LEVEL.props) shades.group({ at: [p.x, 0, p.z] }, () => PROP_SHADES[p.kind](shades, p));
    for (const m of mouths) {
      for (const s of [-1, 1]) {
        const [x, z] = [m.x + (Math.cos(m.heading) * s * m.width) / 2, m.z - (Math.sin(m.heading) * s * m.width) / 2];
        shades.box(0.36, 0.95, 0.36, { color: 0, at: [x, 0.48, z], bevel: 0 });
      }
    }
    const shade = new Mesh(shades.build(), shadowOnly);
    shade.castShadow = true;
    this.root.add(shade);

    this.cores = LEVEL.props.filter((p) => p.kind === 'generador');
    this.rings = new InstancedMesh(coreRing(), mat, this.cores.length);
    this.radar = new Mesh(radarDish(), mat);
    this.radar.position.set(35.4, 2, -47.2);
    const holo = hologram();
    this.tree = new Mesh(holoTree(), holo);
    const pond = LEVEL.props.find((p) => p.kind === 'holoarbol')!;
    this.tree.position.set(pond.x, 1.1, pond.z);
    this.bomb = new Mesh(holoBomb(), holo);
    this.bomb.position.set(-10.4, 1.9, -15.8);
    this.tree.renderOrder = this.bomb.renderOrder = 2.6;
    this.root.add(this.rings, this.radar, this.tree, this.bomb);

    const moving = new Set<unknown>([this.radar, this.tree, this.bomb]);
    this.root.traverse((o) => {
      if (moving.has(o)) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    this.spinCores();
    this.rings.computeBoundingSphere();
    this.rings.boundingSphere!.radius += 1;
  }

  update(dt: number): void {
    this.t += dt;
    const { focus } = this.stage.rig;
    this.city.update(focus.x, focus.z);
    this.bridges.update(dt);
    const gates = this.signs.gates.value;
    for (const [i, s] of this.spans.entries()) gates[i] = s.t < 0 ? 0 : damp(gates[i]!, 1.05, s.t > 900 ? 60 : 3.2, dt);

    this.spinCores();
    this.radar.rotation.y = this.t * 0.9;
    this.tree.rotation.y = this.t * 0.22;
    this.bomb.rotation.y = this.t * 0.8;
    this.bomb.position.y = 1.9 + Math.sin(this.t * 1.3) * 0.12;

    this.floor.pulse = 0.9 + 0.1 * Math.sin(this.t * 1.9);
    this.floor.alarm = this.alarm * (0.55 + 0.45 * Math.sin(this.t * 5.5));
  }

  private spinCores(): void {
    this.cores.forEach((c, i) => {
      const bob = Math.sin(this.t * 1.7 + i * 1.4) * 0.07;
      this.q.setFromAxisAngle(this.p.set(0, 1, 0), this.t * (i % 2 ? 1.1 : -1.1));
      this.m.compose(this.p.set(c.x, 1.62 + bob, c.z), this.q, this.s);
      this.rings.setMatrixAt(i, this.m);
    });
    this.rings.instanceMatrix.needsUpdate = true;
  }
}

