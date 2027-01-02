import type { PowerKind } from '../entities/PowerUp';

/*
 * Todos los números que definen cómo se siente "El Bombas".
 * Distancias en metros (1 unidad de three.js), tiempos en segundos.
 */

/** Lado de una celda del mapa. El plano de los distritos está en `level.ts`. */
export const CELL = 1.5;
/** Velocidad a la que arrastran las cintas transportadoras. */
export const BELT_SPEED = 2.2;

export const PLAYER = {
  radius: 0.45,
  hp: 100,
  speed: 6.3,
  accel: 16,
  /** Alcance máximo del lanzador. */
  range: 8.5,
  dashSpeed: 25,
  dashTime: 0.17,
  dashInvuln: 0.3,
  dashCooldown: 1.2,
  /** Lo que se puede alargar un dash para salvar un canal. Nunca se salta al vacío. */
  vault: 1.4,
  hurtInvuln: 0.7,
  waveHeal: 15,
} as const;

export const BOMB = {
  base: 4,
  maxCount: 10,
  radius: 2.6,
  radiusStep: 0.36,
  maxRadiusLevel: 6,
  fuse: 4.5,
  /** A partir de aquí el anillo pasa a rojo pulsante. */
  urgent: 1.25,
  damage: 60,
  /** Fracción del daño que llega al borde exacto del anillo. */
  edgeFalloff: 0.7,
  /** Bonus por estar pegada al robot. */
  stuckBonus: 1.35,
  throwCooldown: 0.17,
  chainDelay: 0.09,
  /** Cada eslabón de la cadena suma este porcentaje de daño… */
  chainDamage: 0.3,
  /** …hasta este tope. */
  chainDamageMax: 2.5,
  /** Sobrecarga: multiplicador extra por cada bomba adicional en el mismo robot. */
  overload: 0.6,
  overloadBossMax: 1.7,
  selfDamage: 12,
  /** Mecha que le queda, como mucho, a la que devuelve un Ronin. */
  returned: 1.5,
  mega: { radius: 5.2, damage: 170 },
} as const;

export const SPEED_STEP = 0.08;
export const MAX_SPEED_LEVEL = 5;
export const MAX_SHIELD = 3;

export type MinionKind =
  | 'drone' | 'kamikaze' | 'sniper' | 'tank'
  | 'hound' | 'spider' | 'cyborg' | 'medic' | 'ghost' | 'turret'
  | 'splitter' | 'shard' | 'bomber' | 'drill' | 'tesla' | 'aegis' | 'magnet'
  | 'ronin' | 'biker' | 'hacker' | 'mirage' | 'leech' | 'watcher';
export type BossKind = 'colossus' | 'hydra' | 'mothership' | 'titan' | 'leviathan' | 'convoy' | 'shogun';
/**
 * Piezas de un jefe y copias de otro robot: se les apunta y se destruyen como
 * a cualquiera, pero no cuentan como enemigos sueltos.
 */
export type WagonKind = 'gatling' | 'howitzer' | 'barracks';
export type LimbKind = 'vertebra' | 'stinger' | 'echo' | 'hand' | WagonKind;
export type RobotKind = MinionKind | BossKind | LimbKind;

export interface RobotStats {
  hp: number;
  speed: number;
  radius: number;
  height: number;
  score: number;
  /** Color emisivo característico: identifica al arquetipo de un vistazo. */
  color: number;
}

export const ROBOTS: Record<RobotKind, RobotStats> = {
  drone: { hp: 38, speed: 4.5, radius: 0.5, height: 1.5, score: 50, color: 0xb6ff3a },
  kamikaze: { hp: 38, speed: 4.7, radius: 0.48, height: 1.2, score: 75, color: 0xff3524 },
  sniper: { hp: 70, speed: 2.7, radius: 0.55, height: 2, score: 120, color: 0xe04bff },
  tank: { hp: 250, speed: 1.55, radius: 0.95, height: 1.7, score: 250, color: 0x4a8cff },
  hound: { hp: 56, speed: 5.6, radius: 0.5, height: 1.05, score: 90, color: 0xdcf1ff },
  spider: { hp: 100, speed: 3.1, radius: 0.62, height: 0.95, score: 130, color: 0x9a5cff },
  cyborg: { hp: 105, speed: 3.5, radius: 0.5, height: 1.85, score: 140, color: 0xff4a6e },
  medic: { hp: 72, speed: 3.6, radius: 0.5, height: 1.7, score: 150, color: 0x35ff86 },
  ghost: { hp: 84, speed: 4.5, radius: 0.48, height: 1.8, score: 170, color: 0x9ffff0 },
  turret: { hp: 170, speed: 0, radius: 0.72, height: 1.5, score: 160, color: 0xffee58 },
  splitter: { hp: 125, speed: 3.1, radius: 0.66, height: 1.2, score: 110, color: 0xff78dc },
  shard: { hp: 44, speed: 4.3, radius: 0.4, height: 0.72, score: 50, color: 0xff78dc },
  bomber: { hp: 120, speed: 2.9, radius: 0.6, height: 1.75, score: 170, color: 0xff6234 },
  drill: { hp: 140, speed: 3.3, radius: 0.64, height: 1.2, score: 180, color: 0xffa22e },
  tesla: { hp: 92, speed: 3.5, radius: 0.5, height: 1.9, score: 150, color: 0xf2ff7a },
  aegis: { hp: 170, speed: 2.4, radius: 0.72, height: 1.5, score: 220, color: 0x4f9dff },
  magnet: { hp: 235, speed: 2.2, radius: 0.8, height: 1.8, score: 240, color: 0x8a74ff },
  ronin: { hp: 84, speed: 3.5, radius: 0.5, height: 1.9, score: 200, color: 0xff2a4a },
  biker: { hp: 54, speed: 8.2, radius: 0.62, height: 1.3, score: 180, color: 0xff7a1f },
  hacker: { hp: 74, speed: 2.9, radius: 0.5, height: 1.85, score: 210, color: 0xff2bd6 },
  mirage: { hp: 84, speed: 3.9, radius: 0.5, height: 1.9, score: 220, color: 0x58d8ff },
  echo: { hp: 1, speed: 3.9, radius: 0.5, height: 1.9, score: 10, color: 0x58d8ff },
  leech: { hp: 16, speed: 4.5, radius: 0.36, height: 0.6, score: 45, color: 0xb9ff1f },
  watcher: { hp: 58, speed: 3.6, radius: 0.62, height: 1.1, score: 190, color: 0xffe9a8 },
  colossus: { hp: 3000, speed: 1.9, radius: 1.45, height: 3, score: 2000, color: 0xff6a1f },
  hydra: { hp: 4800, speed: 1.5, radius: 1.5, height: 2.6, score: 2500, color: 0x3dffa0 },
  mothership: { hp: 5700, speed: 2.6, radius: 1.7, height: 2.8, score: 3000, color: 0xff3d8b },
  titan: { hp: 5200, speed: 2.1, radius: 1.45, height: 3, score: 3500, color: 0x46b8ff },
  leviathan: { hp: 3200, speed: 4.6, radius: 1.15, height: 1.7, score: 5000, color: 0xb8ff2e },
  vertebra: { hp: 500, speed: 0, radius: 0.85, height: 1.4, score: 200, color: 0xb8ff2e },
  stinger: { hp: 400, speed: 0, radius: 0.62, height: 1.1, score: 200, color: 0xb8ff2e },
  convoy: { hp: 2700, speed: 28, radius: 1.35, height: 2.7, score: 4500, color: 0xffae2b },
  gatling: { hp: 420, speed: 0, radius: 1.35, height: 2.5, score: 250, color: 0xffae2b },
  howitzer: { hp: 420, speed: 0, radius: 1.35, height: 2.5, score: 250, color: 0xffae2b },
  barracks: { hp: 420, speed: 0, radius: 1.35, height: 2.5, score: 250, color: 0xffae2b },
  shogun: { hp: 3600, speed: 0, radius: 2, height: 3.6, score: 8000, color: 0xff2a3c },
  hand: { hp: 900, speed: 0, radius: 1.35, height: 1.7, score: 400, color: 0xff2a3c },
};

export const BOSS_NAMES: Record<BossKind, string> = {
  colossus: 'COLOSO',
  hydra: 'HIDRA',
  mothership: 'NODRIZA',
  titan: 'TITÁN',
  leviathan: 'LEVIATÁN',
  convoy: 'CONVOY',
  shogun: 'SHOGUN',
};

export const isBossKind = (k: RobotKind): k is BossKind => k in BOSS_NAMES;
const LIMBS: readonly RobotKind[] = ['vertebra', 'stinger', 'echo', 'gatling', 'howitzer', 'barracks', 'hand'];
export const isLimbKind = (k: RobotKind): k is LimbKind => LIMBS.includes(k);

export const ELITE = { hp: 2.2, speed: 1.12, scale: 1.24, score: 2.5, color: 0xffd04a } as const;

/** Bomba pirateada por un Hacker: rueda hacia el jugador a esta velocidad, con esta mecha y este daño. */
export const HACK = { speed: 3.3, fuse: 2.7, damage: 18 } as const;

/** Charcos: lo que chisporrotean antes de dar corriente, lo que dura y lo que descansan. */
export const PUDDLE = { warn: 0.42, live: 1.2, rest: 1.8, jolt: { player: 12, robot: 75, stun: 1.2 } } as const;

/** Pista de baile del club: avisa dos tiempos, descarga uno y repite cada ocho (128 pulsaciones por minuto). */
export const BEAT = { bpm: 128, first: 2.2, every: 3.75, warn: 1.05, live: 0.47, jolt: { player: 12, robot: 60, stun: 0.9 } } as const;

/** Trenes del andén. Medidas en metros; `car` incluye el enganche y `half` es la media anchura. */
export const TRAIN = {
  speed: 32, cars: 5, car: 7.4, half: 1.25, height: 2.8,
  warn: 2.1, every: [4.5, 8.5], damage: 30, robot: 320,
} as const;

export const BLASTS = {
  barrel: { radius: 2.7, damage: 70 },
  kamikaze: { radius: 2.6, damage: 65, playerDamage: 22 },
  /** Bomba del Demoledor: hiere a cualquiera, también a los suyos. */
  charge: { radius: 2.3, damage: 60, playerDamage: 20 },
  meteor: { radius: 2.2, damage: 75, playerDamage: 16 },
  /** Rayo de la tormenta. */
  bolt: { radius: 1.9, damage: 110, playerDamage: 18 },
  /** Vértebra del Leviatán al reventar: solo castiga a las vecinas. */
  vertebra: { radius: 2.4, damage: 70, playerDamage: 0 },
  /** Vagón del Convoy al reventar: abolla a los que lleva enganchados. */
  wagon: { radius: 3.4, damage: 90, playerDamage: 0 },
  mine: { radius: 2.1, damage: 70, playerDamage: 18 },
  /** Parásito: al morir, o cuando se le acaba la cuenta agarrado a alguien. */
  leech: { radius: 1.6, damage: 42, playerDamage: 16 },
} as const;

export const WAVES = {
  firstDelay: 1.6,
  intermission: 3.2,
  bossEvery: 3,
  spawnTime: 1.05,
  /** Tope de robots vivos a la vez (rendimiento en móvil y legibilidad). */
  maxAlive: 15,
  /** Si en este tiempo no se llega al siguiente distrito, la oleada sale al encuentro. */
  travel: 24,
  /** A más distancia que esta, un robot se teletransporta junto al jugador. */
  leash: 25,
  /** Tras la última oleada de un nivel sin nave de salida, lo que se tarda en darlo por ganado. */
  outro: 3.6,
} as const;

/** Mejoras con las que se empieza en cada nivel si se entra directamente desde el menú. */
export const KITS: readonly (readonly PowerKind[])[] = [
  [],
  ['bomb', 'bomb', 'radius', 'radius', 'speed', 'shield'],
  ['bomb', 'bomb', 'bomb', 'radius', 'radius', 'radius', 'speed', 'speed', 'shield', 'shield', 'mega'],
];

export const CRATES = {
  /** Celdas de suelo por cada caja y por cada barril de un distrito. */
  perCrate: 13,
  perBarrel: 48,
  dropChance: 0.16,
  /** Tras tantas cajas sin premio, la siguiente lo garantiza. */
  pity: 7,
} as const;

export const COMBO = {
  window: 3.4,
  /** Acciones necesarias para subir un punto de multiplicador. */
  perLevel: 4,
  maxMultiplier: 10,
} as const;

/** Paleta compartida por modelos, efectos e interfaz. */
export const PAL = {
  orange: 0xff7a1a,
  orangeDeep: 0xc9430c,
  cream: 0xf4ead6,
  navy: 0x202a3f,
  graphite: 0x343c4b,
  steel: 0x8b98ad,
  dark: 0x12161f,
  black: 0x080a0e,
  cyan: 0x2ff0ff,
  amber: 0xffae1c,
  yellow: 0xffc928,
  red: 0xff2a36,
  gold: 0xffd04a,
  white: 0xffffff,
} as const;
