import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import type { IUniform } from 'three';
import { CELL } from '../../game/config';
import type { Level } from '../../game/level';
import { lerp, TAU } from '../../game/math';
import { premultiplied } from '../batches';
import type { RGB } from '../batches';
import { rgb } from '../color';
import { bombGlyph } from '../textures';
import { Atlas } from './atlas';
import { EDGE } from './structure';
import type { Mouth } from './structure';

const enum Look {
  /** Tubo de neón sobre panel oscuro. */
  Neon = 0,
  /** Holograma con líneas de barrido. */
  Holo = 1,
  /** Barrera de un puente que todavía no existe. */
  Gate = 2,
  /** Reflejo de un letrero en el asfalto mojado. */
  Wet = 3,
}

const NEON = [0xff3fc8, 0x2fe6ff, 0xffb02e, 0x9a6bff, 0x46ffa0, 0xff5a4a] as const;
const TEXTS = [
  'RAMEN 24H', 'HOTEL NOVA', 'BOMBAS', 'CIBERCLÍNICA', 'ARCADE', 'BAR ÓXIDO', 'KARAOKE', 'TALLER 9', 'FARMACIA', 'CHATARRA', 'CAFÉ CROMO', 'IMPLANTES',
] as const;

const drawAtlas = (): Atlas => {
  const a = new Atlas(1024, 1024);
  a.add('logo', 760, 210, (g, w, h) => {
    bombGlyph(g, h * 0.5, h * 0.54, h * 0.4);
    g.font = '900 120px "Arial Black", "Roboto", system-ui, sans-serif';
    g.textBaseline = 'middle';
    const width = g.measureText('EL BOMBAS').width;
    g.translate(h * 1.06, h * 0.53);
    g.scale((w - h * 1.1) / width, 1.12);
    g.fillText('EL BOMBAS', 0, 0);
  });
  a.add('ojo', 170, 170, (g, s) => {
    const c = s / 2;
    g.lineWidth = 9;
    g.beginPath();
    g.arc(c, c + s * 0.32, s * 0.58, Math.PI * 1.21, Math.PI * 1.79);
    g.arc(c, c - s * 0.32, s * 0.58, Math.PI * 0.21, Math.PI * 0.79);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(c, c, s * 0.15, 0, TAU);
    g.fill();
  });
  for (const t of TEXTS) a.text(t, 380, 84, t);
  a.text('PISTA 3', 300, 84, 'PISTA 3');
  a.text('CARGA', 240, 84, 'CARGA');
  a.text('VIVERO', 240, 84, 'VIVERO');
  a.text('¡CALIENTE!', 300, 84, '¡CALIENTE!');
  a.add('solido', 16, 16, (g, s) => g.fillRect(0, 0, s, s));
  return a;
};

interface Sign {
  key: string;
  x: number;
  y: number;
  z: number;
  w: number;
  /** Inclinación hacia atrás, para leerse desde arriba. */
  tilt?: number;
  color: number;
  gain?: number;
  look?: Look.Neon | Look.Holo;
}

/** Letreros de neón, hologramas y barreras de los puentes: una sola malla. */
export class Signs {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** 0 = barrera cerrada, 1 = puente abierto. */
  readonly gates: IUniform<number[]>;

  private readonly position: number[] = [];
  private readonly uv: number[] = [];
  private readonly local: number[] = [];
  private readonly color: number[] = [];
  private readonly look: number[] = [];
  private readonly index: number[] = [];
  private readonly atlas = drawAtlas();

  constructor(level: Level, anisotropy: number, time: IUniform<number>, mouths: readonly Mouth[]) {
    this.gates = { value: level.bridges.map(() => 0) };
    let n = 0;
    for (const p of level.props) {
      if (p.kind !== 'edificio') continue;
      const w = p.w * CELL;
      const front = p.z + (p.d * CELL) / 2;
      const color = NEON[(p.seed + 1) % NEON.length]!;
      const key = TEXTS[n % TEXTS.length]!;
      const size = Math.min(w * 0.74, 5.4);
      const side = n % 2 ? 1 : -1;
      this.sign({ key, x: p.x + side * (w - size) * 0.24, y: 3.5, z: front + 0.62, w: size, tilt: 0.55, color, gain: 1.7 });
      this.reflect(key, p.x + side * (w - size) * 0.24, front + 0.55, size, 3.6, color);
      if (w > 5) {
        const second = NEON[(p.seed + 4) % NEON.length]!;
        const k2 = TEXTS[(n + 6) % TEXTS.length]!;
        this.sign({ key: k2, x: p.x - side * w * 0.22, y: 5.7, z: front + 0.5, w: size * 0.62, tilt: 0.45, color: second, gain: 1.4 });
        this.sign({ key: 'ojo', x: p.x + side * w * 0.36, y: 5.8, z: front + 0.5, w: 1.3, tilt: 0.45, color, gain: 1.2, look: Look.Holo });
      }
      n++;
    }
    this.sign({ key: 'logo', x: 9.2, y: 2.75, z: -15.3, w: 8.6, tilt: 0.62, color: 0xffa62e, gain: 1.35, look: Look.Holo });
    this.sign({ key: 'PISTA 3', x: 20.2, y: 6.5, z: -45.4, w: 4.4, tilt: 0.5, color: EDGE.helipuerto, gain: 1.4, look: Look.Holo });
    this.sign({ key: 'CARGA', x: -44, y: 6.2, z: -14.2, w: 4, tilt: 0.55, color: EDGE.muelles, gain: 1.4 });
    this.sign({ key: 'VIVERO', x: -18.6, y: 3.1, z: 31.4, w: 3, tilt: 0.6, color: EDGE.jardin, gain: 1.3 });
    this.sign({ key: '¡CALIENTE!', x: -7.5, y: 2.75, z: -40.2, w: 3.2, tilt: 0.5, color: EDGE.fundicion, gain: 1.3 });
    for (const m of mouths) this.gate(m);

    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLocal', new Float32BufferAttribute(this.local, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.color, 3));
    g.setAttribute('aLook', new Float32BufferAttribute(this.look, 3));
    g.setIndex(this.index);
    const mat = premultiplied(
      /* glsl */ `
      attribute vec2 aLocal; attribute vec3 color; attribute vec3 aLook;
      uniform float uGate[ ${level.bridges.length} ];
      varying vec2 vUv; varying vec2 vLocal; varying vec3 vColor; varying vec3 vLook;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv; vLocal = aLocal; vColor = color; vLook = aLook;
        // Look.Gate: la tercera componente pasa de número de puente a grado de apertura.
        if ( aLook.x > 1.5 && aLook.x < 2.5 ) vLook.z = uGate[ int( aLook.z + 0.5 ) ];
        vec4 mvPosition = viewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
      /* glsl */ `
      uniform sampler2D tAtlas; uniform float uTime; uniform float fogNear; uniform float fogFar;
      varying vec2 vUv; varying vec2 vLocal; varying vec3 vColor; varying vec3 vLook; varying float vFogDepth;
      float hash( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
      void main() {
        vec3 light = vec3( 0.0 );
        float cover = 0.0;
        float seed = vLook.y;
        // Algún tubo falla de vez en cuando.
        float beat = floor( uTime * 11.0 + seed * 7.0 );
        float bad = step( 0.72, hash( seed ) ) * step( 0.86, hash( floor( uTime * 0.7 + seed ) ) );
        float flick = 1.0 - bad * step( 0.45, hash( beat ) ) * 0.85;
        vec2 e = min( vLocal, 1.0 - vLocal );
        if ( vLook.x < 0.5 ) {
          float ink = texture2D( tAtlas, vUv ).r;
          float soft = texture2D( tAtlas, vUv, 3.0 ).r;
          light = vColor * ( ink * 1.5 + soft * 0.35 + 0.02 ) * flick + vec3( ink * ink * 0.4 ) * flick;
          float rim = 1.0 - smoothstep( 0.0, 0.05, e.y );
          light += vColor * rim * 0.9;
          cover = 0.86;
        } else if ( vLook.x < 1.5 ) {
          float slip = step( 0.93, hash( floor( uTime * 5.0 ) + seed ) ) * ( hash( floor( vLocal.y * 14.0 ) + floor( uTime * 24.0 ) ) - 0.5 ) * 0.02;
          float ink = texture2D( tAtlas, vUv + vec2( slip, 0.0 ) ).r;
          float soft = texture2D( tAtlas, vUv, 3.5 ).r;
          float scan = 0.72 + 0.28 * sin( vLocal.y * 90.0 + uTime * 5.0 );
          float bar = exp( -pow( ( fract( vLocal.y + uTime * 0.16 ) - 0.5 ) * 9.0, 2.0 ) );
          float edge = smoothstep( 0.0, 0.08, e.x ) * smoothstep( 0.0, 0.14, e.y );
          light = vColor * ( ink * scan * 1.35 + soft * 0.35 + 0.045 * edge + bar * 0.10 * edge );
          cover = edge * 0.18;
        } else if ( vLook.x < 2.5 ) {
          float open = clamp( vLook.z, 0.0, 1.0 );
          float fade = 1.0 - open;
          vec3 c = mix( vec3( 1.5, 0.1, 0.05 ), vec3( 0.1, 1.3, 1.5 ), smoothstep( 0.0, 0.35, open ) );
          float stripe = smoothstep( 0.42, 0.5, abs( fract( ( vUv.x + vUv.y ) * 1.4 - uTime * 0.35 ) - 0.5 ) * 2.0 );
          float rim = 1.0 - smoothstep( 0.0, 0.07, min( e.x * 4.0, e.y ) );
          light = c * ( stripe * 0.22 + 0.05 + rim * 0.75 ) * fade * ( 0.85 + 0.15 * sin( uTime * 5.0 ) );
          light *= step( vLocal.y, 1.02 - open );
        } else {
          float soft = texture2D( tAtlas, vUv, 2.6 ).r * 0.6 + texture2D( tAtlas, vUv, 4.2 ).r * 0.7;
          light = vColor * soft * flick * pow( 1.0 - vLocal.y, 1.3 ) * smoothstep( 0.0, 0.06, vLocal.y ) * 0.5;
          light += vColor * 0.10 * pow( 1.0 - vLocal.y, 2.0 ) * smoothstep( 0.0, 0.2, e.x );
        }
        float clear_ = 1.0 - smoothstep( fogNear, fogFar, vFogDepth );
        gl_FragColor = vec4( light * clear_, cover * clear_ );
      }`,
      { ...UniformsUtils.clone(UniformsLib.fog), tAtlas: { value: this.atlas.texture(anisotropy) }, uGate: this.gates, uTime: time },
    );
    mat.fog = true;
    this.mesh = new Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2.5;
  }

  private quad(corners: readonly (readonly [number, number, number])[], uv: readonly [number, number, number, number], color: RGB, look: readonly [Look, number, number]): void {
    const base = this.position.length / 3;
    const [u0, v0, u1, v1] = uv;
    corners.forEach((p, i) => {
      const right = i > 1;
      const bottom = i === 1 || i === 2;
      this.position.push(...p);
      this.uv.push(right ? u1 : u0, bottom ? v1 : v0);
      this.local.push(right ? 1 : 0, bottom ? 1 : 0);
      this.color.push(...color);
      this.look.push(...look);
    });
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  private sign({ key, x, y, z, w, tilt = 0, color, gain = 1, look = Look.Neon }: Sign): void {
    const c = this.atlas.get(key);
    const h = w / c.aspect / 2;
    const dy = Math.cos(tilt) * h;
    const dz = Math.sin(tilt) * h;
    const v = w / 2;
    this.quad([[x - v, y + dy, z - dz], [x - v, y - dy, z + dz], [x + v, y - dy, z + dz], [x + v, y + dy, z - dz]],
      [c.u0, c.v0, c.u1, c.v1], rgb(color, gain), [look, this.position.length * 0.37, 0]);
  }

  /** Mancha de color en el suelo, invertida y estirada como en un charco. */
  private reflect(key: string, x: number, z: number, w: number, d: number, color: number): void {
    const c = this.atlas.get(key);
    const v = w * 0.56;
    const pad = (c.u1 - c.u0) * 0.06;
    this.quad([[x - v, 0.014, z], [x - v, 0.014, z + d], [x + v, 0.014, z + d], [x + v, 0.014, z]],
      [c.u0 - pad, c.v1, c.u1 + pad, c.v0], rgb(color), [Look.Wet, this.position.length * 0.37, 0]);
  }

  /** Barrera entre las dos pilonas: valla de luz, tres haces y una banda en el suelo. */
  private gate(m: Mouth): void {
    const [s, c] = [Math.sin(m.heading), Math.cos(m.heading)];
    const half = m.width / 2 - 0.2;
    // Eje a lo largo de la boca del puente, y hacia fuera.
    const p = (a: number, out: number, y: number): [number, number, number] => [m.x + c * a + s * out, y, m.z - s * a + c * out];
    const look = [Look.Gate, m.x + m.z, m.bridge] as const;
    const uv = (h: number): [number, number, number, number] => [0, h, m.width, 0];
    const white: RGB = [1, 1, 1];
    this.quad([p(-half, 0, 1), p(-half, 0, 0.08), p(half, 0, 0.08), p(half, 0, 1)], uv(1), white, look);
    for (let i = 0; i < 3; i++) {
      const y = lerp(0.32, 0.92, i / 2);
      this.quad([p(-half, -0.05, y), p(-half, 0.05, y), p(half, 0.05, y), p(half, -0.05, y)], uv(0.1), white, look);
    }
    this.quad([p(-half, -0.95, 0.016), p(-half, -0.12, 0.016), p(half, -0.12, 0.016), p(half, -0.95, 0.016)], uv(0.8), white, look);
  }
}
