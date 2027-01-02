import { PLAYER, WAVES } from '../game/config';
import type { BossKind, LimbKind, MinionKind, RobotKind } from '../game/config';
import { firstWave, turnOf } from '../game/level';
import type { Level, SectorId } from '../game/level';
import { chance, clamp, pick, rand, shuffle } from '../game/math';
import type { World } from '../game/World';
import { ScoreSystem } from './ScoreSystem';

interface Unit {
  kind: Recruit;
  elite: boolean;
}

/** Los que llegan por el portal; un fragmento solo sale de un Divisor. */
type Recruit = Exclude<MinionKind, 'shard'>;

const LETTER: Record<string, Recruit> = {
  d: 'drone', k: 'kamikaze', s: 'sniper', t: 'tank',
  h: 'hound', p: 'spider', c: 'cyborg', m: 'medic', g: 'ghost', u: 'turret',
  v: 'splitter', b: 'bomber', l: 'drill', e: 'tesla', a: 'aegis', i: 'magnet',
  r: 'ronin', y: 'biker', j: 'hacker', x: 'mirage', w: 'leech', z: 'watcher',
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
  // Nivel 2: la estación tiene sus propias máquinas.
  10: ['vv', 'bdd', 'vbh', 'vvbc'],
  11: ['ll', 'ee', 'lkkk', 'eelv', 'vcch'],
  13: ['acc', 'bbg', 'ass', 'avvb', 'ggld'],
  14: ['ihh', 'lli', 'Vaee', 'iBbv', 'eekkc'],
  // Nivel 3: la gente de Barrio Cero.
  16: ['rhh', 'www', 'rrcc', 'wwwrk', 'Rrww', 'rkkcc'],
  17: ['ydd', 'jhhw', 'yyd', 'jrrk', 'Yjww', 'yyrk'],
  19: ['xww', 'xggd', 'yyrr', 'xjww', 'Xrrh', 'xmcjg'],
  20: ['zrr', 'zssw', 'yyzh', 'xzjww', 'Zrrj', 'zRxyw'],
};

/**
 * `arena` = se le espera en su sitio y se libra a puerta cerrada, sin puentes.
 * `pace` = segundos entre un grupo de escolta y el siguiente.
 */
const BOSSES: readonly { kind: BossKind; escort: readonly string[]; arena?: boolean; pace?: number }[] = [
  { kind: 'colossus', escort: ['dd'] },
  { kind: 'hydra', escort: ['hh', 'sk'] },
  { kind: 'mothership', escort: ['dd', 'cc'] },
  { kind: 'titan', escort: ['dd', 'll'] },
  { kind: 'leviathan', escort: ['dd', 'kk', 'vd', 'kkd', 'bd', 'kv', 'ddd'], arena: true, pace: 13 },
  { kind: 'convoy', escort: ['rh', 'yj', 'rr', 'jy'], arena: true, pace: 17 },
  { kind: 'shogun', escort: ['ww', 'r', 'jw', 'x', 'rw', 'y'], arena: true, pace: 15 },
];
/** Piezas que trae cada jefe. */
const LIMBS_OF: Partial<Record<BossKind, readonly LimbKind[]>> = {
  leviathan: ['vertebra', 'stinger'],
  convoy: ['gatling', 'howitzer', 'barracks'],
  shogun: ['hand'],
};
const bossOf = (wave: number): (typeof BOSSES)[number] | null =>
  wave % WAVES.bossEvery === 0 ? BOSSES[(wave / WAVES.bossEvery - 1) % BOSSES.length]! : null;

const COST: Record<Recruit, number> = {
  drone: 1, kamikaze: 2, hound: 2, sniper: 3, spider: 3, cyborg: 3, ghost: 3, medic: 3, turret: 4, tank: 4,
  tesla: 2, splitter: 3, bomber: 3, drill: 3, aegis: 4, magnet: 4,
  leech: 1, biker: 3, watcher: 3, ronin: 4, hacker: 4, mirage: 4,
};

/** Cuántos de cada tipo pueden venir en una oleada: demasiados tiradores o muros a la vez no son difíciles, son injustos. */
const LIMIT: Partial<Record<Recruit, (wave: number) => number>> = {
  sniper: (w) => 2 + w / 5,
  tank: (w) => 1 + w / 4,
  spider: (w) => 2 + w / 7,
  cyborg: (w) => 3 + w / 5,
  ghost: (w) => 2 + w / 6,
  medic: (w) => 1 + w / 9,
  turret: (w) => 1 + w / 9,
  splitter: (w) => 3 + w / 6,
  bomber: (w) => 2 + w / 8,
  drill: (w) => 2 + w / 8,
  tesla: (w) => (w < 20 ? 2 : 4),
  aegis: (w) => 1 + w / 14,
  magnet: (w) => 1 + w / 14,
  ronin: (w) => 1 + w / 16,
  biker: (w) => 2 + w / 16,
  hacker: (w) => 1 + w / 22,
  mirage: (w) => 1 + w / 44,
  watcher: (w) => 1 + w / 18,
  leech: (w) => 2 + w / 8,
};

/** Lo que más se ve en cada distrito cuando se acaba el guion. */
const LOCALS: Record<SectorId, readonly Recruit[]> = {
  plaza: ['drone', 'hound', 'cyborg'],
  neon: ['cyborg', 'ghost', 'kamikaze'],
  helipuerto: ['drone', 'sniper', 'turret'],
  fundicion: ['tank', 'spider', 'kamikaze'],
  muelles: ['ghost', 'sniper', 'hound'],
  jardin: ['medic', 'hound', 'spider'],
  hangar: ['splitter', 'bomber', 'drone'],
  montaje: ['drill', 'splitter', 'tesla'],
  solar: ['tesla', 'sniper', 'bomber'],
  criolab: ['aegis', 'ghost', 'bomber'],
  nucleo: ['magnet', 'aegis', 'drill'],
  mercado: ['ronin', 'leech', 'cyborg'],
  anden: ['biker', 'hacker', 'hound'],
  club: ['mirage', 'ghost', 'biker'],
  azoteas: ['watcher', 'sniper', 'leech'],
  cima: ['ronin', 'hacker', 'watcher'],
};
const EVERYONE = Object.keys(COST) as Recruit[];
/** Robots que estrena cada nivel: hasta que se los conoce allí, no salen en los demás. */
const DEBUTS: readonly (readonly Recruit[])[] = [
  [],
  ['splitter', 'bomber', 'drill', 'tesla', 'aegis', 'magnet'],
  ['ronin', 'biker', 'hacker', 'mirage', 'leech', 'watcher'],
];
const knownAt = (level: Level): Recruit[] => EVERYONE.filter((k) => !DEBUTS.some((d, i) => i > level.index && d.includes(k)));
/** Cuántos parásitos llegan de una vez. */
const SWARM = 3;

/** Todos los robots que pueden salir en un nivel durante la primera vuelta. */
export const castOf = (level: Level): RobotKind[] => {
  const first = firstWave(level);
  const cast: RobotKind[] = knownAt(level);
  // Lo que sale de otros robots: los trozos del Divisor y las copias del Espejismo.
  if (cast.includes('splitter')) cast.push('shard');
  if (cast.includes('mirage')) cast.push('echo');
  for (let w = first; w < first + level.route.length; w++) {
    const boss = bossOf(w);
    if (!boss) continue;
    cast.push(boss.kind);
    cast.push(...LIMBS_OF[boss.kind] ?? []);
  }
  return cast;
};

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
  /** Segundos entre dos grupos, si no se limpia antes el que hay. */
  private pace = 0;

  constructor(private readonly world: World) {
    // Sin jefe, su escolta no llega a salir.
    world.bus.on('boss:kill', () => {
      this.groups = [];
    });
  }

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
    return this.groups.reduce((n, g) => n + g.length, this.world.robots.count);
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
      if (sectors.arrived || (this.timer <= 0 && !bossOf(this.wave + 1)?.arena)) this.begin();
    } else if (this.state === 'fight') {
      this.nextGroup -= dt;
      const next = this.groups[0];
      if (next) {
        const calm = robots.count <= (robots.boss ? 0 : 1);
        if ((this.nextGroup <= 0 || calm) && robots.room >= next.length) {
          this.groups.shift();
          this.enter(next);
          this.nextGroup = this.pace;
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
    const boss = world.demo ? null : bossOf(wave);
    this.pace = boss?.pace ?? clamp(8 - wave * 0.3, 3.5, 8);
    world.bus.emit('wave:start', { wave, boss: boss?.kind ?? null, sector: world.sectors.target });
    if (boss) {
      if (boss.arena) world.sectors.seal();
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
    const { lap, level } = turnOf(wave);
    const everyone = lap > 0 ? EVERYONE : knownAt(level);
    const count = new Map<Recruit, number>();
    const units: Unit[] = [];
    while (points > 0) {
      let kind = chance(0.5) ? pick(locals) : pick(everyone);
      const n = count.get(kind) ?? 0;
      if (n >= (LIMIT[kind]?.(wave) ?? Infinity)) kind = chance(0.6) ? 'drone' : 'kamikaze';
      count.set(kind, (count.get(kind) ?? 0) + 1);
      const elite = chance(eliteChance);
      const swarm = kind === 'leech' ? SWARM : 1;
      points -= COST[kind] * swarm * (elite ? 2 : 1);
      for (let i = 0; i < swarm; i++) units.push({ kind, elite });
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
    // La siguiente oleada es de otro nivel: la pondrá en marcha `World.travel()`.
    if (world.sectors.leaving) this.state = 'idle';
    else world.crates.refill(world.sectors.target);
  }
}

const parse = (text: string): Unit[] =>
  [...text].map((c) => ({ kind: LETTER[c.toLowerCase()] as Recruit, elite: c !== c.toLowerCase() }));
