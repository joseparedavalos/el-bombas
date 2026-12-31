import { ARENA, CELL } from './config';
import { clamp } from './math';

export const enum Solid {
  Empty = 0,
  /** Generador indestructible. */
  Block = 1,
  Crate = 2,
  Barrel = 3,
}

/** Bloques fijos de la arena (en celdas). Simétricos para que ninguna esquina sea mejor. */
const BLOCK_CELLS = [
  { col: 4, row: 4 },
  { col: 14, row: 4 },
  { col: 4, row: 12 },
  { col: 14, row: 12 },
] as const;
const BLOCK_SIZE = 2;

export interface BlockRect {
  x: number;
  z: number;
  half: number;
}

export const BLOCKS: readonly BlockRect[] = BLOCK_CELLS.map(({ col, row }) => ({
  x: (col + BLOCK_SIZE / 2) * CELL - ARENA.halfW,
  z: (row + BLOCK_SIZE / 2) * CELL - ARENA.halfD,
  half: (BLOCK_SIZE * CELL) / 2,
}));

/** Altura visible de cada sólido: hasta ahí llegan las bombas que se posan encima. */
export const SOLID_HEIGHT: Record<Solid, number> = { 0: 0, 1: 1.35, 2: 1.2, 3: 1.15 };
/** Media anchura de colisión. */
const SOLID_HALF: Record<Solid, number> = { 0: 0, 1: CELL / 2, 2: 0.68, 3: 0.5 };

export interface Vec2 {
  x: number;
  z: number;
}

/** Ocupación de la arena por celdas de 1,5 m: colisiones, visión y navegación. */
export class ArenaGrid {
  readonly cols = ARENA.cols;
  readonly rows = ARENA.rows;
  readonly cells = new Uint8Array(ARENA.cols * ARENA.rows);
  /** Cambia cada vez que se modifica una celda (invalida rutas). */
  version = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.cells.fill(Solid.Empty);
    for (const b of BLOCK_CELLS) {
      for (let r = 0; r < BLOCK_SIZE; r++) {
        for (let c = 0; c < BLOCK_SIZE; c++) this.cells[this.index(b.col + c, b.row + r)] = Solid.Block;
      }
    }
    this.version++;
  }

  index(col: number, row: number): number {
    return row * this.cols + col;
  }

  col(x: number): number {
    return clamp(Math.floor((x + ARENA.halfW) / CELL), 0, this.cols - 1);
  }

  row(z: number): number {
    return clamp(Math.floor((z + ARENA.halfD) / CELL), 0, this.rows - 1);
  }

  centerX(col: number): number {
    return (col + 0.5) * CELL - ARENA.halfW;
  }

  centerZ(row: number): number {
    return (row + 0.5) * CELL - ARENA.halfD;
  }

  get(col: number, row: number): Solid {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return Solid.Block;
    return this.cells[this.index(col, row)] as Solid;
  }

  set(index: number, value: Solid): void {
    this.cells[index] = value;
    this.version++;
  }

  /** Sólido que hay exactamente en un punto (con su forma real, no la celda entera). */
  solidAt(x: number, z: number): Solid {
    const c = this.col(x);
    const r = this.row(z);
    const s = this.get(c, r);
    if (s === Solid.Empty) return s;
    const h = SOLID_HALF[s];
    return Math.abs(x - this.centerX(c)) <= h && Math.abs(z - this.centerZ(r)) <= h ? s : Solid.Empty;
  }

  /**
   * Expulsa un círculo de muros y sólidos (modifica `p`). Devuelve qué tocó.
   * Resolver por el punto más cercano hace que se deslice por las esquinas.
   */
  resolve(p: Vec2, radius: number, ignoreCrates = false): Solid {
    let hit = Solid.Empty;
    for (let pass = 0; pass < 2; pass++) {
      const c0 = this.col(p.x - radius);
      const c1 = this.col(p.x + radius);
      const r0 = this.row(p.z - radius);
      const r1 = this.row(p.z + radius);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const s = this.get(c, r);
          if (s === Solid.Empty || (ignoreCrates && s !== Solid.Block)) continue;
          const h = SOLID_HALF[s];
          const cx = this.centerX(c);
          const cz = this.centerZ(r);
          const nx = clamp(p.x, cx - h, cx + h);
          const nz = clamp(p.z, cz - h, cz + h);
          let dx = p.x - nx;
          let dz = p.z - nz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= radius * radius) continue;
          hit = s;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            p.x = nx + (dx / d) * radius;
            p.z = nz + (dz / d) * radius;
          } else {
            // El centro quedó dentro: sal por el lado más próximo.
            dx = p.x - cx;
            dz = p.z - cz;
            if (Math.abs(dx) > Math.abs(dz)) p.x = cx + Math.sign(dx || 1) * (h + radius);
            else p.z = cz + Math.sign(dz || 1) * (h + radius);
          }
        }
      }
    }
    const mx = ARENA.halfW - radius;
    const mz = ARENA.halfD - radius;
    if (p.x < -mx || p.x > mx || p.z < -mz || p.z > mz) {
      p.x = clamp(p.x, -mx, mx);
      p.z = clamp(p.z, -mz, mz);
      if (hit === Solid.Empty) hit = Solid.Block;
    }
    return hit;
  }

  /**
   * Recorre el segmento A→B y devuelve la fracción (0..1) del primer impacto;
   * 1 si está despejado.
   */
  raycast(ax: number, az: number, bx: number, bz: number, onlyBlocks = false): number {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / 0.2));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      if (Math.abs(x) > ARENA.halfW || Math.abs(z) > ARENA.halfD) return t;
      const s = this.solidAt(x, z);
      if (s !== Solid.Empty && (!onlyBlocks || s === Solid.Block)) return t;
    }
    return 1;
  }
}
