import { angleDelta, clamp01, damp, easeOutCubic, headingOf, rand } from '../../game/math';
import type { World } from '../../game/World';
import type { Blast } from '../../systems/BombSystem';
import { Robot } from './Robot';

type State = 'advance' | 'windup' | 'recover';

const SHIELD_HALF_ARC = 1.12;
const SLAM = { radius: 2.7, damage: 22, windup: 0.82, reach: 1.5 };

/**
 * Robot Blindado: lento, enorme y con escudo frontal. Las bombas del suelo
 * que estallan delante apenas lo arañan; pegadas, por la espalda o en cadena,
 * lo destrozan.
 */
export class Tank extends Robot {
  protected override readonly heavy = true;
  protected override readonly pushable = 0.16;
  private state: State = 'advance';
  private t = 0;
  private cooldown = rand(0.8, 1.6);
  private shieldHit = 0;
  private slam = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'tank', x, z, elite, hpScale);
  }

  override blocks(b: Blast): boolean {
    if (b.kind === 'mega' || b.depth > 0 || b.host === this) return false;
    const a = headingOf(b.x - this.x, b.z - this.z);
    if (Math.abs(angleDelta(this.heading, a)) > SHIELD_HALF_ARC) return false;
    this.shieldHit = 1;
    return true;
  }

  protected think(dt: number): void {
    const dist = this.distToPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    switch (this.state) {
      case 'advance':
        this.chase(this.speed, 3, dt);
        // Gira despacio: rodearlo es la forma de llegar a su reactor trasero.
        this.face(dist < 5 ? this.toPlayer() : headingOf(this.steer.x, this.steer.z), 1.35, dt);
        if (dist < 3 && this.cooldown <= 0 && this.world.player.alive) {
          this.state = 'windup';
          this.t = SLAM.windup;
          const s = Math.sin(this.heading) * SLAM.reach;
          const c = Math.cos(this.heading) * SLAM.reach;
          this.world.hazards.add({
            x: this.x + s, z: this.z + c, radius: SLAM.radius, time: SLAM.windup,
            damage: SLAM.damage, color: this.tint, owner: this,
          });
          this.world.bus.emit('robot:alert', { robot: this, kind: 'windup' });
        }
        break;
      case 'windup':
        this.drive(0, 0, 10, dt);
        this.slam = easeOutCubic(1 - this.t / SLAM.windup);
        if (this.t <= 0) {
          this.state = 'recover';
          this.t = 1.15;
          this.slam = -0.6;
          this.world.bus.emit('robot:alert', { robot: this, kind: 'slam' });
        }
        break;
      case 'recover':
        this.drive(0, 0, 10, dt);
        this.slam = damp(this.slam, 0, 5, dt);
        if (this.t <= 0) {
          this.state = 'advance';
          this.cooldown = rand(1.1, 2);
        }
        break;
    }
  }

  protected pose(dt: number): void {
    const moving = clamp01(Math.hypot(this.vx, this.vz) / 1.2);
    const { torso, hull } = this.model.parts;
    if (torso) {
      torso.position.y = 0.72 + Math.max(0, this.slam) * 0.42 + Math.sin(this.age * 11) * 0.012 * moving;
      torso.rotation.x = this.slam > 0 ? -this.slam * 0.3 : -this.slam * 0.4;
    }
    if (hull) hull.position.y = Math.sin(this.age * 23) * 0.01 * moving;
    this.shieldHit = damp(this.shieldHit, 0, 5, dt);
    const shield = this.model.shield;
    if (shield) {
      shield.material.uniforms['uHit']!.value = this.shieldHit;
      shield.visible = this.spawnIn <= 0;
      // Se abre un poco al golpear: el momento de atacarlo de frente.
      const open = this.state === 'recover' ? 0.86 : 1;
      shield.scale.set(open + this.shieldHit * 0.05, 1, open + this.shieldHit * 0.05);
    }
    this.model.mat.glow = this.state === 'windup' ? 1.2 + this.slam : 1;
  }
}
