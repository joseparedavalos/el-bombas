import {
  BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2,
} from 'three';
import type { Color, IUniform } from 'three';
import { fxTime, premultiplied } from '../batches';

/*
 * Piezas de una ciudad vista desde arriba: cajas de torre, calles y tráfico
 * aéreo. Las usan el fondo de la ciudad y el de la megaciudad.
 */

/** Manzana de la ciudad (m) y manzanas que se repiten en cada eje. */
export const BLOCK = 19;
export const NX = 20;
export const NZ = 13;
export const STREET = -64;

export const WRAP = /* glsl */ `
  uniform vec2 uCenter;
  const vec2 PERIOD = vec2( ${(BLOCK * NX).toFixed(1)}, ${(BLOCK * NZ).toFixed(1)} );
  // La ciudad es un mosaico infinito: cada edificio se dibuja en la copia más cercana a la cámara.
  vec2 nearest( vec2 p ) { return mod( p - uCenter + PERIOD * 0.5, PERIOD ) - PERIOD * 0.5 + uCenter; }`;

/** La bruma se come lo que está lejos y lo que está abajo, y brilla con las luces de la calle. */
export const HAZE = /* glsl */ `
  uniform vec3 uHaze; uniform vec3 uGlow;
  vec3 veil( vec3 c, float y, float dist ) {
    float deep = 1.0 - exp( min( 0.0, y + 3.0 ) * 0.034 );
    float far = smoothstep( 70.0, 210.0, dist );
    vec3 air = uHaze + uGlow * ( 0.010 + 0.055 * deep * deep );
    return mix( c, air, clamp( deep * 0.92 + far, 0.0, 1.0 ) );
  }`;

/** Caja unitaria sin base ni cara norte: nunca se ven. */
export const towerBox = (): BufferGeometry => {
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

export const instanced = (base: BufferGeometry, count: number, attributes: Record<string, { size: number; data: number[] }>): InstancedBufferGeometry => {
  const g = new InstancedBufferGeometry();
  g.setIndex(base.getIndex());
  g.setAttribute('position', base.getAttribute('position'));
  const normal = base.getAttribute('normal');
  if (normal) g.setAttribute('normal', normal);
  for (const [name, { size, data }] of Object.entries(attributes)) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(data), size));
  g.instanceCount = count;
  return g;
};

export const flat = (): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

/** Uniforms que comparten todas las piezas. */
export interface Sky {
  uCenter: IUniform<Vector2>;
  uHaze: IUniform<Color>;
  uGlow: IUniform<Color>;
  uTime: IUniform<number>;
}
export const makeSky = (haze: Color, glow: Color): Sky => ({ uCenter: { value: new Vector2() }, uHaze: { value: haze }, uGlow: { value: glow }, uTime: fxTime });

/** Un carril del tráfico aéreo: a lo largo de X (0) o de Z (1). */
export class Lanes {
  private readonly a: number[] = [];
  private readonly b: number[] = [];

  constructor(private readonly rnd: () => number) {}

  add(axis: 0 | 1, across: number, y: number, cars: number, speed: number, hue: number): void {
    const { a, b, rnd } = this;
    const length = axis === 0 ? BLOCK * NX : BLOCK * NZ;
    for (let i = 0; i < cars; i++) {
      a.push(across + (rnd() - 0.5) * 0.8, y + (rnd() - 0.5) * 0.7, ((i + rnd() * 0.8) / cars) * length, speed * (0.92 + rnd() * 0.16));
      b.push(axis, hue, rnd(), 1.5 + rnd() * 0.9);
    }
  }

  build(): InstancedBufferGeometry {
    return instanced(flat(), this.a.length / 4, { iA: { size: 4, data: this.a }, iB: { size: 4, data: this.b } });
  }
}

/** Calles con coches, allá abajo. */
export const makeStreet = (shared: Sky): Mesh => {
  const m = new Mesh(flat(), new ShaderMaterial({
    uniforms: { ...shared },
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
  m.renderOrder = 0.6;
  return m;
};

/** Coches voladores: solo las luces y una sombra de carrocería. */
export const makeTraffic = (cars: InstancedBufferGeometry, shared: Sky): Mesh => {
  const m = new Mesh(cars, premultiplied(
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
    { ...shared },
  ));
  m.renderOrder = 0.7;
  return m;
};
