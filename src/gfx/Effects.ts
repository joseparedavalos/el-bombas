import type { Texture } from 'three';
import { POWERS } from '../entities/PowerUp';
import type { Robot } from '../entities/robots/Robot';
import { ROBOTS } from '../game/config';
import { Tile } from '../game/level';
import type { LiquidKind, SectorId } from '../game/level';
import { chance, clamp, clamp01, damp, easeOutCubic, pick, rand, TAU } from '../game/math';
import type { TimeFlow } from '../game/TimeFlow';
import type { World } from '../game/World';
import type { Blast } from '../systems/BombSystem';
import { Beam, Mark } from './batches';
import type { RGB } from './batches';
import { mixRgb, rgb } from './color';
import { Debris } from './Debris';
import type { DrawList } from './DrawList';
import { Ghosts } from './Ghosts';
import { Particles, Puff } from './Particles';
import type { Stage } from './Stage';

interface Pulse {
  x: number;
  y: number;
  z: number;
  /** Radio inicial y final. */
  from: number;
  to: number;
  color: RGB;
  age: number;
  life: number;
  alpha: number;
  fill: number;
  dome: boolean;
  seed: number;
}

interface Scorch {
  x: number;
  z: number;
  r: number;
  age: number;
  seed: number;
}

interface Delayed {
  at: number;
  run: () => void;
}

/** Un rayo que acaba de caer: la centella se retuerce unas décimas antes de apagarse. */
interface Strike {
  x: number;
  z: number;
  age: number;
  color: RGB;
}

const FIRE: RGB = rgb(0xff7a1c, 1.25);
const EMBER: RGB = rgb(0xff3a08);
const SMOKE: RGB = [0.075, 0.074, 0.082];
const SMOKE_LIGHT: RGB = [0.13, 0.13, 0.145];
const DUST: RGB = [0.16, 0.155, 0.15];
const WHITE: RGB = [1.6, 1.5, 1.3];
const CYAN = rgb(0x2ff0ff);
const GOLD = rgb(0xffc83a);
const PINK = rgb(0xff48d0);
const RED = rgb(0xff2430);
const HOT = rgb(0xbfefff, 1.1);
const STEEL: RGB = [0.24, 0.27, 0.33];
const DARK: RGB = [0.05, 0.055, 0.07];
const SUIT = rgb(0xff7a1a, 0.8);
const VIOLET = rgb(0xa86bff, 1.2);
const SPRAY: RGB = [0.35, 0.95, 0.85];
const STEAM: RGB = [0.2, 0.3, 0.29];
const BRIDGE = rgb(0x46dcff);

const EMBERS = rgb(0xff8a3a, 1.5);
const DRIZZLE = rgb(0x9fb4ff, 0.32);
const WINDBLOWN = rgb(0xcfe6ff, 0.7);
const DUSTY = rgb(0xffe0a0, 0.8);
const PETAL = rgb(0xff9ac8, 0.9);
const FIREFLY = rgb(0xaaffc0, 1.6);
const WELD = rgb(0xffe08a, 2);
const GRIT = rgb(0xbcd4ff, 1.1);
const FROST = rgb(0xdaf6ff, 0.75);
const PLASMA = rgb(0xc47aff, 1.7);
const ROCK = rgb(0xffa050, 1.1);
const STONE: RGB = [0.17, 0.13, 0.11];
const ACID = rgb(0xb8ff2e, 1.05);
const VOLT = rgb(0x8fdcff, 1.3);
const MAGENTA = rgb(0xff3fa8, 1.1);
const ASH = rgb(0xff5a4a, 1.3);
const VIRUS = rgb(ROBOTS.hacker.color, 1.2);
const HAZE: RGB = [0.1, 0.045, 0.17];

/** Lo que flota en el aire de cada distrito: segundos entre partículas (con todo el detalle). */
const AIR: Record<SectorId, number> = {
  plaza: 0.16, neon: 0.011, helipuerto: 0.05, fundicion: 0.045, muelles: 0.12, jardin: 0.07,
  hangar: 0.14, montaje: 0.06, solar: 0.05, criolab: 0.045, nucleo: 0.04,
  mercado: 0.06, anden: 0.1, club: 0.07, azoteas: 0.07, cima: 0.05,
};

/** Salpicadura de cada líquido: color, vapor y, si quema, a qué color se apagan sus llamas. */
const SPLASH: Record<LiquidKind, { color: RGB; mist: RGB; burns?: RGB }> = {
  lava: { color: FIRE, mist: SMOKE, burns: EMBER },
  water: { color: SPRAY, mist: STEAM },
  coolant: { color: FROST, mist: [0.3, 0.4, 0.45] },
  plasma: { color: PLASMA, mist: [0.12, 0.07, 0.2], burns: rgb(0x7a1cff) },
};

const MAX_SCORCH = 26;
const SCORCH_LIFE = 11;
const STRIKE_LIFE = 0.3;

/** Traduce los hechos de la simulación en luz, fuego, metralla y sacudidas. */
export class Effects {
  readonly particles: Particles;
  readonly debris: Debris;
  readonly ghosts: Ghosts;
  /** Escala de cantidad de partículas según la gama del dispositivo. */
  private readonly detail: number;
  private readonly pulses: Pulse[] = [];
  private readonly scorches: Scorch[] = [];
  private readonly delayed: Delayed[] = [];
  private readonly strikes: Strike[] = [];
  private hurt = 0;
  private punch = 0;
  /** Interferencia en la imagen, de 0 a 1, y cuánto falta para que cambie de dibujo. */
  private jam = 0;
  private jamTick = 0;
  private trail = 0;
  /** Bajas muy seguidas: decide la duración del parón. */
  private recentKills = 0;
  private recentTimer = 0;
  private drift = 0;

  constructor(
    private readonly world: World,
    private readonly stage: Stage,
    private readonly flow: TimeFlow,
    noise: Texture,
  ) {
    this.detail = stage.highDetail ? 1 : 0.62;
    this.particles = new Particles(stage.highDetail ? 2600 : 1500, noise);
    stage.scene.add(this.particles.mesh);
    this.debris = new Debris(stage.scene, world.grid);
    this.ghosts = new Ghosts(stage.scene, world.player.model.ghost);
    this.subscribe();
  }

  clear(): void {
    this.pulses.length = this.scorches.length = this.delayed.length = this.strikes.length = 0;
    this.particles.clear();
    this.debris.clear();
    this.ghosts.clear();
    this.stage.lights.clear();
    this.hurt = this.punch = this.jam = this.trail = this.recentKills = 0;
  }

  /** La imagen se descompone un instante. Quien quita la vibración de cámara tampoco la ve. */
  disturb(amount: number): void {
    this.jam = Math.max(this.jam, amount * this.stage.rig.shakeScale);
  }

  // --------------------------------------------------------------- por evento

  private subscribe(): void {
    const { bus, player } = this.world;
    const { lights, rig } = this.stage;

    bus.on('blast', (b) => this.explosion(b));

    bus.on('bomb:throw', ({ x, y, z, heading, bomb }) => {
      const s = Math.sin(heading);
      const c = Math.cos(heading);
      const color = bomb.mega ? PINK : FIRE;
      this.puff(Puff.Glow, x, y, z, 0.5, 0.75, 0.09, color);
      this.sparks(x, y, z, 7, 7, 0.3, color, s * 7, 1.5, c * 7);
      for (let i = 0; i < 3; i++) this.smoke(x + s * 0.1, y, z + c * 0.1, s * rand(1, 3), rand(0.3, 1), c * rand(1, 3), 0.14, 0.42, rand(0.3, 0.5), SMOKE_LIGHT);
      lights.flash(x, y + 0.4, z, color, 14, 5, 0.12);
      rig.kick(-s, -c, 0.09);
    });

    bus.on('bomb:stick', ({ bomb: b, on }) => {
      if (on === 'robot') {
        this.sparks(b.x, b.y, b.z, 12, 6.5, 0.32, WHITE);
        this.puff(Puff.Glow, b.x, b.y, b.z, 0.35, 0.8, 0.13, WHITE);
      } else {
        for (let i = 0; i < 4; i++) {
          const a = rand(0, TAU);
          this.smoke(b.x, b.y - 0.1, b.z, Math.sin(a) * 1.8, 0.4, Math.cos(a) * 1.8, 0.12, 0.36, 0.4, DUST);
        }
        this.sparks(b.x, b.y, b.z, 4, 3.5, 0.22, GOLD);
      }
    });

    bus.on('overload', ({ count, robot }) => {
      this.pulse(robot.x, 0.05, robot.z, 0.4, 3 + count * 0.7, 0.5, GOLD, 1.1, 0, false);
      this.sparks(robot.x, robot.midY, robot.z, 18, 15, 0.6, GOLD);
      this.flow.hitStop(0.055 + 0.012 * Math.min(5, count));
      this.punch = Math.max(this.punch, 0.02 + 0.004 * count);
    });

    bus.on('chain:step', ({ count, x, z }) => {
      this.pulse(x, 0.05, z, 0.5, 3.2 + Math.min(4, count * 0.3), 0.4, mixRgb(FIRE, HOT, clamp01(count / 9)), 0.55, 0, false);
    });

    bus.on('robot:spawn', ({ robot: r }) => {
      this.pulse(r.x, 0.05, r.z, 0.3, r.radius + 1.6, 0.4, r.tint, 0.9, 0, false);
      this.bits(r.x, 0.2, r.z, r.boss ? 26 : 9, r.radius, 3.4, r.tint);
      lights.flash(r.x, 1.4, r.z, r.tint, r.boss ? 60 : 14, r.boss ? 14 : 6, 0.35);
      if (r.boss) {
        rig.addTrauma(0.6);
        this.dustRing(r.x, r.z, r.radius, 18, 7);
      }
    });

    bus.on('robot:hit', ({ robot: r, blocked }) => {
      if (blocked) this.sparks(r.x + Math.sin(r.heading) * r.radius, 1, r.z + Math.cos(r.heading) * r.radius, 10, 8, 0.35, r.tint);
      else this.sparks(r.x, r.midY, r.z, r.boss ? 10 : 6, 8, 0.4, WHITE);
    });

    bus.on('robot:kill', ({ robot, fell, x, z }) => {
      if (fell) this.plunge(x, z, robot.radius, robot.tint);
      else this.wreck(robot);
    });

    bus.on('bomb:lost', ({ bomb: b }) => this.plunge(b.x, b.z, 0.25, FIRE));

    bus.on('mine:arm', ({ x, z }) => {
      this.pulse(x, 0.05, z, 0.2, 1.1, 0.35, VIOLET, 0.9, 0, false);
      this.sparks(x, 0.3, z, 5, 3, 0.3, VIOLET);
    });
    bus.on('mine:tick', ({ x, z }) => {
      this.puff(Puff.Glow, x, 0.4, z, 0.5, 0.9, 0.12, VIOLET);
    });

    bus.on('bomb:lure', ({ bomb: b, robot: r }) => {
      this.puff(Puff.Glow, b.x, b.y, b.z, 0.35, 0.8, 0.16, r.tint);
      this.pulse(r.x, 0.05, r.z, r.radius + 1.8, r.radius * 0.7, 0.3, r.tint, 0.8, 0, false);
    });
    bus.on('bomb:bat', ({ bomb: b, robot: r }) => {
      const s = Math.sin(r.heading);
      const c = Math.cos(r.heading);
      this.puff(Puff.Glow, b.x, b.y, b.z, 0.5, 1.7, 0.16, WHITE);
      this.sparks(b.x, b.y, b.z, 20, 10, 0.45, GOLD, s * 6, 2, c * 6);
      lights.flash(b.x, b.y + 0.5, b.z, r.tint, 34, 7, 0.22);
      this.flow.hitStop(0.05);
      this.shake(0.14, r.x, r.z);
    });
    bus.on('bomb:hack', ({ bomb: b }) => {
      this.disturb(0.35);
      this.pulse(b.x, 0.05, b.z, b.blastRadius, 0.3, 0.3, VIRUS, 1.1, 0, false);
      this.glitch(b.x, b.y, b.z, 0.45, 18, VIRUS);
      lights.flash(b.x, 0.9, b.z, VIRUS, 24, 6, 0.3);
    });
    bus.on('bomb:free', ({ bomb: b }) => {
      this.glitch(b.x, b.y, b.z, 0.5, 12, VIRUS);
      this.pulse(b.x, 0.05, b.z, 0.3, b.blastRadius, 0.35, GOLD, 0.8, 0, false);
    });
    bus.on('dome:stop', ({ robot: r, x, y, z }) => {
      this.puff(Puff.Glow, x, y, z, 0.5, 1.3, 0.2, r.tint);
      this.sparks(x, y, z, 9, 5, 0.35, r.tint);
      this.pulse(r.x, 0.05, r.z, r.dome * 0.92, r.dome * 1.06, 0.3, r.tint, 0.9, 0, false);
    });
    bus.on('dome:hit', ({ robot: r }) => {
      this.pulse(r.x, 0.05, r.z, r.dome * 0.9, r.dome * 1.12, 0.4, r.tint, 1.1, 0, false);
      this.bits(r.x, 0.6, r.z, 14, r.dome * 0.9, 3, r.tint);
    });

    bus.on('robot:alert', ({ robot: r, kind }) => {
      const s = Math.sin(r.heading);
      const c = Math.cos(r.heading);
      switch (kind) {
        case 'shoot': {
          const [x, z] = [r.x + s * (r.radius + 1.15), r.z + c * (r.radius + 1.15)];
          this.puff(Puff.Glow, x, 1.25, z, 0.6, 1.1, 0.12, r.tint);
          this.sparks(x, 1.25, z, 8, 9, 0.25, r.tint, s * 8, 0, c * 8);
          lights.flash(x, 1.5, z, r.tint, 16, 6, 0.16);
          break;
        }
        case 'mortar': {
          const y = r.boss ? 2.8 : r.part ? r.midY + 0.6 : r.height + 0.3;
          this.puff(Puff.Glow, r.x, y, r.z, 0.7, 1.4, 0.16, r.tint);
          for (let i = 0; i < 4; i++) this.smoke(r.x, y, r.z, rand(-1, 1), rand(1, 2.4), rand(-1, 1), 0.3, 0.8, 0.6, SMOKE_LIGHT);
          break;
        }
        case 'slam':
          this.dustRing(r.x + s * 1.5, r.z + c * 1.5, 0.8, r.boss ? 16 : 10, r.boss ? 8 : 6);
          this.shake(r.boss ? 0.42 : 0.2, r.x, r.z);
          break;
        case 'stun':
          if (!r.boss) {
            this.sparks(r.x, r.midY, r.z, 10, 6, 0.45, GOLD);
            break;
          }
          this.dustRing(r.x + s, r.z + c, 0.8, 16, 8);
          this.sparks(r.x + s * 1.3, 1.5, r.z + c * 1.3, 22, 11, 0.6, GOLD);
          this.shake(0.55, r.x, r.z);
          break;
        case 'burst':
          if (r.part) {
            this.puff(Puff.Glow, r.x, r.midY + 0.7, r.z, 0.9, 1.6, 0.14, r.tint);
            this.sparks(r.x, r.midY + 0.6, r.z, 10, 7, 0.3, r.tint);
          } else if (!r.boss) {
            const [x, z] = [r.x + s * 0.95, r.z + c * 0.95];
            this.puff(Puff.Glow, x, 1.1, z, 0.3, 0.55, 0.08, r.tint);
            this.sparks(x, 1.1, z, 3, 5, 0.16, r.tint, s * 6, 0, c * 6);
          }
          lights.flash(r.x, 1.6, r.z, r.tint, r.boss ? 12 : 7, r.boss ? 8 : 5, 0.12);
          break;
        case 'crouch':
          this.pulse(r.x, 0.05, r.z, r.radius + 1.3, r.radius * 0.6, 0.34, r.tint, 0.8, 0, false);
          this.puff(Puff.Glow, r.x + s * 0.7, 0.7, r.z + c * 0.7, 0.25, 0.6, 0.3, r.tint);
          break;
        case 'roll':
        case 'leap':
          for (let i = 0; i < 6; i++) this.smoke(r.x, 0.2, r.z, -s * rand(1, 4) + rand(-1, 1), rand(0.3, 1), -c * rand(1, 4) + rand(-1, 1), 0.2, 0.55, 0.42, DUST);
          this.sparks(r.x, 0.3, r.z, 7, 4, 0.25, r.tint, -s * 5, 1, -c * 5);
          break;
        case 'dodge':
          this.bits(r.x, 0.5, r.z, 8, r.radius, 2, r.tint);
          for (let i = 0; i < 4; i++) this.smoke(r.x, 0.2, r.z, rand(-1.6, 1.6), rand(0.3, 0.8), rand(-1.6, 1.6), 0.18, 0.5, 0.4, DUST);
          break;
        case 'lay':
          this.puff(Puff.Glow, r.x - s * 0.5, 0.9, r.z - c * 0.5, 0.35, 0.7, 0.14, VIOLET);
          this.sparks(r.x - s * 0.5, 0.9, r.z - c * 0.5, 5, 4, 0.25, VIOLET);
          break;
        case 'heal':
          this.bits(r.x, 0.6, r.z, 8, r.radius, 3, r.tint);
          break;
        case 'cloak':
          this.pulse(r.x, 0.05, r.z, r.radius + 1.1, 0.2, 0.4, r.tint, 0.55, 0, false);
          this.bits(r.x, 0.2, r.z, 12, r.radius * 0.8, 3.2, r.tint);
          break;
        case 'reveal':
          this.pulse(r.x, 0.05, r.z, 0.2, r.radius + 1.8, 0.35, r.tint, 1.2, 0, false);
          this.bits(r.x, 0.4, r.z, 14, r.radius, 2.4, r.tint);
          lights.flash(r.x, 1.4, r.z, r.tint, 18, 6, 0.3);
          break;
        case 'slash':
          this.sparks(r.x + s, 0.9, r.z + c, 12, 7, 0.25, r.tint, s * 4, 0.5, c * 4);
          this.puff(Puff.Glow, r.x + s, 0.9, r.z + c, 0.9, 1.6, 0.12, r.tint);
          break;
        case 'beam':
          this.puff(Puff.Glow, r.x + s * 0.9, r.boss ? r.midY : 1.15, r.z + c * 0.9, 0.7, 1.3, 0.18, r.tint);
          lights.flash(r.x + s * 1.4, 1.5, r.z + c * 1.4, r.tint, 26, 8, 0.4);
          this.shake(0.12, r.x, r.z);
          break;
        case 'charge':
          this.pulse(r.x, 0.05, r.z, r.radius + 3, r.radius * 0.6, 0.5, r.tint, 0.8, 0, false);
          break;
        case 'summon':
          this.bits(r.x, r.midY, r.z, 16, r.radius, 4, r.tint);
          break;
        case 'split':
          this.pulse(r.x, 0.05, r.z, 0.3, 2.2, 0.35, r.tint, 1, 0, false);
          this.sparks(r.x, 0.6, r.z, 16, 8, 0.45, r.tint);
          lights.flash(r.x, 1.2, r.z, r.tint, 20, 6, 0.25);
          break;
        case 'dig':
          this.dustRing(r.x, r.z, 0.5, 9, 3.4);
          this.debris.burst(r.x + s * 0.5, 0.2, r.z + c * 0.5, 0.4, Math.round(6 * this.detail), 4, [STEEL, DARK, DARK]);
          break;
        case 'erupt':
          this.dustRing(r.x, r.z, 0.7, 14, 6);
          this.debris.burst(r.x, 0.3, r.z, 0.6, Math.round(12 * this.detail), 7, [STEEL, DARK, DARK]);
          this.sparks(r.x, 0.3, r.z, 14, 9, 0.5, r.tint);
          lights.flash(r.x, 1.2, r.z, r.tint, 30, 7, 0.3);
          this.shake(0.3, r.x, r.z);
          break;
        case 'spark':
          this.pulse(r.x, 0.05, r.z, r.radius + 2, r.radius * 0.6, 0.5, r.tint, 0.8, 0, false);
          this.sparks(r.x, r.height, r.z, 8, 4, 0.35, r.tint);
          break;
        case 'arc':
          this.sparks(r.x, r.height, r.z, 14, 7, 0.4, r.tint);
          lights.flash(r.x, 2, r.z, r.tint, 34, 9, 0.5);
          this.shake(0.08, r.x, r.z);
          break;
        case 'dome':
          this.pulse(r.x, 0.05, r.z, 0.6, r.dome, 0.4, r.tint, 1, 0, false);
          this.pulse(r.x, 0.05, r.z, 0.6, r.dome, 0.4, r.tint, 0.7, 0.3, true);
          this.bits(r.x, 0.3, r.z, 14, r.dome * 0.7, 3, r.tint);
          break;
        case 'shatter':
          // La cúpula salta en pedazos de luz.
          this.pulse(r.x, 0.05, r.z, 3, 5.2, 0.5, r.tint, 1.3, 0, false);
          this.pulse(r.x, 0.05, r.z, 3.2, 4, 0.34, r.tint, 1.2, 0.5, true);
          this.bits(r.x, 0.8, r.z, 60, 3.1, 4.5, r.tint);
          this.sparks(r.x, 2.4, r.z, 24, 9, 0.6, r.tint);
          lights.flash(r.x, 2.4, r.z, r.tint, 70, 12, 0.45);
          this.flow.hitStop(0.05);
          this.shake(0.4, r.x, r.z);
          break;
        case 'pull':
          this.pulse(r.x, 0.05, r.z, 7.5, 1, 0.6, r.tint, 0.9, 0, false);
          this.sparks(r.x, r.midY, r.z, 14, 5, 0.4, r.tint);
          lights.flash(r.x, 1.6, r.z, r.tint, 26, 9, 0.7);
          break;
        case 'dive':
          this.plunge(r.x, r.z, 1.3, r.tint);
          this.shake(0.25, r.x, r.z);
          break;
        case 'breach':
          this.plunge(r.x, r.z, 1.6, r.tint);
          this.dustRing(r.x, r.z, 1.4, 14, 5);
          this.sparks(r.x, 0.4, r.z, 26, 13, 0.7, r.tint, s * 3, 5, c * 3);
          lights.flash(r.x, 2, r.z, r.tint, 90, 14, 0.6);
          this.shake(0.5, r.x, r.z);
          break;
        case 'roar':
          this.pulse(r.x, 0.05, r.z, r.radius, r.radius + 4.5, 0.6, r.tint, 0.9, 0, false);
          this.shake(0.22, r.x, r.z);
          break;
        case 'bare':
          this.pulse(r.x, 0.05, r.z, r.radius, 7, 0.8, r.tint, 1.3, 0, false);
          this.debris.burst(r.x, r.midY, r.z, 0.9, Math.round(22 * this.detail), 8, [STEEL, STEEL, DARK]);
          this.sparks(r.x, r.midY, r.z, 30, 12, 0.7, GOLD);
          lights.flash(r.x, r.midY + 1, r.z, r.tint, 120, 15, 0.8);
          this.flow.hitStop(0.09);
          this.punch = Math.max(this.punch, 0.05);
          this.shake(0.6, r.x, r.z);
          break;
        case 'draw':
          if (r.boss) break;
          // Un destello recorre la hoja.
          this.puff(Puff.Glow, r.x - c * 0.5, 1.3, r.z + s * 0.5, 0.15, 1.1, 0.22, WHITE);
          this.pulse(r.x, 0.05, r.z, r.radius + 1.6, r.radius * 0.5, 0.4, r.tint, 0.8, 0, false);
          break;
        case 'parry':
          this.pulse(r.x, 0.05, r.z, 0.4, r.radius + 1.9, 0.3, r.tint, 1.1, 0, false);
          break;
        case 'rev':
          for (let i = 0; i < 4; i++) this.smoke(r.x, 0.15, r.z, rand(-1.4, 1.4), rand(0.2, 0.7), rand(-1.4, 1.4), 0.2, 0.6, 0.45, DUST);
          this.sparks(r.x, 0.12, r.z, 9, 6, 0.3, r.tint, -s * 3, 0.6, -c * 3);
          break;
        case 'hack':
          this.glitch(r.x, r.midY + 0.9, r.z, r.boss ? 2.2 : 0.5, r.boss ? 44 : 14, r.tint);
          if (r.boss) this.disturb(0.5);
          break;
        case 'swap':
          // Todas las figuras del corro se rompen a la vez: a ver cuál era.
          for (const o of this.world.robots.list) {
            if (o !== r && !o.phantom) continue;
            this.glitch(o.x, o.midY, o.z, 0.7, 14, o.tint);
            this.puff(Puff.Glow, o.x, o.midY, o.z, 0.6, 1.3, 0.14, o.tint);
          }
          break;
        case 'latch':
          this.pulse(r.x, 0.05, r.z, 2.2, 0.4, 0.3, r.tint, 1.1, 0, false);
          this.sparks(r.x, 1, r.z, 12, 5, 0.35, r.tint);
          this.shake(0.16, r.x, r.z);
          break;
        case 'shake':
          this.sparks(r.x, 1, r.z, 14, 6, 0.4, r.tint, r.vx * 0.5, 1.5, r.vz * 0.5);
          this.pulse(r.x, 0.05, r.z, 0.3, 1.8, 0.28, r.tint, 0.9, 0, false);
          break;
        case 'spot':
          this.puff(Puff.Glow, r.x, r.midY - 0.3, r.z, 0.8, 2, 0.2, r.tint);
          break;
        case 'alarm':
          this.puff(Puff.Glow, r.x, r.midY, r.z, 1, 3, 0.3, RED);
          this.pulse(r.x, 0.05, r.z, 0.5, 5, 0.5, RED, 0.9, 0, false);
          lights.flash(r.x, r.midY, r.z, RED, 60, 13, 0.7);
          this.shake(0.12, r.x, r.z);
          break;
        case 'horn':
          if (!r.active) break;
          // Las dos chimeneas sueltan vapor.
          for (const e of [-0.56, 0.56]) {
            for (let i = 0; i < 7; i++) this.smoke(r.x + s * 1.1 + c * e, 3, r.z + c * 1.1 - s * e, rand(-0.5, 0.5) - s * 2, rand(3, 6.5), rand(-0.5, 0.5), 0.3, 1.2, rand(0.6, 1.1), SMOKE_LIGHT);
          }
          this.shake(0.14, r.x, r.z);
          break;
        case 'brake':
          this.grind(r, 0.95);
          break;
        case 'open':
          // Salta el vapor a presión y el reactor queda al aire.
          this.pulse(r.x, 0.05, r.z, r.radius, 5, 0.6, r.tint, 1, 0, false);
          for (let i = 0; i < 12; i++) {
            const e = i % 2 ? 1 : -1;
            this.smoke(r.x - s * 1.5 + c * e, 2.3, r.z - c * 1.5 - s * e, c * e * rand(2, 6), rand(1, 3), -s * e * rand(2, 6), 0.3, 1, rand(0.5, 0.9), SMOKE_LIGHT);
          }
          this.sparks(r.x - s * 1.5, 2.4, r.z - c * 1.5, 18, 8, 0.5, r.tint);
          lights.flash(r.x - s * 1.5, 3.4, r.z - c * 1.5, r.tint, 60, 10, 0.5);
          break;
        case 'salvo':
          lights.flash(r.x, 1.6, r.z, r.tint, 34, 9, 0.2);
          this.sparks(r.x, 1.1, r.z, 10, 12, 0.3, r.tint);
          for (let i = 0; i < 4; i++) this.smoke(r.x + rand(-1, 1), 1.1, r.z, rand(-1, 1), rand(0.4, 1.2), rand(-2.5, 2.5), 0.3, 1, rand(0.5, 0.9), SMOKE_LIGHT);
          this.shake(0.16, r.x, r.z);
          break;
        case 'rattle':
          lights.flash(r.x, 2.2, r.z, r.tint, 9, 6, 0.1);
          break;
        case 'gong':
          this.pulse(r.x, 0.05, r.z + 4, 1, 16, 1.3, r.tint, 0.9, 0, false);
          this.disturb(0.75);
          this.shake(0.3, r.x, r.z + 4);
          break;
        case 'grip':
          this.dustRing(r.x, r.z + 0.6, 0.9, 8, 3);
          this.sparks(r.x, 0.2, r.z + 1, 10, 6, 0.35, GOLD);
          this.shake(0.16, r.x, r.z);
          break;
        case 'smash':
          // La palma entera contra el suelo: onda, cascotes y grietas.
          this.dustRing(r.x, r.z, 1.3, 20, 9);
          this.pulse(r.x, 0.06, r.z, 0.8, 3.4, 0.32, r.tint, 1.4, 0, false);
          this.pulse(r.x, 0.06, r.z, 1, 2.8, 0.26, WHITE, 0.7, 0.2, true);
          this.debris.burst(r.x, 0.3, r.z, 1.3, Math.round(14 * this.detail), 7, [STEEL, DARK, DARK]);
          this.sparks(r.x, 0.2, r.z, 24, 12, 0.45, r.tint);
          this.scorch(r.x, r.z, 1.5);
          lights.flash(r.x, 1.6, r.z, r.tint, 60, 11, 0.3);
          this.flow.hitStop(0.03);
          this.shake(0.5, r.x, r.z);
          break;
        case 'swipe':
          this.sparks(r.x, 0.2, r.z, 14, 9, 0.4, r.tint);
          this.shake(0.2, r.x, r.z);
          break;
        case 'mask': {
          // La máscara se desploma sobre el borde.
          const z = r.z + 1.7;
          this.dustRing(r.x, z, 1.8, 26, 10);
          this.pulse(r.x, 0.06, z, 1, 8.5, 0.7, GOLD, 1.3, 0, false);
          this.debris.burst(r.x, 0.8, z, 1.8, Math.round(24 * this.detail), 8, [STEEL, r.tint, DARK, DARK]);
          this.sparks(r.x, 0.8, z, 40, 12, 0.7, GOLD);
          this.glitch(r.x, 1.4, z, 2, 40, r.tint);
          for (let i = 0; i < 8; i++) this.smoke(r.x + rand(-2, 2), 0.4, z, rand(-2, 2), rand(0.6, 2), rand(0, 3), 0.5, 1.4, rand(0.8, 1.3), SMOKE);
          lights.flash(r.x, 3, z, r.tint, 130, 16, 0.7);
          this.flow.hitStop(0.1);
          this.punch = Math.max(this.punch, 0.06);
          this.disturb(0.7);
          this.shake(0.8, r.x, z);
          break;
        }
        case 'rebuild':
          // Se rehace a base de código.
          this.glitch(r.x, 1.2, r.z + 1, 2.4, 60, r.tint);
          for (let i = 0; i < 3; i++) this.pulse(r.x, 0.05, r.z + 1.4, 7 + i, 1, 0.5 + i * 0.22, r.tint, 0.8, 0, false);
          lights.flash(r.x, 3, r.z + 1, r.tint, 90, 16, 1);
          this.disturb(0.4);
          this.shake(0.35, r.x, r.z);
          break;
      }
    });

    bus.on('blade:fall', ({ ax, az, bx, bz }) => {
      const n = Math.hypot(bx - ax, bz - az);
      for (let d = 0.6; d < n; d += 1.5) {
        const x = ax + ((bx - ax) * d) / n;
        const z = az + ((bz - az) * d) / n;
        this.sparks(x, 0.15, z, 4, 7, 0.4, mixRgb(RED, WHITE, 0.4), 0, 3, 0);
      }
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      lights.flash(x, 2.2, z, RED, 46, 13, 0.24);
      this.shake(0.2, x, z);
    });

    bus.on('crate:break', ({ x, z, barrel }) => {
      this.debris.burst(x, 0.6, z, 0.75, Math.round((barrel ? 7 : 9) * this.detail), 5, barrel ? [RED, DARK] : [STEEL, SUIT, STEEL, DARK]);
      if (!barrel) {
        this.sparks(x, 0.6, z, 6, 5, 0.35, CYAN);
        for (let i = 0; i < 4; i++) this.smoke(x + rand(-0.4, 0.4), 0.4, z + rand(-0.4, 0.4), rand(-1.5, 1.5), rand(0.5, 1.6), rand(-1.5, 1.5), 0.32, 0.8, rand(0.45, 0.8), DUST);
      }
    });

    bus.on('crate:land', ({ x, z }) => {
      this.dustRing(x, z, 0.6, 7, 4);
      this.shake(0.1, x, z);
    });

    bus.on('projectile:block', ({ x, y, z, color }) => {
      this.sparks(x, y, z, 5, 5, 0.25, color);
      this.puff(Puff.Glow, x, y, z, 0.3, 0.6, 0.1, color);
    });

    bus.on('power:spawn', ({ kind, x, z }) => this.bits(x, 0.3, z, 7, 0.4, 3, rgb(POWERS[kind].color)));

    bus.on('power:pick', ({ kind, x, z }) => {
      const c = rgb(POWERS[kind].color);
      this.bits(x, 0.3, z, 20, 0.6, 5.5, c);
      this.pulse(x, 0.05, z, 0.3, 2.4, 0.45, c, 1, 0, false);
      this.pulse(x, 0.2, z, 0.4, 1.7, 0.4, c, 0.9, 0.4, true);
      lights.flash(x, 1.2, z, c, 26, 7, 0.4);
    });

    bus.on('player:dash', ({ x, z, dx, dz }) => {
      this.trail = 1e-4;
      this.pulse(x, 0.05, z, 0.2, 1.5, 0.28, CYAN, 0.9, 0, false);
      this.sparks(x, 0.5, z, 12, 5, 0.3, CYAN, -dx * 7, 0.6, -dz * 7);
      for (let i = 0; i < 5; i++) this.smoke(x, 0.2, z, -dx * rand(1, 4) + rand(-1, 1), rand(0.2, 0.8), -dz * rand(1, 4) + rand(-1, 1), 0.2, 0.6, 0.45, DUST);
      rig.kick(dx, dz, 0.16);
    });

    bus.on('player:hurt', ({ x, z, amount }) => {
      this.hurt = 1;
      this.sparks(x, 1, z, 16, 8, 0.45, RED);
      rig.addTrauma(0.28 + amount * 0.008);
      this.flow.hitStop(0.06);
      this.punch = Math.max(this.punch, 0.035);
      this.disturb(0.2 + amount * 0.008);
    });

    bus.on('player:shield', ({ x, z }) => {
      this.pulse(x, 0.1, z, 1.1, 2.7, 0.42, CYAN, 1.3, 0.7, true);
      this.bits(x, 0.8, z, 22, 0.9, 6, CYAN);
      lights.flash(x, 1.2, z, CYAN, 36, 8, 0.4);
      rig.addTrauma(0.3);
      this.flow.hitStop(0.05);
    });

    bus.on('player:heal', () => this.bits(player.x, 0.2, player.z, 16, 0.5, 3.4, rgb(0x5dff8a)));

    bus.on('player:death', ({ x, z }) => {
      this.fireball(x, 0.8, z, 3.4, FIRE, 1.3);
      this.debris.burst(x, 0.9, z, 0.8, 26, 8, [SUIT, STEEL, SUIT, DARK]);
      lights.flash(x, 1.6, z, FIRE, 160, 16, 0.7);
      rig.addTrauma(0.9);
      this.flow.slowMotion(0.22, 1.5);
      this.punch = 0.08;
      this.disturb(0.8);
    });

    bus.on('boss:spawn', ({ robot: r }) => rig.glanceAt(r.x, r.z, 2.2));

    bus.on('bridge:tile', ({ x, z }) => {
      this.pulse(x, 0.05, z, 0.3, 1.15, 0.32, BRIDGE, 0.8, 0, false);
      this.sparks(x, 0.1, z, Math.round(5 * this.detail), 4.5, 0.3, BRIDGE);
      this.shake(0.05, x, z);
    });
    bus.on('sector:seal', () => this.stage.rig.addTrauma(0.45));
    bus.on('puddle:spark', ({ puddle: p }) => {
      const { grid } = this.world;
      for (let i = 0; i < Math.min(5, p.cells.length); i++) {
        const at = grid.center(pick(p.cells));
        this.sparks(at.x, 0.1, at.z, 6, 5, 0.35, VOLT, 0, 2, 0);
      }
    });
    bus.on('puddle:live', ({ puddle: p }) => {
      lights.flash(p.x, 1, p.z, VOLT, 46, 9, 1.1);
      this.bits(p.x, 0.1, p.z, 16, 2, 3.5, VOLT);
      this.shake(0.12, p.x, p.z);
    });
    bus.on('panels:live', ({ x, z }) => {
      lights.flash(x, 1.6, z, MAGENTA, 34, 12, 0.4);
      this.shake(0.1, x, z);
    });
    // El rebufo del tren: tiembla el andén y vuelan papeles hacia donde va.
    bus.on('train:pass', ({ track, time }) => {
      if (Math.abs(player.z - track.z) > 13 || player.x > track.x1 + 9) return;
      for (let t = 0; t < time; t += 0.09) {
        this.after(t, () => {
          this.shake(0.1, player.x, track.z);
          for (const e of [-1, 1]) {
            this.particles.emit({
              kind: chance(0.4) ? Puff.Bit : Puff.Smoke, x: player.x + rand(-9, 9), y: rand(0.1, 1), z: track.z + e * rand(1.6, 2.6),
              vx: track.dir * rand(8, 15), vy: rand(0.4, 2.4), vz: e * rand(0.5, 2.5), life: rand(0.35, 0.7), size: rand(0.05, 0.12), sizeEnd: rand(0.2, 0.4),
              color: DUST, colorEnd: DUST, drag: 2,
            });
          }
        });
      }
    });
    // La recoge un haz de luz y la nave levanta el polvo del helipuerto.
    bus.on('level:leave', ({ level: { exit } }) => {
      if (!exit) return;
      const { x, z } = exit;
      this.pulse(x, 0.05, z, 2.4, 0.3, 0.45, CYAN, 1.4, 0, false);
      this.puff(Puff.Glow, x, 1, z, 1.4, 0.2, 0.35, CYAN);
      this.sparks(x, 0.4, z, 28, 5, 0.7, CYAN, 0, 9, 0);
      lights.flash(x, 1.6, z, CYAN, 70, 9, 0.5);
      const ship = exit.vessel;
      if (ship.kind !== 'nave') {
        // La cápsula: saltan los pernos y sale empujada por una llamarada.
        this.after(0.5, () => {
          this.dustRing(ship.x, ship.z, 1.2, 18, 8);
          this.sparks(ship.x, 0.4, ship.z, 34, 12, 0.7, GOLD);
          lights.flash(ship.x, 1.2, ship.z, FIRE, 120, 13, 0.9);
          this.shake(0.6, ship.x, ship.z);
        });
        for (let i = 0; i < 16; i++) {
          this.after(0.52 + i * 0.035, () => {
            for (let j = 0; j < 4; j++) {
              this.particles.emit({
                kind: Puff.Fire, x: ship.x + rand(-0.5, 0.5), y: 0.3 + i * 0.12, z: ship.z + rand(-0.5, 0.5), vx: rand(-2, 2), vy: rand(-3, -1), vz: rand(-1, 2),
                life: rand(0.3, 0.6), size: 0.6, sizeEnd: 1.1, color: FIRE, colorEnd: EMBER, drag: 2.2,
              });
            }
          });
        }
        return;
      }
      for (let i = 0; i < 11; i++) {
        this.after(0.1 + i * 0.13, () => {
          this.dustRing(ship.x, ship.z, 1.2 + i * 0.22, 12, 5 + i * 0.4);
          this.shake(0.1, ship.x, ship.z);
        });
      }
    });
    // De los puentes que se abren, la cámara mira el que lleva al siguiente distrito.
    bus.on('sector:goal', ({ sector }) => {
      const { grid, sectors } = this.world;
      const opening = sectors.spans.find((s) => s.t === 0 && (s.bridge.a === sector.index || s.bridge.b === sector.index));
      if (!opening) return;
      const { cells } = opening.bridge;
      const at = grid.center(cells[cells.length >> 1]!);
      rig.glanceAt(at.x, at.z, 2.6);
      lights.flash(at.x, 2, at.z, BRIDGE, 60, 14, 1.2);
    });
  }

  /** Algo se va por el borde: chapuzón en lo que llene el canal, o nada más que un destello en el abismo. */
  private plunge(x: number, z: number, size: number, tint: RGB): void {
    const { grid } = this.world;
    if (grid.tile(x, z) !== Tile.Liquid) {
      this.puff(Puff.Glow, x, -0.4, z, size, size * 2.2, 0.3, tint);
      this.sparks(x, -0.2, z, Math.round(10 * size) + 3, 4, 0.6, tint, 0, -6, 0);
      return;
    }
    const { color, mist, burns } = SPLASH[grid.level.sectors[grid.sector(x, z)]!.liquid];
    const n = 0.6 + size;
    this.after(0.16, () => {
      this.pulse(x, 0.02, z, size, size * 2 + 1.2, 0.5, color, 0.9, 0, false);
      this.sparks(x, 0, z, Math.round(16 * n), 6, 0.7, color, 0, 5, 0);
      for (let i = 0; i < 5 * n; i++) this.smoke(x + rand(-0.4, 0.4), 0, z + rand(-0.4, 0.4), rand(-0.8, 0.8), rand(1.4, 3), rand(-0.8, 0.8), 0.3, 0.9, rand(0.6, 1), mist);
      if (!burns) return;
      for (let i = 0; i < 7 * n; i++) {
        this.particles.emit({
          kind: Puff.Fire, x: x + rand(-0.3, 0.3), y: -0.2, z: z + rand(-0.3, 0.3), vx: rand(-1.2, 1.2), vy: rand(1.5, 4), vz: rand(-1.2, 1.2),
          life: rand(0.4, 0.8), size: 0.3 * n, sizeEnd: 0.75 * n, color, colorEnd: burns, drag: 2.4,
        });
      }
      this.stage.lights.flash(x, 1, z, color, 40 * n, 8, 0.5);
    });
  }

  // ------------------------------------------------------------- explosiones

  private explosion(b: Blast): void {
    const depth = clamp01(b.depth / 7);
    let tint: RGB;
    switch (b.kind) {
      case 'boss': tint = b.color ?? RED; break;
      case 'mega': tint = PINK; break;
      case 'kamikaze': tint = rgb(0xff4a28, 1.2); break;
      case 'mine': tint = VIOLET; break;
      case 'charge': tint = rgb(0xff5a2a, 1.2); break;
      case 'meteor': tint = ROCK; break;
      case 'bolt': tint = VOLT; break;
      case 'vertebra': tint = mixRgb(FIRE, ACID, 0.6); break;
      case 'wagon': tint = mixRgb(FIRE, GOLD, 0.35); break;
      case 'leech': tint = ACID; break;
      case 'hacked': tint = VIRUS; break;
      default: tint = b.stacked > 1 ? mixRgb(FIRE, GOLD, 0.7) : FIRE;
    }
    // La cadena se va calentando: del naranja al blanco azulado.
    if (b.kind !== 'boss') tint = mixRgb(tint, HOT, depth * 0.75);
    const power = b.kind === 'mega' ? 1.5 : b.stacked > 1 ? 1.25 : b.kind === 'boss' ? 0.7 : 1;
    // Lo que revienta por debajo de la plataforma se queda allí.
    this.fireball(b.x, b.y < -1.5 ? b.y : Math.max(0.35, b.y), b.z, b.radius, tint, power);
    if (b.kind === 'bolt') {
      this.strikes.push({ x: b.x, z: b.z, age: 0, color: VOLT });
      this.stage.lights.flash(b.x, 4, b.z, VOLT, 190, 26, 0.3);
      this.punch = Math.max(this.punch, 0.03);
    }
    if (b.kind === 'meteor') this.debris.burst(b.x, 0.5, b.z, 0.6, Math.round(10 * this.detail), 7, [STONE, STONE, ROCK]);
    this.stage.lights.flash(b.x, b.y + 1.5, b.z, tint, 17 * b.radius * power, b.radius * 4.6, 0.36);
    this.shake(0.105 * b.radius * (0.8 + power * 0.25), b.x, b.z);
    if (b.kind === 'mega') {
      this.flow.hitStop(0.085);
      this.punch = Math.max(this.punch, 0.06);
      this.pulse(b.x, 0.1, b.z, 0.6, b.radius * 1.25, 0.65, CYAN, 0.8, 0, true);
    } else if (b.kind !== 'boss') this.punch = Math.max(this.punch, 0.006 * b.radius * power);
  }

  private fireball(x: number, y: number, z: number, r: number, tint: RGB, power: number): void {
    const n = this.detail;
    if (y > 0) this.pulse(x, 0.06, z, r * 0.25, r, 0.32, tint, 1.05 * power, 0, false);
    this.pulse(x, y > 3 ? y - r * 0.4 : y * 0.5, z, r * 0.22, r * 0.94, 0.27, tint, 0.65 * power, 0.4, true);
    if (y < 2.5) this.scorch(x, z, r * 0.72);

    this.puff(Puff.Glow, x, y + 0.2, z, r * 0.6, r * 0.95, 0.075, [1.5, 1.3, 1]);
    this.puff(Puff.Glow, x, y + 0.2, z, r * 1.25, r * 0.8, 0.3, mixRgb([0, 0, 0], tint, 0.42));
    const fires = Math.round((10 + r * 3.4) * n);
    for (let i = 0; i < fires; i++) {
      const a = rand(0, TAU);
      const d = Math.sqrt(Math.random()) * r * 0.62;
      const v = rand(1.2, 4.4) * (0.6 + r * 0.16);
      this.particles.emit({
        kind: Puff.Fire,
        x: x + Math.sin(a) * d * 0.5, y: y + rand(-0.1, 0.5), z: z + Math.cos(a) * d * 0.5,
        vx: Math.sin(a) * v, vy: rand(0.4, 2.8), vz: Math.cos(a) * v,
        life: rand(0.4, 0.8), size: r * rand(0.14, 0.24), sizeEnd: r * rand(0.32, 0.48),
        color: tint, colorEnd: EMBER, drag: 3.4, gravity: -1.4, delay: rand(0, 0.06),
      });
    }
    const smokes = Math.round((4 + r * 1.3) * n);
    for (let i = 0; i < smokes; i++) {
      const a = rand(0, TAU);
      const d = rand(0.1, 0.55) * r;
      this.particles.emit({
        kind: Puff.Smoke,
        x: x + Math.sin(a) * d, y: y + rand(0, 0.5), z: z + Math.cos(a) * d,
        vx: Math.sin(a) * rand(0.4, 1.6), vy: rand(0.8, 2), vz: Math.cos(a) * rand(0.4, 1.6),
        life: rand(0.7, 1.25), size: r * rand(0.18, 0.26), sizeEnd: r * rand(0.42, 0.62),
        color: SMOKE, colorEnd: SMOKE, drag: 1.4, delay: rand(0.1, 0.24),
      });
    }
    this.sparks(x, y + 0.2, z, Math.round((9 + r * 4) * n * power), 7 + r * 2.6, 0.62, mixRgb(tint, WHITE, 0.35));
  }

  private wreck(r: Robot): void {
    const tint = rgb(ROBOTS[r.kind].color, 0.9);
    if (r.phantom) {
      // Solo era luz: se apaga en tiras, sin chatarra.
      this.glitch(r.x, r.midY, r.z, 0.9, 34, tint);
      this.puff(Puff.Glow, r.x, r.midY, r.z, 1.1, 0.2, 0.25, tint);
      return;
    }
    const big = r.boss ? 2.4 : r.kind === 'tank' || r.kind === 'magnet' ? 1.6 : r.radius > 0.7 ? 1.3 : 1;
    const n = Math.round((r.boss ? 46 : 7 + r.radius * 7) * this.detail);
    this.debris.burst(r.x, r.midY, r.z, r.radius, n, 5.4 + big * 1.5, [STEEL, tint, DARK, STEEL]);
    this.sparks(r.x, r.midY, r.z, Math.round(12 * big), 11, 0.55, mixRgb(tint, WHITE, 0.4));
    this.puff(Puff.Glow, r.x, r.midY, r.z, r.radius * 1.3, r.radius * 2.6, 0.2, tint);
    for (let i = 0; i < 4 * big; i++) this.smoke(r.x, r.midY, r.z, rand(-1.5, 1.5), rand(1, 2.6), rand(-1.5, 1.5), 0.3 * big, 0.75 * big, rand(0.6, 1.1), SMOKE);
    // Un cuerpo largo se parte por los dos extremos.
    if (r.spine > 0) {
      for (const e of [-1, 1]) {
        const x = r.x + Math.sin(r.heading) * e * (r.spine + 0.6);
        const z = r.z + Math.cos(r.heading) * e * (r.spine + 0.6);
        this.after(rand(0.06, 0.16), () => {
          this.fireball(x, Math.max(0.6, r.midY), z, 1.7, FIRE, 0.8);
          this.debris.burst(x, 1, z, 0.8, Math.round(9 * this.detail), 8, [STEEL, tint, DARK]);
        });
      }
    }

    this.recentKills = this.recentTimer > 0 ? this.recentKills + 1 : 1;
    this.recentTimer = 0.24;
    if (this.recentKills > 1) this.flow.hitStop(Math.min(0.12, 0.03 + 0.016 * this.recentKills));
    if (r.boss) this.bossDeath(r);
  }

  /** Estallidos encadenados sobre los restos y una deflagración final a cámara lenta. */
  private bossDeath(r: Robot): void {
    const { x, z, radius, tint, spine } = r;
    // El Leviatán puede caer en pleno salto.
    const y = Math.max(1.2, r.midY);
    this.flow.slowMotion(0.28, 1.5);
    this.punch = 0.08;
    this.stage.rig.addTrauma(0.8);
    this.fireball(x, y, z, radius * 1.9, FIRE, 1.2);
    for (let i = 0; i < 8; i++) {
      this.after(0.08 + i * 0.075, () => {
        const along = rand(-spine, spine);
        const px = x + rand(-1.8, 1.8) + Math.sin(r.heading) * along;
        const pz = z + rand(-1.8, 1.8) + Math.cos(r.heading) * along;
        this.fireball(px, y + rand(-0.6, 0.8), pz, rand(1.2, 2), i % 2 ? FIRE : tint, 0.7);
        this.stage.lights.flash(px, 2, pz, FIRE, 40, 9, 0.2);
        this.shake(0.2, px, pz);
      });
    }
    this.after(0.74, () => {
      this.fireball(x, y + 0.2, z, 6, mixRgb(tint, FIRE, 0.4), 1.6);
      this.pulse(x, 0.08, z, 1, 11, 0.8, tint, 1.2, 0, false);
      this.pulse(x, 0.1, z, 1, 8, 0.6, WHITE, 0.7, 0.2, true);
      this.debris.burst(x, y + 0.2, z, 1.4, 30, 11, [STEEL, tint, DARK]);
      this.stage.lights.flash(x, 3, z, tint, 260, 24, 0.8);
      this.stage.rig.addTrauma(1);
      this.punch = 0.11;
      if (r.kind === 'shogun') this.disturb(1);
    });
    // Su señal se pierde a trompicones mientras la ciudad se queda a oscuras.
    if (r.kind === 'shogun') for (const [t, k] of [[0.05, 0.6], [0.4, 0.5], [1.15, 0.6], [1.5, 0.35], [2.5, 0.45]] as const) this.after(t, () => this.disturb(k));
  }

  // ---------------------------------------------------------------- piezas

  private after(delay: number, run: () => void): void {
    this.delayed.push({ at: this.world.time + delay, run });
  }

  /** Sacude la cámara: más cuanto mayor es la explosión y más cerca está. */
  private shake(amount: number, x: number, z: number): void {
    const p = this.world.player;
    const near = 1 - clamp01((Math.hypot(p.x - x, p.z - z) - 2) / 17) * 0.75;
    this.stage.rig.addTrauma(amount * near);
  }

  private pulse(x: number, y: number, z: number, from: number, to: number, life: number, color: RGB, alpha: number, fill: number, dome: boolean): void {
    this.pulses.push({ x, y, z, from, to, color, age: 0, life, alpha, fill, dome, seed: Math.random() });
  }

  private scorch(x: number, z: number, r: number): void {
    if (this.world.grid.hollow(x, z)) return;
    if (this.scorches.length >= MAX_SCORCH) this.scorches.shift();
    this.scorches.push({ x, z, r, age: 0, seed: Math.random() * 5 });
  }

  private puff(kind: Puff, x: number, y: number, z: number, size: number, sizeEnd: number, life: number, color: RGB): void {
    this.particles.emit({ kind, x, y, z, vx: 0, vy: 0, vz: 0, life, size, sizeEnd, color, colorEnd: color });
  }

  private smoke(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, sizeEnd: number, life: number, color: RGB): void {
    this.particles.emit({ kind: Puff.Smoke, x, y, z, vx, vy, vz, life, size, sizeEnd, color, colorEnd: color, drag: 2.6 });
  }

  private sparks(x: number, y: number, z: number, n: number, speed: number, life: number, color: RGB, bx = 0, by = 0, bz = 0): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const up = rand(-0.1, 1);
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      const v = speed * rand(0.35, 1);
      this.particles.emit({
        kind: Puff.Spark, x, y, z,
        vx: bx + Math.sin(a) * flat * v, vy: by + up * v * 0.9, vz: bz + Math.cos(a) * flat * v,
        life: life * rand(0.55, 1.15), size: rand(0.035, 0.07), sizeEnd: 0.012, color, colorEnd: EMBER, drag: 1.8, gravity: 15,
      });
    }
  }

  private bits(x: number, y: number, z: number, n: number, r: number, up: number, color: RGB): void {
    for (let i = 0; i < n * this.detail; i++) {
      const a = rand(0, TAU);
      const d = r * rand(0.5, 1.2);
      this.particles.emit({
        kind: Puff.Bit, x: x + Math.sin(a) * d, y: y + rand(0, 0.5), z: z + Math.cos(a) * d,
        vx: Math.sin(a) * rand(0, 1.6), vy: up * rand(0.4, 1.1), vz: Math.cos(a) * rand(0, 1.6),
        life: rand(0.4, 0.85), size: rand(0.045, 0.095), sizeEnd: 0.01, color, colorEnd: color, drag: 1.8,
      });
    }
  }

  /** Interferencia: motas que salen disparadas en horizontal, como una imagen que se rompe. */
  private glitch(x: number, y: number, z: number, r: number, n: number, color: RGB): void {
    for (let i = 0; i < n * this.detail; i++) {
      const side = i % 2 ? 1 : -1;
      const tone = chance(0.25) ? CYAN : chance(0.2) ? WHITE : color;
      this.particles.emit({
        kind: Puff.Bit, x: x + rand(-r, r) * 0.6, y: y + rand(-r, r), z: z + rand(-r, r) * 0.4,
        vx: side * rand(1.5, 7), vy: rand(-0.2, 0.2), vz: rand(-0.4, 0.4),
        life: rand(0.16, 0.42), size: rand(0.05, 0.12), sizeEnd: 0.02, color: tone, colorEnd: tone, drag: 7,
      });
    }
  }

  /** El tren clava los frenos: regueros de chispas bajo todos los coches. */
  private grind(head: Robot, time: number): void {
    for (let t = 0; t < time; t += 0.05) {
      this.after(t, () => {
        const s = Math.sin(head.heading);
        const c = Math.cos(head.heading);
        for (const r of this.world.robots.list) {
          if (r !== head && !r.part) continue;
          if (!r.active) continue;
          for (const e of [-1, 1]) {
            const k = rand(-1.6, 1.6);
            this.sparks(r.x + s * k + c * e, 0.1, r.z + c * k - s * e, 2, 5, 0.4, GOLD, s * 9, 1.5, c * 9);
          }
        }
        this.shake(0.07, head.x, head.z);
      });
    }
  }

  private dustRing(x: number, z: number, r: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.2, 0.2);
      this.smoke(x + Math.sin(a) * r, 0.15, z + Math.cos(a) * r, Math.sin(a) * speed, rand(0.3, 0.9), Math.cos(a) * speed, 0.25, 0.75, rand(0.45, 0.8), DUST);
    }
    this.pulse(x, 0.05, z, r * 0.6, r + speed * 0.32, 0.35, DUST, 1.6, 0, false);
  }

  /** El aire de cada distrito: ascuas, llovizna, polvo, pétalos y luciérnagas. */
  private ambient(dt: number): void {
    const { id } = this.world.sectors.current;
    this.drift = Math.max(this.drift - dt, -0.05);
    while (this.drift <= 0) {
      this.drift += AIR[id] / this.detail;
      this.mote(id);
      if (this.world.robots.boss && chance(0.5)) this.ember();
    }
  }

  /** Chispas que saltan de los charcos mientras llevan corriente. */
  private crackle(dt: number): void {
    const { puddles, grid } = this.world;
    const list = grid.level.puddles;
    puddles.charge.forEach((volts, i) => {
      if (volts < 1 || !chance(dt * 26 * this.detail)) return;
      const at = grid.center(pick(list[i]!.cells));
      this.sparks(at.x + rand(-0.6, 0.6), 0.08, at.z + rand(-0.6, 0.6), 4, 4, 0.3, VOLT, 0, 2.4, 0);
    });
  }

  private ember(): void {
    this.floating(Puff.Glow, rand(0.2, 1.5), [rand(-0.4, 0.4), rand(0.4, 1.1), rand(-0.4, 0.4)], rand(2.2, 4), rand(0.03, 0.07), EMBERS, EMBER);
  }

  private mote(id: SectorId): void {
    switch (id) {
      case 'neon':
        this.floating(Puff.Spark, rand(5, 9), [-1.6, -17, 0.6], 0.5, 0.013, DRIZZLE, DRIZZLE);
        break;
      case 'helipuerto':
        this.floating(Puff.Glow, rand(0.2, 3), [rand(-7, -4), rand(-0.3, 0.3), rand(0.4, 1.4)], rand(1.2, 2), rand(0.018, 0.04), WINDBLOWN, WINDBLOWN);
        break;
      case 'muelles':
        this.floating(Puff.Glow, rand(0.4, 3), [rand(-0.5, 0.2), rand(-0.1, 0.2), rand(-0.3, 0.3)], rand(3, 5), rand(0.02, 0.05), DUSTY, DUSTY);
        break;
      case 'jardin':
        if (chance(0.55)) this.floating(Puff.Bit, rand(2.4, 4.5), [rand(-1.2, -0.3), rand(-0.9, -0.5), rand(-0.3, 0.5)], rand(3, 4.4), rand(0.045, 0.08), PETAL, PETAL);
        else this.floating(Puff.Glow, rand(0.4, 1.8), [rand(-0.5, 0.5), rand(-0.1, 0.3), rand(-0.5, 0.5)], rand(2, 3.6), rand(0.05, 0.09), FIREFLY, FIREFLY);
        break;
      case 'hangar':
        this.floating(Puff.Glow, rand(0.4, 3.5), [rand(-0.25, 0.25), rand(-0.12, 0.12), rand(0.1, 0.5)], rand(3, 5), rand(0.02, 0.045), WINDBLOWN, WINDBLOWN);
        break;
      case 'montaje':
        if (chance(0.4)) this.floating(Puff.Spark, rand(2, 4), [rand(-2, 2), rand(0.5, 2), rand(-1, 2)], rand(0.3, 0.6), 0.02, WELD, EMBER);
        else this.floating(Puff.Glow, rand(0.3, 2), [rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3)], rand(2, 3.4), rand(0.02, 0.05), DUSTY, DUSTY);
        break;
      case 'solar':
        // Micrometeoritos: cruzan a toda velocidad.
        this.floating(Puff.Spark, rand(2, 8), [rand(9, 15), rand(-5, -3), rand(4, 7)], rand(0.4, 0.8), rand(0.012, 0.022), GRIT, GRIT);
        break;
      case 'criolab':
        this.floating(Puff.Glow, rand(1.5, 4.5), [rand(-0.5, 0.2), rand(-0.9, -0.5), rand(-0.2, 0.4)], rand(3, 4.4), rand(0.025, 0.06), FROST, FROST);
        break;
      case 'mercado': {
        // Vapor de las planchas y humo de la cápsula estrellada.
        const s = pick(this.world.grid.level.props);
        if (s.kind === 'puesto') this.smoke(s.x + rand(-1.4, 1.4), 1.3, s.z + 0.5, rand(-0.3, 0.1), rand(0.9, 1.6), rand(-0.2, 0.2), 0.16, 0.7, rand(0.8, 1.4), SMOKE_LIGHT);
        else if (s.kind === 'escape') {
          this.smoke(s.x + rand(-0.6, 0.6), 1.2, s.z + rand(-0.6, 0.6), rand(-0.5, 0), rand(1.4, 2.2), rand(-0.3, 0.1), 0.35, 1.3, rand(1.2, 1.9), SMOKE);
          if (chance(0.4)) this.sparks(s.x + rand(-0.7, 0.7), 1.4, s.z + 0.6, 3, 3, 0.4, GOLD);
        }
        break;
      }
      case 'anden':
        this.floating(Puff.Glow, rand(0.2, 2.4), [rand(1, 3), rand(-0.2, 0.3), rand(-0.3, 0.3)], rand(1.6, 2.6), rand(0.018, 0.04), WINDBLOWN, WINDBLOWN);
        break;
      case 'club':
        // Niebla baja de la pista y confeti de luz.
        if (chance(0.34)) this.smoke(this.world.player.x + rand(-11, 11), 0.15, this.world.player.z + rand(-10, 8), rand(-0.5, 0.5), rand(0.05, 0.2), rand(-0.5, 0.5), 0.8, 1.9, rand(1.6, 2.6), HAZE);
        else this.floating(Puff.Bit, rand(2, 5), [rand(-0.4, 0.4), rand(-1.2, -0.6), rand(-0.3, 0.3)], rand(2, 3.4), rand(0.03, 0.06), pick([MAGENTA, CYAN, VIOLET]), VIOLET);
        break;
      case 'azoteas':
        this.floating(Puff.Glow, rand(0.2, 3), [rand(-5, -3), rand(-0.3, 0.3), rand(0.4, 1.2)], rand(1.2, 2), rand(0.016, 0.034), WINDBLOWN, WINDBLOWN);
        break;
      case 'cima':
        this.floating(Puff.Glow, rand(0.1, 1.4), [rand(-0.6, 0.3), rand(0.5, 1.5), rand(-0.3, 0.3)], rand(2, 3.6), rand(0.025, 0.055), ASH, EMBER);
        break;
      case 'nucleo':
        this.floating(Puff.Glow, rand(-0.4, 1.4), [rand(-0.5, 0.5), rand(0.8, 2.2), rand(-0.5, 0.5)], rand(1.8, 3.2), rand(0.03, 0.07), PLASMA, VIOLET);
        break;
      default:
        this.ember();
    }
  }

  /** Mota suelta por la zona visible alrededor del jugador. */
  private floating(kind: Puff, y: number, [vx, vy, vz]: RGB, life: number, size: number, color: RGB, colorEnd: RGB): void {
    const p = this.world.player;
    this.particles.emit({ kind, x: p.x + rand(-13, 13), y, z: p.z + rand(-12, 9), vx, vy, vz, life, size, sizeEnd: kind === Puff.Glow ? 0.01 : size, color, colorEnd, drag: 0.05 });
  }

  // --------------------------------------------------------------- por frame

  /** `dt` = tiempo de juego (se congela con el hit-stop); `real` = tiempo real. */
  update(dt: number, real: number): void {
    const p = this.world.player;
    for (let i = this.delayed.length - 1; i >= 0; i--) {
      const d = this.delayed[i]!;
      if (this.world.time < d.at) continue;
      this.delayed.splice(i, 1);
      d.run();
    }
    if (this.trail > 0) {
      this.trail -= dt;
      if (this.trail <= 0) {
        this.ghosts.spawn(p.x, p.z, p.heading);
        this.trail = p.dashing ? 0.034 : 0;
      }
    }
    this.recentTimer -= dt;
    this.ambient(dt);
    this.crackle(dt);
    this.debris.update(dt);
    this.ghosts.update(dt);
    this.stage.lights.update(dt);
    this.particles.flush();

    this.punch = damp(this.punch, 0, 12, real);
    this.hurt = damp(this.hurt, 0, 4.2, real);
    this.jam = damp(this.jam, 0, 5, real);
    this.jamTick -= real;
    const low = p.alive && p.hp < 30 ? 0.32 + 0.16 * Math.sin(this.world.time * 6.5) : 0;
    const danger = p.danger === 2 ? 0.3 + 0.12 * Math.sin(this.world.time * 24) : 0;
    const post = this.stage.post;
    post.punch.value = this.punch;
    if (this.jamTick <= 0) {
      this.jamTick = rand(0.035, 0.08);
      post.glitch.value.y = rand(0, 40);
    }
    post.glitch.value.x = this.jam > 0.03 ? this.jam : 0;
    post.hurt.value = clamp(this.hurt * 0.95 + Math.max(low, danger), 0, 1);
  }

  draw(d: DrawList, dt: number): void {
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]!;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.pulses[i] = this.pulses[this.pulses.length - 1]!;
        this.pulses.pop();
        continue;
      }
      const r = p.from + (p.to - p.from) * easeOutCubic(t);
      const a = p.alpha * (1 - t) * (1 - t * 0.4);
      if (p.dome) d.domes.add(p.x, p.y, p.z, r, p.color, a, p.fill * (1 - t), p.seed);
      else d.markers.ring(Mark.Wave, p.x, p.z, r, p.color, a, 1, 0, 0.045);
    }
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i]!;
      s.age += dt;
      const k = 1 - s.age / STRIKE_LIFE;
      if (k <= 0) {
        this.strikes.splice(i, 1);
        continue;
      }
      // Tres quiebros hasta las nubes, distintos en cada fotograma, y una rama suelta.
      let [x, y, z] = [s.x, 0.05, s.z];
      for (let j = 1; j <= 4; j++) {
        const [nx, ny, nz] = [s.x + rand(-0.9, 0.9) * j * 0.55, j * 3.4, s.z - j * 0.5 + rand(-0.5, 0.5) * j * 0.5];
        d.beams.line(Beam.Bolt, x, y, z, nx, ny, nz, 1.3 * k + 0.35, s.color, 1.5 * k);
        if (j === 2) d.beams.line(Beam.Bolt, nx, ny, nz, nx + rand(-3, 3), ny - 2.6, nz + rand(-1, 1), 0.6, s.color, k);
        [x, y, z] = [nx, ny, nz];
      }
      d.glows.add(s.x, 0.6, s.z, 5 * k + 1, s.color, k);
    }
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const s = this.scorches[i]!;
      s.age += dt;
      if (s.age > SCORCH_LIFE) {
        this.scorches.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, (SCORCH_LIFE - s.age) / 3);
      d.stains.scorch(s.x, s.z, s.r, 0.78 * fade, Math.pow(1 - clamp01(s.age / 1.9), 2), s.seed);
    }
  }
}
