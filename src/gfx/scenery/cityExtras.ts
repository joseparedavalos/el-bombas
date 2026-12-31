import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { PAL } from '../../game/config';
import type { Level, Prop } from '../../game/level';
import { clamp01, smooth } from '../../game/math';
import { premultiplied } from '../batches';
import { Kit } from '../Kit';
import { shadowOnly } from '../materials';
import type { SurfaceMaterial } from '../materials';
import { PROP_MODELS } from './props';
import { PROP_SHADES } from './shades';
import type { Extras, ExtrasMaker } from './theme';

/* Piezas de la ciudad que se mueven solas: núcleos de los generadores, radar, hologramas y la nave de salida. */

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

/** La nave del helipuerto, con su silueta para la sombra. */
const ship = (p: Prop, level: Level, mat: SurfaceMaterial): Object3D => {
  const root = new Group();
  const body = new Kit();
  PROP_MODELS[p.kind](body, p, level);
  const shade = new Kit();
  PROP_SHADES[p.kind](shade, p, level);
  const cast = new Mesh(shade.build(), shadowOnly);
  cast.castShadow = true;
  root.add(new Mesh(body.build([0, 0.7, 0.45], 'south'), mat), cast);
  return root;
};

export const cityExtras: ExtrasMaker = (level, mat): Extras => {
  const { props } = level;
  const cores = props.filter((p) => p.kind === 'generador');
  const rings = new InstancedMesh(coreRing(), mat, cores.length);
  const radar = new Mesh(radarDish(), mat);
  radar.position.set(35.4, 2, -47.2);
  const holo = hologram();
  const tree = new Mesh(holoTree(), holo);
  const pond = props.find((p) => p.kind === 'holoarbol')!;
  tree.position.set(pond.x, 1.1, pond.z);
  const bomb = new Mesh(holoBomb(), holo);
  bomb.position.set(-10.4, 1.9, -15.8);
  tree.renderOrder = bomb.renderOrder = 2.6;
  const pad = props.find((p) => p.kind === 'nave')!;
  const taxi = ship(pad, level, mat);

  const m = new Matrix4();
  const q = new Quaternion();
  const at = new Vector3();
  const one = new Vector3(1, 1, 1);
  const update = (t: number, lift: number): void => {
    // Sube a pulso, baja el morro y sale disparada hacia el oeste.
    const rise = smooth(clamp01(lift / 1.5));
    const dash = Math.max(0, lift - 1.1);
    taxi.position.set(pad.x - dash * dash * 9, rise * 3.4 + dash * dash * 1.6 + Math.sin(lift * 9) * 0.05 * rise, pad.z);
    taxi.rotation.set(Math.sin(lift * 3.1) * 0.05 * rise, 0, clamp01(dash * 1.6) * 0.3);
    cores.forEach((c, i) => {
      const bob = Math.sin(t * 1.7 + i * 1.4) * 0.07;
      q.setFromAxisAngle(at.set(0, 1, 0), t * (i % 2 ? 1.1 : -1.1));
      m.compose(at.set(c.x, 1.62 + bob, c.z), q, one);
      rings.setMatrixAt(i, m);
    });
    rings.instanceMatrix.needsUpdate = true;
    radar.rotation.y = t * 0.9;
    tree.rotation.y = t * 0.22;
    bomb.rotation.y = t * 0.8;
    bomb.position.y = 1.9 + Math.sin(t * 1.3) * 0.12;
  };
  update(0, 0);
  rings.computeBoundingSphere();
  rings.boundingSphere!.radius += 1;
  return { still: [rings], moving: [radar, tree, bomb, taxi], update };
};
