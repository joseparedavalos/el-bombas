import { PLAYER, WAVES } from '../game/config';
import type { BossKind, MinionKind } from '../game/config';
import type { SectorId } from '../game/level';
import { chance, clamp, pick, rand, shuffle } from '../game/math';
import type { World } from '../game/World';
import { ScoreSystem } from './ScoreSystem';

interface Unit {
  kind: MinionKind;
  elite: boolean;
}

const LETTER: Record<string, MinionKind> = {
  d: 'drone', k: 'kamikaze', s: 'sniper', t: 'tank',
  h: 'hound', p: 'spider', c: 'cyborg', m: 'medic', g: 'ghost', u: 'turret',
};

/**
 * Primeras oleadas a mano: cada una presenta un robot nuevo o una mezcla
 * nueva. Una cadena = un grupo que entra junto; mayúscula = élite.
 */
const SCRIPT: Record<number, readonly string[]> = {
  1: ['dd', 'ddd', 'hh'],
  2: ['kk', 'cc', 'ddhh', 'ckk'],
  4: ['pp', 'kkkd', 'thh', 'pcdd'],
  5: ['gg', 'ssd', 'hhkk', 'gtc'],
  7: ['mcc', 'hhhd', 'uss', 'mtkk'],
  8: ['ucc', 'gghh', 'Tmk', 'Ddddss'],
};

const BOSSES: readonly { kind: BossKind; escort: readonly string[] }[] = [
  { kind: 'colossus', escort: ['dd'] },
  { kind: 'hydra', escort: ['hh', 'sk'] },
  { kind: 'mothership', escort: ['dd', 'cc'] },
];

const COST: Record<MinionKind, number> = {
  drone: 1, kamikaze: 2, hound: 2, sniper: 3, spider: 3, cyborg: 3, ghost: 3, medic: 3, turret: 4, tank: 4,
};

/** Cuántos de cada tipo pueden venir en una oleada: demasiados tiradores o muros a la vez no son difíciles, son injustos. */
const LIMIT: Partial<Record<MinionKind, (wave: number) => number>> = {
  sniper: (w) => 2 + w / 5,
  tank: (w) => 1 + w / 4,
  spider: (w) => 2 + w / 7,
  cyborg: (w) => 3 + w / 5,
  ghost: (w) => 2 + w / 6,
  medic: (w) => 1 + w / 9,
  turret: (w) => 1 + w / 9,
};

/** Lo que más se ve en cada distrito cuando se acaba el guion. */
const LOCALS: Record<SectorId, readonly MinionKind[]> = {
  plaza: ['drone', 'hound', 'cyborg'],
  neon: ['cyborg', 'ghost', 'kamikaze'],
  helipuerto: ['drone', 'sniper', 'turret'],
  fundicion: ['tank', 'spider', 'kamikaze'],
  muelles: ['ghost', 'sniper', 'hound'],
  jardin: ['medic', 'hound', 'spider'],
  hangar: ['drone', 'hound', 'cyborg'],
  montaje: ['cyborg', 'tank', 'kamikaze'],
  solar: ['sniper', 'hound', 'turret'],
  criolab: ['ghost', 'spider', 'medic'],
  nucleo: ['tank', 'ghost', 'spider'],
};
const EVERYONE = Object.keys(COST) as MinionKind[];

/**
 * Oleadas progresivas: guion inicial, presupuesto creciente después y un
 * mini-jefe cada tres. Cada una se libra en un distrito; empieza al llegar.
 */
export class WaveSystem {
  wave = 0;
  private state: 'idle' | 'rest' | 'travel' | 'fight' = 'idle';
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
    const { sectors, robots } = this.world;
    if (this.state === 'rest') {
      this.timer -= dt;
      if (this.timer > 0) return;
      this.state = 'travel';
      this.timer = WAVES.travel;
    }
    if (this.state === 'travel') {
      this.timer -= dt;
      if (sectors.arrived || this.timer <= 0) this.begin();
    } else if (this.state === 'fight') {
      this.nextGroup -= dt;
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
    world.sectors.guiding = false;
    world.robots.hpScale = Math.min(3.4, 1 + 0.09 * (wave - 1));
    world.robots.speedScale = Math.min(1.32, 1 + 0.018 * (wave - 1));
    const bossTurn = wave % WAVES.bossEvery === 0;
    const boss = bossTurn && !world.demo ? BOSSES[(wave / WAVES.bossEvery - 1) % BOSSES.length]! : null;
    world.bus.emit('wave:start', { wave, boss: boss?.kind ?? null, sector: world.sectors.target });
    if (boss) {
      const lap = Math.floor((wave / WAVES.bossEvery - 1) / BOSSES.length);
      const at = world.sectors.spot(7.5, true);
      world.robots.spawnBoss(boss.kind, at.x, at.z, 1 + 0.55 * lap + 0.02 * wave);
      this.groups = boss.escort.map(parse);
      if (lap > 0) this.groups.push(...this.budget(6 + lap * 4));
      this.nextGroup = 5;
    } else {
      this.groups = SCRIPT[wave]?.map(parse) ?? this.budget(12 + wave * 3.4);
      this.nextGroup = 0;
    }
  }

  /** A partir del guion: grupos aleatorios con coste y élites crecientes, con acento local. */
  private budget(points: number): Unit[][] {
    const { wave } = this;
    const eliteChance = Math.min(0.4, 0.05 * Math.max(0, wave - 5));
    const locals = LOCALS[this.world.sectors.target.id];
    const count = new Map<MinionKind, number>();
    const units: Unit[] = [];
    while (points > 0) {
      let kind = chance(0.5) ? pick(locals) : pick(EVERYONE);
      const n = count.get(kind) ?? 0;
      if (n >= (LIMIT[kind]?.(wave) ?? Infinity)) kind = chance(0.6) ? 'drone' : 'kamikaze';
      count.set(kind, (count.get(kind) ?? 0) + 1);
      const elite = chance(eliteChance);
      points -= COST[kind] * (elite ? 2 : 1);
      units.push({ kind, elite });
    }
    shuffle(units);
    const size = clamp(Math.round(3 + wave * 0.25), 4, 7);
    const out: Unit[][] = [];
    for (let i = 0; i < units.length; i += size) out.push(units.slice(i, i + size));
    return out;
  }

  /** Hace aparecer un grupo junto, a tiro de piedra del jugador pero no encima. */
  private enter(group: Unit[]): void {
    const { player: p, robots, sectors } = this.world;
    const at = sectors.spot(PLAYER.range * 1.2);
    const l = Math.hypot(at.x - p.x, at.z - p.z) || 1;
    // En fila perpendicular a la línea que los une con el jugador.
    const sx = (at.z - p.z) / l;
    const sz = -(at.x - p.x) / l;
    group.forEach((u, i) => {
      const o = (i - (group.length - 1) / 2) * 1.8;
      robots.spawn(u.kind, at.x + sx * o + rand(-0.4, 0.4), at.z + sz * o + rand(-0.4, 0.4), u.elite);
    });
  }

  private clear(): void {
    const { world } = this;
    this.state = 'rest';
    this.timer = WAVES.intermission;
    world.player.heal(PLAYER.waveHeal);
    world.bus.emit('wave:clear', { wave: this.wave, bonus: ScoreSystem.waveBonus(this.wave) });
    world.sectors.advance(this.wave);
    world.crates.refill(world.sectors.target);
  }
}

const parse = (text: string): Unit[] =>
  [...text].map((c) => ({ kind: LETTER[c.toLowerCase()] as MinionKind, elite: c !== c.toLowerCase() }));
