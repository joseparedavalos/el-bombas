import { Color, Group, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3 } from 'three';
import type { Material } from 'three';
import { CELL } from '../../game/config';
import { COLS, HALF_D, HALF_W, Tile, tileAt } from '../../game/level';
import type { Level } from '../../game/level';
import { clamp01, easeOutCubic } from '../../game/math';
import { TILE_FLIGHT } from '../../systems/SectorSystem';
import type { Span } from '../../systems/SectorSystem';
import { Kit } from '../Kit';

const GLOW = 0x45e6ff;
/** De cuánto abajo suben las losas. */
const DROP = 8;

/** Losa de puente: marco de acero, rejilla y canaleta de luz. */
const slab = (): Kit => {
  const k = new Kit();
  const s = CELL - 0.05;
  k.box(s, 0.2, s, { color: 0x3a4659, metal: 0.72, rough: 0.42, at: [0, -0.1, 0], bevel: 0.05 });
  k.box(s - 0.3, 0.02, s - 0.3, { color: 0x222b38, metal: 0.65, rough: 0.55, at: [0, 0.002, 0], bevel: 0 });
  for (let i = -2; i <= 2; i++) k.box(s - 0.46, 0.018, 0.075, { color: 0x5b6a80, metal: 0.8, rough: 0.34, at: [0, 0.018, i * 0.2], bevel: 0 });
  k.radial(4, () => k.box(0.34, 0.02, 0.035, { color: GLOW, glow: 1.7, at: [s / 2 - 0.27, 0.008, s / 2 - 0.1], bevel: 0 }));
  k.box(s * 0.7, 0.3, s * 0.7, { color: 0x151c27, metal: 0.6, rough: 0.6, at: [0, -0.32, 0], bevel: 0.06 });
  k.cyl(0.24, 0.32, 0.12, 12, { color: GLOW, glow: 1.4, at: [0, -0.52, 0] });
  return k;
};

/** Barandilla baja de una losa, a lo largo de X y mirando a +Z. */
const rail = (): Kit => {
  const k = new Kit();
  k.box(CELL, 0.18, 0.2, { color: 0x4b5a70, metal: 0.72, rough: 0.38, at: [0, 0.09, 0.02], bevel: 0.04 });
  k.box(CELL - 0.24, 0.035, 0.07, { color: GLOW, glow: 2.5, at: [0, 0.185, 0.03], bevel: 0.01 });
  k.box(0.16, 0.3, 0.26, { color: 0x5a6a82, metal: 0.75, rough: 0.35, at: [0, 0.15, 0.03], bevel: 0.04 });
  k.box(CELL * 0.8, 0.05, 0.03, { color: GLOW, glow: 1.1, at: [0, -0.12, 0.12], bevel: 0 });
  return k;
};

interface Piece {
  cell: number;
  x: number;
  z: number;
  turn: number;
}

interface View {
  span: Span;
  root: Group;
  slabs: InstancedMesh;
  rails: InstancedMesh;
  tiles: Piece[];
  sides: Piece[];
  /** Reloj propio: sigue corriendo un poco después de la última losa para apagar su destello. */
  clock: number;
  total: number;
}

/** Los puentes entre distritos, que se montan losa a losa delante del jugador. */
export class Bridges {
  readonly root = new Group();
  private readonly views: View[];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly spin = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly axis = new Vector3();
  private readonly c = new Color();

  constructor(level: Level, spans: readonly Span[], mat: Material) {
    const slabGeometry = slab().build();
    const railGeometry = rail().build();
    this.views = spans.map((span) => {
      const tiles: Piece[] = [];
      const sides: Piece[] = [];
      const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
      span.bridge.cells.forEach((i, cell) => {
        const c = i % COLS;
        const r = Math.floor(i / COLS);
        const x = (c + 0.5) * CELL - HALF_W;
        const z = (r + 0.5) * CELL - HALF_D;
        tiles.push({ cell, x, z, turn: 0 });
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.z0 = Math.min(box.z0, z);
        box.z1 = Math.max(box.z1, z);
        for (const [dc, dr, turn] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]] as const) {
          if (tileAt(level, c + dc, r + dr) === Tile.None) sides.push({ cell, x: x + dc * (CELL / 2 - 0.06), z: z + dr * (CELL / 2 - 0.06), turn });
        }
      });
      const slabs = new InstancedMesh(slabGeometry, mat, tiles.length);
      const rails = new InstancedMesh(railGeometry, mat, Math.max(1, sides.length));
      const center = new Vector3((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2);
      const sphere = new Sphere(center, Math.hypot(box.x1 - box.x0, box.z1 - box.z0) / 2 + 3);
      const root = new Group();
      for (const mesh of [slabs, rails]) {
        mesh.boundingSphere = sphere;
        mesh.receiveShadow = true;
        for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, this.c.setRGB(1, 1, 1));
        root.add(mesh);
      }
      root.visible = false;
      this.root.add(root);
      return { span, root, slabs, rails, tiles, sides, clock: -1, total: TILE_FLIGHT + tiles.length * span.step + 1 };
    });
  }

  update(dt: number): void {
    for (const v of this.views) {
      const { t } = v.span;
      if (t < 0) {
        // Retirado en plena partida: se desmonta delante del jugador, de la última losa a la primera.
        v.clock = v.span.withdrawn ? v.clock - dt * 1.6 : -1;
        v.root.visible = v.clock > 0;
        if (v.clock <= 0) v.clock = -1;
        else this.lay(v);
        continue;
      }
      v.root.visible = true;
      if (v.clock >= v.total) {
        // Partida nueva con el puente a medio tender.
        if (t >= v.total - 1.1) continue;
        v.clock = t;
      }
      v.clock = v.clock < 0 || t >= v.total ? Math.min(t, v.total) : Math.min(v.clock + dt, v.total);
      this.lay(v);
    }
  }

  private lay(v: View): void {
    this.place(v.slabs, v.tiles, v);
    this.place(v.rails, v.sides, v);
  }

  private place(mesh: InstancedMesh, pieces: readonly Piece[], v: View): void {
    pieces.forEach((o, i) => {
      const t = v.clock - o.cell * v.span.step;
      const k = easeOutCubic(clamp01(t / TILE_FLIGHT));
      const tumble = (1 - k) * 2.2;
      this.axis.set(Math.sin(o.cell * 1.7), 0, Math.cos(o.cell * 1.7));
      this.q.setFromAxisAngle(this.p.set(0, 1, 0), o.turn).premultiply(this.spin.setFromAxisAngle(this.axis, tumble));
      const size = t <= 0 ? 0 : 0.35 + 0.65 * k;
      this.m.compose(this.p.set(o.x, -(1 - k) * DROP, o.z), this.q, this.s.setScalar(size));
      mesh.setMatrixAt(i, this.m);
      // Recién encajada brilla; luego se queda en su color.
      const flash = 1 + 5 * clamp01(1 - Math.abs(t - TILE_FLIGHT) / 0.32);
      mesh.setColorAt(i, this.c.setRGB(flash, flash, flash));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
