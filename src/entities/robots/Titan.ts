import { clamp01, damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Colossus } from './Colossus';

const RADIUS = 3.4;
/** Lo que aguanta su cúpula y lo que tarda en rehacerla. */
const CHARGE = 330;
const DOWN = 8;
/** Meteoros de cada llamada. */
const SHOWER = 5;

/**
 * TITÁN: un Coloso de la estación, con cúpula propia y línea directa con el
 * cielo. Romperle la cúpula, o hacer que se estampe contra algo, lo deja
 * aturdido y al descubierto.
 */
export class Titan extends Colossus {
  protected override readonly tone = rgb(0x3fb4ff);
  private charge = CHARGE;
  private down = 0;
  private open = 0;
  private ripple = 0;
  private rain = 5;

  constructor(world: World, x: number, z: number, hpScale: number) {
    super(world, x, z, hpScale, 'titan');
    this.dome = RADIUS;
  }

  override absorb(amount: number): void {
    if (this.dome === 0) return;
    this.charge -= amount;
    this.ripple = 1;
    if (this.charge > 0) this.world.bus.emit('dome:hit', { robot: this });
    else {
      this.shatter();
      this.stun(2.2);
    }
  }

  private shatter(): void {
    this.dome = 0;
    this.down = DOWN;
    this.alert('shatter');
  }

  protected override think(dt: number): void {
    super.think(dt);
    if (this.dome > 0 && this.state === 'stun') this.shatter();
    if (this.dome === 0 && this.state !== 'stun') {
      this.down -= dt;
      if (this.down <= 0) {
        this.dome = RADIUS;
        this.charge = CHARGE;
        this.alert('dome');
      }
    }
    this.rain -= dt;
    if (this.rain > 0 || this.state !== 'walk' || !this.world.player.alive) return;
    this.rain = this.enraged ? rand(6, 8) : rand(9, 12);
    this.shower();
  }

  /** Pide una lluvia de meteoros sobre el jugador: el primero, donde está; el resto, alrededor. */
  private shower(): void {
    const { player: p, storm } = this.world;
    this.alert('roar');
    const n = this.enraged ? SHOWER + 2 : SHOWER;
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28);
      const r = i === 0 ? 0 : rand(2, 5.5);
      storm.drop('meteoros', p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 1.5 + i * 0.24);
    }
  }

  protected override pose(dt: number): void {
    super.pose(dt);
    this.open = damp(this.open, this.dome > 0 ? 1 : 0, this.dome > 0 ? 3.5 : 14, dt);
    this.ripple = damp(this.ripple, 0, 4, dt);
  }

  override drawExtra(d: DrawList): void {
    super.drawExtra(d);
    if (this.dome === 0) {
      const k = clamp01(1 - this.down / DOWN);
      if (k > 0.75) d.markers.ring(Mark.Range, this.x, this.z, RADIUS, this.tint, 0.5 + 0.3 * Math.sin(this.age * 20));
      return;
    }
    const weak = this.charge < CHARGE * 0.5 ? 0.8 + 0.2 * Math.sin(this.age * 38) : 1;
    d.domes.add(this.x, 0.02, this.z, RADIUS * (0.7 + 0.3 * this.open), this.tint, (0.55 + this.ripple * 0.7) * this.open * weak, 0.16 + this.ripple * 0.4, this.age * 0.04);
    d.markers.ring(Mark.Range, this.x, this.z, RADIUS, this.tint, (0.8 + this.ripple * 0.5) * this.open * weak);
  }
}
