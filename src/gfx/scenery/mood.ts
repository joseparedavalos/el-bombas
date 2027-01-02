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
  /** Lluvia, de 0 a 1. */
  rain?: number;
}

/** La ciudad sin corriente: solo queda la claridad de la noche. */
export const BLACKOUT: Mood = { haze: 0x06070f, sky: 0x8c9ccc, ground: 0x0c0e1a, fill: 0.34, sun: 0xa8bcff, key: 0.75, city: 0x10131f, rain: 0.2 };
/** Barrio Cero sin el Shogun: deja de llover y el cielo aclara. */
export const DAWN: Mood = { haze: 0x1b1a3e, sky: 0xd2c4ff, ground: 0x3c3468, fill: 1, sun: 0xffdcc0, key: 2.3, city: 0x3fd8ff, rain: 0 };

export const MOODS: Record<SectorId, Mood> = {
  plaza: { haze: 0x0b1a30, sky: 0xa4c6ff, ground: 0x1c2c44, fill: 0.85, sun: 0xdce9ff, key: 2.5, city: 0x3aa8ff },
  neon: { haze: 0x1b0d30, sky: 0xbfa0ff, ground: 0x4a1748, fill: 0.95, sun: 0xd8d0ff, key: 1.9, city: 0xff4fd0 },
  helipuerto: { haze: 0x13253d, sky: 0xb4d4ff, ground: 0x24364e, fill: 0.95, sun: 0xf0f4ff, key: 2.8, city: 0x76b8ff },
  fundicion: { haze: 0x26110c, sky: 0xffc09a, ground: 0x4c1c0a, fill: 0.8, sun: 0xffdcc0, key: 2.2, city: 0xff7a2c },
  muelles: { haze: 0x1b1d1a, sky: 0xd8dcc4, ground: 0x3a3220, fill: 0.85, sun: 0xffeccb, key: 2.6, city: 0xffc04a },
  jardin: { haze: 0x092622, sky: 0xb4ffe0, ground: 0x123c30, fill: 0.8, sun: 0xeafff4, key: 1.85, city: 0x48ffb4 },

  hangar: { haze: 0x0a1020, sky: 0xc0d2ff, ground: 0x2c2632, fill: 0.85, sun: 0xfff0de, key: 2.6, city: 0x5a94ff },
  montaje: { haze: 0x0c111c, sky: 0xd4dcc0, ground: 0x2a2a1c, fill: 0.85, sun: 0xfff6dc, key: 2.45, city: 0x7fa8ff },
  solar: { haze: 0x060c1e, sky: 0x9db8ff, ground: 0x141d3c, fill: 0.78, sun: 0xffffff, key: 3.1, city: 0x4f8cff },
  criolab: { haze: 0x081722, sky: 0xc2f0ff, ground: 0x1c3a4a, fill: 0.9, sun: 0xe6faff, key: 2.05, city: 0x6fe0ff },
  nucleo: { haze: 0x120a24, sky: 0xc9acff, ground: 0x38195a, fill: 0.85, sun: 0xeadfff, key: 2.05, city: 0xb060ff },

  mercado: { haze: 0x190a26, sky: 0xb8a0ff, ground: 0x4c1642, fill: 0.85, sun: 0xd6ccff, key: 1.55, city: 0xff3f9a, rain: 0.85 },
  anden: { haze: 0x081624, sky: 0xa2d2ff, ground: 0x163446, fill: 0.85, sun: 0xd8eaff, key: 1.65, city: 0x2fd0ff, rain: 0.6 },
  club: { haze: 0x17082c, sky: 0xc2a4ff, ground: 0x401270, fill: 0.75, sun: 0xdccdff, key: 1.3, city: 0xb04dff, rain: 0 },
  azoteas: { haze: 0x11121f, sky: 0xaab8e0, ground: 0x2e2c3c, fill: 0.85, sun: 0xe0e6ff, key: 1.75, city: 0xffc83a, rain: 1 },
  cima: { haze: 0x1c0711, sky: 0xffa8ac, ground: 0x4e0e1a, fill: 0.8, sun: 0xffd8d0, key: 1.65, city: 0xff2a48, rain: 0.45 },
};
