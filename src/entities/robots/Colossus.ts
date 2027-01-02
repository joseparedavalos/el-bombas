import { clamp01, damp, easeOutCubic, headingOf, rand, TAU } from '../../game/math';
import type { World } from '../../game/World';
import type { RGB } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Boss } from './Boss';

type State = 'walk' | 'slam' | 'aim' | 'charge' | 'stun' | 'recover';

const LAVA = rgb(0xff5a14);
const SLAM = { windup: 0.95, radius: 3.9, reach: 1.7, damage: 26 };
const CHARGE = { windup: 0.95, speed: 15.5, max: 1.05, damage: 28, length: 15 };

/** COLOSO: mazazo de área de cerca y embestida de lejos. Si choca, queda aturdido. */
export class Colossus extends Boss {
  /** Color de sus ataques. */
  protected readonly tone: RGB = LAVA;
  protected state: State = 'walk';
  protected t = 0;
  private cooldown = 1.4;
  private reinforce = 7;
  private arms = 0;
  private stride = 0;
  private dir = 0;
  private hit = false;
  private tilt = 0;

  constructor(world: World, x: number, z: number, hpScale: number, kind: 'colossus' | 'titan' = 'colossus') {
    super(world, kind, x, z, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    const rage = this.enraged;
    this.t -= dt;
    this.cooldown -= dt;
    this.reinforce -= dt;

    switch (this.state) {
      case 'walk': {
        this.chase(this.speed * (rage ? 1.35 : 1), 3, dt);
        this.face(headingOf(this.steer.x, this.steer.z), 1.9, dt);
        if (this.reinforce <= 0) {
          this.reinforce = rage ? 9 : 13;
          this.summon('drone', rage ? 3 : 2);
        }
        if (this.cooldown > 0 || !p.alive) break;
        if (dist < 4.7) {
          this.state = 'slam';
          this.t = SLAM.windup;
          this.heading = this.toPlayer();
          this.world.hazards.add({
            x: this.x + Math.sin(this.heading) * SLAM.reach,
            z: this.z + Math.cos(this.heading) * SLAM.reach,
            radius: SLAM.radius, time: SLAM.windup, damage: SLAM.damage, color: this.tone, owner: this,
          });
          this.world.bus.emit('robot:alert', { robot: this, kind: 'windup' });
        } else if (this.world.nav.clear(this.x, this.z, p.x, p.z, this.radius * 0.8, true)) {
          this.state = 'aim';
          this.t = CHARGE.windup;
          this.world.bus.emit('robot:alert', { robot: this, kind: 'charge' });
        }
        break;
      }
      case 'slam':
        this.drive(0, 0, 10, dt);
        this.arms = easeOutCubic(1 - this.t / SLAM.windup);
        if (this.t <= 0) {
          this.arms = -0.55;
          this.world.bus.emit('robot:alert', { robot: this, kind: 'slam' });
          if (rage) this.burst(12, 6.2);
          this.rest(0.9, rage ? 0.9 : 1.6);
        }
        break;
      case 'aim':
        this.drive(0, 0, 10, dt);
        // Fija el rumbo en el último tramo: ahí es donde hay que esquivar.
        if (this.t > 0.32) this.face(this.toPlayer(), 3.2, dt);
        this.dir = this.heading;
        if (this.t <= 0) {
          this.state = 'charge';
          this.t = CHARGE.max;
          this.hit = false;
        }
        break;
      case 'charge':
        this.vx = Math.sin(this.dir) * CHARGE.speed;
        this.vz = Math.cos(this.dir) * CHARGE.speed;
        if (!this.hit && dist < this.radius + 0.65) this.hit = p.hurt(CHARGE.damage, this.x - this.vx, this.z - this.vz);
        if (this.t <= 0) this.rest(0.7, 1.4);
        break;
      case 'stun':
        this.drive(0, 0, 8, dt);
        if (this.t <= 0) this.rest(0.25, 0.8);
        break;
      case 'recover':
        this.drive(0, 0, 8, dt);
        if (this.t <= 0) this.state = 'walk';
        break;
    }
    if (this.state !== 'slam') this.arms = damp(this.arms, 0, 5, dt);
    this.stride += Math.hypot(this.vx, this.vz) * dt * 1.5;
  }

  private rest(time: number, cooldown: number): void {
    this.state = 'recover';
    this.t = time;
    this.cooldown = cooldown;
  }

  private burst(n: number, speed: number): void {
    const off = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU;
      this.world.shots.fire(this.x + Math.sin(a) * 1.6, 0.8, this.z + Math.cos(a) * 1.6, Math.sin(a) * speed, Math.cos(a) * speed, 12, this.tone, 0.3);
    }
  }

  protected override onWall(hit: boolean): void {
    if (hit && this.state === 'charge') this.stun(this.enraged ? 1.3 : 1.9);
  }

  protected stun(time: number): void {
    this.state = 'stun';
    this.t = time;
    this.vx = this.vz = 0;
    this.alert('stun');
  }

  protected pose(dt: number): void {
    const { legL, legR, armL, armR, torso } = this.model.parts;
    const s = Math.sin(this.stride) * 0.42 * clamp01(Math.hypot(this.vx, this.vz));
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    const up = Math.max(0, this.arms) * -2.5 + Math.min(0, this.arms) * -1.5;
    if (armL) armL.rotation.set(up - s * 0.6, 0, 0);
    if (armR) armR.rotation.set(up + s * 0.6, 0, 0);
    const lean = this.state === 'charge' ? 0.42 : this.state === 'aim' ? -0.16 : this.state === 'stun' ? 0.24 : 0;
    this.tilt = damp(this.tilt, lean, 9, dt);
    this.model.body.rotation.x = this.tilt;
    this.model.body.rotation.z = this.state === 'stun' ? Math.sin(this.age * 9) * 0.05 : 0;
    this.model.body.position.y = Math.abs(Math.sin(this.stride)) * 0.09;
    if (torso) torso.rotation.y = -s * 0.12;
    const hot = this.state === 'aim' || this.state === 'slam' ? 1.9 : this.state === 'stun' ? 0.35 : 1;
    this.model.mat.glow = damp(this.model.mat.glow, hot * (this.hp < this.maxHp * 0.5 ? 1.3 : 1), 8, dt);
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'aim') {
      d.markers.lane(this.x, this.z, this.dir, CHARGE.length, this.radius * 0.95, this.tone, 0.9, 1 - this.t / CHARGE.windup);
    }
    if (this.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = this.age * 4 + (i / 3) * TAU;
        d.glows.add(this.x + Math.sin(a) * 0.9, 3.5, this.z + Math.cos(a) * 0.9, 0.5, [1, 0.85, 0.2], 1.4);
      }
    }
  }
}
