import { CELL } from '../../game/config';
import { LEVEL, Tile } from '../../game/level';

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

const { cols, rows, halfW, halfD, tile, sectorOf } = LEVEL;

export const tileAt = (c: number, r: number): Tile => (c < 0 || r < 0 || c >= cols || r >= rows ? Tile.None : tile[r * cols + c]! as Tile);

const isFloor = (t: Tile): boolean => t === Tile.Main || t === Tile.Side;

/**
 * Bordes de todas las plataformas, con los tramos contiguos unidos en uno
 * solo: menos triángulos y luces continuas.
 */
export const findRuns = (): Run[] => {
  const out: Run[] = [];
  const scan = (side: Side, dc: number, dr: number, along: 'c' | 'r'): void => {
    const outer = along === 'c' ? rows : cols;
    const inner = along === 'c' ? cols : rows;
    for (let o = 0; o < outer; o++) {
      let start = -1;
      let key = '';
      let info: Pick<Run, 'over' | 'sector'> | null = null;
      for (let i = 0; i <= inner; i++) {
        const [c, r] = along === 'c' ? [i, o] : [o, i];
        const here = i < inner && isFloor(tileAt(c, r));
        const over = here ? tileAt(c + dc, r + dr) : Tile.None;
        const next = here && !isFloor(over) ? `${over}/${sectorOf[r * cols + c]}` : '';
        if (next === key) continue;
        if (key && info) {
          const length = (i - start) * CELL;
          const mid = (start + i) / 2;
          out.push({
            side, ...info, length,
            x: (along === 'c' ? mid : o + 0.5 + dc / 2) * CELL - halfW,
            z: (along === 'c' ? o + 0.5 + dr / 2 : mid) * CELL - halfD,
          });
        }
        key = next;
        start = i;
        info = next ? { over, sector: sectorOf[r * cols + c]! } : null;
      }
    }
  };
  scan('n', 0, -1, 'c');
  scan('s', 0, 1, 'c');
  scan('w', -1, 0, 'r');
  scan('e', 1, 0, 'r');
  return out;
};
