import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import type { Texture } from 'three';
import { CELL, PAL } from '../../game/config';
import { COLS, HALF_D, HALF_W, ROWS, Tile, tileAt } from '../../game/level';
import type { Level, LiquidKind } from '../../game/level';
import { fxTime } from '../batches';

/** Altura de la superficie: por debajo del bordillo. */
const SURFACE = -0.42;
const OVERLAP = 0.2;

interface Look {
  /** Rama del sombreador. */
  code: number;
  /** Luz con la que tiñe el suelo de la orilla, y con qué fuerza. */
  glow: number;
  gain: number;
  /** Color de la pintura de la orilla; los que queman llevan franjas de peligro. */
  line: number;
  hot: boolean;
}

export const LIQUID: Record<LiquidKind, Look> = {
  lava: { code: 0, glow: 0xff5a10, gain: 5, line: PAL.yellow, hot: true },
  water: { code: 1, glow: 0x40ffc0, gain: 1.2, line: 0x7dffc4, hot: false },
  coolant: { code: 2, glow: 0x6fe4ff, gain: 1.7, line: 0xa8f2ff, hot: false },
  plasma: { code: 3, glow: 0xb458ff, gain: 4.2, line: PAL.yellow, hot: true },
};

/** Todos los canales y estanques de un nivel, en una sola malla. */
export class Liquids {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(level: Level, noise: Texture) {
    const { tile, sectorOf, sectors } = level;
    const position: number[] = [];
    const kind: number[] = [];
    const index: number[] = [];
    const liquid = (c: number, r: number): boolean => tileAt(level, c, r) === Tile.Liquid;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (tile[r * COLS + c] !== Tile.Liquid) continue;
        const { code } = LIQUID[sectors[sectorOf[r * COLS + c]!]!.liquid];
        const base = position.length / 3;
        for (const [dc, dr] of [[0, 0], [0, 1], [1, 1], [1, 0]] as const) {
          // En la orilla se mete un poco bajo el bordillo.
          const ox = liquid(c + (dc ? 1 : -1), r) ? 0 : dc ? OVERLAP : -OVERLAP;
          const oz = liquid(c, r + (dr ? 1 : -1)) ? 0 : dr ? OVERLAP : -OVERLAP;
          position.push((c + dc) * CELL - HALF_W + ox, SURFACE, (r + dr) * CELL - HALF_D + oz);
          let around = 0;
          for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) if (liquid(c + dc + a, r + dr + b)) around++;
          kind.push(code, around === 4 ? 0 : 1);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setAttribute('aKind', new Float32BufferAttribute(kind, 2));
    g.setIndex(index);
    g.computeBoundingSphere();

    this.mesh = new Mesh(g, new ShaderMaterial({
      fog: true,
      uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: fxTime, uNoise: { value: noise } },
      vertexShader: /* glsl */ `
        attribute vec2 aKind; varying vec2 vW; varying vec2 vKind; varying vec3 vView;
        #include <fog_pars_vertex>
        void main() {
          vW = position.xz; vKind = aKind; vView = cameraPosition - position;
          vec4 mvPosition = viewMatrix * vec4( position, 1.0 );
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uNoise; varying vec2 vW; varying vec2 vKind; varying vec3 vView;
        #include <fog_pars_fragment>
        void main() {
          vec3 c;
          float shore = vKind.y;
          if ( vKind.x < 0.5 ) {
            vec2 q = vW * 0.085;
            vec2 warp = texture2D( uNoise, q * 0.7 + vec2( uTime * 0.008, -uTime * 0.013 ) ).rg - 0.5;
            float a = texture2D( uNoise, q + warp * 0.34 + vec2( 0.0, uTime * 0.02 ) ).r;
            float b = texture2D( uNoise, q * 2.1 - warp * 0.5 - vec2( uTime * 0.011, 0.0 ) ).g;
            float heat = a * 0.66 + b * 0.34 + shore * 0.10;
            // Costra oscura con grietas incandescentes.
            float crack = 1.0 - smoothstep( 0.0, 0.1, abs( heat - 0.56 ) );
            float hot = smoothstep( 0.58, 0.88, heat );
            c = mix( vec3( 0.07, 0.010, 0.004 ), vec3( 0.85, 0.10, 0.010 ), smoothstep( 0.4, 0.68, heat ) );
            c += vec3( 1.5, 0.34, 0.03 ) * crack * 0.7;
            c = mix( c, vec3( 2.1, 0.74, 0.09 ), hot * hot );
          } else if ( vKind.x > 2.5 ) {
            // Plasma: filamentos que se retuercen sobre un fondo casi negro.
            vec2 q = vW * 0.07;
            vec2 warp = texture2D( uNoise, q * 0.8 + vec2( uTime * 0.021, -uTime * 0.017 ) ).rg - 0.5;
            float a = texture2D( uNoise, q + warp * 0.55 - vec2( uTime * 0.012, uTime * 0.03 ) ).r;
            float b = texture2D( uNoise, q * 1.7 - warp * 0.7 + vec2( uTime * 0.026, 0.0 ) ).g;
            float thread = 1.0 - smoothstep( 0.0, 0.085, abs( a - b ) );
            float core = 1.0 - smoothstep( 0.0, 0.022, abs( a - b ) );
            c = mix( vec3( 0.022, 0.004, 0.060 ), vec3( 0.20, 0.03, 0.48 ), smoothstep( 0.38, 0.78, a * 0.6 + b * 0.4 ) );
            c += vec3( 0.70, 0.18, 1.4 ) * thread * 0.42 + vec3( 1.4, 0.9, 2.1 ) * core * 0.5;
            c += vec3( 0.7, 0.16, 1.5 ) * shore * shore * ( 0.45 + 0.15 * sin( uTime * 3.1 ) );
          } else if ( vKind.x > 1.5 ) {
            // Refrigerante: líquido azul con bancos de niebla helada que lo recorren.
            float a = texture2D( uNoise, vW * 0.09 + vec2( uTime * 0.012, uTime * 0.007 ) ).r;
            float b = texture2D( uNoise, vW * 0.17 - vec2( uTime * 0.016, uTime * 0.009 ) ).g;
            float ripple = 1.0 - smoothstep( 0.0, 0.05, abs( a - b ) );
            float mist = smoothstep( 0.42, 0.82, texture2D( uNoise, vW * 0.05 + vec2( uTime * 0.02, -uTime * 0.013 ) ).r * 0.7 + b * 0.3 + shore * 0.12 );
            c = mix( vec3( 0.01, 0.07, 0.13 ), vec3( 0.03, 0.26, 0.40 ), a );
            c += vec3( 0.30, 0.85, 1.0 ) * ripple * ( 0.16 + 0.3 * shore );
            c = mix( c, vec3( 0.44, 0.66, 0.76 ), mist * 0.62 );
            c += vec3( 0.25, 0.8, 1.0 ) * pow( shore, 3.0 ) * 0.34;
          } else {
            float a = texture2D( uNoise, vW * 0.11 + vec2( uTime * 0.021, uTime * 0.013 ) ).r;
            float b = texture2D( uNoise, vW * 0.13 - vec2( uTime * 0.017, -uTime * 0.019 ) ).g;
            float ripple = 1.0 - smoothstep( 0.0, 0.055, abs( a - b ) );
            vec3 n = normalize( vec3( ( a - 0.5 ) * 0.7, 1.0, ( b - 0.5 ) * 0.7 ) );
            vec3 v = normalize( vView );
            float fres = pow( 1.0 - max( 0.0, dot( n, v ) ), 3.0 );
            c = mix( vec3( 0.006, 0.055, 0.062 ), vec3( 0.02, 0.17, 0.16 ), a );
            c += vec3( 0.12, 0.95, 0.72 ) * ripple * ( 0.13 + 0.3 * shore );
            c += vec3( 0.32, 0.62, 0.7 ) * fres * 0.9;
            // Reflejo de la luz principal.
            float spark = pow( max( 0.0, dot( reflect( -v, n ), normalize( vec3( -0.39, 0.86, 0.32 ) ) ) ), 90.0 );
            c += vec3( 1.0, 1.05, 1.0 ) * spark * 1.6;
            c += vec3( 0.1, 1.0, 0.62 ) * pow( shore, 3.0 ) * ( 0.32 + 0.1 * sin( uTime * 1.6 ) );
          }
          gl_FragColor = vec4( c, 1.0 );
          #include <fog_fragment>
        }`,
    }));
    this.mesh.renderOrder = 0.3;
  }
}
