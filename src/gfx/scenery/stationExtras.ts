import { IcosahedronGeometry, InstancedMesh, Float32BufferAttribute, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Object3D, ShaderMaterial } from 'three';
import { BELT_SPEED } from '../../game/config';
import type { Prop, PropKind } from '../../game/level';
import { clamp01, lerp, seeded, smooth } from '../../game/math';
import { premultiplied } from '../batches';
import { rgb } from '../color';
import { Kit } from '../Kit';
import { makeBelts } from './Belts';
import { truss } from './stationDecor';
import type { Extras, ExtrasMaker } from './theme';
import { makeVessel } from './vessel';

/*
 * Lo que se mueve en la estación sin afectar a las reglas: brazos, prensa,
 * radiotelescopio, robots colgados del raíl, el reactor y los asteroides.
 */

const HULL = { color: 0xa8b3c2, metal: 0.5, rough: 0.4 } as const;
const PANEL = { color: 0x66738a, metal: 0.62, rough: 0.42 } as const;
const GUN = { color: 0x3a4454, metal: 0.72, rough: 0.44 } as const;
const STEEL = { color: 0x9aa7bb, metal: 0.85, rough: 0.28 } as const;
const PAINT = { color: 0xd98a1c, metal: 0.35, rough: 0.42 } as const;
const BLACK = { color: 0x14171e, metal: 0.4, rough: 0.6 } as const;
const LIME = 0xd8f23c;

const UPPER = 2;
const upperArm = (): BufferGeometry => {
  const k = new Kit();
  k.cyl(0.46, 0.46, 1.15, 16, { ...GUN, at: [0, 0, 0], rot: [0, 0, Math.PI / 2] });
  k.mirrorX(() => k.cyl(0.32, 0.32, 0.08, 16, { color: LIME, glow: 1.6, at: [0.6, 0, 0], rot: [0, 0, Math.PI / 2] }));
  k.limb([0, 0.1, 0], [0, UPPER, 0], 0.62, { ...PAINT, bevel: 0.1, taper: 0.7 });
  k.limb([0, 0.4, 0.34], [0, UPPER - 0.2, 0.26], 0.14, { ...STEEL, round: true });
  k.box(0.5, 0.34, 0.06, { ...BLACK, at: [0, 0.9, 0.29], bevel: 0 });
  k.cyl(0.36, 0.36, 0.86, 14, { ...GUN, at: [0, UPPER, 0], rot: [0, 0, Math.PI / 2] });
  return k.build();
};

const foreArm = (): BufferGeometry => {
  const k = new Kit();
  k.limb([0, 0, 0], [0, 1.6, 0], 0.44, { ...PAINT, bevel: 0.08, taper: 0.66 });
  k.cyl(0.2, 0.24, 0.3, 12, { ...STEEL, at: [0, 1.72, 0] });
  k.box(0.62, 0.16, 0.3, { ...GUN, at: [0, 1.92, 0], bevel: 0.04 });
  k.mirrorX(() => {
    k.limb([0.24, 1.94, 0], [0.34, 2.26, 0], 0.13, { ...STEEL, bevel: 0.02 });
    k.limb([0.34, 2.26, 0], [0.16, 2.56, 0], 0.11, { ...STEEL, bevel: 0.02, taper: 0.6 });
  });
  k.ball(0.09, { color: LIME, glow: 3, at: [0, 2.04, 0.12], seg: 8, rings: 6 });
  return k.build();
};

const piston = (): BufferGeometry => {
  const k = new Kit();
  k.cyl(0.42, 0.42, 1.5, 16, { ...STEEL, at: [0, 1.3, 0] });
  k.box(2.1, 0.62, 1.7, { ...GUN, at: [0, 0.31, 0], bevel: 0.09 });
  k.box(2.14, 0.16, 1.74, { ...PAINT, at: [0, 0.42, 0], bevel: 0.03 });
  k.box(1.8, 0.06, 0.06, { color: 0xff7a20, glow: 2.4, at: [0, 0.1, 0.86], bevel: 0 });
  return k.build();
};

const dish = (): BufferGeometry => {
  const k = new Kit();
  k.mirrorX(() => k.limb([0.42, 0, 0], [0.5, 1.25, 0], 0.24, { ...PANEL, bevel: 0.04 }));
  k.group({ at: [0, 1.25, 0], rot: [0.62, 0, 0] }, () => {
    k.cyl(0.2, 0.2, 1.2, 12, { ...GUN, rot: [0, 0, Math.PI / 2] });
    // Paraboloide abierto hacia arriba, visto por las dos caras.
    k.lathe([[0.3, 0.1], [1.1, 0.26], [1.75, 0.62], [2.1, 1]], 28, { ...PANEL, smooth: true });
    k.lathe([[2.1, 1.03], [1.72, 0.68], [1.06, 0.33], [0, 0.2]], 28, { color: 0xd8e0ea, metal: 0.35, rough: 0.4, smooth: true });
    k.torus(2.1, 0.06, 40, 6, { color: 0x4f8cff, glow: 2, at: [0, 1.02, 0] });
    k.radial(3, () => k.limb([0, 0.55, 1.5], [0, 2, 0.08], 0.07, { ...STEEL, bevel: 0 }));
    k.cyl(0.2, 0.14, 0.36, 12, { ...GUN, at: [0, 2.05, 0] });
    k.ball(0.12, { color: 0xff3a30, glow: 3, at: [0, 2.3, 0], seg: 10, rings: 6 });
  });
  return k.build();
};

/** Robot a medio montar, colgado de una percha. Origen en el raíl. */
const chassis = (): BufferGeometry => {
  const k = new Kit();
  k.box(0.7, 0.36, 0.5, { ...GUN, at: [0, 0, 0], bevel: 0.05 });
  k.limb([0, -0.1, 0], [0, -1, 0], 0.12, { ...STEEL, bevel: 0 });
  k.mirrorX(() => k.limb([0, -0.9, 0], [0.62, -1.3, 0], 0.1, { ...STEEL, bevel: 0 }));
  k.box(1.24, 0.94, 0.8, { ...HULL, at: [0, -1.86, 0], bevel: 0.14, taper: [0.86, 0.8] });
  k.box(0.66, 0.4, 0.1, { ...BLACK, at: [0, -1.84, 0.4], bevel: 0.03 });
  k.ball(0.13, { color: LIME, glow: 1.6, at: [0, -1.84, 0.46], seg: 10, rings: 6 });
  k.box(0.56, 0.42, 0.52, { ...PANEL, at: [0, -1.18, 0.05], bevel: 0.1 });
  k.box(0.46, 0.1, 0.06, { color: 0xff4a3a, glow: 0.5, at: [0, -1.16, 0.32], bevel: 0 });
  k.mirrorX(() => {
    k.ball(0.26, { ...GUN, at: [0.74, -1.62, 0], seg: 10, rings: 7 });
    k.limb([0.78, -1.7, 0], [0.86, -2.5, 0.05], 0.24, { ...PAINT, bevel: 0.05, taper: 0.7 });
    // Cables sueltos donde irán las piernas.
    k.limb([0.28, -2.3, 0], [0.36, -2.86, 0.05], 0.09, { color: 0x2f6f9c, round: true });
    k.limb([0.16, -2.3, 0.1], [0.1, -2.72, 0.16], 0.07, { color: 0xb8402a, round: true });
  });
  return k.build();
};

const reactorRing = (): BufferGeometry => {
  const k = new Kit();
  k.torus(1, 0.045, 56, 8, { color: 0xc8d2e0, metal: 0.8, rough: 0.28 });
  k.torus(1.01, 0.022, 56, 6, { color: 0xc06bff, glow: 2.6 });
  k.radial(6, () => k.box(0.16, 0.13, 0.17, { ...GUN, at: [0, 0, 1], bevel: 0.02 }));
  return k.build();
};

const rock = (): BufferGeometry => {
  const g = new IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Los vértices que coinciden se mueven igual: no se abren grietas.
    const n = Math.sin(v.x * 7.1 + v.y * 3.7) * Math.cos(v.z * 5.3 - v.y * 6.1);
    v.multiplyScalar(0.86 + n * 0.26);
    p.setXYZ(i, v.x, v.y * 0.82, v.z);
  }
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  const [r, gr, b] = rgb(0xb5a796);
  const color = new Float32Array(p.count * 3);
  const surf = new Float32Array(p.count * 3);
  const rnd = seeded(12);
  for (let i = 0; i < p.count; i += 3) {
    const k = 0.75 + rnd() * 0.4;
    for (let j = i; j < i + 3; j++) {
      color.set([r * k, gr * k, b * k], j * 3);
      surf.set([0, 0, 0.95], j * 3);
    }
  }
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setAttribute('aSurf', new Float32BufferAttribute(surf, 3));
  return g;
};

/** Qué dibuja cada pieza de la malla de energía: va en el hueco del brillo. */
const enum Energy {
  Core = 1,
  Curtain = 2,
  Holo = 3,
}

/** Núcleo del reactor, cortina del hangar y hologramas: energía pura, sin luz ni sombra. */
const energyMaterial = (): ShaderMaterial => premultiplied(
  /* glsl */ `
  attribute vec3 color; attribute vec3 aSurf;
  varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vP; varying float vKind;
  void main() {
    vN = normal; vV = cameraPosition - position; vC = color; vP = position; vKind = aSurf.x;
    gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
  }`,
  /* glsl */ `
  uniform float uTime;
  varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vP; varying float vKind;
  void main() {
    float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
    if ( vKind < 1.5 ) {
      vec3 q = vN * 3.4;
      float a = sin( q.x * 1.9 + uTime * 1.7 + sin( q.y * 2.3 - uTime ) * 1.4 ) + sin( q.y * 2.6 - uTime * 1.3 + sin( q.z * 2.1 + uTime * 0.7 ) * 1.3 );
      float web = 1.0 - smoothstep( 0.0, 0.34, abs( a ) );
      float beat = 0.85 + 0.15 * sin( uTime * 2.6 );
      vec3 c = vC * ( 0.30 + f * f * 1.4 ) * beat + mix( vC, vec3( 1.0 ), 0.55 ) * web * 1.5;
      gl_FragColor = vec4( c, 0.72 );
    } else if ( vKind < 2.5 ) {
      // Panal que se enciende por oleadas y se desvanece hacia los bordes.
      vec2 p = vP.xy * vec2( 1.0, 1.0 );
      vec2 r = vec2( 1.0, 1.7320508 );
      vec2 a = mod( p, r ) - r * 0.5;
      vec2 b = mod( p - r * 0.5, r ) - r * 0.5;
      vec2 g = dot( a, a ) < dot( b, b ) ? a : b;
      vec2 id = p - g;
      vec2 h = abs( g );
      float cell = 0.5 - max( h.x, dot( h, vec2( 0.5, 0.8660254 ) ) );
      float line = 1.0 - smoothstep( 0.015, 0.06, cell );
      float wave = 0.5 + 0.5 * sin( id.x * 0.7 + id.y * 1.1 - uTime * 1.6 + sin( id.x * 1.7 ) );
      float edge = 1.0 - smoothstep( 0.0, 1.6, min( 8.8 - vP.y, vP.y + 0.4 ) );
      gl_FragColor = vec4( vC * ( line * ( 0.10 + 0.42 * wave * wave ) + 0.035 + 0.07 * wave + edge * 0.45 ), 0.10 );
    } else {
      float scan = 0.62 + 0.38 * sin( vP.y * 34.0 - uTime * 5.0 );
      float bar = exp( -pow( ( fract( vP.y * 0.24 - uTime * 0.22 ) - 0.5 ) * 8.0, 2.0 ) );
      gl_FragColor = vec4( vC * ( ( 0.16 + f * f * 1.5 ) * scan + bar * 0.4 ), 0.12 );
    }
  }`,
);

/** Centro del foso y altura a la que flota el núcleo. */
const CORE = { x: -19.5, y: 2.5, z: -22.5, r: 1.55 } as const;

const energy = (): BufferGeometry => {
  const k = new Kit();
  k.ball(CORE.r, { color: 0xb45cff, glow: Energy.Core, at: [CORE.x, CORE.y, CORE.z], seg: 30, rings: 20 });
  // Haz que sube del foso.
  k.cyl(0.34, 0.7, CORE.y + 1.4, 16, { color: 0x9a4cff, glow: Energy.Holo, at: [CORE.x, (CORE.y - 1.6) / 2, CORE.z], open: true });
  k.box(23.4, 8.6, 0.02, { color: 0xff9a4c, glow: Energy.Curtain, at: [-37.5, 4.4, 12.1], bevel: 0 });
  // Doble hélice del laboratorio, sobre los depósitos del centro.
  for (let i = 0; i < 26; i++) {
    const at = (t: number, s: number): [number, number, number] => [36 + Math.sin(t) * 0.55 * s, 2.7 + t * 0.34, -31.5 + Math.cos(t) * 0.55 * s];
    const [a, b] = [i * 0.3, (i + 1) * 0.3];
    for (const s of [-1, 1]) k.limb(at(a, s), at(b, s), 0.12, { color: s > 0 ? 0x6fe8ff : 0xb8ffe6, glow: Energy.Holo, round: true });
    if (i % 2 === 0) k.limb(at(a, -1), at(a, 1), 0.05, { color: 0x9ff6ff, glow: Energy.Holo, bevel: 0 });
  }
  return k.build();
};

/** Espina de la estación: une los módulos por debajo y da profundidad entre las plataformas y el planeta. */
const spine = (): BufferGeometry => {
  const k = new Kit();
  const rnd = seeded(404);
  const module_ = (x: number, y: number, z: number, l: number, r: number, turn: number): void => {
    k.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
      k.cyl(r, r, l, 14, { ...PANEL, rot: [Math.PI / 2, 0, 0], bevel: 0.3 });
      for (const e of [-0.36, 0, 0.36]) k.torus(r * 1.03, 0.16, 20, 5, { ...HULL, at: [0, 0, l * e], rot: [Math.PI / 2, 0, 0] });
      const n = Math.floor(l / 1.7);
      for (let i = 0; i < n; i++) if (rnd() < 0.7) k.box(0.9, 0.12, 0.42, { color: rnd() < 0.75 ? 0xffe0ac : 0x6fd0ff, glow: 1.5, at: [0, r * 0.99, ((i + 0.5) / n - 0.5) * l * 0.94], bevel: 0 });
    });
  };
  // Eje de este a oeste y brazos hacia cada zona.
  truss(k, [-60, -20, 6], [66, -20, 6], 3.4, 5);
  truss(k, [-20, -20, 6], [-19.5, -13, -21], 2.8, 4.4);
  truss(k, [40, -20, 6], [38, -15, -32], 2.8, 4.4);
  for (const [x, y, z, l, r, a] of [
    [-22, -20, 12, 17, 2.7, 0.1], [2, -22, 9, 15, 3.2, 1.5], [22, -19, 4, 13, 2.4, 0.2], [-44, -21, 1, 15, 2.6, 0.5],
    [8, -19, -14, 16, 2.8, 1.2], [15, -23, -34, 18, 3, 0.35], [58, -21, -14, 15, 2.6, 0.9], [-4, -20, -44, 13, 2.4, 1.4],
  ] as const) module_(x, y, z, l, r, a);
  return k.build(undefined, 'south');
};

const ASTEROIDS = 34;

const _q = new Quaternion();
const _z = new Vector3();
const _s = new Vector3();

export const stationExtras: ExtrasMaker = (level, mat): Extras => {
  const of = (kind: PropKind): Prop[] => level.props.filter((p) => p.kind === kind);
  const arms = of('brazo');
  const press = of('prensa')[0]!;
  const scope = of('antena')[0]!;

  const uppers = new InstancedMesh(upperArm(), mat, arms.length);
  const fores = new InstancedMesh(foreArm(), mat, arms.length);
  const ram = new Mesh(piston(), mat);
  const radio = new Mesh(dish(), mat);
  radio.position.set(scope.x, 1.95, scope.z);
  ram.position.set(press.x, 2, press.z);
  const line = new InstancedMesh(chassis(), mat, 8);
  const rings = new InstancedMesh(reactorRing(), mat, 3);
  const rocks = new InstancedMesh(rock(), mat, ASTEROIDS);
  const power = new Mesh(energy(), energyMaterial());
  power.renderOrder = 2.6;
  power.frustumCulled = false;
  const frame = new Mesh(spine(), mat);
  const pod = makeVessel(level, mat);

  const m = new Matrix4();
  const q = new Quaternion();
  const turn = new Quaternion();
  const p = new Vector3();
  const s = new Vector3(1, 1, 1);
  const X = new Vector3(1, 0, 0);
  const Y = new Vector3(0, 1, 0);

  const rnd = seeded(88);
  const field = Array.from({ length: ASTEROIDS }, (_, i) => ({
    x: rnd() * 220, y: -13 - rnd() * 26, z: rnd() * 150 - 88, size: 0.5 + rnd() ** 3 * 3.6,
    speed: 0.5 + rnd() * 0.9, spin: (rnd() - 0.5) * 0.7, axis: new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), phase: i,
  }));

  const swing = (t: number): number => {
    // De recoger a soltar y vuelta, con una pausa en cada extremo.
    const u = (t % 1) * 2;
    return smooth(clamp01((u < 1 ? u : 2 - u) * 1.5 - 0.25));
  };

  const update = (t: number, lift: number): void => {
    pod.fly(lift);
    arms.forEach((a, i) => {
      const k = swing(t * 0.17 + i * 0.31);
      const west = a.x < 4.5;
      const north = a.z < 28;
      // Cada brazo trabaja entre su esquina de la cinta y el banco de al lado.
      const from = (north ? 0 : Math.PI) + (west ? 0.5 : -0.5) * (north ? 1 : -1);
      const yaw = from + (west === north ? 1 : -1) * lerp(-0.4, 1.25, k);
      const dip = Math.sin(k * Math.PI);
      const shoulder = lerp(0.62, 0.3, dip);
      const elbow = lerp(1.62, 1.32, dip);
      turn.setFromAxisAngle(Y, yaw);
      q.copy(turn).multiply(_q.setFromAxisAngle(X, shoulder));
      m.compose(p.set(a.x, 1.42, a.z), q, s);
      uppers.setMatrixAt(i, m);
      p.set(0, UPPER, 0).applyMatrix4(m);
      q.copy(turn).multiply(_q.setFromAxisAngle(X, shoulder + elbow));
      m.compose(p, q, s);
      fores.setMatrixAt(i, m);
    });
    uppers.instanceMatrix.needsUpdate = fores.instanceMatrix.needsUpdate = true;

    // La prensa sube despacio y cae de golpe.
    const beat = (t * 0.42) % 1;
    ram.position.y = lerp(1.2, 2.1, beat < 0.62 ? smooth(beat / 0.62) : 1 - clamp01((beat - 0.8) / 0.045) ** 2);
    radio.rotation.y = t * 0.16;

    for (let i = 0; i < 8; i++) {
      const u = (t * BELT_SPEED * 0.24 + (i / 8) * 36) % 36;
      const grow = clamp01(Math.min(u, 36 - u) / 1.4);
      turn.setFromAxisAngle(_z.set(0, 0, 1), Math.sin(t * 1.1 + i) * 0.03);
      m.compose(p.set(-13.5 + u, 6.02, 15.6), turn, _s.setScalar(0.001 + grow));
      line.setMatrixAt(i, m);
    }
    line.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 3; i++) {
      q.setFromAxisAngle(Y, t * (0.5 + i * 0.17) * (i % 2 ? -1 : 1) + i * 2).multiply(_q.setFromAxisAngle(X, 0.45 + i * 0.36 + Math.sin(t * 0.6 + i * 2) * 0.18));
      m.compose(p.set(CORE.x, CORE.y, CORE.z), q, _s.setScalar(CORE.r + 0.6 + i * 0.46));
      rings.setMatrixAt(i, m);
    }
    rings.instanceMatrix.needsUpdate = true;

    field.forEach((a, i) => {
      q.setFromAxisAngle(a.axis, t * a.spin + a.phase);
      m.compose(p.set(((a.x + t * a.speed) % 220) - 110, a.y + Math.sin(t * 0.1 + a.phase) * 1.5, a.z), q, _s.setScalar(a.size));
      rocks.setMatrixAt(i, m);
    });
    rocks.instanceMatrix.needsUpdate = true;
  };
  update(0, 0);
  for (const o of [uppers, fores, line, rings]) {
    o.computeBoundingSphere();
    o.boundingSphere!.radius += 3;
  }
  // Repartidos por todo el cielo: no compensa calcular si se ven.
  rocks.frustumCulled = false;

  const still: Object3D[] = [uppers, fores, line, rings, rocks, power, frame];
  const belts = makeBelts(level);
  if (belts) still.push(belts);
  return { still, moving: [ram, radio, pod.root], update };
};
