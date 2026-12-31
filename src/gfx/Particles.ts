import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import type { InstancedInterleavedBuffer, Texture } from 'three';
import { fxTime, interleavedInstances, premultiplied } from './batches';
import type { RGB } from './batches';

export const enum Puff {
  /** Bola de luz suave (aditiva). */
  Glow = 0,
  /** Chispa alargada en la dirección de su velocidad (aditiva). */
  Spark = 1,
  /** Llamarada: nace incandescente y se apaga en humo. */
  Fire = 2,
  /** Humo opaco (alfa). */
  Smoke = 3,
  /** Cuadrado holográfico (teletransportes y power-ups). */
  Bit = 4,
}

export interface ParticleSpec {
  kind: Puff;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  size: number;
  /** Tamaño al morir. */
  sizeEnd: number;
  color: RGB;
  colorEnd: RGB;
  drag?: number;
  gravity?: number;
  delay?: number;
}

const STRIDE = 20;

/**
 * Partículas simuladas en GPU. La CPU solo escribe al nacer; el vertex shader
 * integra trayectoria, arrastre y gravedad a partir de la edad. El búfer es
 * circular: si se llena, las nuevas sustituyen a las más antiguas.
 */
export class Particles {
  readonly mesh: Mesh;
  private readonly data: Float32Array;
  private readonly buffer: InstancedInterleavedBuffer;
  private head = 0;
  private dirtyFrom = -1;
  private dirtyCount = 0;

  constructor(private readonly capacity: number, noise: Texture) {
    const base = new BufferGeometry();
    base.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    base.setIndex([0, 1, 2, 0, 2, 3]);
    const i = interleavedInstances(base, capacity, [
      ['iPos', 4], ['iVel', 4], ['iColA', 4], ['iColB', 4], ['iMisc', 4],
    ]);
    this.data = i.data;
    this.buffer = i.buffer;
    // Todas "muertas" hasta que alguien las lance.
    for (let k = 0; k < capacity; k++) this.data[k * STRIDE + 3] = -1e6;
    i.geometry.instanceCount = capacity;

    this.mesh = new Mesh(i.geometry, premultiplied(
      /* glsl */ `
      attribute vec4 iPos;   // origen, nacimiento
      attribute vec4 iVel;   // velocidad, vida
      attribute vec4 iColA;  // color inicial, tamaño inicial
      attribute vec4 iColB;  // color final, tamaño final
      attribute vec4 iMisc;  // tipo, arrastre, gravedad, semilla
      uniform float uTime;
      varying vec2 vP; varying vec3 vCol; varying float vT; varying float vKind; varying float vSeed;
      void main() {
        float age = uTime - iPos.w;
        float t = age / iVel.w;
        if ( t < 0.0 || t >= 1.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
        float k = max( iMisc.y, 0.001 );
        float e = exp( -k * age );
        vec3 p = iPos.xyz + iVel.xyz * ( 1.0 - e ) / k;
        p.y -= 0.5 * iMisc.z * age * age;
        float size = mix( iColA.w, iColB.w, 1.0 - ( 1.0 - t ) * ( 1.0 - t ) );
        p.y = max( p.y, 0.04 );
        vP = position.xy; vT = t; vKind = iMisc.x; vSeed = iMisc.w;
        vCol = mix( iColA.rgb, iColB.rgb, t );
        vec4 mv = viewMatrix * vec4( p, 1.0 );
        if ( iMisc.x > 0.5 && iMisc.x < 1.5 ) {
          vec3 vel = iVel.xyz * e; vel.y -= iMisc.z * age;
          vec3 v = ( viewMatrix * vec4( vel, 0.0 ) ).xyz;
          float sp = length( v.xy );
          vec2 dir = sp > 0.001 ? v.xy / sp : vec2( 0.0, 1.0 );
          float stretch = size * ( 1.0 + min( sp * 0.42, 9.0 ) );
          mv.xy += dir * position.y * stretch + vec2( -dir.y, dir.x ) * position.x * size;
        } else {
          float a = iMisc.w * 6.2831 + ( iMisc.x > 3.5 ? 0.0 : ( iMisc.w - 0.5 ) * age * 2.4 );
          if ( iMisc.x > 3.5 ) a = 0.0;
          float c = cos( a ), s = sin( a );
          mv.xy += mat2( c, s, -s, c ) * position.xy * size;
          mv.z += size * 0.35;
        }
        gl_Position = projectionMatrix * mv;
      }`,
      /* glsl */ `
      uniform sampler2D uNoise;
      varying vec2 vP; varying vec3 vCol; varying float vT; varying float vKind; varying float vSeed;
      void main() {
        float d = length( vP );
        float fade = 1.0 - vT;
        if ( vKind < 0.5 ) {
          float f = max( 0.0, 1.0 - d );
          gl_FragColor = vec4( vCol * f * f * fade, 0.0 );
        } else if ( vKind < 1.5 ) {
          float f = max( 0.0, 1.0 - abs( vP.x ) ) * smoothstep( 1.0, 0.2, abs( vP.y ) );
          gl_FragColor = vec4( vCol * f * fade * 1.6, 0.0 );
        } else if ( vKind < 3.5 ) {
          float n = texture2D( uNoise, vP * 0.27 + vSeed * 7.0 + vT * 0.12 ).r;
          float body = smoothstep( 1.0, 0.35, d + ( n - 0.5 ) * 0.9 );
          float gone = smoothstep( vT * 1.25 - 0.3, vT * 1.25 + 0.12, n + 0.08 );
          float a = body * gone;
          if ( a < 0.004 ) discard;
          if ( vKind < 2.5 ) {
            float heat = clamp( ( 1.0 - vT * 1.5 ) + ( n - 0.5 ) * 0.95, 0.0, 1.0 );
            vec3 fire = vCol * ( 0.07 + heat * heat * 1.45 ) + vec3( 1.0, 0.7, 0.3 ) * pow( heat, 4.0 ) * 1.05;
            // Casi opaco: muchas llamas juntas no se queman a blanco.
            float cover = a * mix( 0.6 * fade, 0.94, heat );
            gl_FragColor = vec4( fire * cover, cover );
          } else {
            float o = a * fade * 0.55;
            gl_FragColor = vec4( vCol * o, o );
          }
        } else {
          float q = max( abs( vP.x ), abs( vP.y ) );
          gl_FragColor = vec4( vCol * smoothstep( 1.0, 0.8, q ) * fade, 0.0 );
        }
      }`,
      { uNoise: { value: noise } },
    ));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  emit(p: ParticleSpec): void {
    const o = this.head * STRIDE;
    const d = this.data;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = fxTime.value + (p.delay ?? 0);
    d[o + 4] = p.vx; d[o + 5] = p.vy; d[o + 6] = p.vz; d[o + 7] = p.life;
    d[o + 8] = p.color[0]; d[o + 9] = p.color[1]; d[o + 10] = p.color[2]; d[o + 11] = p.size;
    d[o + 12] = p.colorEnd[0]; d[o + 13] = p.colorEnd[1]; d[o + 14] = p.colorEnd[2]; d[o + 15] = p.sizeEnd;
    d[o + 16] = p.kind; d[o + 17] = p.drag ?? 0; d[o + 18] = p.gravity ?? 0; d[o + 19] = Math.random();
    if (this.dirtyFrom < 0) this.dirtyFrom = this.head;
    this.dirtyCount++;
    this.head = (this.head + 1) % this.capacity;
  }

  /** Sube a la GPU solo lo que nació desde la última llamada. */
  flush(): void {
    if (this.dirtyFrom < 0) return;
    this.buffer.clearUpdateRanges();
    const n = Math.min(this.dirtyCount, this.capacity);
    const tail = Math.min(n, this.capacity - this.dirtyFrom);
    this.buffer.addUpdateRange(this.dirtyFrom * STRIDE, tail * STRIDE);
    if (n > tail) this.buffer.addUpdateRange(0, (n - tail) * STRIDE);
    this.buffer.needsUpdate = true;
    this.dirtyFrom = -1;
    this.dirtyCount = 0;
  }

  clear(): void {
    for (let k = 0; k < this.capacity; k++) this.data[k * STRIDE + 3] = -1e6;
    this.dirtyFrom = 0;
    this.dirtyCount = this.capacity;
  }
}
