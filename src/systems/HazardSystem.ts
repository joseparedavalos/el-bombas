import { InstancedMesh, Object3D } from 'three';
import type { Robot } from '../entities/robots/Robot';
import { BLASTS } from '../game/config';
import { clamp01, lerp } from '../game/math';
import type { World } from '../game/World';
import { Beam, Mark } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial } from '../gfx/materials';
import { meteorGeometry } from '../gfx/models/props';

export interface HazardSpec {
  x: number;
  z: number;
  radius: number;
  /** Aviso previo al impacto, en segundos. */
  time: number;
  damage: number;
  color: RGB;
  /** Si deja de pelear antes del impacto, el ataque se cancela. Lo que cae del cielo no tiene dueño. */
  owner?: Robot;
  /** Boca desde la que sale el proyectil de mortero, si lo hay. */
  shell?: { x: number; y: number; z: number };
  /** Golpe cuerpo a cuerpo: hace daño sin explosión. */
  quiet?: boolean;
  /** Roca o rayo que cae del cielo: hiere a cualquiera que pille debajo. */
  sky?: 'meteor' | 'bolt';
}

interface Hazard extends HazardSpec {
  t: number;
  /** > 0 cuando se canceló: se desvanece sin hacer daño. */
  fade: number;
}

const FADE = 0.25;
/** Meteoros que se dibujan a la vez y lo que tardan en caer desde que se ven. */
const ROCKS = 6;
const FALL = 0.62;
/** De dónde vienen, respecto al punto de impacto. */
const SKY = { x: -11, y: 21, z: -8 };

/** Ataques de área: siempre se anuncian en el suelo antes de golpear. */
export class HazardSystem {
  private readonly list: Hazard[] = [];
  private readonly rocks: InstancedMesh;
  private readonly dummy = new Object3D();

  constructor(private readonly world: World) {
    this.rocks = new InstancedMesh(meteorGeometry(), new SurfaceMaterial({ color: 0xffa860, strength: 0.7 }), ROCKS);
    this.rocks.frustumCulled = false;
    this.rocks.count = 0;
    world.scene.add(this.rocks);
  }

  reset(): void {
    this.list.length = 0;
  }

  add(spec: HazardSpec): void {
    // Lo que caería al abismo ni se dispara.
    if ((spec.shell || spec.sky === 'meteor') && this.world.grid.hollow(spec.x, spec.z)) return;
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
      if (h.owner && !h.owner.able) {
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
      const { bombs } = this.world;
      bombs.blast({
        kind: h.sky ?? 'boss', x: h.x, y: 0.4, z: h.z, radius: h.radius,
        damage: h.sky ? BLASTS[h.sky].damage : 0, depth: 0, chain: h.sky ? bombs.newChain() : 0,
        host: null, hostDamage: 0, stacked: 1, playerDamage: h.damage, color: h.color,
      });
    }
  }

  draw(d: DrawList): void {
    let rocks = 0;
    for (const h of this.list) {
      const k = clamp01(h.t / h.time);
      const a = h.fade > 0 ? h.fade / FADE : 1;
      d.markers.ring(Mark.Danger, h.x, h.z, h.radius, h.color, a, k);
      if (h.sky === 'meteor' && rocks < ROCKS) this.drawRock(d, h, rocks++);
      else if (h.sky === 'bolt') HazardSystem.drawCharge(d, h, k);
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
    this.rocks.count = rocks;
    if (rocks > 0) this.rocks.instanceMatrix.needsUpdate = true;
  }

  /** El aire se carga antes de un rayo: hilos de luz que suben, cada vez más. */
  private static drawCharge(d: DrawList, h: Hazard, k: number): void {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + h.t * (2 + 5 * k);
      const r = h.radius * (0.95 - 0.55 * k);
      const up = (h.t * 2.4 + i * 0.37) % 1;
      const x = h.x + Math.sin(a) * r;
      const z = h.z + Math.cos(a) * r;
      d.beams.line(Beam.Bolt, x, up * 1.2, z, x, 0.5 + up * 2.6 * (0.4 + k), z, 0.12 + 0.12 * k, h.color, 0.4 + 0.8 * k);
    }
    d.glows.add(h.x, 0.5 + k * 2.2, h.z, 0.5 + 1.5 * k * k, h.color, 0.3 + k * k);
  }

  private drawRock(d: DrawList, h: Hazard, i: number): void {
    // Fracción de caída que le queda; antes de verse espera muy arriba.
    const left = Math.min(1.6, (h.time - h.t) / FALL);
    const x = h.x + SKY.x * left;
    const y = 0.2 + SKY.y * left;
    const z = h.z + SKY.z * left;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(h.t * 7, h.x, h.t * 5);
    this.dummy.updateMatrix();
    this.rocks.setMatrixAt(i, this.dummy.matrix);
    const tail = Math.min(1.6, left + 0.26);
    d.beams.line(Beam.Bolt, h.x + SKY.x * tail, 0.2 + SKY.y * tail, h.z + SKY.z * tail, x, y, z, 0.75, h.color, 1.1);
    d.glows.add(x, y, z, 1.9, h.color, 1.1);
    d.stains.shadow(h.x, h.z, h.radius * (0.35 + 0.3 * clamp01(1 - left)), 0.5 * clamp01(1.3 - left));
  }
}
