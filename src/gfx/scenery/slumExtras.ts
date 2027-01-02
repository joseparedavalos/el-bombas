import { CatmullRomCurve3, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, ShaderMaterial } from 'three';
import type { Prop, PropKind } from '../../game/level';
import { clamp01, TAU } from '../../game/math';
import { fxBeat, premultiplied } from '../batches';
import { Kit } from '../Kit';
import { TUBES } from './slumProps';
import type { Extras, ExtrasMaker } from './theme';

/*
 * Lo que se mueve en Barrio Cero sin afectar a las reglas: ventiladores,
 * altavoces, ecualizador, focos del club y las carpas de luz que nadan entre
 * los edificios.
 */

const STEEL = { color: 0x9aa3b8, metal: 0.82, rough: 0.34 } as const;

const fan = (): BufferGeometry => {
  const k = new Kit();
  k.cyl(0.13, 0.13, 0.1, 10, { ...STEEL, bevel: 0 });
  k.radial(5, () => k.box(0.2, 0.03, 0.4, { ...STEEL, at: [0, 0, 0.3], rot: [0, 0, 0.5], bevel: 0 }));
  return k.build();
};

const cone = (): BufferGeometry => {
  const k = new Kit();
  k.lathe([[0.42, 0.02], [0.18, -0.13], [0.16, -0.06], [0, 0.02]], 20, { color: 0x2a2938, metal: 0.25, rough: 0.5, rot: [Math.PI / 2, 0, 0], smooth: true });
  return k.build();
};

const level_ = (): BufferGeometry => {
  const k = new Kit();
  // Barra de altura 1 con la base en el origen: cambia de color hacia arriba.
  for (let i = 0; i < 6; i++) k.box(0.2, 0.13, 0.08, { color: i < 3 ? 0x22e6ff : i < 5 ? 0xb04dff : 0xff2f9a, glow: 2.2, at: [0, (i + 0.5) / 6, 0], bevel: 0 });
  return k.build();
};

/** Carpa vista desde arriba. Nada hacia +Z; la ondulación la pone el shader. */
const koi = (): BufferGeometry => {
  const k = new Kit();
  const white = 0x9fe8ff;
  const red = 0xff3a5c;
  k.group({ rot: [Math.PI / 2, 0, 0], scale: [0.92, 1, 1] }, () => {
    k.lathe([[0.05, -2.5], [0.22, -2.0], [0.42, -1.3], [0.72, -0.3], [0.84, 0.6], [0.76, 1.4], [0.5, 2.05], [0.2, 2.4], [0, 2.46]], 20, { color: white, smooth: true });
  });
  // Manchas rojas del lomo.
  for (const [x, z, sx, sz] of [[0.18, 1.5, 0.5, 0.62], [-0.16, 0.2, 0.56, 0.8], [0.1, -1.2, 0.34, 0.6]] as const) {
    k.ball(1, { color: red, at: [x, 0.36, z], scale: [sx, 0.52, sz], seg: 14, rings: 8 });
  }
  const fin = (pts: readonly (readonly [number, number])[], at: readonly [number, number, number], rot: readonly [number, number, number]): void => {
    k.prism(pts, 0.03, { color: red, at: [...at], rot: [...rot] });
  };
  const flat = -Math.PI / 2;
  k.mirrorX(() => {
    // Aletas del pecho, cola en dos velos y bigotes.
    fin([[0, 0], [1.3, 0.5], [1.7, 1.15], [1.05, 1.35], [0.1, 0.6]], [0.66, -0.12, 1.1], [flat, 0, 0]);
    fin([[0, 0], [0.55, 0.3], [0.7, 0.75], [0.1, 0.4]], [0.5, -0.1, -0.8], [flat, 0, 0]);
    fin([[0, 0], [0.55, 0.7], [1.05, 1.9], [0.5, 1.7], [0.05, 0.9]], [0.02, 0, -2.3], [flat, 0, 0]);
    k.limb([0.16, -0.05, 2.35], [0.62, 0, 2.95], 0.045, { color: white, bevel: 0 });
    k.ball(0.1, { color: 0xffffff, at: [0.44, 0.22, 1.9], seg: 8, rings: 6 });
  });
  fin([[-1.1, 0], [0.9, 0], [0.2, 0.62], [-0.9, 0.4]], [0, 0.66, 0], [0, -Math.PI / 2, 0]);
  return k.build();
};

const koiMaterial = (): ShaderMaterial => premultiplied(
  /* glsl */ `
  attribute vec3 color;
  uniform float uTime;
  varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vL;
  void main() {
    vec3 p = position;
    float tail = clamp( ( 2.0 - p.z ) / 5.0, 0.0, 1.3 );
    p.x += sin( p.z * 0.95 + uTime * 3.0 ) * 0.62 * tail * tail;
    // Las aletas baten más cuanto más lejos del cuerpo.
    p.y += sin( uTime * 2.2 + abs( p.x ) * 1.6 ) * 0.24 * smoothstep( 0.8, 2.2, abs( position.x ) );
    vec4 w = modelMatrix * vec4( p, 1.0 );
    vN = mat3( modelMatrix ) * normal; vV = cameraPosition - w.xyz; vC = color; vL = position;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  /* glsl */ `
  uniform float uTime;
  varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vL;
  void main() {
    float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
    // Escamas: dos ondas cruzadas que corren hacia la cola.
    float scale = 0.5 + 0.5 * sin( vL.x * 11.0 + vL.z * 8.0 ) * sin( vL.x * 11.0 - vL.z * 8.0 );
    float scan = 0.74 + 0.26 * sin( vL.z * 26.0 + uTime * 6.0 );
    gl_FragColor = vec4( vC * ( 0.14 + f * f * 1.3 + 0.2 * scale * scale ) * scan, 0.16 );
  }`,
);

/** Haz de un foco: un cono que se abre hacia abajo. Cada uno barre la pista a su aire. */
const beams = (n: number): { geometry: BufferGeometry; material: ShaderMaterial } => {
  const k = new Kit();
  for (let i = 0; i < n; i++) k.cyl(1, 0.14, 1, 14, { color: TUBES[i % TUBES.length]!, glow: i, at: [0, -0.5, 0], open: true, bevel: 0 });
  return {
    geometry: k.build(),
    material: premultiplied(
      /* glsl */ `
      attribute vec3 color; attribute vec3 aSurf;
      uniform float uTime; uniform float uBeat;
      varying vec3 vC; varying float vT; varying vec3 vN; varying vec3 vV;
      void main() {
        float i = aSurf.x;
        vec3 from = vec3( 0.6 + i * 4.6, 7.9, 16.9 );
        float a = uTime * ( 0.5 + 0.11 * i ) + i * 1.9;
        vec3 to = vec3( 6.0 + sin( a ) * 8.5, 0.05, 32.0 + cos( a * 0.77 + i ) * 6.5 );
        vT = -position.y;
        float r = mix( 0.14, 1.35, vT );
        vec2 o = normalize( position.xz + vec2( 1e-5 ) ) * r;
        vec3 axis = normalize( to - from );
        vec3 x = normalize( cross( axis, vec3( 0.0, 0.0, 1.0 ) ) );
        vec3 z = cross( x, axis );
        vec3 w = mix( from, to, vT ) + x * o.x + z * o.y;
        vN = x * o.x + z * o.y; vV = cameraPosition - w;
        // Cambia de foco encendido a cada compás.
        float on = 0.35 + 0.65 * step( 0.5, fract( sin( floor( uBeat * 0.5 ) * 12.9 + i * 78.2 ) * 437.5 ) );
        vC = color * on;
        gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
      }`,
      /* glsl */ `
      varying vec3 vC; varying float vT; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = abs( dot( normalize( vN ), normalize( vV ) ) );
        gl_FragColor = vec4( vC * f * f * ( 0.17 * ( 1.0 - vT ) + 0.035 ), 0.0 );
      }`,
      { uBeat: fxBeat },
    ),
  };
};

/** Por dónde nada cada carpa: el hueco entre los distritos, por debajo de los puentes. */
const loop = (pts: readonly (readonly [number, number])[], y: number): CatmullRomCurve3 =>
  new CatmullRomCurve3(pts.map(([x, z], i) => new Vector3(x, y - (i % 2) * 0.9, z)), true, 'centripetal');

export const slumExtras: ExtrasMaker = (level, mat): Extras => {
  const of = (kind: PropKind): Prop[] => level.props.filter((p) => p.kind === kind);
  const coolers = of('clima');
  const speakers = of('altavoz');
  const booth = of('cabina')[0]!;

  const fans = new InstancedMesh(fan(), mat, coolers.length * 2);
  const cones = new InstancedMesh(cone(), mat, speakers.length * 4);
  const BARS = 15;
  const bars = new InstancedMesh(level_(), mat, BARS);
  const { geometry, material } = beams(5);
  const lights = new Mesh(geometry, material);
  lights.frustumCulled = false;
  lights.renderOrder = 2.7;

  const fish = koi();
  const scales = koiMaterial();
  const swims = [
    { path: loop([[-58, 14.4], [-36, 14.2], [-16.5, 14.6], [-13.4, 24], [-13.6, 40], [-20, 48.4], [-40, 48.6], [-57, 47], [-59.5, 31]], -2.1), speed: 2.3, from: 0.1, size: 1.25 },
    { path: loop([[-13.8, 46], [-13.2, 31], [-13.4, 18], [-6, 14.2], [12, 14.4], [23, 16.6], [24.6, 32], [24, 46], [6, 48.6]], -2.6), speed: -2, from: 0.6, size: 1 },
    { path: loop([[10, -17.6], [22, -16], [42, -16.4], [60, -18], [61, -36], [42, -42], [20, -41], [10, -32]], -3.2), speed: 2.1, from: 0.35, size: 1.4 },
  ].map((s) => ({ ...s, length: s.path.getLength(), mesh: new Mesh(fish, scales) }));
  for (const s of swims) {
    s.mesh.renderOrder = 2.6;
    s.mesh.scale.setScalar(s.size);
  }

  const m = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3(1, 1, 1);
  const X = new Vector3(1, 0, 0);
  const Y = new Vector3(0, 1, 0);

  const update = (t: number): void => {
    coolers.forEach((c, i) => {
      for (const e of [0, 1]) {
        q.setFromAxisAngle(Y, (t * (5 + (i % 3)) + e) * (e ? -1 : 1));
        fans.setMatrixAt(i * 2 + e, m.compose(p.set(c.x + (e ? 0.62 : -0.62), 1.13, c.z), q, s.setScalar(1)));
      }
    });
    fans.instanceMatrix.needsUpdate = true;

    // El bombo: cada negra, un golpe que se apaga.
    const kick = Math.exp(-5 * (fxBeat.value % 1));
    speakers.forEach((a, i) => {
      for (let j = 0; j < 4; j++) {
        const [side, row] = [j % 2 ? 1 : -1, j >> 1];
        const turn = -side * 0.1;
        const out = 0.78 - row * 0.12 + kick * (row ? 0.03 : 0.07);
        q.setFromAxisAngle(Y, turn);
        p.set(a.x + side * 0.66 + Math.sin(turn) * out, 0.78 + row * 1.16, a.z + 0.1 + Math.cos(turn) * out);
        cones.setMatrixAt(i * 4 + j, m.compose(p, q, s.setScalar(1 + kick * 0.06)));
      }
    });
    cones.instanceMatrix.needsUpdate = true;

    q.setFromAxisAngle(X, -0.35);
    for (let i = 0; i < BARS; i++) {
      const u = i / (BARS - 1);
      const wave = 0.5 + 0.5 * Math.sin(t * (5.3 + i * 0.7) + i * 2.1);
      const tall = 0.14 + clamp01(kick * (1 - u) * 1.1 + wave * 0.55) * 0.94;
      bars.setMatrixAt(i, m.compose(p.set(booth.x - 1.9 + u * 3.8, 2.3, booth.z - 1.06), q, s.set(1, tall, 1)));
    }
    bars.instanceMatrix.needsUpdate = true;

    for (const f of swims) {
      const u = (((f.from + (t * f.speed) / f.length) % 1) + 1) % 1;
      f.path.getPointAt(u, f.mesh.position);
      f.path.getTangentAt(u, p).multiplyScalar(Math.sign(f.speed));
      f.mesh.position.y += Math.sin(t * 0.7 + f.from * TAU) * 0.25;
      f.mesh.rotation.y = Math.atan2(p.x, p.z);
    }
  };
  update(0);
  for (const o of [fans, cones, bars]) {
    o.computeBoundingSphere();
    o.boundingSphere!.radius += 1.5;
  }
  return { still: [fans, cones, bars, lights], moving: swims.map((f) => f.mesh), update };
};
