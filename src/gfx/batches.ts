import {
  AddEquation, BufferGeometry, CustomBlending, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide,
  InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, ShaderMaterial, SphereGeometry,
} from 'three';
import type { IUniform, Side, Texture } from 'three';
import { CELL } from '../game/config';

/*
 * Lotes en "modo inmediato": cada fotograma se vacían, las mecánicas empujan
 * lo que quieren dibujar y se suben de una vez. Un lote = una draw call, sin
 * importar cuántas bombas, rayos o avisos haya en pantalla.
 *
 * Todos usan alfa premultiplicado: rgb con a = 0 suma luz; con a = 1 tapa.
 */

const quad = (y0: number): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, y0, 0, 1, y0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

/** Negras que lleva la música: lo que baila (pista, altavoces, focos) va con ella. */
export const fxBeat: IUniform<number> = { value: 0 };
/** Reloj de shaders compartido por todos los efectos (tiempo de juego). */
export const fxTime: IUniform<number> = { value: 0 };

export const premultiplied = (
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, IUniform> = {},
  side: Side = DoubleSide,
): ShaderMaterial =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uTime: fxTime, ...uniforms },
    transparent: true,
    depthWrite: false,
    side,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });

/** Crea una geometría instanciada con un único búfer intercalado. */
export const interleavedInstances = (
  base: BufferGeometry,
  capacity: number,
  layout: readonly (readonly [string, number])[],
): { geometry: InstancedBufferGeometry; buffer: InstancedInterleavedBuffer; data: Float32Array; stride: number } => {
  const stride = layout.reduce((n, [, size]) => n + size, 0);
  const data = new Float32Array(capacity * stride);
  const buffer = new InstancedInterleavedBuffer(data, stride, 1);
  buffer.setUsage(DynamicDrawUsage);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', base.getAttribute('position'));
  const normal = base.getAttribute('normal');
  if (normal) geometry.setAttribute('normal', normal);
  geometry.setIndex(base.getIndex());
  let offset = 0;
  for (const [name, size] of layout) {
    geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, size, offset));
    offset += size;
  }
  geometry.instanceCount = 0;
  return { geometry, buffer, data, stride };
};

abstract class Batch {
  readonly mesh: Mesh;
  protected readonly data: Float32Array;
  private readonly stride: number;
  private readonly geometry: InstancedBufferGeometry;
  private readonly buffer: InstancedInterleavedBuffer;
  private count = 0;

  protected constructor(
    base: BufferGeometry,
    private readonly capacity: number,
    layout: readonly (readonly [string, number])[],
    material: ShaderMaterial,
    renderOrder: number,
  ) {
    const i = interleavedInstances(base, capacity, layout);
    this.geometry = i.geometry;
    this.buffer = i.buffer;
    this.data = i.data;
    this.stride = i.stride;
    this.mesh = new Mesh(i.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.visible = false;
  }

  begin(): void {
    this.count = 0;
  }

  /** Desplazamiento del siguiente hueco, o -1 si el lote está lleno. */
  protected slot(): number {
    return this.count < this.capacity ? this.count++ * this.stride : -1;
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * this.stride);
    this.buffer.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ marcadores

export const enum Mark {
  /** Radio exacto de una bomba. progress = mecha restante, extra = pulso rojo. */
  Bomb = 0,
  /** Zona de impacto enemiga. progress 0→1 = tiempo hasta el golpe. */
  Danger = 1,
  /** Alcance máximo del lanzador. */
  Range = 2,
  /** Portal de aparición. progress 0→1. */
  Spawn = 3,
  /** Retícula. extra = 1 cuando hay un robot fijado. */
  Reticle = 4,
  /** Frente de onda de una explosión. */
  Wave = 5,
  /** Vista previa del radio en la retícula. */
  Preview = 6,
  /** Carril rectangular (embestidas). */
  Lane = 7,
  /** Base luminosa de un power-up. */
  Pad = 8,
  /** Aura de élite. */
  Aura = 9,
  /** Flecha de la guía hacia el siguiente distrito. */
  Guide = 10,
  /** Panel cuadrado del suelo. progress 0→1 = tiempo hasta la descarga, extra = corriente. */
  Tile = 11,
  /** Foco de un Vigía. progress = lo cerca que está de dar la alarma. */
  Spot = 12,
}

export class Markers extends Batch {
  constructor() {
    super(quad(-1), 256, [['iA', 4], ['iB', 4], ['iC', 4], ['iD', 3]], premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec3 iD;
      varying vec2 vP; varying vec4 vColor; varying vec4 vK; varying float vR;
      void main() {
        vColor = iB; vK = iC; vR = iA.w;
        vec2 p = position.xy;
        vec2 local;
        if ( iD.z > 0.0 ) { vP = p; local = vec2( p.x * iD.z, p.y * iA.w ); }
        else { vP = p * ( 1.0 + 0.5 / iA.w ); local = vP * iA.w; }
        vec2 w = vec2( local.x * iD.y + local.y * iD.x, -local.x * iD.x + local.y * iD.y );
        gl_Position = projectionMatrix * viewMatrix * vec4( iA.x + w.x, iA.y, iA.z + w.y, 1.0 );
      }`,
      /* glsl */ `
      uniform float uTime;
      varying vec2 vP; varying vec4 vColor; varying vec4 vK; varying float vR;
      const float TAU = 6.2831853;
      float line( float x, float w, float aa ) { return 1.0 - smoothstep( w - aa, w + aa, abs( x ) ); }
      void main() {
        int style = int( vK.x + 0.5 );
        float d = length( vP );
        float aa = max( fwidth( d ), 1e-4 );
        float m = 1.0 / vR;                       // un metro en unidades de radio
        float turn = fract( atan( vP.x, -vP.y ) / TAU + 1.0 );
        float inside = 1.0 - smoothstep( 1.0 - aa, 1.0 + aa, d );
        vec3 col = vColor.rgb;
        float light = 0.0;
        float cover = 0.0;

        if ( style == 0 ) {
          float w = 0.05 * m;
          float rim = line( d - ( 1.0 - w ), w, aa );
          float lit = step( turn, vK.y );
          light = rim * mix( 0.3, 1.2, lit );
          light += exp( -max( d - 1.0, 0.0 ) * vR * 8.0 ) * ( 1.0 - inside ) * 0.45;
          light += inside * ( 0.05 + 0.2 * pow( d, 5.0 ) );
          float t = abs( fract( ( turn + uTime * 0.03 ) * 24.0 ) - 0.5 );
          light += smoothstep( 0.08, 0.05, t ) * smoothstep( 1.0 - 0.34 * m, 1.0 - 0.3 * m, d ) * step( d, 1.0 - 0.14 * m ) * 0.6;
          light += inside * vK.z * 0.42;
          cover = inside * vK.z * 0.25;
        } else if ( style == 1 ) {
          float hatch = smoothstep( 0.35, 0.65, abs( fract( ( vP.x + vP.y ) * vR * 0.9 - uTime * 0.6 ) - 0.5 ) * 2.0 );
          float grown = 1.0 - smoothstep( vK.y - aa, vK.y + aa, d );
          light = inside * ( 0.10 + 0.16 * hatch ) + grown * inside * 0.32;
          light += line( d - ( 1.0 - 0.05 * m ), 0.05 * m, aa ) * 1.5;
          light += line( d - vK.y, 0.03 * m, aa ) * 0.9 * inside;
          cover = inside * 0.3;
        } else if ( style == 2 ) {
          float dash = smoothstep( 0.62, 0.55, abs( fract( turn * 48.0 ) - 0.5 ) * 2.0 );
          light = line( d - 1.0, 0.03 * m, aa ) * ( 0.25 + 0.75 * dash );
          light += inside * smoothstep( 0.86, 1.0, d ) * 0.10;
        } else if ( style == 3 ) {
          float p = vK.y;
          float seg = step( 0.35, fract( turn * 6.0 + uTime * 0.7 ) );
          float seg2 = step( 0.5, fract( turn * 10.0 - uTime * 1.1 ) );
          light = line( d - 0.95, 0.045 * m, aa ) * ( 0.35 + 1.2 * seg );
          light += line( d - 0.72, 0.03 * m, aa ) * seg2;
          float inner = fract( 1.0 - p * 2.0 );
          light += line( d - inner * 0.95, 0.05 * m, aa ) * 0.9;
          light += inside * ( 0.08 + 0.35 * p * ( 1.0 - d ) );
        } else if ( style == 4 ) {
          float lock = vK.z;
          float spin = turn + uTime * mix( 0.08, 0.35, lock );
          float gap = smoothstep( 0.2, 0.26, abs( fract( spin * 4.0 ) - 0.5 ) );
          light = line( d - 0.78, 0.055, aa ) * mix( 1.0, gap, lock ) * 1.6;
          vec2 q = abs( vP );
          float cross_ = min( q.x, q.y );
          float along = max( q.x, q.y );
          light += line( cross_, 0.035, aa ) * step( 0.5, along ) * step( along, 1.05 ) * ( 1.0 - lock );
          light += ( 1.0 - smoothstep( 0.09, 0.09 + aa * 2.0, d ) ) * 2.0;
          light += line( d - 1.02, 0.05, aa ) * ( 1.0 - gap ) * lock * 1.6;
          light += inside * 0.10;
        } else if ( style == 5 ) {
          light = inside * pow( clamp( ( d - 0.35 ) / 0.65, 0.0, 1.0 ), 3.0 ) * 0.7;
          light += line( d - ( 1.0 - 0.07 * m ), 0.08 * m, aa * 1.5 ) * 1.5;
        } else if ( style == 6 ) {
          float dots = smoothstep( 0.7, 0.55, abs( fract( turn * floor( 9.0 * vR ) + uTime * 0.4 ) - 0.5 ) * 2.0 );
          light = line( d - ( 1.0 - 0.03 * m ), 0.03 * m, aa ) * dots;
          light += inside * smoothstep( 0.7, 1.0, d ) * 0.07;
        } else if ( style == 7 ) {
          float along = vP.y * 0.5 + 0.5;
          float side = abs( vP.x );
          float aw = fwidth( vP.x );
          float chev = fract( along * vR * 1.3 - uTime * 2.2 + side * 0.45 );
          light = smoothstep( 0.92 - aw, 0.92, side ) * 1.3;
          light += smoothstep( 0.55, 0.6, chev ) * 0.32 + 0.10;
          light += step( along, vK.y ) * 0.25;
          light *= smoothstep( 1.0, 0.94, along );
          cover = 0.25;
        } else if ( style == 8 ) {
          light = pow( max( 0.0, 1.0 - d ), 1.6 ) * 0.55;
          light += line( d - 0.86, 0.05, aa ) * step( 0.3, fract( turn * 3.0 + uTime * 0.25 ) ) * 1.3;
        } else if ( style == 9 ) {
          float seg = step( 0.5, fract( turn * 2.0 + uTime * 0.6 ) );
          light = line( d - 0.92, 0.05, aa ) * seg * 1.5 + pow( max( 0.0, 1.0 - d ), 2.0 ) * 0.35;
        } else if ( style == 11 ) {
          // Panel: un marco que se va llenando desde el centro y, al dar corriente, culebrinas.
          vec2 q = abs( vP );
          float m2 = max( q.x, q.y );
          float fw = fwidth( m2 );
          float inner = 1.0 - smoothstep( 0.9 - fw, 0.9, m2 );
          float frame = inner * smoothstep( 0.8 - fw, 0.8, m2 );
          float fill = inner * ( 1.0 - smoothstep( vK.y * 0.82 - fw, vK.y * 0.82, m2 ) );
          float blink = 0.6 + 0.4 * sin( uTime * ( 10.0 + 16.0 * vK.y ) );
          light = ( frame * 1.1 + fill * ( 0.16 + 0.3 * vK.y ) + inner * 0.06 ) * blink;
          float a = sin( vP.x * 3.1 + vColor.r * 7.0 + uTime * 21.0 + sin( vP.y * 5.0 - uTime * 17.0 ) * 1.6 ) + sin( vP.y * 3.7 - uTime * 24.0 + sin( vP.x * 4.0 + uTime * 13.0 ) * 1.5 );
          float web = 1.0 - smoothstep( 0.0, 0.3, abs( a ) );
          light = mix( light, inner * ( 0.5 + web * 1.9 ) + frame * 0.8, vK.z );
          col = mix( col, mix( col, vec3( 1.0 ), 0.5 * web ), vK.z );
          cover = inner * 0.22;
        } else if ( style == 12 ) {
          // Foco: un charco de luz con el borde marcado y una mira que se va cerrando.
          light = inside * ( 0.2 + 0.16 * smoothstep( 1.0, 0.0, d ) );
          light += line( d - ( 1.0 - 0.04 * m ), 0.04 * m, aa ) * 1.3;
          float seg = smoothstep( 0.3, 0.34, abs( fract( turn * 4.0 + uTime * 0.12 ) - 0.5 ) );
          float shut = 1.0 - 0.72 * vK.y;
          light += line( d - shut * 0.86, 0.045 * m, aa ) * seg * ( 0.5 + 1.1 * vK.y ) * inside;
          light += inside * step( d, vK.y ) * 0.2 * vK.y;
          cover = inside * 0.1;
        } else {
          // Punta de flecha hacia delante, con un eco más tenue detrás.
          float tip = vP.y + abs( vP.x ) * 0.95;
          float edge = 1.0 - smoothstep( 0.86, 0.94, abs( vP.x ) );
          light = ( 1.0 - smoothstep( 0.15, 0.15 + aa * 2.0, abs( tip - 0.66 ) ) ) * edge * 1.25;
          light += ( 1.0 - smoothstep( 0.1, 0.1 + aa * 2.0, abs( tip - 0.12 ) ) ) * edge * 0.45;
          light += pow( max( 0.0, 1.0 - d ), 2.0 ) * 0.22;
        }
        gl_FragColor = vec4( col * light * vColor.a, cover * vColor.a );
      }`,
    ), 3);
  }

  /** Marca circular en el suelo. El borde exterior cae exactamente en `radius`. */
  ring(style: Mark, x: number, z: number, radius: number, color: RGB, alpha: number, progress = 1, extra = 0, y = 0.035): void {
    this.push(style, x, y, z, radius, color, alpha, progress, extra, 0, 1, 0);
  }

  /** Carril desde (x, z) en la dirección `heading`. */
  lane(x: number, z: number, heading: number, length: number, halfWidth: number, color: RGB, alpha: number, progress: number): void {
    const s = Math.sin(heading);
    const c = Math.cos(heading);
    const h = length / 2;
    this.push(Mark.Lane, x + s * h, 0.035, z + c * h, h, color, alpha, progress, 0, s, c, halfWidth);
  }

  /** Dibujo orientado (flechas) centrado en (x, z), que apunta hacia `heading`. */
  arrow(style: Mark, x: number, z: number, heading: number, halfLength: number, halfWidth: number, color: RGB, alpha: number): void {
    this.push(style, x, 0.03, z, halfLength, color, alpha, 1, 0, Math.sin(heading), Math.cos(heading), halfWidth);
  }

  /** Panel de una celda centrado en (x, z). */
  tile(x: number, z: number, color: RGB, alpha: number, progress: number, live: number): void {
    this.push(Mark.Tile, x, 0.028, z, CELL / 2, color, alpha, progress, live, 0, 1, CELL / 2);
  }

  private push(
    style: Mark, x: number, y: number, z: number, radius: number, color: RGB, alpha: number,
    progress: number, extra: number, sin: number, cos: number, halfWidth: number,
  ): void {
    const o = this.slot();
    if (o < 0) return;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius;
    d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = alpha;
    d[o + 8] = style; d[o + 9] = progress; d[o + 10] = extra; d[o + 11] = 0;
    d[o + 12] = sin; d[o + 13] = cos; d[o + 14] = halfWidth;
  }
}

/** Color lineal listo para shaders. */
export type RGB = readonly [number, number, number];

// ----------------------------------------------------------------------- rayos

export const enum Beam {
  Laser = 0,
  Bolt = 1,
  Warning = 2,
  /** Haz de un foco: se abre desde un punto hasta `width`. */
  Cone = 3,
  /** Muro de luz en pie: `width` es la mitad de su altura. */
  Wall = 4,
}

export class Beams extends Batch {
  constructor() {
    super(quad(0), 256, [['iA', 4], ['iB', 4], ['iC', 4]], premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
      varying vec2 vP; varying vec4 vColor; varying float vLen; varying float vStyle;
      void main() {
        vec3 dir = iB.xyz - iA.xyz;
        vec3 p = iA.xyz + dir * position.y;
        float style = floor( iC.w );
        vec3 side = style == 4.0 ? vec3( 0.0, 1.0, 0.0 ) : normalize( cross( dir, cameraPosition - p ) );
        p += side * ( position.x * iA.w * ( style == 3.0 ? mix( 0.1, 1.0, position.y ) : 1.0 ) );
        vP = position.xy; vLen = length( dir );
        vColor = vec4( iC.rgb, iB.w * mix( fract( iC.w ) / 0.9, 1.0, position.y ) ); vStyle = style;
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
      /* glsl */ `
      uniform float uTime;
      varying vec2 vP; varying vec4 vColor; varying float vLen; varying float vStyle;
      void main() {
        float x = abs( vP.x );
        float along = vP.y * vLen;
        float core = exp( -x * x * 26.0 );
        float halo = pow( max( 0.0, 1.0 - x ), 2.5 ) * 0.4;
        float a = vColor.a;
        vec3 hot = mix( vColor.rgb, vec3( 1.0 ), 0.55 );
        if ( vStyle < 0.5 ) {
          a *= 0.86 + 0.14 * sin( along * 9.0 - uTime * 26.0 );
          a *= smoothstep( 0.0, 0.03, vP.y );
        } else if ( vStyle < 1.5 ) {
          a *= vP.y * vP.y;
        } else if ( vStyle > 3.5 ) {
          // Filo arriba, brasas abajo y unas líneas que corren por dentro.
          float h = vP.x * 0.5 + 0.5;
          float rim = exp( -pow( ( h - 0.93 ) * 17.0, 2.0 ) ) * 2.1;
          float body = 0.3 + 0.3 * ( 1.0 - h ) + 0.2 * step( 0.55, fract( h * 5.0 - uTime * 0.9 ) ) + 0.16 * sin( along * 5.0 + uTime * 14.0 );
          gl_FragColor = vec4( ( mix( vColor.rgb, hot, 0.4 ) * rim + vColor.rgb * body * 1.5 ) * a * step( h, 0.985 ), 0.3 * a );
          return;
        } else if ( vStyle > 2.5 ) {
          float fan = smoothstep( 1.0, 0.45, x );
          gl_FragColor = vec4( vColor.rgb * fan * a * mix( 1.0, 0.34, vP.y ) * ( 0.9 + 0.1 * sin( along * 2.0 - uTime * 3.0 ) ), 0.0 );
          return;
        } else {
          a *= 0.35 + 0.65 * smoothstep( 0.35, 0.5, abs( fract( along * 1.4 - uTime * 3.5 ) - 0.5 ) * 2.0 );
        }
        gl_FragColor = vec4( ( hot * core * 1.6 + vColor.rgb * halo ) * a, 0.0 );
      }`,
    ), 6);
  }

  /** `tail` = opacidad en el arranque respecto a la del final. */
  line(
    style: Beam, ax: number, ay: number, az: number, bx: number, by: number, bz: number,
    width: number, color: RGB, alpha: number, tail = 1,
  ): void {
    const o = this.slot();
    if (o < 0) return;
    const d = this.data;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = width;
    d[o + 4] = bx; d[o + 5] = by; d[o + 6] = bz; d[o + 7] = alpha;
    d[o + 8] = color[0]; d[o + 9] = color[1]; d[o + 10] = color[2]; d[o + 11] = style + 0.9 * Math.min(1, tail);
  }
}

// --------------------------------------------------------------------- brillos

export class Glows extends Batch {
  constructor() {
    super(quad(-1), 384, [['iA', 4], ['iB', 4]], premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB;
      varying vec2 vP; varying vec4 vColor;
      void main() {
        vP = position.xy; vColor = iB;
        vec4 mv = viewMatrix * vec4( iA.xyz, 1.0 );
        mv.xy += position.xy * iA.w;
        mv.z += iA.w * 0.6;
        gl_Position = projectionMatrix * mv;
      }`,
      /* glsl */ `
      varying vec2 vP; varying vec4 vColor;
      void main() {
        float d = length( vP );
        float f = max( 0.0, 1.0 - d );
        gl_FragColor = vec4( vColor.rgb * ( f * f * f + exp( -d * d * 34.0 ) * 0.8 ) * vColor.a, 0.0 );
      }`,
    ), 7);
  }

  add(x: number, y: number, z: number, size: number, color: RGB, alpha: number): void {
    const o = this.slot();
    if (o < 0) return;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size;
    d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = alpha;
  }
}

// -------------------------------------------------------------- barras de vida

export class Bars extends Batch {
  constructor() {
    super(quad(-1), 24, [['iA', 4], ['iB', 4], ['iC', 3]], premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB; attribute vec3 iC;
      varying vec2 vP; varying vec4 vK; varying vec3 vColor; varying float vW;
      void main() {
        vP = position.xy; vK = iB; vColor = iC; vW = iA.w;
        vec4 mv = viewMatrix * vec4( iA.xyz, 1.0 );
        mv.xy += position.xy * vec2( iA.w, 0.085 );
        mv.z += 1.2;
        gl_Position = projectionMatrix * mv;
      }`,
      /* glsl */ `
      varying vec2 vP; varying vec4 vK; varying vec3 vColor; varying float vW;
      void main() {
        float x = vP.x * 0.5 + 0.5;
        float bx = 0.03 / vW;
        float in_ = step( bx, 1.0 - abs( vP.x ) ) * step( abs( vP.y ), 0.62 );
        vec3 c = vec3( 0.004 );
        c = mix( c, vec3( 1.6 ), in_ * step( x, vK.y ) );
        c = mix( c, vColor * 1.5, in_ * step( x, vK.x ) );
        gl_FragColor = vec4( c, 1.0 ) * ( mix( 0.72, 1.0, in_ ) * vK.z );
      }`,
    ), 9);
  }

  add(x: number, y: number, z: number, halfWidth: number, frac: number, lag: number, color: RGB, alpha: number): void {
    const o = this.slot();
    if (o < 0) return;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = halfWidth;
    d[o + 4] = frac; d[o + 5] = lag; d[o + 6] = alpha; d[o + 7] = 0;
    d[o + 8] = color[0]; d[o + 9] = color[1]; d[o + 10] = color[2];
  }
}

// ----------------------------------------------- sombras de contacto y quemaduras

export class Stains extends Batch {
  constructor(noise: Texture) {
    super(quad(-1), 128, [['iA', 4], ['iB', 4]], premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB;
      varying vec2 vP; varying vec4 vK;
      void main() {
        vP = position.xy; vK = iB;
        gl_Position = projectionMatrix * viewMatrix * vec4( iA.x + vP.x * iA.w, iA.y, iA.z + vP.y * iA.w, 1.0 );
      }`,
      /* glsl */ `
      uniform sampler2D uNoise;
      varying vec2 vP; varying vec4 vK;
      void main() {
        float d = length( vP );
        if ( vK.y < 0.5 ) {
          gl_FragColor = vec4( 0.0, 0.0, 0.0, vK.x * smoothstep( 1.0, 0.2, d ) );
          return;
        }
        vec2 uv = vP * 0.42 + vK.w;
        float n = texture2D( uNoise, uv ).r;
        float edge = smoothstep( 1.0, 0.25, d + ( n - 0.5 ) * 0.85 );
        float ember = smoothstep( 0.48, 0.86, texture2D( uNoise, uv * 2.3 ).g ) * edge * edge * vK.z;
        gl_FragColor = vec4( vec3( 1.0, 0.22, 0.03 ) * ember * 1.5, edge * vK.x );
      }`,
      { uNoise: { value: noise } },
    ), 1);
  }

  shadow(x: number, z: number, radius: number, alpha: number, y = 0.018): void {
    this.push(x, y, z, radius, alpha, 0, 0, 0);
  }

  scorch(x: number, z: number, radius: number, alpha: number, heat: number, seed: number): void {
    this.push(x, 0.012, z, radius, alpha, 1, heat, seed);
  }

  private push(x: number, y: number, z: number, r: number, alpha: number, kind: number, heat: number, seed: number): void {
    const o = this.slot();
    if (o < 0) return;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r;
    d[o + 4] = alpha; d[o + 5] = kind; d[o + 6] = heat; d[o + 7] = seed;
  }
}

// --------------------------------------------------------- cúpulas de onda (3D)

export class Domes extends Batch {
  constructor(noise: Texture) {
    super(new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), 24, [['iA', 4], ['iB', 4], ['iC', 2]], premultiplied(
      /* glsl */ `
      attribute vec4 iA; attribute vec4 iB; attribute vec2 iC;
      varying vec3 vN; varying vec3 vV; varying vec4 vColor; varying vec3 vO; varying vec2 vK;
      void main() {
        vec3 w = iA.xyz + position * iA.w;
        vN = normal; vO = position; vV = cameraPosition - w; vColor = iB; vK = iC;
        gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
      }`,
      /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime;
      varying vec3 vN; varying vec3 vV; varying vec4 vColor; varying vec3 vO; varying vec2 vK;
      void main() {
        float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
        float n = texture2D( uNoise, vO.xz * 0.5 + vK.y + uTime * 0.15 ).r;
        float rim = f * f * ( 1.4 + n );
        float fill = smoothstep( 0.45, 0.75, n ) * vK.x;
        gl_FragColor = vec4( vColor.rgb * ( rim * f * 1.5 + fill ) * vColor.a, 0.0 );
      }`,
      { uNoise: { value: noise } },
      FrontSide,
    ), 5);
  }

  add(x: number, y: number, z: number, radius: number, color: RGB, alpha: number, fill = 0, seed = 0): void {
    const o = this.slot();
    if (o < 0) return;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius;
    d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = alpha;
    d[o + 8] = fill; d[o + 9] = seed;
  }
}
