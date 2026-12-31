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
  mega: { radius: 5.2, damage: 170 },
} as const;

export const SPEED_STEP = 0.08;
export const MAX_SPEED_LEVEL = 5;
export const MAX_SHIELD = 3;

export type MinionKind =
  | 'drone' | 'kamikaze' | 'sniper' | 'tank'
  | 'hound' | 'spider' | 'cyborg' | 'medic' | 'ghost' | 'turret';
export type BossKind = 'colossus' | 'hydra' | 'mothership';
export type RobotKind = MinionKind | BossKind;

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
  colossus: { hp: 3000, speed: 1.9, radius: 1.45, height: 3, score: 2000, color: 0xff6a1f },
  hydra: { hp: 4800, speed: 1.5, radius: 1.5, height: 2.6, score: 2500, color: 0x3dffa0 },
  mothership: { hp: 6800, speed: 2.6, radius: 1.7, height: 2.8, score: 3000, color: 0xff3d8b },
};

export const BOSS_NAMES: Record<BossKind, string> = {
  colossus: 'COLOSO',
  hydra: 'HIDRA',
  mothership: 'NODRIZA',
};

export const isBossKind = (k: RobotKind): k is BossKind => k in BOSS_NAMES;

export const ELITE = { hp: 2.2, speed: 1.12, scale: 1.24, score: 2.5, color: 0xffd04a } as const;

export const BLASTS = {
  barrel: { radius: 2.7, damage: 70 },
  kamikaze: { radius: 2.6, damage: 65, playerDamage: 22 },
  mine: { radius: 2.1, damage: 70, playerDamage: 18 },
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
} as const;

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
