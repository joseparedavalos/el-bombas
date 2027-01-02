import { clamp, rand } from '../game/math';
import { load, save } from '../game/storage';

export interface Tone {
  type?: OscillatorType;
  /** Frecuencia inicial y final (Hz). */
  f: number;
  to?: number;
  /** Tiempo en llegar a `to`; por defecto, toda la duración. */
  glide?: number;
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
  detune?: number;
}

export interface Noise {
  filter: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
  /** Ruido marrón: retumbe grave en vez de siseo. */
  brown?: boolean;
}

/**
 * Grafo de Web Audio y pequeñas piezas de síntesis. Todo se genera al vuelo:
 * no hay ni un archivo de sonido.
 *
 *   voz → panorámica → sfx ─┬───────────────→ compresor → limitador → salida
 *                           └→ reverberación ↗
 *                 música ──────────────────↗
 */
export class AudioEngine {
  ctx: BaseAudioContext | null = null;
  music!: GainNode;
  private sfx!: GainNode;
  private master!: GainNode;
  private room!: GainNode;
  private white!: AudioBuffer;
  private brown!: AudioBuffer;
  private _muted = load('silencio', false);
  private _musicOn = load('musica', true);
  private readonly last = new Map<string, number>();

  // ------------------------------------------------------------- ciclo de vida

  /**
   * Los móviles solo permiten sonido tras un gesto. Se escucha siempre, no solo
   * la primera vez: iOS vuelve a cortar el audio tras una llamada o un bloqueo.
   */
  attach(target: Window): void {
    const wake = (): void => this.unlock();
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
      target.addEventListener(type, wake, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      const ctx = this.ctx;
      if (!(ctx instanceof AudioContext)) return;
      if (document.hidden) void ctx.suspend().catch(() => {});
      else void ctx.resume().catch(() => {});
    });
  }

  private unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.build(new Ctor({ latencyHint: 'interactive' }));
      } catch {
        return;
      }
    }
    const ctx = this.ctx as unknown as AudioContext;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
      // Safari antiguo no se despierta hasta que suena un búfer dentro del gesto.
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050);
      s.connect(ctx.destination);
      s.start();
    }
  }

  /** Construye el grafo (también sobre un OfflineAudioContext en las pruebas). */
  build(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this._muted ? 0 : 0.9;
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -17;
    squash.knee.value = 16;
    squash.ratio.value = 5;
    squash.attack.value = 0.004;
    squash.release.value = 0.16;
    const limit = ctx.createWaveShaper();
    limit.curve = saturation(1.35);
    this.master.connect(squash).connect(limit).connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.85;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = this._musicOn ? 1 : 0;
    this.music.connect(this.master);

    this.white = this.noiseBuffer(2, false);
    this.brown = this.noiseBuffer(2, true);
    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(1.25);
    this.room = ctx.createGain();
    this.room.gain.value = 0.55;
    this.room.connect(reverb).connect(this.master);
  }

  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** ¿Merece la pena programar sonidos ahora mismo? */
  get ready(): boolean {
    return this.ctx !== null && !this._muted && this.ctx.state === 'running';
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(v: boolean) {
    this._muted = v;
    save('silencio', v);
    if (this.ctx) this.master.gain.setTargetAtTime(v ? 0 : 0.9, this.now, 0.02);
  }

  get musicOn(): boolean {
    return this._musicOn;
  }

  set musicOn(v: boolean) {
    this._musicOn = v;
    save('musica', v);
    if (this.ctx) this.music.gain.setTargetAtTime(v ? 1 : 0, this.now, 0.05);
  }

  /** Agacha la música un instante para que respiren las explosiones. */
  duck(amount: number, seconds: number): void {
    if (!this._musicOn) return;
    const g = this.music.gain;
    const t = this.now;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1 - amount, t, 0.008);
    g.setTargetAtTime(1, t + seconds, 0.14);
  }

  /** Limita la repetición: true si han pasado `gap` segundos desde el último. */
  every(key: string, gap: number): boolean {
    const t = this.now;
    if (t - (this.last.get(key) ?? -1) < gap) return false;
    this.last.set(key, t);
    return true;
  }

  // ------------------------------------------------------------------ síntesis

  /** Salida de una voz con volumen, panorámica y envío a reverberación. */
  voice(gain = 1, pan = 0, wet = 0.15): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = gain;
    let out: AudioNode = g;
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      out = g.connect(p);
    }
    out.connect(this.sfx);
    if (wet > 0) {
      const send = ctx.createGain();
      send.gain.value = wet;
      out.connect(send).connect(this.room);
    }
    return g;
  }

  tone(out: AudioNode, s: Tone): void {
    const ctx = this.ctx!;
    const t = this.now + (s.at ?? 0);
    const o = ctx.createOscillator();
    o.type = s.type ?? 'sine';
    if (s.detune) o.detune.value = s.detune;
    o.frequency.setValueAtTime(s.f, t);
    if (s.to !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(1, s.to), t + (s.glide ?? s.dur));
    o.connect(this.envelope(out, t, s.gain, s.attack ?? 0.002, s.dur));
    o.start(t);
    o.stop(t + s.dur + 0.03);
  }

  noise(out: AudioNode, s: Noise): void {
    const ctx = this.ctx!;
    const t = this.now + (s.at ?? 0);
    const n = ctx.createBufferSource();
    n.buffer = s.brown ? this.brown : this.white;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = s.filter;
    f.Q.value = s.q ?? 0.8;
    f.frequency.setValueAtTime(s.f, t);
    if (s.to !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, s.to), t + s.dur);
    n.connect(f).connect(this.envelope(out, t, s.gain, s.attack ?? 0.001, s.dur));
    n.start(t, rand(0, 1.8));
    n.stop(t + s.dur + 0.03);
  }

  /** Golpe metálico: parciales inarmónicos que se apagan a distinta velocidad. */
  metal(out: AudioNode, f: number, gain: number, dur: number, at = 0): void {
    const partials = [[1, 1, 1], [2.76, 0.62, 0.6], [5.4, 0.42, 0.38], [8.93, 0.25, 0.22]] as const;
    for (const [ratio, level, length] of partials) {
      this.tone(out, { type: ratio === 1 ? 'triangle' : 'sine', f: f * ratio, gain: gain * level, dur: dur * length, at, attack: 0.001 });
    }
  }

  private envelope(out: AudioNode, t: number, gain: number, attack: number, dur: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(attack + 0.005, dur));
    g.connect(out);
    return g;
  }

  /** Saturación suave: engorda los graves para que se oigan en altavoces de móvil. */
  drive(out: AudioNode, amount: number): AudioNode {
    const w = this.ctx!.createWaveShaper();
    w.curve = saturation(amount);
    w.connect(out);
    return w;
  }

  private noiseBuffer(seconds: number, brown: boolean): AudioBuffer {
    const ctx = this.ctx!;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = b.getChannelData(0);
    let v = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      v = (v + 0.02 * w) / 1.02;
      d[i] = brown ? v * 3.5 : w;
    }
    return b;
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        // Se oscurece al apagarse, como una nave industrial.
        const a = 0.65 - 0.55 * k;
        low += a * ((Math.random() * 2 - 1) - low);
        d[i] = low * Math.pow(1 - k, 3.2) * 0.5;
      }
    }
    return b;
  }
}

const curves = new Map<number, Float32Array<ArrayBuffer>>();

const saturation = (amount: number): Float32Array<ArrayBuffer> => {
  const cached = curves.get(amount);
  if (cached) return cached;
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  curves.set(amount, c);
  return c;
};
