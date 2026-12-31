import { Solid } from '../game/ArenaGrid';
import type { ArenaGrid, Vec2 } from '../game/ArenaGrid';

const FAR = 9999;

/**
 * Campo de flujo hacia el jugador (BFS sobre la rejilla). Hay dos capas: la
 * ligera rodea cajas y barriles; la pesada los ignora porque los robots
 * grandes pasan por encima.
 */
export class NavField {
  private readonly light: Uint16Array;
  private readonly heavy: Uint16Array;
  private readonly queue: Uint16Array;
  private target = -1;
  private version = -1;

  constructor(private readonly grid: ArenaGrid) {
    const n = grid.cells.length;
    this.light = new Uint16Array(n);
    this.heavy = new Uint16Array(n);
    this.queue = new Uint16Array(n);
  }

  /** Recalcula solo si el jugador cambió de celda o cambió la arena. */
  update(x: number, z: number): void {
    const g = this.grid;
    const t = g.index(g.col(x), g.row(z));
    if (t === this.target && g.version === this.version) return;
    this.target = t;
    this.version = g.version;
    this.flood(this.light, false);
    this.flood(this.heavy, true);
  }

  private flood(dist: Uint16Array, heavy: boolean): void {
    const { cols, rows, cells } = this.grid;
    dist.fill(FAR);
    dist[this.target] = 0;
    this.queue[0] = this.target;
    let head = 0;
    let tail = 1;
    while (head < tail) {
      const i = this.queue[head++]!;
      const c = i % cols;
      const r = (i - c) / cols;
      const d = dist[i]! + 1;
      for (let k = 0; k < 4; k++) {
        const nc = c + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const nr = r + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const n = nr * cols + nc;
        const s = cells[n] as Solid;
        if (dist[n] !== FAR || s === Solid.Block || (!heavy && s !== Solid.Empty)) continue;
        dist[n] = d;
        this.queue[tail++] = n;
      }
    }
  }

  /** ¿Se puede ir en línea recta con un cuerpo de radio `r`? */
  clear(ax: number, az: number, bx: number, bz: number, r: number, heavy: boolean): boolean {
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const ox = (-(bz - az) / l) * r * 0.85;
    const oz = ((bx - ax) / l) * r * 0.85;
    return (
      this.grid.raycast(ax + ox, az + oz, bx + ox, bz + oz, heavy) === 1 &&
      this.grid.raycast(ax - ox, az - oz, bx - ox, bz - oz, heavy) === 1
    );
  }

  /** Dirección unitaria de avance hacia el objetivo desde (x, z). */
  steer(out: Vec2, x: number, z: number, tx: number, tz: number, r: number, heavy = false): Vec2 {
    let gx = tx;
    let gz = tz;
    if (!this.clear(x, z, tx, tz, r, heavy)) {
      const g = this.grid;
      const dist = heavy ? this.heavy : this.light;
      const c = g.col(x);
      const row = g.row(z);
      const walk = (cc: number, rr: number): number =>
        cc < 0 || rr < 0 || cc >= g.cols || rr >= g.rows ? FAR : dist[g.index(cc, rr)]!;
      let best = walk(c, row);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dc === 0 && dr === 0) continue;
          // Sin atajar por las esquinas de un sólido.
          if (dc !== 0 && dr !== 0 && (walk(c + dc, row) === FAR || walk(c, row + dr) === FAR)) continue;
          const d = walk(c + dc, row + dr);
          if (d < best) {
            best = d;
            gx = g.centerX(c + dc);
            gz = g.centerZ(row + dr);
          }
        }
      }
    }
    const dx = gx - x;
    const dz = gz - z;
    const l = Math.hypot(dx, dz) || 1;
    out.x = dx / l;
    out.z = dz / l;
    return out;
  }
}
