import { chance, clamp01, damp, distToSegment, rand } from '../../game/math';
import { Mask } from '../../game/MapGrid';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import { mixRgb, rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'idle' | 'warn' | 'sweep' | 'vent';

const RANGE = 9.2;
const WARN = 1.05;
const SWEEP = 2.9;
/** Radianes por segundo: se le gana corriendo en círculo o con un dash. */
const TURN = 0.95;
const DAMAGE = 13;
/** Altura del rayo: las cajas y los barriles lo tapan. */
const BEAM_Y = 0.95;
const WHITE = rgb(0xffffff, 1.2);

/**
 * Centinela: torreta fija que barre la zona con un rayo giratorio. Enseña
 * primero por dónde empezará y hacia qué lado va a girar.
 */
export class Turret extends Robot {
  protected override readonly pushable = 0;
  private state: State = 'idle';
  private t = rand(0.5, 1.1);
  private spin = 1;
  private beam = 0;
  private reach = RANGE;
  private heat = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'turret', x, z, elite, hpScale);
  }

  override get weight(): number {
    return 40;
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.t -= dt;
    this.vx = this.vz = 0;
    switch (this.state) {
      case 'idle':
        this.beam = this.toPlayer();
        if (this.t <= 0 && p.alive && this.distToPlayer() < RANGE + 1.5) {
          this.spin = chance(0.5) ? 1 : -1;
          this.beam = this.toPlayer() - this.spin * 0.8;
          this.state = 'warn';
          this.t = WARN;
          this.alert('lock');
        }
        break;
      case 'warn':
        if (this.t <= 0) {
          this.state = 'sweep';
          this.t = SWEEP;
          this.alert('beam');
        }
        break;
      case 'sweep': {
        this.beam += this.spin * TURN * (this.elite ? 1.35 : 1) * dt;
        const { x, z } = this.tip();
        if (p.alive && distToSegment(p.x, p.z, this.x, this.z, x, z) < 0.42) p.hurt(DAMAGE, this.x, this.z);
        if (this.t <= 0) {
          this.state = 'vent';
          this.t = 1.5;
        }
        break;
      }
      case 'vent':
        if (this.t <= 0) {
          this.state = 'idle';
          this.t = rand(0.4, 1);
        }
        break;
    }
    const s = Math.sin(this.beam);
    const c = Math.cos(this.beam);
    this.reach = this.world.grid.raycast(this.x, this.z, this.x + s * RANGE, this.z + c * RANGE, Mask.Sight, BEAM_Y) * RANGE;
    this.face(this.beam, 9, dt);
  }

  private tip(): { x: number; z: number } {
    return { x: this.x + Math.sin(this.beam) * this.reach, z: this.z + Math.cos(this.beam) * this.reach };
  }

  protected override onRecall(): void {
    this.state = 'idle';
    this.t = 0.8;
  }

  protected pose(dt: number): void {
    this.heat = damp(this.heat, this.state === 'sweep' ? 1 : this.state === 'warn' ? 0.55 : 0, 6, dt);
    const { hull, turret } = this.model.parts;
    // La base no gira: solo la cabeza sigue al rayo.
    if (hull) hull.rotation.y = -this.heading;
    if (turret) turret.position.set(0, 0.98 - (this.state === 'vent' ? 0.07 : 0), Math.sin(this.age * 90) * 0.012 * this.heat);
    this.model.mat.glow = 0.85 + this.heat * 1.5 + (this.state === 'warn' ? 0.5 * Math.sin(this.age * 30) : 0);
  }

  override drawExtra(d: DrawList): void {
    const s = Math.sin(this.beam);
    const c = Math.cos(this.beam);
    const ax = this.x + s * 0.75;
    const az = this.z + c * 0.75;
    const { x, z } = this.tip();
    if (this.state === 'warn') {
      const k = clamp01(1 - this.t / WARN);
      d.beams.line(Beam.Warning, ax, BEAM_Y, az, x, BEAM_Y, z, 0.06 + 0.05 * k, this.tint, 0.5 + 0.5 * k);
      // Abanico de lo que va a barrer primero.
      for (let i = 1; i <= 5; i++) {
        const a = this.beam + this.spin * i * 0.13;
        const l = RANGE * (0.5 + 0.09 * i);
        d.beams.line(Beam.Warning, this.x + Math.sin(a) * 0.9, 0.08, this.z + Math.cos(a) * 0.9, this.x + Math.sin(a) * l, 0.08, this.z + Math.cos(a) * l, 0.1, this.tint, (0.62 - i * 0.085) * k);
      }
    } else if (this.state === 'sweep') {
      const flick = 0.85 + 0.15 * Math.sin(this.age * 55);
      d.beams.line(Beam.Laser, ax, BEAM_Y, az, x, BEAM_Y, z, 0.3 * flick, this.tint, 1.15);
      d.beams.line(Beam.Laser, ax, BEAM_Y, az, x, BEAM_Y, z, 0.1, WHITE, 0.9);
      d.beams.line(Beam.Laser, ax, 0.06, az, x, 0.06, z, 0.42, mixRgb(this.tint, WHITE, 0.1), 0.35);
      d.glows.add(x, BEAM_Y, z, 0.9 * flick, this.tint, 1.4);
      d.glows.add(ax, BEAM_Y, az, 0.7, this.tint, 1.2);
    }
  }
}
