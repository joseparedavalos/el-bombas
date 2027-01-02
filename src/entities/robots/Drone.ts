import { damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'seek' | 'windup' | 'lunge' | 'recover';

const DAMAGE = 10;

/** Drone Explorador: rápido y frágil. Rodea al jugador y embiste en picado. */
export class Drone extends Robot {
  protected override readonly flying = true;
  private state: State = 'seek';
  private t = 0;
  private cooldown = rand(0.5, 1.4);
  private readonly orbit = rand(-1, 1);
  private readonly phase = rand(0, 6);
  private dirX = 0;
  private dirZ = 0;
  private lift = 1.12;
  private pitch = 0;
  private roll = 0;
  private hit = false;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'drone', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    switch (this.state) {
      case 'seek': {
        // Se acerca en espiral: cada drone toma un lado para no formar fila india.
        const a = this.toPlayer();
        const spread = this.orbit * Math.min(1.15, 3.2 / Math.max(dist, 1));
        const s = this.speed * (dist > 7 ? 1.2 : 1);
        this.drive(Math.sin(a + spread) * s, Math.cos(a + spread) * s, 4.5, dt);
        this.face(a, 7, dt);
        if (dist < 2.7 && this.cooldown <= 0 && p.alive) {
          this.state = 'windup';
          this.t = 0.36;
          this.world.bus.emit('robot:alert', { robot: this, kind: 'windup' });
        }
        break;
      }
      case 'windup':
        this.drive(-this.dirX, -this.dirZ, 8, dt);
        this.face(this.toPlayer(), 9, dt);
        this.dirX = Math.sin(this.heading);
        this.dirZ = Math.cos(this.heading);
        if (this.t <= 0) {
          this.state = 'lunge';
          this.t = 0.3;
          this.hit = false;
        }
        break;
      case 'lunge':
        this.vx = this.dirX * 12.5;
        this.vz = this.dirZ * 12.5;
        if (!this.hit && dist < this.radius + 0.5) this.hit = p.hurt(DAMAGE, this.x, this.z);
        if (this.t <= 0) {
          this.state = 'recover';
          this.t = 0.75;
        }
        break;
      case 'recover':
        this.drive(this.dirX * 1.4, this.dirZ * 1.4, 5, dt);
        if (this.t <= 0) {
          this.state = 'seek';
          this.cooldown = rand(0.7, 1.7);
        }
        break;
    }
    // Sube para librar cajas y generadores.
    const over = this.world.grid.solidAt(this.x + this.vx * 0.16, this.z + this.vz * 0.16) !== 0;
    this.lift = damp(this.lift, over ? 1.95 : this.state === 'lunge' ? 0.85 : 1.12, 8, dt);
    this.midY = this.lift;
  }

  protected pose(dt: number): void {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const fwd = this.vx * s + this.vz * c;
    const side = this.vx * c - this.vz * s;
    this.pitch = damp(this.pitch, this.state === 'windup' ? -0.55 : fwd * 0.055, 10, dt);
    this.roll = damp(this.roll, -side * 0.07, 10, dt);
    const shake = this.state === 'windup' ? Math.sin(this.age * 70) * 0.04 : 0;
    const b = this.model.body;
    b.position.set(shake, this.lift + Math.sin(this.age * 4 + this.phase) * 0.07, 0);
    b.rotation.set(this.pitch, 0, this.roll);
    this.model.mat.glow = this.state === 'windup' ? 1.9 : this.state === 'lunge' ? 1.6 : 1;
  }

  override drawExtra(d: DrawList): void {
    d.glows.add(this.x, 0.2, this.z, 0.9, this.tint, 0.28);
  }
}
