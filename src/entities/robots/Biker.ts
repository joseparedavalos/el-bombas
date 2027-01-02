import { clamp, damp, distToSegment, headingOf, rand } from '../../game/math';
import { Mask } from '../../game/MapGrid';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

/** La estela: lo que arde, a qué distancia quema, cuánto y su altura. */
const TRAIL = { life: 2.7, reach: 0.42, damage: 10, height: 0.72 };
/** Cada cuánto deja un nudo aunque vaya recto. */
const KNOT = 0.3;
const RAM = 12;
/** Norte, este, sur y oeste: solo gira en ángulo recto. */
const TURNS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

interface Knot {
  x: number;
  z: number;
  /** Momento en que pasó por aquí. */
  at: number;
}

/**
 * Motorista: cruza el distrito a toda velocidad, gira en ángulo recto y deja
 * tras de sí un muro de luz que quema. No apunta al jugador: le corta el paso.
 * Como siempre va en línea recta, se le caza poniendo la bomba por delante.
 */
export class Biker extends Robot {
  protected override readonly pushable = 0.55;
  private dir = 0;
  private t = 0;
  private knots: Knot[] = [];
  private lastKnot = 0;
  private tilt = 0;
  private buck = 0;
  private wheel = 0;
  private stuck = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'biker', x, z, elite, hpScale);
    const p = world.player;
    this.dir = Math.abs(p.x - x) > Math.abs(p.z - z) ? (p.x > x ? 1 : 3) : p.z > z ? 2 : 0;
  }

  private get life(): number {
    return this.elite ? TRAIL.life * 1.35 : TRAIL.life;
  }

  protected think(dt: number): void {
    const { player: p, time } = this.world;
    this.t -= dt;
    this.buck = damp(this.buck, 0, 5, dt);
    const [dx, dz] = TURNS[this.dir]!;
    if (this.t <= 0 || this.clear(this.dir, 1.7) < 1.6) this.steerAway();
    const moved = Math.hypot(this.vx, this.vz);
    // Atascado contra algo que la rejilla no ve (otro robot, un tren…): da la vuelta.
    this.stuck = moved < this.speed * 0.3 ? this.stuck + dt : 0;
    if (this.stuck > 0.5) {
      this.stuck = 0;
      this.take((this.dir + 2) % 4, 0.5);
    }
    this.drive(dx * this.speed, dz * this.speed, 13, dt);
    this.face(headingOf(dx, dz), 15, dt);
    this.wheel += moved * dt;
    if (time - this.lastKnot > KNOT) this.knot();
    if (p.alive && !p.dashing) {
      if (this.distToPlayer() < this.radius + 0.45) p.hurt(RAM, this.x, this.z);
      else this.burn();
    }
  }

  /** Metros libres hacia un rumbo, a lo ancho de la moto. */
  private clear(dir: number, max: number): number {
    const [dx, dz] = TURNS[dir]!;
    let k = 1;
    for (const o of [-0.5, 0.5]) {
      const x = this.x + dz * o;
      const z = this.z + dx * o;
      k = Math.min(k, this.world.grid.raycast(x, z, x + dx * max, z + dz * max, Mask.Walk));
    }
    return k * max;
  }

  /** Elige el siguiente tramo: el que mejor le corte el paso al jugador. */
  private steerAway(): void {
    const p = this.world.player;
    const gx = p.x + p.vx * 0.5;
    const gz = p.z + p.vz * 0.5;
    let best = Infinity;
    let pickDir = -1;
    let pickLen = 0;
    for (let i = 0; i < 4; i++) {
      if (i === (this.dir + 2) % 4) continue;
      const free = this.clear(i, 11);
      if (free < 2.6) continue;
      const [dx, dz] = TURNS[i]!;
      const along = (gx - this.x) * dx + (gz - this.z) * dz;
      // Pasa de largo un poco: el muro tiene que quedar delante, no encima.
      const len = Math.min(free - 1.2, along > 1 ? along + rand(0.6, 2) : rand(2.5, 4.5));
      const cost = Math.hypot(this.x + dx * len - gx, this.z + dz * len - gz) + (i === this.dir ? 0 : 0.8) + rand(0, 2);
      if (cost >= best) continue;
      best = cost;
      pickDir = i;
      pickLen = len;
    }
    if (pickDir < 0) {
      // Callejón sin salida: el rumbo con más sitio, aunque sea volver atrás.
      let most = 0;
      for (let i = 0; i < 4; i++) {
        const free = this.clear(i, 6);
        if (free <= most) continue;
        most = free;
        pickDir = i;
        pickLen = Math.max(1, free - 1.2);
      }
      if (pickDir < 0) return;
    }
    this.take(pickDir, clamp(pickLen / this.speed, 0.22, 1.5));
  }

  private take(dir: number, time: number): void {
    this.t = time;
    if (dir === this.dir) return;
    const side = (dir - this.dir + 4) % 4 === 1 ? 1 : -1;
    this.dir = dir;
    this.buck = side;
    this.knot();
    this.alert('rev');
  }

  private knot(): void {
    const { time } = this.world;
    this.lastKnot = time;
    this.knots.push({ x: this.x, z: this.z, at: time });
    while (this.knots.length > 1 && time - this.knots[1]!.at > this.life) this.knots.shift();
  }

  /** Recorre los tramos encendidos, del más viejo al más nuevo. */
  private walkTrail(fn: (ax: number, az: number, bx: number, bz: number, a: number, b: number) => void): void {
    const now = this.world.time;
    const { life } = this;
    for (let i = 0; i < this.knots.length; i++) {
      const a = this.knots[i]!;
      const b = this.knots[i + 1] ?? { x: this.x - Math.sin(this.heading) * 0.7, z: this.z - Math.cos(this.heading) * 0.7, at: now };
      if (now - b.at >= life) continue;
      const from = clamp((now - life - a.at) / Math.max(1e-3, b.at - a.at), 0, 1);
      fn(
        a.x + (b.x - a.x) * from, a.z + (b.z - a.z) * from, b.x, b.z,
        1 - Math.min(1, (now - a.at) / life), 1 - (now - b.at) / life,
      );
    }
  }

  private burn(): void {
    const p = this.world.player;
    this.walkTrail((ax, az, bx, bz, _a, b) => {
      // La cola, a punto de apagarse, ya no quema.
      if (b < 0.1 || distToSegment(p.x, p.z, ax, az, bx, bz) > TRAIL.reach) return;
      p.hurt(TRAIL.damage, (ax + bx) / 2, (az + bz) / 2);
    });
  }

  /** ¿Pasa su muro de luz cerca de aquí? */
  override threatens(x: number, z: number, margin: number): boolean {
    let hit = false;
    this.walkTrail((ax, az, bx, bz) => {
      hit ||= distToSegment(x, z, ax, az, bx, bz) < TRAIL.reach + margin;
    });
    return hit;
  }

  protected override onRecall(): void {
    this.knots.length = 0;
    this.t = 0;
  }

  protected pose(dt: number): void {
    this.tilt = damp(this.tilt, this.buck * 0.75, 12, dt);
    const b = this.model.body;
    b.rotation.set(0, 0, this.tilt);
    b.position.y = Math.sin(this.wheel * 2.2) * 0.012;
    this.model.mat.glow = 1.1 + Math.abs(this.buck) * 0.8;
  }

  override drawExtra(d: DrawList): void {
    const h = TRAIL.height / 2;
    this.walkTrail((ax, az, bx, bz, a, b) => {
      d.beams.line(Beam.Wall, ax, h, az, bx, h, bz, h, this.tint, b, a / Math.max(b, 1e-3));
      d.beams.line(Beam.Warning, ax, 0.05, az, bx, 0.05, bz, TRAIL.reach * 1.15, this.tint, 0.3 * b);
    });
    // El faro dice hacia dónde va.
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    d.beams.line(Beam.Cone, this.x + s * 0.9, 0.45, this.z + c * 0.9, this.x + s * 4.4, 0.06, this.z + c * 4.4, 1.05, this.tint, 0.42);
    d.glows.add(this.x + s * 1.02, 0.52, this.z + c * 1.02, 0.55, this.tint, 1.2);
  }
}
