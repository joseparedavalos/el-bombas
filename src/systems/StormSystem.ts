import { BLASTS } from '../game/config';
import type { Prop, Storm } from '../game/level';
import { chance, pick, rand } from '../game/math';
import type { World } from '../game/World';
import type { RGB } from '../gfx/batches';
import { rgb } from '../gfx/color';

/** Lo que cae: qué explosión provoca, su color, el aviso en el suelo y cada cuánto viene otro. */
const STORMS: Record<Storm, { kind: 'meteor' | 'bolt'; color: RGB; warning: number; every: readonly [number, number] }> = {
  meteoros: { kind: 'meteor', color: rgb(0xff7a34, 1.1), warning: 1.7, every: [1.5, 2.9] },
  rayos: { kind: 'bolt', color: rgb(0x8fd8ff, 1.1), warning: 1.45, every: [1.5, 2.8] },
};
/** Más lejos de El Bombas ni se ven ni importan. */
const REACH = 11;
/** Un pararrayos se queda con los rayos que iban a caer a esta distancia. */
const ROD = 4.2;

/**
 * Lo que cae del cielo durante el combate en los distritos sin techo, y que
 * golpea por igual a robots y a El Bombas: meteoros en la estación y rayos en
 * las azoteas.
 */
export class StormSystem {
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
    const { warning, every } = STORMS[sector.storm];
    this.wait = rand(every[0], every[1]);
    let { x, z } = grid.center(pick(sector.floor));
    const prey = robots.list.filter((r) => r.active && !r.boss);
    if (chance(0.34)) {
      // Adonde va el jugador: quedarse quieto no es un refugio.
      x = p.x + p.vx * warning * 0.55 + rand(-1.4, 1.4);
      z = p.z + p.vz * warning * 0.55 + rand(-1.4, 1.4);
    } else if (prey.length > 0 && chance(0.5)) {
      const r = pick(prey);
      x = r.x + rand(-1.6, 1.6);
      z = r.z + rand(-1.6, 1.6);
    }
    if (Math.hypot(x - p.x, z - p.z) <= REACH) this.drop(sector.storm, x, z, warning);
  }

  /** Uno en un punto concreto, a los `time` segundos. */
  drop(storm: Storm, x: number, z: number, time: number): void {
    const { grid, hazards, bus } = this.world;
    const { kind, color } = STORMS[storm];
    const rod = kind === 'bolt' ? this.rod(x, z) : null;
    if (!rod && grid.hollow(x, z)) return;
    const at = rod ?? { x, z };
    hazards.add({
      x: at.x, z: at.z, radius: BLASTS[kind].radius * (rod ? 1.25 : 1), time, damage: BLASTS[kind].playerDamage, color, sky: kind,
    });
    bus.emit('sky:fall', { kind, x: at.x, z: at.z, time });
  }

  /** El pararrayos que se lleva un rayo, si tiene alguno cerca. */
  private rod(x: number, z: number): Prop | null {
    return this.world.grid.level.props.find((p) => p.kind === 'pararrayos' && Math.hypot(p.x - x, p.z - z) < ROD) ?? null;
  }
}
