import { ARENA, PLAYER, WAVES } from '../game/config';
import type { MinionKind, RobotKind } from '../game/config';
import { chance, clamp, pick, rand, shuffle } from '../game/math';
import type { World } from '../game/World';
import { ScoreSystem } from './ScoreSystem';

type BossKind = Exclude<RobotKind, MinionKind>;

interface Unit {
  kind: MinionKind;
  elite: boolean;
}

const LETTER: Record<string, MinionKind> = { d: 'drone', k: 'kamikaze', s: 'sniper', t: 'tank' };

/**
 * Primeras oleadas a mano: cada una presenta un robot nuevo o una mezcla
 * nueva. Una cadena = un grupo que entra junto; mayúscula = élite.
 */
const SCRIPT: Record<number, readonly string[]> = {
  1: ['dd', 'ddd', 'ddd'],
  2: ['kk', 'ddd', 'kkd', 't'],
  4: ['ss', 'dddd', 'kkk', 'sd'],
  5: ['tdd', 'kkkd', 'tsk', 'dddd'],
  7: ['kkkkd', 'Tss', 'ddddkk', 'st'],
  8: ['ssKd', 'ttddd', 'kkkkkk', 'Dddds'],
};

const BOSSES: readonly { kind: BossKind; escort: readonly string[] }[] = [
  { kind: 'colossus', escort: ['dd'] },
  { kind: 'hydra', escort: ['dd', 'sk'] },
  { kind: 'mothership', escort: ['dd', 'ss'] },
];

const COST: Record<MinionKind, number> = { drone: 1, kamikaze: 2, sniper: 3, tank: 4 };

/** Oleadas progresivas: guion inicial, presupuesto creciente después y un mini-jefe cada tres. */
export class WaveSystem {
  wave = 0;
  private state: 'idle' | 'rest' | 'fight' = 'idle';
  private timer = 0;
  private groups: Unit[][] = [];
  private nextGroup = 0;

  constructor(private readonly world: World) {}

  /** `before` = oleada ya superada (0 para empezar desde el principio). */
  start(before = 0): void {
    this.wave = before;
    this.groups = [];
    this.state = 'rest';
    this.timer = WAVES.firstDelay;
  }

  stop(): void {
    this.state = 'idle';
    this.groups = [];
  }

  get resting(): boolean {
    return this.state !== 'fight';
  }

  /** Robots que faltan por destruir en la oleada, presentes o por llegar. */
  get remaining(): number {
    return this.groups.reduce((n, g) => n + g.length, this.world.robots.list.length);
  }

  update(dt: number): void {
    if (this.state === 'rest') {
      this.timer -= dt;
      if (this.timer <= 0) this.begin();
    } else if (this.state === 'fight') {
      this.nextGroup -= dt;
      const { robots } = this.world;
      const next = this.groups[0];
      if (next) {
        const calm = robots.list.length <= (robots.boss ? 0 : 1);
        if ((this.nextGroup <= 0 || calm) && robots.room >= next.length) {
          this.groups.shift();
          this.enter(next);
          this.nextGroup = clamp(8 - this.wave * 0.3, 3.5, 8);
        }
      } else if (robots.list.length === 0) this.clear();
    }
  }

  private begin(): void {
    const { world } = this;
    const wave = ++this.wave;
    this.state = 'fight';
    world.robots.hpScale = Math.min(3.4, 1 + 0.09 * (wave - 1));
    world.robots.speedScale = Math.min(1.32, 1 + 0.018 * (wave - 1));
    const bossTurn = wave % WAVES.bossEvery === 0;
    const boss = bossTurn && !world.demo ? BOSSES[(wave / WAVES.bossEvery - 1) % BOSSES.length]! : null;
    world.bus.emit('wave:start', { wave, boss: boss?.kind ?? null });
    if (boss) {
      const lap = Math.floor((wave / WAVES.bossEvery - 1) / BOSSES.length);
      // Entra por el lado opuesto al jugador, siempre a la vista de la cámara.
      const z = world.player.z > -1 ? -7.5 : 6.5;
      world.robots.spawnBoss(boss.kind, clamp(world.player.x, -5, 5), z, 1 + 0.55 * lap + 0.02 * wave);
      this.groups = boss.escort.map(parse);
      if (lap > 0) this.groups.push(...this.budget(6 + lap * 4));
      this.nextGroup = 5;
    } else {
      this.groups = SCRIPT[wave]?.map(parse) ?? this.budget(12 + wave * 3.6);
      this.nextGroup = 0;
    }
  }

  /** A partir del guion: grupos aleatorios con coste y élites crecientes. */
  private budget(points: number): Unit[][] {
    const eliteChance = Math.min(0.4, 0.05 * Math.max(0, this.wave - 5));
    const units: Unit[] = [];
    let snipers = 0;
    let tanks = 0;
    while (points > 0) {
      let kind = pick<MinionKind>(['drone', 'drone', 'drone', 'kamikaze', 'kamikaze', 'kamikaze', 'sniper', 'tank']);
      // Demasiados tiradores o muros a la vez no son difíciles: son injustos.
      if ((kind === 'sniper' && ++snipers > 2 + this.wave / 5) || (kind === 'tank' && ++tanks > 1 + this.wave / 4)) kind = 'drone';
      const elite = chance(eliteChance);
      points -= COST[kind] * (elite ? 2 : 1);
      units.push({ kind, elite });
    }
    shuffle(units);
    const size = clamp(Math.round(3 + this.wave * 0.25), 4, 7);
    const out: Unit[][] = [];
    for (let i = 0; i < units.length; i += size) out.push(units.slice(i, i + size));
    return out;
  }

  /** Hace aparecer un grupo junto, en el perímetro y lejos del jugador. */
  private enter(group: Unit[]): void {
    const { player: p, robots } = this.world;
    const mx = ARENA.halfW - 1.7;
    const mz = ARENA.halfD - 1.7;
    let best = { x: mx, z: 0, side: 1, score: -Infinity };
    for (let i = 0; i < 14; i++) {
      const side = i % 2;
      const x = side ? (chance(0.5) ? mx : -mx) : rand(-mx, mx);
      const z = side ? rand(-mz, mz) : chance(0.5) ? mz : -mz;
      const d = Math.hypot(x - p.x, z - p.z);
      // Ni encima del jugador ni en la otra punta del mapa.
      const score = d < 7 ? d - 20 : -Math.abs(d - PLAYER.range * 1.25) + rand(0, 5);
      if (score > best.score) best = { x, z, side, score };
    }
    group.forEach((u, i) => {
      const o = (i - (group.length - 1) / 2) * 1.8;
      const x = clamp(best.x + (best.side ? rand(-0.5, 0.5) : o), -mx, mx);
      const z = clamp(best.z + (best.side ? o : rand(-0.5, 0.5)), -mz, mz);
      robots.spawn(u.kind, x, z, u.elite);
    });
  }

  private clear(): void {
    const { world } = this;
    this.state = 'rest';
    this.timer = WAVES.intermission;
    world.player.heal(PLAYER.waveHeal);
    world.crates.refill();
    world.bus.emit('wave:clear', { wave: this.wave, bonus: ScoreSystem.waveBonus(this.wave) });
  }
}

const parse = (text: string): Unit[] =>
  [...text].map((c) => ({ kind: LETTER[c.toLowerCase()] as MinionKind, elite: c !== c.toLowerCase() }));
