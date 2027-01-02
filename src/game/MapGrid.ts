import { CELL } from './config';
import { COLS, HALF_D, HALF_W, LEVELS, NO_SECTOR, ROWS, Solid, Tile } from './level';
import type { Level } from './level';
import { clamp } from './math';

export interface Vec2 {
  x: number;
  z: number;
}

/** Qué clases de celda detienen a cada cosa (un bit por clase). */
export const enum Mask {
  /** A pie: ni muros, ni cajas, ni bordes. */
  Walk = (1 << Solid.Block) | (1 << Solid.Crate) | (1 << Solid.Barrel) | (1 << Solid.Void),
  /** Robots pesados: aplastan cajas y barriles. */
  Heavy = (1 << Solid.Block) | (1 << Solid.Void),
  /** Lanzado por los aires: el borde ya no lo frena. */
  Tossed = (1 << Solid.Block) | (1 << Solid.Crate) | (1 << Solid.Barrel),
  /** Saltando por encima de todo menos de los edificios. */
  Leap = 1 << Solid.Block,
  /** Lo que tapa la vista o para un disparo. */
  Sight = Tossed,
}

/** Altura de las cajas y barriles; la de los objetos fijos depende de cada uno. */
const TOP: Record<Solid, number> = { 0: 0, 1: 1.35, 2: 1.2, 3: 1.15, 4: 0 };
/** Media anchura de colisión. El borde se adelanta un poco: hay un bordillo. */
const HALF: Record<Solid, number> = { 0: 0, 1: CELL / 2, 2: 0.68, 3: 0.5, 4: CELL / 2 + 0.1 };

/** Ocupación del mapa por celdas de 1,5 m: colisiones, visión y navegación. */
export class MapGrid {
  readonly cols = COLS;
  readonly rows = ROWS;
  /** El nivel en juego, con su mapa. */
  level = LEVELS[0]!;
  readonly cells = this.level.ground.slice();
  /** Cambia cada vez que se modifica una celda (invalida rutas). */
  version = 0;

  /** Deja el mapa de un nivel como recién hecho: sin cajas ni puentes. */
  load(level: Level): void {
    this.level = level;
    this.cells.set(level.ground);
    this.version++;
  }

  index(col: number, row: number): number {
    return row * this.cols + col;
  }

  col(x: number): number {
    return clamp(Math.floor((x + HALF_W) / CELL), 0, this.cols - 1);
  }

  row(z: number): number {
    return clamp(Math.floor((z + HALF_D) / CELL), 0, this.rows - 1);
  }

  cell(x: number, z: number): number {
    return this.index(this.col(x), this.row(z));
  }

  centerX(col: number): number {
    return (col + 0.5) * CELL - HALF_W;
  }

  centerZ(row: number): number {
    return (row + 0.5) * CELL - HALF_D;
  }

  /** Centro de una celda a partir de su índice. */
  center(index: number): Vec2 {
    const c = index % this.cols;
    return { x: this.centerX(c), z: this.centerZ((index - c) / this.cols) };
  }

  /** Lo que ocupa una celda. Fuera del mapa todo es abismo. */
  get(col: number, row: number): Solid {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return Solid.Void;
    return this.cells[this.index(col, row)] as Solid;
  }

  /** Lo que ocupa la celda de un punto, también fuera del mapa. */
  private at(x: number, z: number): Solid {
    return this.get(Math.floor((x + HALF_W) / CELL), Math.floor((z + HALF_D) / CELL));
  }

  set(index: number, value: Solid): void {
    this.cells[index] = value;
    this.version++;
  }

  /** Sector al que pertenece un punto, o NO_SECTOR en puentes y en el abismo. */
  sector(x: number, z: number): number {
    return Math.abs(x) < HALF_W && Math.abs(z) < HALF_D ? this.level.sectorOf[this.cell(x, z)]! : NO_SECTOR;
  }

  /** De qué es el mapa en un punto, haya lo que haya encima. */
  tile(x: number, z: number): Tile {
    return Math.abs(x) < HALF_W && Math.abs(z) < HALF_D ? this.level.tile[this.cell(x, z)] as Tile : Tile.None;
  }

  /** ¿No hay suelo aquí? */
  hollow(x: number, z: number): boolean {
    return this.at(x, z) === Solid.Void;
  }

  /** Sólido que hay exactamente en un punto (con su forma real, no la celda entera). El abismo no lo es. */
  solidAt(x: number, z: number): Solid {
    const c = this.col(x);
    const r = this.row(z);
    const s = this.get(c, r);
    if (s === Solid.Empty || s === Solid.Void) return Solid.Empty;
    const h = HALF[s];
    return Math.abs(x - this.centerX(c)) <= h && Math.abs(z - this.centerZ(r)) <= h ? s : Solid.Empty;
  }

  /** Altura del sólido que hay en un punto: hasta ahí llegan las bombas que se posan encima. */
  topAt(x: number, z: number): number {
    const s = this.solidAt(x, z);
    return s === Solid.Block ? this.level.top[this.cell(x, z)]! : TOP[s];
  }

  /**
   * Expulsa un círculo de todo lo que `mask` considere sólido (modifica `p`).
   * Devuelve qué tocó. Resolver por el punto más cercano hace que se deslice
   * por las esquinas.
   */
  resolve(p: Vec2, radius: number, mask: Mask = Mask.Walk): Solid {
    let hit = Solid.Empty;
    const reach = radius + 0.1;
    for (let pass = 0; pass < 2; pass++) {
      // Sin recortar al mapa: hay distritos que llegan hasta el último metro, y ahí también hay borde.
      const c0 = Math.floor((p.x - reach + HALF_W) / CELL);
      const c1 = Math.floor((p.x + reach + HALF_W) / CELL);
      const r0 = Math.floor((p.z - reach + HALF_D) / CELL);
      const r1 = Math.floor((p.z + reach + HALF_D) / CELL);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const s = this.get(c, r);
          if (((mask >> s) & 1) === 0) continue;
          const h = HALF[s];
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
    return hit;
  }

  /**
   * Recorre el segmento A→B y devuelve la fracción (0..1) del primer impacto;
   * 1 si está despejado. Lo que quede por debajo de `y` no estorba.
   */
  raycast(ax: number, az: number, bx: number, bz: number, mask: Mask = Mask.Sight, y = 0): number {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / 0.2));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const c = Math.floor((x + HALF_W) / CELL);
      const r = Math.floor((z + HALF_D) / CELL);
      const s = this.get(c, r);
      if (((mask >> s) & 1) === 0) continue;
      const h = HALF[s];
      if (Math.abs(x - this.centerX(c)) > h || Math.abs(z - this.centerZ(r)) > h) continue;
      if (y > 0 && s !== Solid.Void && this.topAt(x, z) < y) continue;
      return t;
    }
    return 1;
  }

  /** Lleva un punto al suelo libre más cercano, si no está ya sobre él. */
  ground(p: Vec2, radius: number): Vec2 {
    if (this.at(p.x, p.z) !== Solid.Empty) {
      const c0 = this.col(p.x);
      const r0 = this.row(p.z);
      let best = Infinity;
      let { x, z } = p;
      for (let ring = 1; ring < 14 && best === Infinity; ring++) {
        for (let r = r0 - ring; r <= r0 + ring; r++) {
          for (let c = c0 - ring; c <= c0 + ring; c++) {
            if (Math.max(Math.abs(c - c0), Math.abs(r - r0)) !== ring || this.get(c, r) !== Solid.Empty) continue;
            const d = Math.hypot(this.centerX(c) - p.x, this.centerZ(r) - p.z);
            if (d >= best) continue;
            best = d;
            x = this.centerX(c);
            z = this.centerZ(r);
          }
        }
      }
      p.x = x;
      p.z = z;
    }
    this.resolve(p, radius);
    return p;
  }
}
