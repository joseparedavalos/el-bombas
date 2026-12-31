import type { PowerKind } from '../entities/PowerUp';
import type { Robot } from '../entities/robots/Robot';
import { clamp, clamp01, lerp, rand } from '../game/math';
import type { World } from '../game/World';
import type { Blast } from '../systems/BombSystem';
import type { AudioEngine } from './AudioEngine';

const note = (semitones: number, base = 220): number => base * Math.pow(2, semitones / 12);
/** Pentatónica menor: cualquier cadena suena afinada con la música. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31, 34, 36];

/** Un sonido por cada hecho de la simulación. En la demo del menú, silencio. */
export class Sfx {
  /** Explosiones casi simultáneas: se reparten el volumen. */
  private crowd = 0;
  private lastBlast = 0;

  constructor(private readonly world: World, private readonly a: AudioEngine) {
    this.subscribe();
  }

  /** Volumen y panorámica según la posición respecto al jugador. */
  private at(x: number, z: number, gain = 1, wet = 0.15): GainNode {
    const p = this.world.player;
    const dx = x - p.x;
    const d = Math.hypot(dx, z - p.z);
    return this.a.voice(gain / (1 + d * 0.055), clamp(dx / 13, -0.75, 0.75), wet);
  }

  private get live(): boolean {
    return this.a.ready && !this.world.demo;
  }

  private subscribe(): void {
    const { a } = this;
    const { bus } = this.world;
    const on: typeof bus.on = (type, fn) => bus.on(type, (e) => {
      if (this.live) fn(e);
    });

    on('blast', (b) => this.explosion(b));

    // Disparo seco de lanzaminas: chasquido, tubo resonante y golpe de retroceso.
    on('bomb:throw', ({ bomb }) => {
      const v = a.voice(bomb.mega ? 1.15 : 0.9, 0, 0.12);
      const k = bomb.mega ? 0.72 : rand(0.95, 1.05);
      a.noise(v, { filter: 'highpass', f: 2600, dur: 0.022, gain: 0.5 });
      a.tone(v, { f: 330 * k, to: 62 * k, glide: 0.07, dur: 0.15, gain: 0.95 });
      a.noise(v, { filter: 'bandpass', f: 620 * k, to: 240 * k, q: 3.2, dur: 0.12, gain: 0.85 });
      a.tone(v, { type: 'square', f: 1500, to: 700, at: 0.085, dur: 0.018, gain: 0.07 });
    });

    on('bomb:stick', ({ bomb, on: where }) => {
      const v = this.at(bomb.x, bomb.z, where === 'robot' ? 0.75 : 0.5, 0.25);
      if (where === 'robot') {
        a.metal(v, 1180 * rand(0.94, 1.08), 0.36, 0.34);
        a.metal(v, 1770 * rand(0.96, 1.06), 0.16, 0.18, 0.035);
        a.noise(v, { filter: 'highpass', f: 4200, dur: 0.016, gain: 0.5 });
      } else {
        a.metal(v, 430 * rand(0.94, 1.06), 0.3, 0.13);
        a.noise(v, { filter: 'lowpass', f: 900, dur: 0.05, gain: 0.45 });
      }
    });

    on('bomb:beep', ({ bomb, urgency }) => {
      if (!a.every('beep', 0.045)) return;
      const f = lerp(1080, 2250, Math.pow(urgency, 1.6));
      const v = this.at(bomb.x, bomb.z, 0.11 + 0.13 * urgency, 0.05);
      a.tone(v, { type: 'square', f, dur: lerp(0.07, 0.035, urgency), gain: 0.6 });
      a.tone(v, { f: f * 2, dur: 0.03, gain: 0.35 });
    });

    on('bomb:detonate', () => {
      const v = a.voice(0.5, 0, 0);
      a.tone(v, { type: 'square', f: 1900, dur: 0.028, gain: 0.3 });
      a.tone(v, { type: 'square', f: 2850, at: 0.03, dur: 0.03, gain: 0.3 });
      a.noise(v, { filter: 'highpass', f: 3500, dur: 0.012, gain: 0.7 });
    });

    on('bomb:denied', () => {
      if (!a.every('denied', 0.16)) return;
      const v = a.voice(0.4, 0, 0);
      for (const at of [0, 0.075]) a.tone(v, { type: 'square', f: 150, to: 120, at, dur: 0.055, gain: 0.45 });
    });

    // Cada eslabón sube una nota: se oye crecer la cadena.
    on('chain:step', ({ count, x, z }) => {
      const f = note(SCALE[Math.min(SCALE.length - 1, count - 2)]!, 330);
      const v = this.at(x, z, 0.42, 0.45);
      a.tone(v, { type: 'triangle', f, dur: 0.42, gain: 0.55 });
      a.tone(v, { type: 'sawtooth', f: f * 1.005, to: f, dur: 0.16, gain: 0.16 });
      a.tone(v, { f: f * 2, dur: 0.3, gain: 0.3 });
    });

    on('overload', ({ count, robot }) => {
      const v = this.at(robot.x, robot.z, 0.85, 0.35);
      const w = a.drive(v, 2.5);
      const base = 55 * Math.pow(2, Math.min(4, count) / 12);
      for (const [r, d] of [[1, 0], [1.5, 6], [2, -7], [3, 4]] as const) {
        a.tone(w, { type: 'sawtooth', f: base * r * 1.6, to: base * r, glide: 0.16, dur: 0.75, gain: 0.2, detune: d });
      }
      a.tone(v, { type: 'triangle', f: 600, to: 2400, dur: 0.22, gain: 0.2 });
    });

    on('player:dash', () => {
      const v = a.voice(0.75, 0, 0.12);
      a.noise(v, { filter: 'bandpass', f: 520, to: 2900, q: 1.1, dur: 0.13, gain: 0.75, attack: 0.012 });
      a.noise(v, { filter: 'bandpass', f: 2600, to: 420, q: 1.1, at: 0.09, dur: 0.2, gain: 0.5, attack: 0.02 });
      a.tone(v, { f: 190, to: 520, dur: 0.12, gain: 0.3 });
    });

    on('player:hurt', ({ amount }) => {
      const v = a.voice(0.95, 0, 0.1);
      const w = a.drive(v, 3);
      a.tone(w, { type: 'sawtooth', f: 260, to: 70, dur: 0.24, gain: 0.4 + amount * 0.008 });
      a.noise(w, { filter: 'lowpass', f: 1800, to: 300, dur: 0.18, gain: 0.5 });
      a.metal(v, 560, 0.2, 0.2);
      for (const at of [0.1, 0.2]) a.tone(v, { type: 'square', f: 740, at, dur: 0.06, gain: 0.13 });
      a.duck(0.5, 0.25);
    });

    on('player:shield', () => {
      const v = a.voice(0.85, 0, 0.45);
      for (let i = 0; i < 7; i++) a.tone(v, { f: rand(1700, 5200), at: i * 0.016, dur: rand(0.1, 0.36), gain: 0.13 });
      a.noise(v, { filter: 'highpass', f: 3000, dur: 0.22, gain: 0.4 });
      a.tone(v, { type: 'triangle', f: 900, to: 140, dur: 0.32, gain: 0.4 });
    });

    on('player:danger', ({ level }) => {
      if (level !== 2 || !a.every('danger', 0.34)) return;
      const v = a.voice(0.34, 0, 0.05);
      a.tone(v, { type: 'square', f: 1174, dur: 0.07, gain: 0.4 });
      a.tone(v, { type: 'square', f: 880, at: 0.08, dur: 0.08, gain: 0.4 });
    });

    on('player:heal', () => {
      const v = a.voice(0.4, 0, 0.4);
      [0, 4, 7, 12].forEach((s, i) => a.tone(v, { type: 'triangle', f: note(s, 440), at: 0.25 + i * 0.07, dur: 0.3, gain: 0.35 }));
    });

    on('player:death', () => {
      const v = a.voice(1.1, 0, 0.5);
      const w = a.drive(v, 2.4);
      a.tone(w, { type: 'sawtooth', f: 420, to: 34, dur: 1.5, gain: 0.45 });
      a.tone(w, { type: 'square', f: 210, to: 26, dur: 1.7, gain: 0.25 });
      a.noise(w, { filter: 'lowpass', f: 3800, to: 70, dur: 1.4, gain: 0.8 });
      a.duck(0.9, 1.6);
    });

    on('robot:kill', ({ robot }) => this.wreck(robot));
    on('robot:hit', ({ robot, blocked }) => {
      if (blocked) {
        const v = this.at(robot.x, robot.z, 0.7, 0.35);
        a.metal(v, 310, 0.5, 0.5);
        a.tone(v, { type: 'triangle', f: 1500, to: 480, dur: 0.18, gain: 0.25 });
      } else if (robot.hp > 0 && a.every('hit', 0.05)) {
        a.metal(this.at(robot.x, robot.z, 0.35, 0.1), 640 * rand(0.9, 1.1), 0.3, 0.14);
      }
    });
    on('robot:spawn', ({ robot }) => {
      if (robot.boss) return;
      if (!a.every('spawn', 0.07)) return;
      const v = this.at(robot.x, robot.z, 0.3, 0.4);
      a.tone(v, { type: 'sawtooth', f: 130, to: 900, dur: 0.18, gain: 0.25 });
      a.tone(v, { f: 1500, to: 360, at: 0.1, dur: 0.22, gain: 0.3 });
    });
    on('robot:alert', ({ robot, kind }) => this.alert(robot, kind));

    on('crate:break', ({ x, z, barrel }) => {
      if (barrel || !a.every('crate', 0.03)) return;
      const v = this.at(x, z, 0.5, 0.12);
      a.noise(v, { filter: 'bandpass', f: 1500 * rand(0.8, 1.2), to: 500, q: 1.4, dur: 0.14, gain: 0.7 });
      a.metal(v, 260 * rand(0.85, 1.2), 0.3, 0.18);
      a.tone(v, { f: 170, to: 60, dur: 0.12, gain: 0.5 });
    });
    on('crate:land', ({ x, z }) => {
      if (!a.every('land', 0.04)) return;
      const v = this.at(x, z, 0.42, 0.25);
      a.tone(v, { f: 130, to: 42, dur: 0.2, gain: 0.8 });
      a.metal(v, 215 * rand(0.9, 1.15), 0.26, 0.2);
    });
    on('projectile:block', ({ x, z }) => {
      if (a.every('block', 0.06)) a.metal(this.at(x, z, 0.2, 0.1), 900, 0.3, 0.08);
    });

    on('power:spawn', ({ x, z }) => {
      const v = this.at(x, z, 0.28, 0.4);
      a.tone(v, { type: 'triangle', f: 880, to: 1760, dur: 0.18, gain: 0.4 });
    });
    on('power:pick', ({ kind }) => this.power(kind));

    on('aim:lock', () => {
      if (a.every('lock', 0.14)) a.tone(a.voice(0.1, 0, 0), { type: 'square', f: 2100, to: 2600, dur: 0.028, gain: 0.4 });
    });

    on('wave:start', ({ boss }) => {
      const v = a.voice(0.6, 0, 0.5);
      if (boss) {
        const w = a.drive(v, 2);
        for (let i = 0; i < 3; i++) {
          a.tone(w, { type: 'sawtooth', f: 196, to: 294, glide: 0.35, at: i * 0.62, dur: 0.58, gain: 0.24, attack: 0.05 });
          a.tone(w, { type: 'sawtooth', f: 98, to: 147, glide: 0.35, at: i * 0.62, dur: 0.58, gain: 0.24, attack: 0.05 });
        }
        a.duck(0.6, 1.7);
      } else {
        [[0, 0], [7, 0.13], [12, 0.26]].forEach(([s, at]) => {
          a.tone(v, { type: 'sawtooth', f: note(s!), at: at!, dur: 0.34, gain: 0.2, attack: 0.008 });
          a.tone(v, { type: 'square', f: note(s! + 12), at: at!, dur: 0.22, gain: 0.1 });
        });
      }
    });
    on('wave:clear', () => {
      const v = a.voice(0.55, 0, 0.5);
      [0, 3, 7, 12, 15, 19].forEach((s, i) => {
        a.tone(v, { type: 'triangle', f: note(s + 12), at: i * 0.075, dur: 0.42, gain: 0.32 });
        a.tone(v, { type: 'square', f: note(s + 24), at: i * 0.075, dur: 0.1, gain: 0.07 });
      });
    });
    on('boss:spawn', ({ robot }) => {
      const v = this.at(robot.x, robot.z, 1, 0.6);
      const w = a.drive(v, 3);
      a.tone(w, { type: 'sawtooth', f: 48, to: 110, glide: 1.8, dur: 2.4, gain: 0.35, attack: 0.4 });
      a.noise(w, { filter: 'lowpass', f: 160, to: 900, brown: true, dur: 2.2, gain: 0.7, attack: 0.5 });
      a.tone(w, { f: 120, to: 30, at: 2.1, dur: 0.9, gain: 1 });
      a.noise(v, { filter: 'lowpass', f: 2600, to: 120, at: 2.1, dur: 0.8, gain: 0.8 });
    });
    on('boss:kill', () => {
      const v = a.voice(0.75, 0, 0.6);
      [0, 7, 12, 16, 19, 24].forEach((s, i) => a.tone(v, { type: 'sawtooth', f: note(s), at: 0.95 + i * 0.09, dur: 0.75, gain: 0.15 }));
      a.duck(0.75, 1.6);
    });
  }

  // ----------------------------------------------------------- sonidos grandes

  private explosion(b: Blast): void {
    const { a } = this;
    const t = a.now;
    this.crowd = t - this.lastBlast < 0.07 ? this.crowd + 1 : 0;
    this.lastBlast = t;
    if (this.crowd > 6) return;
    const small = b.kind === 'boss';
    const size = clamp01((b.radius - 1.5) / 3.8);
    // La cadena sube de tono eslabón a eslabón.
    const k = Math.pow(2, Math.min(12, b.depth * 1.4) / 12) * rand(0.96, 1.04) * lerp(1.16, 0.74, size);
    const v = this.at(b.x, b.z, (small ? 0.55 : 0.95 + size * 0.35) * Math.pow(0.84, this.crowd), 0.3 + size * 0.25);
    const w = a.drive(v, 2.6);
    a.noise(v, { filter: 'highpass', f: 1700, dur: 0.035, gain: 0.75 });
    a.tone(w, { f: 175 * k, to: 36 * k, glide: 0.22, dur: 0.42 + size * 0.3, gain: 0.95 });
    a.noise(w, { filter: 'lowpass', f: 3400 * k, to: 130, dur: 0.38 + size * 0.42, gain: 0.72 });
    if (this.crowd < 3 && !small) {
      a.noise(v, { filter: 'lowpass', f: 420, to: 60, brown: true, at: 0.04, dur: 0.9 + size * 0.8, gain: 0.95 });
      a.noise(v, { filter: 'bandpass', f: 2100 * k, to: 700, q: 0.7, at: 0.05, dur: 0.24, gain: 0.22 });
    }
    if (b.kind === 'mega') {
      a.tone(w, { type: 'sawtooth', f: 90, to: 24, dur: 1.2, gain: 0.5 });
      a.tone(v, { type: 'triangle', f: 1600, to: 90, dur: 0.6, gain: 0.3 });
    }
    a.duck(small ? 0.15 : 0.3 + size * 0.25, 0.1);
  }

  private wreck(r: Robot): void {
    const { a } = this;
    if (r.boss) {
      const v = this.at(r.x, r.z, 1.15, 0.6);
      const w = a.drive(v, 3);
      a.tone(w, { type: 'sawtooth', f: 220, to: 28, dur: 1.5, gain: 0.5 });
      for (let i = 0; i < 8; i++) {
        a.noise(w, { filter: 'lowpass', f: rand(1800, 3600), to: 160, at: 0.08 + i * 0.09, dur: 0.3, gain: 0.45 });
        a.metal(v, rand(180, 520), 0.2, 0.4, 0.08 + i * 0.09);
      }
      a.tone(w, { f: 130, to: 24, at: 0.8, dur: 1.5, gain: 1 });
      a.noise(v, { filter: 'lowpass', f: 4200, to: 70, at: 0.8, dur: 1.8, gain: 0.9 });
      return;
    }
    if (!a.every('wreck', 0.03)) return;
    const k = r.kind === 'tank' ? 0.55 : r.kind === 'sniper' ? 0.85 : r.kind === 'drone' ? 1.35 : 1.1;
    const v = this.at(r.x, r.z, 0.55, 0.25);
    a.metal(v, 380 * k * rand(0.9, 1.1), 0.36, 0.42);
    a.noise(v, { filter: 'bandpass', f: 1900 * k, to: 500 * k, q: 1.6, dur: 0.24, gain: 0.5 });
    a.tone(v, { type: 'square', f: 900 * k, to: 90, dur: 0.2, gain: 0.14 });
  }

  private alert(r: Robot, kind: string): void {
    const { a } = this;
    const v = (gain: number, wet = 0.15): GainNode => this.at(r.x, r.z, gain, wet);
    switch (kind) {
      case 'aim':
        a.tone(v(0.28), { type: 'triangle', f: 620, to: 2300, dur: 1.05, gain: 0.45, attack: 0.1 });
        break;
      case 'lock': {
        const o = v(0.42);
        for (const at of [0, 0.09, 0.18]) a.tone(o, { type: 'square', f: 2300, at, dur: 0.05, gain: 0.3 });
        break;
      }
      case 'shoot': {
        const o = v(0.75, 0.25);
        a.tone(o, { type: 'sawtooth', f: 2600, to: 190, dur: 0.2, gain: 0.42 });
        a.noise(o, { filter: 'highpass', f: 1800, dur: 0.09, gain: 0.5 });
        a.tone(o, { f: 210, to: 50, dur: 0.16, gain: 0.6 });
        break;
      }
      case 'arm':
        a.tone(v(0.5), { type: 'sawtooth', f: 480, to: 1250, dur: 0.22, gain: 0.35 });
        break;
      case 'tick':
        if (a.every('tick', 0.035)) a.tone(v(0.3, 0), { type: 'square', f: 1650, dur: 0.028, gain: 0.45 });
        break;
      case 'windup': {
        const o = v(r.kind === 'drone' ? 0.3 : 0.65, 0.2);
        const f = r.kind === 'drone' ? 420 : 75;
        a.tone(o, { type: 'sawtooth', f, to: f * 3, dur: r.kind === 'drone' ? 0.3 : 0.8, gain: 0.35, attack: 0.05 });
        break;
      }
      case 'slam':
      case 'stun': {
        const o = v(1, 0.4);
        a.tone(a.drive(o, 2.4), { f: 120, to: 30, dur: 0.5, gain: 1 });
        a.metal(o, kind === 'stun' ? 190 : 140, 0.5, 0.7);
        a.noise(o, { filter: 'lowpass', f: 1500, to: 120, dur: 0.32, gain: 0.7 });
        break;
      }
      case 'charge': {
        const w = a.drive(v(0.8, 0.35), 2.6);
        a.tone(w, { type: 'sawtooth', f: 58, to: 230, dur: 0.85, gain: 0.4, attack: 0.08 });
        a.noise(w, { filter: 'bandpass', f: 300, to: 1700, q: 1.2, dur: 0.8, gain: 0.4, attack: 0.2 });
        break;
      }
      case 'mortar': {
        if (!a.every('mortar', 0.09)) break;
        const o = v(0.65, 0.3);
        a.tone(o, { f: 260, to: 52, glide: 0.09, dur: 0.2, gain: 0.9 });
        a.noise(o, { filter: 'bandpass', f: 520, q: 3, dur: 0.12, gain: 0.7 });
        a.tone(o, { f: 1900, to: 520, at: 0.3, dur: 0.75, gain: 0.1, attack: 0.15 });
        break;
      }
      case 'burst':
        if (a.every('burst', 0.09)) a.tone(v(0.42), { type: 'sawtooth', f: 1300, to: 260, dur: 0.11, gain: 0.35 });
        break;
      case 'summon': {
        const o = v(0.5, 0.4);
        for (let i = 0; i < 4; i++) a.tone(o, { type: 'square', f: 520 + i * 260, to: 380 + i * 200, at: i * 0.07, dur: 0.08, gain: 0.2 });
        break;
      }
    }
  }

  private power(kind: PowerKind): void {
    const { a } = this;
    const v = a.voice(0.6, 0, 0.45);
    const tunes: Record<PowerKind, readonly number[]> = {
      bomb: [0, 7, 12, 19],
      radius: [0, 5, 9, 17],
      speed: [7, 12, 14, 19, 24],
      shield: [0, 4, 7, 11, 16],
      mega: [-12, -5, 0, 7, 12, 19, 24],
    };
    tunes[kind].forEach((s, i) => {
      const f = note(s, 523);
      a.tone(v, { type: 'triangle', f, at: i * 0.055, dur: 0.32, gain: 0.42 });
      a.tone(v, { type: 'square', f: f * 2, at: i * 0.055, dur: 0.07, gain: 0.08 });
    });
    if (kind === 'mega') a.tone(a.drive(v, 2), { type: 'sawtooth', f: 65, to: 131, dur: 0.6, gain: 0.35 });
  }

  // --------------------------------------------------------------- interfaz

  click(strong = false): void {
    if (!this.a.ready) return;
    const v = this.a.voice(0.4, 0, 0.1);
    this.a.tone(v, { type: 'square', f: strong ? 660 : 920, to: strong ? 1320 : 1240, dur: strong ? 0.12 : 0.045, gain: 0.3 });
    if (strong) this.a.tone(v, { f: 165, to: 80, dur: 0.16, gain: 0.8 });
  }

  record(): void {
    if (!this.a.ready) return;
    const v = this.a.voice(0.6, 0, 0.55);
    [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => this.a.tone(v, { type: 'triangle', f: note(s, 440), at: 0.3 + i * 0.09, dur: 0.5, gain: 0.35 }));
  }
}
