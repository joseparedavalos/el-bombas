import { CELL } from './config';

/** Lo que ocupa una celda. `Void` no tiene suelo: el abismo, un canal de lava, un estanque… */
export const enum Solid {
  Empty = 0,
  /** Obstáculo fijo e indestructible. */
  Block = 1,
  Crate = 2,
  Barrel = 3,
  Void = 4,
}

export type SectorId = 'plaza' | 'neon' | 'helipuerto' | 'fundicion' | 'muelles' | 'jardin';

export type PropKind =
  | 'generador' | 'edificio' | 'expendedora' | 'quiosco' | 'coche' | 'nave' | 'barrera'
  | 'horno' | 'crisol' | 'contenedor' | 'arbol' | 'holoarbol';

/*
 * El mapa se dibuja con texto, un carácter por celda de 1,5 m:
 *
 *   ' ' abismo    '.' suelo    ':' suelo secundario (aceras, rejillas…)    '~' lava o agua
 *
 * Las mayúsculas son objetos macizos: cada grupo de letras iguales que se tocan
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
};

interface SectorPlan {
  id: SectorId;
  name: string;
  color: number;
  /** Esquina noroeste (columna, fila) en el mapa. */
  at: readonly [number, number];
  plan: readonly string[];
}

const SECTOR_PLANS: readonly SectorPlan[] = [
  {
    id: 'plaza', name: 'PLAZA CENTRAL', color: 0x35c8ff, at: [29, 24],
    plan: [
      '     ..........     ',
      '   ..............   ',
      '  ................  ',
      ' ....GG......GG.... ',
      ' ....GG......GG.... ',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      ' ....GG......GG.... ',
      ' ....GG......GG.... ',
      '  ................  ',
      '   ..............   ',
      '     ..........     ',
    ],
  },
  {
    id: 'neon', name: 'AVENIDA NEÓN', color: 0xff48d6, at: [54, 26],
    plan: [
      'EEEE...FFFFFFEEEEEEFFF',
      'EEEE...FFFFFFEEEEEEFFF',
      '::::::::::::::::::::::',
      '::M:::::KK:::::::M::::',
      '......................',
      '......VVV.............',
      '......................',
      '..............VVV.....',
      '......................',
      '::::::::::::::::::::::',
      '::::KK:::::M:::::KK:::',
      ' :::::::::::::::::::: ',
    ],
  },
  {
    id: 'helipuerto', name: 'HELIPUERTO', color: 0x86c4ff, at: [47, 3],
    plan: [
      '    ............    ',
      '  ................  ',
      ' .................. ',
      ' .............NNN.. ',
      '.............NNNNN..',
      '.............NNNNN..',
      '..............NNN...',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '....................',
      '..BB............BB..',
      ' .................. ',
      '  ................  ',
      '     ..........     ',
    ],
  },
  {
    id: 'fundicion', name: 'FUNDICIÓN', color: 0xff7224, at: [20, 3],
    plan: [
      'HHHH..IIII..HHHH..IIII',
      'HHHH..IIII..HHHH..IIII',
      '......~~......~~......',
      '......~~......~~......',
      '......~~......~~......',
      '~~~...~~~~...~~~~...~~',
      '~~~...~~~~...~~~~...~~',
      '......................',
      '......................',
      '......................',
      '......................',
      '...UU......UU.....UU..',
      '...UU......UU.....UU..',
      '......................',
      '......................',
      '...................   ',
    ],
  },
  {
    id: 'muelles', name: 'MUELLES DE CARGA', color: 0xffc93c, at: [1, 24],
    plan: [
      'DD..CCCC...DD.........',
      'DD..CCCC...DD.........',
      'DD.........DD..CCCC...',
      'DD.........DD..CCCC...',
      '......................',
      '......................',
      '...CCCC...............',
      '...CCCC......DD.......',
      '.............DD.......',
      '.............DD.......',
      '......DD.....DD.......',
      '......DD..............',
      '......DD.......CCCC...',
      '......DD.......CCCC...',
      '......................',
      '..CCCC...CCCC.........',
      '..CCCC...CCCC......   ',
    ],
  },
  {
    id: 'jardin', name: 'JARDÍN SINTÉTICO', color: 0x34e08c, at: [30, 45],
    plan: [
      '     ..........     ',
      '   ..............   ',
      '  ...TT......TT...  ',
      ' ....TT......TT.... ',
      ' .................. ',
      '......~~~~~~~~......',
      '.TT..~~~~~~~~~~..TT.',
      '.TT..~~~~SS~~~~..TT.',
      '.....~~~~SS~~~~.....',
      '......~~~~~~~~......',
      ' .................. ',
      ' ....TT......TT.... ',
      '  ...TT......TT...  ',
      '   ..............   ',
      '     ..........     ',
    ],
  },
];

interface BridgePlan {
  a: SectorId;
  b: SectorId;
  /** Oleada que hay que superar para que se tienda. */
  after: number;
  /** Rectángulos (columna, fila, ancho, fondo) de `a` a `b`. */
  rects: readonly (readonly [number, number, number, number])[];
}

const BRIDGE_PLANS: readonly BridgePlan[] = [
  { a: 'plaza', b: 'neon', after: 1, rects: [[49, 30, 5, 4]] },
  { a: 'neon', b: 'helipuerto', after: 2, rects: [[58, 20, 3, 6]] },
  { a: 'helipuerto', b: 'fundicion', after: 3, rects: [[42, 11, 5, 3]] },
  { a: 'fundicion', b: 'muelles', after: 4, rects: [[20, 19, 3, 5]] },
  { a: 'fundicion', b: 'plaza', after: 4, rects: [[36, 19, 3, 5]] },
  { a: 'muelles', b: 'plaza', after: 5, rects: [[23, 30, 6, 4]] },
  { a: 'plaza', b: 'jardin', after: 6, rects: [[38, 40, 3, 5]] },
  { a: 'jardin', b: 'neon', after: 7, rects: [[50, 50, 13, 3], [60, 38, 3, 12]] },
];

/** Distrito de cada oleada: dos de presentación y después un circuito que se repite. */
const OPENING: readonly SectorId[] = ['plaza', 'neon'];
const CIRCUIT: readonly SectorId[] = ['helipuerto', 'fundicion', 'muelles', 'plaza', 'jardin', 'neon'];

/** Par, para que el centro de la plaza caiga justo en el origen del mundo. */
const COLS = 78;
const ROWS = 64;
export const NO_SECTOR = 255;

/** Aspecto del suelo de una celda. */
export const enum Tile {
  None = 0,
  Main = 1,
  Side = 2,
  Liquid = 3,
  Bridge = 4,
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

export interface Sector {
  readonly index: number;
  readonly id: SectorId;
  readonly name: string;
  /** Color distintivo: bordillos, carteles, plano y rótulos. */
  readonly color: number;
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
  readonly cols: number;
  readonly rows: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly ground: Uint8Array;
  readonly tile: Uint8Array;
  readonly sectorOf: Uint8Array;
  /** Altura de los objetos fijos. */
  readonly top: Float32Array;
  readonly sectors: readonly Sector[];
  readonly bridges: readonly Bridge[];
  readonly props: readonly Prop[];
}

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const build = (): Level => {
  const n = COLS * ROWS;
  const halfW = (COLS * CELL) / 2;
  const halfD = (ROWS * CELL) / 2;
  const ground = new Uint8Array(n).fill(Solid.Void);
  const tile = new Uint8Array(n);
  const sectorOf = new Uint8Array(n).fill(NO_SECTOR);
  const top = new Float32Array(n);
  const props: Prop[] = [];

  const sectors = SECTOR_PLANS.map(({ id, name, color, at: [c0, r0], plan }, index): Sector => {
    const w = plan[0]!.length;
    const floor: number[] = [];
    const seen = new Set<number>();
    const at = (c: number, r: number): string => plan[r]?.[c] ?? ' ';
    plan.forEach((line, r) => {
      if (line.length !== w) throw new Error(`${id}: la fila ${r} mide ${line.length} y no ${w}`);
      for (let c = 0; c < w; c++) {
        const ch = at(c, r);
        if (ch === ' ') continue;
        const i = (r0 + r) * COLS + c0 + c;
        sectorOf[i] = index;
        if (ch === '~') {
          tile[i] = Tile.Liquid;
          continue;
        }
        tile[i] = ch === ':' ? Tile.Side : Tile.Main;
        const p = PROPS[ch];
        ground[i] = p ? Solid.Block : Solid.Empty;
        if (!p) {
          floor.push(i);
          continue;
        }
        top[i] = p.top;
        if (seen.has(r * w + c)) continue;
        // Inunda el grupo de letras iguales para saber cuánto mide el objeto.
        let [cMin, cMax, rMin, rMax] = [c, c, r, r];
        const stack: [number, number][] = [[c, r]];
        seen.add(r * w + c);
        for (let s = stack.pop(); s; s = stack.pop()) {
          const [cc, rr] = s;
          cMin = Math.min(cMin, cc);
          cMax = Math.max(cMax, cc);
          rMin = Math.min(rMin, rr);
          rMax = Math.max(rMax, rr);
          for (const [dc, dr] of NEIGHBOURS) {
            const k = (rr + dr) * w + cc + dc;
            if (at(cc + dc, rr + dr) !== ch || seen.has(k)) continue;
            seen.add(k);
            stack.push([cc + dc, rr + dr]);
          }
        }
        props.push({
          kind: p.kind, sector: index, seed: props.length, top: p.top,
          w: cMax - cMin + 1, d: rMax - rMin + 1,
          x: (c0 + (cMin + cMax + 1) / 2) * CELL - halfW,
          z: (r0 + (rMin + rMax + 1) / 2) * CELL - halfD,
        });
      }
    });
    const x0 = c0 * CELL - halfW;
    const z0 = r0 * CELL - halfD;
    const x1 = x0 + w * CELL;
    const z1 = z0 + plan.length * CELL;
    return { index, id, name, color, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, floor };
  });

  const find = (id: SectorId): number => SECTOR_PLANS.findIndex((s) => s.id === id);
  const bridges = BRIDGE_PLANS.map(({ a, b, after, rects }, index): Bridge => {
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
      const ox = last < 0 ? from.x : ((last % COLS) + 0.5) * CELL - halfW;
      const oz = last < 0 ? from.z : (Math.floor(last / COLS) + 0.5) * CELL - halfD;
      const along = w * CELL > d * CELL ? 'x' : 'z';
      const key = (i: number): number => along === 'x'
        ? Math.abs(((i % COLS) + 0.5) * CELL - halfW - ox)
        : Math.abs((Math.floor(i / COLS) + 0.5) * CELL - halfD - oz);
      cells.push(...part.sort((p, q) => key(p) - key(q)));
    }
    return { index, a: find(a), b: find(b), after, cells };
  });

  return { cols: COLS, rows: ROWS, halfW, halfD, ground, tile, sectorOf, top, sectors, bridges, props };
};

/** El mapa completo: seis distritos suspendidos sobre la ciudad y los puentes que los unen. */
export const LEVEL: Level = build();

/** Distrito donde se libra una oleada (la primera es la 1). */
export const sectorForWave = (wave: number): Sector => {
  const n = Math.max(1, wave) - 1;
  const id = n < OPENING.length ? OPENING[n]! : CIRCUIT[(n - OPENING.length) % CIRCUIT.length]!;
  return LEVEL.sectors.find((s) => s.id === id)!;
};
