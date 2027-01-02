import { CELL } from './config';
import { barrio } from './maps/barrio';
import { ciudad } from './maps/ciudad';
import { estacion } from './maps/estacion';

/** Lo que ocupa una celda. `Void` no tiene suelo: el abismo, un canal de lava, un estanque… */
export const enum Solid {
  Empty = 0,
  /** Obstáculo fijo e indestructible. */
  Block = 1,
  Crate = 2,
  Barrel = 3,
  Void = 4,
}

/** Aspecto del suelo de una celda. */
export const enum Tile {
  None = 0,
  Main = 1,
  Side = 2,
  Liquid = 3,
  Bridge = 4,
}

export type LevelId = 'ciudad' | 'estacion' | 'barrio';

export type CitySector = 'plaza' | 'neon' | 'helipuerto' | 'fundicion' | 'muelles' | 'jardin';
export type StationSector = 'hangar' | 'montaje' | 'solar' | 'criolab' | 'nucleo';
export type SlumSector = 'mercado' | 'anden' | 'club' | 'azoteas' | 'cima';
export type SectorId = CitySector | StationSector | SlumSector;

export type CityProp =
  | 'generador' | 'edificio' | 'expendedora' | 'quiosco' | 'coche' | 'nave' | 'barrera'
  | 'horno' | 'crisol' | 'contenedor' | 'arbol' | 'holoarbol';
export type StationProp = 'brazo' | 'prensa' | 'panel' | 'antena' | 'capsula' | 'tanque' | 'bobina' | 'consola';
export type SlumProp =
  | 'escape' | 'local' | 'puesto' | 'farol' | 'clima' | 'deposito' | 'altavoz' | 'cabina' | 'barra' | 'sofa'
  | 'columna' | 'banco' | 'tunel' | 'pararrayos' | 'valla' | 'guardian';
export type PropKind = CityProp | StationProp | SlumProp;

/** De qué son los canales y estanques de un distrito. */
export type LiquidKind = 'lava' | 'water' | 'coolant' | 'plasma';

/** Lo que cae del cielo durante el combate en los distritos sin techo. */
export type Storm = 'meteoros' | 'rayos';

/** Hacia dónde lleva una cinta transportadora lo que tenga encima. */
export const enum Flow {
  None = 0,
  North = 1,
  East = 2,
  South = 3,
  West = 4,
}
const FLOWS: Record<string, Flow> = { '^': Flow.North, '>': Flow.East, 'v': Flow.South, '<': Flow.West };
/** Dirección (x, z) de cada sentido. */
export const FLOW_DIR: Record<Flow, readonly [number, number]> = {
  [Flow.None]: [0, 0], [Flow.North]: [0, -1], [Flow.East]: [1, 0], [Flow.South]: [0, 1], [Flow.West]: [-1, 0],
};

/*
 * Los mapas (carpeta `maps/`) se dibujan con texto, un carácter por celda de 1,5 m:
 *
 *   ' ' abismo    '.' suelo    ':' suelo secundario (aceras, rejillas…)    '~' lava, agua…
 *   '^' '>' 'v' '<' cinta transportadora, según hacia dónde avanza
 *   ',' ';' charco, sobre el suelo o sobre el secundario    '=' vía del tren, siempre de este a oeste
 *
 * Las demás letras son objetos macizos: cada grupo de letras iguales que se tocan
 * es un solo objeto. Dos letras para lo mismo permiten ponerlos pegados.
 */
const PROPS: Record<string, { kind: PropKind; top: number }> = {
  G: { kind: 'generador', top: 1.35 },
  E: { kind: 'edificio', top: 7 },
  F: { kind: 'edificio', top: 7 },
  M: { kind: 'expendedora', top: 1.8 },
  K: { kind: 'quiosco', top: 1.8 },
  V: { kind: 'coche', top: 1.15 },
  N: { kind: 'nave', top: 1.7 },
  B: { kind: 'barrera', top: 0.85 },
  H: { kind: 'horno', top: 4.2 },
  I: { kind: 'horno', top: 4.2 },
  U: { kind: 'crisol', top: 1.5 },
  C: { kind: 'contenedor', top: 2 },
  D: { kind: 'contenedor', top: 2 },
  T: { kind: 'arbol', top: 1.1 },
  S: { kind: 'holoarbol', top: 1.6 },
  A: { kind: 'brazo', top: 1.3 },
  R: { kind: 'prensa', top: 2.2 },
  P: { kind: 'panel', top: 1.15 },
  L: { kind: 'antena', top: 1.7 },
  Q: { kind: 'capsula', top: 2.3 },
  W: { kind: 'tanque', top: 2 },
  O: { kind: 'bobina', top: 2.4 },
  X: { kind: 'consola', top: 1.05 },
  J: { kind: 'escape', top: 1.9 },
  l: { kind: 'local', top: 6 },
  o: { kind: 'local', top: 6 },
  p: { kind: 'puesto', top: 1.9 },
  f: { kind: 'farol', top: 2.2 },
  c: { kind: 'clima', top: 1.25 },
  k: { kind: 'deposito', top: 2.6 },
  a: { kind: 'altavoz', top: 2.5 },
  j: { kind: 'cabina', top: 1.5 },
  b: { kind: 'barra', top: 1.05 },
  s: { kind: 'sofa', top: 0.75 },
  m: { kind: 'columna', top: 2.8 },
  n: { kind: 'banco', top: 0.6 },
  u: { kind: 'tunel', top: 6 },
  r: { kind: 'pararrayos', top: 2.4 },
  e: { kind: 'valla', top: 2.6 },
  g: { kind: 'guardian', top: 2.1 },
};
const WET = ',;';
const SIDE = ':;';
const RAIL = '=';

/** Tamaño de todos los mapas, en celdas. Par, para que haya una esquina de celda justo en el origen del mundo. */
export const COLS = 78;
export const ROWS = 64;
/** Mitad del mapa en metros: el origen del mundo está en su centro. */
export const HALF_W = (COLS * CELL) / 2;
export const HALF_D = (ROWS * CELL) / 2;
export const NO_SECTOR = 255;

export interface SectorPlan {
  id: SectorId;
  name: string;
  /** Color distintivo: bordillos, carteles, plano y rótulos. */
  color: number;
  /** Esquina noroeste (columna, fila) en el mapa. */
  at: readonly [number, number];
  liquid?: LiquidKind;
  storm?: Storm;
  /** Su suelo secundario es una pista de baile que suelta descargas al compás. */
  beat?: boolean;
  plan: readonly string[];
}

export interface BridgePlan {
  a: SectorId;
  b: SectorId;
  /** Oleada del nivel que hay que superar para que se tienda. */
  after: number;
  /** Rectángulos (columna, fila, ancho, fondo) de `a` a `b`. */
  rects: readonly (readonly [number, number, number, number])[];
}

export interface LevelPlan {
  id: LevelId;
  name: string;
  /** Distrito de cada una de sus oleadas. */
  route: readonly SectorId[];
  /** Celda (columna, fila) por la que se sale hacia el nivel siguiente. Con decimales si cae entre dos. */
  exit?: readonly [number, number];
  sectors: readonly SectorPlan[];
  bridges: readonly BridgePlan[];
}

export interface Prop {
  readonly kind: PropKind;
  readonly sector: number;
  /** Centro en metros y tamaño en celdas. */
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly top: number;
  /** Número de orden: da variedad sin azar. */
  readonly seed: number;
}

/** Charco: en cuanto le llega una explosión se electrifica entero. */
export interface Puddle {
  readonly index: number;
  readonly sector: number;
  readonly cells: readonly number[];
  readonly x: number;
  readonly z: number;
}

/** Vía del tren: una franja de suelo de este a oeste. */
export interface Track {
  readonly index: number;
  readonly sector: number;
  readonly z: number;
  readonly x0: number;
  readonly x1: number;
  /** Sentido de la marcha: 1 hacia el este, −1 hacia el oeste. */
  readonly dir: 1 | -1;
}

export interface Sector {
  readonly index: number;
  readonly id: SectorId;
  readonly name: string;
  readonly color: number;
  readonly liquid: LiquidKind;
  readonly storm: Storm | null;
  readonly beat: boolean;
  /** Rectángulo en metros. */
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly x: number;
  readonly z: number;
  /** Celdas de suelo libre. */
  readonly floor: readonly number[];
}

export interface Bridge {
  readonly index: number;
  readonly a: number;
  readonly b: number;
  readonly after: number;
  /** Celdas ordenadas de `a` a `b`, tal como se van montando. */
  readonly cells: readonly number[];
}

export interface Level {
  readonly index: number;
  readonly id: LevelId;
  readonly name: string;
  readonly ground: Uint8Array;
  readonly tile: Uint8Array;
  readonly sectorOf: Uint8Array;
  /** Altura de los objetos fijos. */
  readonly top: Float32Array;
  /** Cintas transportadoras: un `Flow` por celda. */
  readonly flow: Uint8Array;
  /** Charcos y vías: su índice más uno, o 0 donde no hay. */
  readonly wet: Uint8Array;
  readonly rail: Uint8Array;
  readonly puddles: readonly Puddle[];
  readonly tracks: readonly Track[];
  readonly sectors: readonly Sector[];
  readonly bridges: readonly Bridge[];
  readonly props: readonly Prop[];
  /** Distrito de cada oleada. */
  readonly route: readonly Sector[];
  /** Dónde se embarca hacia el nivel siguiente, y en qué. Sin salida, el nivel es el último. */
  readonly exit: { readonly x: number; readonly z: number; readonly sector: Sector; readonly vessel: Prop } | null;
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Celdas unidas a (c, r) por los lados que cumplen `same`. */
const flood = (c: number, r: number, same: (c: number, r: number) => boolean): [number, number][] => {
  const out: [number, number][] = [[c, r]];
  const seen = new Set([r * COLS + c]);
  for (let i = 0; i < out.length; i++) {
    for (const [dc, dr] of NEIGHBOURS) {
      const [cc, rr] = [out[i]![0] + dc, out[i]![1] + dr];
      if (seen.has(rr * COLS + cc) || !same(cc, rr)) continue;
      seen.add(rr * COLS + cc);
      out.push([cc, rr]);
    }
  }
  return out;
};

const build = (level: LevelPlan, order: number): Level => {
  const n = COLS * ROWS;
  const ground = new Uint8Array(n).fill(Solid.Void);
  const tile = new Uint8Array(n);
  const sectorOf = new Uint8Array(n).fill(NO_SECTOR);
  const top = new Float32Array(n);
  const flow = new Uint8Array(n);
  const wet = new Uint8Array(n);
  const rail = new Uint8Array(n);
  const props: Prop[] = [];
  const puddles: Puddle[] = [];
  const tracks: Track[] = [];

  const sectors = level.sectors.map(({ id, name, color, at: [c0, r0], liquid = 'lava', storm = null, beat = false, plan }, index): Sector => {
    const w = plan[0]!.length;
    const floor: number[] = [];
    const seen = new Set<number>();
    const at = (c: number, r: number): string => plan[r]?.[c] ?? ' ';
    const cell = (c: number, r: number): number => (r0 + r) * COLS + c0 + c;
    /** Rectángulo que ocupa un grupo de celdas: centro en metros y tamaño en celdas. */
    const bounds = (group: readonly [number, number][]): Pick<Prop, 'x' | 'z' | 'w' | 'd'> => {
      const cs = group.map(([c]) => c);
      const rs = group.map(([, r]) => r);
      const [cMin, cMax, rMin, rMax] = [Math.min(...cs), Math.max(...cs), Math.min(...rs), Math.max(...rs)];
      return {
        w: cMax - cMin + 1, d: rMax - rMin + 1,
        x: (c0 + (cMin + cMax + 1) / 2) * CELL - HALF_W,
        z: (r0 + (rMin + rMax + 1) / 2) * CELL - HALF_D,
      };
    };
    plan.forEach((line, r) => {
      if (line.length !== w) throw new Error(`${id}: la fila ${r} mide ${line.length} y no ${w}`);
      for (let c = 0; c < w; c++) {
        const ch = at(c, r);
        if (ch === ' ') continue;
        const i = cell(c, r);
        sectorOf[i] = index;
        if (ch === '~') {
          tile[i] = Tile.Liquid;
          continue;
        }
        tile[i] = SIDE.includes(ch) ? Tile.Side : Tile.Main;
        flow[i] = FLOWS[ch] ?? Flow.None;
        const p = PROPS[ch];
        ground[i] = p ? Solid.Block : Solid.Empty;
        if (p) top[i] = p.top;
        else floor.push(i);
        if (seen.has(i)) continue;

        // Las letras iguales que se tocan son un solo objeto, un solo charco o una sola vía.
        const wetHere = WET.includes(ch);
        if (!p && !wetHere && ch !== RAIL) continue;
        const group = flood(c, r, (cc, rr) => (wetHere ? WET.includes(at(cc, rr)) : at(cc, rr) === ch));
        for (const [cc, rr] of group) seen.add(cell(cc, rr));
        const box = bounds(group);
        if (p) props.push({ kind: p.kind, sector: index, seed: props.length, top: p.top, ...box });
        else if (wetHere) {
          const cells = group.map(([cc, rr]) => cell(cc, rr));
          puddles.push({ index: puddles.length, sector: index, cells, x: box.x, z: box.z });
          for (const k of cells) wet[k] = puddles.length;
        } else {
          const half = (box.w * CELL) / 2;
          tracks.push({ index: tracks.length, sector: index, z: box.z, x0: box.x - half, x1: box.x + half, dir: tracks.length % 2 ? -1 : 1 });
          for (const [cc, rr] of group) rail[cell(cc, rr)] = tracks.length;
        }
      }
    });
    const x0 = c0 * CELL - HALF_W;
    const z0 = r0 * CELL - HALF_D;
    const x1 = x0 + w * CELL;
    const z1 = z0 + plan.length * CELL;
    return { index, id, name, color, liquid, storm, beat, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, floor };
  });

  const find = (id: SectorId): number => {
    const at = level.sectors.findIndex((s) => s.id === id);
    if (at < 0) throw new Error(`${level.id}: no existe el distrito ${id}`);
    return at;
  };
  const bridges = level.bridges.map(({ a, b, after, rects }, index): Bridge => {
    const cells: number[] = [];
    const from = sectors[find(a)]!;
    for (const [c0, r0, w, d] of rects) {
      const part: number[] = [];
      for (let r = r0; r < r0 + d; r++) {
        for (let c = c0; c < c0 + w; c++) {
          const i = r * COLS + c;
          if (tile[i] !== Tile.None) throw new Error(`El puente ${a}–${b} pisa la celda ${c},${r}`);
          tile[i] = Tile.Bridge;
          part.push(i);
        }
      }
      // Se monta alejándose de donde viene: del sector de partida o del tramo anterior.
      const last = cells.length > 0 ? cells[cells.length - 1]! : -1;
      const ox = last < 0 ? from.x : ((last % COLS) + 0.5) * CELL - HALF_W;
      const oz = last < 0 ? from.z : (Math.floor(last / COLS) + 0.5) * CELL - HALF_D;
      const along = w * CELL > d * CELL ? 'x' : 'z';
      const key = (i: number): number => along === 'x'
        ? Math.abs(((i % COLS) + 0.5) * CELL - HALF_W - ox)
        : Math.abs((Math.floor(i / COLS) + 0.5) * CELL - HALF_D - oz);
      cells.push(...part.sort((p, q) => key(p) - key(q)));
    }
    return { index, a: find(a), b: find(b), after, cells };
  });

  const route = level.route.map((id) => sectors[find(id)]!);
  const [c, r] = level.exit ?? [-1, -1];
  const at = { x: (c + 0.5) * CELL - HALF_W, z: (r + 0.5) * CELL - HALF_D };
  const far = (p: Prop): number => Math.hypot(p.x - at.x, p.z - at.z);
  const exit = c < 0 ? null : {
    ...at,
    sector: sectors[sectorOf[Math.floor(r) * COLS + Math.floor(c)]!]!,
    // Se sube a lo que haya justo al lado.
    vessel: props.reduce((a, b) => (far(b) < far(a) ? b : a)),
  };
  return {
    index: order, id: level.id, name: level.name, ground, tile, sectorOf, top, flow, wet, rail, puddles, tracks,
    sectors, bridges, props, route, exit,
  };
};

/** Los niveles, en el orden en que se juegan. */
export const LEVELS: readonly Level[] = [ciudad, estacion, barrio].map(build);

/** Oleadas que tiene una vuelta completa a todos los niveles. */
export const WAVES_PER_LAP = LEVELS.reduce((n, l) => n + l.route.length, 0);

/** Situación de una oleada: su nivel, qué número hace dentro de él y cuántas vueltas completas van. */
export interface Turn {
  readonly level: Level;
  /** 1 = la primera de su nivel. */
  readonly local: number;
  readonly lap: number;
  /** Nivel tal como se lo contamos al jugador: 1, 2, 3 y, en la segunda vuelta, 4, 5… */
  readonly stage: number;
  readonly sector: Sector;
}

/** Las oleadas se cuentan seguidas de un nivel a otro; tras el último se vuelve a empezar, más difícil. */
export const turnOf = (wave: number): Turn => {
  let n = Math.max(1, wave) - 1;
  const lap = Math.floor(n / WAVES_PER_LAP);
  n %= WAVES_PER_LAP;
  let i = 0;
  while (n >= LEVELS[i]!.route.length) n -= LEVELS[i++]!.route.length;
  const level = LEVELS[i]!;
  return { level, local: n + 1, lap, stage: lap * LEVELS.length + i + 1, sector: level.route[n]! };
};

/** Oleada con la que empieza un nivel en la primera vuelta. */
export const firstWave = (level: Level): number =>
  1 + LEVELS.slice(0, level.index).reduce((n, l) => n + l.route.length, 0);

/** Cómo se le nombra al jugador: «2-3» es la tercera oleada del nivel 2. */
export const waveName = (wave: number): string => {
  const { stage, local } = turnOf(wave);
  return `${stage}-${local}`;
};

/** Aspecto de una celda; fuera del mapa no hay nada. */
export const tileAt = ({ tile }: Level, c: number, r: number): Tile =>
  c < 0 || r < 0 || c >= COLS || r >= ROWS ? Tile.None : tile[r * COLS + c]! as Tile;
