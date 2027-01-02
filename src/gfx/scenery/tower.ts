import { CELL } from '../../game/config';
import { COLS, HALF_D, HALF_W, Tile } from '../../game/level';
import type { Level, Prop } from '../../game/level';
import { seeded } from '../../game/math';

/** Metros libres detrás (al norte) de un objeto hasta el siguiente suelo que se puede pisar. */
const roomBehind = (p: Prop, { tile }: Level): number => {
  const c0 = Math.round((p.x + HALF_W) / CELL - p.w / 2);
  const r0 = Math.round((p.z + HALF_D) / CELL - p.d / 2);
  for (let n = 1; r0 - n >= 0; n++) {
    for (let c = c0 - 1; c <= c0 + p.w; c++) {
      const t = tile[(r0 - n) * COLS + c];
      if (t === Tile.Main || t === Tile.Side || t === Tile.Bridge) return (n - 1) * CELL;
    }
  }
  return 99;
};
/** Altura de la línea de visión de la cámara por metro de distancia. */
const SIGHT = 1.376;

/** Alto y fondo de un edificio, y el centro de ese fondo respecto a su huella. */
export const towerOf = (p: Prop, level: Level): { h: number; d: number; z: number } => {
  const rnd = seeded(p.seed * 31 + 7);
  const h = 6.6 + rnd() * 3.4;
  // Crece hacia el norte, fuera del suelo que se pisa: así parece un edificio y no un tabique.
  // Pero sin acercarse tanto al distrito de detrás como para taparlo.
  const extra = Math.max(0, Math.min(3.4 + rnd() * 1.6, roomBehind(p, level) - (h + 1.6) / SIGHT));
  const d = p.d * CELL + extra;
  return { h, d, z: (p.d * CELL - d) / 2 };
};
