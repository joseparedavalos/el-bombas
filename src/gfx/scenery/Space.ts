import {
  BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, RepeatWrapping,
  ShaderMaterial, UnsignedByteType,
} from 'three';
import type { Color, Texture } from 'three';
import { clamp01 } from '../../game/math';
import { fxTime } from '../batches';
import { fbm } from '../textures';
import type { Backdrop } from './theme';

const SIZE = 512;

/** Mapa del planeta, enlosable: R continentes · G nubes · B luces de ciudades · A detalle fino. */
const planetMap = (): Texture => {
  const land = fbm(SIZE, 4, 6, 419);
  const cloud = fbm(SIZE, 5, 6, 977);
  const fine = fbm(SIZE, 16, 4, 53);
  const town = fbm(SIZE, 11, 5, 311);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const wrap = SIZE - 1;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      // Las nubes se enroscan: el propio ruido decide de dónde se leen.
      const wx = (x + Math.round((land[i]! - 0.5) * 230)) & wrap;
      const wy = (y + Math.round((fine[i]! - 0.5) * 60 + (land[((y + 170) & wrap) * SIZE + x]! - 0.5) * 230)) & wrap;
      const spark = ((Math.imul(i, 0x9e3779b1) ^ (i << 7)) >>> 24) / 255;
      const metro = clamp01((town[i]! - 0.53) * 7);
      data[i * 4] = clamp01((land[i]! - 0.5) * 1.8 + 0.5) * 255;
      data[i * 4 + 1] = clamp01((cloud[wy * SIZE + wx]! - 0.5) * 1.9 + 0.5) * 255;
      data[i * 4 + 2] = clamp01(metro * metro * (0.25 + 0.75 * spark) + (spark > 0.985 ? 0.35 * clamp01(town[i]! * 3 - 1.2) : 0)) * 255;
      data[i * 4 + 3] = clamp01((fine[i]! - 0.5) * 1.7 + 0.5) * 255;
    }
  }
  const t = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

/**
 * Fondo de la estación: el lado nocturno de un planeta, justo debajo, con su
 * borde iluminado cruzando la parte alta de la pantalla y las estrellas detrás.
 * Un solo triángulo dibujado al fondo del todo: solo se pinta donde no hay nada.
 */
export class Space implements Backdrop {
  readonly root: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(haze: Color, glow: Color) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.root = new Mesh(g, new ShaderMaterial({
      depthWrite: false,
      uniforms: { uTime: fxTime, uHaze: { value: haze }, uGlow: { value: glow }, tPlanet: { value: planetMap() } },
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        void main() {
          vec2 q = ( position.xy + projectionMatrix[ 2 ].xy ) / vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] );
          vRay = vec3( q, -1.0 ) * mat3( viewMatrix );
          gl_Position = vec4( position.xy, 0.99999, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uHaze; uniform vec3 uGlow; uniform sampler2D tPlanet;
        varying vec3 vRay;
        // Seno del radio aparente del planeta (48°).
        const float D = 1.0 / 0.743;
        const vec3 SUN = normalize( vec3( -0.62, 0.05, -0.92 ) );
        float hash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
        // Una estrella por casilla, siempre de un píxel o más.
        float stars( vec2 q, float amount ) {
          vec2 id = floor( q );
          vec2 at = vec2( hash( id + 3.1 ), hash( id + 17.7 ) ) * 0.7 + 0.15;
          float r = hash( id + 41.3 );
          vec2 e = ( fract( q ) - at ) / max( fwidth( q ), vec2( 1e-4 ) );
          float twinkle = 0.75 + 0.25 * sin( uTime * ( 1.0 + r * 3.0 ) + r * 60.0 );
          return step( 1.0 - amount, r ) * exp( -dot( e, e ) * 0.55 ) * twinkle * ( 0.35 + 1.6 * fract( r * 57.0 ) );
        }
        void main() {
          vec3 d = normalize( vRay );
          float b = -d.y * D;
          float inside = b * b - ( D * D - 1.0 );
          float cover = clamp( inside / max( fwidth( inside ), 1e-5 ) + 0.5, 0.0, 1.0 );

          // Punto de la esfera y su mapa estereográfico: sin costuras ni polos a la vista.
          float s = sqrt( max( inside, 0.0 ) );
          vec3 n = d * ( b - s ) + vec3( 0.0, D, 0.0 );
          vec2 uv = n.xz / ( 1.0 + n.y );
          vec2 orbit = uTime * vec2( 0.0011, 0.0019 );
          vec4 ground = texture2D( tPlanet, uv * 0.95 + orbit );
          vec4 near_ = texture2D( tPlanet, uv * 3.7 + orbit * 3.9 );
          vec2 air = uv * 0.9 + orbit * 1.35 + vec2( 0.31, 0.12 );
          float cloud = texture2D( tPlanet, air ).g + ( near_.a - 0.5 ) * 0.2;
          float lee = texture2D( tPlanet, air + SUN.xz * 0.012 ).g;
          float land = smoothstep( 0.52, 0.56, ground.r + ( near_.a - 0.5 ) * 0.16 );
          float cover2 = smoothstep( 0.5, 0.86, cloud );

          float sun = dot( n, SUN );
          float lit = smoothstep( -0.05, 0.5, sun );
          float night = smoothstep( 0.12, -0.12, sun );
          vec3 sea = mix( vec3( 0.006, 0.030, 0.085 ), vec3( 0.012, 0.075, 0.13 ), ground.a );
          vec3 soil = mix( vec3( 0.030, 0.052, 0.034 ), vec3( 0.115, 0.082, 0.048 ), ground.a );
          vec3 c = mix( sea, soil, land ) * lit * 1.5;
          float puff = clamp( 0.72 + ( cloud - lee ) * 2.4, 0.25, 1.25 );
          vec3 white = mix( vec3( 0.34, 0.15, 0.08 ), vec3( 0.27, 0.32, 0.40 ), smoothstep( 0.02, 0.34, sun ) );
          c = mix( c, white * lit * puff, cover2 * 0.88 );
          // De noche: ciudades encendidas y nubes apenas intuidas.
          c += vec3( 1.0, 0.56, 0.22 ) * ground.b * land * night * ( 1.0 - cover2 * 0.75 ) * 0.62;
          c += ( vec3( 0.010, 0.016, 0.032 ) + uGlow * 0.012 ) * night * ( 0.5 + cover2 * 1.5 + land * 0.4 );
          // Atmósfera: más densa de refilón.
          vec3 sky = mix( vec3( 0.10, 0.34, 0.95 ), uGlow, 0.22 );
          float thick = pow( 1.0 - max( 0.0, dot( n, -d ) ), 3.2 );
          c += sky * thick * ( 0.10 + 0.85 * smoothstep( -0.25, 0.45, sun ) );

          // Fuera del disco: halo, nebulosa y estrellas.
          float gap = max( 0.0, -inside );
          float day = smoothstep( -0.9, 0.6, dot( normalize( vec3( d.x, 0.0, d.z ) ), normalize( vec3( SUN.x, 0.0, SUN.z ) ) ) );
          vec3 v = uHaze * 0.32 + sky * ( exp( -gap * 34.0 ) * 0.75 + exp( -gap * 7.0 ) * 0.10 ) * ( 0.2 + 0.8 * day );
          vec2 q = d.xz / ( 1.0 - d.y );
          float neb = texture2D( tPlanet, q * 0.55 + 0.2 ).g;
          float dust = texture2D( tPlanet, q * 1.3 ).a;
          v += ( uGlow * 0.10 + vec3( 0.05, 0.02, 0.07 ) ) * smoothstep( 0.4, 0.95, neb ) * ( 0.5 + dust );
          float clear_ = 1.0 - exp( -gap * 9.0 );
          v += vec3( 0.86, 0.93, 1.0 ) * ( stars( q * 46.0, 0.5 ) * 0.8 + stars( q * 21.0 + 9.0, 0.35 ) * 1.6 ) * clear_;
          gl_FragColor = vec4( mix( v, c, cover ), 1.0 );
        }`,
    }));
    this.root.frustumCulled = false;
    // Lo último de lo opaco: todo lo demás ya lo tapa.
    this.root.renderOrder = 0.7;
  }

  /** Está tan lejos que no se mueve con la cámara. */
  update(): void {}
}
