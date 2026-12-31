import { chance, clamp01, damp, rand } from '../../game/math';
import { Mask } from '../../game/MapGrid';
import type { World } from '../../game/World';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'stalk' | 'crouch' | 'leap' | 'recover';

const DAMAGE = 13;
const CROUCH = 0.48;
/** Los últimos instantes del aviso la dirección ya no cambia: es la ventana para apartarse. */
const COMMIT = 0.24;
const LEAP_SPEED = 14.5;
const LEAP_MAX = 5.6;

/**
 * Cibersabueso: caza en manada. Rodea al jugador, se agazapa marcando el
 * salto en el suelo y se lanza. Ni las cajas ni los canales lo detienen.
 */
export class Hound extends Robot {
  private state: State = 'stalk';
  private t = 0;
  private cooldown = rand(0.7, 1.9);
  private side = chance(0.5) ? 1 : -1;
  private stride = rand(0, 6);
  private reach = LEAP_MAX;
  private hop = 0;
  private hit = false;
  private low = 0;
  private stretch = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'hound', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.t -= dt;
    this.cooldown -= dt;
    switch (this.state) {
      case 'stalk': {
        const ready = this.hold(3.6, 5.2, this.side, 6.5, dt);
        const v = Math.hypot(this.vx, this.vz);
        this.face(ready || v < 0.5 ? this.toPlayer() : Math.atan2(this.vx, this.vz), 9, dt);
        if (ready && this.cooldown <= 0 && p.alive && this.distToPlayer() < LEAP_MAX) this.prepare();
        break;
      }
      case 'crouch':
        this.drive(0, 0, 12, dt);
        if (this.t > COMMIT) {
          this.face(this.toPlayer(), 8, dt);
          this.reach = this.landing();
        }
        if (this.t > 0) break;
        if (this.reach === 0) {
          // Al otro lado no hay suelo: se lo piensa mejor.
          this.state = 'stalk';
          this.cooldown = rand(0.5, 1);
          break;
        }
        this.state = 'leap';
        this.t = this.reach / LEAP_SPEED;
        this.hit = false;
        this.airborne = true;
        this.alert('leap');
        break;
      case 'leap': {
        this.vx = Math.sin(this.heading) * LEAP_SPEED;
        this.vz = Math.cos(this.heading) * LEAP_SPEED;
        const k = clamp01(1 - this.t / (this.reach / LEAP_SPEED));
        this.hop = Math.sin(k * Math.PI) * 0.95;
        if (!this.hit && this.distToPlayer() < this.radius + 0.5) this.hit = p.hurt(DAMAGE, this.x, this.z);
        if (this.t > 0) break;
        this.airborne = false;
        this.hop = 0;
        this.state = 'recover';
        this.t = 0.62;
        break;
      }
      case 'recover':
        this.drive(0, 0, 6, dt);
        if (this.t > 0) break;
        this.state = 'stalk';
        this.side = -this.side;
        this.cooldown = this.elite ? rand(0.7, 1.4) : rand(1.2, 2.5);
        break;
    }
    this.midY = this.height * 0.55 + this.hop;
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.3;
  }

  /** Salta solo si nadie más de la manada está a punto de hacerlo. */
  private prepare(): void {
    if (this.world.robots.list.some((r) => r instanceof Hound && r !== this && r.state === 'crouch')) {
      this.cooldown = rand(0.18, 0.4);
      return;
    }
    this.state = 'crouch';
    this.t = CROUCH;
    this.reach = this.landing();
    this.alert('crouch');
  }

  /** Longitud del salto: un poco más allá del jugador, siempre que haya dónde caer. */
  private landing(): number {
    const { grid } = this.world;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const want = Math.min(LEAP_MAX, this.distToPlayer() + 1.3);
    const wall = grid.raycast(this.x, this.z, this.x + s * want, this.z + c * want, Mask.Leap) * want;
    for (let d = Math.min(want, wall - 0.5); d > 1.6; d -= 0.3) {
      if (grid.raycast(this.x + s * d, this.z + c * d, this.x + s * (d + 0.4), this.z + c * (d + 0.4), Mask.Walk) === 1
        && !grid.hollow(this.x + s * d, this.z + c * d)) return d;
    }
    return 0;
  }

  protected override onRecall(): void {
    this.state = 'stalk';
    this.airborne = false;
    this.hop = 0;
    this.cooldown = 1;
  }

  protected pose(dt: number): void {
    const run = clamp01(Math.hypot(this.vx, this.vz) / 3);
    this.low = damp(this.low, this.state === 'crouch' ? 1 : this.state === 'recover' ? 0.5 : 0, 14, dt);
    this.stretch = damp(this.stretch, this.state === 'leap' ? 1 : 0, 18, dt);
    const { front, rear, tail } = this.model.parts;
    const beat = Math.sin(this.stride);
    if (front) front.rotation.x = beat * 0.75 * run * (1 - this.stretch) - this.stretch * 1.15 + this.low * 0.45;
    if (rear) rear.rotation.x = -Math.sin(this.stride + 0.9) * 0.75 * run * (1 - this.stretch) + this.stretch * 1.1 - this.low * 0.55;
    if (tail) tail.rotation.set(-0.3 + this.low * 0.5, Math.sin(this.age * 5) * 0.35, 0);
    const b = this.model.body;
    b.position.y = this.hop - this.low * 0.17 + Math.abs(Math.cos(this.stride)) * 0.05 * run;
    b.rotation.x = -beat * 0.09 * run + this.low * 0.1 - this.stretch * 0.12;
    const shake = this.state === 'crouch' ? Math.sin(this.age * 80) * 0.018 : 0;
    b.position.x = shake;
    this.model.mat.glow = this.state === 'crouch' ? 1.2 + this.low * 1.3 : this.state === 'leap' ? 1.9 : 1;
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'crouch' || this.reach === 0) return;
    const k = 1 - this.t / CROUCH;
    d.markers.lane(this.x, this.z, this.heading, this.reach + 0.4, 0.5, this.tint, 0.35 + 0.6 * k, k);
  }
}
