import { COLS } from '../../game/level';
import type { Sector } from '../../game/level';
import type { Vec2 } from '../../game/MapGrid';
import { chance, clamp, clamp01, damp, distToSegment, easeOutCubic, lerp, pick, rand, shuffle } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Boss } from './Boss';
import { Robot } from './Robot';

const RED = rgb(0xff2a3c, 1.1);
const HOT = rgb(0xffb0a0, 1.15);
const VIRUS = rgb(0xff2f6a, 1.1);
const GOLD = rgb(0xffe23a);

/** Parte del daño que se hace a una mano y que también siente la cabeza. */
const SHARE = 0.25;
/** Con qué vida vuelven las manos después de la primera vez. */
const REGROWN = 0.7;

/** Asomado al abismo, y con la barbilla sobre el borde. Distancias al borde norte. */
const WATCH = { back: 4.2, y: 0.5, tilt: 0.66, roam: 7, speed: 2.4 };
const DOWN = { back: 1.5, y: 1.2, tilt: 0.42, time: 7.6 };
const DEPTH = -16;
const TIMES = { rise: 2.5, fall: 0.55, mend: 1.7 };

const GRIP = { side: 6.5, in: 0.3, margin: 2 };
const SLAM = { lift: 0.35, hover: 0.95, lock: 0.4, fall: 0.11, stay: 1.9, height: 5, radius: 2.6, damage: 22, robot: 180 };
const SWEEP = { aside: 0.65, warn: 1.1, speed: 21, half: 1.55, damage: 19, robot: 80, out: 2.6 };
const BEAM = { warn: 0.85, time: 3.3, speed: 4.9, radius: 0.85, damage: 14 };
const HACK = { warn: 1.3, live: 0.55, damage: 14 };
const CUT = { warn: 0.95, gap: 0.16, half: 0.62, damage: 17, step: 3.3 };

/** Dibujos que pinta en el suelo. Reciben columna y fila, y el ancho y el fondo de la arena. */
const FIGURES: readonly ((c: number, r: number, w: number, d: number) => boolean)[] = [
  // Sol naciente: rayos que salen de la máscara.
  (c, r, w) => Math.floor((Math.atan2(c - (w - 1) / 2, r + 2.2) / Math.PI + 1) * 11) % 2 === 0,
  (c, r) => (Math.floor(c / 2) + Math.floor(r / 2)) % 2 === 0,
  (c) => Math.floor((c + 1) / 3) % 2 === 0,
  (_c, r) => Math.floor(r / 2) % 2 === 0,
  (c, r, w, d) => Math.min(c, r, w - 1 - c, d - 1 - r) < 2,
  // Enso: un anillo alrededor del centro.
  (c, r, w, d) => Math.abs(Math.hypot((c - (w - 1) / 2) * 0.55, r - (d - 1) / 2) - 3.1) < 1.15,
];

type HandState = 'wait' | 'rise' | 'grip' | 'lift' | 'hover' | 'lock' | 'drop' | 'stay' | 'back' | 'aside' | 'ready' | 'sweep';

/** Una mano: se agarra al borde y, a una orden de la cabeza, aplasta o barre. */
class Hand extends Robot {
  protected override readonly flying = true;
  protected override readonly pushable = 0;
  private state: HandState = 'wait';
  private t: number;
  private readonly from = { x: 0, y: 0, z: 0 };
  private readonly to: Vec2 = { x: 0, z: 0 };
  private dir = 1;
  private roll = 0;
  private curl = 0.3;
  private readonly struck = new Set<Robot>();
  private hit = false;

  constructor(world: World, private readonly head: Shogun, readonly side: -1 | 1, hpScale: number, delay: number) {
    super(world, 'hand', head.x, head.z, false, hpScale);
    this.spawnIn = 0;
    this.heading = 0;
    this.t = delay;
    this.elevation = DEPTH;
    this.midY = DEPTH;
    Object.assign(this, head.rest(side));
  }

  override get active(): boolean {
    return this.able && this.elevation < 1.1 && this.elevation > -0.6;
  }

  get idle(): boolean {
    return this.able && this.state === 'grip';
  }

  /** En pleno golpe: ni quieta ni clavada en el suelo. */
  get busy(): boolean {
    return this.able && this.state !== 'grip' && this.state !== 'stay' && this.state !== 'back';
  }

  get sweeping(): boolean {
    return this.state === 'aside' || this.state === 'ready' || this.state === 'sweep';
  }

  override damage(amount: number, fromX: number, fromZ: number, depth: number, chain: number, blocked: boolean): boolean {
    this.head.ache(Math.min(this.hp, amount) * SHARE);
    return super.damage(amount, fromX, fromZ, depth, chain, blocked);
  }

  protected override onDeath(): void {
    this.head.lose(this);
  }

  override threatens(x: number, z: number, margin: number): boolean {
    switch (this.state) {
      case 'hover':
      case 'lock':
      case 'drop':
        return Math.hypot(x - this.to.x, z - this.to.z) < SLAM.radius + margin;
      case 'ready':
      case 'sweep':
        return Math.abs(z - this.to.z) < SWEEP.half + margin && (x - this.x) * this.dir > -1.5;
      default:
        return false;
    }
  }

  // ---------------------------------------------------------------- órdenes

  slam(): void {
    this.go('lift', SLAM.lift);
    this.alert('windup');
  }

  /** Barre la arena de lado a lado a la altura `z`. */
  sweep(dir: number, z: number): void {
    const { home } = this.head;
    this.dir = dir;
    this.to.x = dir > 0 ? home.x0 - SWEEP.out : home.x1 + SWEEP.out;
    this.to.z = z;
    this.go('aside', SWEEP.aside);
  }

  /** La cabeza ha caído o se ha rehecho: suelta lo que estuviera haciendo. */
  release(): void {
    if (this.busy) this.go('back', 0.6);
  }

  private go(state: HandState, time: number): void {
    this.state = state;
    this.t = time;
    Object.assign(this.from, { x: this.x, y: this.elevation, z: this.z });
  }

  // ------------------------------------------------------------- movimiento

  protected think(dt: number): void {
    const { player: p } = this.world;
    const rage = this.head.fury;
    this.t -= dt;
    const rest = this.head.rest(this.side);
    switch (this.state) {
      case 'wait':
        this.x = rest.x;
        this.z = rest.z - 1.6;
        if (this.t <= 0) this.go('rise', 0.85);
        break;

      case 'rise': {
        // Asoma por encima del borde y se agarra de un golpe.
        const k = 1 - clamp01(this.t / 0.85);
        this.elevation = k < 0.7 ? lerp(this.from.y, 3.2, easeOutCubic(k / 0.7)) : lerp(3.2, 0, ((k - 0.7) / 0.3) ** 2);
        this.z = lerp(rest.z - 1.6, rest.z, k);
        this.curl = damp(this.curl, k < 0.7 ? -0.3 : 0.45, 10, dt);
        if (this.t <= 0) this.settle();
        break;
      }

      case 'grip':
        this.x = damp(this.x, rest.x, 2.6, dt);
        this.z = damp(this.z, rest.z, 6, dt);
        this.elevation = damp(this.elevation, 0, 10, dt);
        this.curl = 0.45 + Math.sin(this.age * 1.7 + this.side) * 0.08;
        break;

      case 'lift': {
        const k = easeOutCubic(1 - clamp01(this.t / SLAM.lift));
        this.elevation = lerp(this.from.y, SLAM.height, k);
        this.curl = damp(this.curl, 1, 9, dt);
        this.aimAt(p.x, p.z);
        this.x = lerp(this.from.x, this.to.x, k * 0.6);
        this.z = lerp(this.from.z, this.to.z, k * 0.6);
        if (this.t <= 0) this.go('hover', rage ? SLAM.hover * 0.72 : SLAM.hover);
        break;
      }

      case 'hover': {
        // La sombra persigue al jugador y se queda donde la pille el final.
        this.aimAt(p.x + p.vx * 0.12, p.z + p.vz * 0.12);
        this.x = damp(this.x, this.to.x, 7, dt);
        this.z = damp(this.z, this.to.z, 7, dt);
        this.elevation = SLAM.height + Math.sin(this.age * 13) * 0.08;
        if (this.t > 0) break;
        this.to.x = this.x;
        this.to.z = this.z;
        this.go('lock', SLAM.lock);
        this.alert('lock');
        break;
      }

      case 'lock':
        this.elevation = lerp(SLAM.height, SLAM.height + 0.9, easeOutCubic(1 - clamp01(this.t / SLAM.lock)));
        if (this.t <= 0) this.go('drop', SLAM.fall);
        break;

      case 'drop':
        this.elevation = lerp(this.from.y, 0, (1 - clamp01(this.t / SLAM.fall)) ** 2);
        if (this.t <= 0) this.smash();
        break;

      case 'stay':
        this.elevation = 0;
        if (this.t <= 0) this.go('back', 0.75);
        break;

      case 'back': {
        const k = 1 - clamp01(this.t / 0.75);
        const e = k * k * (3 - 2 * k);
        this.x = lerp(this.from.x, rest.x, e);
        this.z = lerp(this.from.z, rest.z, e);
        this.elevation = lerp(this.from.y, 0, e) + Math.sin(k * Math.PI) * 2.6;
        this.roll = damp(this.roll, 0, 9, dt);
        this.curl = damp(this.curl, 0.2, 8, dt);
        if (this.t <= 0) this.settle();
        break;
      }

      case 'aside': {
        const k = 1 - clamp01(this.t / SWEEP.aside);
        const e = k * k * (3 - 2 * k);
        this.x = lerp(this.from.x, this.to.x, e);
        this.z = lerp(this.from.z, this.to.z, e);
        this.elevation = lerp(this.from.y, 0, e) + Math.sin(k * Math.PI) * 3.2;
        this.roll = damp(this.roll, this.dir * (Math.PI / 2), 9, dt);
        this.curl = damp(this.curl, 0, 9, dt);
        if (this.t > 0) break;
        this.hit = false;
        this.struck.clear();
        this.go('ready', rage ? SWEEP.warn * 0.78 : SWEEP.warn);
        this.alert('charge');
        break;
      }

      case 'ready':
        this.x = this.to.x - this.dir * 0.5 * clamp01(1 - this.t / SWEEP.warn) + Math.sin(this.age * 50) * 0.03;
        this.roll = damp(this.roll, this.dir * (Math.PI / 2), 9, dt);
        if (this.t > 0) break;
        this.go('sweep', 9);
        this.alert('swipe');
        break;

      case 'sweep': {
        const { home } = this.head;
        this.x += this.dir * SWEEP.speed * dt;
        this.scrape();
        if (this.dir > 0 ? this.x > home.x1 + SWEEP.out : this.x < home.x0 - SWEEP.out) this.go('back', 0.75);
        break;
      }
    }
  }

  protected override move(): void {
    this.midY = this.elevation + this.height * 0.55;
  }

  private settle(): void {
    this.elevation = 0;
    this.roll = 0;
    this.go('grip', 0);
    this.alert('grip');
  }

  /** Punto del golpe: dentro de la arena y sin atravesar los guardianes. */
  private aimAt(x: number, z: number): void {
    const { home } = this.head;
    this.to.z = clamp(z, home.z0 + 1, home.z1 - 1.2);
    const aside = this.to.z > home.z1 - 6 ? 6.2 : 1.2;
    this.to.x = clamp(x, home.x0 + aside, home.x1 - aside);
  }

  private smash(): void {
    const { player: p, robots, bombs, crates } = this.world;
    const { x, z } = this;
    this.elevation = 0;
    this.go('stay', this.head.fury ? SLAM.stay * 0.75 : SLAM.stay);
    this.alert('smash');
    if (p.alive && Math.hypot(p.x - x, p.z - z) < SLAM.radius) p.hurt(SLAM.damage, x, z);
    for (const r of robots.list) {
      if (r.part || r.boss || !r.active || r.midY > 2.5) continue;
      if (Math.hypot(r.x - x, r.z - z) < SLAM.radius + r.radius * 0.3) r.damage(SLAM.robot, x, z, 0, bombs.newChain(), false);
    }
    crates.crush(x, z, SLAM.radius * 0.8);
    this.scoop(1.9);
  }

  /** Arrastra lo que encuentra: al jugador lo golpea, a los suyos los tira y las bombas se le pegan. */
  private scrape(): void {
    const { player: p, robots, bombs, crates } = this.world;
    const { x, z, dir } = this;
    const inside = (b: Vec2, r: number): boolean => Math.abs(b.z - z) < SWEEP.half + r && Math.abs(b.x - x) < 0.9 + r;
    if (!this.hit && p.alive && inside(p, 0.25) && p.hurt(SWEEP.damage, x - dir, p.z)) this.hit = true;
    for (const r of robots.list) {
      if (r.part || r.boss || !r.active || r.midY > 2.5 || this.struck.has(r) || !inside(r, r.radius)) continue;
      this.struck.add(r);
      r.push(dir * 20, 0);
      r.damage(SWEEP.robot, x - dir, r.z, 0, bombs.newChain(), false);
    }
    crates.crush(x, z, SWEEP.half);
    this.scoop(SWEEP.half);
  }

  /** Las bombas que pilla debajo se le quedan pegadas. */
  private scoop(radius: number): void {
    const { bombs } = this.world;
    for (const b of bombs.list) {
      if (b.armed && !b.host && b.y < 0.8 && Math.hypot(b.x - this.x, b.z - this.z) < radius) bombs.stick(b, this);
    }
  }

  // ------------------------------------------------------------------ dibujo

  protected pose(_dt: number): void {
    const { root, body, mat, parts } = this.model;
    root.visible = this.elevation > DEPTH + 3;
    const up = Math.abs(Math.sin(this.roll));
    body.scale.x = this.side;
    body.rotation.z = this.roll;
    body.position.set(Math.sin(this.roll) * 0.62, up * 1.0, 0);
    if (parts.front) parts.front.rotation.x = this.curl;
    const hot = this.state === 'lock' || this.state === 'ready' ? 0.7 + 0.5 * Math.sin(this.age * 40) : this.state === 'sweep' ? 0.8 : 0;
    mat.glow = 1 + hot + (1 - clamp01(this.hp / this.maxHp)) * (0.5 + 0.5 * Math.random());
  }

  override drawExtra(d: DrawList): void {
    const { x, z, elevation: y, dir, to } = this;
    if (y < DEPTH + 3) return;
    // El cordón de luz que la une a su hombro.
    const s = this.head.shoulder(this.side);
    const beat = 0.75 + 0.25 * Math.sin(this.age * 17 + this.side);
    d.beams.line(Beam.Bolt, x - Math.sin(this.roll) * 0.2, y + 0.7 + 0.5 * Math.abs(Math.sin(this.roll)), z - 1.5, s.x, s.y, s.z, 0.34, RED, 0.55 * beat);
    d.glows.add(x, y + 0.7, z - 1.6, 1, RED, 0.7 * beat);
    if (this.state === 'hover' || this.state === 'lift' || this.state === 'lock' || this.state === 'drop') {
      const shut = this.state === 'lock' || this.state === 'drop';
      const k = this.state === 'lift' ? 0 : shut ? 1 : 1 - clamp01(this.t / SLAM.hover);
      const flick = shut ? 0.75 + 0.25 * Math.sin(this.age * 45) : 0.8;
      if (this.state !== 'lift') d.markers.ring(Mark.Danger, shut ? to.x : x, shut ? to.z : z, SLAM.radius, RED, flick, 0.15 + 0.85 * k);
      d.stains.shadow(x, z, 1.7, 0.5, 0.03);
    } else if (this.state === 'ready' || this.state === 'sweep') {
      const { home } = this.head;
      const start = this.state === 'sweep' ? x : dir > 0 ? home.x0 : home.x1;
      const len = (dir > 0 ? home.x1 - start : start - home.x0);
      if (len > 0.4) d.markers.lane(start, to.z, (dir * Math.PI) / 2, len, SWEEP.half, RED, 0.9, this.state === 'sweep' ? 1 : 1 - clamp01(this.t / SWEEP.warn));
    }
  }
}

/** Un tajo: una línea de luz que cruza la arena, primero dibujada y luego de verdad. */
interface Cut {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Segundos que faltan; negativos = lo que hace que cayó. */
  t: number;
}

type State = 'rise' | 'watch' | 'fall' | 'down' | 'mend';
type Spell = 'beam' | 'hack' | 'cuts';

/**
 * EL SHOGUN: la inteligencia que mueve a todos los robots, asomada al abismo en
 * la cima de la ciudad. Solo las manos llegan a la arena. Rotas las dos, la
 * máscara cae sobre el borde y se le puede pegar; luego las reconstruye y
 * vuelve más furioso.
 */
export class Shogun extends Boss {
  protected override readonly flying = true;
  protected override readonly pushable = 0;
  readonly home: Sector;
  private state: State = 'rise';
  private t = TIMES.rise;
  private hands: Hand[] = [];
  private readonly power: number;
  private readonly eye = { x: 0, z: 0, far: 0.2 };
  private tilt = 0.2;
  private jaw = 0;
  private sunk = 0;

  private handWait = 1.6;
  private spellWait = 5.5;
  private spells: Spell[] = [];
  private lastSweep = true;
  private turn = 0;

  // --- rayo de los ojos
  /** > BEAM.time = avisando; > 0 = encendido. */
  private beam = 0;
  private readonly spot: Vec2 = { x: 0, z: 0 };
  private readonly drift: Vec2 = { x: 0, z: 0 };
  // --- suelo pirateado: dibujos que faltan por soltar
  private readonly queue: { at: number; cells: number[] }[] = [];
  private readonly cuts: Cut[] = [];

  constructor(world: World, _x: number, _z: number, hpScale: number) {
    const home = world.sectors.target;
    super(world, 'shogun', home.x, home.z0 - WATCH.back, hpScale);
    this.home = home;
    this.power = hpScale;
    this.spawnIn = 0;
    this.heading = 0;
    this.elevation = DEPTH;
    this.gaze = this.eye;
    this.regrow([TIMES.rise - 0.9, TIMES.rise - 0.45], 1);
  }

  /** Solo se le alcanza con la máscara caída sobre el borde. */
  override get active(): boolean {
    return this.able && this.state === 'down';
  }

  get fury(): boolean {
    return this.enraged;
  }

  /** Sitio en el que descansa cada mano. */
  rest(side: -1 | 1): Vec2 {
    const { home } = this;
    return { x: clamp(this.x + side * GRIP.side, home.x0 + GRIP.margin, home.x1 - GRIP.margin), z: home.z0 + GRIP.in };
  }

  shoulder(side: -1 | 1): { x: number; y: number; z: number } {
    return { x: this.x + side * 4.9, y: this.elevation - 2.4, z: this.z - 0.6 };
  }

  /** Le duele lo que le hacen en las manos, pero de eso no se muere. */
  ache(amount: number): void {
    this.hp = Math.max(1, this.hp - amount);
  }

  private regrow(delays: readonly [number, number], share: number): void {
    this.hands = ([-1, 1] as const).map((side, i) => {
      const h = new Hand(this.world, this, side, this.power, delays[i]!);
      h.hp = h.maxHp * share;
      this.world.robots.join(h);
      return h;
    });
  }

  /** Le han roto una mano. */
  lose(hand: Hand): void {
    if (!this.alive) return;
    this.hands = this.hands.filter((h) => h !== hand);
    this.jaw = 1;
    this.alert('roar');
    if (this.hands.length > 0) return;
    this.state = 'fall';
    this.t = TIMES.fall;
    this.beam = 0;
    this.queue.length = 0;
    this.cuts.length = 0;
  }

  override threatens(x: number, z: number, margin: number): boolean {
    if (this.beam > 0 && Math.hypot(x - this.spot.x, z - this.spot.z) < BEAM.radius + margin + 0.5) return true;
    return this.cuts.some((c) => c.t > 0 && distToSegment(x, z, c.ax, c.az, c.bx, c.bz) < CUT.half + margin);
  }

  // ------------------------------------------------------------- decisiones

  protected think(dt: number): void {
    const { player: p } = this.world;
    const { home } = this;
    this.t -= dt;
    this.jaw = damp(this.jaw, this.state === 'down' ? 0.35 + 0.2 * Math.sin(this.age * 9) : 0, 3, dt);
    const upright = this.state === 'rise' || this.state === 'watch' || this.state === 'mend';
    if (upright) {
      const tx = clamp(p.x, home.x - WATCH.roam, home.x + WATCH.roam);
      this.x += clamp(tx - this.x, -WATCH.speed * dt, WATCH.speed * dt);
    }
    switch (this.state) {
      case 'rise': {
        if (this.age <= dt * 1.5) this.alert('gong');
        const k = easeOutCubic(1 - clamp01(this.t / TIMES.rise));
        this.elevation = lerp(DEPTH, WATCH.y, k);
        this.tilt = lerp(-0.2, WATCH.tilt, k);
        if (this.t > 0) break;
        this.state = 'watch';
        this.jaw = 1;
        this.alert('roar');
        break;
      }

      case 'watch':
        this.elevation = WATCH.y + Math.sin(this.age * 0.9) * 0.22;
        this.tilt = damp(this.tilt, WATCH.tilt + Math.sin(this.age * 0.6) * 0.04, 3, dt);
        this.z = damp(this.z, home.z0 - WATCH.back, 4, dt);
        this.command(dt);
        break;

      case 'fall': {
        const k = (1 - clamp01(this.t / TIMES.fall)) ** 2;
        this.z = lerp(home.z0 - WATCH.back, home.z0 - DOWN.back, k);
        this.elevation = lerp(WATCH.y, DOWN.y, k) + Math.sin(k * Math.PI) * 1.2;
        this.tilt = lerp(WATCH.tilt, DOWN.tilt, k);
        if (this.t > 0) break;
        this.state = 'down';
        this.t = DOWN.time;
        this.alert('mask');
        break;
      }

      case 'down':
        this.elevation = DOWN.y + Math.sin(this.age * 21) * 0.02;
        if (this.t > 0) break;
        this.state = 'mend';
        this.t = TIMES.mend;
        this.alert('rebuild');
        this.regrow([0.5, 0.8], REGROWN);
        break;

      case 'mend': {
        const k = clamp01(1 - this.t / TIMES.mend);
        const e = k * k * (3 - 2 * k);
        this.z = lerp(home.z0 - DOWN.back, home.z0 - WATCH.back, e);
        this.elevation = lerp(DOWN.y, WATCH.y, e);
        this.tilt = lerp(DOWN.tilt, WATCH.tilt, e);
        if (this.t > 0) break;
        this.state = 'watch';
        this.handWait = 0.5;
        this.spellWait = Math.min(this.spellWait, 2.5);
        break;
      }
    }
  }

  private command(dt: number): void {
    const { player: p } = this.world;
    const rage = this.enraged;
    this.runBeam(dt);
    this.runHack();
    this.runCuts(dt);
    if (!p.alive) return;
    const fighting = this.hands.filter((h) => h.busy);
    const spell = this.beam > 0 || this.queue.length > 0 || this.cuts.some((c) => c.t > 0);
    // Con calma, cada cosa a su tiempo; furioso, las mezcla, pero nunca dos que no se puedan leer a la vez.
    if (!(spell && !rage)) this.handWait -= dt;
    if (fighting.length === 0 || rage) this.spellWait -= dt;
    if (this.handWait <= 0 && fighting.length === 0) this.orderHands(rage);
    else if (this.spellWait <= 0 && !spell && !this.hands.some((h) => h.sweeping)) this.castSpell(rage);
  }

  private orderHands(rage: boolean): void {
    const { player: p } = this.world;
    const { home } = this;
    const ready = this.hands.filter((h) => h.idle);
    if (ready.length === 0) return;
    const sweep = !this.lastSweep && chance(0.6);
    this.lastSweep = sweep;
    if (sweep) {
      // La que barre sale del lado más alejado del jugador: da tiempo a verla venir.
      const dir = p.x > home.x ? 1 : -1;
      const near = clamp(p.z, home.z0 + 1.8, home.z1 - 6);
      const first = ready.find((h) => h.side === -dir) ?? ready[0]!;
      first.sweep(dir, near);
      const other = ready.find((h) => h !== first);
      // Furioso, las dos a la vez, cada una por su calle y en sentido contrario.
      if (rage && other) other.sweep(-dir, near > home.z0 + 5.4 ? near - 4.3 : near + 4.3);
      this.handWait = rage ? 2.2 : 3;
      return;
    }
    // Con las dos manos libres, se turnan.
    const h = ready.length > 1 ? ready[this.turn++ % 2]! : ready[0]!;
    h.slam();
    this.handWait = rage ? 0.35 : this.hands.length > 1 ? rand(1.2, 1.9) : rand(0.7, 1.2);
  }

  private castSpell(rage: boolean): void {
    if (this.spells.length === 0) this.spells = shuffle<Spell>(['beam', 'hack', 'cuts']);
    this.spellWait = (rage ? rand(3.8, 5.2) : rand(4.4, 6)) * (this.hands.length > 1 ? 1 : 0.75);
    this.jaw = 0.8;
    switch (this.spells.pop()!) {
      case 'beam': return this.openEyes();
      case 'hack': return this.hackFloor(rage);
      case 'cuts': return this.drawCuts(rage);
    }
  }

  // --------------------------------------------------------- rayo de los ojos

  private openEyes(): void {
    const { player: p } = this.world;
    this.beam = BEAM.time + BEAM.warn;
    this.spot.x = p.x + rand(3.5, 5) * (p.x > this.home.x ? -1 : 1);
    this.spot.z = Math.max(this.home.z0 + 1, p.z - rand(2, 4));
    this.drift.x = this.drift.z = 0;
    this.alert('aim');
  }

  private runBeam(dt: number): void {
    if (this.beam <= 0) return;
    const { player: p, bombs } = this.world;
    const { spot, drift } = this;
    const was = this.beam;
    this.beam -= dt;
    if (this.beam > BEAM.time) return;
    if (was > BEAM.time) this.alert('beam');
    // Persigue con inercia: un quiebro lo deja atrás.
    const v = this.enraged ? BEAM.speed * 1.16 : BEAM.speed;
    const d = Math.hypot(p.x - spot.x, p.z - spot.z) || 1;
    drift.x = damp(drift.x, ((p.x - spot.x) / d) * v, 3.2, dt);
    drift.z = damp(drift.z, ((p.z - spot.z) / d) * v, 3.2, dt);
    spot.x += drift.x * dt;
    spot.z += drift.z * dt;
    if (p.alive && Math.hypot(p.x - spot.x, p.z - spot.z) < BEAM.radius) p.hurt(BEAM.damage, spot.x, spot.z);
    bombs.spark(spot.x, spot.z, spot.x, spot.z, BEAM.radius);
  }

  // --------------------------------------------------------- suelo pirateado

  private hackFloor(rage: boolean): void {
    const { home } = this;
    const { grid } = this.world;
    const w = Math.round((home.x1 - home.x0) / 1.5);
    const d = Math.round((home.z1 - home.z0) / 1.5);
    const c0 = grid.col(home.x0 + 0.1);
    const r0 = grid.row(home.z0 + 0.1);
    const figure = pick(FIGURES);
    const on = (i: number): boolean => figure((i % COLS) - c0, Math.floor(i / COLS) - r0, w, d);
    const flip = chance(0.5);
    const first = home.floor.filter((i) => on(i) !== flip);
    // Primero un dibujo y luego su negativo: hay que cambiar de casilla.
    this.queue.push({ at: this.age, cells: first });
    this.queue.push({ at: this.age + (rage ? 1.15 : 1.75), cells: home.floor.filter((i) => on(i) === flip) });
    if (rage) this.queue.push({ at: this.age + 2.3, cells: first });
    this.alert('hack');
  }

  private runHack(): void {
    while (this.queue.length > 0 && this.queue[0]!.at <= this.age) {
      this.world.panels.fire({
        cells: this.queue.shift()!.cells, warn: HACK.warn, live: HACK.live, color: VIRUS,
        jolt: { player: HACK.damage, robot: 40, stun: 1 }, owner: this,
      });
    }
  }

  // ----------------------------------------------------------------- tajos

  /** Traza tajos paralelos, con el del medio encima del jugador. */
  private drawCuts(rage: boolean): void {
    const { player: p } = this.world;
    const a = pick([0.62, -0.62, 0.9, -0.9]);
    const set = (angle: number, count: number, delay: number): void => {
      const nx = Math.cos(angle);
      const nz = -Math.sin(angle);
      for (let i = 0; i < count; i++) {
        const o = (i - (count - 1) / 2) * CUT.step;
        const c = this.clip(p.x + p.vx * 0.25 + nx * o, p.z + p.vz * 0.25 + nz * o, angle);
        if (c) this.cuts.push({ ...c, t: CUT.warn + delay + i * CUT.gap });
      }
    };
    set(a, rage ? 5 : 3, 0);
    // Furioso, remata en cruz.
    if (rage) set(-a, 3, 1.15);
    this.alert('draw');
  }

  /** Recorta una recta al rectángulo de la arena. */
  private clip(x: number, z: number, angle: number): Omit<Cut, 't'> | null {
    const { x0, x1, z0, z1 } = this.home;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    let lo = -60;
    let hi = 60;
    for (const [p, d, a, b] of [[x, s, x0, x1], [z, c, z0, z1]] as const) {
      if (Math.abs(d) < 1e-4) {
        if (p < a || p > b) return null;
        continue;
      }
      const t0 = (a - p) / d;
      const t1 = (b - p) / d;
      lo = Math.max(lo, Math.min(t0, t1));
      hi = Math.min(hi, Math.max(t0, t1));
    }
    return hi - lo < 2 ? null : { ax: x + s * lo, az: z + c * lo, bx: x + s * hi, bz: z + c * hi };
  }

  private runCuts(dt: number): void {
    const { player: p, bombs, crates } = this.world;
    for (let i = this.cuts.length - 1; i >= 0; i--) {
      const c = this.cuts[i]!;
      const was = c.t;
      c.t -= dt;
      if (c.t < -0.3) this.cuts.splice(i, 1);
      if (was <= 0 || c.t > 0) continue;
      if (p.alive && distToSegment(p.x, p.z, c.ax, c.az, c.bx, c.bz) < CUT.half + 0.22) {
        p.hurt(CUT.damage, p.x - (c.bx - c.ax) * 0.1, p.z - (c.bz - c.az) * 0.1);
      }
      bombs.spark(c.ax, c.az, c.bx, c.bz, CUT.half);
      const n = Math.hypot(c.bx - c.ax, c.bz - c.az);
      for (let d = 0.5; d < n; d += 1.2) crates.crush(lerp(c.ax, c.bx, d / n), lerp(c.az, c.bz, d / n), 0.5);
      this.world.bus.emit('blade:fall', { ax: c.ax, az: c.az, bx: c.bx, bz: c.bz });
    }
  }

  // --------------------------------------------------------------- cuerpo

  protected override move(): void {
    this.midY = this.elevation + 0.4;
    this.eye.x = this.x;
    this.eye.z = this.z + 1.4;
  }

  protected pose(dt: number): void {
    const { root, body, mat, parts } = this.model;
    root.visible = this.elevation > DEPTH + 2;
    body.rotation.x = -this.tilt;
    body.rotation.z = this.state === 'down' ? 0.07 + Math.sin(this.age * 1.3) * 0.02 : Math.sin(this.age * 0.7) * 0.03;
    if (parts.front) parts.front.rotation.x = this.jaw * 0.42;
    // Sin manos, el cuerpo se hunde y la máscara se queda sola en el borde.
    if (parts.torso) {
      const gone = this.state === 'down' || this.state === 'fall';
      this.sunk = damp(this.sunk, gone ? 1 : 0, gone ? 2.2 : 4, dt);
      parts.torso.position.set(0, -2.3 - this.sunk * 9, -0.5 - this.sunk * 2.8);
      parts.torso.rotation.x = -0.5 * this.sunk;
    }
    if (parts.ring) {
      parts.ring.rotation.z += dt * (this.fury ? 0.9 : 0.3) * (this.state === 'down' ? 0.2 : 1);
      const open = this.state === 'down' ? 0.55 : 1;
      parts.ring.scale.setScalar(damp(parts.ring.scale.x, open, 4, dt));
    }
    // Al caer, las luces le fallan; furioso, arde.
    const off = this.state === 'down' || this.state === 'fall';
    mat.glow = off ? 0.55 + 0.6 * Math.max(0, Math.sin(this.age * 31) * Math.sin(this.age * 7)) : 1 + (this.fury ? 0.35 + 0.2 * Math.sin(this.age * 8) : 0) + this.jaw * 0.3;
  }

  private eyeAt(side: number): { x: number; y: number; z: number } {
    const s = Math.sin(this.tilt);
    const c = Math.cos(this.tilt);
    return { x: this.x + side * 0.8, y: this.elevation + 0.3 * c + 1.65 * s, z: this.z - 0.3 * s + 1.65 * c };
  }

  override drawExtra(d: DrawList): void {
    if (this.elevation < DEPTH + 2) return;
    const off = this.state === 'down' || this.state === 'fall';
    const firing = this.beam > 0;
    for (const side of [-1, 1]) {
      const e = this.eyeAt(side);
      d.glows.add(e.x, e.y, e.z, off ? 0.7 : firing ? 2.6 : 1.5, firing ? HOT : RED, off ? 0.3 : 0.8);
      if (!firing) continue;
      if (this.beam > BEAM.time) {
        const k = 1 - (this.beam - BEAM.time) / BEAM.warn;
        d.beams.line(Beam.Warning, e.x, e.y, e.z, this.spot.x, 0.06, this.spot.z, 0.16, RED, 0.35 + 0.6 * k);
      } else {
        d.beams.line(Beam.Bolt, e.x, e.y, e.z, this.spot.x, 0.06, this.spot.z, 0.42, HOT, 1.25);
      }
    }
    if (firing) {
      const live = this.beam <= BEAM.time;
      d.markers.ring(Mark.Danger, this.spot.x, this.spot.z, BEAM.radius, RED, live ? 1 : 0.7, live ? 1 : 1 - (this.beam - BEAM.time) / BEAM.warn);
      if (live) d.glows.add(this.spot.x, 0.25, this.spot.z, 2.4, HOT, 1.1);
    }
    for (const c of this.cuts) {
      const n = Math.hypot(c.bx - c.ax, c.bz - c.az);
      const h = Math.atan2(c.bx - c.ax, c.bz - c.az);
      if (c.t > 0) {
        d.markers.lane(c.ax, c.az, h, n, CUT.half, RED, 0.85, clamp01(1 - c.t / CUT.warn));
        continue;
      }
      // La hoja pasa de punta a punta y deja la herida encendida.
      const f = 1 + c.t / 0.3;
      d.beams.line(Beam.Bolt, c.ax, 0.5, c.az, c.bx, 0.5, c.bz, 1.5 * f, HOT, 1.7 * f);
      const k = clamp01(-c.t / 0.14);
      d.glows.add(lerp(c.ax, c.bx, k), 0.7, lerp(c.az, c.bz, k), 3.4 * f, HOT, 1.5 * f);
    }
    if (this.state !== 'down') return;
    // La máscara a tiro: que se note.
    const beat = 0.7 + 0.3 * Math.sin(this.age * 10);
    d.markers.ring(Mark.Aura, this.x, this.home.z0 + 0.6, 3.6, GOLD, 0.9 * beat);
  }
}
