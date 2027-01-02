import { angleDelta, clamp, damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'move' | 'aim' | 'lock';

const AIM_TIME = 1.05;
const LOCK_TIME = 0.36;
const WARN = rgb(0xff3df0);
const HOT = rgb(0xff2040, 1.3);

/**
 * Francotirador: guarda distancia, sigue al jugador con un láser de aviso,
 * congela la línea de tiro un instante y dispara. Ese instante es la ventana
 * para esquivar.
 */
export class Sniper extends Robot {
  private state: State = 'move';
  private t = 0;
  private cooldown = rand(0.9, 1.8);
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private strafeT = 0;
  private stride = 0;
  private recoil = 0;
  private reach = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'sniper', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    const angle = this.toPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    this.recoil = damp(this.recoil, 0, 6, dt);

    if (this.state === 'move') {
      const sees = this.world.grid.raycast(this.x, this.z, p.x, p.z) === 1;
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = rand(1.2, 2.6);
        this.strafe = -this.strafe;
      }
      if (!sees || dist > 11.5) {
        this.chase(this.speed, 5, dt);
      } else {
        // Retrocede si se le acercan; si no, se desplaza de lado.
        const back = dist < 6 ? -1.35 : dist < 8 ? -0.35 : 0.25;
        const s = Math.sin(angle);
        const c = Math.cos(angle);
        const v = this.speed;
        this.drive((s * back + c * this.strafe * 0.7) * v, (c * back - s * this.strafe * 0.7) * v, 5, dt);
      }
      this.face(angle, 4.5, dt);
      if (sees && this.cooldown <= 0 && dist < 13 && p.alive && Math.abs(angleDelta(this.heading, angle)) < 0.4) {
        this.state = 'aim';
        this.t = AIM_TIME;
        this.world.bus.emit('robot:alert', { robot: this, kind: 'aim' });
      }
    } else if (this.state === 'aim') {
      this.drive(0, 0, 9, dt);
      // Persigue con un giro limitado: correr de lado lo descoloca.
      this.face(angle, 1.9, dt);
      if (this.t <= 0) {
        this.state = 'lock';
        this.t = LOCK_TIME;
        this.world.bus.emit('robot:alert', { robot: this, kind: 'lock' });
      }
    } else {
      this.drive(0, 0, 12, dt);
      if (this.t <= 0) {
        this.fire();
        this.state = 'move';
        this.cooldown = this.elite ? rand(1.1, 1.7) : rand(1.7, 2.7);
      }
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.6;
    if (this.state !== 'move') {
      const s = Math.sin(this.heading);
      const c = Math.cos(this.heading);
      this.reach = this.world.grid.raycast(this.x, this.z, this.x + s * 24, this.z + c * 24) * 24;
    }
  }

  private fire(): void {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    this.recoil = 1;
    this.world.shots.fire(this.x + s * 1.7, 1.25, this.z + c * 1.7, s * 18.5, c * 18.5, 15, WARN, 0.26);
    this.push(-s * 5, -c * 5);
    this.world.bus.emit('robot:alert', { robot: this, kind: 'shoot' });
  }

  protected pose(): void {
    const s = Math.sin(this.stride) * 0.5 * clamp(Math.hypot(this.vx, this.vz) / 2, 0, 1);
    const { legL, legR, torso } = this.model.parts;
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    if (torso) {
      torso.rotation.x = -this.recoil * 0.3 + (this.state === 'move' ? 0 : 0.06);
      torso.position.z = -this.recoil * 0.16;
      torso.position.y = 1.06 + Math.abs(Math.cos(this.stride)) * 0.05 - (this.state === 'move' ? 0 : 0.12);
    }
    const g = this.state === 'lock' ? 2.6 : this.state === 'aim' ? 1.2 + 0.8 * (1 - this.t / AIM_TIME) : 1;
    this.model.mat.glow = g;
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'move') return;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const ax = this.x + s * 1.6;
    const az = this.z + c * 1.6;
    const bx = this.x + s * this.reach;
    const bz = this.z + c * this.reach;
    if (this.state === 'aim') {
      const k = 1 - this.t / AIM_TIME;
      d.beams.line(Beam.Warning, ax, 1.2, az, bx, 0.9, bz, 0.05 + 0.05 * k, WARN, 0.4 + 0.5 * k);
    } else {
      const k = 1 - this.t / LOCK_TIME;
      d.beams.line(Beam.Laser, ax, 1.2, az, bx, 0.9, bz, 0.13 + 0.12 * k, HOT, 0.8 + 0.5 * Math.sin(this.age * 60));
      d.glows.add(ax, 1.25, az, 0.8 + k * 0.7, HOT, 1.4);
    }
  }
}
