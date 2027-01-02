import type { PowerKind } from '../entities/PowerUp';
import type { Robot } from '../entities/robots/Robot';
import type { RobotKind } from '../game/config';
import type { AlertKind } from '../game/events';
import { Tile } from '../game/level';
import type { Track } from '../game/level';
import { chance, clamp, clamp01, lerp, pick, rand } from '../game/math';
import type { World } from '../game/World';
import type { Blast } from '../systems/BombSystem';
import type { AudioEngine } from './AudioEngine';

const note = (semitones: number, base = 220): number => base * Math.pow(2, semitones / 12);
/** Pentatónica menor: cualquier cadena suena afinada con la música. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31, 34, 36];

/** Tono de los restos: cuanto más grande el robot, más grave. */
const WEIGHT: Partial<Record<RobotKind, number>> = {
  drone: 1.35, medic: 1.3, ghost: 1.45, hound: 1.2, cyborg: 1, spider: 0.92, sniper: 0.85, turret: 0.65, tank: 0.55,
  shard: 1.4, tesla: 1.15, splitter: 0.8, bomber: 0.75, drill: 0.7, aegis: 0.62, stinger: 0.6, magnet: 0.5, vertebra: 0.45,
  leech: 1.7, mirage: 1.5, hacker: 1.25, watcher: 1.1, ronin: 1.05, biker: 0.85,
  gatling: 0.42, howitzer: 0.4, barracks: 0.38, hand: 0.36,
};
/** Aviso de ataque: frecuencia de partida, duración y volumen. El resto suena a jefe. */
const WINDUP: Partial<Record<RobotKind, readonly [f: number, dur: number, gain: number]>> = {
  drone: [420, 0.3, 0.3], spider: [250, 0.3, 0.3], splitter: [128, 0.58, 0.45], bomber: [190, 0.5, 0.4], magnet: [64, 0.8, 0.6],
  stinger: [310, 0.7, 0.4], hand: [92, 0.6, 0.5],
};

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
      const v = this.at(bomb.x, bomb.z, 0.9, 0.25);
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
      const v = this.at(bomb.x, bomb.z, 0.15 + 0.17 * urgency, 0.05);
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

    on('robot:kill', ({ robot, fell, x, z }) => {
      if (fell) this.fall(x, z, WEIGHT[robot.kind] ?? 1, 0.8);
      else this.wreck(robot);
    });
    on('bomb:lost', ({ bomb }) => this.fall(bomb.x, bomb.z, 1.6, 0.4));

    on('mine:arm', ({ x, z }) => {
      const v = this.at(x, z, 0.6, 0.2);
      a.tone(v, { type: 'square', f: 1150, dur: 0.045, gain: 0.3 });
      a.tone(v, { type: 'square', f: 1540, at: 0.07, dur: 0.05, gain: 0.3 });
    });
    on('mine:tick', ({ x, z }) => {
      if (a.every('mine', 0.04)) a.tone(this.at(x, z, 0.75, 0), { type: 'square', f: 1980, dur: 0.034, gain: 0.5 });
    });

    // El puente: motores que despiertan y losas que encajan cada vez más agudas.
    on('bridge:open', ({ x, z }) => {
      const v = this.at(x, z, 1, 0.5);
      const w = a.drive(v, 2);
      a.tone(w, { type: 'sawtooth', f: 46, to: 118, glide: 1.4, dur: 2, gain: 0.32, attack: 0.25 });
      a.noise(w, { filter: 'bandpass', f: 240, to: 1100, q: 1, dur: 1.9, gain: 0.35, attack: 0.4 });
    });
    on('bridge:tile', ({ x, z, k }) => {
      if (!a.every('tile', 0.045)) return;
      const v = this.at(x, z, 0.75, 0.35);
      a.metal(v, 260 + 420 * k, 0.32, 0.16);
      a.tone(v, { f: 150 + 90 * k, to: 55, dur: 0.12, gain: 0.55 });
    });
    on('bridge:done', () => {
      const v = a.voice(0.4, 0, 0.55);
      [0, 7, 12, 19].forEach((s, i) => a.tone(v, { type: 'triangle', f: note(s, 330), at: i * 0.05, dur: 0.6, gain: 0.28 }));
    });
    on('sector:enter', ({ first }) => {
      if (!first) return;
      const v = a.voice(0.5, 0, 0.7);
      for (const [s, at] of [[0, 0], [7, 0.08], [14, 0.16], [19, 0.3]] as const) {
        a.tone(v, { type: 'triangle', f: note(s, 262), at, dur: 1.3, gain: 0.24, attack: 0.05 });
      }
      a.noise(v, { filter: 'bandpass', f: 500, to: 3200, q: 0.8, dur: 0.7, gain: 0.16, attack: 0.3 });
    });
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
    on('bomb:hack', ({ bomb: b }) => {
      const v = this.at(b.x, b.z, 0.6, 0.3);
      for (const [f, at] of [[1480, 0], [1180, 0.07], [740, 0.14]] as const) a.tone(v, { type: 'square', f, at, dur: 0.07, gain: 0.3 });
      this.static(v, 0.12, 0.8);
    });
    on('bomb:free', ({ bomb: b }) => {
      const v = this.at(b.x, b.z, 0.5, 0.3);
      for (const [f, at] of [[740, 0], [1180, 0.06], [1760, 0.12]] as const) a.tone(v, { type: 'triangle', f, at, dur: 0.1, gain: 0.4 });
    });
    on('robot:alert', ({ robot, kind }) => this.alert(robot, kind));

    on('bomb:lure', ({ bomb }) => {
      const v = this.at(bomb.x, bomb.z, 0.6, 0.3);
      a.tone(v, { f: 420, to: 1500, dur: 0.18, gain: 0.55 });
      a.tone(v, { type: 'square', f: 210, to: 750, dur: 0.18, gain: 0.16 });
    });
    on('dome:stop', ({ x, z }) => {
      const v = this.at(x, z, 0.65, 0.5);
      a.tone(v, { type: 'triangle', f: 1500, to: 420, dur: 0.24, gain: 0.4 });
      a.metal(v, 980, 0.22, 0.4);
    });
    on('dome:hit', ({ robot }) => {
      if (!a.every('dome', 0.06)) return;
      const v = this.at(robot.x, robot.z, 0.75, 0.55);
      a.tone(v, { f: 190, to: 84, dur: 0.4, gain: 0.7 });
      for (let i = 0; i < 4; i++) a.tone(v, { f: rand(1100, 2800), at: i * 0.02, dur: rand(0.15, 0.4), gain: 0.09 });
    });
    // Un meteoro silba cada vez más grave; un rayo carga el aire y chisporrotea.
    on('sky:fall', ({ kind, x, z, time }) => {
      if (!a.every('sky', 0.12)) return;
      const v = this.at(x, z, 0.5, 0.4);
      if (kind === 'bolt') {
        a.tone(v, { type: 'sawtooth', f: 70, to: 330, glide: time, dur: time, gain: 0.12, attack: time * 0.6 });
        for (let t = 0.1; t < time; t += 0.15 - 0.07 * (t / time)) a.noise(v, { filter: 'highpass', f: 5200, at: t + rand(0, 0.04), dur: 0.02, gain: 0.15 + 0.4 * (t / time) });
        return;
      }
      a.tone(v, { f: 2300, to: 320, glide: time, dur: time, gain: 0.2, attack: time * 0.5 });
      a.noise(v, { filter: 'bandpass', f: 2600, to: 500, q: 1.4, dur: time, gain: 0.32, attack: time * 0.7 });
    });

    on('puddle:spark', ({ puddle: p }) => {
      const v = this.at(p.x, p.z, 0.7, 0.25);
      for (let i = 0; i < 6; i++) a.noise(v, { filter: 'highpass', f: 4200, at: i * 0.06 + rand(0, 0.03), dur: 0.03, gain: 0.5 });
      a.tone(v, { type: 'square', f: 80, to: 300, dur: 0.4, gain: 0.14, attack: 0.05 });
    });
    on('puddle:live', ({ puddle: p }) => this.current(this.at(p.x, p.z, 0.8, 0.3), 1.15));
    // La pista avisa con dos notas que suben y suelta un golpe de sintetizador.
    on('blade:fall', ({ ax, az, bx, bz }) => {
      if (!a.every('blade', 0.05)) return;
      const o = this.at((ax + bx) / 2, (az + bz) / 2, 0.85, 0.4);
      a.noise(o, { filter: 'highpass', f: 2100, dur: 0.18, gain: 0.9 });
      a.metal(o, 1180 * rand(0.9, 1.12), 0.42, 0.4);
      a.tone(o, { type: 'sawtooth', f: 1900, to: 120, dur: 0.17, gain: 0.3 });
      a.tone(o, { f: 130, to: 44, dur: 0.2, gain: 0.6 });
    });
    on('panels:warn', ({ x, z, time }) => {
      const v = this.at(x, z, 0.3, 0.4);
      for (const k of [0, 0.5]) a.tone(v, { type: 'square', f: note(k ? 7 : 0, 440), at: k * time, dur: 0.07, gain: 0.3 });
    });
    on('panels:live', ({ x, z }) => {
      const v = this.at(x, z, 0.6, 0.4);
      const w = a.drive(v, 2);
      for (const s of [0, 3, 7]) a.tone(w, { type: 'sawtooth', f: note(s, 110), dur: 0.42, gain: 0.16 });
      a.noise(v, { filter: 'highpass', f: 3200, dur: 0.3, gain: 0.4 });
    });
    on('train:warn', ({ track, time }) => {
      if (this.offRail(track)) return;
      const v = this.at(clamp(this.world.player.x, track.x0, track.x1), track.z, 0.7, 0.5);
      // Campana del paso y bocina de dos tonos.
      for (let t = 0; t < time; t += 0.34) a.metal(v, (t / 0.34) % 2 < 1 ? 980 : 820, 0.1, 0.24, t);
      for (const [f, at] of [[311, 0.75], [370, 0.75], [311, 1.2], [370, 1.2]] as const) a.tone(v, { type: 'sawtooth', f, at, dur: at > 1 ? 0.6 : 0.3, gain: 0.13, attack: 0.03 });
    });
    on('train:pass', ({ track, time }) => {
      if (this.offRail(track)) return;
      const v = this.at(this.world.player.x, track.z, 1, 0.25);
      a.noise(v, { filter: 'bandpass', f: 320, to: 1500, q: 0.7, dur: time + 0.5, gain: 0.95, attack: 0.3 });
      a.noise(v, { filter: 'lowpass', f: 300, to: 110, brown: true, dur: time + 0.7, gain: 1, attack: 0.12 });
      a.tone(v, { type: 'sawtooth', f: 240, to: 130, glide: time, dur: time + 0.3, gain: 0.12, attack: 0.15 });
      // Una rueda por junta de vía.
      for (let t = 0.1; t < time; t += 0.23) for (const d of [0, 0.05]) a.metal(v, 190, 0.2, 0.08, t + d);
    });

    on('crate:break', ({ x, z, barrel }) => {
      if (barrel || !a.every('crate', 0.03)) return;
      const v = this.at(x, z, 0.75, 0.12);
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
    // Alarma y compuertas: nadie sale de aquí.
    on('sector:seal', () => {
      const v = a.voice(0.7, 0, 0.6);
      for (let i = 0; i < 3; i++) a.tone(v, { type: 'square', f: 620, to: 470, at: i * 0.34, dur: 0.24, gain: 0.16 });
      for (let i = 0; i < 6; i++) a.metal(v, 150 + i * 14, 0.5, 0.34, 0.2 + i * 0.15);
      a.tone(v, { f: 90, to: 32, at: 1.15, dur: 0.8, gain: 0.9 });
    });
    // Sube a bordo: la nave coge vueltas; a la cápsula le saltan los pernos y sale disparada.
    on('level:leave', ({ level: { exit } }) => {
      if (!exit) return;
      const v = a.voice(0.7, 0, 0.45);
      [0, 7, 12, 19].forEach((s, i) => a.tone(v, { type: 'triangle', f: note(s, 440), at: i * 0.06, dur: 0.3, gain: 0.3 }));
      if (exit.vessel.kind === 'capsula') {
        const w = a.drive(v, 2.4);
        a.metal(v, 210, 0.5, 0.4, 0.08);
        a.noise(v, { filter: 'highpass', f: 3200, at: 0.14, dur: 0.3, gain: 0.3 });
        for (const at of [0.46, 0.5, 0.55]) {
          a.noise(v, { filter: 'highpass', f: 1500, at, dur: 0.05, gain: 0.9 });
          a.tone(w, { f: 190, to: 50, at, dur: 0.22, gain: 0.55 });
        }
        a.noise(w, { filter: 'lowpass', f: 2600, to: 260, at: 0.52, dur: 2.3, gain: 0.8, attack: 0.03 });
        a.noise(v, { filter: 'bandpass', f: 500, to: 3400, q: 0.9, at: 0.52, dur: 2, gain: 0.5, attack: 0.2 });
        a.tone(w, { type: 'sawtooth', f: 58, to: 36, at: 0.52, dur: 2.2, gain: 0.3, attack: 0.04 });
        a.duck(0.5, 1.6);
        return;
      }
      a.tone(v, { type: 'sawtooth', f: 60, to: 420, glide: 2.2, dur: 2.7, gain: 0.16, attack: 0.5 });
      a.tone(v, { type: 'sawtooth', f: 61, to: 428, glide: 2.2, dur: 2.7, gain: 0.16, attack: 0.5 });
      a.noise(v, { filter: 'bandpass', f: 240, to: 2600, q: 0.8, dur: 2.8, gain: 0.75, attack: 0.8 });
    });
    on('wave:clear', () => {
      const v = a.voice(0.55, 0, 0.5);
      [0, 3, 7, 12, 15, 19].forEach((s, i) => {
        a.tone(v, { type: 'triangle', f: note(s + 12), at: i * 0.075, dur: 0.42, gain: 0.32 });
        a.tone(v, { type: 'square', f: note(s + 24), at: i * 0.075, dur: 0.1, gain: 0.07 });
      });
    });
    // Nivel superado: detrás del arpegio de la oleada, una fanfarria que sube de tono en tono.
    on('level:clear', () => {
      const v = a.voice(0.6, 0, 0.6);
      const w = a.drive(v, 1.6);
      ([[0, 0.55, 0.2], [0, 0.78, 0.1], [0, 0.9, 0.1], [5, 1.02, 0.3], [7, 1.34, 0.3], [12, 1.66, 1.1]] as const).forEach(([s, at, dur]) => {
        for (const o of [0, 7, 12]) a.tone(w, { type: 'sawtooth', f: note(s + o, 220), at, dur, gain: 0.13, attack: 0.012 });
        a.tone(v, { type: 'triangle', f: note(s + 24, 220), at, dur, gain: 0.26 });
      });
      a.tone(v, { f: 140, to: 40, at: 1.66, dur: 0.7, gain: 0.9 });
      a.noise(v, { filter: 'highpass', f: 5200, at: 1.66, dur: 1.2, gain: 0.3 });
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

  /** Trasteo lejano: un tren que pasa a dos distritos no se oye. */
  private offRail({ z, x1 }: Track): boolean {
    const p = this.world.player;
    return Math.abs(p.z - z) > 13 || p.x > x1 + 9;
  }

  /** Corriente que zumba y chisporrotea durante `time` segundos. */
  private current(v: GainNode, time: number): void {
    const { a } = this;
    const w = a.drive(v, 2.4);
    a.noise(v, { filter: 'highpass', f: 2600, dur: 0.08, gain: 0.8 });
    for (const f of [100, 151, 203]) a.tone(w, { type: 'square', f, to: f * 0.96, dur: time, gain: 0.12, attack: 0.01 });
    for (let t = 0; t < time; t += 0.17) a.noise(v, { filter: 'bandpass', f: rand(3200, 6400), q: 2, at: t + rand(0, 0.08), dur: 0.05, gain: 0.45 });
  }

  /** Un rayo: latigazo seco y trueno que rueda. */
  private thunder(x: number, z: number): void {
    const { a } = this;
    const v = this.at(x, z, 1, 0.5);
    const w = a.drive(v, 2.8);
    a.noise(v, { filter: 'highpass', f: 2400, dur: 0.06, gain: 1 });
    a.noise(w, { filter: 'bandpass', f: 3600, to: 500, q: 0.8, dur: 0.24, gain: 0.8 });
    a.tone(w, { f: 150, to: 32, glide: 0.3, dur: 0.6, gain: 0.85 });
    for (let i = 0; i < 4; i++) a.noise(v, { filter: 'lowpass', f: 520 - i * 70, to: 70, brown: true, at: 0.08 + i * 0.22 + rand(0, 0.08), dur: 0.8, gain: 0.8 - i * 0.13, attack: 0.03 });
    a.duck(0.35, 0.15);
  }

  private explosion(b: Blast): void {
    const { a } = this;
    if (b.kind === 'bolt') return this.thunder(b.x, b.z);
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

  /** Silbido de lo que cae al abismo, o chapuzón si debajo hay lava o agua. */
  private fall(x: number, z: number, k: number, gain: number): void {
    const { a } = this;
    if (!a.every('fall', 0.05)) return;
    const v = this.at(x, z, gain, 0.5);
    if (this.world.grid.tile(x, z) === Tile.Liquid) {
      a.noise(v, { filter: 'lowpass', f: 2400 * k, to: 240, at: 0.14, dur: 0.42, gain: 0.8 });
      a.tone(v, { f: 210 * k, to: 60, at: 0.14, dur: 0.25, gain: 0.6 });
      a.noise(v, { filter: 'highpass', f: 3800, at: 0.22, dur: 0.7, gain: 0.16, attack: 0.1 });
      return;
    }
    a.tone(v, { type: 'triangle', f: 1250 * k, to: 150 * k, glide: 0.95, dur: 1.1, gain: 0.3, attack: 0.04 });
    a.tone(v, { type: 'square', f: 620 * k, to: 70 * k, glide: 0.95, dur: 0.9, gain: 0.06, attack: 0.04 });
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
    if (r.phantom) return this.static(this.at(r.x, r.z, 0.5, 0.35), 0.2, 1.3);
    if (!a.every('wreck', 0.03)) return;
    const k = WEIGHT[r.kind] ?? 1.1;
    const v = this.at(r.x, r.z, 0.85, 0.25);
    a.metal(v, 380 * k * rand(0.9, 1.1), 0.36, 0.42);
    a.noise(v, { filter: 'bandpass', f: 1900 * k, to: 500 * k, q: 1.6, dur: 0.24, gain: 0.5 });
    a.tone(v, { type: 'square', f: 900 * k, to: 90, dur: 0.2, gain: 0.14 });
  }

  private alert(r: Robot, kind: AlertKind): void {
    const { a } = this;
    const v = (gain: number, wet = 0.15): GainNode => this.at(r.x, r.z, gain, wet);
    switch (kind) {
      case 'aim':
        if (r.kind === 'sniper') a.tone(v(0.28), { type: 'triangle', f: 620, to: 2300, dur: 1.05, gain: 0.45, attack: 0.1 });
        else if (a.every('aim', 0.06)) a.tone(v(0.24), { type: 'triangle', f: 900, to: 1700, dur: 0.34, gain: 0.45, attack: 0.03 });
        break;
      case 'lock': {
        const o = v(0.56);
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
        const [f, dur, gain] = WINDUP[r.kind] ?? [75, 0.8, 0.65];
        a.tone(v(gain, 0.2), { type: 'sawtooth', f, to: f * 3, dur, gain: 0.35, attack: 0.05 });
        break;
      }
      case 'slam':
      case 'stun': {
        if (kind === 'stun' && !r.boss) {
          // Se queda sin corriente.
          const o = v(0.6, 0.3);
          a.tone(o, { type: 'sawtooth', f: 760, to: 60, glide: 0.5, dur: 0.6, gain: 0.26 });
          a.metal(o, 300, 0.3, 0.3);
          break;
        }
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
        if (r.part) {
          // El aguijón escupe todo el abanico de golpe.
          const o = v(0.8, 0.3);
          a.noise(o, { filter: 'bandpass', f: 2600, to: 700, q: 1.4, dur: 0.22, gain: 0.9 });
          a.tone(o, { type: 'sawtooth', f: 1500, to: 180, dur: 0.24, gain: 0.32 });
        } else if (a.every('burst', 0.09)) a.tone(v(0.42), { type: 'sawtooth', f: 1300, to: 260, dur: 0.11, gain: 0.35 });
        break;
      case 'crouch': {
        const w = a.drive(v(0.6, 0.15), 2.4);
        a.tone(w, { type: 'sawtooth', f: 92, to: 168, dur: 0.42, gain: 0.34, attack: 0.05 });
        a.tone(w, { type: 'square', f: 47, to: 74, dur: 0.42, gain: 0.2, attack: 0.05 });
        break;
      }
      case 'roll':
      case 'leap': {
        if (r.boss) {
          const w = a.drive(v(1, 0.35), 2.4);
          a.noise(w, { filter: 'bandpass', f: 180, to: 1300, q: 0.9, dur: 0.8, gain: 0.8, attack: 0.03 });
          a.tone(w, { type: 'sawtooth', f: 210, to: 60, dur: 0.8, gain: 0.35 });
        }
        const o = v(0.6, 0.2);
        a.noise(o, { filter: 'bandpass', f: 420, to: 2300, q: 1.2, dur: 0.24, gain: 0.7, attack: 0.02 });
        a.tone(o, { type: 'sawtooth', f: 240, to: 620, dur: 0.16, gain: 0.22 });
        break;
      }
      case 'dodge': {
        const o = v(0.4, 0.15);
        a.tone(o, { type: 'square', f: 700, to: 1900, dur: 0.07, gain: 0.24 });
        a.noise(o, { filter: 'bandpass', f: 1500, to: 500, q: 1.2, dur: 0.16, gain: 0.5 });
        break;
      }
      case 'lay': {
        const o = v(0.45, 0.2);
        a.tone(o, { f: 620, to: 170, dur: 0.13, gain: 0.7 });
        a.metal(o, 720, 0.16, 0.12, 0.05);
        break;
      }
      case 'heal': {
        if (!a.every('mend', 0.5)) break;
        const o = v(0.3, 0.5);
        for (const [s, at] of [[0, 0], [7, 0.09], [12, 0.18]] as const) a.tone(o, { f: note(s, 660), at, dur: 0.26, gain: 0.4 });
        break;
      }
      case 'cloak': {
        const o = v(0.34, 0.6);
        a.tone(o, { f: 2700, to: 420, dur: 0.42, gain: 0.3 });
        a.noise(o, { filter: 'highpass', f: 4200, dur: 0.3, gain: 0.2, attack: 0.05 });
        break;
      }
      case 'reveal': {
        const o = v(0.55, 0.45);
        a.tone(o, { f: 420, to: 2900, dur: 0.24, gain: 0.34 });
        a.tone(o, { type: 'sawtooth', f: 210, to: 1450, dur: 0.24, gain: 0.14 });
        break;
      }
      case 'slash': {
        const o = v(0.8, 0.25);
        a.noise(o, { filter: 'highpass', f: 2600, dur: 0.13, gain: 0.8 });
        a.metal(o, 1650 * rand(0.92, 1.08), 0.34, 0.3);
        a.tone(o, { type: 'sawtooth', f: 1700, to: 260, dur: 0.12, gain: 0.25 });
        break;
      }
      case 'beam': {
        const o = v(0.6, 0.3);
        const w = a.drive(o, 1.8);
        for (const d of [0, 9]) a.tone(w, { type: 'sawtooth', f: 138, to: 118, dur: 1.7, gain: 0.2, attack: 0.02, detune: d });
        a.noise(o, { filter: 'bandpass', f: 2600, to: 1700, q: 2.4, dur: 1.5, gain: 0.2 });
        a.tone(o, { type: 'square', f: 2200, to: 480, dur: 0.18, gain: 0.25 });
        break;
      }
      case 'summon': {
        const o = v(0.5, 0.4);
        for (let i = 0; i < 4; i++) a.tone(o, { type: 'square', f: 520 + i * 260, to: 380 + i * 200, at: i * 0.07, dur: 0.08, gain: 0.2 });
        break;
      }
      case 'split': {
        const o = v(0.8, 0.3);
        a.noise(o, { filter: 'highpass', f: 1600, dur: 0.05, gain: 0.7 });
        for (const at of [0, 0.06]) a.metal(o, 620 * rand(0.9, 1.2), 0.3, 0.36, at);
        a.tone(o, { type: 'square', f: 300, to: 900, dur: 0.12, gain: 0.18 });
        break;
      }
      case 'dig': {
        const w = a.drive(v(0.6, 0.15), 2.4);
        a.tone(w, { type: 'sawtooth', f: 88, to: 190, dur: 0.7, gain: 0.32, attack: 0.04 });
        a.noise(w, { filter: 'bandpass', f: 900, to: 260, q: 1.6, dur: 0.7, gain: 0.5, attack: 0.05 });
        break;
      }
      case 'erupt': {
        const o = v(0.95, 0.35);
        const w = a.drive(o, 2.4);
        a.tone(w, { f: 150, to: 38, dur: 0.36, gain: 0.9 });
        a.noise(w, { filter: 'bandpass', f: 500, to: 2200, q: 1, dur: 0.3, gain: 0.6 });
        a.metal(o, 240, 0.34, 0.4);
        break;
      }
      case 'spark': {
        if (!a.every('spark', 0.08)) break;
        const o = v(0.5, 0.3);
        a.tone(o, { type: 'square', f: 90, to: 720, dur: 0.9, gain: 0.2, attack: 0.1 });
        for (let i = 0; i < 6; i++) a.noise(o, { filter: 'highpass', f: 4600, at: 0.12 + i * 0.13 + rand(0, 0.05), dur: 0.03, gain: 0.5 });
        break;
      }
      case 'arc':
        this.current(v(0.75, 0.3), 1.55);
        break;
      case 'dome': {
        const o = v(0.55, 0.6);
        for (const [s, at] of [[0, 0], [7, 0.05], [12, 0.1], [16, 0.15]] as const) {
          a.tone(o, { type: 'triangle', f: note(s, 294), to: note(s, 330), at, dur: 0.6, gain: 0.24, attack: 0.06 });
        }
        break;
      }
      case 'shatter': {
        const o = v(1, 0.6);
        a.tone(o, { f: 230, to: 48, dur: 0.5, gain: 0.8 });
        a.noise(o, { filter: 'highpass', f: 2600, dur: 0.4, gain: 0.55 });
        for (let i = 0; i < 12; i++) a.tone(o, { f: rand(1500, 5400), at: i * 0.024, dur: rand(0.12, 0.5), gain: 0.11 });
        break;
      }
      case 'pull': {
        const o = v(0.8, 0.35);
        const w = a.drive(o, 2);
        a.tone(w, { type: 'sawtooth', f: 52, to: 116, glide: 1.7, dur: 1.9, gain: 0.34, attack: 0.12 });
        a.tone(w, { type: 'sawtooth', f: 53.5, to: 121, glide: 1.7, dur: 1.9, gain: 0.3, attack: 0.12 });
        a.noise(o, { filter: 'bandpass', f: 260, to: 1500, q: 2.4, dur: 1.9, gain: 0.4, attack: 0.5 });
        break;
      }
      case 'dive':
      case 'breach': {
        const up = kind === 'breach';
        const o = v(up ? 1.1 : 0.75, 0.5);
        a.noise(o, { filter: 'lowpass', f: up ? 3600 : 1500, to: 180, dur: up ? 1 : 0.7, gain: 0.8, attack: 0.02 });
        a.tone(o, { f: up ? 70 : 130, to: up ? 150 : 40, dur: 0.4, gain: 0.8 });
        if (up) this.roar(o, 1);
        break;
      }
      case 'roar':
        this.roar(v(0.85, 0.5), r.boss ? 1 : 1.5);
        break;
      case 'bare': {
        const o = v(1.1, 0.6);
        this.roar(o, 1.25);
        a.metal(o, 210, 0.8, 0.8);
        a.metal(o, 330, 0.5, 0.6, 0.09);
        for (const at of [0.35, 0.6, 0.85]) a.tone(o, { type: 'square', f: 880, to: 660, at, dur: 0.16, gain: 0.16 });
        break;
      }
      case 'draw': {
        // El acero sale de la vaina y se queda cantando.
        const o = v(r.boss ? 1 : 0.6, 0.45);
        a.noise(o, { filter: 'bandpass', f: 1800, to: 7200, q: 3, dur: 0.3, gain: 0.5, attack: 0.08 });
        for (const [f, g] of [[2350, 0.2], [3540, 0.12], [4710, 0.06]] as const) a.tone(o, { f, to: f * 1.01, at: 0.2, dur: 0.75, gain: g, attack: 0.02 });
        break;
      }
      case 'parry': {
        const o = v(1.05, 0.5);
        a.noise(o, { filter: 'highpass', f: 3000, dur: 0.05, gain: 0.9 });
        a.metal(o, 1250, 0.6, 0.8);
        a.metal(o, 1870, 0.34, 0.6, 0.015);
        a.tone(o, { f: 300, to: 110, dur: 0.14, gain: 0.5 });
        break;
      }
      case 'rev': {
        if (!a.every('rev', 0.12)) break;
        const w = a.drive(v(0.42, 0.15), 2.6);
        for (const d of [-9, 8]) a.tone(w, { type: 'sawtooth', f: 88, to: 236, glide: 0.34, dur: 0.44, gain: 0.3, attack: 0.02, detune: d });
        a.noise(w, { filter: 'bandpass', f: 700, to: 2400, q: 1.4, dur: 0.22, gain: 0.35 });
        break;
      }
      case 'hack': {
        // Módem: una ristra de pitidos que acelera mientras se conecta.
        const o = v(0.4, 0.3);
        for (let i = 0, at = 0; i < 11; i++, at += 0.115 - i * 0.006) a.tone(o, { type: 'square', f: pick([880, 1180, 1480, 1980, 2640]), at, dur: 0.045, gain: 0.26 });
        break;
      }
      case 'swap':
        this.static(v(0.42, 0.4), 0.16, 1);
        a.tone(v(0.3, 0.5), { f: 1900, to: 620, dur: 0.2, gain: 0.3 });
        break;
      case 'latch': {
        const o = v(0.85, 0.15);
        a.noise(o, { filter: 'bandpass', f: 900, to: 2600, q: 2, dur: 0.12, gain: 0.8 });
        a.metal(o, 900, 0.3, 0.14);
        for (const at of [0.06, 0.16, 0.26]) a.tone(o, { type: 'square', f: 1320, to: 990, at, dur: 0.07, gain: 0.3 });
        break;
      }
      case 'shake': {
        const o = v(0.7, 0.25);
        a.noise(o, { filter: 'bandpass', f: 2600, to: 500, q: 1.3, dur: 0.24, gain: 0.7 });
        a.tone(o, { type: 'square', f: 1500, to: 300, dur: 0.22, gain: 0.18 });
        break;
      }
      case 'spot': {
        const o = v(0.42, 0.35);
        a.tone(o, { type: 'square', f: 1240, dur: 0.06, gain: 0.3 });
        a.tone(o, { type: 'square', f: 1860, at: 0.08, dur: 0.09, gain: 0.3 });
        break;
      }
      case 'alarm': {
        // Sirena de patrulla.
        const o = v(0.75, 0.4);
        for (let i = 0; i < 3; i++) {
          a.tone(o, { type: 'square', f: 640, to: 1180, glide: 0.2, at: i * 0.42, dur: 0.22, gain: 0.2, attack: 0.02 });
          a.tone(o, { type: 'square', f: 1180, to: 640, glide: 0.2, at: i * 0.42 + 0.21, dur: 0.22, gain: 0.2, attack: 0.02 });
        }
        break;
      }
      case 'horn': {
        // Bocina de mercancías: un acorde disonante, dos toques. Se oye venir desde fuera del andén.
        const p = this.world.player;
        const o = this.at(clamp(r.x, p.x - 14, p.x + 14), r.z, 1, 0.6);
        const w = a.drive(o, 2.2);
        for (const [at, dur] of [[0, 0.34], [0.46, 0.95]] as const) {
          for (const f of [156, 185, 233, 311]) a.tone(w, { type: 'sawtooth', f: f * 0.97, to: f, glide: 0.08, at, dur, gain: 0.13, attack: 0.03 });
        }
        break;
      }
      case 'brake': {
        const o = v(1, 0.45);
        for (const [f, g] of [[2300, 0.2], [3120, 0.15], [1540, 0.12]] as const) a.tone(o, { type: 'sawtooth', f, to: f * 0.72, glide: 0.95, dur: 1.05, gain: g, attack: 0.06 });
        a.noise(o, { filter: 'bandpass', f: 3400, to: 900, q: 2.2, dur: 1.05, gain: 0.6, attack: 0.05 });
        a.tone(a.drive(o, 2.4), { f: 96, to: 34, at: 0.95, dur: 0.4, gain: 0.9 });
        a.metal(o, 150, 0.6, 0.6, 0.97);
        a.noise(o, { filter: 'highpass', f: 2600, at: 1.1, dur: 0.9, gain: 0.35, attack: 0.05 });
        break;
      }
      case 'open': {
        const o = v(0.95, 0.4);
        a.noise(o, { filter: 'highpass', f: 1900, dur: 0.8, gain: 0.6, attack: 0.02 });
        a.metal(o, 240, 0.5, 0.5);
        a.metal(o, 300, 0.4, 0.4, 0.12);
        // El reactor, al aire, canta cada vez más agudo.
        for (const d of [0, 11]) a.tone(o, { type: 'sawtooth', f: 110, to: 440, glide: 3.2, at: 0.1, dur: 3.6, gain: 0.1, attack: 0.3, detune: d });
        break;
      }
      case 'salvo': {
        if (!a.every('salvo', 0.05)) break;
        const o = v(0.9, 0.35);
        const w = a.drive(o, 2.6);
        a.tone(w, { f: 190, to: 40, glide: 0.12, dur: 0.3, gain: 0.95 });
        a.noise(w, { filter: 'lowpass', f: 3000, to: 240, dur: 0.24, gain: 0.8 });
        a.noise(o, { filter: 'highpass', f: 3000, dur: 0.04, gain: 0.7 });
        break;
      }
      case 'rattle': {
        if (!a.every('rattle', 0.05)) break;
        const o = v(0.5, 0.15);
        a.noise(o, { filter: 'bandpass', f: 1700, to: 600, q: 1, dur: 0.05, gain: 0.9 });
        a.tone(o, { type: 'square', f: 210, to: 80, dur: 0.05, gain: 0.4 });
        break;
      }
      case 'gong': {
        // Gong de templo: parciales que no casan y un temblor largo.
        const o = v(1.2, 0.8);
        a.noise(o, { filter: 'bandpass', f: 900, to: 300, q: 0.8, dur: 0.16, gain: 0.5 });
        for (const [f, g, dur] of [[58, 0.7, 4.5], [87, 0.4, 3.8], [139, 0.3, 3.2], [203, 0.2, 2.6], [311, 0.13, 2], [467, 0.08, 1.4]] as const) {
          for (const d of [-5, 6]) a.tone(o, { f: f * 1.03, to: f, glide: 0.5, dur, gain: g / 2, attack: 0.012, detune: d });
        }
        break;
      }
      case 'grip': {
        const o = v(0.9, 0.35);
        a.metal(o, 170, 0.5, 0.45);
        a.metal(o, 260, 0.35, 0.3, 0.05);
        a.tone(a.drive(o, 2), { f: 110, to: 42, dur: 0.22, gain: 0.8 });
        break;
      }
      case 'smash': {
        const o = v(1.15, 0.4);
        a.tone(a.drive(o, 2.8), { f: 105, to: 26, dur: 0.6, gain: 1 });
        a.metal(o, 118, 0.6, 0.9);
        a.noise(o, { filter: 'lowpass', f: 2200, to: 110, dur: 0.42, gain: 0.85 });
        a.noise(o, { filter: 'bandpass', f: 3200, to: 900, q: 1, at: 0.05, dur: 0.3, gain: 0.25 });
        break;
      }
      case 'swipe': {
        const p = this.world.player;
        const o = this.at(clamp(r.x, p.x - 9, p.x + 9), r.z, 1, 0.3);
        a.noise(o, { filter: 'bandpass', f: 260, to: 1900, q: 0.9, dur: 1.15, gain: 0.95, attack: 0.3 });
        a.tone(a.drive(o, 2.4), { type: 'sawtooth', f: 64, to: 150, dur: 1.1, gain: 0.3, attack: 0.2 });
        break;
      }
      case 'mask': {
        const o = v(1.25, 0.6);
        a.tone(a.drive(o, 3), { f: 90, to: 22, dur: 0.95, gain: 1 });
        a.metal(o, 96, 0.8, 1.3);
        a.metal(o, 152, 0.5, 0.9, 0.07);
        a.metal(o, 230, 0.3, 0.6, 0.2);
        a.noise(o, { filter: 'lowpass', f: 2600, to: 90, dur: 0.7, gain: 0.9 });
        this.static(v(0.4, 0.4), 0.7, 0.8);
        break;
      }
      case 'rebuild': {
        const o = v(0.9, 0.55);
        const w = a.drive(o, 2);
        for (const d of [-8, 0, 9]) a.tone(w, { type: 'sawtooth', f: 46, to: 310, glide: 1.5, dur: 1.65, gain: 0.16, attack: 0.3, detune: d });
        for (let i = 0; i < 14; i++) a.tone(o, { type: 'square', f: note(SCALE[i % SCALE.length]!, 330), at: i * 0.1, dur: 0.06, gain: 0.1 });
        this.static(v(0.35, 0.4), 1.2, 1.2);
        break;
      }
    }
  }

  /** Interferencia de una imagen que se rompe; `k` sube el tono. */
  private static(out: GainNode, time: number, k: number): void {
    const { a } = this;
    for (let t = 0; t < time; t += 0.028) {
      a.noise(out, { filter: 'bandpass', f: rand(1400, 6800) * k, q: 5, at: t, dur: 0.024, gain: 0.8 });
      if (chance(0.5)) a.tone(out, { type: 'square', f: rand(300, 2600) * k, at: t, dur: 0.022, gain: 0.22 });
    }
  }

  /** Bramido de máquina grande; `k` sube el tono. */
  private roar(out: GainNode, k: number): void {
    const { a } = this;
    const w = a.drive(out, 3);
    for (const d of [-14, 0, 17]) a.tone(w, { type: 'sawtooth', f: 74 * k, to: 128 * k, glide: 0.3, dur: 1.1, gain: 0.2, attack: 0.05, detune: d });
    a.tone(w, { type: 'sawtooth', f: 300 * k, to: 90 * k, at: 0.1, dur: 0.9, gain: 0.14, attack: 0.08 });
    a.noise(w, { filter: 'bandpass', f: 420 * k, to: 1100 * k, q: 1.4, dur: 1, gain: 0.45, attack: 0.08 });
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

  /** El telón: un barrido largo que cubre lo que tarda en montarse el nivel. */
  travel(): void {
    if (!this.a.ready) return;
    const v = this.a.voice(0.55, 0, 0.7);
    this.a.noise(v, { filter: 'bandpass', f: 1800, to: 160, q: 0.8, dur: 2.4, gain: 0.7, attack: 0.05 });
    this.a.tone(v, { f: 220, to: 40, glide: 1.6, dur: 2, gain: 0.6, attack: 0.03 });
    [0, 7, 14, 19].forEach((s, i) => this.a.tone(v, { type: 'triangle', f: note(s, 220), at: 0.3 + i * 0.16, dur: 1.6, gain: 0.16, attack: 0.12 }));
  }

  /** Interferencia: la señal se recompone al llegar a Barrio Cero. */
  jam(): void {
    if (!this.a.ready) return;
    const v = this.a.voice(0.5, 0, 0.4);
    this.static(v, 0.5, 1);
    this.a.tone(v, { f: 130, to: 38, dur: 0.6, gain: 0.9 });
    this.a.tone(v, { type: 'square', f: 88, to: 880, glide: 0.3, at: 0.1, dur: 0.34, gain: 0.12 });
  }

  /** La luz de la ciudad: se va con un quejido y vuelve con un acorde que se asienta. */
  cityLights(on: boolean): void {
    const { a } = this;
    if (!a.ready) return;
    const v = a.voice(0.8, 0, 0.6);
    const w = a.drive(v, 2);
    if (on) {
      for (const at of [0, 0.09, 0.2, 0.34]) a.noise(v, { filter: 'bandpass', f: rand(2600, 5200), q: 3, at, dur: 0.05, gain: 0.5 });
      for (const s of [0, 7, 12, 16, 19]) a.tone(v, { type: 'triangle', f: note(s, 220), at: 0.15 + s * 0.018, dur: 2.2, gain: 0.16, attack: 0.3 });
      a.tone(w, { type: 'sawtooth', f: 50, to: 100, glide: 0.5, dur: 1.6, gain: 0.16, attack: 0.1 });
      return;
    }
    a.metal(v, 120, 0.7, 0.6);
    for (const d of [-9, 0, 8]) a.tone(w, { type: 'sawtooth', f: 210, to: 24, glide: 1.5, dur: 1.7, gain: 0.2, detune: d });
    a.noise(w, { filter: 'lowpass', f: 900, to: 60, brown: true, dur: 1.8, gain: 0.8 });
    a.duck(0.8, 1.4);
  }

  record(): void {
    if (!this.a.ready) return;
    const v = this.a.voice(0.6, 0, 0.55);
    [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => this.a.tone(v, { type: 'triangle', f: note(s, 440), at: 0.3 + i * 0.09, dur: 0.5, gain: 0.35 }));
  }
}
