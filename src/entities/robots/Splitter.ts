import { chance, damp, headingOf, rand, TAU } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import type { Blast } from '../../systems/BombSystem';
import { Robot } from './Robot';

/** Altura del centro de un cubo de lado `side` que ha rodado `a` radianes. */
const rolling = (side: number, a: number): number => (side / 2) * (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a)));

type State = 'roll' | 'windup' | 'rush' | 'recover';

const SIDE = 1.02;
const DAMAGE = 14;
const WINDUP = 0.62;
/** Los últimos instantes del aviso ya no corrige el rumbo. */
const COMMIT = 0.24;
const RUSH = { speed: 12, reach: 6.4 };

/**
 * Divisor: un cubo que avanza rodando y embiste. Si lo tumba una explosión
 * suelta se parte en dos; en cadena, con sobrecarga o con una Mega Bomba queda
 * hecho polvo de una vez.
 */
export class Splitter extends Robot {
  protected override readonly pushable = 0.55;
  private state: State = 'roll';
  private t = 0;
  private cooldown = rand(0.8, 1.9);
  private side = chance(0.5) ? 1 : -1;
  private turned = 0;
  private hit = false;
  private shake = 0;
  /** Cómo fue la última explosión que le alcanzó, y cuándo. */
  private crushed = false;
  private struck = -1;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'splitter', x, z, elite, hpScale);
  }

  override guard(b: Blast, host: boolean): number {
    this.crushed = b.kind === 'mega' || b.depth > 0 || (host && b.stacked > 1);
    this.struck = this.world.time;
    return 1;
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    switch (this.state) {
      case 'roll':
        this.hold(3.2, 4.8, this.side, 4, dt);
        if (Math.hypot(this.vx, this.vz) > 0.4) this.face(headingOf(this.vx, this.vz), 7, dt);
        if (this.cooldown > 0 || !p.alive || dist > RUSH.reach) break;
        if (!this.world.nav.clear(this.x, this.z, p.x, p.z, this.radius, false)) break;
        this.state = 'windup';
        this.t = WINDUP;
        this.alert('windup');
        break;
      case 'windup':
        this.drive(0, 0, 12, dt);
        if (this.t > COMMIT) this.face(this.toPlayer(), 9, dt);
        if (this.t > 0) break;
        this.state = 'rush';
        this.t = RUSH.reach / RUSH.speed;
        this.hit = false;
        this.alert('roll');
        break;
      case 'rush':
        this.vx = Math.sin(this.heading) * RUSH.speed;
        this.vz = Math.cos(this.heading) * RUSH.speed;
        if (!this.hit && dist < this.radius + 0.55) this.hit = p.hurt(DAMAGE, this.x, this.z);
        if (this.t <= 0) this.rest(0.75);
        break;
      case 'recover':
        this.drive(0, 0, 6, dt);
        if (this.t <= 0) this.state = 'roll';
        break;
    }
    this.turned += (Math.hypot(this.vx, this.vz) * dt * Math.PI) / 2 / SIDE;
  }

  private rest(time: number): void {
    this.state = 'recover';
    this.t = time;
    this.cooldown = rand(1.5, 2.7);
    this.side = -this.side;
  }

  protected override onWall(hit: boolean): void {
    if (!hit || this.state !== 'rush') return;
    this.vx = this.vz = 0;
    this.rest(1);
  }

  protected override onRecall(): void {
    this.state = 'roll';
    this.cooldown = 1;
  }

  protected override onDeath(depth: number): void {
    if (this.crushed || depth > 0 || this.struck !== this.world.time) return;
    this.alert('split');
    const n = this.elite ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = this.heading + Math.PI / 2 + (i / n) * TAU;
      const s = this.world.robots.spawn('shard', this.x + Math.sin(a) * 0.5, this.z + Math.cos(a) * 0.5, false);
      s.spawnIn = 0.02;
      s.push(Math.sin(a) * 6.5, Math.cos(a) * 6.5);
    }
  }

  protected pose(dt: number): void {
    const b = this.model.body;
    this.shake = damp(this.shake, this.state === 'windup' ? 1 : 0, 10, dt);
    // Parado, se asienta sobre la cara más próxima.
    const flat = Math.round(this.turned / (Math.PI / 2)) * (Math.PI / 2);
    if (this.state !== 'rush' && Math.hypot(this.vx, this.vz) < 0.5) this.turned = damp(this.turned, flat, 9, dt);
    b.rotation.x = this.turned - this.shake * 0.24;
    b.rotation.z = Math.sin(this.age * 70) * 0.05 * this.shake;
    b.position.y = rolling(SIDE, this.turned - this.shake * 0.24);
    this.model.mat.glow = 1 + this.shake * 1.6 + (this.state === 'rush' ? 1.2 : 0);
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'windup') return;
    d.markers.lane(this.x, this.z, this.heading, RUSH.reach, this.radius * 0.95, this.tint, 0.85, 1 - this.t / WINDUP);
  }
}

const SMALL = 0.6;
const LEAP = { crouch: 0.42, speed: 9.5, time: 0.3, damage: 8 };

/** Fragmento: lo que queda de un Divisor mal rematado. Pequeño, rápido y pesado como una mosca. */
export class Shard extends Robot {
  private state: 'chase' | 'crouch' | 'leap' | 'rest' = 'chase';
  private t = 0;
  private cooldown = rand(0.4, 1);
  private turned = rand(0, 6);
  private hit = false;
  private hop = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'shard', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    this.hop = 0;
    switch (this.state) {
      case 'chase':
        if (dist > 1.7) this.chase(this.speed, 5, dt);
        else this.drive(0, 0, 8, dt);
        if (Math.hypot(this.vx, this.vz) > 0.4) this.face(headingOf(this.vx, this.vz), 10, dt);
        if (dist < 2.7 && this.cooldown <= 0 && p.alive) {
          this.state = 'crouch';
          this.t = LEAP.crouch;
          this.alert('crouch');
        }
        break;
      case 'crouch':
        this.drive(0, 0, 14, dt);
        if (this.t > 0.14) this.face(this.toPlayer(), 12, dt);
        if (this.t > 0) break;
        this.state = 'leap';
        this.t = LEAP.time;
        this.hit = false;
        this.alert('leap');
        break;
      case 'leap':
        this.vx = Math.sin(this.heading) * LEAP.speed;
        this.vz = Math.cos(this.heading) * LEAP.speed;
        this.hop = Math.sin((1 - this.t / LEAP.time) * Math.PI) * 0.7;
        if (!this.hit && dist < this.radius + 0.5) this.hit = p.hurt(LEAP.damage, this.x, this.z);
        if (this.t > 0) break;
        this.state = 'rest';
        this.t = 0.5;
        this.cooldown = rand(0.9, 1.7);
        break;
      case 'rest':
        this.drive(0, 0, 8, dt);
        if (this.t <= 0) this.state = 'chase';
        break;
    }
    this.turned += (Math.hypot(this.vx, this.vz) * dt * Math.PI) / 2 / SMALL;
  }

  protected override onRecall(): void {
    this.state = 'chase';
  }

  protected pose(dt: number): void {
    const b = this.model.body;
    if (Math.hypot(this.vx, this.vz) < 0.5) this.turned = damp(this.turned, Math.round(this.turned / (Math.PI / 2)) * (Math.PI / 2), 10, dt);
    b.rotation.x = this.turned;
    b.position.y = rolling(SMALL, this.turned) + this.hop;
    b.scale.y = this.state === 'crouch' ? 0.78 : 1;
    this.model.mat.glow = this.state === 'crouch' ? 2.4 : 1.1;
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'crouch') return;
    d.markers.arrow(Mark.Lane, this.x + Math.sin(this.heading) * 1.2, this.z + Math.cos(this.heading) * 1.2, this.heading, 1.4, 0.36, this.tint, 0.8);
  }
}
