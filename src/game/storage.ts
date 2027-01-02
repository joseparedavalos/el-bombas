const PREFIX = 'elbombas.';

/** localStorage puede lanzar (modo privado, iframes, cuota): el juego sigue igual. */
export const load = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
};

export const save = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* sin almacenamiento: se pierde al cerrar, nada más */
  }
};

export interface Best {
  score: number;
  wave: number;
}

export const loadBest = (): Best => {
  const b = load<Partial<Best>>('record', {});
  return { score: Number(b.score) || 0, wave: Number(b.wave) || 0 };
};
