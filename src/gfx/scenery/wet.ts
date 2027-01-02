import { ClampToEdgeWrapping, DataTexture, LinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType } from 'three';
import type { IUniform, Texture } from 'three';
import { CELL } from '../../game/config';
import { COLS, HALF_D, HALF_W, ROWS, Solid } from '../../game/level';
import type { Level } from '../../game/level';
import { PUDDLE_GLSL } from '../../systems/PuddleSystem';
import { fxBeat, fxTime } from '../batches';
import type { Stage } from '../Stage';

/*
 * Suelo mojado. Refleja lo que haya encima leyendo el bloom del fotograma
 * anterior, que ya está hecho y desenfocado: por cada punto del suelo se sigue
 * el rayo reflejado y se recoge la luz que hay por ese camino en la pantalla.
 * Vale para los neones y también para explosiones, láseres y robots.
 */

/** Mapa del nivel, un texel por celda. R = charco, G = suelo a cielo abierto. */
const makeMask = ({ wet, tile, ground }: Level): DataTexture => {
  const data = new Uint8Array(COLS * ROWS * 4);
  for (let i = 0; i < COLS * ROWS; i++) {
    data[i * 4] = wet[i] ? 255 : 0;
    data[i * 4 + 1] = tile[i] !== 0 && ground[i] === Solid.Empty ? 255 : 0;
    data[i * 4 + 3] = 255;
  }
  const t = new DataTexture(data, COLS, ROWS, RGBAFormat, UnsignedByteType);
  t.colorSpace = NoColorSpace;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
};

export const MASK_GLSL = /* glsl */ `
  uniform sampler2D tMask;
  vec2 ebCells( vec2 p ) { return ( p + vec2( ${HALF_W.toFixed(2)}, ${HALF_D.toFixed(2)} ) ) / vec2( ${(COLS * CELL).toFixed(2)}, ${(ROWS * CELL).toFixed(2)} ); }`;

/** Lo que necesita el suelo de un nivel para verse mojado. */
export class Wet {
  readonly mask: DataTexture;
  /** Cuántos charcos hay. El shader reserva sitio para uno por lo menos. */
  readonly puddles: number;
  readonly uniforms: Record<string, IUniform>;
  private readonly charge: number[];

  constructor(private readonly level: Level, stage: Stage, private readonly source: readonly number[]) {
    this.mask = makeMask(level);
    this.puddles = Math.max(1, level.puddles.length);
    this.charge = new Array<number>(this.puddles).fill(0);
    const { mirror, mirrorGain } = stage.post;
    this.uniforms = {
      tMask: { value: this.mask }, tMirror: mirror as IUniform<Texture | null>, uMirror: mirrorGain,
      uCharge: { value: this.charge }, uTime: fxTime, uBeat: fxBeat, uRain: stage.rain,
    };
  }

  update(): void {
    for (let i = 0; i < this.charge.length; i++) this.charge[i] = this.source[i] ?? 0;
  }

  /** Charco al que pertenece o con el que linda cada celda, o -1. */
  owners(): Int16Array {
    const out = new Int16Array(COLS * ROWS).fill(-1);
    for (const p of this.level.puddles) {
      for (const i of p.cells) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const [c, r] = [(i % COLS) + dc, Math.floor(i / COLS) + dr];
            if (c >= 0 && r >= 0 && c < COLS && r < ROWS) out[r * COLS + c] = p.index;
          }
        }
      }
    }
    return out;
  }

  get vertexHead(): string {
    return /* glsl */ `
      attribute float aPuddle;
      varying float vPuddle;
      varying vec4 vClip;
      varying vec4 vRay;`;
  }

  /** Después de `project_vertex`. */
  get vertexBody(): string {
    return /* glsl */ `
      vPuddle = aPuddle;
      vClip = gl_Position;
      vec3 ebSee = normalize( cameraPosition - position );
      // Rayo de la cámara, rebotado en un suelo plano.
      vRay = projectionMatrix * viewMatrix * vec4( -ebSee.x, ebSee.y, -ebSee.z, 0.0 );`;
  }

  get fragmentHead(): string {
    return /* glsl */ `
      uniform sampler2D tMirror;
      uniform float uMirror;
      uniform float uCharge[ ${this.puddles} ];
      uniform float uTime;
      uniform float uBeat;
      uniform float uRain;
      varying float vPuddle;
      varying vec4 vClip;
      varying vec4 vRay;
      ${MASK_GLSL}
      ${PUDDLE_GLSL}
      float ebHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
      // Ondas de las gotas: un anillo que crece y se apaga en cada casilla.
      vec2 ebDrops( vec2 p, float scale, float shift ) {
        vec2 g = p * scale + shift;
        vec2 id = floor( g );
        float r = ebHash( id );
        float t = uTime * ( 0.9 + 0.5 * r ) + r * 9.0;
        float k = fract( t );
        vec2 c = vec2( ebHash( id + floor( t ) + 3.1 ), ebHash( id + floor( t ) + 7.7 ) ) * 0.5 + 0.25;
        vec2 d = fract( g ) - c;
        float l = length( d );
        float ring = sin( ( l - k * 0.42 ) * 46.0 ) * exp( -pow( ( l - k * 0.42 ) * 17.0, 2.0 ) ) * ( 1.0 - k );
        return d / max( l, 0.02 ) * ring * step( ebHash( id + 11.0 ), uRain );
      }
      vec3 ebReflect( vec2 bend, float jitter ) {
        vec3 sum = vec3( 0.0 );
        float d = 0.55 + 0.5 * jitter;
        for ( int i = 0; i < 5; i ++ ) {
          vec4 q = vClip + vRay * d;
          vec2 uv = q.xy / q.w * 0.5 + 0.5 + bend * ( 0.3 + 0.14 * d );
          vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.06 ), uv ) * smoothstep( vec2( 0.0 ), vec2( 0.06 ), 1.0 - uv );
          sum += textureLod( tMirror, uv, 0.0 ).rgb * ( e.x * e.y * ( 0.34 - 0.045 * float( i ) ) );
          d *= 1.55 + 0.25 * jitter;
        }
        return min( sum, vec3( 2.4 ) );
      }
      // Culebrinas: dos campos ondulados que se cruzan en su cero.
      float ebArcs( vec2 p ) {
        float a = sin( p.x * 2.3 + sin( p.y * 3.1 - uTime * 9.0 ) * 1.5 + uTime * 13.0 ) + sin( p.y * 2.9 + sin( p.x * 2.6 + uTime * 11.0 ) * 1.6 - uTime * 15.0 );
        float b = sin( p.x * 3.7 - uTime * 19.0 + sin( p.y * 2.2 + uTime * 7.0 ) * 2.0 ) + sin( p.y * 4.3 + uTime * 17.0 + sin( p.x * 3.3 ) );
        return max( 1.0 - smoothstep( 0.0, 0.22, abs( a ) ), ( 1.0 - smoothstep( 0.0, 0.16, abs( b ) ) ) * 0.7 );
      }`;
  }
}
