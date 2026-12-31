import { load, save } from '../game/storage';

export interface QualityTier {
  name: 'ultra' | 'alta' | 'media' | 'baja';
  /** Tope del pixel ratio (nunca por encima de 2). */
  dpr: number;
  samples: number;
  bloom: boolean;
  shadow: 0 | 1024 | 2048;
}

export const TIERS: readonly QualityTier[] = [
  { name: 'ultra', dpr: 2, samples: 4, bloom: true, shadow: 2048 },
  { name: 'alta', dpr: 2, samples: 2, bloom: true, shadow: 1024 },
  { name: 'media', dpr: 1.5, samples: 0, bloom: true, shadow: 1024 },
  { name: 'baja', dpr: 1.15, samples: 0, bloom: false, shadow: 0 },
];

const WINDOW = 80;
const SETTLE = 40;

/** Elige el nivel inicial: ?q=ultra|alta|media|baja manda; luego lo aprendido; luego el tipo de dispositivo. */
export const initialTier = (mobile: boolean): { tier: number; locked: boolean } => {
  const forced = new URLSearchParams(location.search).get('q');
  const i = TIERS.findIndex((t) => t.name === forced);
  if (i >= 0) return { tier: i, locked: true };
  const saved = load<number>('calidad', -1);
  const base = mobile ? 1 : 0;
  return { tier: saved >= 0 && saved < TIERS.length ? Math.max(saved, base) : base, locked: false };
};

/**
 * Vigila el tiempo de fotograma y baja un escalón si el dispositivo no llega.
 * Si bajar no mejora nada (p. ej. el modo de bajo consumo de iOS limita a
 * 30 FPS), restaura el escalón anterior y deja de intervenir.
 */
export class FrameGovernor {
  private sum = 0;
  private frames = 0;
  private skip = SETTLE;
  private previousAvg = 0;

  constructor(private tier: number, private locked: boolean, private readonly apply: (tier: number) => void) {}

  sample(ms: number): void {
    if (this.locked || ms > 250) return;
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.sum += ms;
    if (++this.frames < WINDOW) return;
    const avg = this.sum / this.frames;
    this.sum = 0;
    this.frames = 0;

    if (this.previousAvg > 0) {
      const improved = avg < this.previousAvg * 0.9;
      this.previousAvg = 0;
      if (!improved && avg > 22) {
        this.locked = true;
        this.change(this.tier - 1);
        return;
      }
      save('calidad', this.tier);
    }
    if (avg > 22 && this.tier < TIERS.length - 1) {
      this.previousAvg = avg;
      this.change(this.tier + 1);
    }
  }

  private change(tier: number): void {
    this.tier = tier;
    this.skip = SETTLE;
    this.apply(tier);
  }
}
