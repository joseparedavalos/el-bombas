import { chance, clamp, clamp01, damp, headingOf, lerp, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import { mixRgb, rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

/** El foco: radio, a qué velocidad sigue al jugador (se le gana corriendo) y lo que tarda en dar la alarma. */
const SPOT = { radius: 2.1, speed: 4.4, time: 0.95, cool: 1.5 };
const MISSILE = { radius: 1.7, time: 0.95, gap: 0.2, damage: 15 };
const ALTITUDE = 3.3;
const ALARM = rgb(0xff2436, 1.2);

/**
 * Vigía: dron de patrulla que sigue al jugador con un foco. Quien se queda
 * dentro un segundo hace saltar la alarma, y llueven misiles donde está.
 * Basta con no pararse… o con bajarlo de un bombazo.
 */
export class Watcher extends Robot {
  protected override readonly flying = true;
  private lx: number;
  private lz: number;
  /** 0..1: lo cerca que está de dar la alarma. */
  private gaze = 0;
  /** Segundos con el foco apagado, recargando. */
  private blind = 0.8;
  private tick = 0;
  private side = chance(0.5) ? 1 : -1;
  private roll = 0;
  private pitch = 0;
  private siren = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'watcher', x, z, elite, hpScale);
    this.lx = this.x;
    this.lz = this.z;
    this.midY = ALTITUDE;
    this.elevation = ALTITUDE;
  }

  private get beam(): number {
    return SPOT.radius * (this.elite ? 1.2 : 1);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.blind -= dt;
    this.siren = Math.max(0, this.siren - dt);

    // El foco va por libre: persigue al jugador, y el dron persigue al foco.
    const dx = p.x - this.lx;
    const dz = p.z - this.lz;
    const l = Math.hypot(dx, dz) || 1;
    const pace = Math.min(l / dt, SPOT.speed * (this.elite ? 1.15 : 1) * (this.blind > 0 ? 0.35 : l > 8 ? 2 : 1));
    this.lx += (dx / l) * pace * dt;
    this.lz += (dz / l) * pace * dt;

    const a = headingOf(this.lx - this.x, this.lz - this.z);
    const gap = Math.hypot(this.lx - this.x, this.lz - this.z);
    const s = Math.sin(a);
    const c = Math.cos(a);
    const near = clamp((gap - 3.4) * 0.9, -1, 1.4);
    this.drive((s * near + c * this.side * 0.5) * this.speed, (c * near - s * this.side * 0.5) * this.speed, 2.6, dt);
    this.face(a, 4, dt);

    const seen = this.blind <= 0 && p.alive && !p.away && l < this.beam;
    if (seen && this.gaze === 0) this.alert('spot');
    this.gaze = clamp01(this.gaze + (seen ? dt / SPOT.time : -dt / SPOT.cool));
    this.tick -= dt;
    if (seen && this.tick <= 0) {
      this.tick = lerp(0.26, 0.07, this.gaze);
      this.alert('tick');
    }
    if (this.gaze >= 1) this.raise();
  }

  /** ¡Alarma! Misiles sobre el jugador, el último un poco por delante de él. */
  private raise(): void {
    const { player: p, hazards } = this.world;
    this.gaze = 0;
    this.blind = this.elite ? 2.2 : 3;
    this.siren = 1.6;
    this.side = -this.side;
    this.alert('alarm');
    const n = this.elite ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const lead = 0.25 + i * 0.22;
      const o = i === 0 ? 0 : 1.3;
      const at = this.world.grid.ground({ x: p.x + p.vx * lead + rand(-o, o), z: p.z + p.vz * lead + rand(-o, o) }, 0.3);
      hazards.add({
        x: at.x, z: at.z, radius: MISSILE.radius, time: MISSILE.time + i * MISSILE.gap, damage: MISSILE.damage,
        color: ALARM, owner: this, shell: { x: this.x, y: ALTITUDE, z: this.z },
      });
    }
  }

  protected override onRecall(): void {
    this.lx = this.x;
    this.lz = this.z;
    this.gaze = 0;
    this.blind = 0.8;
  }

  protected pose(dt: number): void {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    this.pitch = damp(this.pitch, (this.vx * s + this.vz * c) * 0.06, 8, dt);
    this.roll = damp(this.roll, -(this.vx * c - this.vz * s) * 0.07, 8, dt);
    const b = this.model.body;
    b.position.y = Math.sin(this.age * 2.7) * 0.08;
    b.rotation.set(this.pitch, 0, this.roll);
    const { turret, ring } = this.model.parts;
    if (turret) turret.rotation.x = Math.atan2(ALTITUDE, Math.hypot(this.lx - this.x, this.lz - this.z));
    if (ring) ring.rotation.y += dt * 30;
    this.model.mat.glow = this.siren > 0 ? 1 + 1.6 * (Math.sin(this.age * 32) > 0 ? 1 : 0) : 1 + this.gaze * 0.8;
  }

  override drawExtra(d: DrawList): void {
    const on = this.blind > 0 ? 0.12 : 1;
    const color = mixRgb(this.tint, ALARM, this.gaze);
    const beat = 1 + 0.25 * this.gaze * Math.sin(this.age * 30);
    d.markers.ring(Mark.Spot, this.lx, this.lz, this.beam, color, on * beat, this.gaze);
    d.beams.line(Beam.Cone, this.x, ALTITUDE - 0.2, this.z, this.lx, 0.05, this.lz, this.beam * 0.94, color, 0.34 * on * beat);
    d.glows.add(this.x, ALTITUDE - 0.25, this.z, 0.7, color, 1.1 * on);
    if (this.siren > 0) {
      const a = Math.sin(this.age * 32) > 0 ? 1 : -1;
      d.glows.add(this.x + Math.cos(this.heading) * 0.4 * a, ALTITUDE + 0.45, this.z - Math.sin(this.heading) * 0.4 * a, 1.6, ALARM, 1.4);
    }
  }
}
