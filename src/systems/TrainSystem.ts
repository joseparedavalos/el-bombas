import { InstancedMesh, Object3D } from 'three';
import type { Robot } from '../entities/robots/Robot';
import { PLAYER, TRAIN } from '../game/config';
import type { Track } from '../game/level';
import type { Vec2 } from '../game/MapGrid';
import { clamp01, rand } from '../game/math';
import type { World } from '../game/World';
import { Beam } from '../gfx/batches';
import { rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';
import { SurfaceMaterial, shadowOnly } from '../gfx/materials';
import { trainCar, trainHead, trainShade } from '../gfx/models/train';

interface Run {
  readonly track: Track;
  /** Segundos hasta que se anuncie el siguiente. */
  wait: number;
  /** Segundos desde que arrancó el que viene; negativo mientras solo se anuncia. */
  t: number;
  on: boolean;
  passed: boolean;
  readonly hit: Set<Robot>;
}

const RED = rgb(0xff2a2a, 1.1);
const LAMP = rgb(0xdff6ff, 1.1);
const LENGTH = TRAIN.cars * TRAIN.car;
/** Metros fuera del andén desde los que arranca y hasta los que se le ve, por el lado abierto y por el del túnel. */
const OPEN = 50;
const TUNNEL = 12;
/** Dentro del túnel, a partir de aquí un vagón ya no se ve. */
const HIDDEN = 8.6;
const MAX_TRAINS = 2;

/**
 * Trenes que cruzan el andén por sus vías y se llevan por delante a quien
 * pillen, sea quien sea. Siempre se anuncian: luces en la vía y bocina. Por el
 * este entran y salen de un túnel; por el oeste, de la nada.
 */
export class TrainSystem {
  private runs: Run[] = [];
  /** Un convoy blindado ocupa las vías: los demás trenes esperan. */
  private closed = false;
  private readonly heads: InstancedMesh;
  private readonly cars: InstancedMesh;
  private readonly shade: InstancedMesh;
  private readonly dummy = new Object3D();

  constructor(private readonly world: World) {
    const mat = new SurfaceMaterial({ color: 0x9fd8ff, strength: 0.35 });
    this.heads = new InstancedMesh(trainHead(), mat, MAX_TRAINS * 2);
    this.cars = new InstancedMesh(trainCar(), mat, MAX_TRAINS * (TRAIN.cars - 2));
    this.shade = new InstancedMesh(trainShade(), shadowOnly, MAX_TRAINS * TRAIN.cars);
    this.shade.castShadow = true;
    for (const m of [this.heads, this.cars, this.shade]) {
      m.frustumCulled = false;
      m.count = 0;
      world.scene.add(m);
    }
  }

  reset(): void {
    this.closed = false;
    this.runs = this.world.grid.level.tracks.map((track) => ({
      track, wait: 2.5 + track.index * 3.5, t: 0, on: false, passed: false, hit: new Set(),
    }));
  }

  /** No sale ninguno más hasta nuevo aviso. */
  close(): void {
    this.closed = true;
  }

  /** Vuelve el servicio, sin prisas. */
  open(): void {
    this.closed = false;
    for (const r of this.runs) r.wait = 7 + r.track.index * 3.5;
  }

  /** ¿Queda alguno pasando o anunciado? */
  get busy(): boolean {
    return this.runs.some((r) => r.on);
  }

  /** Lo que recorre el morro antes de pisar el andén. */
  private static approach({ dir }: Track): number {
    return dir > 0 ? OPEN : TUNNEL;
  }

  private nose({ track, t }: Run): number {
    const from = track.dir > 0 ? track.x0 : track.x1;
    return from + track.dir * (t * TRAIN.speed - TrainSystem.approach(track));
  }

  /** ¿Pasa o está a punto de pasar un tren por aquí? */
  threatens(x: number, z: number, margin: number): Run | null {
    for (const r of this.runs) {
      const { track } = r;
      if (r.on && Math.abs(z - track.z) < TRAIN.half + margin && x > track.x0 - 1 && x < track.x1 + 1) return r;
    }
    return null;
  }

  update(dt: number): void {
    const { bus, player: p } = this.world;
    for (const r of this.runs) {
      const { track } = r;
      if (!r.on) {
        if (this.closed) continue;
        r.wait -= dt;
        if (r.wait > 0) continue;
        r.on = true;
        r.passed = false;
        r.hit.clear();
        r.t = TrainSystem.approach(track) / TRAIN.speed - TRAIN.warn;
        bus.emit('train:warn', { track, time: TRAIN.warn });
        continue;
      }
      r.t += dt;
      if (r.t < 0) continue;
      const nose = this.nose(r);
      if (!r.passed && (nose - p.x) * track.dir > -16) {
        r.passed = true;
        bus.emit('train:pass', { track, time: LENGTH / TRAIN.speed });
      }
      this.sweep(r, nose);
      const gone = (nose - track.dir * LENGTH - (track.dir > 0 ? track.x1 + TUNNEL : track.x0 - OPEN)) * track.dir;
      if (gone < 0) continue;
      r.on = false;
      r.wait = rand(TRAIN.every[0], TRAIN.every[1]);
    }
  }

  /** Arrolla a quien esté en la vía y cierra el paso a los demás. */
  private sweep(run: Run, nose: number): void {
    const { player: p, robots, bombs, grid } = this.world;
    const { track, hit } = run;
    const tail = nose - track.dir * LENGTH;
    const lo = Math.max(track.x0, Math.min(nose, tail));
    const hi = Math.min(track.x1, Math.max(nose, tail));
    if (hi <= lo) return;
    /** Saca un cuerpo de la vía. Devuelve si lo ha pillado de lleno. */
    const clear = (b: Vec2, radius: number): boolean => {
      const dz = b.z - track.z;
      if (b.x < lo - radius || b.x > hi + radius || Math.abs(dz) >= TRAIN.half + radius) return false;
      b.z = track.z + Math.sign(dz || 1) * (TRAIN.half + radius);
      grid.resolve(b, radius);
      return Math.abs(dz) < TRAIN.half + 0.12;
    };
    if (p.alive && !p.away) {
      const { x, z } = p;
      // Lo manda hacia el lado por el que le ha dado, y hacia delante.
      if (clear(p, PLAYER.radius)) p.hurt(TRAIN.damage, x - track.dir * 0.5, track.z - Math.sign(z - track.z || 1) * 0.5);
    }
    for (const r of robots.list) {
      if (!r.active || r.part || r.boss || r.midY > TRAIN.height) continue;
      const { x, z } = r;
      if (!clear(r, r.radius) || hit.has(r)) continue;
      hit.add(r);
      r.damage(TRAIN.robot, x - track.dir, track.z - Math.sign(z - track.z || 1) * 0.8, 0, bombs.newChain(), false);
    }
    // Las bombas puestas en la vía estallan al paso del tren.
    bombs.ignite((b) => b.x > lo && b.x < hi && Math.abs(b.z - track.z) < TRAIN.half);
  }

  draw(d: DrawList): void {
    let heads = 0;
    let cars = 0;
    let all = 0;
    const time = this.world.time;
    for (const r of this.runs) {
      if (!r.on) continue;
      const { track } = r;
      const warn = clamp01((r.t + TRAIN.warn - TrainSystem.approach(track) / TRAIN.speed) * 5);
      const beat = 0.75 + 0.25 * Math.sin(time * 16);
      const start = track.dir > 0 ? track.x0 : track.x1;
      d.markers.lane(start, track.z, (track.dir * Math.PI) / 2, track.x1 - track.x0, 1.42, RED, 0.8 * warn * beat, 0);
      if (r.t < 0) continue;
      const nose = this.nose(r);
      for (let i = 0; i < TRAIN.cars; i++) {
        const x = nose - track.dir * (i + 0.5) * TRAIN.car;
        if (x > track.x1 + HIDDEN || x < track.x0 - OPEN - 8) continue;
        const end = i === TRAIN.cars - 1;
        this.dummy.position.set(x, 0, track.z);
        this.dummy.rotation.y = ((end ? -track.dir : track.dir) * Math.PI) / 2;
        this.dummy.updateMatrix();
        if (i === 0 || end) this.heads.setMatrixAt(heads++, this.dummy.matrix);
        else this.cars.setMatrixAt(cars++, this.dummy.matrix);
        this.shade.setMatrixAt(all++, this.dummy.matrix);
      }
      if (nose > track.x1 + 1) continue;
      for (const s of [-0.72, 0.72]) d.glows.add(nose - track.dir * 0.5, 0.95, track.z + s, 1.5, LAMP, 1);
      d.beams.line(Beam.Cone, nose, 1, track.z, nose + track.dir * 10, 0.1, track.z, 2.5, LAMP, 0.3);
    }
    for (const [m, n] of [[this.heads, heads], [this.cars, cars], [this.shade, all]] as const) {
      m.count = n;
      if (n > 0) m.instanceMatrix.needsUpdate = true;
    }
  }
}
