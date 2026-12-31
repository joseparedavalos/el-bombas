import { BLASTS } from '../../game/config';
import type { LimbKind } from '../../game/config';
import type { Sector } from '../../game/level';
import { Mask } from '../../game/MapGrid';
import type { Vec2 } from '../../game/MapGrid';
import { chance, clamp, clamp01, damp, dampAngle, distToSegment, easeOutCubic, headingOf, lerp, rand, shuffle, turnToward } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import type { Blast } from '../../systems/BombSystem';
import { Boss } from './Boss';
import { Robot } from './Robot';

type State = 'under' | 'leap' | 'prowl' | 'aim' | 'lunge' | 'stun' | 'dive' | 'rear' | 'sweep' | 'sink';

const ACID = rgb(0xb8ff2e);
const WHITE = rgb(0xf4ffd8, 1.3);

/** Vértebras; detrás de la última va el aguijón. */
const VERTEBRAE = 9;
const NECK = 1.6;
const GAP = 1.42;
/** Con tan pocas piezas detrás, la coraza de la cabeza se abre. */
const BARE = 3;
/** Parte del daño que deja pasar la coraza. */
const ARMOR = 0.2;
/** Por debajo de esta altura no se le puede alcanzar. */
const REACHABLE = -0.75;
/** Profundidad a la que espera, fuera de la vista. */
const DEPTH = -8;

/** El rastro: una muestra cada tantos metros de lo que ha recorrido la cabeza. */
const STEP = 0.25;
const TRAIL = 176;

const LEAP = { delay: 0.6, height: 6.6, radius: 2.9, damage: 24, lead: 0.85 };
/** Lo que sigue rondando, a la espera de tener al jugador a tiro, antes de sumergirse. */
const PATIENCE = 2.4;
const LUNGE = { windup: 0.95, commit: 0.3, speed: 17, length: 15, damage: 27 };
const MORTAR = { radius: 1.85, time: 1.35, damage: 14 };
/** Abanico de dardos del aguijón. */
const DARTS = { windup: 0.85, commit: 0.25, count: 5, spread: 0.21, speed: 6.6, radius: 0.27, damage: 11, range: 13 };
const SWEEP = { rise: 1.15, warn: 1.1, time: 2.5, arc: 1.85, width: 0.62, damage: 22, height: 4.4 };

interface Point {
  x: number;
  y: number;
  z: number;
}

/** Una pieza del cuerpo: la coloca la cabeza y se destruye por separado. */
export class Limb extends Robot {
  protected override readonly flying = true;
  protected override readonly pushable = 0;
  /** Metros por detrás de la cabeza; se acorta cuando revienta una pieza de delante. */
  slot: number;
  /** Cuánto se yergue, de 0 a 1. */
  protected raise = 0;
  private pitch = 0;
  private heat = 0;
  private vy = 0;

  constructor(world: World, protected readonly head: Leviathan, kind: LimbKind, slot: number, hpScale: number) {
    super(world, kind, head.x, head.z, false, hpScale);
    this.slot = slot;
    this.spawnIn = 0;
    this.elevation = DEPTH * 2;
  }

  override get active(): boolean {
    return this.able && this.elevation > REACHABLE;
  }

  /** La onda expansiva coge a varias a la vez: solo la que lleva la bomba pegada la sufre entera. */
  override guard(_b: Blast, host: boolean): number {
    return host ? 1 : 0.5;
  }

  place(at: Point, heading: number, pitch: number): void {
    this.x = at.x;
    this.z = at.z;
    this.elevation = at.y;
    this.heading = heading;
    this.pitch = pitch;
    this.midY = at.y + this.height * 0.55;
  }

  /** Dispara por el respiradero del lomo. */
  fire(x: number, z: number, time: number): void {
    this.heat = 1;
    this.world.hazards.add({
      x, z, radius: MORTAR.radius, time, damage: MORTAR.damage, color: ACID, owner: this.head,
      shell: { x: this.x, y: this.midY + 0.6, z: this.z },
    });
    this.alert('mortar');
  }

  protected think(_dt: number): void {}

  /** Mientras la cabeza vive, la coloca ella; después se desploma. */
  protected override move(dt: number): void {
    if (this.head.alive) return;
    this.vy -= 22 * dt;
    const floor = this.world.grid.hollow(this.x, this.z) ? DEPTH * 2 : Math.min(0, this.elevation);
    this.elevation = Math.max(floor, this.elevation + this.vy * dt);
    this.midY = this.elevation + this.height * 0.55;
  }

  protected override onDeath(depth: number, chain: number): void {
    const { radius, damage } = BLASTS.vertebra;
    this.world.bombs.schedule(0.05, {
      kind: 'vertebra', x: this.x, y: this.midY, z: this.z, radius, damage, depth: depth + 1, chain,
      host: null, hostDamage: 0, stacked: 1, playerDamage: 0,
    });
    this.head.lose(this);
  }

  protected pose(dt: number): void {
    this.heat = damp(this.heat, 0, 3, dt);
    this.model.root.visible = this.elevation > DEPTH;
    this.model.body.rotation.x = this.pitch + this.raise * 0.85;
    this.model.body.rotation.z = Math.sin(this.age * 2.2 - this.slot * 0.7) * 0.07;
    this.model.body.position.y = this.raise * 0.45;
    // Un latido de luz recorre el cuerpo de la cabeza a la cola.
    const beat = Math.max(0, Math.sin(this.age * 5.5 - this.slot * 0.62)) ** 6;
    const hurt = 1 - clamp01(this.hp / this.maxHp);
    const flick = hurt > 0.55 ? 0.65 + Math.random() * 0.7 : 1;
    this.model.mat.glow = (0.55 + beat * 1.1 + (this.heat + this.raise) * 2.2 + this.head.fury * 0.4) * flick;
  }
}

/**
 * El aguijón: mientras la cola asoma por la plataforma, se yergue y escupe un
 * abanico de dardos. Es la última pieza: quien va a por ella se los ahorra.
 */
class Stinger extends Limb {
  private wait = rand(2.4, 3.6);
  private bearing = 0;

  private get darts(): number {
    return DARTS.count + (this.head.fury > 0.5 ? 2 : 0);
  }

  private get aiming(): boolean {
    return this.wait <= DARTS.windup;
  }

  private angle(i: number): number {
    return this.bearing + (i - (this.darts - 1) / 2) * DARTS.spread;
  }

  protected override think(dt: number): void {
    const { player: p, shots } = this.world;
    const ready = this.active && this.head.alive && p.alive && this.midY < 2.4 && this.distToPlayer() < DARTS.range;
    if (!ready) this.wait = Math.max(this.wait, DARTS.windup + 0.3);
    const idle = !this.aiming;
    if (ready) this.wait -= dt;
    this.raise = damp(this.raise, this.aiming ? 1 : 0, 8, dt);
    if (!this.aiming) return;
    if (idle) this.alert('windup');
    if (this.wait > DARTS.commit) this.bearing = this.toPlayer();
    if (this.wait > 0) return;
    for (let i = 0; i < this.darts; i++) {
      const s = Math.sin(this.angle(i));
      const c = Math.cos(this.angle(i));
      shots.fire(this.x + s * 0.9, 1, this.z + c * 0.9, s * DARTS.speed, c * DARTS.speed, DARTS.damage, ACID, DARTS.radius);
    }
    this.wait = DARTS.windup + (this.head.fury > 0.5 ? rand(1.3, 2) : rand(1.9, 2.8));
    this.alert('burst');
  }

  override drawExtra(d: DrawList): void {
    if (!this.aiming) return;
    const k = 1 - this.wait / DARTS.windup;
    for (let i = 0; i < this.darts; i++) {
      const s = Math.sin(this.angle(i));
      const c = Math.cos(this.angle(i));
      d.beams.line(Beam.Warning, this.x + s * 0.8, 0.06, this.z + c * 0.8, this.x + s * 8, 0.06, this.z + c * 8, 0.2, ACID, 0.3 + 0.55 * k);
    }
    d.glows.add(this.x, this.midY + 0.7, this.z, 0.6 + 1.3 * k, ACID, 0.6 + 0.8 * k);
  }
}

/**
 * LEVIATÁN: una serpiente mecánica que vive en el foso del reactor. El cuerpo
 * sigue exactamente el camino de la cabeza, por arriba y por abajo de la
 * plataforma. La cabeza va acorazada hasta que se le revientan casi todas las
 * vértebras: con cada una se vuelve más corta y más rápida.
 */
export class Leviathan extends Boss {
  protected override readonly flying = true;
  private state: State = 'under';
  private t = 0.1;
  private readonly home: Sector;
  /** Radio del foso y de la plataforma, medidos en el mapa. */
  private readonly pit: number;
  private readonly rim: number;

  readonly limbs: Limb[] = [];
  private readonly total: number;
  private bare = false;
  /** 0..1: cuánto se le nota el enfado en las luces. */
  fury = 0;

  private course = 0;
  private vy = 0;
  private pitch = 0;
  private side = 1;
  private volley = 3;
  /** Quiere embestir en cuanto tenga el camino libre. */
  private eager = true;
  private sinceSweep = 4;
  private hit = false;
  private jaw = 0;

  // --- salto
  private readonly from: Vec2 = { x: 0, z: 0 };
  private readonly to: Vec2 = { x: 0, z: 0 };
  private span = 1;
  private breached = false;
  // --- rayo
  private beam = 0;
  private spin = 1;
  private reach = 1;

  private readonly trail = new Float32Array(TRAIL * 3);
  private tip = 0;
  /** Metros recorridos desde la última muestra. */
  private drift = 0;
  private readonly a: Point = { x: 0, y: 0, z: 0 };
  private readonly b: Point = { x: 0, y: 0, z: 0 };

  constructor(world: World, _x: number, _z: number, hpScale: number) {
    super(world, 'leviathan', world.sectors.target.x, world.sectors.target.z, hpScale);
    this.home = world.sectors.target;
    let r = 0;
    while (r < 20 && world.grid.hollow(this.home.x + r, this.home.z)) r += 0.25;
    this.pit = Math.max(2, r);
    this.rim = (this.home.x1 - this.home.x0) / 2;
    this.coil(this.home.x, this.home.z);
    for (let i = 0; i <= VERTEBRAE; i++) {
      const slot = NECK + i * GAP;
      const limb = i < VERTEBRAE ? new Limb(world, this, 'vertebra', slot, hpScale) : new Stinger(world, this, 'stinger', slot, hpScale);
      this.limbs.push(limb);
      world.robots.join(limb);
    }
    this.total = this.maxHp + this.limbs.reduce((n, l) => n + l.maxHp, 0);
  }

  override get active(): boolean {
    return this.able && this.elevation > REACHABLE;
  }

  override get tough(): boolean {
    return !this.bare && this.state !== 'stun';
  }

  override get vitality(): number {
    return clamp01((Math.max(0, this.hp) + this.limbs.reduce((n, l) => n + Math.max(0, l.hp), 0)) / this.total);
  }

  override guard(b: Blast): number {
    return this.tough ? (b.kind === 'mega' ? 0.5 : ARMOR) : 1;
  }

  /** Le han reventado una pieza: el resto cierra filas. */
  lose(limb: Limb): void {
    const i = this.limbs.indexOf(limb);
    if (i < 0 || !this.alive) return;
    this.limbs.splice(i, 1);
    this.jaw = 1;
    if (!this.bare && this.limbs.length <= BARE) {
      this.bare = true;
      this.alert('bare');
    } else this.alert('roar');
  }

  // ----------------------------------------------------------------- rastro

  /** Se enrosca bajo un punto: cabeza en lo hondo y el cuerpo colgando en vertical. */
  private coil(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.elevation = DEPTH;
    this.vx = this.vz = this.vy = 0;
    this.tip = TRAIL - 1;
    this.drift = 0;
    for (let i = 0; i < TRAIL; i++) this.trail.set([x, DEPTH - i * STEP, z], (this.tip - i) * 3);
  }

  private record(): void {
    const { trail } = this;
    for (let guard = 0; guard < 24; guard++) {
      const o = this.tip * 3;
      const dx = this.x - trail[o]!;
      const dy = this.elevation - trail[o + 1]!;
      const dz = this.z - trail[o + 2]!;
      const d = Math.hypot(dx, dy, dz);
      this.drift = d;
      if (d < STEP) return;
      this.tip = (this.tip + 1) % TRAIL;
      const k = STEP / d;
      trail.set([trail[o]! + dx * k, trail[o + 1]! + dy * k, trail[o + 2]! + dz * k], this.tip * 3);
    }
  }

  /** Desanda `d` metros de su propio camino. */
  private rewind(d: number): void {
    const p = this.sample(d, this.a);
    this.x = p.x;
    this.elevation = p.y;
    this.z = p.z;
    for (let left = d - this.drift; left > 0; left -= STEP) this.tip = (this.tip + TRAIL - 1) % TRAIL;
    const o = this.tip * 3;
    this.drift = Math.hypot(this.x - this.trail[o]!, this.elevation - this.trail[o + 1]!, this.z - this.trail[o + 2]!);
  }

  /** Punto del camino `s` metros por detrás de la cabeza. */
  private sample(s: number, out: Point): Point {
    const { trail } = this;
    const at = (n: number, c: number): number => trail[((this.tip - n + TRAIL * 2) % TRAIL) * 3 + c]!;
    if (s <= this.drift) {
      const k = this.drift > 0 ? s / this.drift : 0;
      out.x = lerp(this.x, at(0, 0), k);
      out.y = lerp(this.elevation, at(0, 1), k);
      out.z = lerp(this.z, at(0, 2), k);
      return out;
    }
    const f = Math.min(TRAIL - 2, (s - this.drift) / STEP);
    const i = Math.floor(f);
    out.x = lerp(at(i, 0), at(i + 1, 0), f - i);
    out.y = lerp(at(i, 1), at(i + 1, 1), f - i);
    out.z = lerp(at(i, 2), at(i + 1, 2), f - i);
    return out;
  }

  /** Coloca el cuerpo a lo largo del rastro. */
  private follow(dt: number): void {
    this.limbs.forEach((l, i) => {
      l.slot = damp(l.slot, NECK + i * GAP, 5, dt);
      const back = this.sample(l.slot + 0.55, this.b);
      const [bx, by, bz] = [back.x, back.y, back.z];
      const front = this.sample(Math.max(0, l.slot - 0.55), this.b);
      const dx = front.x - bx;
      const dy = front.y - by;
      const dz = front.z - bz;
      const flat = Math.hypot(dx, dz);
      l.place(this.sample(l.slot, this.a), flat > 0.12 ? headingOf(dx, dz) : l.heading, -Math.atan2(dy, flat));
    });
  }

  // ------------------------------------------------------------- decisiones

  private get tail(): number {
    return this.sample(NECK + this.limbs.length * GAP, this.b).y;
  }

  private fromHome(x: number, z: number): number {
    return Math.hypot(x - this.home.x, z - this.home.z);
  }

  /** Escondido bajo la plataforma, elige por dónde vuelve a salir. */
  private plan(): void {
    const { player: p, grid } = this.world;
    const out = this.fromHome(p.x, p.z);
    if (this.enraged && this.sinceSweep <= 0 && out < this.rim + 2) {
      this.coil(this.home.x, this.home.z);
      this.state = 'rear';
      this.t = SWEEP.rise + SWEEP.warn;
      this.spin = chance(0.5) ? 1 : -1;
      this.beam = headingOf(p.x - this.home.x, p.z - this.home.z) - (this.spin * SWEEP.arc) / 2;
      this.heading = this.beam;
      this.sinceSweep = rand(11, 15);
      this.alert('breach');
      return;
    }
    // Del foso o del borde de fuera, por el lado en el que está el jugador.
    const inner = out < this.pit + 3 || chance(0.55);
    const a = headingOf(p.x - this.home.x, p.z - this.home.z) + rand(-0.7, 0.7);
    const r = inner ? this.pit * 0.3 : this.rim + 4.8;
    this.coil(this.home.x + Math.sin(a) * r, this.home.z + Math.cos(a) * r);
    this.from.x = this.x;
    this.from.z = this.z;
    this.to.x = p.x + p.vx * LEAP.lead;
    this.to.z = p.z + p.vz * LEAP.lead;
    grid.ground(this.to, 1.2);
    this.span = clamp(Math.hypot(this.to.x - this.x, this.to.z - this.z) / 10.5, 1.15, 1.75);
    this.state = 'leap';
    this.t = LEAP.delay + this.span;
    this.breached = false;
    this.course = this.heading = headingOf(this.to.x - this.x, this.to.z - this.z);
    this.world.hazards.add({
      x: this.to.x, z: this.to.z, radius: LEAP.radius, time: this.t, damage: LEAP.damage, color: ACID, owner: this,
    });
    this.alert('windup');
  }

  /** Reparte morteros entre las vértebras que estén a la vista: adonde va el jugador, donde está y alrededor. */
  private barrage(): void {
    const { player: p } = this.world;
    const guns = shuffle(this.limbs.filter((l) => l.active)).slice(0, this.enraged ? 5 : 4);
    guns.forEach((l, i) => {
      const lead = i === 0 ? 1 : 0;
      const spread = i < 2 ? 0.4 : 3.2;
      l.fire(p.x + p.vx * lead + rand(-spread, spread), p.z + p.vz * lead + rand(-spread, spread), MORTAR.time + i * 0.16);
    });
    this.volley = this.enraged ? rand(1.9, 2.6) : rand(2.6, 3.5);
  }

  protected think(dt: number): void {
    const { player: p, grid } = this.world;
    const dist = this.distToPlayer();
    const rage = this.enraged;
    // Cuanto más corta, más ágil.
    const haste = this.speed * (1 + 0.045 * (VERTEBRAE + 1 - this.limbs.length)) * (rage ? 1.12 : 1);
    this.fury = damp(this.fury, rage ? 1 : 0, 2, dt);
    this.t -= dt;
    this.volley -= dt;
    this.sinceSweep -= dt;

    switch (this.state) {
      case 'under':
        if (this.t <= 0) this.plan();
        break;

      case 'leap': {
        const k = 1 - this.t / this.span;
        if (k < 0) break;
        const kk = Math.min(1, k);
        this.x = lerp(this.from.x, this.to.x, kk);
        this.z = lerp(this.from.z, this.to.z, kk);
        this.elevation = lerp(DEPTH, 0, kk) + LEAP.height * 4 * kk * (1 - kk);
        if (!this.breached && this.elevation > -1.5) {
          this.breached = true;
          this.alert('breach');
        }
        if (this.t > 0) break;
        this.stalk(rage ? rand(2.6, 4) : rand(3.6, 5.4), 0.9);
        this.side = chance(0.5) ? 1 : -1;
        this.volley = 1.1;
        this.alert('slam');
        break;
      }

      case 'prowl': {
        // Da vueltas alrededor del jugador, serpenteando.
        const around = headingOf(this.x - p.x, this.z - p.z) + this.side * 0.85;
        let want = headingOf(p.x + Math.sin(around) * 6 - this.x, p.z + Math.cos(around) * 6 - this.z) + Math.sin(this.age * 3.4) * 0.5;
        if (this.fromHome(this.x + Math.sin(this.course) * 3, this.z + Math.cos(this.course) * 3) > this.rim - 2.2) {
          want = headingOf(this.home.x - this.x, this.home.z - this.z) + this.side * 0.7;
        }
        this.cruise(want, 2.7, haste, dt);
        if (this.volley <= 0 && p.alive) this.barrage();
        if (this.t > 0) break;
        if (!p.alive || !this.eager || this.t < -PATIENCE) this.dive();
        else if (dist > 4 && dist < LUNGE.length && this.world.nav.clear(this.x, this.z, p.x, p.z, 0.6, true)) {
          this.state = 'aim';
          this.t = LUNGE.windup * (rage ? 0.88 : 1);
          this.alert('charge');
        }
        break;
      }

      case 'aim':
        this.drive(0, 0, 9, dt);
        this.vy = 0;
        this.elevation = damp(this.elevation, 0.95, 7, dt);
        if (this.t > LUNGE.commit) this.course = turnToward(this.course, this.toPlayer(), 3.4 * dt);
        if (this.t > 0) break;
        this.state = 'lunge';
        this.t = LUNGE.length / LUNGE.speed;
        this.hit = false;
        this.alert('roll');
        break;

      case 'lunge':
        this.vx = Math.sin(this.course) * LUNGE.speed;
        this.vz = Math.cos(this.course) * LUNGE.speed;
        this.elevation = damp(this.elevation, 0.05, 12, dt);
        if (!this.hit && dist < this.radius + 0.6) this.hit = p.hurt(LUNGE.damage, this.x - this.vx, this.z - this.vz);
        // Si se pasa de largo por el borde, sigue hacia abajo.
        if (grid.hollow(this.x, this.z)) this.dive();
        else if (this.t <= 0) {
          this.stalk(rand(1.2, 2.4), rage ? 0.7 : 0.45);
          this.volley = Math.min(this.volley, 0.8);
        }
        break;

      case 'stun':
        this.drive(0, 0, 10, dt);
        this.elevation = damp(this.elevation, 0, 8, dt);
        if (this.t <= 0) this.stalk(rand(1.4, 2.4), 0.4);
        break;

      case 'dive':
        this.sinkAway(haste, dt);
        break;

      case 'rear':
        if (this.t > SWEEP.warn) {
          const k = easeOutCubic(1 - (this.t - SWEEP.warn) / SWEEP.rise);
          this.elevation = lerp(DEPTH, SWEEP.height, k);
        }
        if (this.t > 0) break;
        this.state = 'sweep';
        this.t = SWEEP.time;
        this.alert('beam');
        break;

      case 'sweep': {
        this.beam += ((this.spin * SWEEP.arc) / SWEEP.time) * dt;
        const [a, b] = this.ray();
        if (p.alive && distToSegment(p.x, p.z, a.x, a.z, b.x, b.z) < SWEEP.width) p.hurt(SWEEP.damage, a.x, a.z);
        this.world.bombs.spark(a.x, a.z, b.x, b.z, SWEEP.width);
        if (this.t > 0) break;
        this.state = 'sink';
        break;
      }

      case 'sink':
        this.rewind(9.5 * dt);
        if (this.elevation > DEPTH + 0.5) break;
        this.state = 'under';
        this.t = 0.25;
        break;
    }
  }

  /** Vuelve a rondar durante `time` segundos; `again` = probabilidad de que acabe embistiendo. */
  private stalk(time: number, again: number): void {
    this.state = 'prowl';
    this.t = time;
    this.eager = chance(again);
  }

  /** Avanza por el suelo girando poco a poco; sobre el foso nada a ras del plasma. */
  private cruise(want: number, turn: number, speed: number, dt: number): void {
    this.course = turnToward(this.course, want, turn * dt);
    this.drive(Math.sin(this.course) * speed, Math.cos(this.course) * speed, 7, dt);
    const swim = this.world.grid.hollow(this.x, this.z) ? -0.55 : 0;
    this.elevation = damp(this.elevation, swim, 6, dt);
    this.vy = 0;
  }

  private dive(): void {
    this.state = 'dive';
    this.vy = 0;
    this.t = 9;
  }

  /** Busca el hueco más cercano y se deja caer hasta que se pierde la cola. */
  private sinkAway(haste: number, dt: number): void {
    const { grid } = this.world;
    const out = this.fromHome(this.x, this.z);
    const inner = out < (this.pit + this.rim) / 2;
    const falling = this.vy < 0 || (grid.hollow(this.x, this.z) && (!inner || out < this.pit - 1.1));
    if (!falling) {
      const toHome = headingOf(this.home.x - this.x, this.home.z - this.z);
      this.cruise(inner ? toHome : toHome + Math.PI, 4.6, haste * 1.55, dt);
      return;
    }
    if (this.vy === 0) this.alert('dive');
    this.vy = Math.max(-15, this.vy - 24 * dt);
    this.elevation += this.vy * dt;
    // En el foso cae a plomo; por fuera, separándose de la plataforma.
    const v = inner ? Math.max(0, this.pit - 1.4 - out) * 1.5 : 3.2;
    this.drive(Math.sin(this.course) * v, Math.cos(this.course) * v, 6, dt);
    if (this.tail < DEPTH || this.t <= 0) {
      this.state = 'under';
      this.t = this.enraged ? 0.15 : 0.5;
      this.vx = this.vz = this.vy = 0;
    }
  }

  protected override move(dt: number): void {
    if (this.state !== 'sink') {
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      if (Math.abs(this.elevation) < 1.4 && this.state !== 'leap' && this.state !== 'rear') {
        this.world.crates.crush(this.x, this.z, this.radius);
        const hit = this.world.grid.resolve(this, this.radius, Mask.Leap);
        if (hit && this.state === 'lunge') {
          this.state = 'stun';
          this.t = this.enraged ? 1.8 : 2.5;
          this.vx = this.vz = 0;
          this.alert('stun');
        }
      }
      this.record();
    }
    this.aimHead(dt);
    this.follow(dt);
    this.midY = this.elevation + this.height * 0.55;
  }

  /** Hacia dónde mira la cabeza: por donde va, salvo cuando apunta. */
  private aimHead(dt: number): void {
    if (this.state === 'rear' || this.state === 'sweep' || this.state === 'sink') {
      this.heading = dampAngle(this.heading, this.beam, 12, dt);
      this.pitch = damp(this.pitch, this.state === 'rear' && this.t > SWEEP.warn ? -1.1 : 0.42, 6, dt);
      return;
    }
    if (this.state === 'aim' || this.state === 'lunge' || this.state === 'stun') {
      this.heading = dampAngle(this.heading, this.course, 14, dt);
      this.pitch = damp(this.pitch, this.state === 'aim' ? -0.35 : this.state === 'stun' ? 0.2 : 0.08, 9, dt);
      return;
    }
    const back = this.sample(0.8, this.b);
    const dx = this.x - back.x;
    const dz = this.z - back.z;
    const flat = Math.hypot(dx, dz);
    if (flat > 0.1) this.heading = dampAngle(this.heading, headingOf(dx, dz), 16, dt);
    this.pitch = damp(this.pitch, -Math.atan2(this.elevation - back.y, flat), 16, dt);
  }

  /** Extremos del rayo en el suelo: del borde del foso a donde lo pare algo. */
  private ray(): [Vec2, Vec2] {
    const s = Math.sin(this.beam);
    const c = Math.cos(this.beam);
    const { x, z } = this.home;
    const a = { x: x + s * (this.pit - 0.6), z: z + c * (this.pit - 0.6) };
    const far = this.rim + 1.5;
    const k = this.world.grid.raycast(a.x, a.z, x + s * far, z + c * far, Mask.Sight, 1.1);
    this.reach = k;
    return [a, { x: lerp(a.x, x + s * far, k), z: lerp(a.z, z + c * far, k) }];
  }

  // ------------------------------------------------------------------ dibujo

  protected pose(dt: number): void {
    const { body, mat, parts, root } = this.model;
    root.visible = this.spawnIn <= 0 && this.elevation > DEPTH;
    body.rotation.x = this.pitch;
    body.rotation.z = this.state === 'stun' ? Math.sin(this.age * 10) * 0.12 : Math.sin(this.age * 2.2) * 0.06;
    const open = this.state === 'aim' || this.state === 'sweep' ? 1 : this.state === 'rear' ? 0.6 : this.state === 'leap' ? 0.85 : 0.12;
    this.jaw = Math.max(damp(this.jaw, open, 7, dt), 0);
    const { front, armL, armR } = parts;
    if (front) front.rotation.x = this.jaw * 0.62 + Math.sin(this.age * 24) * 0.04 * this.jaw;
    // La gola se abre como la de una cobra cuando la coraza cae o cuando apunta.
    const hood = this.bare ? 0.75 : open * 0.45;
    if (armL) armL.rotation.y = damp(armL.rotation.y, -hood, 6, dt);
    if (armR) armR.rotation.y = damp(armR.rotation.y, hood, 6, dt);
    const hot = this.state === 'aim' || this.state === 'sweep' ? 1.5 : this.state === 'stun' ? 0.3 : 0.9;
    mat.glow = damp(mat.glow, hot * (1 + this.fury * 0.35 + (this.bare ? 0.5 + 0.4 * Math.sin(this.age * 9) : 0)), 9, dt);
  }

  override draw(d: DrawList): void {
    if (this.spawnIn > 0) return this.boil(d, 1 - this.spawnIn / 2.1);
    super.draw(d);
  }

  /** Antes de la primera salida, el plasma hierve. */
  private boil(d: DrawList, k: number): void {
    const { x, z } = this.home;
    for (let i = 0; i < 3; i++) {
      const w = (this.age * 0.9 + i / 3) % 1;
      d.markers.ring(Mark.Wave, x, z, 0.6 + w * this.pit, ACID, 0.9 * k * (1 - w));
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + this.age * 0.6;
      const r = this.pit * (0.2 + 0.6 * ((i * 0.37) % 1));
      d.glows.add(x + Math.sin(a) * r, -0.2 + 0.4 * Math.sin(this.age * 6 + i), z + Math.cos(a) * r, 1 + k * 1.6, ACID, 0.5 * k);
    }
    d.markers.ring(Mark.Spawn, x, z, this.pit * 0.7, ACID, 0.9, k);
  }

  override drawExtra(d: DrawList): void {
    const { state } = this;
    if (state === 'aim') {
      d.markers.lane(this.x, this.z, this.course, LUNGE.length, this.radius * 0.95, ACID, 0.95, clamp01(1 - this.t / LUNGE.windup));
    }
    if (state === 'leap') {
      // Por dónde va a salir.
      const k = clamp01(1 - (this.t - this.span) / LEAP.delay);
      if (!this.breached) {
        d.markers.ring(Mark.Wave, this.from.x, this.from.z, 1 + 2.2 * k, ACID, 1.1 * k);
        d.glows.add(this.from.x, -0.3, this.from.z, 1.5 + 2.4 * k, ACID, 1.2 * k);
      }
    }
    if (state === 'stun') {
      for (let i = 0; i < 4; i++) {
        const a = this.age * 4 + (i / 4) * Math.PI * 2;
        d.glows.add(this.x + Math.sin(a) * 1.05, this.midY + 1.3, this.z + Math.cos(a) * 1.05, 0.5, [1, 0.85, 0.2], 1.4);
      }
    }
    if (state !== 'sweep' && !(state === 'rear' && this.t <= SWEEP.warn)) return;
    const [a, b] = this.ray();
    const my = this.midY + 0.1;
    const mx = this.x + Math.sin(this.heading) * 1.5;
    const mz = this.z + Math.cos(this.heading) * 1.5;
    if (state === 'rear') {
      const k = 1 - this.t / SWEEP.warn;
      d.beams.line(Beam.Warning, a.x, 0.07, a.z, b.x, 0.07, b.z, SWEEP.width * 2, ACID, 0.25 + 0.45 * k);
      d.beams.line(Beam.Warning, mx, my, mz, b.x, 0.3, b.z, 0.1, ACID, 0.5 + 0.5 * k);
      // Abanico de lo que barrerá a continuación.
      for (let i = 1; i <= 7; i++) {
        const w = this.beam + this.spin * i * 0.17;
        const [s, c] = [Math.sin(w), Math.cos(w)];
        d.beams.line(
          Beam.Warning, this.home.x + s * (this.pit + 0.4), 0.06, this.home.z + c * (this.pit + 0.4),
          this.home.x + s * (this.rim - 1), 0.06, this.home.z + c * (this.rim - 1), 0.22, ACID, (0.7 - i * 0.08) * k,
        );
      }
      d.glows.add(mx, my, mz, 0.8 + 1.8 * k, ACID, 1.3 * k);
      return;
    }
    const flick = 0.85 + 0.15 * Math.sin(this.age * 60);
    d.beams.line(Beam.Laser, mx, my, mz, b.x, 0.25, b.z, 0.75 * flick, ACID, 1.1);
    d.beams.line(Beam.Laser, mx, my, mz, b.x, 0.25, b.z, 0.26, WHITE, 1);
    d.beams.line(Beam.Laser, a.x, 0.08, a.z, b.x, 0.08, b.z, SWEEP.width * 2.2 * flick, ACID, 0.75);
    d.beams.line(Beam.Laser, a.x, 0.1, a.z, b.x, 0.1, b.z, 0.3, WHITE, 0.9);
    for (let i = 0; i < 5; i++) {
      const k = (this.age * 1.7 + i / 5) % 1;
      d.glows.add(lerp(a.x, b.x, k), 0.35, lerp(a.z, b.z, k), 1.1, ACID, 0.9);
    }
    d.glows.add(mx, my, mz, 2.1 * flick, ACID, 1.5);
    if (this.reach < 1) d.glows.add(b.x, 0.8, b.z, 1.8 * flick, WHITE, 1.1);
  }
}
