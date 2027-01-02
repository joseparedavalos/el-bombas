import { Group, Mesh, ShaderMaterial } from 'three';
import type { Color, InstancedBufferGeometry, IUniform, Vector4 } from 'three';
import { seeded } from '../../game/math';
import { BLOCK, HAZE, instanced, Lanes, makeSky, makeStreet, makeTraffic, NX, NZ, STREET, towerBox, WRAP } from './skyline';
import type { Sky } from './skyline';

/** Torres apretadas y altas: las más cercanas llegan casi a la altura de los pies. */
const towers = (): InstancedBufferGeometry => {
  const rnd = seeded(2019);
  const a: number[] = [];
  const b: number[] = [];
  const put = (x: number, z: number, w: number, d: number, top: number): void => {
    a.push(x, z, Math.min(-7.5, top), rnd() * 100);
    b.push(w, d, rnd(), rnd());
  };
  const lot = BLOCK - 4;
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const x = (ix + 0.5) * BLOCK;
      const z = (iz + 0.5) * BLOCK;
      const base = -36 + rnd() * 13;
      const kind = rnd();
      if (kind < 0.34) {
        // Mole con dos torres gemelas encima.
        put(x, z, lot, lot, base - 8);
        for (const e of [-1, 1]) put(x + e * lot * 0.27, z + e * 1.2, lot * 0.34, lot * 0.46, base + 6 + rnd() * 16);
      } else if (kind < 0.6) {
        put(x, z, lot * 0.8, lot * 0.8, base + 2);
        put(x, z - 0.6, lot * 0.44, lot * 0.44, base + 9 + rnd() * 14);
      } else {
        // Colmena de bloques estrechos.
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (rnd() < 0.9) put(x + (i - 1) * lot * 0.33, z + (j - 0.5) * lot * 0.5, lot * 0.29, lot * 0.43, base - 2 + rnd() * 19);
      }
    }
  }
  return instanced(towerBox(), a.length / 4, { iA: { size: 4, data: a }, iB: { size: 4, data: b } });
};

/** El tráfico va por los huecos que dejan los distritos: no atraviesa ningún edificio. */
const traffic = (): InstancedBufferGeometry => {
  const rnd = seeded(77);
  const lanes = new Lanes(rnd);
  let way = 1;
  const put = (axis: 0 | 1, across: number, y: number, cars: number): void => {
    lanes.add(axis, across, y, cars, way * (10 + rnd() * 7), rnd());
    way = -way;
  };
  for (const [z, top] of [[14, -4.4], [-17.2, -5], [48, -4], [54, -9], [-40, -5], [-47, -11], [-56, -7]] as const) {
    for (let i = 0; i < 3; i++) put(0, z + (i - 1) * 1.5, top - i * 4.6, 15);
  }
  for (const [x, top] of [[-66, -6], [-74, -12], [66, -6], [75, -11]] as const) {
    for (let i = 0; i < 2; i++) put(1, x + i * 1.6, top - i * 5, 11);
  }
  return lanes.build();
};

/** La megaciudad: mucho más densa que la ciudad, cubierta de pantallas, letreros verticales y tubos de colores. */
export class Mega {
  readonly root = new Group();
  private readonly sky: Sky;

  constructor(haze: Color, glow: Color, blackout: IUniform<Vector4>) {
    this.sky = makeSky(haze, glow);
    const blocks = new Mesh(towers(), new ShaderMaterial({
      uniforms: { ...this.sky, uBlackout: blackout },
      vertexShader: /* glsl */ `
        attribute vec4 iA; attribute vec4 iB;
        uniform vec4 uBlackout;
        varying vec3 vPos; varying vec3 vNor; varying vec4 vId; varying vec2 vSize; varying float vDist; varying float vPower;
        ${WRAP}
        void main() {
          vec2 c = nearest( iA.xy );
          vec3 w = vec3( c.x + position.x * iB.x, mix( iA.z, ${STREET.toFixed(1)}, -position.y ), c.y + position.z * iB.y );
          vPos = vec3( position.x * iB.x, w.y - iA.z, position.z * iB.y );
          vNor = normal; vId = vec4( iA.w, iB.zw, iA.z ); vSize = iB.xy;
          // Cada torre se apaga y se enciende a su tiempo, según lo lejos que esté.
          float far = distance( c, uBlackout.xy ) + iB.z * 24.0;
          vPower = 1.0 - step( far, uBlackout.z ) * step( uBlackout.w, far );
          vec4 mv = viewMatrix * vec4( w, 1.0 );
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vPos; varying vec3 vNor; varying vec4 vId; varying vec2 vSize; varying float vDist; varying float vPower;
        ${HAZE}
        float hash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
        vec3 tube( float k ) {
          k = fract( k );
          return k < 0.3 ? vec3( 1.0, 0.06, 0.42 ) : k < 0.58 ? vec3( 0.04, 0.72, 1.0 ) : k < 0.78 ? vec3( 0.46, 0.1, 1.0 ) : k < 0.92 ? vec3( 1.0, 0.42, 0.04 ) : vec3( 0.06, 1.0, 0.5 );
        }
        // Letra inventada: barras de pie y tumbadas que están o no según la semilla.
        float bar( float d, float along, float s ) {
          float a = 0.1 + 0.4 * step( 0.66, hash( vec2( s, 3.1 ) ) );
          float b = 0.9 - 0.4 * step( 0.72, hash( vec2( s, 7.7 ) ) );
          return step( abs( d ), 0.06 ) * step( a, along ) * step( along, b ) * step( 0.3, hash( vec2( s, 1.3 ) ) );
        }
        float sigil( vec2 p, float s ) {
          float k = 0.0;
          for ( int i = 0; i < 3; i ++ ) {
            float c = 0.16 + 0.34 * float( i );
            k = max( k, max( bar( p.y - c, p.x, s + float( i ) * 5.0 ), bar( p.x - c, p.y, s + 31.0 + float( i ) * 5.0 ) ) );
          }
          return k;
        }
        void main() {
          vec3 warm = vec3( 1.0, 0.6, 0.27 );
          vec3 cold = vec3( 0.36, 0.72, 1.0 );
          vec3 neon = mix( tube( vId.x * 0.37 ), uGlow, 0.35 );
          vec3 c;
          if ( vNor.y > 0.5 ) {
            // Azotea: trastos, un ribete y, en algunas, un helipuerto con su anillo.
            vec2 e = vSize * 0.5 - abs( vPos.xz );
            float inner = min( e.x, e.y );
            vec2 g = vPos.xz / 1.7 + vId.x;
            vec2 f = abs( fract( g ) - 0.5 );
            float unit = step( max( f.x, f.y ), 0.32 ) * step( 0.56, hash( floor( g ) ) ) * step( 0.6, inner );
            c = vec3( 0.034, 0.030, 0.050 ) * ( 1.0 + unit * 1.9 );
            c += neon * ( 1.0 - smoothstep( 0.1, 0.28, inner ) ) * step( 0.3, vId.y ) * 0.9;
            c += tube( hash( floor( g ) ) + 0.1 ) * unit * step( 0.82, hash( floor( g ) + 4.0 ) ) * 0.35;
            float r = length( vPos.xz );
            float pad = step( 0.66, vId.z ) * step( 3.4, min( vSize.x, vSize.y ) * 0.5 );
            c = mix( c, vec3( 0.03, 0.033, 0.05 ), pad * step( r, 2.6 ) );
            c += pad * uGlow * ( 1.0 - smoothstep( 0.06, 0.16, abs( r - 2.3 ) ) ) * ( 0.5 + 0.5 * sin( uTime * 2.0 + vId.x ) );
            float blink = step( 0.8, vId.y ) * ( 0.5 + 0.5 * sin( uTime * 2.4 + vId.x ) );
            c += vec3( 1.0, 0.06, 0.05 ) * blink * ( 1.0 - smoothstep( 0.1, 0.35, r ) ) * 4.0;
          } else {
            bool flank = vNor.x != 0.0;
            float u = flank ? vPos.z : vPos.x;
            float face = flank ? vSize.y : vSize.x;
            vec2 g = vec2( u / 1.15, vPos.y / 1.55 );
            vec2 id = floor( g ) + floor( vId.x * 7.0 ) + vNor.x * 17.0;
            vec2 f = abs( fract( g ) - 0.5 );
            float pane = step( f.x, 0.34 ) * step( f.y, 0.28 );
            float on = step( 0.56 - 0.3 * vId.y, hash( id ) ) * step( vPos.y, -0.4 );
            float pick = hash( id + 5.0 );
            vec3 tone = pick < 0.5 ? warm : pick < 0.84 ? cold : tube( pick * 7.0 );
            c = vec3( 0.026, 0.023, 0.042 ) * ( 0.7 + 0.5 * abs( vNor.z ) );
            c += tone * pane * on * ( 0.13 + 0.45 * hash( id + 9.0 ) );
            // Pisos con un tubo corrido, y aristas encendidas.
            float floorId = floor( vPos.y / 1.55 );
            c += tube( vId.x + floorId * 0.31 ) * ( 1.0 - smoothstep( 0.03, 0.09, abs( f.y - 0.5 ) ) ) * step( 0.86, hash( vec2( floorId, vId.x ) ) ) * 0.8;
            c += neon * ( 1.0 - smoothstep( 0.08, 0.2, face * 0.5 - abs( u ) ) ) * step( 0.46, vId.y );
            if ( ! flank ) {
              // Letrero vertical: una columna de letras en un cajón oscuro.
              float w = min( 2.0, face * 0.36 );
              float at = ( step( 0.5, vId.z ) * 2.0 - 1.0 ) * ( face * 0.5 - w * 0.5 - 0.3 );
              float n = 3.0 + floor( vId.y * 3.0 );
              vec2 q = vec2( ( u - at ) / w + 0.5, ( -vPos.y - 1.1 ) / w );
              if ( q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < n ) {
                float ink = sigil( fract( q ), floor( q.y ) * 13.0 + vId.x );
                float bad = step( 0.93, hash( vec2( floor( uTime * 9.0 ), vId.x ) ) );
                c = mix( vec3( 0.03, 0.02, 0.05 ), tube( vId.x * 0.73 + 0.2 ) * 1.5, ink * ( 1.0 - bad * 0.8 ) );
              }
              // Pantalla gigante más abajo.
              vec2 s = vec2( u / ( face * 0.8 ) + 0.5, ( -vPos.y - 1.9 - n * w ) / ( face * 0.5 ) );
              if ( fract( vId.x * 3.7 ) > 0.42 && s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 ) {
                float tick = floor( uTime * 0.22 + vId.y * 9.0 );
                vec3 a = tube( tick * 0.37 + vId.x );
                vec3 b = tube( tick * 0.37 + vId.x + 0.34 );
                vec3 ad = mix( a, b, s.y + 0.2 * sin( s.x * 5.0 + uTime ) ) * ( 0.3 + 0.16 * sin( ( s.x + s.y ) * 22.0 - uTime * 2.0 ) );
                ad += vec3( 1.0 ) * sigil( fract( vec2( s.x * 2.0, s.y ) ), floor( s.x * 2.0 ) + tick * 3.0 ) * 0.7;
                c = ad * ( 0.75 + 0.25 * step( 0.4, fract( vPos.y * 3.0 ) ) );
              }
            }
          }
          c = mix( min( c, vec3( 0.03, 0.028, 0.05 ) ), c, vPower );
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
