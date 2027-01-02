import { ROBOTS } from '../game/config';
import { COLS, HALF_D, HALF_W, ROWS, Solid, Tile } from '../game/level';
import type { LiquidKind } from '../game/level';
import type { World } from '../game/World';
import { css, h } from './dom';

/** Píxeles de lienzo por celda. */
const S = 3;
const EVERY = 0.09;

const LIQUID: Record<LiquidKind, string> = { lava: '#ff6a10', water: '#0fb8a0', coolant: '#3fc4f0', plasma: '#a03cff' };

/** Plano de la ciudad: distritos, puentes tendidos, destino, robots y El Bombas. */
export class Minimap {
  readonly root: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  /** El plano fijo, ya pintado; se rehace cuando cambia algo del terreno. */
  private readonly base: HTMLCanvasElement;
  private wait = 0;
  private time = 0;
  private drawn = '';

  constructor(private readonly world: World) {
    this.root = h('canvas', 'map');
    this.base = h('canvas');
    for (const c of [this.root, this.base]) {
      c.width = COLS * S;
      c.height = ROWS * S;
    }
    this.root.setAttribute('aria-hidden', 'true');
    this.ctx = this.root.getContext('2d')!;
  }

  private paintBase(): void {
    const g = this.base.getContext('2d')!;
    const { tile, ground, sectorOf, sectors, bridges } = this.world.grid.level;
    const { spans, target } = this.world.sectors;
    g.clearRect(0, 0, this.base.width, this.base.height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        const t = tile[i];
        if (t === Tile.None || t === Tile.Bridge) continue;
        const s = sectors[sectorOf[i]!]!;
        const goal = s === target;
        g.globalAlpha = t === Tile.Liquid ? 0.95 : ground[i] === Solid.Block ? 0.2 : goal ? 0.72 : 0.36;
        g.fillStyle = t === Tile.Liquid ? LIQUID[s.liquid] : css(s.color);
        g.fillRect(c * S, r * S, S, S);
      }
    }
    g.globalAlpha = 0.85;
    g.fillStyle = '#d9f6ff';
    for (const b of bridges) {
      const { placed } = spans[b.index]!;
      for (let k = 0; k < placed; k++) {
        const i = b.cells[k]!;
        g.fillRect((i % COLS) * S, Math.floor(i / COLS) * S, S, S);
      }
    }
    g.globalAlpha = 1;
  }

  update(dt: number): void {
    this.time += dt;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY;
    const { grid, sectors, robots, powers, player: p } = this.world;
    const state = `${grid.level.id}/${sectors.target.index}/${sectors.spans.reduce((n, s) => n + s.placed, 0)}`;
    if (state !== this.drawn) {
      this.drawn = state;
      this.paintBase();
    }

    const g = this.ctx;
    const { width: w, height: hgt } = this.root;
    const px = (x: number): number => ((x + HALF_W) / (HALF_W * 2)) * w;
    const pz = (z: number): number => ((z + HALF_D) / (HALF_D * 2)) * hgt;
    g.clearRect(0, 0, w, hgt);
    g.drawImage(this.base, 0, 0);

    if (sectors.guiding && !sectors.arrived) {
      const t = (this.time * 0.8) % 1;
      const { x, z } = sectors.goal;
      g.lineWidth = 3.5;
      g.strokeStyle = `rgba(255, 255, 255, ${(1 - t).toFixed(2)})`;
      g.beginPath();
      g.arc(px(x), pz(z), 6 + t * 26, 0, Math.PI * 2);
      g.stroke();
    }
    const dot = (x: number, z: number, r: number, color: string): void => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(px(x), pz(z), r, 0, Math.PI * 2);
      g.fill();
    };
    for (const o of powers.list) dot(o.x, o.z, 3.4, '#ffffff');
    for (const r of robots.list) {
      // El cuerpo de un jefe se ve como una cola de puntos de su color.
      if (r.part && !r.active) continue;
      dot(r.x, r.z, r.boss ? 10 : 5.4, '#05080f');
      // Las copias de un Espejismo, igual que los demás: si no, el mapa las delata.
      dot(r.x, r.z, r.boss ? 8 : 4, r.boss || (r.part && !r.phantom) ? css(ROBOTS[r.kind].color) : '#ff4a4a');
    }
    // El jugador: punta de flecha con su rumbo.
    g.save();
    g.translate(px(p.x), pz(p.z));
    g.rotate(Math.PI - p.heading);
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(8, 9);
    g.lineTo(0, 4.5);
    g.lineTo(-8, 9);
    g.closePath();
    g.lineWidth = 3;
    g.strokeStyle = '#05080f';
    g.stroke();
    g.fillStyle = '#ffb21f';
    g.fill();
    g.restore();
  }
}
