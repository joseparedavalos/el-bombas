import type { Bomb } from '../entities/Bomb';
import type { PowerKind } from '../entities/PowerUp';
import type { Robot } from '../entities/robots/Robot';
import type { RGB } from '../gfx/batches';
import type { Blast } from '../systems/BombSystem';
import type { Bridge, Level, Puddle, Sector, Track } from './level';

/** Lo que un robot anuncia antes o durante sus ataques. */
export type AlertKind =
  | 'aim' | 'lock' | 'shoot' | 'arm' | 'tick' | 'windup' | 'slam' | 'charge' | 'stun' | 'mortar' | 'burst' | 'summon'
  | 'crouch' | 'leap' | 'dodge' | 'lay' | 'heal' | 'cloak' | 'reveal' | 'slash' | 'beam'
  | 'roll' | 'split' | 'dig' | 'erupt' | 'spark' | 'arc' | 'dome' | 'shatter' | 'pull' | 'dive' | 'breach' | 'roar' | 'bare'
  | 'draw' | 'parry' | 'rev' | 'hack' | 'swap' | 'latch' | 'shake' | 'spot' | 'alarm'
  | 'horn' | 'brake' | 'open' | 'salvo' | 'rattle'
  | 'gong' | 'grip' | 'smash' | 'swipe' | 'mask' | 'rebuild';

/**
 * La simulación solo emite hechos; efectos, audio, puntuación e interfaz
 * se suscriben. Así ninguna mecánica depende de cómo se ve o se oye.
 */
export interface GameEvents {
  'bomb:throw': { bomb: Bomb; x: number; y: number; z: number; heading: number };
  'bomb:stick': { bomb: Bomb; on: 'robot' | 'ground' | 'block' };
  'bomb:beep': { bomb: Bomb; urgency: number };
  'bomb:denied': object;
  'bomb:detonate': { count: number };
  /** Se ha ido por el abismo. */
  'bomb:lost': { bomb: Bomb };
  'blast': Blast;
  'chain:step': { count: number; x: number; z: number };
  'chain:end': { count: number; kills: number; x: number; z: number };
  'overload': { count: number; robot: Robot };
  /** Un Imán le tuerce el vuelo. */
  'bomb:lure': { bomb: Bomb; robot: Robot };
  /** Un Ronin la devuelve de un tajo. */
  'bomb:bat': { bomb: Bomb; robot: Robot };
  /** Un Hacker se hace con ella, y deja de tenerla si cae antes de que estalle. */
  'bomb:hack': { bomb: Bomb; robot: Robot };
  'bomb:free': { bomb: Bomb };
  /** Una cúpula para la bomba, o encaja una explosión. */
  'dome:stop': { robot: Robot; x: number; y: number; z: number };
  'dome:hit': { robot: Robot };

  'robot:spawn': { robot: Robot };
  'robot:hit': { robot: Robot; amount: number; blocked: boolean };
  /** `fell` = lo tiró una explosión al vacío, a la lava o al agua. */
  'robot:kill': { robot: Robot; chainDepth: number; x: number; z: number; fell: boolean };
  'robot:alert': { robot: Robot; kind: AlertKind };
  'mine:arm': { x: number; z: number };
  'mine:tick': { x: number; z: number };
  /** Un meteoro o un rayo viene de camino. */
  'sky:fall': { kind: 'meteor' | 'bolt'; x: number; z: number; time: number };
  /** Salta la chispa en un charco y, al momento, le pasa la corriente. */
  'puddle:spark': { puddle: Puddle };
  'puddle:live': { puddle: Puddle };
  /** Un dibujo del suelo avisa de que va a dar corriente, y la da. */
  'panels:warn': { x: number; z: number; time: number };
  'panels:live': { x: number; z: number };
  /** Un tajo del Shogun cruza la arena de `a` a `b`. */
  'blade:fall': { ax: number; az: number; bx: number; bz: number };
  /** Un tren se anuncia y, luego, pasa junto al jugador durante `time` segundos. */
  'train:warn': { track: Track; time: number };
  'train:pass': { track: Track; time: number };

  'crate:break': { x: number; z: number; barrel: boolean };
  'crate:land': { x: number; z: number };
  'projectile:block': { x: number; y: number; z: number; color: RGB };

  'power:spawn': { kind: PowerKind; x: number; z: number };
  'power:pick': { kind: PowerKind; label: string; x: number; z: number };

  'player:dash': { x: number; z: number; dx: number; dz: number };
  'player:hurt': { amount: number; hp: number; self: boolean; x: number; z: number };
  'player:shield': { left: number; self: boolean; x: number; z: number };
  'player:danger': { level: 0 | 1 | 2 };
  'player:heal': { amount: number };
  'player:death': { x: number; z: number };
  'aim:lock': { robot: Robot };

  /** Un puente empieza a tenderse, coloca una losa y queda listo. */
  'bridge:open': { bridge: Bridge; x: number; z: number };
  'bridge:tile': { x: number; z: number; k: number };
  'bridge:done': { bridge: Bridge };
  /** Nuevo destino. `here` = el jugador ya está en él. */
  'sector:goal': { sector: Sector; here: boolean };
  'sector:enter': { sector: Sector; first: boolean };

  /** La pelea es a puerta cerrada: se retiran los puentes. */
  'sector:seal': { sector: Sector };
  /** Nivel superado: por `exit` se sube a la nave (si la hay). */
  'level:clear': { level: Level };
  /** El jugador se va del nivel, por la nave o por haberlo terminado. */
  'level:leave': { level: Level };

  'wave:start': { wave: number; boss: string | null; sector: Sector };
  'wave:clear': { wave: number; bonus: number };
  'boss:spawn': { robot: Robot; name: string };
  'boss:kill': { robot: Robot; name: string };
  'score:add': { points: number; x: number; z: number; source: 'robot' | 'fall' | 'crate' | 'chain' | 'overload' | 'power' };
  'combo': { combo: number; multiplier: number };
}

type Handler<T> = (payload: T) => void;

export class Emitter<E> {
  private readonly handlers = new Map<keyof E, Handler<never>[]>();

  on<K extends keyof E>(type: K, fn: Handler<E[K]>): void {
    const list = this.handlers.get(type);
    if (list) list.push(fn as Handler<never>);
    else this.handlers.set(type, [fn as Handler<never>]);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const list = this.handlers.get(type) as Handler<E[K]>[] | undefined;
    if (!list) return;
    for (const fn of list) fn(payload);
  }
}

export type GameBus = Emitter<GameEvents>;
