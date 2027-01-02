import { CELL, WAVES } from '../game/config';
import { LEVELS, NO_SECTOR, Solid, turnOf } from '../game/level';
import type { Bridge, Level, Sector } from '../game/level';
import { Mask } from '../game/MapGrid';
import type { Vec2 } from '../game/MapGrid';
import { clamp, clamp01, rand, TAU } from '../game/math';
import type { World } from '../game/World';
import { Beam, Mark } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { FAR, NavField } from './NavField';

/** Lo que tarda una losa en volar hasta su sitio. */
export const TILE_FLIGHT = 0.55;

export interface Span {
  readonly bridge: Bridge;
  /** Segundos desde que empezó a tenderse; negativo = todavía no existe. */
  t: number;
  /** Retraso entre una losa y la siguiente. */
  readonly step: number;
  placed: number;
  /** Se ha retirado en plena partida, a la vista del jugador. */
  withdrawn: boolean;
}

const GUIDE: RGB = rgb(0x45f0ff, 1.15);
/** Separación y número de flechas de la guía en el suelo. */
const GAP = 1.7;
const ARROWS = 9;
/** Radio de la plataforma de embarque. */
const PAD = 1.5;

/**
 * El viaje por el mapa: qué distrito toca, qué puentes están tendidos y por
 * dónde se llega. Superar una oleada abre camino hacia la siguiente.
 */
export class SectorSystem {
  /** Estado de los puentes de cada nivel. */
  private readonly all: readonly (readonly Span[])[] = LEVELS.map((l) => l.bridges.map((bridge) => ({
    bridge, t: -1, placed: 0, step: clamp(1.7 / bridge.cells.length, 0.022, 0.075), withdrawn: false,
  })));
  /** Los del nivel en juego. */
  spans = this.all[0]!;
  /** Distrito de la próxima oleada (o de la que se está librando). */
  target: Sector = turnOf(1).sector;
  /** Hay que ir hacia allí: se enciende la guía. */
  guiding = false;
  /** Distrito que pisa el jugador, o el último que pisó si va por un puente. */
  current: Sector = this.target;
  /** Nivel superado: queda irse por `level.exit` o, si no hay nave, esperar a que termine la fiesta. */
  leaving = false;

  /** Metros que quedan andando hasta el destino; negativo si aún no hay por dónde. */
  distance = -1;
  /** Un punto del camino, unos pasos por delante del jugador. */
  readonly ahead: Vec2 = { x: 0, z: 0 };

  private readonly nav: NavField;
  private readonly seen = new Set<number>();
  private readonly path: Vec2[] = [];
  private inside = 0;
  private refresh = 0;
  private glow = 0;
  /** Segundos sobre la plataforma de embarque, o que faltan para dar el nivel por ganado. */
  private boarding = 0;

  constructor(private readonly world: World) {
    this.nav = new NavField(world.grid);
  }

  spansOf(level: Level): readonly Span[] {
    return this.all[level.index]!;
  }

  /** Prepara el mapa como si se hubieran superado `cleared` oleadas. Va después de `grid.load()`. */
  reset(cleared: number): void {
    const { level, local, sector } = turnOf(cleared + 1);
    this.spans = this.spansOf(level);
    for (const s of this.spans) {
      const open = s.bridge.after < local;
      s.t = open ? 1e3 : -1;
      s.placed = open ? s.bridge.cells.length : 0;
      s.withdrawn = false;
      if (open) for (const c of s.bridge.cells) this.world.grid.set(c, Solid.Empty);
    }
    this.current = this.target = sector;
    this.seen.clear();
    this.guiding = this.leaving = false;
    this.inside = 1;
    this.path.length = 0;
    this.glow = 0;
  }

  /** Oleada superada: tiende los puentes que toquen y señala el siguiente destino. */
  advance(cleared: number): void {
    const { stage, local, sector } = turnOf(cleared + 1);
    if (stage !== turnOf(cleared).stage) {
      this.finish();
      return;
    }
    for (const s of this.spans) {
      if (s.t >= 0 || s.bridge.after >= local) continue;
      s.t = 0;
      const at = this.world.grid.center(s.bridge.cells[0]!);
      this.world.bus.emit('bridge:open', { bridge: s.bridge, x: at.x, z: at.z });
    }
    this.target = sector;
    this.guiding = true;
    this.inside = this.current === this.target ? this.inside : 0;
    this.refresh = 0;
    this.world.bus.emit('sector:goal', { sector: this.target, here: this.current === this.target });
  }

  /** Última oleada del nivel: la guía lleva a la nave, si la hay. */
  private finish(): void {
    const { level } = this.world.grid;
    this.leaving = true;
    this.guiding = level.exit !== null;
    this.boarding = level.exit ? 0 : WAVES.outro;
    this.refresh = 0;
    if (level.exit) this.target = level.exit.sector;
    this.world.bus.emit('level:clear', { level });
  }

  /** Retira los puentes: nadie entra ni sale hasta que acabe la pelea. */
  seal(): void {
    const { grid, bus } = this.world;
    for (const s of this.spans) {
      if (s.t < 0) continue;
      for (const c of s.bridge.cells) grid.set(c, Solid.Void);
      s.t = -1;
      s.placed = 0;
      s.withdrawn = true;
    }
    bus.emit('sector:seal', { sector: this.current });
  }

  /** El jugador ya está dentro del distrito que toca. */
  get arrived(): boolean {
    return !this.leaving && this.current === this.target && this.inside > 0.4;
  }

  /** Punto exacto al que lleva la guía. */
  get goal(): Vec2 {
    return (this.leaving && this.world.grid.level.exit) || this.target;
  }

  /** De camino a la salida, o esperando a que termine el nivel. */
  private leave(dt: number): void {
    const { grid: { level }, player: p, bus } = this.world;
    if (level.exit) {
      const near = Math.hypot(p.x - level.exit.x, p.z - level.exit.z) < PAD && !p.dashing;
      this.boarding = near ? this.boarding + dt : 0;
      if (this.boarding < 0.3) return;
    } else {
      this.boarding -= dt;
      if (this.boarding > 0) return;
    }
    this.leaving = this.guiding = false;
    bus.emit('level:leave', { level });
  }

  update(dt: number): void {
    const { grid, player: p, bus } = this.world;
    for (const s of this.spans) {
      const { cells } = s.bridge;
      if (s.t < 0 || s.placed >= cells.length) continue;
      s.t += dt;
      const ready = clamp(Math.floor((s.t - TILE_FLIGHT) / s.step) + 1, 0, cells.length);
      while (s.placed < ready) {
        const cell = cells[s.placed++]!;
        grid.set(cell, Solid.Empty);
        const at = grid.center(cell);
        bus.emit('bridge:tile', { x: at.x, z: at.z, k: s.placed / cells.length });
      }
      if (s.placed === cells.length) bus.emit('bridge:done', { bridge: s.bridge });
    }

    const index = grid.sector(p.x, p.z);
    if (index === NO_SECTOR) this.inside = 0;
    else {
      if (index !== this.current.index) this.inside = 0;
      this.inside += dt;
      this.current = grid.level.sectors[index]!;
      if (!this.seen.has(index)) {
        this.seen.add(index);
        bus.emit('sector:enter', { sector: this.current, first: this.seen.size > 1 });
      }
    }

    if (this.leaving && p.alive) this.leave(dt);
    this.glow = clamp01(this.glow + (this.guiding && !this.arrived ? dt : -dt) * 2.2);
    if (this.glow <= 0) return;
    this.refresh -= dt;
    if (this.refresh <= 0) {
      this.refresh = 0.12;
      this.trace();
    }
  }

  // ------------------------------------------------------------------- guía

  /** Hacia dónde andar para llegar al objetivo desde (x, z). Lo usa también el autopiloto. */
  toward(x: number, z: number): Vec2 | null {
    this.aimNav();
    return this.nav.steps(x, z) === FAR ? null : this.nav.next(x, z);
  }

  private aimNav(): void {
    const { x, z } = this.goal;
    const goal = this.world.grid.ground({ x, z }, 0.6);
    this.nav.update(goal.x, goal.z);
  }

  /** Camino suavizado por delante del jugador, en puntos equidistantes. */
  private trace(): void {
    const { player: p } = this.world;
    this.path.length = 0;
    this.aimNav();
    const steps = this.nav.steps(p.x, p.z);
    this.distance = steps === FAR ? -1 : steps * CELL;
    if (steps === FAR) return;
    const cells: Vec2[] = [{ x: p.x, z: p.z }];
    for (let i = 0; i < 26; i++) {
      const a = cells[cells.length - 1]!;
      const b = this.nav.next(a.x, a.z);
      if (Math.hypot(b.x - a.x, b.z - a.z) < 0.05) break;
      cells.push(b);
    }
    // Endereza la escalera de celdas: de cada punto, al más lejano que se vea limpio.
    let from = 0;
    let carry = GAP;
    while (from < cells.length - 1 && this.path.length <= ARROWS) {
      let to = from + 1;
      for (let j = Math.min(cells.length - 1, from + 11); j > from + 1; j--) {
        if (this.nav.clear(cells[from]!.x, cells[from]!.z, cells[j]!.x, cells[j]!.z, 0.62, false)) {
          to = j;
          break;
        }
      }
      const a = cells[from]!;
      const b = cells[to]!;
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      for (; carry < l && this.path.length <= ARROWS; carry += GAP) {
        this.path.push({ x: a.x + ((b.x - a.x) * carry) / l, z: a.z + ((b.z - a.z) * carry) / l });
      }
      carry -= l;
      from = to;
    }
    const { x, z } = this.path[Math.min(3, this.path.length - 1)] ?? this.target;
    this.ahead.x = x;
    this.ahead.z = z;
  }

  // -------------------------------------------------------------- apariciones

  /**
   * Punto libre y alcanzable a unos `ideal` metros del jugador, a ser posible
   * en su mismo distrito. `roomy` exige sitio alrededor y a la vista (mini-jefes).
   */
  spot(ideal: number, roomy = false): Vec2 {
    const { grid, nav, player: p } = this.world;
    const here = grid.sector(p.x, p.z);
    const out: Vec2 = { x: this.current.x, z: this.current.z };
    let best = -Infinity;
    for (let i = 0; i < 48; i++) {
      const a = rand(0, TAU);
      const d = ideal + rand(-2.5, 3.5);
      const x = p.x + Math.sin(a) * d;
      const z = p.z + Math.cos(a) * d;
      const s = grid.sector(x, z);
      if (s === NO_SECTOR || grid.hollow(x, z)) continue;
      const steps = nav.steps(x, z, roomy);
      if (steps > (d / CELL) * 3 + 6) continue;
      let score = rand(0, 4) - Math.abs(d - ideal) - (s === here ? 0 : 5) - (grid.level.rail[grid.cell(x, z)] ? 4 : 0);
      if (roomy) {
        const probe = { x, z };
        grid.resolve(probe, 1.9, Mask.Heavy);
        score -= Math.hypot(probe.x - x, probe.z - z) * 6 + Math.abs(x - p.x) * 0.9;
      }
      if (score <= best) continue;
      best = score;
      out.x = x;
      out.z = z;
    }
    return grid.ground(out, 0.7);
  }

  /** ¿Se ha quedado atrás? */
  strayed(x: number, z: number): boolean {
    const p = this.world.player;
    return Math.hypot(x - p.x, z - p.z) > WAVES.leash;
  }

  // ------------------------------------------------------------------ dibujo

  draw(d: DrawList): void {
    if (this.glow <= 0) return;
    const t = this.world.time;
    const p = this.world.player;
    if (this.leaving) {
      const { x, z } = this.goal;
      const beat = 0.8 + 0.2 * Math.sin(t * 5);
      d.markers.ring(Mark.Pad, x, z, PAD, GUIDE, this.glow * 1.5);
      d.markers.ring(Mark.Wave, x, z, PAD * (1 + ((t * 0.7) % 1) * 0.7), GUIDE, this.glow * (1 - ((t * 0.7) % 1)) * 0.8);
      d.beams.line(Beam.Laser, x, 0, z, x, 7, z, 1.5, GUIDE, this.glow * 0.2 * beat);
      d.glows.add(x, 0.3, z, 2.4, GUIDE, this.glow * 0.35 * beat);
    }
    for (let i = 0; i < this.path.length; i++) {
      const a = this.path[i]!;
      const b = this.path[i + 1] ?? null;
      const from = i === 0 ? p : this.path[i - 1]!;
      const heading = b ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(a.x - from.x, a.z - from.z);
      const near = clamp01((Math.hypot(a.x - p.x, a.z - p.z) - 0.9) * 1.4);
      const wave = 0.42 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 6 - i * 0.85), 3);
      const fade = 1 - i / (ARROWS + 2);
      d.markers.arrow(Mark.Guide, a.x, a.z, heading, 0.62, 0.72, GUIDE, this.glow * near * wave * fade);
    }
  }
}
