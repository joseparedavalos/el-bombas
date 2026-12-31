import { Vector3 } from 'three';
import { BOMB, MAX_SHIELD, MAX_SPEED_LEVEL, PLAYER, SPEED_STEP } from '../game/config';
import { Solid } from '../game/level';
import { Mask } from '../game/MapGrid';
import type { Vec2 } from '../game/MapGrid';
import { angleDelta, clamp, damp, dampAngle, headingOf } from '../game/math';
import type { Intent } from '../game/types';
import type { World } from '../game/World';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { PlayerModel } from '../gfx/models/player';
import type { PowerKind } from './PowerUp';

const CYAN = rgb(0x2ff0ff);
const JET = rgb(0xff8a2a);

export class Player implements Vec2 {
  readonly model = new PlayerModel();
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  hp: number = PLAYER.hp;
  shield = 0;
  alive = true;
  /** Va en la nave, camino del siguiente nivel. */
  away = false;
  /** Hacia dónde apunta el torso. */
  heading = Math.PI;
  maxBombs: number = BOMB.base;
  radiusLevel = 0;
  speedLevel = 0;
  megaBombs = 0;
  invuln = 0;
  dashCooldown = 0;
  dashTime = 0;
  /** 0 a salvo · 1 dentro del radio de una bomba propia · 2 y está a punto de estallar. */
  danger: 0 | 1 | 2 = 0;

  readonly muzzle = new Vector3();
  readonly laser = new Vector3();

  private dashX = 0;
  private dashZ = 0;
  /** Este dash salva un canal: 0..1 mientras vuela por encima. */
  private vaulting = false;
  private vaultTime = 1;
  private hop = 0;
  private knockX = 0;
  private knockZ = 0;
  private stride = 0;
  private hips = Math.PI;
  private recoil = 0;
  private lean = 0;
  private leanSide = 0;
  private shieldPulse = 0;
  private time = 0;

  constructor(private readonly world: World) {
    this.model.torso.rotation.order = 'YXZ';
  }

  /** Partida nueva: pierde todas las mejoras. */
  reset(): void {
    this.shield = 0;
    this.maxBombs = BOMB.base;
    this.radiusLevel = this.speedLevel = this.megaBombs = 0;
  }

  /** Lo planta en un sitio, entero y quieto, con las mejoras que lleve. */
  place(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.vx = this.vz = this.knockX = this.knockZ = 0;
    this.hp = PLAYER.hp;
    this.alive = true;
    this.away = false;
    this.heading = this.hips = Math.PI;
    this.invuln = 1;
    this.dashCooldown = this.dashTime = this.hop = 0;
    this.vaulting = false;
    this.danger = 0;
    this.recoil = 0;
    this.model.root.visible = true;
    this.model.mat.flash = 0;
  }

  /** Ha subido a la nave: deja de estar en el mapa. */
  board(): void {
    this.away = true;
    this.vx = this.vz = 0;
    this.model.root.visible = false;
  }

  get speed(): number {
    return PLAYER.speed * (1 + this.speedLevel * SPEED_STEP);
  }

  get bombRadius(): number {
    return BOMB.radius + this.radiusLevel * BOMB.radiusStep;
  }

  get dashing(): boolean {
    return this.dashTime > 0;
  }

  update(dt: number, intent: Intent): void {
    this.time += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (!this.alive || this.away) return;

    const mag = Math.min(1, Math.hypot(intent.moveX, intent.moveZ));
    if (intent.dash && this.dashCooldown === 0) this.startDash(intent.moveX, intent.moveZ, mag);

    if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.vx = this.dashX * PLAYER.dashSpeed;
      this.vz = this.dashZ * PLAYER.dashSpeed;
      if (this.dashTime <= 0) {
        this.vx = this.dashX * this.speed;
        this.vz = this.dashZ * this.speed;
      }
    } else {
      this.vx = damp(this.vx, intent.moveX * this.speed, PLAYER.accel, dt);
      this.vz = damp(this.vz, intent.moveZ * this.speed, PLAYER.accel, dt);
    }
    this.knockX = damp(this.knockX, 0, 9, dt);
    this.knockZ = damp(this.knockZ, 0, 9, dt);
    this.x += (this.vx + this.knockX) * dt;
    this.z += (this.vz + this.knockZ) * dt;
    const { grid } = this.world;
    if (this.vaulting && this.dashTime > 0) {
      this.hop = Math.sin(clamp(1 - this.dashTime / this.vaultTime, 0, 1) * Math.PI) * 0.75;
      grid.resolve(this, PLAYER.radius, Mask.Tossed);
    } else {
      this.hop = Math.max(0, this.hop - dt * 6);
      this.vaulting = false;
      grid.resolve(this, PLAYER.radius);
    }
    // El Bombas nunca se cae: en el peor de los casos vuelve al borde.
    if (this.dashTime <= 0 && grid.hollow(this.x, this.z)) grid.ground(this, PLAYER.radius);

    const aim = this.world.aim.point;
    const dx = aim.x - this.x;
    const dz = aim.z - this.z;
    if (dx * dx + dz * dz > 0.04) this.heading = dampAngle(this.heading, headingOf(dx, dz), 22, dt);
  }

  private startDash(mx: number, mz: number, mag: number): void {
    if (mag > 0.15) {
      this.dashX = mx / mag;
      this.dashZ = mz / mag;
    } else {
      this.dashX = Math.sin(this.heading);
      this.dashZ = Math.cos(this.heading);
    }
    this.dashTime = PLAYER.dashTime;
    const over = this.vaultLength();
    this.vaulting = over > 0;
    if (this.vaulting) this.dashTime = this.vaultTime = Math.max(PLAYER.dashTime, over / PLAYER.dashSpeed);
    this.dashCooldown = PLAYER.dashCooldown;
    this.invuln = Math.max(this.invuln, PLAYER.dashInvuln);
    this.world.bus.emit('player:dash', { x: this.x, z: this.z, dx: this.dashX, dz: this.dashZ });
  }

  /**
   * Metros que debe recorrer el dash para caer al otro lado de un canal, o 0 si
   * no hay canal por medio o no hay dónde caer (el abismo hace de muro).
   */
  private vaultLength(): number {
    const { grid } = this.world;
    const reach = PLAYER.dashSpeed * PLAYER.dashTime;
    let gap = false;
    for (let s = 0.2; s <= reach + PLAYER.vault; s += 0.1) {
      const c = grid.cells[grid.cell(this.x + this.dashX * s, this.z + this.dashZ * s)];
      if (c === Solid.Void) {
        if (!gap && s > reach) return 0;
        gap = true;
      } else if (gap) return c === Solid.Empty ? s + PLAYER.radius + 0.15 : 0;
    }
    return 0;
  }

  kick(): void {
    this.recoil = 1;
  }

  /** Devuelve true si el golpe conectó (con escudo o sin él). */
  hurt(amount: number, fromX: number, fromZ: number, self = false): boolean {
    if (!this.alive || this.away || this.invuln > 0) return false;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    this.knockX = (dx / l) * 9;
    this.knockZ = (dz / l) * 9;
    this.invuln = PLAYER.hurtInvuln;
    const bus = this.world.bus;
    if (this.shield > 0) {
      this.shield--;
      bus.emit('player:shield', { left: this.shield, self, x: this.x, z: this.z });
      return true;
    }
    this.hp = Math.max(0, this.hp - amount);
    if (this.world.demo) this.hp = PLAYER.hp;
    bus.emit('player:hurt', { amount, hp: this.hp, self, x: this.x, z: this.z });
    if (this.hp <= 0) {
      this.alive = false;
      this.model.root.visible = false;
      bus.emit('player:death', { x: this.x, z: this.z });
    }
    return true;
  }

  heal(amount: number): void {
    if (!this.alive || this.hp >= PLAYER.hp) return;
    const before = this.hp;
    this.hp = Math.min(PLAYER.hp, this.hp + amount);
    this.world.bus.emit('player:heal', { amount: this.hp - before });
  }

  apply(kind: PowerKind): void {
    switch (kind) {
      case 'bomb':
        this.maxBombs = Math.min(BOMB.maxCount, this.maxBombs + 1);
        break;
      case 'radius':
        this.radiusLevel = Math.min(BOMB.maxRadiusLevel, this.radiusLevel + 1);
        break;
      case 'speed':
        this.speedLevel = Math.min(MAX_SPEED_LEVEL, this.speedLevel + 1);
        break;
      case 'shield':
        this.shield = Math.min(MAX_SHIELD, this.shield + 1);
        this.shieldPulse = 1;
        break;
      case 'mega':
        this.megaBombs = Math.min(3, this.megaBombs + 1);
        break;
    }
  }

  /** Animación procedural: una vez por fotograma, no por subpaso. */
  animate(dt: number): void {
    const m = this.model;
    const speed = Math.hypot(this.vx, this.vz);
    const run = clamp(speed / PLAYER.speed, 0, 1.4);

    // Las piernas siguen la marcha; si retrocede respecto a la mira, camina hacia atrás.
    let dir = 1;
    if (speed > 0.6) {
      let h = headingOf(this.vx, this.vz);
      if (Math.abs(angleDelta(this.heading, h)) > 1.9) {
        h += Math.PI;
        dir = -1;
      }
      this.hips = dampAngle(this.hips, h, 14, dt);
    } else {
      this.hips = dampAngle(this.hips, this.heading, 8, dt);
    }
    this.stride += dt * (5 + speed * 1.55) * dir * (run > 0.05 ? 1 : 0);
    const swing = Math.sin(this.stride) * 0.85 * Math.min(1, run);
    m.legL.rotation.x = this.dashing ? 0.9 : swing;
    m.legR.rotation.x = this.dashing ? -0.7 : -swing;

    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const fwd = (this.vx * s + this.vz * c) / PLAYER.speed;
    const side = (this.vx * c - this.vz * s) / PLAYER.speed;
    this.lean = damp(this.lean, clamp(fwd, -1.8, 1.8) * 0.17, 12, dt);
    this.leanSide = damp(this.leanSide, clamp(side, -1.8, 1.8) * 0.15, 12, dt);
    this.recoil = damp(this.recoil, 0, 13, dt);

    const bob = Math.abs(Math.cos(this.stride)) * 0.055 * run;
    const breathe = Math.sin(this.time * 2.4) * 0.012 * (1 - Math.min(1, run));
    m.root.position.set(this.x, this.hop, this.z);
    m.hips.rotation.y = this.hips;
    m.hips.position.y = bob * 0.6;
    m.torso.position.y = 0.72 + bob + breathe;
    m.torso.rotation.set(this.lean - this.recoil * 0.16, this.heading, -this.leanSide);
    m.head.rotation.x = -this.lean * 0.6 + this.recoil * 0.1;
    m.gun.position.z = 0.1 - this.recoil * 0.2;
    m.gun.rotation.x = -this.recoil * 0.32;

    m.mat.flash = this.invuln > 0 && !this.dashing && Math.sin(this.time * 46) > 0 ? 0.3 : 0;
    this.shieldPulse = damp(this.shieldPulse, 0, 3, dt);
    m.setAmmo(this.maxBombs - this.world.bombs.count, this.maxBombs);
    m.root.updateMatrixWorld(true);
    m.muzzle.getWorldPosition(this.muzzle);
    m.laser.getWorldPosition(this.laser);
  }

  draw(d: DrawList): void {
    if (!this.alive || this.away) return;
    if (!this.world.grid.hollow(this.x, this.z)) d.stains.shadow(this.x, this.z, 0.72, 0.62);
    if (this.shield > 0) {
      const a = 0.42 + 0.08 * Math.sin(this.time * 4) + this.shieldPulse;
      d.domes.add(this.x, 0.1, this.z, 1.2, CYAN, a, 0.3, this.time * 0.05);
      for (let i = 0; i < this.shield; i++) {
        const t = this.time * 2.6 + (i / this.shield) * Math.PI * 2;
        d.glows.add(this.x + Math.sin(t) * 1.05, 0.9, this.z + Math.cos(t) * 1.05, 0.26, CYAN, 1.4);
      }
    }
    // Propulsores de la mochila al correr y, sobre todo, en el dash.
    const jet = this.dashing ? 1.8 : 0.28 + 0.25 * Math.hypot(this.vx, this.vz) / PLAYER.speed;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    for (const o of [-0.2, 0.2]) {
      d.glows.add(this.x - s * 0.44 + c * o, 0.64, this.z - c * 0.44 - s * o, this.dashing ? 0.7 : 0.3, JET, jet);
    }
  }
}
