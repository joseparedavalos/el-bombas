import { BLASTS, BOMB } from '../../game/config';
import { rand } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

const FUSE = 1.05;
const RED = rgb(0xff2418);

/** Kamikaze: corre hacia el jugador y estalla. Si muere, estalla igual… contra los suyos. */
export class Kamikaze extends Robot {
  private fuse = -1;
  private tick = 0;
  private stride = rand(0, 6);
  private readonly wobble = rand(0, 6);

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'kamikaze', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const dist = this.distToPlayer();
    const armed = this.fuse >= 0;
    this.chase(this.speed * (armed ? 1.2 : 1), 6, dt);
    const speed = Math.hypot(this.vx, this.vz);
    if (speed > 0.4) this.face(Math.atan2(this.vx, this.vz) + Math.sin(this.age * 7 + this.wobble) * 0.16, 10, dt);
    this.stride += speed * dt * 3.4;

    if (!armed) {
      if (dist < 3.4 && this.world.player.alive) {
        this.fuse = FUSE;
        this.tick = 0;
        this.world.bus.emit('robot:alert', { robot: this, kind: 'arm' });
      }
      return;
    }
    this.fuse -= dt;
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.05 + 0.13 * (this.fuse / FUSE);
      this.world.bus.emit('robot:alert', { robot: this, kind: 'tick' });
    }
    if (this.fuse <= 0 || dist < this.radius + 0.5) this.kill(0, this.world.bombs.newChain());
  }

  protected override onDeath(depth: number, chain: number): void {
    const b = BLASTS.kamikaze;
    this.world.bombs.schedule(depth === 0 && this.fuse >= 0 && this.hp > 0 ? 0 : BOMB.chainDelay, {
      kind: 'kamikaze',
      x: this.x, y: 0.7, z: this.z,
      radius: b.radius * (this.elite ? 1.25 : 1),
      damage: b.damage,
      depth: this.hp > 0 ? 0 : depth + 1,
      chain,
      host: null, hostDamage: 0, stacked: 1,
      playerDamage: b.playerDamage,
    });
  }

  protected pose(): void {
    const s = Math.sin(this.stride) * 0.75;
    const { legL, legR } = this.model.parts;
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    this.model.body.position.y = Math.abs(Math.cos(this.stride)) * 0.08;
    this.model.body.rotation.set(0.14, 0, Math.sin(this.stride) * 0.1);
    if (this.fuse >= 0) {
      const blink = Math.sin((1 - this.fuse / FUSE) * (1 - this.fuse / FUSE) * 60) > 0;
      this.model.mat.glow = blink ? 2.6 : 0.6;
      if (blink) this.model.mat.flash = Math.max(this.model.mat.flash, 0.28);
      const swell = 1 + 0.16 * (1 - this.fuse / FUSE);
      this.model.body.scale.setScalar(swell);
    } else {
      this.model.mat.glow = 0.85 + 0.25 * Math.sin(this.age * 9);
      this.model.body.scale.setScalar(1);
    }
  }

  override drawExtra(d: DrawList): void {
    if (this.fuse >= 0) {
      d.markers.ring(Mark.Danger, this.x, this.z, BLASTS.kamikaze.radius * (this.elite ? 1.25 : 1), RED, 0.9, 1 - this.fuse / FUSE);
      d.glows.add(this.x, 0.8, this.z, 1.2, RED, 0.5 * this.model.mat.glow);
    }
  }
}
