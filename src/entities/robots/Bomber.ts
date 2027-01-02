import { chance, clamp01, damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

const LOAD = 0.62;

/**
 * Demoledor: juega con las mismas reglas que El Bombas. Lanza cargas con su
 * anillo a la vista; una bomba bien puesta las hace saltar antes de tiempo,
 * con él al lado. Al morir suelta la última.
 */
export class Bomber extends Robot {
  protected override readonly pushable = 0.6;
  private state: 'roam' | 'load' = 'roam';
  private t = 0;
  private cooldown = rand(0.7, 1.7);
  private side = chance(0.5) ? 1 : -1;
  private turn = rand(1.6, 3.2);
  private stride = rand(0, 6);
  private arm = 0;
  private throwing = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'bomber', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.t -= dt;
    this.cooldown -= dt;
    this.turn -= dt;
    this.throwing = Math.max(0, this.throwing - dt * 2.6);
    if (this.turn <= 0) {
      this.turn = rand(1.6, 3.4);
      this.side = -this.side;
    }
    this.face(this.toPlayer(), 6, dt);
    if (this.state === 'roam') {
      this.hold(4.6, 7.6, this.side, 5, dt);
      if (this.cooldown <= 0 && p.alive && this.distToPlayer() < 10) {
        this.state = 'load';
        this.t = LOAD;
        this.alert('windup');
      }
    } else {
      this.drive(0, 0, 9, dt);
      if (this.t <= 0) {
        this.state = 'roam';
        this.cooldown = this.elite ? rand(1.7, 2.5) : rand(2.3, 3.5);
        this.throwing = 1;
        this.volley();
      }
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.7;
  }

  /** Adonde va el jugador, no adonde está. Un élite cubre además los lados. */
  private volley(): void {
    const { player: p, mines } = this.world;
    const from = { x: this.x + Math.sin(this.heading) * 0.5, y: this.height + 0.35, z: this.z + Math.cos(this.heading) * 0.5 };
    const x = p.x + p.vx * 0.5;
    const z = p.z + p.vz * 0.5;
    const spread = this.elite ? [-2.4, 0, 2.4] : [0];
    let sent = false;
    for (const o of spread) {
      const a = this.heading + Math.PI / 2;
      sent = mines.toss('charge', this, from, x + Math.sin(a) * o + rand(-0.5, 0.5), z + Math.cos(a) * o + rand(-0.5, 0.5)) || sent;
    }
    if (sent) this.alert('mortar');
  }

  protected override onDeath(): void {
    this.world.mines.toss('charge', this, { x: this.x, y: 1.2, z: this.z }, this.x, this.z);
  }

  protected override onRecall(): void {
    this.state = 'roam';
    this.cooldown = 1;
  }

  protected pose(dt: number): void {
    const { legL, legR, torso, armR, front } = this.model.parts;
    const run = clamp01(Math.hypot(this.vx, this.vz) / 2);
    const s = Math.sin(this.stride) * 0.55 * run;
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    const up = this.state === 'load' ? clamp01((1 - this.t / LOAD) * 1.6) : 0;
    this.arm = damp(this.arm, up, 14, dt);
    // Lleva la carga al hombro, la echa atrás y la suelta de un golpe.
    const swing = -2.1 - this.arm * 0.75 + Math.sin(this.throwing * Math.PI) * 1.9;
    if (armR) armR.rotation.x = swing;
    if (front) {
      front.visible = this.throwing < 0.05;
      front.scale.setScalar(1 + this.arm * 0.18 + (this.arm > 0.4 ? Math.sin(this.age * 40) * 0.04 : 0));
    }
    if (torso) torso.rotation.x = -this.arm * 0.22 + Math.sin(this.throwing * Math.PI) * 0.3;
    this.model.body.position.y = Math.abs(Math.cos(this.stride)) * 0.05 * run;
    this.model.mat.glow = 1 + this.arm * 1.3;
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'load') return;
    const k = 1 - this.t / LOAD;
    d.glows.add(this.x, this.height + 0.5, this.z, 0.6 + k * 0.8, this.tint, 0.7 + k);
  }
}
