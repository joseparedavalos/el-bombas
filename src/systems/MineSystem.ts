import { InstancedMesh, Matrix4, Object3D } from 'three';
import type { BufferGeometry } from 'three';
import type { Robot } from '../entities/robots/Robot';
import { BLASTS, BOMB } from '../game/config';
import { clamp01, easeOutBack, lerp, rand } from '../game/math';
import type { World } from '../game/World';
import { Mark } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial } from '../gfx/materials';
import { chargeGeometry, mineGeometry } from '../gfx/models/props';

export type MineKind = 'mine' | 'charge';

interface Spec {
  readonly geometry: () => BufferGeometry;
  readonly rim: number;
  readonly light: RGB;
  /** Lo que tarda en caer y lo alto que vuela. */
  readonly flight: number;
  readonly hop: number;
  /** Distancia a la que despierta; 0 = la mecha corre desde que toca el suelo. */
  readonly trigger: number;
  readonly fuse: number;
  /** Altura de la luz que parpadea. */
  readonly lamp: number;
}

const RED = rgb(0xff2a52, 1.15);
const ORANGE = rgb(0xff6a1e, 1.15);

const SPECS: Record<MineKind, Spec> = {
  /** De la Araña: duerme en el suelo hasta que El Bombas se acerca. */
  mine: { geometry: mineGeometry, rim: 0xb48cff, light: rgb(0xa468ff), flight: 0.6, hop: 1.7, trigger: 1.55, fuse: 0.62, lamp: 0.36 },
  /** Del Demoledor: una bomba como las del jugador, pero suya. */
  charge: { geometry: chargeGeometry, rim: 0xff9a60, light: ORANGE, flight: 0.74, hop: 2.9, trigger: 0, fuse: 1.45, lamp: 0.6 },
};
const KINDS = Object.keys(SPECS) as MineKind[];

interface Mine {
  readonly kind: MineKind;
  x: number;
  z: number;
  /** De dónde sale volando hasta su sitio. */
  from: { x: number; y: number; z: number };
  spin: number;
  owner: Robot;
  /** Negativa mientras va por el aire. */
  age: number;
  /** Cuenta atrás una vez pisada; -1 mientras duerme. */
  fuse: number;
  tick: number;
}

/** De cada clase. */
const MAX = 12;
const ARM = 0.7;
const LIFE = 15;

/**
 * Explosivos enemigos. Avisan antes de estallar y saltan en cadena con
 * cualquier bomba: se pueden volver contra los robots.
 */
export class MineSystem {
  readonly list: Mine[] = [];
  private readonly meshes: Record<MineKind, InstancedMesh>;
  private readonly dummy = new Object3D();

  constructor(private readonly world: World) {
    const make = (kind: MineKind): InstancedMesh => {
      const { geometry, rim } = SPECS[kind];
      const m = new InstancedMesh(geometry(), new SurfaceMaterial({ color: rim, strength: 0.45 }), MAX);
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.setMatrixAt(0, new Matrix4());
      world.scene.add(m);
      return m;
    };
    this.meshes = { mine: make('mine'), charge: make('charge') };
    world.bus.on('blast', (b) => {
      if (b.kind === 'boss') return;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const m = this.list[i]!;
        if (m.age < 0 || Math.hypot(m.x - b.x, m.z - b.z) > b.radius + 0.2) continue;
        this.list.splice(i, 1);
        this.blow(m, BOMB.chainDelay, b.depth + 1, b.chain);
      }
    });
  }

  reset(): void {
    this.list.length = 0;
  }

  /** Cuántas tiene puestas un robot. */
  countOf(owner: Robot): number {
    return this.list.reduce((n, m) => n + (m.owner === owner ? 1 : 0), 0);
  }

  /** Lanza una en globo. Devuelve false si ahí no puede quedarse. */
  toss(kind: MineKind, owner: Robot, from: { x: number; y: number; z: number }, x: number, z: number): boolean {
    const { grid } = this.world;
    if (grid.hollow(x, z) || grid.topAt(x, z) > 0) return false;
    const kin = this.list.filter((m) => m.kind === kind);
    if (kin.length >= MAX || kin.some((m) => Math.hypot(m.x - x, m.z - z) < 1.3)) return false;
    const { flight, trigger, fuse } = SPECS[kind];
    this.list.push({ kind, x, z, from, owner, spin: rand(0, 6), age: -flight, fuse: trigger > 0 ? -1 : fuse, tick: 0 });
    return true;
  }

  private blow(m: Mine, delay: number, depth: number, chain: number): void {
    const { radius, damage, playerDamage } = BLASTS[m.kind];
    this.world.bombs.schedule(delay, {
      kind: m.kind, x: m.x, y: 0.35, z: m.z, radius, damage, depth, chain,
      host: null, hostDamage: 0, stacked: 1, playerDamage,
    });
  }

  update(dt: number): void {
    const { player: p, bus, bombs } = this.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]!;
      const { trigger, fuse } = SPECS[m.kind];
      m.age += dt;
      if (m.age < 0) continue;
      if (m.fuse < 0) {
        if (m.age > LIFE) this.list.splice(i, 1);
        else if (m.age > ARM && p.alive && Math.hypot(p.x - m.x, p.z - m.z) < trigger) {
          m.fuse = fuse;
          m.tick = 0;
          bus.emit('mine:arm', { x: m.x, z: m.z });
        }
        continue;
      }
      m.fuse -= dt;
      m.tick -= dt;
      if (m.tick <= 0) {
        m.tick = 0.07 + 0.2 * Math.max(0, m.fuse - 0.35);
        bus.emit('mine:tick', { x: m.x, z: m.z });
      }
      if (m.fuse > 0) continue;
      this.list.splice(i, 1);
      this.blow(m, 0, 0, bombs.newChain());
    }
  }

  draw(d: DrawList): void {
    const t = this.world.time;
    const count: Record<MineKind, number> = { mine: 0, charge: 0 };
    for (const m of this.list) {
      const { flight, hop, trigger, fuse, lamp, light } = SPECS[m.kind];
      const mesh = this.meshes[m.kind];
      const air = clamp01(-m.age / flight);
      const lit = m.fuse >= 0 && m.age >= 0;
      const hot = lit && m.fuse < 0.62;
      const x = lerp(m.x, m.from.x, air);
      const y = lerp(0, m.from.y, air) + hop * 4 * air * (1 - air);
      const z = lerp(m.z, m.from.z, air);
      const land = m.age < 0 ? 0.8 : easeOutBack(clamp01(0.5 + m.age * 3));
      const size = land * (m.fuse >= 0 ? 1 : clamp01((LIFE - m.age) * 2.5));
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(air * 7, m.spin, air * 4);
      this.dummy.scale.setScalar(Math.max(0.01, size) * (hot ? 1.12 + 0.08 * Math.sin(t * 60) : 1));
      this.dummy.updateMatrix();
      mesh.setMatrixAt(count[m.kind]++, this.dummy.matrix);
      d.stains.shadow(x, z, 0.55, 0.5 * size);
      const blink = hot ? 1.5 : m.age < ARM && trigger > 0 ? 0.5 : 0.35 + 0.65 * Math.max(0, Math.sin(t * (lit ? 14 : 5) + m.spin));
      d.glows.add(x, y + lamp, z, hot ? 1.1 : 0.62, hot ? RED : light, blink * size);
      const { radius } = BLASTS[m.kind];
      // La carga enseña su anillo desde que sale por el aire: hay que saber de dónde apartarse.
      if (trigger === 0) d.markers.ring(Mark.Danger, m.x, m.z, radius, hot ? RED : ORANGE, 1, 1 - (m.fuse + Math.max(0, -m.age)) / (fuse + flight));
      else if (lit) d.markers.ring(Mark.Danger, m.x, m.z, radius, RED, 1, 1 - m.fuse / fuse);
      else if (m.age > ARM) d.markers.ring(Mark.Preview, m.x, m.z, trigger, light, 0.65 * size);
    }
    for (const kind of KINDS) {
      this.meshes[kind].count = count[kind];
      this.meshes[kind].instanceMatrix.needsUpdate = true;
    }
  }
}
