import { BufferGeometry, Float32BufferAttribute, Mesh, MeshLambertMaterial } from 'three';
import type { Texture, WebGLProgramParametersWithUniforms } from 'three';
import { CELL, PAL } from '../../game/config';
import { Tile } from '../../game/level';
import type { Level, Sector, SectorId } from '../../game/level';
import { TAU } from '../../game/math';
import { rgb } from '../color';
import { bombGlyph, hazard, strokeLine } from '../textures';
import { Atlas } from './atlas';
import type { Run } from './edges';
import { EDGE } from './structure';
import type { Mouth } from './structure';

const WHITE = 0xdfe7f0;
const YELLOW = PAL.yellow;
/** Metros que mide de largo el dibujo de las franjas de peligro. */
const HAZARD_LENGTH = 8;

const SHORT: Record<SectorId, string> = {
  plaza: 'PLAZA', neon: 'NEÓN', helipuerto: 'HELIPUERTO', fundicion: 'FUNDICIÓN', muelles: 'MUELLES', jardin: 'JARDÍN',
};

const drawAtlas = ({ sectors }: Level): Atlas => {
  const a = new Atlas(2048, 1024);
  a.add('emblema', 400, 400, (g, s) => {
    const c = s / 2;
    g.lineWidth = s * 0.03;
    g.beginPath();
    g.arc(c, c, s * 0.46, 0, TAU);
    g.stroke();
    g.lineWidth = s * 0.012;
    g.beginPath();
    g.arc(c, c, s * 0.405, 0, TAU);
    g.stroke();
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * TAU;
      const r = i % 9 === 0 ? 0.33 : i % 3 === 0 ? 0.365 : 0.385;
      g.lineWidth = s * (i % 9 === 0 ? 0.03 : 0.012);
      strokeLine(g, c + Math.cos(t) * s * r, c + Math.sin(t) * s * r, c + Math.cos(t) * s * 0.405, c + Math.sin(t) * s * 0.405);
    }
    bombGlyph(g, c - s * 0.02, c + s * 0.02, s * 0.235);
  });
  a.add('flecha', 200, 200, (g, s) => {
    g.beginPath();
    for (const [x, y] of [[0.5, 0.06], [0.94, 0.5], [0.68, 0.5], [0.68, 0.94], [0.32, 0.94], [0.32, 0.5], [0.06, 0.5]] as const) g.lineTo(x * s, y * s);
    g.closePath();
    g.fill();
  });
  a.add('galones', 200, 200, (g, s) => {
    for (let i = 0; i < 3; i++) {
      const y = s * (0.06 + i * 0.3);
      g.beginPath();
      for (const [x, d] of [[0.5, 0], [0.94, 0.3], [0.94, 0.46], [0.5, 0.16], [0.06, 0.46], [0.06, 0.3]] as const) g.lineTo(x * s, y + d * s);
      g.closePath();
      g.globalAlpha = 1 - i * 0.28;
      g.fill();
    }
  });
  a.add('tapa', 128, 128, (g, s) => {
    const c = s / 2;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(c, c, s * 0.44, 0, TAU);
    g.stroke();
    for (let i = -3; i <= 3; i++) {
      const w = Math.sqrt(Math.max(0, 0.36 ** 2 - (i * 0.1) ** 2)) * s;
      strokeLine(g, c - w, c + i * s * 0.1, c + w, c + i * s * 0.1);
    }
  });
  a.add('aviso', 200, 200, (g, s) => {
    g.lineWidth = s * 0.075;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.1);
    g.lineTo(s * 0.93, s * 0.87);
    g.lineTo(s * 0.07, s * 0.87);
    g.closePath();
    g.stroke();
    g.fillRect(s * 0.455, s * 0.36, s * 0.09, s * 0.27);
    g.fillRect(s * 0.455, s * 0.69, s * 0.09, s * 0.085);
  });
  a.add('H', 256, 300, (g, w, h) => {
    g.fillRect(0, 0, w * 0.27, h);
    g.fillRect(w * 0.73, 0, w * 0.27, h);
    g.fillRect(w * 0.2, h * 0.385, w * 0.6, h * 0.23);
  });
  a.add('solido', 16, 16, (g, s) => g.fillRect(0, 0, s, s));
  a.add('peligro', 1024, 48, (g, w, h) => hazard(g, 0, 0, w, h, w / 16, '#fff'));
  for (const s of sectors) a.text(`nombre-${s.id}`, 660, 76, s.name);
  for (const { id } of sectors) a.text(`corto-${id}`, 320, 72, SHORT[id]);
  for (let i = 1; i <= 6; i++) a.text(`n${i}`, 150, 130, `0${i}`);
  a.text('despacio', 320, 90, 'DESPACIO');
  a.text('no-saltar', 420, 56, 'PROHIBIDO SALTAR');
  a.text('caliente', 420, 56, 'METAL FUNDIDO');
  for (const l of 'ABCDEF') a.text(l, 72, 84, l);
  return a;
};

interface Style {
  color?: number;
  alpha?: number;
  /** Pintura luminiscente. */
  glow?: number;
  /** Rumbo hacia el que mira la parte de arriba del dibujo; π = de cara a la cámara. */
  turn?: number;
}

/** Va juntando calcomanías; el orden en que se añaden es el de pintado. */
class Painter {
  private readonly position: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly fx: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly atlas: Atlas) {}

  /** Dibujo centrado en (x, z). Sin fondo `d`, conserva sus proporciones. */
  put(key: string, x: number, z: number, w: number, d?: number, style: Style = {}): void {
    const c = this.atlas.get(key);
    const h = (d ?? w / c.aspect) / 2;
    const t = style.turn ?? Math.PI;
    const [s, k] = [Math.sin(t), Math.cos(t)];
    const at = (px: number, pz: number): [number, number] => [x - px * k + pz * s, z + px * s + pz * k];
    const v = w / 2;
    this.quad([at(-v, h), at(-v, -h), at(v, -h), at(v, h)], [c.u0, c.v0, c.u1, c.v1], style);
  }

  /** Rectángulo liso por esquinas. */
  rect(x0: number, z0: number, x1: number, z1: number, style: Style = {}): void {
    this.quad([[x0, z0], [x0, z1], [x1, z1], [x1, z0]], this.solid(), style);
  }

  /** Marco de línea de grosor `w`. */
  frame(x0: number, z0: number, x1: number, z1: number, w: number, style: Style = {}): void {
    this.rect(x0, z0, x1, z0 + w, style);
    this.rect(x0, z1 - w, x1, z1, style);
    this.rect(x0, z0 + w, x0 + w, z1 - w, style);
    this.rect(x1 - w, z0 + w, x1, z1 - w, style);
  }

  /** Solo las esquinas del marco. */
  corners(x0: number, z0: number, x1: number, z1: number, l: number, w: number, style: Style = {}): void {
    for (const [x, sx] of [[x0, 1], [x1, -1]] as const) {
      for (const [z, sz] of [[z0, 1], [z1, -1]] as const) {
        this.rect(Math.min(x, x + sx * l), Math.min(z, z + sz * w), Math.max(x, x + sx * l), Math.max(z, z + sz * w), style);
        this.rect(Math.min(x, x + sx * w), Math.min(z + sz * w, z + sz * l), Math.max(x, x + sx * w), Math.max(z + sz * w, z + sz * l), style);
      }
    }
  }

  dashes(x0: number, z0: number, x1: number, z1: number, w: number, dash: number, gap: number, style: Style = {}): void {
    const l = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / l, (z1 - z0) / l];
    for (let t = 0; t < l; t += dash + gap) {
      const e = Math.min(l, t + dash);
      const [ax, az, bx, bz] = [x0 + dx * t, z0 + dz * t, x0 + dx * e, z0 + dz * e];
      const [nx, nz] = [(-dz * w) / 2, (dx * w) / 2];
      this.quad([[ax - nx, az - nz], [ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz]], this.solid(), style);
    }
  }

  /** Corona circular nítida, hecha de tramos. */
  arc(x: number, z: number, r: number, w: number, style: Style = {}, from = 0, to = TAU): void {
    const n = Math.max(6, Math.ceil(((to - from) * r) / 0.7));
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n;
      const b = from + ((to - from) * (i + 1)) / n;
      const p = (t: number, q: number): [number, number] => [x + Math.sin(t) * q, z + Math.cos(t) * q];
      this.quad([p(a, r), p(b, r), p(b, r - w), p(a, r - w)], this.solid(), style);
    }
  }

  /** Banda de franjas de peligro entre dos puntos. */
  stripes(x0: number, z0: number, x1: number, z1: number, w: number, style: Style = {}): void {
    const c = this.atlas.get('peligro');
    const l = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / l, (z1 - z0) / l];
    const [nx, nz] = [(-dz * w) / 2, (dx * w) / 2];
    for (let t = 0; t < l - 1e-3; t += HAZARD_LENGTH) {
      const e = Math.min(l, t + HAZARD_LENGTH);
      const [ax, az, bx, bz] = [x0 + dx * t, z0 + dz * t, x0 + dx * e, z0 + dz * e];
      this.quad(
        [[ax - nx, az - nz], [ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz]],
        [c.u0, c.v0, c.u0 + ((c.u1 - c.u0) * (e - t)) / HAZARD_LENGTH, c.v1], style,
      );
    }
  }

  private solid(): [number, number, number, number] {
    const c = this.atlas.get('solido');
    const [u, v] = [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2];
    return [u, v, u, v];
  }

  /** Esquinas: arriba izquierda, abajo izquierda, abajo derecha, arriba derecha del dibujo. */
  private quad(p: readonly (readonly [number, number])[], [u0, v0, u1, v1]: readonly [number, number, number, number], s: Style): void {
    const base = this.position.length / 3;
    const c = rgb(s.color ?? WHITE);
    for (const [x, z] of p) {
      this.position.push(x, 0.006, z);
      this.color.push(...c);
      this.fx.push(s.alpha ?? 0.8, s.glow ?? 0);
    }
    this.uv.push(u0, v0, u0, v1, u1, v1, u1, v0);
    // Que siempre mire hacia arriba, venga como venga el orden de las esquinas.
    const [a, b, d] = [p[0]!, p[1]!, p[2]!];
    const up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0;
    if (up) this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else this.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    const n = this.position.length / 3;
    const up = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) up[i * 3 + 1] = 1;
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(up, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(this.color, 3));
    g.setAttribute('aFx', new Float32BufferAttribute(this.fx, 2));
    g.setIndex(this.index);
    return g;
  }
}

const paintDistrict: Record<SectorId, (p: Painter, s: Sector, level: Level) => void> = {
  plaza(p, s) {
    p.arc(0, 0, 4.35, 0.09, { color: PAL.cyan, alpha: 0.5, glow: 0.35 });
    p.put('emblema', 0, 0, 7.4, undefined, { color: YELLOW, alpha: 0.62 });
    for (let i = 0; i < 4; i++) p.arc(0, 0, 9.4, 0.16, { alpha: 0.4 }, i * (TAU / 4) + 0.5, (i + 1) * (TAU / 4) - 0.5);
    p.put('nombre-plaza', s.x, 6.3, 8.6, undefined, { alpha: 0.75 });
  },
  neon(p, s) {
    const [n, m] = [-3, 4.5];
    const dir = { color: YELLOW, alpha: 0.7 };
    for (const z of [n + 0.24, m - 0.3]) p.rect(s.x0 + 0.4, z, s.x1 - 0.4, z + 0.1, dir);
    p.dashes(s.x0 + 1.2, 0.75, s.x1 - 0.6, 0.75, 0.14, 1.5, 1.35, { alpha: 0.75 });
    for (const x of [30.75, 49.5]) {
      for (let z = n + 0.62; z < m - 0.5; z += 0.95) p.rect(x - 1.7, z, x + 1.7, z + 0.48, { alpha: 0.78 });
    }
    p.put('despacio', 39.6, 2.75, 3.9, 1.5, { alpha: 0.6 });
    p.put('flecha', 43.6, 2.7, 1.4, 2, { turn: Math.PI / 2, alpha: 0.6 });
    p.put('flecha', 41.4, -1.15, 1.4, 2, { turn: -Math.PI / 2, alpha: 0.6 });
    for (const [x, z] of [[35.4, -1.3], [46.2, 1.9], [26.1, 2.9]] as const) p.put('tapa', x, z, 1.15, undefined, { color: 0x9aa4b4, alpha: 0.55 });
    p.put('nombre-neon', s.x + 6.4, 6.05, 10.4, undefined, { color: 0xff8be6, alpha: 0.85, glow: 0.35 });
  },
  helipuerto(p, s) {
    const [x, z] = [22.5, -31];
    p.arc(x, z, 6.4, 0.34, { color: YELLOW, alpha: 0.85 });
    p.arc(x, z, 5.7, 0.1, { alpha: 0.6 });
    for (let i = 0; i < 12; i++) p.arc(x, z, 7.05, 0.42, { color: 0x9fd2ff, alpha: 0.7, glow: 0.7 }, (i / 12) * TAU - 0.035, (i / 12) * TAU + 0.035);
    p.put('H', x, z, 4.1, undefined, { alpha: 0.85 });
    // Plaza de la nave.
    p.corners(30.4, -40.4, 40.6, -31.4, 1.8, 0.2, { color: YELLOW, alpha: 0.8 });
    p.stripes(32, -31.4, 39, -31.4, 0.42, { color: YELLOW, alpha: 0.65 });
    p.dashes(29.6, -30.4, 38.5, -26.6, 0.16, 0.9, 0.7, { color: YELLOW, alpha: 0.6 });
    p.put('no-saltar', 34.6, -24.6, 5.4, undefined, { color: 0xff6a5a, alpha: 0.8 });
    p.put('nombre-helipuerto', s.x - 3.4, -20.6, 10.5, undefined, { alpha: 0.75 });
  },
  fundicion(p, s) {
    p.put('nombre-fundicion', s.x, -30.4, 10.5, undefined, { color: 0xffb070, alpha: 0.75 });
    for (const x of [-18.7, -5.3]) p.put('aviso', x, -30.4, 1.7, undefined, { color: YELLOW, alpha: 0.7 });
    p.put('caliente', s.x, -28.6, 5.2, undefined, { color: YELLOW, alpha: 0.55 });
    p.stripes(s.x0 + 0.6, -40.1, s.x1 - 0.6, -40.1, 0.34, { color: YELLOW, alpha: 0.4 });
  },
  muelles(p, s, level) {
    p.dashes(s.x0 + 0.8, -4.5, s.x1 - 0.8, -4.5, 0.15, 1.4, 1.1, { alpha: 0.6 });
    let n = 0;
    for (const c of level.props) {
      if (c.kind !== 'contenedor') continue;
      const [w, d] = [(c.w * CELL) / 2 + 0.2, (c.d * CELL) / 2 + 0.2];
      p.frame(c.x - w, c.z - d, c.x + w, c.z + d, 0.11, { color: YELLOW, alpha: 0.7 });
      if (c.z + d < s.z1 - 2.5) {
        const [lx, lz] = [c.x - w + 0.45, c.z + d + 0.6];
        p.put('ABCDEF'[n % 6]!, lx, lz, 0.62, undefined, { color: YELLOW, alpha: 0.75 });
        p.put(`n${(n % 5) + 1}`, lx + 0.95, lz, 0.98, undefined, { color: YELLOW, alpha: 0.75 });
      }
      n++;
    }
    // Plazas vacías.
    for (const [x0, z0] of [[-31.6, 0.2], [-49, -1.4]] as const) {
      p.frame(x0, z0, x0 + 6.2, z0 + 3.1, 0.1, { alpha: 0.4 });
      p.dashes(x0 + 0.3, z0 + 0.3, x0 + 5.9, z0 + 2.8, 0.1, 0.5, 0.4, { alpha: 0.3 });
    }
    p.put('nombre-muelles', -33.4, 9.2, 11.5, undefined, { alpha: 0.75 });
  },
  jardin(p, s) {
    p.put('nombre-jardin', s.x, 38.9, 11.5, undefined, { color: 0xb6ffdc, alpha: 0.8, glow: 0.2 });
    for (const r of [9.4, 9.75]) p.arc(s.x, s.z, r, 0.07, { color: 0x7dffc4, alpha: 0.5, glow: 0.4 });
  },
};

/** Pintura del suelo: rótulos, carriles, franjas y flechas. Recibe luz y sombras como el resto. */
export class Decals {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;

  constructor(level: Level, noise: Texture, anisotropy: number, runs: readonly Run[], mouths: readonly Mouth[]) {
    const atlas = drawAtlas(level);
    const p = new Painter(atlas);
    for (const s of level.sectors) paintDistrict[s.id](p, s, level);

    for (const o of level.props) {
      // Zona de seguridad alrededor de las máquinas.
      if (o.kind !== 'generador' && o.kind !== 'crisol') continue;
      const h = (o.w * CELL) / 2 + 0.26;
      const st = { color: YELLOW, alpha: 0.62 };
      p.stripes(o.x - h - 0.16, o.z - h, o.x + h + 0.16, o.z - h, 0.32, st);
      p.stripes(o.x - h - 0.16, o.z + h, o.x + h + 0.16, o.z + h, 0.32, st);
      p.stripes(o.x - h, o.z - h + 0.16, o.x - h, o.z + h - 0.16, 0.32, st);
      p.stripes(o.x + h, o.z - h + 0.16, o.x + h, o.z + h - 0.16, 0.32, st);
    }

    // Franjas a lo largo de los canales, y una línea fina en el borde del abismo.
    const inward: Record<Run['side'], readonly [number, number]> = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] };
    for (const r of runs) {
      const { id, liquid } = level.sectors[r.sector]!;
      const [ix, iz] = inward[r.side];
      const h = r.length / 2;
      const along = (off: number): [number, number, number, number] => ix === 0
        ? [r.x - h, r.z + iz * off, r.x + h, r.z + iz * off]
        : [r.x + ix * off, r.z - h, r.x + ix * off, r.z + h];
      if (r.over === Tile.Liquid) {
        if (liquid === 'water') p.dashes(...along(0.36), 0.08, r.length, 1, { color: 0x7dffc4, alpha: 0.75, glow: 0.6 });
        else p.stripes(...along(0.34), 0.38, { color: YELLOW, alpha: 0.72 });
      } else if (r.over === Tile.None) p.dashes(...along(0.42), 0.09, r.length, 1, { color: EDGE[id], alpha: 0.4, glow: 0.25 });
    }

    // En cada puente, a dónde lleva.
    for (const m of mouths) {
      const b = level.bridges[m.bridge]!;
      const to = level.sectors[b.a === m.sector ? b.b : b.a]!;
      const [sx, sz] = [Math.sin(m.heading), Math.cos(m.heading)];
      const color = EDGE[to.id];
      p.put('galones', m.x - sx * 1.5, m.z - sz * 1.5, 1.7, 1.7, { turn: m.heading, color, alpha: 0.85, glow: 0.6 });
      const back = Math.abs(sx) > 0.5 ? 4 : 3.1;
      const wide = 1.05 + SHORT[to.id].length * 0.27;
      p.put(`corto-${to.id}`, m.x - sx * back, m.z - sz * back, wide, wide * 0.24, { color, alpha: 0.9, glow: 0.5 });
    }

    const mat = new MeshLambertMaterial({
      vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    const tAtlas = { value: atlas.texture(anisotropy) };
    mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
      shader.uniforms['tAtlas'] = tAtlas;
      shader.uniforms['tNoise'] = { value: noise };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aFx;\nvarying vec2 vFx;\nvarying vec4 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx;\nvAt = vec4( uv, position.xz );');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tAtlas;\nuniform sampler2D tNoise;\nvarying vec2 vFx;\nvarying vec4 vAt;')
        .replace('#include <map_fragment>', /* glsl */ `
          // Pintura gastada: el ruido se la va comiendo, sin llegar a borrarla.
          float ebWear = texture2D( tNoise, vAt.zw * 0.13 ).r * 0.6 + texture2D( tNoise, vAt.zw * 0.61 ).g * 0.4;
          diffuseColor.a = texture2D( tAtlas, vAt.xy ).r * vFx.x * ( 0.3 + 0.7 * smoothstep( 0.27, 0.48, ebWear + vFx.y * 0.3 ) );`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFx.y;');
    };
    mat.customProgramCacheKey = () => 'eb-decal';
    this.mesh = new Mesh(p.build(), mat);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    // Después de todo lo opaco y antes que las manchas y los avisos.
    this.mesh.renderOrder = 0.9;
  }
}
