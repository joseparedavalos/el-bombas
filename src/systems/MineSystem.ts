import { InstancedMesh, Matrix4, Object3D } from 'three';
import type { Robot } from '../entities/robots/Robot';
import { BLASTS, BOMB } from '../game/config';
import { clamp01, easeOutBack, lerp, rand } from '../game/math';
import type { World } from '../game/World';
import { Mark } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial } from '../gfx/materials';
import { mineGeometry } from '../gfx/models/props';

interface Mine {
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

const MAX = 12;
const FLIGHT = 0.6;
const ARM = 0.7;
const LIFE = 15;
const TRIGGER = 1.55;
const FUSE = 0.62;
const VIOLET = rgb(0xa468ff);
const RED = rgb(0xff2a52, 1.15);

/**
 * Minas de proximidad de la Araña. Avisan antes de estallar y saltan en
 * cadena con cualquier bomba: se pueden volver contra los robots.
 */
export class MineSystem {
  readonly list: Mine[] = [];
  private readonly mesh: InstancedMesh;
  private readonly dummy = new Object3D();

  constructor(private readonly world: World) {
    this.mesh = new InstancedMesh(mineGeometry(), new SurfaceMaterial({ color: 0xb48cff, strength: 0.45 }), MAX);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setMatrixAt(0, new Matrix4());
    world.scene.add(this.mesh);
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

  /** Lanza una mina en globo. Devuelve false si ahí no puede quedarse. */
  toss(owner: Robot, from: { x: number; y: number; z: number }, x: number, z: number): boolean {
    const { grid } = this.world;
    if (this.list.length >= MAX || grid.hollow(x, z) || grid.topAt(x, z) > 0) return false;
    if (this.list.some((m) => Math.hypot(m.x - x, m.z - z) < 1.3)) return false;
    this.list.push({ x, z, from, owner, spin: rand(0, 6), age: -FLIGHT, fuse: -1, tick: 0 });
    return true;
  }

  private blow(m: Mine, delay: number, depth: number, chain: number): void {
    this.world.bombs.schedule(delay, {
      kind: 'mine', x: m.x, y: 0.35, z: m.z, radius: BLASTS.mine.radius, damage: BLASTS.mine.damage,
      depth, chain, host: null, hostDamage: 0, stacked: 1, playerDamage: BLASTS.mine.playerDamage,
    });
  }

  update(dt: number): void {
    const { player: p, bus, bombs } = this.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]!;
      m.age += dt;
      if (m.fuse < 0) {
        if (m.age > LIFE) this.list.splice(i, 1);
        else if (m.age > ARM && p.alive && Math.hypot(p.x - m.x, p.z - m.z) < TRIGGER) {
          m.fuse = FUSE;
          m.tick = 0;
          bus.emit('mine:arm', { x: m.x, z: m.z });
        }
        continue;
      }
      m.fuse -= dt;
      m.tick -= dt;
      if (m.tick <= 0) {
        m.tick = 0.09;
        bus.emit('mine:tick', { x: m.x, z: m.z });
      }
      if (m.fuse > 0) continue;
      this.list.splice(i, 1);
      this.blow(m, 0, 0, bombs.newChain());
    }
  }

  draw(d: DrawList): void {
    const t = this.world.time;
    this.list.forEach((m, i) => {
      const air = clamp01(-m.age / FLIGHT);
      const hot = m.fuse >= 0;
      const x = lerp(m.x, m.from.x, air);
      const y = lerp(0, m.from.y, air) + 1.7 * 4 * air * (1 - air);
      const z = lerp(m.z, m.from.z, air);
      const land = m.age < 0 ? 0.8 : easeOutBack(clamp01(0.5 + m.age * 3));
      const size = land * clamp01((LIFE - m.age) * 2.5);
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(air * 7, m.spin, air * 4);
      this.dummy.scale.setScalar(Math.max(0.01, size) * (hot ? 1.12 + 0.08 * Math.sin(t * 60) : 1));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      d.stains.shadow(x, z, 0.55, 0.5 * size);
      const blink = hot ? 1.5 : m.age < ARM ? 0.5 : 0.35 + 0.65 * Math.max(0, Math.sin(t * 5 + m.spin));
      d.glows.add(x, y + 0.36, z, hot ? 1.1 : 0.62, hot ? RED : VIOLET, blink * size);
      if (hot) d.markers.ring(Mark.Danger, m.x, m.z, BLASTS.mine.radius, RED, 1, 1 - m.fuse / FUSE);
      else if (m.age > ARM) d.markers.ring(Mark.Preview, m.x, m.z, TRIGGER, VIOLET, 0.65 * size);
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
