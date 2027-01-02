import { BELT_SPEED, PLAYER } from '../game/config';
import { FLOW_DIR, Flow } from '../game/level';
import type { Level } from '../game/level';
import type { Vec2 } from '../game/MapGrid';
import type { World } from '../game/World';

/** Cintas transportadoras: arrastran todo lo que descansa en ellas, bombas incluidas. */
export class BeltSystem {
  private level: Level | null = null;
  private running = false;

  constructor(private readonly world: World) {}

  update(dt: number): void {
    const { grid, player, robots, bombs, mines, powers } = this.world;
    if (grid.level !== this.level) {
      this.level = grid.level;
      this.running = grid.level.flow.some((f) => f !== Flow.None);
    }
    if (!this.running) return;
    if (player.alive && !player.dashing) this.carry(player, PLAYER.radius, dt);
    for (const r of robots.list) if (r.active && r.grounded) this.carry(r, r.radius, dt * (r.weight > 1 ? 0.6 : 1));
    for (const b of bombs.list) if (b.armed && !b.host && b.cell < 0) this.carry(b, 0.25, dt);
    for (const m of mines.list) if (m.age >= 0) this.carry(m, 0.3, dt);
    for (const p of powers.list) this.carry(p, 0.4, dt);
  }

  private carry(p: Vec2, radius: number, dt: number): void {
    const { grid } = this.world;
    const flow = grid.level.flow[grid.cell(p.x, p.z)] as Flow;
    if (flow === Flow.None) return;
    const [dx, dz] = FLOW_DIR[flow];
    p.x += dx * BELT_SPEED * dt;
    p.z += dz * BELT_SPEED * dt;
    grid.resolve(p, radius);
  }
}
