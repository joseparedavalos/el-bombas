import type { LevelId, SectorId } from '../game/level';
import { rand } from '../game/math';
import type { AudioEngine } from './AudioEngine';

/** Capas que suenan: 0 menú · 1 respiro entre oleadas · 2 combate · 3 mini-jefe. */
export type MusicLevel = 0 | 1 | 2 | 3;

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

interface Bar {
  readonly root: number;
  readonly chord: readonly [number, number, number, number];
}
/** Ocho compases por capa y el dibujo del bajo (semitonos; -1 = silencio). */
interface Theme {
  /** Negras por minuto. */
  readonly bpm: number;
  readonly calm: readonly Bar[];
  readonly fury: readonly Bar[];
  readonly bass: readonly number[];
  readonly bassFury: readonly number[];
  /** Melodía punteada, una nota por corchea (semitonos sobre la tónica): dos compases que responden a otros dos. */
  readonly pluck?: readonly number[];
}

/** La menor, oscuro y con empuje. */
const CALM: readonly Bar[] = [
  { root: 33, chord: [0, 3, 7, 10] }, { root: 33, chord: [0, 3, 7, 12] },
  { root: 29, chord: [0, 4, 7, 11] }, { root: 31, chord: [0, 4, 7, 9] },
  { root: 33, chord: [0, 3, 7, 10] }, { root: 36, chord: [0, 4, 7, 11] },
  { root: 38, chord: [0, 3, 7, 10] }, { root: 28, chord: [0, 4, 7, 10] },
];
/** Frigio: el semitono constante da la tensión del mini-jefe. */
const FURY: readonly Bar[] = [
  { root: 28, chord: [0, 3, 7, 12] }, { root: 28, chord: [0, 3, 7, 10] },
  { root: 29, chord: [0, 4, 7, 11] }, { root: 28, chord: [0, 3, 6, 10] },
  { root: 28, chord: [0, 3, 7, 12] }, { root: 31, chord: [0, 4, 7, 10] },
  { root: 29, chord: [0, 4, 7, 11] }, { root: 34, chord: [0, 4, 7, 10] },
];
/** Acordes abiertos que se quedan flotando: arriba no hay suelo. */
const ORBIT: readonly Bar[] = [
  { root: 33, chord: [0, 3, 7, 14] }, { root: 33, chord: [0, 5, 7, 14] },
  { root: 29, chord: [0, 4, 7, 14] }, { root: 29, chord: [0, 4, 6, 11] },
  { root: 38, chord: [0, 3, 7, 14] }, { root: 38, chord: [0, 3, 9, 12] },
  { root: 34, chord: [0, 4, 7, 11] }, { root: 28, chord: [0, 5, 7, 10] },
];
/** Tritonos sobre un pedal que apenas se mueve: algo muy grande nada debajo. */
const ABYSS: readonly Bar[] = [
  { root: 26, chord: [0, 3, 7, 12] }, { root: 26, chord: [0, 3, 6, 12] },
  { root: 27, chord: [0, 4, 7, 11] }, { root: 26, chord: [0, 3, 6, 9] },
  { root: 26, chord: [0, 3, 7, 12] }, { root: 32, chord: [0, 4, 7, 10] },
  { root: 29, chord: [0, 3, 6, 9] }, { root: 33, chord: [0, 4, 7, 10] },
];
/** Neón y lluvia: acordes con novena sobre un bajo que no para. */
const NIGHT: readonly Bar[] = [
  { root: 33, chord: [0, 3, 7, 14] }, { root: 33, chord: [0, 3, 7, 10] },
  { root: 29, chord: [0, 4, 7, 14] }, { root: 31, chord: [0, 4, 7, 14] },
  { root: 33, chord: [0, 3, 7, 14] }, { root: 28, chord: [0, 3, 7, 10] },
  { root: 26, chord: [0, 3, 7, 14] }, { root: 28, chord: [0, 4, 7, 10] },
];
/** Cuartas y segundas menores: un templo lleno de servidores. */
const SHRINE: readonly Bar[] = [
  { root: 28, chord: [0, 5, 7, 12] }, { root: 28, chord: [0, 1, 7, 12] },
  { root: 29, chord: [0, 4, 7, 11] }, { root: 28, chord: [0, 5, 8, 12] },
  { root: 28, chord: [0, 3, 7, 12] }, { root: 33, chord: [0, 3, 7, 8] },
  { root: 29, chord: [0, 4, 7, 12] }, { root: 35, chord: [0, 1, 5, 8] },
];

const THEMES: Record<LevelId, Theme> = {
  ciudad: {
    bpm: 124, calm: CALM, fury: FURY,
    bass: [0, -1, 0, 12, -1, 0, -1, 0, 0, -1, 12, 0, -1, 0, 10, 7],
    bassFury: [0, 0, 12, 0, 1, 0, 12, 0, 0, 0, 12, 0, 1, 0, 3, 1],
  },
  estacion: {
    bpm: 124, calm: ORBIT, fury: ABYSS,
    bass: [0, -1, -1, 0, -1, -1, 12, -1, 0, -1, -1, 7, -1, 0, 12, -1],
    bassFury: [0, 0, -1, 0, 12, -1, 0, 6, 0, 0, -1, 0, 12, -1, 7, 6],
  },
  barrio: {
    // El tempo de la pista de baile (`BEAT`): allí el suelo golpea con la música.
    bpm: 128, calm: NIGHT, fury: SHRINE,
    bass: [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 12],
    bassFury: [0, 0, 0, 12, 0, 0, 13, 12, 0, 0, 0, 12, 0, 1, 13, 12],
    pluck: [
      19, -1, 15, 14, -1, 12, -1, 7, 12, -1, -1, 14, 15, -1, -1, -1,
      19, -1, 20, 19, -1, 15, -1, 14, 12, -1, 8, -1, 7, -1, -1, -1,
    ],
  },
};
const ARP = [0, 2, 1, 3, 2, 0, 3, 1, 0, 2, 1, 3, 2, 3, 1, 2];

/** Acento de cada distrito: tono, timbre y dibujo del arpegio (-1 = silencio). */
interface Accent {
  readonly key: number;
  readonly wave: OscillatorType;
  readonly arp: readonly number[];
  /** Golpes de yunque a contratiempo. */
  readonly clang?: boolean;
}
const ACCENTS: Record<SectorId, Accent> = {
  plaza: { key: 0, wave: 'square', arp: ARP },
  neon: { key: 3, wave: 'square', arp: [0, 1, 2, 3, 0, 1, 2, 3, 1, 2, 3, 0, 1, 2, 3, 2] },
  helipuerto: { key: 5, wave: 'triangle', arp: [0, -1, 2, -1, 3, -1, 1, -1, 2, -1, 3, -1, 0, -1, 2, 3] },
  fundicion: { key: 1, wave: 'sawtooth', arp: [0, 0, -1, 1, 0, -1, 0, 2, 0, 0, -1, 1, 3, -1, 2, 1], clang: true },
  muelles: { key: -2, wave: 'square', arp: [0, -1, -1, 2, -1, -1, 3, -1, 1, -1, -1, 2, -1, 3, -1, 2] },
  jardin: { key: 7, wave: 'sine', arp: [3, 2, 1, 0, 3, 1, 2, 0, 3, 2, 1, 2, 3, 0, 2, 1] },
  hangar: { key: -4, wave: 'sawtooth', arp: [0, -1, 0, 2, -1, 0, 3, -1, 0, -1, 0, 2, -1, 1, 3, 2] },
  montaje: { key: -2, wave: 'square', arp: [0, 0, 1, 0, 2, 0, 1, 0, 0, 0, 1, 0, 3, 0, 2, 0], clang: true },
  solar: { key: 3, wave: 'triangle', arp: [0, 1, 2, 3, 2, 1, 0, -1, 1, 2, 3, 2, 1, 0, -1, 2] },
  criolab: { key: 6, wave: 'sine', arp: [3, -1, 2, -1, 3, -1, 1, 2, 3, -1, 0, -1, 2, 3, 1, -1] },
  nucleo: { key: -5, wave: 'sawtooth', arp: [0, 1, 0, 3, 0, 2, 0, 1, 0, 3, 0, 2, 1, 0, 3, 2] },
  mercado: { key: 0, wave: 'sawtooth', arp: [0, -1, 2, 3, -1, 2, 0, -1, 1, -1, 2, 3, -1, 1, 2, -1] },
  anden: { key: -2, wave: 'square', arp: [0, 1, 2, 0, 1, 2, 0, 1, 3, 1, 2, 3, 1, 2, 3, 2], clang: true },
  club: { key: 3, wave: 'sawtooth', arp: [0, 0, 3, 0, 0, 2, 0, 0, 3, 0, 0, 2, 0, 3, 2, 1] },
  azoteas: { key: 5, wave: 'square', arp: [3, -1, -1, 2, -1, -1, 1, -1, 3, -1, -1, 2, -1, 0, -1, 1] },
  cima: { key: -4, wave: 'sawtooth', arp: [0, 1, 0, 2, 0, 3, 0, 2, 0, 1, 0, 2, 0, 3, 2, 1] },
};

/**
 * Banda sonora generativa: un secuenciador de 16 pasos que programa notas unas
 * décimas por delante del reloj de audio y añade o quita capas según la acción.
 */
export class Music {
  level: MusicLevel = 0;
  /** Distrito en el que se está; el cambio de tono espera al siguiente compás. */
  place: SectorId = 'plaza';
  /** Nivel en el que se está: cambia la armonía y el bajo. */
  stage: LevelId = 'ciudad';
  private accent = ACCENTS.plaza;
  private theme = THEMES.ciudad;
  private playing = false;
  private step = 0;
  private next = 0;
  private bus: GainNode | null = null;
  private pump!: GainNode;
  private echo!: DelayNode;

  constructor(private readonly a: AudioEngine) {}

  /** Duración de una semicorchea. */
  private get beatStep(): number {
    return 60 / this.theme.bpm / 4;
  }

  /** Negras que lleva sonando la frase, para que lo que baila vaya con ella; `null` si no suena nada. */
  get beat(): number | null {
    const { a } = this;
    return this.playing && a.ready ? (this.step - (this.next - a.now) / this.beatStep) / 4 : null;
  }

  /** Llamar cada fotograma. */
  update(): void {
    const { a } = this;
    if (!a.ready || !a.musicOn) {
      this.playing = false;
      return;
    }
    if (!this.bus) this.wire();
    if (!this.playing) {
      this.playing = true;
      this.next = a.now + 0.06;
    }
    // Tras un tirón no intenta recuperar las notas perdidas.
    if (this.next < a.now - 0.05) this.next = a.now + 0.03;
    while (this.next < a.now + 0.15) {
      this.play(this.step, this.next - a.now);
      this.step = (this.step + 1) % 128;
      this.next += this.beatStep;
    }
  }

  /** Vuelve al primer compás (arranque de partida). */
  restart(): void {
    this.step = 0;
    this.playing = false;
  }

  /** Deja programados `seconds` de música; solo para pruebas sin conexión. */
  renderAhead(seconds: number): void {
    if (!this.bus) this.wire();
    for (let t = 0.05; t < seconds; t += this.beatStep) {
      this.play(this.step, t);
      this.step = (this.step + 1) % 128;
    }
  }

  private wire(): void {
    const ctx = this.a.ctx!;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.33;
    this.bus.connect(this.a.music);
    // Todo menos la batería pasa por aquí: el bombo la hace "respirar".
    this.pump = ctx.createGain();
    this.pump.connect(this.bus);
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = this.beatStep * 3;
    const back = ctx.createGain();
    back.gain.value = 0.36;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    this.echo.connect(tone).connect(back).connect(this.echo);
    back.connect(this.pump);
  }

  private filtered(cut: number, q: number, to: AudioNode): BiquadFilterNode {
    const f = this.a.ctx!.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    f.Q.value = q;
    f.connect(to);
    return f;
  }

  private play(step: number, at: number): void {
    const { a, level } = this;
    const s = step % 16;
    const bar = Math.floor(step / 16);
    if (s === 0) {
      this.accent = level === 0 ? ACCENTS.plaza : ACCENTS[this.place];
      if (this.theme !== THEMES[this.stage]) {
        this.theme = THEMES[this.stage];
        this.echo.delayTime.setTargetAtTime(this.beatStep * 3, a.now, 0.05);
      }
    }
    const { key, wave, arp, clang } = this.accent;
    const { theme } = this;
    const STEP = this.beatStep;
    const { root: base, chord } = (level === 3 ? theme.fury : theme.calm)[bar]!;
    const root = base + key;
    const bus = this.bus!;
    const swell = 0.5 + 0.5 * Math.sin((step / 128) * Math.PI * 2);

    if (level >= 2) {
      const kick = level === 3 ? s % 4 === 0 || s === 14 : s % 4 === 0;
      if (kick) {
        a.tone(bus, { f: 165, to: 44, glide: 0.06, at, dur: 0.24, gain: 1 });
        a.noise(bus, { filter: 'highpass', f: 3000, at, dur: 0.012, gain: 0.3 });
        const g = this.pump.gain;
        const t = a.now + at;
        g.setValueAtTime(0.42, t);
        g.linearRampToValueAtTime(1, t + STEP * 2.6);
      }
      if (s === 4 || s === 12) {
        a.noise(bus, { filter: 'bandpass', f: 1900, q: 0.7, at, dur: 0.17, gain: 0.62 });
        a.tone(bus, { type: 'triangle', f: 210, to: 140, at, dur: 0.1, gain: 0.4 });
      }
      if (clang && (s === 6 || s === 14)) a.metal(bus, s === 6 ? 520 : 690, 0.13, 0.2, at);
      if (bar % 4 === 3 && s > 11) a.noise(bus, { filter: 'bandpass', f: 1200 + s * 160, q: 1, at, dur: 0.06, gain: 0.32 });
    }
    if (level >= 1) {
      const open = s % 4 === 2;
      if (open || level >= 2) a.noise(bus, { filter: 'highpass', f: 8200, at, dur: open ? 0.09 : 0.028, gain: (open ? 0.2 : 0.1) * rand(0.75, 1) });
    }

    // Bajo con filtro que se abre a lo largo de la frase.
    const b = (level === 3 ? theme.bassFury : theme.bass)[s]!;
    if (level >= 1 && b >= 0 && (level >= 2 || s % 4 === 0)) {
      const f = midi(root + b);
      const cut = level === 3 ? 900 + swell * 900 : 420 + swell * 520;
      const out = this.filtered(cut, 5, this.pump);
      a.tone(out, { type: 'sawtooth', f, at, dur: STEP * 1.5, gain: 0.42 });
      a.tone(out, { type: 'square', f: f / 2 < 30 ? f : f / 2, at, dur: STEP * 1.4, gain: 0.26 });
    }

    // Arpegio con eco.
    const pick = arp[s]!;
    if (pick >= 0 && (level !== 1 || s % 2 === 0)) {
      const c = chord[pick % chord.length]!;
      const f = midi(root + 36 + c);
      const gain = level === 0 ? 0.1 : level === 3 ? 0.12 : 0.085;
      if (level > 0 || s % 2 === 0) {
        const out = this.filtered(900 + swell * 2400, 2, this.pump);
        out.connect(this.echo);
        a.tone(out, { type: level === 0 ? 'triangle' : wave, f, at, dur: STEP * (level === 0 ? 3 : 1.3), gain: level === 0 ? 0.3 : gain });
      }
    }

    // Punteado de cuerda: ataque seco y dos voces casi iguales que se separan. Entra en la segunda mitad de la frase.
    const plucked = theme.pluck && s % 2 === 0 && (level === 3 || bar % 4 > 1) ? theme.pluck[((bar % 4) % 2) * 8 + s / 2 + (bar > 3 ? 16 : 0)]! : -1;
    if (plucked >= 0) {
      const f = midi((level === 3 ? 28 : 33) + key + 24 + plucked);
      const out = this.filtered(level === 0 ? 1500 : 2600, 1.2, this.pump);
      out.connect(this.echo);
      const gain = level === 0 ? 0.15 : 0.2;
      a.tone(out, { type: 'triangle', f: f * 1.012, to: f, glide: 0.03, at, dur: 0.62, gain });
      a.tone(out, { type: 'sawtooth', f, at, dur: 0.16, gain: gain * 0.5, detune: 6 });
      a.noise(out, { filter: 'bandpass', f: f * 3, q: 3, at, dur: 0.018, gain: gain * 1.4 });
    }

    // Colchón: un acorde por compás.
    if (s === 0) {
      const out = this.filtered(level === 0 ? 900 : 700 + swell * 500, 0.7, this.pump);
      for (const c of chord) {
        for (const detune of [-7, 7]) {
          a.tone(out, { type: 'sawtooth', f: midi(root + 24 + c), at, dur: STEP * 17, gain: level === 0 ? 0.075 : 0.05, attack: 0.35, detune });
        }
      }
    }
  }
}
