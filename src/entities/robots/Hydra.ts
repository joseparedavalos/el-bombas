import { dampAngle, damp, headingOf, rand, TAU } from '../../game/math';
import type { World } from '../../game/World';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Boss } from './Boss';

type State = 'move' | 'mortar' | 'charge' | 'radial' | 'stomp';

const TOXIC = rgb(0x3dffa0);
const SHELL = { time: 1.2, radius: 1.75, damage: 18 };

/** HIDRA: artillería. Salvas de mortero sobre el jugador y anillos de proyectiles. */
export class Hydra extends Boss {
  private state: State = 'move';
  private t = 0;
  private cooldown = 1.6;
  private volleys = 0;
  private turret = 0;
  private nextAttack: 'mortar' | 'radial' = 'mortar';
  private kick = 0;
  private stride = 0;
  private ringOffset = 0;
  private reinforce = 10;

  constructor(world: World, x: number, z: number, hpScale: number) {
    super(world, 'hydra', x, z, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    const rage = this.enraged;
    this.t -= dt;
    this.cooldown -= dt;
    this.reinforce -= dt;
    this.kick = damp(this.kick, 0, 8, dt);
    this.turret = dampAngle(this.turret, this.toPlayer(), 5, dt);

    if (this.state === 'move') {
      const a = this.toPlayer();
      if (dist > 8.5) this.chase(this.speed * (rage ? 1.4 : 1), 3, dt);
      else {
        const back = dist < 5 ? -0.9 : 0;
        const s = Math.sin(a);
        const c = Math.cos(a);
        this.drive((s * back + c * 0.7) * this.speed, (c * back - s * 0.7) * this.speed, 3, dt);
      }
      this.face(headingOf(this.vx, this.vz), 1.2, dt);
      if (this.reinforce <= 0) {
        this.reinforce = rage ? 10 : 15;
        this.summon('kamikaze', rage ? 3 : 2);
      }
      if (this.cooldown <= 0 && p.alive) {
        if (dist < 3.6) {
          this.state = 'stomp';
          this.t = 0.8;
          this.world.hazards.add({ x: this.x, z: this.z, radius: 3.5, time: 0.8, damage: 22, color: TOXIC, owner: this });
          this.world.bus.emit('robot:alert', { robot: this, kind: 'windup' });
        } else if (this.nextAttack === 'mortar') {
          this.state = 'mortar';
          this.t = 0.25;
          this.volleys = rage ? 4 : 3;
          this.nextAttack = 'radial';
        } else {
          this.state = 'charge';
          this.t = 0.75;
          this.nextAttack = 'mortar';
          this.world.bus.emit('robot:alert', { robot: this, kind: 'charge' });
        }
      }
    } else {
      this.drive(0, 0, 8, dt);
    }

    if (this.state === 'mortar' && this.t <= 0) {
      this.volley(rage ? 4 : 3);
      this.t = rage ? 0.62 : 0.8;
      if (--this.volleys <= 0) this.finish(rage ? 1.3 : 2);
    } else if (this.state === 'charge' && this.t <= 0) {
      this.state = 'radial';
      this.volleys = rage ? 4 : 3;
      this.t = 0;
      this.ringOffset = rand(0, TAU);
    } else if (this.state === 'radial' && this.t <= 0) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = this.ringOffset + (i / n) * TAU;
        this.world.shots.fire(this.x + Math.sin(a) * 1.7, 0.9, this.z + Math.cos(a) * 1.7, Math.sin(a) * 6.6, Math.cos(a) * 6.6, 12, TOXIC, 0.3);
      }
      this.ringOffset += TAU / n / 2;
      this.kick = 0.5;
      this.world.bus.emit('robot:alert', { robot: this, kind: 'burst' });
      this.t = 0.48;
      if (--this.volleys <= 0) this.finish(rage ? 1.2 : 1.9);
    } else if (this.state === 'stomp' && this.t <= 0) {
      this.world.bus.emit('robot:alert', { robot: this, kind: 'slam' });
      this.finish(0.9);
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.4;
  }

  /** Una al jugador, otra adonde se dirige y el resto alrededor para cerrarle salidas. */
  private volley(n: number): void {
    const p = this.world.player;
    this.kick = 1;
    this.world.bus.emit('robot:alert', { robot: this, kind: 'mortar' });
    for (let i = 0; i < n; i++) {
      let x = p.x;
      let z = p.z;
      if (i === 1) {
        x += p.vx * SHELL.time * 0.75;
        z += p.vz * SHELL.time * 0.75;
      } else if (i > 1) {
        const a = rand(0, TAU);
        const r = rand(2.2, 4.2);
        x += Math.sin(a) * r;
        z += Math.cos(a) * r;
      }
      const s = Math.sin(this.turret);
      const c = Math.cos(this.turret);
      this.world.hazards.add({
        x, z, radius: SHELL.radius, time: SHELL.time + i * 0.1, damage: SHELL.damage, color: TOXIC, owner: this,
        shell: { x: this.x + s * 0.9 + c * (i - 1) * 0.5, y: 3, z: this.z + c * 0.9 - s * (i - 1) * 0.5 },
      });
    }
  }

  private finish(cooldown: number): void {
    this.state = 'move';
    this.cooldown = cooldown;
  }

  protected pose(): void {
    const { turret, hull } = this.model.parts;
    if (turret) {
      turret.rotation.y = this.turret - this.heading;
      turret.position.y = 1.4 - this.kick * 0.22 + (this.state === 'stomp' ? 0.35 * (1 - this.t / 0.8) : 0);
    }
    if (hull) hull.position.y = 1.1 - this.kick * 0.12 + Math.sin(this.age * 2.2) * 0.03;
    for (let i = 0; i < 4; i++) {
      const leg = this.model.parts[`leg${i as 0 | 1 | 2 | 3}`];
      if (leg) leg.rotation.x = Math.sin(this.stride + (i % 2) * Math.PI) * 0.14;
    }
    this.model.mat.glow = this.state === 'charge' ? 1 + 1.4 * (1 - this.t / 0.75) : this.hp < this.maxHp * 0.5 ? 1.3 : 1;
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'charge') d.glows.add(this.x, 1.4, this.z, 3.2 * (1 - this.t / 0.75), TOXIC, 1);
  }
}
