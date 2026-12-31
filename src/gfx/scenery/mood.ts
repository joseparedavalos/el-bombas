import type { SectorId } from '../../game/level';

/** Ambiente de un distrito: bruma, cielo, sol y resplandor de la ciudad que hay debajo. */
export interface Mood {
  /** Bruma del abismo y fondo. */
  haze: number;
  /** Luz ambiente: desde arriba, desde abajo y su intensidad. */
  sky: number;
  ground: number;
  fill: number;
  /** Luz principal y su intensidad. */
  sun: number;
  key: number;
  /** Luces de la ciudad al fondo. */
  city: number;
}

export const MOODS: Record<SectorId, Mood> = {
  plaza: { haze: 0x0b1a30, sky: 0xa4c6ff, ground: 0x1c2c44, fill: 0.85, sun: 0xdce9ff, key: 2.5, city: 0x3aa8ff },
  neon: { haze: 0x1b0d30, sky: 0xbfa0ff, ground: 0x4a1748, fill: 0.95, sun: 0xd8d0ff, key: 1.9, city: 0xff4fd0 },
  helipuerto: { haze: 0x13253d, sky: 0xb4d4ff, ground: 0x24364e, fill: 0.95, sun: 0xf0f4ff, key: 2.8, city: 0x76b8ff },
  fundicion: { haze: 0x26110c, sky: 0xffc09a, ground: 0x4c1c0a, fill: 0.8, sun: 0xffdcc0, key: 2.2, city: 0xff7a2c },
  muelles: { haze: 0x1b1d1a, sky: 0xd8dcc4, ground: 0x3a3220, fill: 0.85, sun: 0xffeccb, key: 2.6, city: 0xffc04a },
  jardin: { haze: 0x092622, sky: 0xb4ffe0, ground: 0x123c30, fill: 0.8, sun: 0xeafff4, key: 1.85, city: 0x48ffb4 },
};
