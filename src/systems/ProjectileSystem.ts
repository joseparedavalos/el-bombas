import { SOLID_HEIGHT, Solid } from '../game/ArenaGrid';
import { ARENA, PLAYER } from '../game/config';
import { distToSegment } from '../game/math';
import type { World } from '../game/World';
import { Beam } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import type { DrawList } from '../gfx/DrawList';

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  color: RGB;
  radius: number;
  age: number;
}

const WHITE: RGB = [1, 1, 1];

/** Proyectiles enemigos. Los paran los obstáculos y los borra cualquier explosión del jugador. */
export class ProjectileSystem {
  readonly list: Shot[] = [];
  private readonly pool: Shot[] = [];

  constructor(private readonly world: World) {
    world.bus.on('blast', (b) => {
      if (b.kind !== 'boss') this.sweep(b.x, b.z, b.radius);
    });
  }

  reset(): void {
    this.pool.push(...this.list);
    this.list.length = 0;
  }

  fire(x: number, y: number, z: number, vx: number, vz: number, damage: number, color: RGB, radius: number): void {
    const s = this.pool.pop() ?? ({} as Shot);
    Object.assign(s, { x, y, z, vx, vz, damage, color, radius, age: 0 });
    this.list.push(s);
  }

  private sweep(x: number, z: number, radius: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]!;
      if (Math.hypot(s.x - x, s.z - z) < radius) this.remove(i);
    }
  }

  private remove(i: number): void {
    const s = this.list[i]!;
    const last = this.list.pop()!;
    if (last !== s) this.list[i] = last;
    this.pool.push(s);
  }

  update(dt: number): void {
    const { player: p, grid, bus } = this.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]!;
      const ax = s.x;
      const az = s.z;
      s.age += dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      const hit = distToSegment(p.x, p.z, ax, az, s.x, s.z) < s.radius + PLAYER.radius * 0.72;
      if (hit && p.hurt(s.damage, ax, az)) {
        this.remove(i);
        continue;
      }
      const solid = grid.solidAt(s.x, s.z);
      const wall = Math.abs(s.x) > ARENA.halfW || Math.abs(s.z) > ARENA.halfD;
      if (wall || (solid !== Solid.Empty && s.y < SOLID_HEIGHT[solid] + 0.15)) {
        bus.emit('projectile:block', { x: ax, y: s.y, z: az, color: s.color });
        this.remove(i);
      }
    }
  }

  draw(d: DrawList): void {
    for (const s of this.list) {
      const v = Math.hypot(s.vx, s.vz) || 1;
      const tail = Math.min(s.age * v, 0.3 + v * 0.075);
      const tx = s.x - (s.vx / v) * tail;
      const tz = s.z - (s.vz / v) * tail;
      d.beams.line(Beam.Bolt, tx, s.y, tz, s.x, s.y, s.z, s.radius * 1.1, s.color, 1.2);
      d.glows.add(s.x, s.y, s.z, s.radius * 2.9, s.color, 1.5);
      d.glows.add(s.x, s.y, s.z, s.radius * 1.15, WHITE, 1.5);
      d.stains.shadow(s.x, s.z, s.radius * 1.3, 0.35);
    }
  }
}
