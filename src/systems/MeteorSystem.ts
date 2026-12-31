import { BLASTS } from '../game/config';
import { chance, pick, rand } from '../game/math';
import type { World } from '../game/World';
import { rgb } from '../gfx/color';

const ROCK = rgb(0xff7a34, 1.1);
/** Aviso en el suelo antes del impacto. */
const WARNING = 1.7;
const EVERY = [1.5, 2.9] as const;
/** Más lejos de El Bombas ni se ven ni importan. */
const REACH = 11;

/** Lluvia de meteoros: durante el combate cae sobre los distritos sin techo y golpea por igual a robots y a El Bombas. */
export class MeteorSystem {
  private wait = 0;

  constructor(private readonly world: World) {}

  update(dt: number): void {
    const { waves, sectors, grid, player: p, robots } = this.world;
    const sector = sectors.current;
    if (waves.resting || !sector.storm) {
      this.wait = 3;
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = rand(EVERY[0], EVERY[1]);
    let { x, z } = grid.center(pick(sector.floor));
    const prey = robots.list.filter((r) => r.active && !r.boss);
    if (chance(0.34)) {
      // Adonde va el jugador: quedarse quieto no es un refugio.
      x = p.x + p.vx * WARNING * 0.55 + rand(-1.4, 1.4);
      z = p.z + p.vz * WARNING * 0.55 + rand(-1.4, 1.4);
    } else if (prey.length > 0 && chance(0.5)) {
      const r = pick(prey);
      x = r.x + rand(-1.6, 1.6);
      z = r.z + rand(-1.6, 1.6);
    }
    if (Math.hypot(x - p.x, z - p.z) <= REACH) this.drop(x, z, WARNING);
  }

  /** Uno en un punto concreto, a los `time` segundos. */
  drop(x: number, z: number, time: number): void {
    if (this.world.grid.hollow(x, z)) return;
    this.world.hazards.add({
      x, z, radius: BLASTS.meteor.radius, time, damage: BLASTS.meteor.playerDamage, color: ROCK, meteor: true,
    });
    this.world.bus.emit('meteor:fall', { x, z, time });
  }
}
