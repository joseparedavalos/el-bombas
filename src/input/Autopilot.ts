import type { Robot } from '../entities/robots/Robot';
import { Solid } from '../game/level';
import { Mask } from '../game/MapGrid';
import type { Vec2 } from '../game/MapGrid';
import { distToSegment, rand, TAU } from '../game/math';
import { idleIntent } from '../game/types';
import type { Intent } from '../game/types';
import type { World } from '../game/World';

const DIRS = 16;
/** Distancia que intenta mantener con cada tipo de robot. */
const SAFE: Record<Robot['kind'], number> = {
  drone: 2.8, kamikaze: 4.6, sniper: 3.6, tank: 4.4, hound: 4, spider: 3.4, cyborg: 3.8, medic: 1.6, ghost: 4,
  turret: 3, colossus: 5.6, hydra: 5.2, mothership: 4.4,
  splitter: 3.8, shard: 2.4, bomber: 3.2, drill: 3.2, tesla: 2.6, aegis: 3.9, magnet: 3.8, titan: 5.6, leviathan: 4.2,
  vertebra: 2.4, stinger: 2,
  ronin: 4.4, biker: 2.6, hacker: 2.6, mirage: 3, echo: 1, leech: 4, watcher: 1,
  convoy: 3, gatling: 3, howitzer: 3, barracks: 3, shogun: 3.2, hand: 3.1,
};

/**
 * Juega solo. Da vida a la arena del menú y sirve de prueba de resistencia
 * (?debug&auto). Puntúa varias direcciones y toma la menos peligrosa.
 */
export class Autopilot {
  private readonly intent = idleIntent();
  private thinkIn = 0;
  private throwIn = 0.6;
  private sinceThrow = 0;
  private moveX = 0;
  private moveZ = 0;
  private wander = rand(0, TAU);
  /** Siguiente paso hacia el distrito objetivo. */
  private way: Vec2 | null = null;
  private urge = 0;

  /** `lag` = segundos de reacción: 0 es un robot; 0,3 se parece a una persona. */
  constructor(private readonly lag = 0) {}

  update(world: World, dt: number): Intent {
    const out = this.intent;
    const p = world.player;
    out.throwBomb = out.detonate = out.dash = false;
    this.throwIn -= dt;
    this.thinkIn -= dt;
    this.sinceThrow += dt;
    if (this.thinkIn <= 0) {
      this.thinkIn = 0.07 + this.lag * rand(0.6, 1.4);
      this.way = world.sectors.arrived ? null : world.sectors.toward(p.x, p.z);
      const here = this.danger(world, p.x, p.z);
      const reach = here > 9 && p.dashCooldown === 0 ? 3.6 : 1.5;
      let best = Infinity;
      let bx = 0;
      let bz = 0;
      this.wander += rand(-0.3, 0.3);
      for (let i = -1; i < DIRS; i++) {
        const a = (i / DIRS) * TAU;
        const dx = i < 0 ? 0 : Math.sin(a);
        const dz = i < 0 ? 0 : Math.cos(a);
        const x = p.x + dx * reach;
        const z = p.z + dz * reach;
        let cost = this.danger(world, x, z) + this.danger(world, p.x + dx * 0.7, p.z + dz * 0.7) * 0.6 + this.goal(world, x, z);
        cost -= (dx * this.moveX + dz * this.moveZ) * 0.35 + (dx * Math.sin(this.wander) + dz * Math.cos(this.wander)) * 0.2;
        if (cost < best) {
          best = cost;
          bx = dx;
          bz = dz;
        }
      }
      this.moveX = bx;
      this.moveZ = bz;
      if (reach > 2 && best < here - 3) out.dash = true;
      if (p.dashCooldown === 0 && world.robots.list.some((r) => r.clinging)) out.dash = true;
    }
    out.moveX += (this.moveX - out.moveX) * Math.min(1, dt * 12);
    out.moveZ += (this.moveZ - out.moveZ) * Math.min(1, dt * 12);
    this.shoot(world, out);
    return out;
  }

  private danger(world: World, x: number, z: number): number {
    let c = 0;
    const { grid } = world;
    if (grid.hollow(x, z)) c += 14;
    else if (grid.solidAt(x, z) !== Solid.Empty) c += 9;
    // Pegado a un borde o a un muro no hay por dónde escapar.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      if (grid.raycast(x, z, x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, Mask.Walk) < 1) c += 1.3;
    }
    for (const r of world.robots.list) {
      // El cuerpo de un jefe solo estorba si está a la altura de la pista.
      if (r.part && (!r.active || r.midY > 2.8)) continue;
      const gap = SAFE[r.kind] - (r.distTo(x, z) - r.radius);
      if (gap > 0) c += gap * 2.4;
      if (r.threatens(x, z, 0.3)) c += 8;
    }
    for (const b of world.bombs.list) {
      const armed = b.armed ? Math.hypot(b.x - x, b.z - z) : Math.hypot(b.toX - x, b.toZ - z);
      if (armed < b.blastRadius + 0.35) c += b.fuse < 1.4 ? 14 : 5;
    }
    if (world.hazards.threatens(x, z, 0.55)) c += 12;
    if (world.puddles.threatens(x, z) || world.panels.threatens(x, z)) c += 9;
    if (world.trains.threatens(x, z, 0.5)) c += 16;
    for (const m of world.mines.list) if (Math.hypot(m.x - x, m.z - z) < 2.3) c += m.fuse >= 0 ? 13 : 6;
    for (const s of world.shots.list) {
      if (distToSegment(x, z, s.x, s.z, s.x + s.vx * 0.55, s.z + s.vz * 0.55) < 0.85) c += 7;
    }
    return c;
  }

  private goal(world: World, x: number, z: number): number {
    let near = Infinity;
    for (const r of world.robots.list) near = Math.min(near, r.distTo(x, z) - r.radius);
    // Sin robots cerca, sigue la guía hacia el distrito que toca.
    let c = near > 14 && this.way ? Math.hypot(this.way.x - x, this.way.z - z) * 1.6 : near < 60 ? Math.abs(near - 5.4) * 0.42 : 0;
    for (const u of world.powers.list) c -= 1.6 / (0.6 + Math.hypot(u.x - x, u.z - z) * 0.35);
    return c;
  }

  private shoot(world: World, out: Intent): void {
    const { player: p, bombs, aim, robots, grid } = world;
    out.aim = { mode: 'auto' };
    let value = 0;
    for (const b of bombs.list) {
      if (!b.armed) continue;
      for (const r of robots.list) {
        if (r.active && r.distTo(b.x, b.z) < b.blastRadius) value += r.attached > 1 ? 2 : 1;
      }
    }
    const left = p.maxBombs - bombs.count;
    const settled = this.sinceThrow > 0.42;
    const ready = value > 0 && settled && p.danger === 0 && (value > 2 || left === 0 || this.sinceThrow > 0.8);
    this.urge = ready ? this.urge + 1 / 60 : 0;
    if (ready && this.urge > this.lag) {
      out.detonate = true;
      this.urge = 0;
      this.throwIn = Math.max(this.throwIn, 0.25 + this.lag);
    }
    if (this.throwIn > 0 || left <= 0) return;
    if (aim.lock) {
      if (bombs.promisedDamage(aim.lock) < aim.lock.hp * 1.1 || left > 2) this.fire(out, rand(0.2, 0.42) + this.lag);
      else this.throwIn = 0.12;
    } else if (robots.list.length === 0 && bombs.count === 0) {
      // Sin enemigos a la vista: a por la caja más cercana.
      let best = 7.5;
      for (let r = grid.row(p.z - best); r <= grid.row(p.z + best); r++) {
        for (let c = grid.col(p.x - best); c <= grid.col(p.x + best); c++) {
          const s = grid.get(c, r);
          if (s !== Solid.Crate && s !== Solid.Barrel) continue;
          const x = grid.centerX(c);
          const z = grid.centerZ(r);
          const d = Math.hypot(x - p.x, z - p.z);
          if (d < best && d > 3.6) {
            best = d;
            out.aim = { mode: 'point', x, z };
          }
        }
      }
      if (out.aim.mode === 'point') {
        if (Math.hypot(aim.point.x - out.aim.x, aim.point.z - out.aim.z) < 0.5) this.fire(out, rand(1.2, 2.4));
      }
    }
  }

  private fire(out: Intent, wait: number): void {
    out.throwBomb = true;
    this.throwIn = wait;
    this.sinceThrow = 0;
  }
}
