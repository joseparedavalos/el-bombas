import { BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2 } from 'three';
import type { DataTexture, IUniform, ShaderMaterial } from 'three';
import { seeded } from '../../game/math';
import { fxTime, premultiplied } from '../batches';
import type { Stage } from '../Stage';
import { MASK_GLSL } from './wet';

/** Gotas en el aire y salpicaduras en el suelo, con mucha lluvia. */
const DROPS = 620;
const SPLASHES = 260;

/**
 * Lluvia: un solo lote. Las gotas viven en una caja que acompaña a la cámara y
 * se repite; las salpicaduras saltan de un sitio a otro, solo donde hay suelo.
 */
export class Rain {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly focus: IUniform<Vector2> = { value: new Vector2() };
  private readonly amount: IUniform<number>;

  constructor(private readonly stage: Stage, mask: DataTexture) {
    this.amount = stage.rain;
    const rnd = seeded(31);
    const seed = new Float32Array((DROPS + SPLASHES) * 4);
    const kind = new Float32Array(DROPS + SPLASHES);
    for (let i = 0; i < kind.length; i++) {
      // La última componente reparte cuántas caen según lo que llueva.
      const n = i < DROPS ? i / DROPS : (i - DROPS) / SPLASHES;
      seed.set([rnd(), rnd(), rnd(), n], i * 4);
      kind[i] = i < DROPS ? 0 : 1;
    }
    const quad = new BufferGeometry();
    quad.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, -1, 1, 0, 1, 1, 0, 1, 0, 0], 3));
    const g = new InstancedBufferGeometry();
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('iSeed', new InstancedBufferAttribute(seed, 4));
    g.setAttribute('iKind', new InstancedBufferAttribute(kind, 1));
    g.instanceCount = kind.length;

    const mat = premultiplied(
      /* glsl */ `
      attribute vec4 iSeed; attribute float iKind;
      uniform float uTime; uniform float uRain; uniform vec2 uFocus;
      varying vec2 vP; varying vec2 vK;
      ${MASK_GLSL}
      const vec3 BOX = vec3( 36.0, 17.0, 32.0 );
      vec2 hash2( vec2 p ) { vec3 q = fract( p.xyx * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
      void main() {
        vP = vec2( position.x, position.y );
        vec3 w;
        float on = step( iSeed.w, uRain );
        if ( iKind < 0.5 ) {
          vec3 fall = vec3( -2.4, -23.0, 0.9 ) * ( 0.85 + 0.3 * iSeed.x );
          vec3 low = vec3( uFocus.x - 18.0, -1.5, uFocus.y - 20.0 );
          vec3 p = mod( iSeed.xyz * BOX + fall * uTime - low, BOX ) + low;
          vec3 side = normalize( cross( fall, cameraPosition - p ) );
          // Las gotas que casi rozan la cámara serían rayas enormes: fuera.
          on *= step( 7.0, distance( cameraPosition, p ) );
          w = p - normalize( fall ) * position.y * ( 0.55 + 0.6 * iSeed.y ) + side * position.x * 0.0135;
          vK = vec2( 0.0, smoothstep( -1.5, 0.5, p.y ) * smoothstep( 15.5, 12.0, p.y ) );
        } else {
          float t = uTime * ( 2.1 + iSeed.x ) + iSeed.z * 17.0;
          vec2 p = uFocus + ( hash2( iSeed.xy * 91.0 + floor( t ) * 1.618 ) - vec2( 0.5, 0.64 ) ) * vec2( 31.0, 27.0 );
          on *= step( 0.5, textureLod( tMask, ebCells( p ), 0.0 ).g );
          float r = mix( 0.03, 0.15, fract( t ) );
          w = vec3( p.x + position.x * r, 0.035, p.y + ( position.y * 2.0 - 1.0 ) * r );
          vP.y = position.y * 2.0 - 1.0;
          vK = vec2( 1.0, 1.0 - fract( t ) );
        }
        gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ) * on;
      }`,
      /* glsl */ `
      uniform vec3 uGlow;
      varying vec2 vP; varying vec2 vK;
      void main() {
        float a;
        if ( vK.x < 0.5 ) a = ( 1.0 - vP.x * vP.x ) * smoothstep( 1.0, 0.1, vP.y ) * 0.34;
        else a = ( 1.0 - smoothstep( 0.0, 0.26, abs( length( vP ) - 0.74 ) ) ) * 0.42;
        gl_FragColor = vec4( ( vec3( 0.62, 0.76, 1.0 ) + uGlow * 0.5 ) * a * vK.y, 0.0 );
      }`,
      { uTime: fxTime, uRain: stage.rain, uFocus: this.focus, tMask: { value: mask }, uGlow: { value: stage.cityGlow } },
    );
    this.mesh = new Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 6;
  }

  update(): void {
    this.mesh.visible = this.amount.value > 0.02;
    this.focus.value.set(this.stage.rig.focus.x, this.stage.rig.focus.z);
  }
}
