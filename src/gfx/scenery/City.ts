import {
  BufferGeometry, Color, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial,
  Vector2,
} from 'three';
import type { IUniform } from 'three';
import { seeded } from '../../game/math';
import { fxTime, premultiplied } from '../batches';

/** Manzana de la ciudad (m) y manzanas que se repiten en cada eje. */
const BLOCK = 19;
const NX = 20;
const NZ = 13;
const STREET = -64;

const WRAP = /* glsl */ `
  uniform vec2 uCenter;
  const vec2 PERIOD = vec2( ${(BLOCK * NX).toFixed(1)}, ${(BLOCK * NZ).toFixed(1)} );
  // La ciudad es un mosaico infinito: cada edificio se dibuja en la copia más cercana a la cámara.
  vec2 nearest( vec2 p ) { return mod( p - uCenter + PERIOD * 0.5, PERIOD ) - PERIOD * 0.5 + uCenter; }`;

/** La bruma se come lo que está lejos y lo que está abajo, y brilla con las luces de la calle. */
const HAZE = /* glsl */ `
  uniform vec3 uHaze; uniform vec3 uGlow;
  vec3 veil( vec3 c, float y, float dist ) {
    float deep = 1.0 - exp( min( 0.0, y + 3.0 ) * 0.034 );
    float far = smoothstep( 70.0, 210.0, dist );
    vec3 air = uHaze + uGlow * ( 0.010 + 0.055 * deep * deep );
    return mix( c, air, clamp( deep * 0.92 + far, 0.0, 1.0 ) );
  }`;

/** Caja unitaria sin base ni cara norte: nunca se ven. */
const towerBox = (): BufferGeometry => {
  const p: number[] = [];
  const n: number[] = [];
  const idx: number[] = [];
  const quad = (v: readonly (readonly [number, number, number])[], nx: number, ny: number, nz: number): void => {
    const b = p.length / 3;
    for (const q of v) {
      p.push(...q);
      n.push(nx, ny, nz);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const h = 0.5;
  quad([[-h, 0, h], [-h, -1, h], [h, -1, h], [h, 0, h]], 0, 0, 1);
  quad([[h, 0, h], [h, -1, h], [h, -1, -h], [h, 0, -h]], 1, 0, 0);
  quad([[-h, 0, -h], [-h, -1, -h], [-h, -1, h], [-h, 0, h]], -1, 0, 0);
  quad([[-h, 0, -h], [-h, 0, h], [h, 0, h], [h, 0, -h]], 0, 1, 0);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new Float32BufferAttribute(n, 3));
  g.setIndex(idx);
  return g;
};

const instanced = (base: BufferGeometry, count: number, attributes: Record<string, { size: number; data: number[] }>): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry();
  g.setIndex(base.getIndex());
  g.setAttribute('position', base.getAttribute('position'));
  const normal = base.getAttribute('normal');
  if (normal) g.setAttribute('normal', normal);
  for (const [name, { size, data }] of Object.entries(attributes)) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(data), size));
  g.instanceCount = count;
  return g;
};

const towers = (): InstancedBufferGeometry => {
  const rnd = seeded(2077);
  const a: number[] = [];
  const b: number[] = [];
  const put = (x: number, z: number, w: number, d: number, top: number): void => {
    a.push(x, z, top, rnd() * 100);
    b.push(w, d, rnd(), rnd());
  };
  const lot = BLOCK - 5.5;
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const x = (ix + 0.5) * BLOCK;
      const z = (iz + 0.5) * BLOCK;
      const base = -44 + rnd() * 14;
      const kind = rnd();
      if (kind < 0.36) {
        // Torre con retranqueo.
        put(x, z, lot, lot, base - 7);
        put(x + (rnd() - 0.5) * 3, z - 1, lot * 0.6, lot * 0.6, Math.min(-19, base + 6 + rnd() * 9));
      } else if (kind < 0.72) {
        const s = rnd() < 0.5;
        const h = lot / 2 - 0.8;
        for (const k of [-1, 1]) put(x + (s ? k * lot * 0.25 : 0), z + (s ? 0 : k * lot * 0.25), s ? h : lot, s ? lot : h, base + rnd() * 9);
      } else {
        const h = lot / 2 - 0.8;
        for (const i of [-1, 1]) for (const j of [-1, 1]) if (rnd() < 0.88) put(x + i * lot * 0.25, z + j * lot * 0.25, h, h, base - 4 + rnd() * 12);
      }
    }
  }
  return instanced(towerBox(), a.length / 4, { iA: { size: 4, data: a }, iB: { size: 4, data: b } });
};

const flat = (): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

/** Carriles de tráfico aéreo entre las plataformas y los tejados. */
const traffic = (): InstancedBufferGeometry => {
  const rnd = seeded(51);
  const a: number[] = [];
  const b: number[] = [];
  const [w, d] = [BLOCK * NX, BLOCK * NZ];
  const lane = (axis: 0 | 1, across: number, y: number, cars: number, speed: number, hue: number): void => {
    const length = axis === 0 ? w : d;
    for (let i = 0; i < cars; i++) {
      a.push(across + (rnd() - 0.5) * 0.8, y + (rnd() - 0.5) * 0.7, ((i + rnd() * 0.8) / cars) * length, speed * (0.92 + rnd() * 0.16));
      b.push(axis, hue, rnd(), 1.5 + rnd() * 0.9);
    }
  };
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1;
    lane(0, ((i + 0.35) / 9) * d, -9 - (i % 4) * 3.6, 9, s * (9 + rnd() * 5), rnd());
  }
  for (let i = 0; i < 11; i++) {
    const s = i % 2 ? 1 : -1;
    lane(1, ((i + 0.6) / 11) * w, -11 - (i % 3) * 4.2, 6, s * (8 + rnd() * 5), rnd());
  }
  return instanced(flat(), a.length / 4, { iA: { size: 4, data: a }, iB: { size: 4, data: b } });
};

/**
 * La ciudad del fondo: torres con ventanas, calles con coches y tráfico aéreo.
 * Todo por shader y repetido sin costuras alrededor de la cámara.
 */
export class City {
  readonly root = new Group();
  private readonly center: IUniform<Vector2> = { value: new Vector2() };
  private readonly glow: IUniform<Color>;

  constructor(haze: Color, glow: Color) {
    this.glow = { value: glow };
    const shared = { uCenter: this.center, uHaze: { value: haze }, uGlow: this.glow, uTime: fxTime };

    const blocks = new Mesh(towers(), new ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `
        attribute vec4 iA; attribute vec4 iB;
        varying vec3 vPos; varying vec3 vNor; varying vec4 vId; varying vec2 vSize; varying float vDist;
        ${WRAP}
        void main() {
          vec2 c = nearest( iA.xy );
          vec3 w = vec3( c.x + position.x * iB.x, mix( iA.z, ${STREET.toFixed(1)}, -position.y ), c.y + position.z * iB.y );
          vPos = vec3( position.x * iB.x, w.y - iA.z, position.z * iB.y );
          vNor = normal; vId = vec4( iA.w, iB.zw, iA.z ); vSize = iB.xy;
          vec4 mv = viewMatrix * vec4( w, 1.0 );
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vPos; varying vec3 vNor; varying vec4 vId; varying vec2 vSize; varying float vDist;
        ${HAZE}
        float hash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
        void main() {
          vec3 warm = vec3( 1.0, 0.62, 0.28 );
          vec3 cold = vec3( 0.42, 0.72, 1.0 );
          vec3 c;
          float edgeHue = step( 0.55, vId.z );
          vec3 neon = mix( uGlow, mix( cold, warm, step( 0.5, fract( vId.x ) ) ), edgeHue );
          if ( vNor.y > 0.5 ) {
            // Azotea: maquinaria y un ribete de luz.
            vec2 e = vSize * 0.5 - abs( vPos.xz );
            float rim = 1.0 - smoothstep( 0.12, 0.3, min( e.x, e.y ) );
            vec2 g = vPos.xz / 2.3 + vId.x;
            vec2 f = abs( fract( g ) - 0.5 );
            float unit = step( max( f.x, f.y ), 0.3 ) * step( 0.62, hash( floor( g ) ) ) * step( 0.7, min( e.x, e.y ) );
            c = vec3( 0.030, 0.036, 0.052 ) * ( 1.0 + unit * 1.6 );
            c += neon * rim * step( 0.42, vId.y ) * 0.75;
            float blink = step( 0.86, vId.y ) * ( 0.5 + 0.5 * sin( uTime * 2.4 + vId.x ) );
            c += vec3( 1.0, 0.08, 0.05 ) * blink * ( 1.0 - smoothstep( 0.1, 0.35, length( vPos.xz ) ) ) * 4.0;
          } else {
            float u = vNor.x != 0.0 ? vPos.z : vPos.x;
            float face = vNor.x != 0.0 ? vSize.y : vSize.x;
            vec2 g = vec2( u / 1.5, vPos.y / 2.1 );
            vec2 id = floor( g ) + floor( vId.x * 7.0 ) + vNor.x * 17.0;
            vec2 f = abs( fract( g ) - 0.5 );
            float pane = step( f.x, 0.31 ) * step( f.y, 0.27 );
            float r = hash( id );
            float density = 0.34 + 0.4 * vId.y;
            float on = step( 1.0 - density, r ) * step( vPos.y, -0.5 );
            vec3 tone = mix( warm, cold, step( 0.5 + 0.3 * vId.z, hash( id + 5.0 ) ) );
            c = vec3( 0.022, 0.027, 0.042 ) * ( 0.7 + 0.5 * abs( vNor.z ) );
            c += tone * pane * on * ( 0.18 + 0.5 * hash( id + 9.0 ) );
            // Tubos de neón en las aristas y un anuncio luminoso por fachada.
            float side = face * 0.5 - abs( u );
            c += neon * ( 1.0 - smoothstep( 0.1, 0.22, side ) ) * step( 0.68, vId.y ) * 0.9;
            vec2 ad = abs( vec2( u, vPos.y + 5.0 + 4.0 * vId.z ) ) - vec2( face * 0.26, 1.5 );
            float lit = step( max( ad.x, ad.y ), 0.0 ) * step( 0.55, fract( vId.x * 3.7 ) );
            c = mix( c, neon * ( 0.5 + 0.35 * step( 0.5, fract( vPos.y * 1.7 - uTime * 0.6 + vId.x ) ) ), lit );
          }
          gl_FragColor = vec4( veil( c, vPos.y + vId.w, vDist ), 1.0 );
        }`,
    }));
    blocks.renderOrder = 0.5;

    const street = new Mesh(flat(), new ShaderMaterial({
      uniforms: shared,
      vertexShader: /* glsl */ `
        uniform vec2 uCenter; varying vec2 vW; varying float vDist;
        void main() {
          vec3 w = vec3( uCenter.x + position.x * 210.0, ${STREET.toFixed(1)}, uCenter.y + position.z * 190.0 );
          vW = w.xz;
          vec4 mv = viewMatrix * vec4( w, 1.0 );
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vW; varying float vDist;
        ${HAZE}
        // Coches: puntos que recorren un carril.
        float cars( float along, float across, float speed ) {
          float lane = floor( along / 7.0 - uTime * speed );
          float r = fract( sin( lane * 12.9898 ) * 43758.5 );
          vec2 p = vec2( fract( along / 7.0 - uTime * speed ) - 0.5, across );
          return step( 0.35, r ) * exp( -dot( p * vec2( 5.0, 1.5 ), p * vec2( 5.0, 1.5 ) ) * 3.0 );
        }
        void main() {
          vec2 k = vW / ${BLOCK.toFixed(1)};
          vec2 s = ( fract( k + 0.5 ) - 0.5 ) * ${BLOCK.toFixed(1)};
          float road = max( 1.0 - smoothstep( 2.2, 3.2, abs( s.x ) ), 1.0 - smoothstep( 2.2, 3.2, abs( s.y ) ) );
          vec3 c = vec3( 0.02, 0.022, 0.03 ) + uGlow * road * 0.32;
          float seed = floor( k.x + 0.5 ) * 3.0 + floor( k.y + 0.5 );
          c += vec3( 1.0, 0.85, 0.6 ) * cars( vW.y + seed, s.x - 1.1, 0.9 ) * 3.0;
          c += vec3( 1.0, 0.12, 0.08 ) * cars( vW.y + seed, s.x + 1.1, -0.8 ) * 3.0;
          c += vec3( 1.0, 0.85, 0.6 ) * cars( vW.x + seed, s.y - 1.1, 1.0 ) * 3.0;
          c += vec3( 1.0, 0.12, 0.08 ) * cars( vW.x + seed, s.y + 1.1, -0.9 ) * 3.0;
          vec3 v = veil( c, ${STREET.toFixed(1)}, vDist );
          gl_FragColor = vec4( v + uGlow * road * 0.045, 1.0 );
        }`,
    }));
    street.renderOrder = 0.6;

    const flying = new Mesh(traffic(), premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB;
      uniform float uTime;
      varying vec2 vP; varying vec4 vK; varying float vY;
      ${WRAP}
      void main() {
        float along = iA.z + iA.w * uTime;
        vec2 c = nearest( iB.x < 0.5 ? vec2( along, iA.x ) : vec2( iA.x, along ) );
        float s = sign( iA.w );
        // position.x va a lo ancho y position.z a lo largo del coche.
        vec2 q = vec2( position.x * 0.62, position.z * iB.w );
        vec2 o = iB.x < 0.5 ? vec2( q.y * s, q.x ) : vec2( q.x, q.y * s );
        vP = vec2( position.x, position.z ); vK = iB; vY = iA.y;
        gl_Position = projectionMatrix * viewMatrix * vec4( c.x + o.x, iA.y, c.y + o.y, 1.0 );
      }`,
      /* glsl */ `
      varying vec2 vP; varying vec4 vK; varying float vY;
      uniform vec3 uHaze;
      void main() {
        vec2 q = abs( vP );
        float body = step( q.x, 0.62 ) * step( q.y, 0.6 );
        float head = exp( -pow( ( vP.y - 0.62 ) * 7.0, 2.0 ) ) * smoothstep( 1.0, 0.2, q.x );
        float beam = smoothstep( 0.55, 0.7, vP.y ) * smoothstep( 1.0, 0.7, vP.y ) * smoothstep( 1.0, 0.0, q.x ) * 0.5;
        float tail = exp( -pow( ( vP.y + 0.62 ) * 8.0, 2.0 ) ) * smoothstep( 0.9, 0.3, q.x );
        float strip = body * step( 0.44, q.x ) * 0.7;
        vec3 tone = vK.y < 0.33 ? vec3( 0.2, 0.8, 1.0 ) : vK.y < 0.66 ? vec3( 1.0, 0.45, 0.12 ) : vec3( 0.9, 0.3, 1.0 );
        vec3 light = vec3( 1.0, 0.93, 0.8 ) * ( head * 2.4 + beam ) + vec3( 1.0, 0.07, 0.05 ) * tail * 2.2 + tone * strip;
        float fade = exp( ( vY + 6.0 ) * 0.03 );
        vec3 paint = mix( uHaze, vec3( 0.05, 0.06, 0.085 ), fade ) * body;
        gl_FragColor = vec4( paint + light * fade, body );
      }`,
      shared,
    ));
    flying.renderOrder = 0.7;

    for (const m of [blocks, street, flying]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      this.root.add(m);
    }
  }

  /** (x, z) = punto al que mira la cámara. */
  update(x: number, z: number): void {
    this.center.value.set(x, z - 45);
  }
}
