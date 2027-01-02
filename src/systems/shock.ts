import type { Robot } from '../entities/robots/Robot';
import type { World } from '../game/World';

/** Lo que hace una descarga del suelo a quien la pisa. */
export interface Jolt {
  /** Daño a El Bombas y a los robots, y segundos que estos se quedan tiesos. */
  player: number;
  robot: number;
  stun: number;
}

/**
 * Suelo con corriente: castiga a todo el que tenga los pies donde diga
 * `inside`. Cada robot la sufre una sola vez por descarga (`done`).
 */
export const electrocute = (
  world: World, inside: (x: number, z: number) => boolean, from: { x: number; z: number }, jolt: Jolt, done: Set<Robot>,
): void => {
  const { player: p, robots, bombs } = world;
  if (p.alive && !p.dashing && inside(p.x, p.z)) p.hurt(jolt.player, from.x, from.z);
  if (jolt.robot === 0) return;
  for (const r of robots.list) {
    if (done.has(r) || !r.active || !r.grounded || r.part || !inside(r.x, r.z)) continue;
    done.add(r);
    r.shock(jolt.stun);
    r.damage(jolt.robot, r.x, r.z, 0, bombs.newChain(), false);
  }
};
