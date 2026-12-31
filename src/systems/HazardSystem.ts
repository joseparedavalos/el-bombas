import type { Robot } from '../entities/robots/Robot';
import { clamp01, lerp } from '../game/math';
import type { World } from '../game/World';
import { Beam, Mark } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import type { DrawList } from '../gfx/DrawList';

export interface HazardSpec {
  x: number;
  z: number;
  radius: number;
  /** Aviso previo al impacto, en segundos. */
  time: number;
  damage: number;
  color: RGB;
  /** Si muere antes del impacto, el ataque se cancela. */
  owner: Robot;
  /** Boca desde la que sale el proyectil de mortero, si lo hay. */
  shell?: { x: number; y: number; z: number };
  /** Golpe cuerpo a cuerpo: hace daño sin explosión. */
  quiet?: boolean;
}

interface Hazard extends HazardSpec {
  t: number;
  /** > 0 cuando se canceló: se desvanece sin hacer daño. */
  fade: number;
}

const FADE = 0.25;

/** Ataques de área enemigos: siempre se anuncian en el suelo antes de golpear. */
export class HazardSystem {
  private readonly list: Hazard[] = [];

  constructor(private readonly world: World) {}

  reset(): void {
    this.list.length = 0;
  }

  add(spec: HazardSpec): void {
    // Un mortero que caería al abismo ni se dispara.
    if (spec.shell && this.world.grid.hollow(spec.x, spec.z)) return;
    this.list.push({ ...spec, t: 0, fade: 0 });
  }

  /** ¿Va a caer algo aquí? Lo usa el autopiloto. */
  threatens(x: number, z: number, margin: number): Hazard | null {
    for (const h of this.list) {
      if (h.fade === 0 && Math.hypot(h.x - x, h.z - z) < h.radius + margin) return h;
    }
    return null;
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i]!;
      if (h.fade > 0) {
        h.fade -= dt;
        if (h.fade <= 0) this.list.splice(i, 1);
        continue;
      }
      if (!h.owner.active) {
        h.fade = FADE;
        continue;
      }
      h.t += dt;
      if (h.t < h.time) continue;
      this.list.splice(i, 1);
      if (h.quiet) {
        const p = this.world.player;
        if (Math.hypot(p.x - h.x, p.z - h.z) <= h.radius) p.hurt(h.damage, h.x, h.z);
        continue;
      }
      this.world.bombs.blast({
        kind: 'boss', x: h.x, y: 0.4, z: h.z, radius: h.radius, damage: 0, depth: 0, chain: 0,
        host: null, hostDamage: 0, stacked: 1, playerDamage: h.damage, color: h.color,
      });
    }
  }

  draw(d: DrawList): void {
    for (const h of this.list) {
      const k = clamp01(h.t / h.time);
      const a = h.fade > 0 ? h.fade / FADE : 1;
      d.markers.ring(Mark.Danger, h.x, h.z, h.radius, h.color, a, k);
      if (!h.shell || h.fade > 0) continue;
      const s = h.shell;
      const at = (t: number): [number, number, number] => [
        lerp(s.x, h.x, t),
        lerp(s.y, 0.2, t) + 5.5 * 4 * t * (1 - t),
        lerp(s.z, h.z, t),
      ];
      const [x, y, z] = at(k);
      const [tx, ty, tz] = at(Math.max(0, k - 0.09));
      d.beams.line(Beam.Bolt, tx, ty, tz, x, y, z, 0.26, h.color, 1);
      d.glows.add(x, y, z, 0.8, h.color, 1.5);
      d.stains.shadow(x, z, 0.3 + 0.3 * k, 0.35);
    }
  }
}
