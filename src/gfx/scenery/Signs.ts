import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import type { IUniform } from 'three';
import { CELL } from '../../game/config';
import type { Level, Prop } from '../../game/level';
import { lerp, TAU } from '../../game/math';
import { premultiplied } from '../batches';
import type { RGB } from '../batches';
import { rgb } from '../color';
import { bombGlyph } from '../textures';
import { Atlas } from './atlas';
import { addKana, isKana } from './kana';
import { tube } from './slumProps';
import type { Mouth } from './structure';
import { towerOf } from './tower';

export const enum Look {
  /** Tubo de neón sobre panel oscuro. */
  Neon = 0,
  /** Holograma con líneas de barrido. */
  Holo = 1,
  /** Barrera de un puente que todavía no existe. */
  Gate = 2,
  /** Reflejo de un letrero en el asfalto mojado. */
  Wet = 3,
  /** Pantalla gigante con un anuncio en marcha. */
  Screen = 4,
}

const NEON = [0xff3fc8, 0x2fe6ff, 0xffb02e, 0x9a6bff, 0x46ffa0, 0xff5a4a] as const;
const TEXTS = [
  'RAMEN 24H', 'HOTEL NOVA', 'BOMBAS', 'CIBERCLÍNICA', 'ARCADE', 'BAR ÓXIDO', 'KARAOKE', 'TALLER 9', 'FARMACIA', 'CHATARRA', 'CAFÉ CROMO', 'IMPLANTES',
] as const;

/** Lo que se lee en Barrio Cero: rótulos de local, letreros verticales y nombres de puesto. */
const SHOPS = ['IMPLANTES', 'ラーメン', 'HOTEL CÁPSULA', 'カラオケ', 'EMPEÑOS', 'ロボ', 'OJOS NUEVOS', 'バー'] as const;
const BANNERS = ['|ラーメン', '|ホテル', '|カラオケ', '|ネオン', '|サケ', '|クラブ'] as const;
const STALLS = ['ラーメン', 'FIDEOS', '酒', 'CHIPS', 'サケ', 'BROCHETAS', '火'] as const;
const SCREENS = ['logo', 'ボンバス', 'デンキ'] as const;

/** Dibujos que no son un simple texto. */
const GLYPHS: Record<string, (a: Atlas) => void> = {
  logo: (a) => a.add('logo', 760, 210, (g, w, h) => {
    bombGlyph(g, h * 0.5, h * 0.54, h * 0.4);
    g.font = '900 120px "Arial Black", "Roboto", system-ui, sans-serif';
    g.textBaseline = 'middle';
    const width = g.measureText('EL BOMBAS').width;
    g.translate(h * 1.06, h * 0.53);
    g.scale((w - h * 1.1) / width, 1.12);
    g.fillText('EL BOMBAS', 0, 0);
  }),
  ojo: (a) => a.add('ojo', 170, 170, (g, s) => {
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
  }),
};

const drawAtlas = (keys: Iterable<string>): Atlas => {
  const a = new Atlas(1024);
  for (const key of new Set(keys)) {
    const glyph = GLYPHS[key];
    if (glyph) glyph(a);
    else if (isKana(key)) addKana(a, key);
    else a.text(key, Math.min(380, 60 + key.length * 36), 84, key);
  }
  a.add('solido', 16, 16, (g, s) => g.fillRect(0, 0, s, s));
  return a;
};

export interface Sign {
  /** Un dibujo de `GLYPHS`, o el texto tal cual. */
  key: string;
  x: number;
  y: number;
  z: number;
  w: number;
  /** Inclinación hacia atrás, para leerse desde arriba. */
  tilt?: number;
  color: number;
  gain?: number;
  look?: Look.Neon | Look.Holo | Look.Screen;
  /** Alto fijo, para pantallas; sin él, el que pida el dibujo. */
  h?: number;
}

/** Letreros de neón, hologramas y barreras de los puentes: una sola malla. */
export class Signs {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** 0 = barrera cerrada, 1 = puente abierto. */
  readonly gates: IUniform<number[]>;
  /** Corriente: 1 = encendidos, 0 = apagón. */
  readonly power: IUniform<number> = { value: 1 };

  private readonly position: number[] = [];
  private readonly uv: number[] = [];
  private readonly local: number[] = [];
  private readonly color: number[] = [];
  private readonly look: number[] = [];
  private readonly index: number[] = [];
  private readonly atlas: Atlas;

  constructor(level: Level, plan: readonly Sign[], anisotropy: number, time: IUniform<number>, mouths: readonly Mouth[]) {
    const shops = level.props.some((p) => p.kind === 'edificio');
    const slums = level.props.some((p) => p.kind === 'local');
    this.atlas = drawAtlas([
      ...plan.map((s) => s.key), ...(shops ? [...TEXTS, 'ojo'] : []), ...(slums ? [...SHOPS, ...BANNERS, ...STALLS, ...SCREENS] : []),
    ]);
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
    if (slums) this.slums(level);
    for (const o of plan) this.sign(o);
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
      uniform sampler2D tAtlas; uniform float uTime; uniform float uPower; uniform float fogNear; uniform float fogFar;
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
        } else if ( vLook.x > 3.5 ) {
          // Anuncio: dos colores que se persiguen, un sol a rayas, el rótulo encima y un salto de imagen cada poco.
          float cut = step( 0.94, hash( floor( uTime * 3.0 ) + seed ) );
          vec2 p = vLocal + vec2( cut * ( hash( floor( vLocal.y * 9.0 ) + floor( uTime * 20.0 ) ) - 0.5 ) * 0.16, 0.0 );
          vec3 other = vColor.gbr * 0.8 + vec3( 0.12, 0.0, 0.2 );
          vec3 back = mix( vColor, other, smoothstep( 0.1, 0.9, p.y + 0.16 * sin( p.x * 5.0 + uTime * 0.9 ) ) ) * 0.42;
          vec2 s = vec2( ( p.x - 0.5 - 0.24 * sin( uTime * 0.21 + seed ) ) * vLook.z, p.y - 0.62 );
          float sun = 1.0 - smoothstep( 0.4, 0.42, length( s ) );
          sun *= step( 0.34, fract( p.y * 11.0 - uTime * 0.3 ) + step( p.y, 0.5 ) );
          back = mix( back, vec3( 1.25, 0.72, 0.28 ) * 0.9, sun * 0.8 );
          back *= 0.72 + 0.28 * step( 0.5, fract( ( p.x * vLook.z + p.y ) * 3.0 - uTime * 0.5 ) );
          float ink = texture2D( tAtlas, vUv ).r;
          float soft = texture2D( tAtlas, vUv, 3.0 ).r;
          light = back * ( 1.0 - 0.75 * soft ) + vec3( 1.35 ) * ink;
          light *= 0.74 + 0.26 * step( 0.35, fract( vLocal.y * 34.0 ) );
          light *= 1.0 - smoothstep( 0.0, 0.015, 0.012 - min( e.x, e.y ) );
          cover = 1.0;
        } else {
          float soft = texture2D( tAtlas, vUv, 2.6 ).r * 0.6 + texture2D( tAtlas, vUv, 4.2 ).r * 0.7;
          light = vColor * soft * flick * pow( 1.0 - vLocal.y, 1.3 ) * smoothstep( 0.0, 0.06, vLocal.y ) * 0.5;
          light += vColor * 0.10 * pow( 1.0 - vLocal.y, 2.0 ) * smoothstep( 0.0, 0.2, e.x );
        }
        float clear_ = 1.0 - smoothstep( fogNear, fogFar, vFogDepth );
        gl_FragColor = vec4( light * ( clear_ * uPower ), cover * clear_ );
      }`,
      { ...UniformsUtils.clone(UniformsLib.fog), tAtlas: { value: this.atlas.texture(anisotropy) }, uGate: this.gates, uTime: time, uPower: this.power },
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

  private sign({ key, x, y, z, w, tilt = 0, color, gain = 1, look = Look.Neon, h: tall }: Sign): void {
    const c = this.atlas.get(key);
    const h = (tall ?? w / c.aspect) / 2;
    const dy = Math.cos(tilt) * h;
    const dz = Math.sin(tilt) * h;
    const v = w / 2;
    let uv: [number, number, number, number] = [c.u0, c.v0, c.u1, c.v1];
    if (tall !== undefined) {
      // El dibujo ocupa el centro de la pantalla: fuera de él se lee el borde negro del atlas.
      const fit = Math.min((w * 0.8) / c.aspect, tall * 0.56);
      const [mu, mv] = [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2];
      const [ku, kv] = [((c.u1 - c.u0) / 2) * (w / (fit * c.aspect)), ((c.v1 - c.v0) / 2) * (tall / fit)];
      uv = [mu - ku, mv - kv, mu + ku, mv + kv];
    }
    this.quad([[x - v, y + dy, z - dz], [x - v, y - dy, z + dz], [x + v, y - dy, z + dz], [x + v, y + dy, z - dz]],
      uv, rgb(color, gain), [look, this.position.length * 0.37, w / (h * 2)]);
  }

  /** Rótulos de Barrio Cero: cada local lleva el suyo, otro de pie en una esquina y a veces un holograma en el tejado. */
  private slums(level: Level): void {
    let [shops, stalls, screens] = [0, 0, 0];
    const front = (p: Prop): number => p.z + (p.d * CELL) / 2;
    for (const p of level.props) {
      const w = p.w * CELL;
      if (p.kind === 'local') {
        const n = shops++;
        const { h, d, z } = towerOf(p, level);
        const f = p.z + z + d / 2;
        const side = n % 2 ? 1 : -1;
        const key = SHOPS[n % SHOPS.length]!;
        const size = Math.min(w * 0.56, isKana(key) ? 3.6 : 4.6);
        this.sign({ key, x: p.x - side * w * 0.16, y: 3.35, z: f + 0.98, w: size, tilt: 0.5, color: tube(p.seed + 1), gain: 1.55 });
        this.sign({ key: BANNERS[n % BANNERS.length]!, x: p.x + side * (w / 2 - 0.62), y: Math.min(h - 0.6, 4.3), z: f + 1.02, w: 0.96, tilt: 0.34, color: tube(p.seed + 3), gain: 1.7 });
        if (n % 2 === 0) this.sign({ key: SHOPS[(n + 3) % SHOPS.length]!, x: p.x + side * w * 0.1, y: h + 0.9, z: f - 0.3, w: 3.4, tilt: 0.6, color: tube(p.seed + 4), gain: 1.3, look: Look.Holo });
      } else if (p.kind === 'puesto') {
        const key = STALLS[stalls++ % STALLS.length]!;
        const c = this.atlas.get(key);
        this.sign({ key, x: p.x, y: 2.5, z: front(p) - 0.14, w: Math.min(3.2, 0.66 * c.aspect), tilt: 0.6, color: tube(p.seed), gain: 1.6 });
      } else if (p.kind === 'valla') {
        const wide = w - 0.34;
        this.sign({ key: SCREENS[screens++ % SCREENS.length]!, x: p.x, y: 1.9, z: p.z - 0.02, w: wide, h: 1.84, tilt: 0.42, color: tube(p.seed), gain: 1.1, look: Look.Screen });
      }
    }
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
