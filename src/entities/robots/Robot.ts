import { ARENA, ELITE, ROBOTS, WAVES, isBossKind } from '../../game/config';
import type { RobotKind, RobotStats } from '../../game/config';
import type { Vec2 } from '../../game/ArenaGrid';
import { clamp, clamp01, damp, easeOutBack, headingOf, turnToward } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import type { RGB } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { acquireRobotModel, releaseRobotModel } from '../../gfx/models/robots';
import type { RobotModel } from '../../gfx/models/robots';
import type { Blast } from '../../systems/BombSystem';

const GOLD = rgb(ELITE.color);

/** Base común: vida, portal de aparición, inercia, destello de daño y barra. */
export abstract class Robot implements Vec2 {
  readonly model: RobotModel;
  readonly boss: boolean;
  readonly radius: number;
  readonly height: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly tint: RGB;

  vx = 0;
  vz = 0;
  hp: number;
  heading = 0;
  alive = true;
  age = 0;
  /** Tiempo que le queda al portal; hasta entonces es intocable. */
  spawnIn: number;
  /** Bombas que lleva pegadas (lo escribe BombSystem). */
  attached = 0;
  /** Altura del centro del cuerpo: punto de impacto de la mira y las bombas. */
  midY: number;

  protected readonly steer: Vec2 = { x: 0, z: 0 };
  protected flash = 0;
  protected readonly flying: boolean = false;
  protected readonly heavy: boolean = false;
  /** 1 = lo empuja cualquier cosa; 0 = ni se inmuta. */
  protected readonly pushable: number = 1;

  private readonly spawnTime: number;
  private knockX = 0;
  private knockZ = 0;
  private hpLag = 1;
  private barTime = 0;

  constructor(
    protected readonly world: World,
    readonly kind: RobotKind,
    public x: number,
    public z: number,
    readonly elite: boolean,
    hpScale: number,
  ) {
    const s: RobotStats = ROBOTS[kind];
    this.boss = isBossKind(kind);
    const scale = elite ? ELITE.scale : 1;
    this.radius = s.radius * scale;
    this.height = s.height * scale;
    this.maxHp = this.hp = s.hp * hpScale * (elite ? ELITE.hp : 1);
    this.speed = s.speed * (elite ? ELITE.speed : 1) * world.robots.speedScale;
    this.tint = rgb(elite ? ELITE.color : s.color);
    this.midY = this.height * 0.55;
    this.spawnTime = this.boss ? 2.1 : WAVES.spawnTime;
    this.spawnIn = this.spawnTime;
    this.model = acquireRobotModel(kind, elite);
    this.model.root.visible = false;
    world.scene.add(this.model.root);
    this.heading = this.toPlayer();
  }

  /** ¿Se le puede apuntar, pegar y herir? */
  get active(): boolean {
    return this.alive && this.spawnIn <= 0;
  }

  protected abstract think(dt: number): void;
  protected abstract pose(dt: number): void;

  /** ¿Detiene el escudo esta explosión? Solo lo redefine el Blindado. */
  blocks(_blast: Blast): boolean {
    return false;
  }

  /** Lo que ocurre al morir (el Kamikaze estalla…). */
  protected onDeath(_depth: number, _chain: number): void {}

  drawExtra(_d: DrawList): void {}

  // ------------------------------------------------------------- simulación

  update(dt: number): void {
    this.age += dt;
    if (this.spawnIn > 0) {
      this.spawnIn -= dt;
      this.heading = this.toPlayer();
      if (this.spawnIn <= 0) this.world.bus.emit('robot:spawn', { robot: this });
      return;
    }
    this.think(dt);
    this.knockX = damp(this.knockX, 0, 7, dt);
    this.knockZ = damp(this.knockZ, 0, 7, dt);
    this.x += (this.vx + this.knockX) * dt;
    this.z += (this.vz + this.knockZ) * dt;
    if (this.flying) {
      const mx = ARENA.halfW - this.radius;
      const mz = ARENA.halfD - this.radius;
      this.x = clamp(this.x, -mx, mx);
      this.z = clamp(this.z, -mz, mz);
    } else {
      if (this.heavy) this.world.crates.crush(this.x, this.z, this.radius);
      this.onWall(this.world.grid.resolve(this, this.radius, this.heavy) !== 0);
    }
  }

  protected onWall(_hit: boolean): void {}

  push(dx: number, dz: number): void {
    this.knockX += dx * this.pushable;
    this.knockZ += dz * this.pushable;
  }

  /** Separación entre cuerpos: desplazamiento directo, repartido por peso. */
  nudge(dx: number, dz: number): void {
    this.x += dx;
    this.z += dz;
  }

  get weight(): number {
    return this.boss ? 30 : this.heavy ? 6 : 1;
  }

  /** Devuelve true si el golpe lo destruye. */
  damage(amount: number, fromX: number, fromZ: number, depth: number, chain: number, blocked: boolean): boolean {
    if (!this.active) return false;
    this.hp -= amount;
    this.barTime = 2.6;
    if (!blocked) {
      this.flash = 1;
      const dx = this.x - fromX;
      const dz = this.z - fromZ;
      const l = Math.hypot(dx, dz) || 1;
      this.push((dx / l) * 6.5, (dz / l) * 6.5);
    }
    this.world.bus.emit('robot:hit', { robot: this, amount, blocked });
    if (this.hp > 0) return false;
    this.kill(depth, chain);
    return true;
  }

  kill(depth: number, chain: number): void {
    if (!this.alive) return;
    this.alive = false;
    this.world.bus.emit('robot:kill', { robot: this, chainDepth: depth, x: this.x, z: this.z });
    this.onDeath(depth, chain);
  }

  dispose(): void {
    this.alive = false;
    releaseRobotModel(this.model);
  }

  // ------------------------------------------------------------------ ayudas

  protected toPlayer(): number {
    const p = this.world.player;
    return headingOf(p.x - this.x, p.z - this.z);
  }

  protected distToPlayer(): number {
    const p = this.world.player;
    return Math.hypot(p.x - this.x, p.z - this.z);
  }

  protected face(angle: number, rate: number, dt: number): void {
    this.heading = turnToward(this.heading, angle, rate * dt);
  }

  /** Acelera hacia la velocidad pedida. */
  protected drive(vx: number, vz: number, accel: number, dt: number): void {
    this.vx = damp(this.vx, vx, accel, dt);
    this.vz = damp(this.vz, vz, accel, dt);
  }

  /** Avanza hacia el jugador esquivando obstáculos. */
  protected chase(speed: number, accel: number, dt: number): void {
    const p = this.world.player;
    this.world.nav.steer(this.steer, this.x, this.z, p.x, p.z, this.radius, this.heavy);
    this.drive(this.steer.x * speed, this.steer.z * speed, accel, dt);
  }

  // ------------------------------------------------------------------ dibujo

  animate(dt: number): void {
    const root = this.model.root;
    root.position.set(this.x, 0, this.z);
    root.rotation.y = this.heading;
    const base = this.elite ? ELITE.scale : 1;
    if (this.spawnIn > 0) {
      const k = 1 - this.spawnIn / (this.spawnTime * 0.34);
      root.visible = k > 0;
      if (k > 0) {
        const s = Math.max(0.02, easeOutBack(k)) * base;
        root.scale.set(s, s * (2 - Math.min(1, k)), s);
        this.model.mat.flash = 1 - k;
      }
      this.pose(dt);
      return;
    }
    root.visible = true;
    root.scale.setScalar(base);
    this.flash = Math.max(0, this.flash - dt * 7.5);
    this.model.mat.flash = this.flash;
    this.hpLag = damp(this.hpLag, clamp01(this.hp / this.maxHp), 5, dt);
    this.barTime = Math.max(0, this.barTime - dt);
    this.pose(dt);
  }

  draw(d: DrawList): void {
    if (this.spawnIn > 0) {
      const k = 1 - this.spawnIn / this.spawnTime;
      const r = this.radius + 0.7;
      d.markers.ring(Mark.Spawn, this.x, this.z, r, this.tint, 0.95, k);
      d.beams.line(0, this.x, 0, this.z, this.x, 5 + 3 * k, this.z, r * 0.6 * (1 - k * 0.5), this.tint, 0.12 + 0.4 * k);
      return;
    }
    d.stains.shadow(this.x, this.z, this.radius * 1.55, this.flying ? 0.45 : 0.6);
    if (this.elite) {
      d.markers.ring(Mark.Aura, this.x, this.z, this.radius + 0.5, GOLD, 0.95);
    }
    if (!this.boss && (this.barTime > 0 || (this.elite && this.hp < this.maxHp))) {
      const a = this.elite ? 1 : Math.min(1, this.barTime * 2);
      d.bars.add(this.x, this.height + 0.55, this.z, 0.42 + this.radius * 0.4, clamp01(this.hp / this.maxHp), this.hpLag, this.tint, a);
    }
    this.drawExtra(d);
  }
}
