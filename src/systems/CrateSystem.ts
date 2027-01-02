import { BufferGeometry, InstancedMesh, Object3D } from 'three';
import { BLASTS, BOMB, CELL, CRATES } from '../game/config';
import { COLS, Flow, HALF_D, HALF_W, Solid } from '../game/level';
import type { Level, LevelId, Sector } from '../game/level';
import type { Vec2 } from '../game/MapGrid';
import { chance, clamp, pick, shuffle } from '../game/math';
import type { World } from '../game/World';
import { Mark } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial, shadowOnly } from '../gfx/materials';
import { barrelGeometry, barrelShadow, crateGeometry, crateShadow } from '../gfx/models/props';
import type { Blast } from './BombSystem';

type Prop = Solid.Crate | Solid.Barrel;

interface Falling {
  cell: number;
  solid: Prop;
  /** Negativo mientras espera su turno; 0..1 durante la caída. */
  t: number;
}

const FALL_TIME = 0.62;
const ORANGE = rgb(0xff7a1a);
const SUPPLY = rgb(0x7fb2ff);
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/*
 * Solo se dibujan las cajas que pueden verse: el mapa tiene más de cien. La
 * cámara mira hacia el norte, así que lo visible es un trapecio que se abre.
 */
const NORTH = 28;
const SOUTH = 18;
const WIDE = 19;
const seen = (dx: number, dz: number): boolean => dz > -NORTH && dz < SOUTH && Math.abs(dx) < WIDE + 0.6 * Math.max(0, -dz);

/**
 * Celdas de un distrito donde puede haber una caja: las que tienen suelo por
 * los ocho lados. Así ningún paso ni borde queda nunca bloqueado. Tampoco las
 * hay sobre las cintas, en las vías ni delante de la salida.
 */
const slotsOf = ({ ground, flow, rail, exit }: Level, s: Sector): number[] =>
  s.floor.filter((i) => {
    if (flow[i] !== Flow.None || rail[i]) return false;
    const c = i % COLS;
    if (exit && Math.hypot((c + 0.5) * CELL - HALF_W - exit.x, (Math.floor(i / COLS) + 0.5) * CELL - HALF_D - exit.z) < 3.4) return false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) if (ground[i + dr * COLS + dc] !== Solid.Empty) return false;
    }
    return true;
  });

/** Cajas y barriles: reparto, rotura, explosión en cadena y reabastecimiento aéreo. */
export class CrateSystem {
  private readonly crates: InstancedMesh;
  private readonly barrels: InstancedMesh;
  /** Siluetas que dan la sombra de cajas y barriles; comparten sus matrices. */
  private readonly shades: readonly InstancedMesh[];
  private readonly falling: Falling[] = [];
  /** Barriles ya encendidos: siguen en pie hasta que les llega la cadena. */
  private readonly lit = new Map<number, number>();
  private readonly dummy = new Object3D();
  /** Cajas de cada nivel, hechas la primera vez que hacen falta. */
  private readonly skins = new Map<LevelId, BufferGeometry>();
  /** Por distrito del nivel en juego. */
  private slots: number[][] = [];
  private level: Level | null = null;
  private shown = -1;
  private readonly shownAt: Vec2 = { x: 0, z: 0 };

  constructor(private readonly world: World) {
    const mat = new SurfaceMaterial({ color: 0x9fc0ff, strength: 0.3 });
    this.crates = new InstancedMesh(new BufferGeometry(), mat, 72);
    this.barrels = new InstancedMesh(barrelGeometry(), mat, 28);
    const shade = (of: InstancedMesh, geometry: BufferGeometry): InstancedMesh => {
      const m = new InstancedMesh(geometry, shadowOnly, 1);
      m.instanceMatrix = of.instanceMatrix;
      return m;
    };
    this.shades = [shade(this.crates, crateShadow()), shade(this.barrels, barrelShadow())];
    for (const m of [this.crates, this.barrels, ...this.shades]) {
      m.receiveShadow = !this.shades.includes(m);
      m.castShadow = !m.receiveShadow;
      m.frustumCulled = false;
      m.count = 0;
      world.scene.add(m);
    }
  }

  /** Vacía el mapa y reparte de nuevo. El jugador ya debe estar en su sitio. */
  reset(): void {
    this.falling.length = 0;
    this.lit.clear();
    const { grid } = this.world;
    const { level } = grid;
    if (level !== this.level) {
      this.level = level;
      this.slots = level.sectors.map((s) => slotsOf(level, s));
      let skin = this.skins.get(level.id);
      if (!skin) this.skins.set(level.id, (skin = crateGeometry(level.id)));
      this.crates.geometry = skin;
    }
    for (const s of level.sectors) for (const f of this.plan(s, 1)) grid.set(f.cell, f.solid);
    this.shown = -1;
  }

  // ----------------------------------------------------------------- reparto

  /**
   * Repone la fracción `share` de lo que falta en un distrito, formando
   * grupitos (las cadenas necesitan vecinos). El centro queda despejado.
   */
  private plan(sector: Sector, share: number): Falling[] {
    const g = this.world.grid;
    const p = this.world.player;
    const slots = this.slots[sector.index]!;
    const allowed = new Set(slots);
    const taken = new Set<number>(this.falling.map((f) => f.cell));
    const free = (i: number): boolean => {
      if (!allowed.has(i) || taken.has(i) || g.cells[i] !== Solid.Empty) return false;
      const { x, z } = g.center(i);
      return Math.hypot(x - sector.x, z - sector.z) > 3.2 && Math.hypot(x - p.x, z - p.z) > 3.2;
    };
    const cells = shuffle(slots.filter(free));
    const seeds = slots.filter((i) => g.cells[i] === Solid.Crate || g.cells[i] === Solid.Barrel);
    const have = (solid: Prop): number => seeds.filter((i) => g.cells[i] === solid).length;
    const need = (solid: Prop, per: number): number => Math.max(0, Math.ceil((sector.floor.length / per - have(solid)) * share));
    const crates = need(Solid.Crate, CRATES.perCrate);
    const barrels = need(Solid.Barrel, CRATES.perBarrel);

    const out: Falling[] = [];
    const place = (solid: Prop, cluster: number): void => {
      let cell = -1;
      if (seeds.length > 0 && chance(cluster)) {
        const [dc, dr] = pick(NEIGHBOURS);
        const near = pick(seeds) + dr * g.cols + dc;
        if (free(near)) cell = near;
      }
      while (cell < 0 && cells.length > 0) {
        const i = cells.pop()!;
        if (free(i)) cell = i;
      }
      if (cell < 0) return;
      taken.add(cell);
      seeds.push(cell);
      out.push({ cell, solid, t: 0 });
    };
    for (let i = 0; i < crates; i++) place(Solid.Crate, 0.55);
    for (let i = 0; i < barrels; i++) place(Solid.Barrel, 0.5);
    return out;
  }

  /** Entre oleadas cae del cielo parte de lo destruido en el distrito que toca. */
  refill(sector: Sector): void {
    shuffle(this.plan(sector, 0.6)).forEach((f, i) => {
      f.t = -0.5 - i * 0.07;
      this.falling.push(f);
    });
  }

  // ------------------------------------------------------------------ rotura

  private at(cell: number): Vec2 {
    return this.world.grid.center(cell);
  }

  /** Alcanza a todo lo que toque el anillo de la explosión. */
  blast(b: Blast): void {
    const g = this.world.grid;
    const reach = b.radius + 0.6;
    for (let r = g.row(b.z - reach); r <= g.row(b.z + reach); r++) {
      for (let c = g.col(b.x - reach); c <= g.col(b.x + reach); c++) {
        const s = g.get(c, r);
        if (s !== Solid.Crate && s !== Solid.Barrel) continue;
        const dx = Math.max(0, Math.abs(g.centerX(c) - b.x) - 0.6);
        const dz = Math.max(0, Math.abs(g.centerZ(r) - b.z) - 0.6);
        if (Math.hypot(dx, dz) > b.radius) continue;
        const cell = g.index(c, r);
        if (s === Solid.Barrel) this.ignite(cell, b.kind === 'boss' ? 0 : b.depth + 1, b.kind === 'boss' ? this.world.bombs.newChain() : b.chain);
        else this.breakCrate(cell, true);
      }
    }
  }

  /** Un robot pesado aplasta lo que pisa. */
  crush(x: number, z: number, radius: number): void {
    const g = this.world.grid;
    const reach = radius * 0.85;
    for (let r = g.row(z - reach); r <= g.row(z + reach); r++) {
      for (let c = g.col(x - reach); c <= g.col(x + reach); c++) {
        const s = g.get(c, r);
        if (s === Solid.Crate) this.breakCrate(g.index(c, r), false);
        else if (s === Solid.Barrel) this.ignite(g.index(c, r), 0, this.world.bombs.newChain());
      }
    }
  }

  private breakCrate(cell: number, reward: boolean): void {
    const { x, z } = this.at(cell);
    this.world.grid.set(cell, Solid.Empty);
    this.world.bus.emit('crate:break', { x, z, barrel: false });
    if (reward) this.world.powers.maybeDrop(x, z);
  }

  private ignite(cell: number, depth: number, chain: number): void {
    if (this.lit.has(cell)) return;
    this.lit.set(cell, this.world.time + BOMB.chainDelay);
    const { x, z } = this.at(cell);
    this.world.bombs.schedule(BOMB.chainDelay, {
      kind: 'barrel', x, y: 0.6, z, radius: BLASTS.barrel.radius, damage: BLASTS.barrel.damage,
      depth, chain, host: null, hostDamage: 0, stacked: 1, playerDamage: BOMB.selfDamage,
    });
  }

  // -------------------------------------------------------------- simulación

  update(dt: number): void {
    const { grid, bus, time } = this.world;
    for (const [cell, when] of this.lit) {
      if (time < when) continue;
      this.lit.delete(cell);
      const { x, z } = this.at(cell);
      grid.set(cell, Solid.Empty);
      bus.emit('crate:break', { x, z, barrel: true });
      this.world.powers.maybeDrop(x, z);
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i]!;
      f.t += f.t < 0 ? dt : dt / FALL_TIME;
      if (f.t < 1) continue;
      this.falling.splice(i, 1);
      grid.set(f.cell, f.solid);
      bus.emit('crate:land', this.at(f.cell));
    }
  }

  // ------------------------------------------------------------------ dibujo

  draw(d: DrawList): void {
    const { grid: g, player: p } = this.world;
    const moved = Math.hypot(p.x - this.shownAt.x, p.z - this.shownAt.z) > 2;
    if (this.falling.length > 0 || moved || this.shown !== g.version) {
      this.shown = this.falling.length > 0 ? -1 : g.version;
      this.shownAt.x = p.x;
      this.shownAt.z = p.z;
      this.rebuild();
    }
    for (const f of this.falling) {
      const { x, z } = this.at(f.cell);
      const k = clamp(f.t, 0, 1);
      d.markers.ring(Mark.Preview, x, z, 0.95, f.solid === Solid.Barrel ? ORANGE : SUPPLY, 0.9);
      d.stains.shadow(x, z, 0.5 + 0.5 * k, 0.15 + 0.45 * k);
    }
    this.previewBarrels(d);
  }

  /** Muestra el radio de cada barril que una bomba armada va a hacer estallar. */
  private previewBarrels(d: DrawList): void {
    const g = this.world.grid;
    for (const b of this.world.bombs.list) {
      if (!b.armed) continue;
      const reach = b.blastRadius + 0.6;
      for (let r = g.row(b.z - reach); r <= g.row(b.z + reach); r++) {
        for (let c = g.col(b.x - reach); c <= g.col(b.x + reach); c++) {
          if (g.get(c, r) !== Solid.Barrel) continue;
          const x = g.centerX(c);
          const z = g.centerZ(r);
          const dx = Math.max(0, Math.abs(x - b.x) - 0.6);
          const dz = Math.max(0, Math.abs(z - b.z) - 0.6);
          if (Math.hypot(dx, dz) <= b.blastRadius) d.markers.ring(Mark.Preview, x, z, BLASTS.barrel.radius, ORANGE, 0.75);
        }
      }
    }
  }

  private rebuild(): void {
    const g = this.world.grid;
    let nc = 0;
    let nb = 0;
    const put = (cell: number, solid: Prop, y: number): void => {
      const mesh = solid === Solid.Crate ? this.crates : this.barrels;
      const i = solid === Solid.Crate ? nc++ : nb++;
      if (i >= mesh.instanceMatrix.count) return;
      const { x, z } = this.at(cell);
      // Giro y altura propios de cada celda: el conjunto no parece clonado.
      const h = ((cell * 2654435761) >>> 0) / 4294967296;
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.y = Math.floor(h * 4) * (Math.PI / 2) + (h - 0.5) * 0.12;
      this.dummy.scale.set(1, 0.94 + ((h * 7) % 1) * 0.12, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    };
    const { x, z } = this.shownAt;
    const wide = WIDE + 0.6 * NORTH;
    for (let r = g.row(z - NORTH); r <= g.row(z + SOUTH); r++) {
      for (let c = g.col(x - wide); c <= g.col(x + wide); c++) {
        const s = g.get(c, r);
        if ((s === Solid.Crate || s === Solid.Barrel) && seen(g.centerX(c) - x, g.centerZ(r) - z)) put(g.index(c, r), s, 0);
      }
    }
    for (const f of this.falling) {
      const a = this.at(f.cell);
      if (f.t > 0 && seen(a.x - x, a.z - z)) put(f.cell, f.solid, 15 * (1 - f.t * f.t));
    }
    this.crates.count = this.shades[0]!.count = Math.min(nc, this.crates.instanceMatrix.count);
    this.barrels.count = this.shades[1]!.count = Math.min(nb, this.barrels.instanceMatrix.count);
    this.crates.instanceMatrix.needsUpdate = true;
    this.barrels.instanceMatrix.needsUpdate = true;
  }
}
