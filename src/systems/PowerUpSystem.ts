import { Mesh } from 'three';
import { POWERS } from '../entities/PowerUp';
import type { PowerKind, PowerUp } from '../entities/PowerUp';
import { BOMB, CRATES, MAX_SHIELD, MAX_SPEED_LEVEL } from '../game/config';
import { chance, damp, easeOutBack, rand } from '../game/math';
import type { World } from '../game/World';
import { Mark } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial } from '../gfx/materials';
import { powerGeometry } from '../gfx/models/props';

const LIFE = 16;
const BLINK = 4;
const MAGNET = 2.4;
/** Una pieza de jefe reventada también puede soltar algo: el combate es largo. */
const PART_DROP = 0.34;
const KINDS = Object.keys(POWERS) as PowerKind[];

/** Mejoras que sueltan cajas, barriles, élites y mini-jefes. */
export class PowerUpSystem {
  readonly list: PowerUp[] = [];
  private readonly pool: Record<PowerKind, Mesh[]> = { bomb: [], radius: [], speed: [], shield: [], mega: [] };
  private readonly geometry = Object.fromEntries(KINDS.map((k) => [k, powerGeometry(k)])) as Record<PowerKind, ReturnType<typeof powerGeometry>>;
  private readonly tint = Object.fromEntries(KINDS.map((k) => [k, rgb(POWERS[k].color)])) as Record<PowerKind, RGB>;
  private readonly mat = new SurfaceMaterial({ color: 0xffffff, strength: 0.5 });
  /** Cajas rotas seguidas sin premio. */
  private dry = 0;

  constructor(private readonly world: World) {
    world.bus.on('robot:kill', ({ robot, x, z }) => {
      if (robot.boss) for (let i = 0; i < 3; i++) this.spawn(this.choose(), x, z, 5);
      else if (robot.elite || (robot.part && robot.hp <= 0 && world.robots.boss && chance(PART_DROP))) this.spawn(this.choose(), x, z);
    });
  }

  reset(): void {
    for (const p of this.list) this.recycle(p);
    this.list.length = 0;
    this.dry = CRATES.pity - 2;
  }

  maybeDrop(x: number, z: number): void {
    this.dry++;
    if (this.dry < CRATES.pity && !chance(CRATES.dropChance)) return;
    this.dry = 0;
    this.spawn(this.choose(), x, z);
  }

  /** Reparto ponderado que ignora lo que el jugador ya tiene al máximo. */
  private choose(): PowerKind {
    const p = this.world.player;
    const weights: Record<PowerKind, number> = {
      bomb: p.maxBombs < BOMB.maxCount ? 30 : 0,
      radius: p.radiusLevel < BOMB.maxRadiusLevel ? 27 : 0,
      speed: p.speedLevel < MAX_SPEED_LEVEL ? 14 : 0,
      shield: p.shield < MAX_SHIELD ? (p.hp < 45 ? 34 : 18) : 0,
      mega: 12,
    };
    let roll = Math.random() * KINDS.reduce((n, k) => n + weights[k], 0);
    for (const k of KINDS) {
      roll -= weights[k];
      if (roll < 0) return k;
    }
    return 'mega';
  }

  spawn(kind: PowerKind, x: number, z: number, burst = 2.4): void {
    const mesh = this.pool[kind].pop() ?? new Mesh(this.geometry[kind], this.mat);
    mesh.castShadow = true;
    mesh.visible = true;
    this.world.scene.add(mesh);
    const a = rand(0, Math.PI * 2);
    const at = this.world.grid.ground({ x, z }, 0.4);
    this.list.push({ kind, x: at.x, z: at.z, age: 0, mesh, vx: Math.sin(a) * burst, vz: Math.cos(a) * burst });
    this.world.bus.emit('power:spawn', { kind, x: at.x, z: at.z });
  }

  private recycle(p: PowerUp): void {
    p.mesh.visible = false;
    this.pool[p.kind].push(p.mesh);
  }

  update(dt: number): void {
    const pl = this.world.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]!;
      p.age += dt;
      p.vx = damp(p.vx, 0, 4, dt);
      p.vz = damp(p.vz, 0, 4, dt);
      const dx = pl.x - p.x;
      const dz = pl.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      if (pl.alive && p.age > 0.35) {
        if (d < 0.85) {
          this.list.splice(i, 1);
          this.recycle(p);
          pl.apply(p.kind);
          this.world.bus.emit('power:pick', { kind: p.kind, label: POWERS[p.kind].label, x: p.x, z: p.z });
          continue;
        }
        if (d < MAGNET) {
          const pull = 7 * (1.25 - d / MAGNET);
          p.x += (dx / d) * pull * dt;
          p.z += (dz / d) * pull * dt;
        }
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      this.world.grid.resolve(p, 0.4);
      if (p.age > LIFE) {
        this.list.splice(i, 1);
        this.recycle(p);
      }
    }
  }

  draw(d: DrawList): void {
    const t = this.world.time;
    for (const p of this.list) {
      const left = LIFE - p.age;
      const on = left > BLINK || Math.sin(p.age * (left < 1.5 ? 26 : 13)) > -0.2;
      p.mesh.visible = on;
      const pop = easeOutBack(Math.min(1, p.age * 3));
      p.mesh.scale.setScalar(Math.max(0.01, pop) * 1.18);
      p.mesh.position.set(p.x, 0.82 + Math.sin(t * 2.6 + p.x) * 0.1 + 1.2 * Math.max(0, 1 - p.age * 2.6), p.z);
      // Oscila en vez de girar del todo: el icono siempre se lee de frente.
      p.mesh.rotation.set(-0.5, Math.sin(t * 1.9 + p.z) * 0.75, 0);
      if (!on) continue;
      const c = this.tint[p.kind];
      d.markers.ring(Mark.Pad, p.x, p.z, 0.95, c, 1);
      d.glows.add(p.x, 0.8, p.z, 1.15, c, 0.42);
      d.beams.line(0, p.x, 0, p.z, p.x, 2.6, p.z, 0.5, c, 0.1);
      d.stains.shadow(p.x, p.z, 0.5, 0.4);
    }
  }
}
