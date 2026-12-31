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
/** Por encima de esta media (ms) no se está llegando a 60 FPS de forma estable. */
const TOO_SLOW = 20;
/** Lo aprendido caduca: un mal rato no debe castigar al dispositivo para siempre. */
const REMEMBER = 48 * 3600 * 1000;

interface Learned {
  tier: number;
  at: number;
}

/** Elige el nivel inicial: ?q=ultra|alta|media|baja manda; luego lo aprendido; luego el tipo de dispositivo. */
export const initialTier = (mobile: boolean): { tier: number; locked: boolean } => {
  const forced = new URLSearchParams(location.search).get('q');
  const i = TIERS.findIndex((t) => t.name === forced);
  if (i >= 0) return { tier: i, locked: true };
  const base = mobile ? 1 : 0;
  const saved = load<Learned | null>('calidad', null);
  if (!saved || !(saved.tier > base && saved.tier < TIERS.length)) return { tier: base, locked: false };
  const fresh = Date.now() - saved.at < REMEMBER;
  return { tier: fresh ? saved.tier : saved.tier - 1, locked: false };
};

/**
 * Vigila el tiempo de fotograma y baja de escalón si el dispositivo no llega.
 *
 * Con sincronía vertical, pasar de 30 ms a 20 ms de trabajo puede no notarse:
 * por eso sigue bajando hasta ver mejora. Si ni el último escalón ayuda es que
 * hay un tope externo (el modo de bajo consumo de iOS limita a 30 FPS), así que
 * devuelve la calidad inicial y deja de intervenir.
 */
export class FrameGovernor {
  private sum = 0;
  private frames = 0;
  private skip = SETTLE;
  /** Desde dónde se empezó a bajar y con qué media. */
  private probe: { from: number; avg: number } | null = null;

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

    const { probe } = this;
    if (probe && (avg <= TOO_SLOW || avg < probe.avg * 0.85)) {
      this.probe = null;
      save('calidad', { tier: this.tier, at: Date.now() } satisfies Learned);
    }
    if (avg <= TOO_SLOW) return;
    if (this.tier < TIERS.length - 1) {
      this.probe ??= { from: this.tier, avg };
      this.change(this.tier + 1);
    } else if (this.probe) {
      this.locked = true;
      this.change(this.probe.from);
    }
  }

  private change(tier: number): void {
    this.tier = tier;
    this.skip = SETTLE;
    this.apply(tier);
  }
}
