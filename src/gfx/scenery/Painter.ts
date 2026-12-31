import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Level, Sector } from '../../game/level';
import { TAU } from '../../game/math';
import { rgb } from '../color';
import type { Atlas } from './atlas';

const WHITE = 0xdfe7f0;
/** Metros que mide de largo el dibujo de las franjas de peligro. */
const HAZARD_LENGTH = 8;

export interface Style {
  color?: number;
  alpha?: number;
  /** Pintura luminiscente. */
  glow?: number;
  /** Rumbo hacia el que mira la parte de arriba del dibujo; π = de cara a la cámara. */
  turn?: number;
}

/** Va juntando calcomanías; el orden en que se añaden es el de pintado. */
export class Painter {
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

/** Lo que se pinta en el suelo de un distrito. */
export type Paint = (p: Painter, s: Sector, level: Level) => void;
