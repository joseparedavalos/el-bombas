import { CELL } from '../../game/config';
import { COLS, HALF_D, HALF_W, ROWS, Tile, tileAt } from '../../game/level';
import type { Level } from '../../game/level';

/** Lado de una celda: hacia dónde da. `s` = sur, hacia la cámara. */
export type Side = 'n' | 's' | 'e' | 'w';

/** Tramo recto de borde. (x, z) es su centro; `length` va a lo largo del borde. */
export interface Run {
  side: Side;
  /** Qué hay al otro lado. */
  over: Tile;
  sector: number;
  x: number;
  z: number;
  length: number;
}

const isFloor = (t: Tile): boolean => t === Tile.Main || t === Tile.Side;

/**
 * Bordes de todas las plataformas, con los tramos contiguos unidos en uno
 * solo: menos triángulos y luces continuas.
 */
export const findRuns = (level: Level): Run[] => {
  const { sectorOf } = level;
  const out: Run[] = [];
  const scan = (side: Side, dc: number, dr: number, along: 'c' | 'r'): void => {
    const outer = along === 'c' ? ROWS : COLS;
    const inner = along === 'c' ? COLS : ROWS;
    for (let o = 0; o < outer; o++) {
      let start = -1;
      let key = '';
      let info: Pick<Run, 'over' | 'sector'> | null = null;
      for (let i = 0; i <= inner; i++) {
        const [c, r] = along === 'c' ? [i, o] : [o, i];
        const here = i < inner && isFloor(tileAt(level, c, r));
        const over = here ? tileAt(level, c + dc, r + dr) : Tile.None;
        const next = here && !isFloor(over) ? `${over}/${sectorOf[r * COLS + c]}` : '';
        if (next === key) continue;
        if (key && info) {
          const length = (i - start) * CELL;
          const mid = (start + i) / 2;
          out.push({
            side, ...info, length,
            x: (along === 'c' ? mid : o + 0.5 + dc / 2) * CELL - HALF_W,
            z: (along === 'c' ? o + 0.5 + dr / 2 : mid) * CELL - HALF_D,
          });
        }
        key = next;
        start = i;
        info = next ? { over, sector: sectorOf[r * COLS + c]! } : null;
      }
    }
  };
  scan('n', 0, -1, 'c');
  scan('s', 0, 1, 'c');
  scan('w', -1, 0, 'r');
  scan('e', 1, 0, 'r');
  return out;
};
