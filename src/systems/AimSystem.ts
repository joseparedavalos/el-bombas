import type { Robot } from '../entities/robots/Robot';
import { BOMB, PLAYER } from '../game/config';
import { Mask } from '../game/MapGrid';
import type { Vec2 } from '../game/MapGrid';
import { clamp, damp, dampAngle, headingOf, lerp } from '../game/math';
import type { AimInput } from '../game/types';
import type { World } from '../game/World';
import { Beam, Mark } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';

const RED = rgb(0xff2236, 1.15);
const CYAN = rgb(0x2ff0ff, 1.1);
const RANGE = rgb(0x9fc4ff);

/**
 * Mira láser. Con ratón va exactamente al cursor; con joystick la desviación
 * marca la distancia; sin tocar nada, busca sola al siguiente robot útil.
 */
export class AimSystem {
  readonly point: Vec2 = { x: 0, z: 0 };
  lock: Robot | null = null;
  /** El jugador está apuntando a mano (muestra el alcance y el radio previsto). */
  manual = false;

  private idleHeading = Math.PI;
  private lockPop = 0;
  private rangeAlpha = 0;

  constructor(private readonly world: World) {}

  reset(): void {
    const p = this.world.player;
    this.idleHeading = p.heading;
    this.point.x = p.x + Math.sin(p.heading) * 3.4;
    this.point.z = p.z + Math.cos(p.heading) * 3.4;
    this.lock = null;
  }

  /** `exact` coloca la retícula sin suavizado: al soltar rápido, la bomba va adonde se apuntó. */
  update(dt: number, input: AimInput, exact = false): void {
    const p = this.world.player;
    const previous = this.lock;
    if (previous && !previous.active) this.lock = null;
    let tx: number;
    let tz: number;
    let rate: number;

    if (input.mode === 'auto') {
      this.manual = false;
      this.lock = this.pickTarget();
      const speed = Math.hypot(p.vx, p.vz);
      if (this.lock) {
        this.idleHeading = headingOf(this.lock.x - p.x, this.lock.z - p.z);
        tx = this.lock.x;
        tz = this.lock.z;
      } else {
        if (speed > 1) this.idleHeading = dampAngle(this.idleHeading, headingOf(p.vx, p.vz), 9, dt);
        tx = p.x + Math.sin(this.idleHeading) * 3.4;
        tz = p.z + Math.cos(this.idleHeading) * 3.4;
      }
      rate = 20;
    } else {
      this.manual = true;
      let reach: number;
      if (input.mode === 'point') {
        const dx = input.x - p.x;
        const dz = input.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        reach = Math.min(l, PLAYER.range);
        tx = p.x + (dx / l) * reach;
        tz = p.z + (dz / l) * reach;
        rate = 60;
      } else {
        const l = Math.hypot(input.x, input.z) || 1;
        reach = lerp(1.1, PLAYER.range, clamp((l - 0.12) / 0.88, 0, 1));
        tx = p.x + (input.x / l) * reach;
        tz = p.z + (input.z / l) * reach;
        rate = 26;
      }
      // El pulgar es menos preciso que el ratón: imán más generoso en táctil.
      this.lock = this.snap(tx, tz, input.mode === 'point' ? 0.42 : 1.05);
      if (!this.lock && input.mode === 'point' && input.bodyX !== undefined) this.lock = this.snap(input.bodyX, input.bodyZ!, 0.1);
      if (this.lock) {
        tx = this.lock.x;
        tz = this.lock.z;
      }
      this.idleHeading = headingOf(tx - p.x, tz - p.z);
    }

    if (!this.lock) {
      const k = this.reachable(tx, tz);
      tx = p.x + (tx - p.x) * k;
      tz = p.z + (tz - p.z) * k;
    }
    this.point.x = exact ? tx : damp(this.point.x, tx, rate, dt);
    this.point.z = exact ? tz : damp(this.point.z, tz, rate, dt);

    this.lockPop = Math.max(0, this.lockPop - dt * 5);
    if (this.lock && this.lock !== previous) {
      this.lockPop = 1;
      this.world.bus.emit('aim:lock', { robot: this.lock });
    }
    this.rangeAlpha = damp(this.rangeAlpha, this.manual ? 1 : 0, 10, dt);
  }

  /**
   * Fracción del camino hasta el punto pedido a la que se puede poner una
   * bomba: ni detrás de un muro alto ni en el vacío.
   */
  private reachable(x: number, z: number): number {
    const { grid, player: p } = this.world;
    let k = grid.raycast(p.x, p.z, x, z, Mask.Leap, 2.4);
    if (k < 1) k = Math.max(0, k - 0.25 / (Math.hypot(x - p.x, z - p.z) || 1));
    while (k > 0.04 && grid.hollow(p.x + (x - p.x) * k, p.z + (z - p.z) * k)) k -= 0.03;
    return Math.max(0, k);
  }

  /** Robot más cercano al punto apuntado, si está a tiro. */
  private snap(x: number, z: number, margin: number): Robot | null {
    const p = this.world.player;
    let best: Robot | null = null;
    let bestD = Infinity;
    for (const r of this.world.robots.list) {
      if (!r.active || r.hidden) continue;
      if (Math.hypot(r.x - p.x, r.z - p.z) > PLAYER.range + r.radius) continue;
      const d = Math.hypot(r.x - x, r.z - z) - r.radius;
      if (d < margin && d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  /**
   * Autofijado: el más cercano, pero salta los robots que ya llevan encima
   * bombas suficientes para caer. Así, tres toques marcan tres drones y, en
   * cambio, se acumulan sobre un Blindado.
   */
  private pickTarget(): Robot | null {
    const p = this.world.player;
    let best: Robot | null = null;
    let bestScore = Infinity;
    for (const r of this.world.robots.list) {
      if (!r.active || r.hidden) continue;
      const d = Math.hypot(r.x - p.x, r.z - p.z) - r.radius;
      if (d > PLAYER.range) continue;
      let score = d;
      if (r === this.lock) score -= 1.3;
      if (r.tough) score += 5;
      if (this.world.grid.raycast(p.x, p.z, r.x, r.z, Mask.Leap, 2.4) < 1) score += 9;
      if (this.world.bombs.promisedDamage(r) >= r.hp) score += 7;
      if (score < bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return best;
  }

  draw(d: DrawList): void {
    const p = this.world.player;
    if (!p.alive || p.away) return;
    const color = this.lock ? CYAN : RED;
    const { x, z } = this.point;
    const y = this.world.grid.topAt(x, z) + 0.05;
    const l = p.laser;
    if (this.lock) {
      const r = this.lock;
      d.beams.line(Beam.Laser, l.x, l.y, l.z, r.x, r.midY, r.z, 0.085, color, 0.95);
      const size = r.radius + 0.42 + this.lockPop * 0.5;
      d.markers.ring(Mark.Reticle, x, z, size, color, 1.15, 1, 1, 0.05);
      d.glows.add(r.x, r.midY, r.z, 0.5, color, 0.8);
    } else {
      d.beams.line(Beam.Laser, l.x, l.y, l.z, x, y, z, 0.085, color, 0.95);
      d.markers.ring(Mark.Reticle, x, z, 0.52, color, 1.1, 1, 0, y);
      d.glows.add(x, y + 0.05, z, 0.42, color, 0.8);
    }
    if (this.rangeAlpha > 0.02) {
      d.markers.ring(Mark.Range, p.x, p.z, PLAYER.range, RANGE, 0.34 * this.rangeAlpha);
      const radius = p.megaBombs > 0 ? BOMB.mega.radius : p.bombRadius;
      d.markers.ring(Mark.Preview, x, z, radius, color, 0.5 * this.rangeAlpha);
    }
  }
}
