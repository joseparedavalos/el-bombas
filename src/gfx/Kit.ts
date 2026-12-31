import {
  BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix3, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3,
} from 'three';
import { clamp01, lerp, TAU } from '../game/math';

export type V3 = readonly [number, number, number];

/** Acabado de una pieza. Se hornea por vértice: un modelo entero = 1 draw call. */
export interface Paint {
  color: number;
  /** Intensidad emisiva; > 1 dispara el bloom. */
  glow?: number;
  metal?: number;
  rough?: number;
  at?: V3;
  rot?: V3;
  scale?: number | V3;
}

export interface Placement {
  at?: V3;
  rot?: V3;
  scale?: number | V3;
}

const ORIGIN: V3 = [0, 0, 0];
const _color = new Color();
const _euler = new Euler();
const _quat = new Quaternion();
const _pos = new Vector3();
const _scl = new Vector3();
const _v = new Vector3();
const _n = new Vector3();
const _e1 = new Vector3();
const _e2 = new Vector3();
const _local = new Matrix4();
const UP = new Vector3(0, 1, 0);

const compose = (out: Matrix4, o: Placement): Matrix4 => {
  const [x, y, z] = o.at ?? ORIGIN;
  const [rx, ry, rz] = o.rot ?? ORIGIN;
  const s = o.scale ?? 1;
  if (typeof s === 'number') _scl.setScalar(s);
  else _scl.set(s[0], s[1], s[2]);
  return out.compose(_pos.set(x, y, z), _quat.setFromEuler(_euler.set(rx, ry, rz, 'YXZ')), _scl);
};

/**
 * Constructor de geometría procedural. Todas las piezas se acumulan en una
 * única BufferGeometry con color, brillo, metalicidad y rugosidad por vértice.
 */
export class Kit {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly surf: number[] = [];
  private readonly index: number[] = [];

  private readonly stack: Matrix4[] = [new Matrix4()];
  private readonly mat = new Matrix4();
  private readonly nmat = new Matrix3();
  private flip = false;
  private r = 1;
  private g = 1;
  private b = 1;
  private glow = 0;
  private metal = 0.5;
  private rough = 0.5;

  // ------------------------------------------------------------- agrupación

  /** Todo lo que se añada en `fn` hereda la transformación. */
  group(o: Placement, fn: () => void): this {
    const top = this.stack[this.stack.length - 1] as Matrix4;
    this.stack.push(new Matrix4().multiplyMatrices(top, compose(_local, o)));
    fn();
    this.stack.pop();
    return this;
  }

  /** Emite las piezas y su reflejo respecto al plano X = 0. */
  mirrorX(fn: () => void): this {
    fn();
    return this.group({ scale: [-1, 1, 1] }, fn);
  }

  /** Repite `n` veces alrededor del eje Y. */
  radial(n: number, fn: (i: number) => void, offset = 0): this {
    for (let i = 0; i < n; i++) this.group({ rot: [0, offset + (i / n) * TAU, 0] }, () => fn(i));
    return this;
  }

  // --------------------------------------------------------------- primitivas

  /** Caja biselada; el bisel atrapa los brillos y evita el aspecto de "cubo por defecto". */
  box(w: number, h: number, d: number, paint: Paint & { bevel?: number; taper?: number | readonly [number, number] }): this {
    this.begin(paint);
    const a = w / 2;
    const b = h / 2;
    const c = d / 2;
    const e = Math.min(paint.bevel ?? 0.04, a * 0.9, b * 0.9, c * 0.9);
    const tp = paint.taper ?? 1;
    const [tx, tz] = typeof tp === 'number' ? [tp, tp] : tp;
    const sh = (x: number, y: number, z: number): V3 => {
      const k = y / h + 0.5;
      return [x * lerp(1, tx, k), y, z * lerp(1, tz, k)];
    };
    const X = (sx: number, sy: number, sz: number): V3 => sh(sx * a, sy * (b - e), sz * (c - e));
    const Y = (sx: number, sy: number, sz: number): V3 => sh(sx * (a - e), sy * b, sz * (c - e));
    const Z = (sx: number, sy: number, sz: number): V3 => sh(sx * (a - e), sy * (b - e), sz * c);
    for (const s of [-1, 1]) {
      this.poly([X(s, -1, -1), X(s, -1, 1), X(s, 1, 1), X(s, 1, -1)]);
      this.poly([Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1)]);
      this.poly([Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s)]);
      if (e <= 0) continue; // sin bisel: 12 triángulos en vez de 44
      for (const t of [-1, 1]) {
        this.poly([X(s, t, -1), X(s, t, 1), Y(s, t, 1), Y(s, t, -1)]);
        this.poly([X(s, -1, t), X(s, 1, t), Z(s, 1, t), Z(s, -1, t)]);
        this.poly([Y(-1, s, t), Y(1, s, t), Z(1, s, t), Z(-1, s, t)]);
        for (const u of [-1, 1]) this.poly([X(s, t, u), Y(s, t, u), Z(s, t, u)]);
      }
    }
    return this;
  }

  /**
   * Torno alrededor del eje Y. `profile` va de abajo arriba por la cara
   * exterior: [radio, altura]. Sirve para cilindros, cúpulas, ruedas, barriles…
   */
  lathe(
    profile: readonly (readonly [number, number])[],
    seg: number,
    paint: Paint & { smooth?: boolean; flat?: boolean; arc?: readonly [number, number] },
  ): this {
    this.begin(paint);
    const [a0, aLen] = paint.arc ?? [0, TAU];
    const normals: [number, number][] = [];
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i]!;
      const [r1, y1] = profile[i + 1]!;
      const l = Math.hypot(r1 - r0, y1 - y0) || 1;
      normals.push([(y1 - y0) / l, -(r1 - r0) / l]);
    }
    const at = (i: number): [number, number] => {
      if (!paint.smooth) return [0, 0];
      const p = normals[Math.max(0, i - 1)]!;
      const q = normals[Math.min(normals.length - 1, i)]!;
      return [p[0] + q[0], p[1] + q[1]];
    };
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i]!;
      const [r1, y1] = profile[i + 1]!;
      const n0 = paint.smooth ? at(i) : normals[i]!;
      const n1 = paint.smooth ? at(i + 1) : normals[i]!;
      for (let j = 0; j < seg; j++) {
        const t0 = a0 + (j / seg) * aLen;
        const t1 = a0 + ((j + 1) / seg) * aLen;
        const m = (t0 + t1) / 2;
        const u0 = paint.flat ? m : t0;
        const u1 = paint.flat ? m : t1;
        const s0 = Math.sin(t0);
        const c0 = Math.cos(t0);
        const s1 = Math.sin(t1);
        const c1 = Math.cos(t1);
        const v0 = this.vert(r0 * s0, y0, r0 * c0, n0[0] * Math.sin(u0), n0[1], n0[0] * Math.cos(u0));
        const v1 = this.vert(r0 * s1, y0, r0 * c1, n0[0] * Math.sin(u1), n0[1], n0[0] * Math.cos(u1));
        const v2 = this.vert(r1 * s1, y1, r1 * c1, n1[0] * Math.sin(u1), n1[1], n1[0] * Math.cos(u1));
        const v3 = this.vert(r1 * s0, y1, r1 * c0, n1[0] * Math.sin(u0), n1[1], n1[0] * Math.cos(u0));
        if (r0 > 1e-5) this.tri(v0, v1, v2);
        if (r1 > 1e-5) this.tri(v0, v2, v3);
      }
    }
    return this;
  }

  /** Cilindro o tronco de cono con cantos biselados. */
  cyl(rBottom: number, rTop: number, h: number, seg: number, paint: Paint & { bevel?: number; open?: boolean; flat?: boolean }): this {
    const e = Math.min(paint.bevel ?? 0.025, h * 0.4, Math.max(rBottom, rTop) * 0.5);
    const y = h / 2;
    const wall: [number, number][] = [
      [Math.max(0, rBottom - e), -y], [rBottom, -y + e], [rTop, y - e], [Math.max(0, rTop - e), y],
    ];
    return this.lathe(paint.open ? wall : [[0, -y], ...wall, [0, y]], seg, paint);
  }

  ball(r: number, paint: Paint & { seg?: number; rings?: number; from?: number; to?: number; arc?: readonly [number, number] }): this {
    const rings = paint.rings ?? 10;
    // Latitudes en fracción: 0 = polo sur, 1 = polo norte.
    const from = paint.from ?? 0;
    const to = paint.to ?? 1;
    const profile: [number, number][] = [];
    for (let i = 0; i <= rings; i++) {
      const a = -Math.PI / 2 + Math.PI * lerp(from, to, i / rings);
      profile.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]);
    }
    return this.lathe(profile, paint.seg ?? 16, { ...paint, smooth: true });
  }

  torus(R: number, r: number, segR: number, segT: number, paint: Paint & { arc?: readonly [number, number] }): this {
    this.begin(paint);
    const [a0, aLen] = paint.arc ?? [0, TAU];
    const base = this.position.length / 3;
    for (let i = 0; i <= segR; i++) {
      const a = a0 + (i / segR) * aLen;
      const s = Math.sin(a);
      const c = Math.cos(a);
      for (let j = 0; j <= segT; j++) {
        const b = (j / segT) * TAU;
        const nr = Math.cos(b);
        const ny = Math.sin(b);
        this.vert((R + r * nr) * s, r * ny, (R + r * nr) * c, nr * s, ny, nr * c);
      }
    }
    const row = segT + 1;
    for (let i = 0; i < segR; i++) {
      for (let j = 0; j < segT; j++) {
        const p = base + i * row + j;
        this.tri(p, p + row, p + row + 1);
        this.tri(p, p + row + 1, p + 1);
      }
    }
    return this;
  }

  /** Contorno 2D (plano XY) extruido en Z y centrado: iconos, aletas, placas. */
  prism(outline: readonly (readonly [number, number])[], depth: number, paint: Paint): this {
    this.begin(paint);
    let pts = outline.map(([x, y]) => new Vector2(x, y));
    if (ShapeUtils.area(pts) < 0) pts = pts.reverse();
    const z = depth / 2;
    const front = pts.map((p) => this.vert(p.x, p.y, z, 0, 0, 1));
    const back = pts.map((p) => this.vert(p.x, p.y, -z, 0, 0, -1));
    for (const [a, b, c] of ShapeUtils.triangulateShape(pts, []) as [number, number, number][]) {
      this.tri(front[a]!, front[b]!, front[c]!);
      this.tri(back[a]!, back[c]!, back[b]!);
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[(i + 1) % pts.length]!;
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const nx = (q.y - p.y) / l;
      const ny = -(q.x - p.x) / l;
      const v0 = this.vert(p.x, p.y, -z, nx, ny, 0);
      const v1 = this.vert(q.x, q.y, -z, nx, ny, 0);
      const v2 = this.vert(q.x, q.y, z, nx, ny, 0);
      const v3 = this.vert(p.x, p.y, z, nx, ny, 0);
      this.tri(v0, v1, v2);
      this.tri(v0, v2, v3);
    }
    return this;
  }

  /** Viga entre dos puntos (brazos, patas, cables). */
  limb(a: V3, b: V3, w: number, paint: Paint & { bevel?: number; taper?: number; round?: boolean }): this {
    _e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _e1.length();
    const q = new Quaternion().setFromUnitVectors(UP, _e1.normalize());
    const m = new Matrix4().compose(
      new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new Vector3(1, 1, 1),
    );
    const top = this.stack[this.stack.length - 1] as Matrix4;
    this.stack.push(new Matrix4().multiplyMatrices(top, m));
    if (paint.round) this.cyl(w / 2, (w / 2) * (paint.taper ?? 1), len, 10, paint);
    else this.box(w, len, w, paint);
    this.stack.pop();
    return this;
  }

  // ------------------------------------------------------------------ salida

  /**
   * @param ao   Oscurece los vértices bajos ([yMin, yMax, intensidad]) para que
   *             las piezas se asienten sobre el suelo sin coste en GPU.
   * @param seen Desde dónde se va a ver: quita los triángulos que siempre
   *             quedarán de espaldas a la cámara. `south` es para lo que no gira.
   */
  build(ao?: readonly [number, number, number], seen?: 'above' | 'south'): BufferGeometry {
    if (seen) this.dropHidden(seen);
    if (ao) {
      const [y0, y1, k] = ao;
      for (let i = 0; i < this.position.length / 3; i++) {
        if ((this.surf[i * 3] ?? 0) > 0.2) continue;
        const f = lerp(1 - k, 1, clamp01(((this.position[i * 3 + 1] ?? 0) - y0) / (y1 - y0)));
        for (let j = 0; j < 3; j++) this.color[i * 3 + j]! *= f;
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.color, 3));
    g.setAttribute('aSurf', new Float32BufferAttribute(this.surf, 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }

  // ----------------------------------------------------------------- interno

  private dropHidden(seen: 'above' | 'south'): void {
    // Direcciones hacia la cámara posibles: de rasante a casi cenital, y hasta 80° a cada lado si mira desde el sur.
    const views: V3[] = [];
    const side = seen === 'south' ? (80 * Math.PI) / 180 : Math.PI;
    for (const e of [0.2, 0.6, 1, 1.4]) {
      for (let i = -6; i <= 6; i++) {
        const a = (i / 6) * side;
        views.push([Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]);
      }
    }
    const { position: p, index } = this;
    const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
      _e1.set(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!);
      _e2.set(p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!);
      _e1.cross(_e2);
      if (views.some(([x, y, z]) => _e1.x * x + _e1.y * y + _e1.z * z > 1e-9)) kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
    }
    // Solo se suben a la GPU los vértices que siguen en uso.
    const moved = new Map<number, number>();
    const source = [this.position, this.normal, this.color, this.surf];
    const packed: number[][] = [[], [], [], []];
    this.index.length = 0;
    for (const v of kept) {
      let n = moved.get(v);
      if (n === undefined) {
        n = moved.size;
        moved.set(v, n);
        source.forEach((from, k) => packed[k]!.push(from[v * 3]!, from[v * 3 + 1]!, from[v * 3 + 2]!));
      }
      this.index.push(n);
    }
    source.forEach((to, k) => {
      const from = packed[k]!;
      to.length = from.length;
      for (let i = 0; i < from.length; i++) to[i] = from[i]!;
    });
  }

  private begin(paint: Paint): void {
    const top = this.stack[this.stack.length - 1] as Matrix4;
    this.mat.multiplyMatrices(top, compose(_local, paint));
    this.nmat.getNormalMatrix(this.mat);
    this.flip = this.mat.determinant() < 0;
    _color.setHex(paint.color);
    this.r = _color.r;
    this.g = _color.g;
    this.b = _color.b;
    this.glow = paint.glow ?? 0;
    this.metal = paint.metal ?? 0.55;
    this.rough = paint.rough ?? 0.45;
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    _v.set(x, y, z).applyMatrix4(this.mat);
    _n.set(nx, ny, nz).applyMatrix3(this.nmat).normalize();
    this.position.push(_v.x, _v.y, _v.z);
    this.normal.push(_n.x, _n.y, _n.z);
    this.color.push(this.r, this.g, this.b);
    this.surf.push(this.glow, this.metal, this.rough);
    return this.position.length / 3 - 1;
  }

  private tri(a: number, b: number, c: number): void {
    if (this.flip) this.index.push(a, c, b);
    else this.index.push(a, b, c);
  }

  /** Polígono convexo con normal plana, orientado hacia fuera del origen local. */
  private poly(pts: V3[]): void {
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    const p2 = pts[2]!;
    _e1.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    _e2.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    _e1.cross(_e2).normalize();
    let nx = _e1.x;
    let ny = _e1.y;
    let nz = _e1.z;
    let list = pts;
    if (nx * p0[0] + ny * p0[1] + nz * p0[2] < 0) {
      list = [...pts].reverse();
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const ids = list.map((p) => this.vert(p[0], p[1], p[2], nx, ny, nz));
    for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0]!, ids[i]!, ids[i + 1]!);
  }
}
