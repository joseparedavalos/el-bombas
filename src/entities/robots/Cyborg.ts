import { angleDelta, chance, clamp, clamp01, damp, rand } from '../../game/math';
import { Mask } from '../../game/MapGrid';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'move' | 'aim' | 'burst' | 'dodge';

const AIM = 0.55;
const SHOTS = 4;
const GAP = 0.115;
const DODGE = { speed: 12, time: 0.2 };

/**
 * Cíborg de asalto: se mueve de lado y dispara ráfagas cortas tras un aviso
 * láser. Si ve venir una bomba la esquiva de un salto: hay que lanzarle dos,
 * detonarla cerca o pillarlo mientras dispara.
 */
export class Cyborg extends Robot {
  private state: State = 'move';
  private t = 0;
  private cooldown = rand(0.8, 1.8);
  private reflex = rand(0.4, 1.4);
  private side = chance(0.5) ? 1 : -1;
  private turn = rand(0.8, 2);
  private shots = 0;
  private stride = rand(0, 6);
  private lean = 0;
  private recoil = 0;
  private reach = 0;
  private dirX = 0;
  private dirZ = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'cyborg', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const angle = this.toPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    this.reflex -= dt;
    this.recoil = damp(this.recoil, 0, 14, dt);
    if (this.state !== 'dodge' && this.state !== 'burst' && this.reflex <= 0) this.evade();
    switch (this.state) {
      case 'move': {
        this.turn -= dt;
        if (this.turn <= 0) {
          this.turn = rand(0.9, 2.3);
          this.side = -this.side;
        }
        const ready = this.hold(4.6, 7.8, this.side, 7, dt);
        this.face(angle, 7, dt);
        if (ready && this.cooldown <= 0 && p.alive && Math.abs(angleDelta(this.heading, angle)) < 0.35) {
          this.state = 'aim';
          this.t = AIM;
          this.alert('aim');
        }
        break;
      }
      case 'aim':
        this.drive(0, 0, 10, dt);
        this.face(angle, 2.6, dt);
        if (this.t <= 0) {
          this.state = 'burst';
          this.shots = 0;
          this.t = 0;
        }
        break;
      case 'burst':
        this.drive(0, 0, 10, dt);
        this.face(angle, 0.7, dt);
        if (this.t <= 0) {
          this.fire();
          this.t = GAP;
          if (++this.shots >= (this.elite ? SHOTS + 2 : SHOTS)) {
            this.state = 'move';
            this.cooldown = this.elite ? rand(1, 1.6) : rand(1.6, 2.6);
          }
        }
        break;
      case 'dodge':
        this.vx = this.dirX * DODGE.speed;
        this.vz = this.dirZ * DODGE.speed;
        if (this.t <= 0) {
          this.state = 'move';
          this.vx *= 0.2;
          this.vz *= 0.2;
        }
        break;
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.5;
    if (this.state === 'aim') {
      const s = Math.sin(this.heading);
      const c = Math.cos(this.heading);
      this.reach = this.world.grid.raycast(this.x, this.z, this.x + s * 14, this.z + c * 14, Mask.Sight, 1.1) * 14;
    }
  }

  private fire(): void {
    const a = this.heading + rand(-0.045, 0.045);
    const s = Math.sin(a);
    const c = Math.cos(a);
    this.recoil = 1;
    this.world.shots.fire(this.x + s * 0.95 + c * 0.2, 1.2, this.z + c * 0.95 - s * 0.2, s * 11.5, c * 11.5, 7, this.tint, 0.17);
    this.alert('burst');
  }

  /** Salto lateral cuando una bomba en vuelo va a caerle encima. */
  private evade(): void {
    const { bombs, grid } = this.world;
    for (const b of bombs.list) {
      if (b.mega || b.flight <= 0.2 || b.flight > 0.75) continue;
      if (Math.hypot(b.toX - this.x, b.toZ - this.z) > this.radius + 0.7) continue;
      const l = Math.hypot(b.toX - b.fromX, b.toZ - b.fromZ) || 1;
      const nx = (b.toZ - b.fromZ) / l;
      const nz = -(b.toX - b.fromX) / l;
      for (const s of [this.side, -this.side]) {
        if (grid.raycast(this.x, this.z, this.x + nx * s * 2.9, this.z + nz * s * 2.9, Mask.Walk) < 1) continue;
        this.dirX = nx * s;
        this.dirZ = nz * s;
        this.state = 'dodge';
        this.t = DODGE.time;
        this.reflex = this.elite ? 2.4 : 3.6;
        if (b.target === this) b.target = null;
        this.alert('dodge');
        return;
      }
      this.reflex = 0.5;
      return;
    }
  }

  protected override onRecall(): void {
    this.state = 'move';
    this.cooldown = 1;
  }

  protected pose(dt: number): void {
    const v = Math.hypot(this.vx, this.vz);
    const run = clamp(v / 2.4, 0, 1);
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const fwd = this.vx * s + this.vz * c;
    const side = this.vx * c - this.vz * s;
    const { legL, legR, torso } = this.model.parts;
    // Las piernas siguen la marcha aunque el torso apunte a otro lado.
    const legs = v > 0.6 ? Math.atan2(side * Math.sign(fwd || 1), Math.abs(fwd)) : 0;
    const swing = Math.sin(this.stride) * 0.7 * run * (fwd < -0.3 ? -1 : 1);
    if (legL) legL.rotation.set(swing, legs * 0.7, 0, 'YXZ');
    if (legR) legR.rotation.set(-swing, legs * 0.7, 0, 'YXZ');
    this.lean = damp(this.lean, this.state === 'dodge' ? -Math.sign(side) * 0.55 : -side * 0.03, 16, dt);
    const aiming = this.state === 'aim' || this.state === 'burst';
    if (torso) {
      torso.position.y = 0.98 + Math.abs(Math.cos(this.stride)) * 0.05 * run - (aiming ? 0.07 : 0);
      torso.rotation.set(0.1 + clamp01(fwd / 5) * 0.12 - this.recoil * 0.1, 0, 0);
    }
    this.model.body.rotation.z = this.lean;
    this.model.mat.glow = this.state === 'aim' ? 1.3 + 0.9 * (1 - this.t / AIM) : this.state === 'dodge' ? 2.2 : 1 + this.recoil * 0.6;
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'aim') return;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const k = 1 - this.t / AIM;
    const x = this.x + s * 0.95 + c * 0.2;
    const z = this.z + c * 0.95 - s * 0.2;
    d.beams.line(Beam.Warning, x, 1.2, z, this.x + s * this.reach, 1, this.z + c * this.reach, 0.05 + 0.05 * k, this.tint, 0.4 + 0.6 * k);
    d.glows.add(x, 1.2, z, 0.35 + 0.4 * k, this.tint, 1);
  }
}
