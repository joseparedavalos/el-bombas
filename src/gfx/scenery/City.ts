import { Group, Mesh, ShaderMaterial } from 'three';
import type { Color, InstancedBufferGeometry } from 'three';
import { seeded } from '../../game/math';
import { BLOCK, HAZE, Lanes, makeSky, makeStreet, makeTraffic, NX, NZ, STREET, towerBox, instanced, WRAP } from './skyline';
import type { Sky } from './skyline';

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

/** Carriles de tráfico aéreo entre las plataformas y los tejados. */
const traffic = (): InstancedBufferGeometry => {
  const rnd = seeded(51);
  const lanes = new Lanes(rnd);
  for (let i = 0; i < 9; i++) lanes.add(0, ((i + 0.35) / 9) * BLOCK * NZ, -9 - (i % 4) * 3.6, 9, (i % 2 ? 1 : -1) * (9 + rnd() * 5), rnd());
  for (let i = 0; i < 11; i++) lanes.add(1, ((i + 0.6) / 11) * BLOCK * NX, -11 - (i % 3) * 4.2, 6, (i % 2 ? 1 : -1) * (8 + rnd() * 5), rnd());
  return lanes.build();
};

/**
 * La ciudad del fondo: torres con ventanas, calles con coches y tráfico aéreo.
 * Todo por shader y repetido sin costuras alrededor de la cámara.
 */
export class City {
  readonly root = new Group();
  private readonly sky: Sky;

  constructor(haze: Color, glow: Color) {
    this.sky = makeSky(haze, glow);

    const blocks = new Mesh(towers(), new ShaderMaterial({
      uniforms: { ...this.sky },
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

    for (const m of [blocks, makeStreet(this.sky), makeTraffic(traffic(), this.sky)]) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      this.root.add(m);
    }
  }

  /** (x, z) = punto al que mira la cámara. */
  update(x: number, z: number): void {
    this.sky.uCenter.value.set(x, z - 45);
  }
}
