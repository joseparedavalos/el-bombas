import { InstancedMesh, Matrix4, Object3D } from 'three';
import { Solid } from '../game/ArenaGrid';
import { BLASTS, BOMB, CRATES } from '../game/config';
import { chance, clamp, pick, shuffle } from '../game/math';
import type { World } from '../game/World';
import { Mark } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial } from '../gfx/materials';
import { barrelGeometry, crateGeometry } from '../gfx/models/props';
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

/** Cajas y barriles: reparto, rotura, explosión en cadena y reabastecimiento aéreo. */
export class CrateSystem {
  private readonly crates: InstancedMesh;
  private readonly barrels: InstancedMesh;
  private readonly falling: Falling[] = [];
  /** Barriles ya encendidos: siguen en pie hasta que les llega la cadena. */
  private readonly lit = new Map<number, number>();
  private readonly dummy = new Object3D();
  private shown = -1;

  constructor(private readonly world: World) {
    const mat = new SurfaceMaterial({ color: 0x9fc0ff, strength: 0.3 });
    this.crates = new InstancedMesh(crateGeometry(), mat, 72);
    this.barrels = new InstancedMesh(barrelGeometry(), mat, 28);
    for (const m of [this.crates, this.barrels]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.setMatrixAt(0, new Matrix4());
      world.scene.add(m);
    }
  }

  reset(): void {
    this.falling.length = 0;
    this.lit.clear();
    this.world.grid.reset();
    for (const f of this.plan(CRATES.initialCrates, CRATES.initialBarrels)) this.world.grid.set(f.cell, f.solid);
    this.shown = -1;
  }

  // ----------------------------------------------------------------- reparto

  /**
   * Elige celdas libres formando grupitos (las cadenas necesitan vecinos).
   * El anillo exterior y el centro quedan siempre despejados.
   */
  private plan(crates: number, barrels: number): Falling[] {
    const g = this.world.grid;
    const p = this.world.player;
    const taken = new Set<number>(this.falling.map((f) => f.cell));
    const free = (c: number, r: number): boolean => {
      if (c < 1 || r < 1 || c > g.cols - 2 || r > g.rows - 2) return false;
      const x = g.centerX(c);
      const z = g.centerZ(r);
      return g.get(c, r) === Solid.Empty && !taken.has(g.index(c, r)) &&
        Math.hypot(x, z) > 3.2 && Math.hypot(x - p.x, z - p.z) > 3.2;
    };
    const cells: number[] = [];
    const seeds: number[] = [];
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const s = g.get(c, r);
        if (free(c, r)) cells.push(g.index(c, r));
        else if (s === Solid.Crate || s === Solid.Barrel) seeds.push(g.index(c, r));
      }
    }
    shuffle(cells);
    const out: Falling[] = [];
    const place = (solid: Prop, cluster: number): void => {
      let cell = -1;
      if (seeds.length > 0 && chance(cluster)) {
        const s = pick(seeds);
        const [dc, dr] = pick(NEIGHBOURS);
        const c = (s % g.cols) + dc;
        const r = Math.floor(s / g.cols) + dr;
        if (free(c, r)) cell = g.index(c, r);
      }
      while (cell < 0 && cells.length > 0) {
        const i = cells.pop()!;
        if (free(i % g.cols, Math.floor(i / g.cols))) cell = i;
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

  /** Entre oleadas cae del cielo parte de lo destruido. */
  refill(): void {
    let crates = 0;
    let barrels = 0;
    for (const s of this.world.grid.cells) {
      if (s === Solid.Crate) crates++;
      else if (s === Solid.Barrel) barrels++;
    }
    const need = (have: number, want: number): number => clamp(Math.ceil((want - have) * 0.6), 0, want);
    const drops = shuffle(this.plan(need(crates, CRATES.initialCrates), need(barrels, CRATES.initialBarrels)));
    drops.forEach((f, i) => {
      f.t = -0.5 - i * 0.07;
      this.falling.push(f);
    });
  }

  // ------------------------------------------------------------------ rotura

  private at(cell: number): { x: number; z: number } {
    const g = this.world.grid;
    return { x: g.centerX(cell % g.cols), z: g.centerZ(Math.floor(cell / g.cols)) };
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
    const g = this.world.grid;
    if (this.falling.length > 0 || this.shown !== g.version) {
      this.shown = this.falling.length > 0 ? -1 : g.version;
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
    for (let i = 0; i < g.cells.length; i++) {
      const s = g.cells[i] as Solid;
      if (s === Solid.Crate || s === Solid.Barrel) put(i, s, 0);
    }
    for (const f of this.falling) {
      if (f.t > 0) put(f.cell, f.solid, 15 * (1 - f.t * f.t));
    }
    this.crates.count = Math.min(nc, this.crates.instanceMatrix.count);
    this.barrels.count = Math.min(nb, this.barrels.instanceMatrix.count);
    this.crates.instanceMatrix.needsUpdate = true;
    this.barrels.instanceMatrix.needsUpdate = true;
  }
}
