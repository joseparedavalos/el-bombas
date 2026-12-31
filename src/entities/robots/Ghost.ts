import { chance, clamp01, damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'stalk' | 'windup' | 'slash' | 'fade';

const SLASH = { radius: 1.75, reach: 1.15, damage: 17, windup: 0.56 };

/**
 * Espectro: se acerca camuflado y la mira no lo fija. Se delata al atacar
 * (corte anunciado en el suelo) y cuando lo alcanza cualquier explosión.
 */
export class Ghost extends Robot {
  private state: State = 'stalk';
  private t = 0;
  /** Segundos que seguirá visible. */
  private seen = 0;
  private veil = 0;
  private side = chance(0.5) ? 1 : -1;
  private turn = rand(1, 2);
  private swing = 0;
  private cooldown = rand(0.2, 0.9);

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'ghost', x, z, elite, hpScale);
  }

  override get hidden(): boolean {
    return this.veil > 0.55;
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    this.t -= dt;
    this.seen -= dt;
    this.cooldown -= dt;
    // Tocarlo o encajar daño le estropea el camuflaje.
    if (this.flash > 0.5) this.reveal(2.1);
    const cloaked = this.seen <= 0 && this.state === 'stalk';
    if (cloaked && this.veil < 0.05) this.alert('cloak');
    this.veil = damp(this.veil, cloaked ? 1 : 0, cloaked ? 3.5 : 14, dt);

    switch (this.state) {
      case 'stalk': {
        this.turn -= dt;
        if (this.turn <= 0) {
          this.turn = rand(0.8, 2);
          this.side = -this.side;
        }
        if (dist > 5.5 || !this.sees()) this.chase(this.speed, 6, dt);
        else {
          // Entra en espiral para aparecer por un costado, no de frente.
          const a = this.toPlayer() + this.side * 0.75;
          this.drive(Math.sin(a) * this.speed, Math.cos(a) * this.speed, 6, dt);
        }
        this.face(this.toPlayer(), 8, dt);
        if (dist < 2.3 && this.cooldown <= 0 && p.alive) {
          this.state = 'windup';
          this.t = SLASH.windup;
          this.reveal(SLASH.windup + 1.9);
          this.heading = this.toPlayer();
          this.world.hazards.add({
            x: this.x + Math.sin(this.heading) * SLASH.reach, z: this.z + Math.cos(this.heading) * SLASH.reach,
            radius: SLASH.radius, time: SLASH.windup, damage: SLASH.damage, color: this.tint, owner: this, quiet: true,
          });
          this.alert('reveal');
        }
        break;
      }
      case 'windup':
        this.drive(0, 0, 14, dt);
        if (this.t <= 0) {
          this.state = 'slash';
          this.t = 0.5;
          this.swing = 1;
          this.alert('slash');
        }
        break;
      case 'slash':
        this.drive(0, 0, 10, dt);
        if (this.t <= 0) {
          this.state = 'fade';
          this.t = 1.1;
        }
        break;
      case 'fade': {
        // Se retira a la vista de todos: es el momento de castigarlo.
        const a = this.toPlayer() + Math.PI + this.side * 0.5;
        this.drive(Math.sin(a) * this.speed * 0.9, Math.cos(a) * this.speed * 0.9, 6, dt);
        this.face(this.toPlayer(), 5, dt);
        if (this.t <= 0) {
          this.state = 'stalk';
          this.cooldown = this.elite ? 0.5 : rand(0.8, 1.6);
        }
        break;
      }
    }
  }

  private reveal(seconds: number): void {
    this.seen = Math.max(this.seen, seconds);
  }

  protected override onRecall(): void {
    this.state = 'stalk';
    this.cooldown = 0.8;
  }

  protected pose(dt: number): void {
    this.swing = damp(this.swing, 0, 7, dt);
    const raise = this.state === 'windup' ? clamp01(1 - this.t / SLASH.windup) : 0;
    const { armL, armR } = this.model.parts;
    const sweep = -raise * 1.25 + this.swing * 2.1;
    if (armL) armL.rotation.set(-0.15 - raise * 0.7, sweep, 0, 'YXZ');
    if (armR) armR.rotation.set(-0.15 - raise * 0.7, -sweep, 0, 'YXZ');
    const b = this.model.body;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    b.position.y = 0.1 + Math.sin(this.age * 2.4) * 0.06 + raise * 0.12;
    b.rotation.x = 0.12 + (this.vx * s + this.vz * c) * 0.045 + this.swing * 0.25;
    b.rotation.z = -(this.vx * c - this.vz * s) * 0.05;
    const m = this.model.mat;
    m.opacity = this.spawnIn > 0 ? 1 : 1 - this.veil * 0.86;
    m.glow = raise > 0 ? 1.2 + raise * 1.6 : 1 - this.veil * 0.55;
  }

  override drawExtra(d: DrawList): void {
    if (this.veil < 0.5) return;
    // Lo poco que lo delata: un temblor de luz y las huellas.
    const k = 0.5 + 0.5 * Math.sin(this.age * 5.3) * Math.sin(this.age * 1.9);
    d.glows.add(this.x, 1.35, this.z, 0.32, this.tint, 0.22 + 0.3 * k);
    d.glows.add(this.x, 0.1, this.z, 0.7, this.tint, 0.1 + 0.08 * k);
  }
}
