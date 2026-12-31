import { chance, clamp01, damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'roam' | 'brace';

const BRACE = 0.5;
const MINES = 3;

/**
 * Araña minadora: trepa por las cajas, guarda las distancias y siembra minas
 * de proximidad por donde va a pasar el jugador.
 */
export class Spider extends Robot {
  protected override readonly climbs = true;
  protected override readonly pushable = 0.7;
  private state: State = 'roam';
  private t = 0;
  private cooldown = rand(0.6, 1.6);
  private side = chance(0.5) ? 1 : -1;
  private turn = rand(1.5, 3);
  private stride = rand(0, 6);
  /** Altura de lo que tiene debajo. */
  private lift = 0;
  private squat = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'spider', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const { mines, player: p, grid } = this.world;
    this.t -= dt;
    this.cooldown -= dt;
    this.turn -= dt;
    if (this.turn <= 0) {
      this.turn = rand(1.4, 3.2);
      this.side = -this.side;
    }
    if (this.state === 'roam') {
      this.hold(4.8, 8, this.side, 6, dt);
      this.face(this.toPlayer(), 5, dt);
      const max = this.elite ? MINES + 1 : MINES;
      if (this.cooldown <= 0 && p.alive && this.distToPlayer() < 10.5 && mines.countOf(this) < max) {
        this.state = 'brace';
        this.t = BRACE;
        this.alert('windup');
      }
    } else {
      this.drive(0, 0, 10, dt);
      this.face(this.toPlayer(), 6, dt);
      if (this.t <= 0) {
        this.spit();
        this.state = 'roam';
        this.cooldown = this.elite ? rand(1.2, 1.9) : rand(1.8, 2.9);
      }
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 4.2;
    this.lift = damp(this.lift, grid.topAt(this.x, this.z), 11, dt);
    this.midY = this.height * 0.6 + this.lift;
  }

  /** Lanza la mina delante del jugador si corre, o a sus pies si está quieto. */
  private spit(): void {
    const { player: p, mines } = this.world;
    const v = Math.hypot(p.vx, p.vz);
    const a = v > 1.5 ? Math.atan2(p.vx, p.vz) + rand(-0.5, 0.5) : rand(0, 6.28);
    const d = v > 1.5 ? rand(2.2, 3.6) : rand(0.5, 1.3);
    const from = { x: this.x + Math.sin(this.heading) * 0.3, y: this.midY + 0.5, z: this.z + Math.cos(this.heading) * 0.3 };
    if (mines.toss(this, from, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d)) this.alert('lay');
  }

  protected override onRecall(): void {
    this.state = 'roam';
    this.lift = 0;
  }

  protected pose(dt: number): void {
    const run = clamp01(Math.hypot(this.vx, this.vz) / 1.6);
    this.squat = damp(this.squat, this.state === 'brace' ? 1 : 0, 12, dt);
    const { legA, legB } = this.model.parts;
    const s = Math.sin(this.stride);
    const c = Math.cos(this.stride);
    // Dos trípodes alternos: mientras uno apoya, el otro avanza en el aire.
    if (legA) {
      legA.rotation.y = s * 0.2 * run;
      legA.position.y = this.lift + Math.max(0, c) * 0.13 * run;
    }
    if (legB) {
      legB.rotation.y = -s * 0.2 * run;
      legB.position.y = this.lift + Math.max(0, -c) * 0.13 * run;
    }
    const b = this.model.body;
    b.position.y = this.lift + Math.sin(this.age * 3) * 0.02 - this.squat * 0.16 + Math.abs(s) * 0.03 * run;
    b.rotation.x = -this.squat * 0.32;
    this.model.mat.glow = 1 + this.squat * 1.7;
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'brace') return;
    const k = 1 - this.t / BRACE;
    d.glows.add(this.x, this.midY + 0.35, this.z, 0.5 + k * 0.7, this.tint, 0.7 + k);
  }
}
