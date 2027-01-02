import type { Robot } from '../entities/robots/Robot';
import { CELL, PUDDLE } from '../game/config';
import { COLS, HALF_D, HALF_W, ROWS } from '../game/level';
import type { Level, Puddle } from '../game/level';
import { clamp01, lerp } from '../game/math';
import type { World } from '../game/World';
import { electrocute } from './shock';

/*
 * Forma exacta de los charcos: las celdas mojadas, suavizadas y con la orilla
 * ondulada. El suelo la dibuja con esta misma fórmula (`PUDDLE_GLSL`), así que
 * lo que se ve es lo que da calambre.
 */
const SHORE = 0.5;
const ripple = (x: number, z: number): number =>
  0.17 * Math.sin(x * 1.9 + Math.sin(z * 1.3) * 1.4) * Math.sin(z * 2.1 + Math.sin(x * 0.9) * 1.7);

/** Cuánto sobra de charco en un punto, dado el valor suavizado `k` de la celda: positivo = mojado. */
export const PUDDLE_GLSL = /* glsl */ `
  float ebPuddle( float k, vec2 p ) {
    return k - ${SHORE.toFixed(2)} + 0.17 * sin( p.x * 1.9 + sin( p.y * 1.3 ) * 1.4 ) * sin( p.y * 2.1 + sin( p.x * 0.9 ) * 1.7 );
  }`;

/** Índice del charco que hay en un punto, o -1. */
export const puddleAt = ({ wet, puddles }: Level, x: number, z: number): number => {
  if (puddles.length === 0) return -1;
  const u = (x + HALF_W) / CELL - 0.5;
  const v = (z + HALF_D) / CELL - 0.5;
  const c = Math.floor(u);
  const r = Math.floor(v);
  let index = -1;
  const at = (cc: number, rr: number): number => {
    const i = cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS ? 0 : wet[rr * COLS + cc]!;
    if (i > 0) index = i - 1;
    return i > 0 ? 1 : 0;
  };
  const k = lerp(lerp(at(c, r), at(c + 1, r), u - c), lerp(at(c, r + 1), at(c + 1, r + 1), u - c), v - r);
  return index >= 0 && k - SHORE + ripple(x, z) > 0 ? index : -1;
};

/** Charcos: una explosión que los toque los electrifica enteros, y con ellos a quien los pise. */
export class PuddleSystem {
  /** Tensión de cada charco: 0 en calma, menos de 1 mientras chisporrotea y 1 con corriente. Mueve también su dibujo. */
  readonly charge: number[] = [];
  /** Segundos desde que saltó la chispa en cada uno; negativo = en calma. */
  private readonly clock: number[] = [];
  private readonly done: Set<Robot>[] = [];

  constructor(private readonly world: World) {}

  reset(): void {
    const n = this.world.grid.level.puddles.length;
    this.charge.length = this.clock.length = this.done.length = 0;
    for (let i = 0; i < n; i++) {
      this.charge.push(0);
      this.clock.push(-1);
      this.done.push(new Set());
    }
  }

  private get list(): readonly Puddle[] {
    return this.world.grid.level.puddles;
  }

  /** Una explosión o un rayo: salta la chispa en todo charco que alcance. */
  blast(x: number, z: number, radius: number): void {
    if (this.list.length === 0) return;
    const { grid } = this.world;
    for (const p of this.list) {
      if (this.clock[p.index]! >= 0) continue;
      const touched = p.cells.some((i) => {
        const at = grid.center(i);
        return Math.hypot(at.x - x, at.z - z) < radius + CELL * 0.3;
      });
      if (!touched) continue;
      this.clock[p.index] = 0;
      this.done[p.index]!.clear();
      this.world.bus.emit('puddle:spark', { puddle: p });
    }
  }

  /** ¿Hay aquí un charco con corriente, o a punto de tenerla? */
  threatens(x: number, z: number): boolean {
    const i = puddleAt(this.world.grid.level, x, z);
    return i >= 0 && this.clock[i]! >= 0 && this.clock[i]! < PUDDLE.warn + PUDDLE.live;
  }

  update(dt: number): void {
    const { grid: { level }, bombs, bus } = this.world;
    for (const p of this.list) {
      const before = this.clock[p.index]!;
      if (before < 0) continue;
      const t = before + dt;
      this.clock[p.index] = t;
      const inside = (x: number, z: number): boolean => puddleAt(level, x, z) === p.index;
      const end = PUDDLE.warn + PUDDLE.live;
      if (before < PUDDLE.warn && t >= PUDDLE.warn) {
        bus.emit('puddle:live', { puddle: p });
        // La corriente hace saltar las bombas que estén a remojo: la cadena corre por el agua.
        bombs.ignite((b) => inside(b.x, b.z));
      }
      if (t >= PUDDLE.warn && t < end) electrocute(this.world, inside, p, PUDDLE.jolt, this.done[p.index]!);
      this.charge[p.index] = t < PUDDLE.warn ? 0.2 + 0.35 * (t / PUDDLE.warn) : t < end ? 1 : clamp01(1 - (t - end) / 0.4) * 0.6;
      if (t >= end + PUDDLE.rest) {
        this.clock[p.index] = -1;
        this.charge[p.index] = 0;
      }
    }
  }
}
