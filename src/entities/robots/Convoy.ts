import { BLASTS, PLAYER } from '../../game/config';
import type { MinionKind, WagonKind } from '../../game/config';
import type { Track } from '../../game/level';
import { Mask } from '../../game/MapGrid';
import type { Vec2 } from '../../game/MapGrid';
import { chance, clamp, clamp01, damp, pick, rand, turnToward } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import type { Blast } from '../../systems/BombSystem';
import { Boss } from './Boss';
import { Robot } from './Robot';

type State = 'away' | 'pass' | 'stop' | 'leave';

const AMBER = rgb(0xffae2b);
const RED = rgb(0xff2a2a, 1.1);
const LAMP = rgb(0xfff0cf, 1.1);
const CORE = rgb(0xffd27a, 1.2);

/** Vagones, de la máquina a la cola. */
const CONSIST: readonly WagonKind[] = ['gatling', 'barracks', 'howitzer', 'gatling', 'barracks', 'howitzer'];
/** Media longitud de la máquina y de un vagón, hueco entre topes y media anchura de todos. */
const ENGINE = 3.2;
const CAR = 2.15;
const LINK = 0.28;
const HALF = 1.3;
const RADIUS = 1.35;
/** Dentro del túnel, o a esta distancia del andén por el lado abierto, ya no se le ve. */
const TUNNEL = 8.6;
const YONDER = 24;
/** Profundidad a la que espera fuera de la vista: lo que lleve pegado estalla sin molestar a nadie. */
const DEPTH = -20;

const RUN = { speed: 28, brake: 30, pull: 15, fast: 4, damage: 28, robot: 320 };
/** Lo que pasa parado y el rato, antes de irse, que lleva el reactor al aire. */
const HOLD = 10.5;
const VENT = { from: 4.9, to: 1.1 };
/** Parte del daño que deja pasar el blindaje de la máquina. */
const ARMOR = 0.2;

/** Andanada: los cañones del costado, primero media fila y luego la otra media. */
const SALVO = { warn: 1.05, gap: 0.8, half: 1.42, reach: 13.5, damage: 20 };
const GATLING = { aim: 0.85, shots: 10, gap: 0.085, turn: 0.72, speed: 10, damage: 7, radius: 0.2, range: 15 };
const MORTAR = { radius: 1.9, time: 1.25, damage: 16 };
/** Lo que baja de un vagón de tropas. */
const TROOPS: readonly (readonly MinionKind[])[] = [['drone', 'drone'], ['leech', 'leech', 'leech'], ['kamikaze', 'kamikaze'], ['hound', 'drone']];

/** Cañones del costado de un coche: anuncian su calle en el suelo y la barren de un golpe. */
class Broadside {
  /** Segundos que faltan para el disparo; 0 = en reposo. */
  private t = 0;
  private side = 1;
  private reach = 0;
  private flare = 0;

  constructor(private readonly world: World, private readonly car: Robot, private readonly half: number) {}

  /** Apunta hacia el lado en el que está el jugador y dispara dentro de `SALVO.warn + delay`. */
  aim(delay: number): void {
    const { player: p, grid } = this.world;
    const { car } = this;
    if (!car.active) return;
    this.side = Math.sign(p.z - car.z) || 1;
    const z = car.z + this.side * HALF;
    this.reach = SALVO.reach * grid.raycast(car.x, z, car.x, z + this.side * SALVO.reach, Mask.Sight, 1.9);
    this.t = SALVO.warn + delay;
  }

  hush(): void {
    this.t = 0;
  }

  private covers(x: number, z: number, margin: number): boolean {
    const d = (z - this.car.z) * this.side - HALF;
    return Math.abs(x - this.car.x) < this.half + margin && d > -0.5 && d < this.reach + margin;
  }

  threatens(x: number, z: number, margin: number): boolean {
    return this.t > 0 && this.covers(x, z, margin);
  }

  update(dt: number): void {
    this.flare = Math.max(0, this.flare - dt * 4.5);
    if (this.t <= 0) return;
    this.t -= dt;
    if (this.t > 0) return;
    const { player: p, bombs, crates, bus } = this.world;
    const { car, side, reach, half } = this;
    this.flare = 1;
    const z = car.z + side * HALF;
    if (p.alive && this.covers(p.x, p.z, 0.25)) p.hurt(SALVO.damage, p.x, z);
    bombs.spark(car.x, z, car.x, z + side * reach, half);
    for (let d = 1; d < reach; d += 1.3) crates.crush(car.x, z + side * d, half);
    bus.emit('robot:alert', { robot: car, kind: 'salvo' });
  }

  draw(d: DrawList): void {
    const { car, side, reach, half } = this;
    const z = car.z + side * HALF;
    const t = this.world.time;
    if (this.t > 0 && this.t <= SALVO.warn) {
      const k = 1 - this.t / SALVO.warn;
      d.markers.lane(car.x, z, side > 0 ? 0 : Math.PI, reach, half, RED, 0.55 + 0.45 * k, k);
      for (const s of [-0.55, 0.55]) d.glows.add(car.x + s * half, 1.15, z + side * 0.3, 0.5 + k, RED, 0.5 + 0.9 * k);
    }
    if (this.flare <= 0) return;
    const f = this.flare * this.flare;
    for (const s of [-0.55, 0.55]) {
      const x = car.x + s * half;
      d.beams.line(Beam.Bolt, x, 1.1, z, x + Math.sin(t * 90 + s) * 0.06, 0.5, z + side * reach, half * 1.1 * (0.3 + 0.7 * f), AMBER, 1.5 * f);
    }
    d.glows.add(car.x, 1.1, z + side * 0.4, 3.4 * f, CORE, 1.4 * f);
  }
}

/** Un vagón: lo arrastra la máquina y se destruye por separado. */
export abstract class Wagon extends Robot {
  protected override readonly flying = true;
  protected override readonly pushable = 0;
  override readonly spine = CAR - RADIUS;
  /** Metros que hay del morro de la máquina al centro de este vagón. */
  slot: number;
  readonly guns: Broadside;
  /** Velocidad a la que sigue rodando cuando se queda sin máquina. */
  private coast = 0;

  constructor(world: World, protected readonly head: Convoy, kind: WagonKind, slot: number, hpScale: number) {
    super(world, kind, head.x, head.z, false, hpScale);
    this.slot = slot;
    this.spawnIn = 0;
    this.guns = new Broadside(world, this, SALVO.half);
    this.haul(head.x, head.z, 0, false);
  }

  override get active(): boolean {
    return this.able && this.elevation === 0;
  }

  /** La onda expansiva coge a varios a la vez: solo el que lleva la bomba pegada la sufre entera. */
  override guard(_b: Blast, host: boolean): number {
    return host ? 1 : 0.55;
  }

  override threatens(x: number, z: number, margin: number): boolean {
    return this.guns.threatens(x, z, margin);
  }

  /** Lo coloca la máquina. */
  haul(x: number, z: number, heading: number, shown: boolean): void {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.elevation = shown ? 0 : DEPTH;
    this.midY = this.elevation + this.height * 0.55;
    this.coast = this.head.velocity;
  }

  protected think(dt: number): void {
    this.guns.update(dt);
    if (this.head.parked && this.head.alive) this.work(dt);
  }

  /** Su trabajo mientras el tren está parado. */
  protected abstract work(dt: number): void;

  protected override move(dt: number): void {
    if (this.head.alive) return;
    this.coast = damp(this.coast, 0, 1.4, dt);
    this.x += this.coast * dt;
  }

  protected override onDeath(depth: number, chain: number): void {
    const { radius, damage } = BLASTS.wagon;
    this.world.bombs.schedule(0.05, {
      kind: 'wagon', x: this.x, y: this.midY, z: this.z, radius, damage, depth: depth + 1, chain,
      host: null, hostDamage: 0, stacked: 1, playerDamage: 0,
    });
    this.head.lose(this);
  }

  protected pose(_dt: number): void {
    const { root, body, mat } = this.model;
    root.visible = this.elevation === 0;
    body.position.y = this.head.rumble(this.slot);
    const hurt = 1 - clamp01(this.hp / this.maxHp);
    mat.glow = (this.head.parked ? 1.15 : 0.9) * (hurt > 0.6 ? 0.6 + Math.random() * 0.7 : 1);
  }

  override drawExtra(d: DrawList): void {
    this.guns.draw(d);
  }

  /** Gira la torreta del techo hacia un rumbo del mundo. */
  protected aimTurret(bearing: number): void {
    if (this.model.parts.turret) this.model.parts.turret.rotation.y = bearing - this.heading;
  }
}

/** Ametralladora giratoria: apunta, avisa y barre al jugador con una ráfaga que lo persigue. */
class Gatling extends Wagon {
  private wait = rand(1.5, 3.4);
  private left = 0;
  private next = 0;
  private bearing = 0;

  private get aiming(): boolean {
    return this.left > 0 || this.wait < GATLING.aim;
  }

  protected work(dt: number): void {
    const { player: p, shots } = this.world;
    this.bearing = turnToward(this.bearing, this.toPlayer(), (this.left > 0 ? GATLING.turn : 4.5) * dt);
    if (this.left > 0) {
      this.next -= dt;
      if (this.next > 0) return;
      this.next = GATLING.gap;
      this.left--;
      const s = Math.sin(this.bearing);
      const c = Math.cos(this.bearing);
      const o = (this.left % 2 ? 0.2 : -0.2);
      shots.fire(this.x + s * 1.5 + c * o, 1.1, this.z + c * 1.5 - s * o, s * GATLING.speed, c * GATLING.speed, GATLING.damage, AMBER, GATLING.radius);
      this.alert('rattle');
      if (this.left === 0) this.wait = this.head.fury ? rand(2, 3) : rand(3, 4.6);
      return;
    }
    if (!p.alive || this.distToPlayer() > GATLING.range) {
      this.wait = Math.max(this.wait, GATLING.aim + 0.2);
      return;
    }
    const idle = !this.aiming;
    this.wait -= dt;
    if (idle && this.aiming) this.alert('aim');
    if (this.wait <= 0) this.left = GATLING.shots + (this.head.fury ? 4 : 0);
  }

  protected override pose(dt: number): void {
    super.pose(dt);
    this.aimTurret(this.head.parked ? this.bearing : this.heading);
  }

  override drawExtra(d: DrawList): void {
    super.drawExtra(d);
    if (!this.aiming || !this.head.parked) return;
    const s = Math.sin(this.bearing);
    const c = Math.cos(this.bearing);
    const k = this.left > 0 ? 1 : 1 - this.wait / GATLING.aim;
    d.beams.line(Beam.Warning, this.x + s * 1.5, 1.2, this.z + c * 1.5, this.x + s * 11, 0.06, this.z + c * 11, 0.3, AMBER, 0.25 + 0.6 * k);
  }
}

/** Mortero: le deja caer un proyectil encima a quien se quede quieto. */
class Howitzer extends Wagon {
  private wait = rand(1.2, 2.6);
  private bearing = 0;
  private kick = 0;

  protected work(dt: number): void {
    const { player: p, hazards } = this.world;
    this.bearing = turnToward(this.bearing, this.toPlayer(), 3 * dt);
    this.wait -= dt;
    if (this.wait > 0 || !p.alive) return;
    this.wait = this.head.fury ? rand(1.5, 2.3) : rand(2.3, 3.3);
    this.kick = 1;
    hazards.add({
      x: p.x + p.vx * 0.55 + rand(-0.7, 0.7), z: p.z + p.vz * 0.55 + rand(-0.7, 0.7),
      radius: MORTAR.radius, time: MORTAR.time, damage: MORTAR.damage, color: AMBER, owner: this,
      shell: { x: this.x + Math.sin(this.bearing) * 0.9, y: 3.2, z: this.z + Math.cos(this.bearing) * 0.9 },
    });
    this.alert('mortar');
  }

  protected override pose(dt: number): void {
    super.pose(dt);
    this.kick = damp(this.kick, 0, 7, dt);
    this.aimTurret(this.head.parked ? this.bearing : this.heading);
    if (this.model.parts.turret) this.model.parts.turret.position.y = 2.06 - this.kick * 0.16;
  }
}

/** Vagón de tropas: abre la puerta del lado del jugador y suelta a unos cuantos. */
class Barracks extends Wagon {
  private wait = rand(1.1, 2.4);
  private side = 1;
  private open = 0;
  private ajar = 0;

  protected work(dt: number): void {
    const { player: p, robots } = this.world;
    this.wait -= dt;
    if (this.wait > 0 || !p.alive) return;
    const troop = pick(TROOPS);
    this.wait = this.head.fury ? rand(5, 6.5) : rand(7, 9);
    if (robots.count > 5 || robots.room < troop.length) return;
    this.side = Math.sign(p.z - this.z) || 1;
    this.ajar = 1.6;
    troop.forEach((kind, i) => robots.spawn(kind, this.x + (i - (troop.length - 1) / 2) * 1.5, this.z + this.side * 2.5, false));
    this.alert('summon');
  }

  protected override pose(dt: number): void {
    super.pose(dt);
    this.ajar -= dt;
    this.open = damp(this.open, this.ajar > 0 ? 1 : 0, 7, dt);
    const { armL, armR } = this.model.parts;
    // Visto desde el tren, el lado del jugador depende de hacia dónde mire.
    const left = this.side * Math.sin(this.heading) < 0;
    if (armL) armL.rotation.z = left ? this.open * 1.5 : 0;
    if (armR) armR.rotation.z = left ? 0 : -this.open * 1.5;
  }

  override drawExtra(d: DrawList): void {
    super.drawExtra(d);
    if (this.open > 0.05) d.glows.add(this.x, 1, this.z + this.side * HALF, 2.6 * this.open, LAMP, 0.7 * this.open);
  }
}

const WAGONS: Record<WagonKind, new (w: World, head: Convoy, kind: WagonKind, slot: number, hp: number) => Wagon> = {
  gatling: Gatling, howitzer: Howitzer, barracks: Barracks,
};

/**
 * CONVOY: un tren blindado. Entra por una vía, para en el andén, lo asedia y se
 * marcha; luego vuelve por la otra, parando o arrollándolo todo. A la máquina
 * solo se la hiere con el reactor abierto o por debajo: las bombas que pise en
 * la vía se le quedan pegadas a los bajos.
 */
export class Convoy extends Boss {
  protected override readonly flying = true;
  protected override readonly pushable = 0;
  override readonly spine = ENGINE - RADIUS;
  /** Parado en el andén: todos los vagones trabajan. */
  parked = false;

  private state: State = 'away';
  private t = 0.3;
  private track: Track;
  private nose = 0;
  /** Velocidad en el sentido de la marcha. */
  private v = 0;
  private arrivals = 0;
  /** Pasadas a toda máquina que le quedan antes de la próxima parada. */
  private rams = 0;
  private halting = true;
  private stopAt = 0;
  private entered = false;
  private passed = false;
  private braking = false;
  private volley = 0;
  private turn = 0;
  private readonly run = new Set<Robot>();

  readonly wagons: Wagon[] = [];
  private readonly total: number;
  private readonly guns: Broadside;
  private bare = false;
  /** Reactor al descubierto, y cuánto se ha abierto ya la compuerta. */
  private venting = false;
  private open = 0;
  /** Lleva bombas pegadas a los bajos. */
  private mined = false;
  /** Herido de muerte fuera de la vista: reventará en su próxima entrada. */
  private doomed = false;
  /** El punto del tren más cercano al jugador. */
  private readonly eye = { x: 0, z: 0, far: 0.12 };

  constructor(world: World, _x: number, _z: number, hpScale: number) {
    const first = world.grid.level.tracks[0]!;
    super(world, 'convoy', first.x0 + 5, first.z, hpScale);
    this.track = first;
    this.spawnIn = 0;
    this.guns = new Broadside(world, this, 2.1);
    this.elevation = DEPTH;
    for (const kind of CONSIST) {
      const w = new WAGONS[kind](world, this, kind, this.slotOf(this.wagons.length), hpScale);
      this.wagons.push(w);
      world.robots.join(w);
    }
    this.total = this.maxHp + this.wagons.reduce((n, w) => n + w.maxHp, 0);
    world.trains.close();
  }

  override get active(): boolean {
    return this.able && this.elevation === 0;
  }

  override get tough(): boolean {
    return !this.exposed;
  }

  override get vitality(): number {
    return clamp01((Math.max(0, this.hp) + this.wagons.reduce((n, w) => n + Math.max(0, w.hp), 0)) / this.total);
  }

  /** Velocidad a lo largo de X. */
  get velocity(): number {
    return this.v * this.track.dir;
  }

  get fury(): boolean {
    return this.enraged;
  }

  private get exposed(): boolean {
    return this.bare || this.venting;
  }

  private get length(): number {
    return ENGINE * 2 + this.wagons.length * (CAR * 2 + LINK);
  }

  private slotOf(i: number): number {
    return ENGINE * 2 + LINK + CAR + i * (CAR * 2 + LINK);
  }

  /** Traqueteo de la marcha. */
  rumble(phase: number): number {
    return Math.sin(this.age * 41 + phase * 1.7) * 0.016 * clamp01(this.v / 8) + Math.sin(this.age * 9 + phase) * 0.006;
  }

  override guard(b: Blast, host: boolean): number {
    if (this.exposed || (host && this.mined)) return 1;
    return b.kind === 'mega' ? 0.5 : ARMOR;
  }

  override damage(amount: number, fromX: number, fromZ: number, depth: number, chain: number, blocked: boolean): boolean {
    if (!this.active && amount >= this.hp) {
      this.doomed = true;
      amount = Math.max(0, this.hp - 1);
    }
    return super.damage(amount, fromX, fromZ, depth, chain, blocked);
  }

  /** Le han reventado un vagón: los de detrás se reenganchan. */
  lose(w: Wagon): void {
    const i = this.wagons.indexOf(w);
    if (i < 0 || !this.alive) return;
    this.wagons.splice(i, 1);
    if (this.wagons.length > 0) return;
    this.bare = true;
    this.alert('bare');
  }

  protected override onDeath(): void {
    this.world.trains.open();
  }

  override threatens(x: number, z: number, margin: number): boolean {
    const { x0, x1, dir, z: rail } = this.track;
    if (Math.abs(z - rail) < HALF + margin && x > x0 - 1 && x < x1 + 1) {
      const ahead = (x - this.nose) * dir > -1;
      if (ahead && (this.state === 'pass' || this.state === 'leave' || (this.state === 'stop' && this.t < 1.3))) return true;
    }
    return this.guns.threatens(x, z, margin);
  }

  // ------------------------------------------------------------------ marcha

  protected think(dt: number): void {
    const { player: p, trains, bus } = this.world;
    const { x0, x1, dir } = this.track;
    this.t -= dt;
    this.guns.update(dt);
    if (this.mined && this.attached === 0) this.mined = false;
    switch (this.state) {
      case 'away':
        if (this.t <= 0 && !trains.busy) this.enter();
        break;

      case 'pass': {
        if (!this.passed && (this.nose - p.x) * dir > -16) {
          this.passed = true;
          bus.emit('train:pass', { track: this.track, time: this.halting ? 0.9 : this.length / RUN.speed });
        }
        if (!this.entered && (this.nose - (dir > 0 ? x0 : x1)) * dir > 0) {
          this.entered = true;
          // Se detiene con la máquina unos pasos por delante del jugador y todo el tren dentro del andén.
          const a = dir > 0 ? x0 + this.length + 0.6 : x0 + 0.8;
          const b = dir > 0 ? x1 - 0.8 : x1 - this.length - 0.6;
          this.stopAt = clamp(p.x + dir * 8, Math.min(a, b), Math.max(a, b));
        }
        if (this.doomed && this.entered && (this.nose - p.x) * dir > -5) {
          this.hp = 0;
          this.kill(0, this.world.bombs.newChain());
          return;
        }
        if (this.halting && this.entered) this.halt();
        else if (this.gone()) this.vanish();
        break;
      }

      case 'stop':
        this.besiege(dt);
        if (this.t > 0) break;
        this.state = 'leave';
        this.parked = false;
        this.rams = this.bare ? 2 : this.enraged ? (chance(0.5) ? 2 : 1) : chance(0.65) ? 1 : 0;
        break;

      case 'leave':
        this.v = Math.min(RUN.speed, this.v + RUN.pull * dt);
        if (this.gone()) this.vanish();
        break;
    }
  }

  /** Se anuncia por la vía contraria a la que usó para irse. */
  private enter(): void {
    const { tracks } = this.world.grid.level;
    if (this.arrivals > 0) this.track = tracks.find((t) => t.dir !== this.track.dir) ?? this.track;
    const { dir, x0, x1 } = this.track;
    const warn = this.arrivals === 0 ? 2.6 : this.enraged ? 1.65 : 2;
    this.v = RUN.speed;
    this.nose = (dir > 0 ? x0 : x1) - dir * this.v * warn;
    this.halting = this.rams <= 0;
    this.rams--;
    this.arrivals++;
    this.state = 'pass';
    this.entered = this.passed = this.braking = false;
    this.run.clear();
    this.world.bus.emit('train:warn', { track: this.track, time: warn });
    this.alert('horn');
  }

  private halt(): void {
    const left = (this.stopAt - this.nose) * this.track.dir;
    const limit = Math.sqrt(2 * RUN.brake * Math.max(0, left));
    if (limit < this.v) {
      if (!this.braking) this.alert('brake');
      this.braking = true;
      this.v = limit;
    }
    if (left > 0.06) return;
    this.v = 0;
    this.state = 'stop';
    this.parked = true;
    this.t = this.bare ? HOLD * 0.62 : HOLD;
    this.volley = 1.2;
  }

  /** ¿Ha salido ya la cola del andén? */
  private gone(): boolean {
    const { dir, x0, x1 } = this.track;
    const tail = this.nose - dir * this.length;
    return dir > 0 ? tail > x1 + TUNNEL : tail < x0 - YONDER;
  }

  private vanish(): void {
    this.state = 'away';
    this.t = this.enraged ? 0.25 : 0.7;
    this.v = 0;
    this.guns.hush();
  }

  /** Parado: andanadas a uno y otro tiempo y, antes de irse, el reactor al aire. */
  private besiege(dt: number): void {
    const was = this.venting;
    this.venting = this.t < VENT.from && this.t > VENT.to;
    if (this.venting && !was) this.alert('open');
    if (was && !this.venting) this.alert('horn');
    this.volley -= dt;
    if (this.volley > 0 || this.t < SALVO.warn + SALVO.gap) return;
    this.volley = this.bare ? 1.5 : this.enraged ? 3.1 : 4;
    [this.guns, ...this.wagons.map((w) => w.guns)].forEach((g, i) => g.aim(i % 2 === this.turn ? 0 : SALVO.gap));
    this.turn = 1 - this.turn;
    this.alert('windup');
    // Sin vagones, la máquina se defiende a la desesperada.
    if (!this.bare) return;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = ((i + this.turn * 0.5) / n) * Math.PI * 2;
      this.world.shots.fire(this.x + Math.sin(a) * 2, 1, this.z + Math.cos(a) * 1.7, Math.sin(a) * 6.2, Math.cos(a) * 6.2, 9, AMBER, 0.26);
    }
  }

  protected override move(dt: number): void {
    this.nose += this.velocity * dt;
    const { dir, z } = this.track;
    const heading = (dir * Math.PI) / 2;
    this.x = this.nose - dir * ENGINE;
    this.z = z;
    this.heading = heading;
    this.elevation = this.shown(this.x) ? 0 : DEPTH;
    this.midY = this.elevation + this.height * 0.55;
    this.wagons.forEach((w, i) => {
      w.slot = damp(w.slot, this.slotOf(i), 4, dt);
      const x = this.nose - dir * w.slot;
      w.haul(x, z, heading, this.shown(x));
    });
    const tail = this.nose - dir * this.length;
    this.eye.x = clamp(this.world.player.x, Math.min(tail, this.nose), Math.max(tail, this.nose));
    this.eye.z = z;
    this.gaze = this.state === 'away' ? null : this.eye;
    if (this.state !== 'away') this.plow();
  }

  private shown(x: number): boolean {
    const { x0, x1 } = this.track;
    return this.state !== 'away' && x < x1 + TUNNEL && x > x0 - YONDER;
  }

  /** Un muro con ruedas: aparta a quien tenga al lado, arrolla a quien pille y se lleva las bombas de la vía. */
  private plow(): void {
    const { player: p, robots, bombs } = this.world;
    const { dir, x0, x1, z } = this.track;
    const tail = this.nose - dir * this.length;
    const lo = Math.max(x0 - 1, Math.min(this.nose, tail));
    const hi = Math.min(x1 + 1, Math.max(this.nose, tail));
    if (hi <= lo) return;
    const fast = this.v > RUN.fast;
    if (p.alive && !p.away && (fast || !p.dashing)) {
      const from = { x: p.x, z: p.z };
      if (this.shove(p, PLAYER.radius, lo, hi, fast) && fast) p.hurt(RUN.damage, from.x - dir * 0.5, z - Math.sign(from.z - z || 1) * 0.5);
    }
    for (const r of robots.list) {
      if (r === this || r.part || !r.active || r.midY > 2.8) continue;
      const from = { x: r.x, z: r.z };
      if (!this.shove(r, r.radius, lo, hi, fast) || !fast || this.run.has(r)) continue;
      this.run.add(r);
      r.damage(RUN.robot, from.x - dir, z - Math.sign(from.z - z || 1) * 0.8, 0, bombs.newChain(), false);
    }
    for (const b of bombs.list) {
      if (!b.armed || b.host || b.y > 0.6 || Math.abs(b.z - z) > HALF || b.x < lo || b.x > hi) continue;
      const car = [this, ...this.wagons].find((c) => Math.abs(c.x - b.x) <= (c === this ? ENGINE : CAR) + LINK);
      if (!car) continue;
      b.y = 0.35;
      bombs.stick(b, car);
      if (car === this) this.mined = true;
    }
  }

  /** Saca un cuerpo de donde está el tren, por el lado más corto. Devuelve si lo ha pillado de lleno. */
  private shove(b: Vec2, radius: number, lo: number, hi: number, fast: boolean): boolean {
    const { z } = this.track;
    const dz = b.z - z;
    const side = HALF + radius - Math.abs(dz);
    const left = b.x - (lo - radius);
    const right = hi + radius - b.x;
    if (side <= 0 || left <= 0 || right <= 0) return false;
    if (fast || side <= Math.min(left, right)) b.z = z + Math.sign(dz || 1) * (HALF + radius);
    else b.x = left < right ? lo - radius : hi + radius;
    this.world.grid.resolve(b, radius);
    return Math.abs(dz) < HALF + 0.12;
  }

  // ------------------------------------------------------------------ dibujo

  protected pose(dt: number): void {
    const { root, body, mat, parts } = this.model;
    root.visible = this.elevation === 0;
    body.position.y = this.rumble(0);
    this.open = damp(this.open, this.exposed ? 1 : 0, this.exposed ? 7 : 11, dt);
    if (parts.armL) parts.armL.rotation.z = -this.open * 1.35;
    if (parts.armR) parts.armR.rotation.z = this.open * 1.35;
    if (parts.front) parts.front.rotation.x = this.state === 'pass' ? 0.16 + Math.sin(this.age * 30) * 0.05 : damp(parts.front.rotation.x, 0, 6, dt);
    mat.glow = 1 + this.open * (0.7 + 0.5 * Math.sin(this.age * 14)) + (this.state === 'pass' ? 0.4 : 0);
  }

  override drawExtra(d: DrawList): void {
    const { x0, x1, dir, z } = this.track;
    const beat = 0.75 + 0.25 * Math.sin(this.age * 16);
    const heading = (dir * Math.PI) / 2;
    const leaving = this.state === 'leave' || (this.state === 'stop' && this.t < 1.2);
    if (this.state === 'pass' && !this.braking) d.markers.lane(dir > 0 ? x0 : x1, z, heading, x1 - x0, 1.45, RED, 0.85 * beat, 0);
    else if (leaving) {
      const ahead = ((dir > 0 ? x1 : x0) - this.nose) * dir;
      if (ahead > 0.5) d.markers.lane(this.nose, z, heading, ahead, 1.45, RED, 0.85 * beat, 0);
    }
    if (!this.active) return;
    this.guns.draw(d);
    for (const s of [-0.57, 0.57]) d.glows.add(this.nose - dir * 0.2, 1.52, z + s, 0.8, LAMP, 0.55);
    d.beams.line(Beam.Cone, this.nose, 1, z, this.nose + dir * 10, 0.1, z, 2.6, LAMP, 0.3);
    if (this.open < 0.05) return;
    // El reactor: lo que hay que reventar.
    const x = this.x - dir * 1.55;
    const hot = this.open * (0.8 + 0.2 * Math.sin(this.age * 22));
    d.glows.add(x, 2.3, z, 2.8, AMBER, 0.6 * hot);
    d.glows.add(x, 2.4, z, 1, CORE, 0.8 * hot);
    d.beams.line(Beam.Laser, x, 2, z, x, 7, z, 1.5, AMBER, 0.3 * hot);
    d.markers.ring(Mark.Aura, this.x, z, 3.4, CORE, 0.8 * hot);
  }
}
