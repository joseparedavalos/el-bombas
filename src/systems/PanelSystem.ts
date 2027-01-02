import type { Robot } from '../entities/robots/Robot';
import { BEAT } from '../game/config';
import { COLS, Solid, Tile } from '../game/level';
import type { Sector } from '../game/level';
import { clamp01, pick } from '../game/math';
import type { World } from '../game/World';
import type { RGB } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { electrocute } from './shock';
import type { Jolt } from './shock';

/** Un dibujo del suelo que avisa y luego suelta una descarga. */
export interface Panels {
  cells: readonly number[];
  /** Segundos de aviso y de corriente. */
  warn: number;
  live: number;
  color: RGB;
  jolt: Jolt;
  /** Si deja de pelear, se apaga. La pista de baile no es de nadie. */
  owner?: Robot;
}

interface Running extends Panels {
  t: number;
  readonly set: ReadonlySet<number>;
  readonly done: Set<Robot>;
  readonly center: { x: number; z: number };
}

const COLORS = [rgb(0xff3df0), rgb(0x2ff0ff), rgb(0xffe23a), rgb(0x8a5cff)] as const;
/** Lo que tarda en apagarse, solo para la vista. */
const FADE = 0.22;

/** Figuras de la pista. Reciben la columna y la fila dentro de ella y su tamaño. */
const FIGURES: readonly ((c: number, r: number, w: number, d: number) => boolean)[] = [
  (c) => Math.floor(c / 2) % 2 === 0,
  (_c, r) => Math.floor(r / 2) % 2 === 0,
  (c, r) => (Math.floor(c / 2) + Math.floor(r / 2)) % 2 === 0,
  (c, r, w, d) => Math.min(c, r, w - 1 - c, d - 1 - r) < 2,
  (c, r, w, d) => Math.min(c, r, w - 1 - c, d - 1 - r) >= 2,
  (c, r, w, d) => Math.abs(c - (w - 1) / 2) < 1.6 || Math.abs(r - (d - 1) / 2) < 1.1,
  (c, r) => (c + r) % 5 < 2,
  (c, _r, w) => c < w / 2,
  (c, _r, w) => c >= w / 2,
];

/** Paneles del suelo que se electrifican por dibujos: la pista del club y el suelo que piratea el Shogun. */
export class PanelSystem {
  private readonly list: Running[] = [];
  private wait = 0;
  private last = -1;
  private turn = 0;

  constructor(private readonly world: World) {}

  reset(): void {
    this.list.length = 0;
    this.wait = BEAT.first;
  }

  fire(spec: Panels): void {
    if (spec.cells.length === 0) return;
    const { grid, bus } = this.world;
    const at = spec.cells.map((i) => grid.center(i));
    const center = {
      x: at.reduce((n, p) => n + p.x, 0) / at.length,
      z: at.reduce((n, p) => n + p.z, 0) / at.length,
    };
    this.list.push({ ...spec, t: 0, set: new Set(spec.cells), done: new Set(), center });
    bus.emit('panels:warn', { ...center, time: spec.warn });
  }

  /** ¿Va a haber corriente aquí? */
  threatens(x: number, z: number): boolean {
    const cell = this.world.grid.cell(x, z);
    return this.list.some((p) => p.t < p.warn + p.live && p.set.has(cell));
  }

  /** La pista suelta sus descargas al compás mientras dure la pelea. */
  private dance(dt: number): void {
    const { waves, sectors } = this.world;
    const s = sectors.current;
    if (waves.resting || !s.beat) {
      this.wait = BEAT.first;
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = BEAT.every;
    this.fire({ cells: this.figure(s), warn: BEAT.warn, live: BEAT.live, jolt: BEAT.jolt, color: COLORS[this.turn++ % COLORS.length]! });
  }

  private figure(s: Sector): number[] {
    const { tile, ground } = this.world.grid.level;
    const floor = s.floor.filter((i) => tile[i] === Tile.Side && ground[i] === Solid.Empty);
    const cs = floor.map((i) => i % COLS);
    const rs = floor.map((i) => Math.floor(i / COLS));
    const [c0, r0] = [Math.min(...cs), Math.min(...rs)];
    const [w, d] = [Math.max(...cs) - c0 + 1, Math.max(...rs) - r0 + 1];
    let n = this.last;
    while (n === this.last) n = pick(FIGURES.map((_, i) => i));
    this.last = n;
    return floor.filter((_, i) => FIGURES[n]!(cs[i]! - c0, rs[i]! - r0, w, d));
  }

  update(dt: number): void {
    this.dance(dt);
    const { grid, bombs, bus } = this.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]!;
      const before = p.t;
      if (p.owner && !p.owner.able && p.t < p.warn) p.t = p.warn + p.live;
      p.t += dt;
      if (p.t > p.warn + p.live + FADE) {
        this.list.splice(i, 1);
        continue;
      }
      const inside = (x: number, z: number): boolean => p.set.has(grid.cell(x, z));
      if (before < p.warn && p.t >= p.warn && p.t < p.warn + p.live) {
        bus.emit('panels:live', p.center);
        bombs.ignite((b) => inside(b.x, b.z));
      }
      if (p.t >= p.warn && p.t < p.warn + p.live) electrocute(this.world, inside, p.center, p.jolt, p.done);
    }
  }

  draw(d: DrawList): void {
    const { grid } = this.world;
    for (const p of this.list) {
      const live = p.t >= p.warn ? clamp01(1 - (p.t - p.warn - p.live) / FADE) : 0;
      const k = clamp01(p.t / p.warn);
      for (const i of p.cells) {
        const { x, z } = grid.center(i);
        d.markers.tile(x, z, p.color, live > 0 ? live : 1, k, live);
      }
    }
  }
}
