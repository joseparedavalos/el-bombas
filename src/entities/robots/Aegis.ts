import { clamp01, damp, headingOf, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'escort' | 'pulse' | 'down';

const RADIUS = 3.3;
/** Lo que aguanta la cúpula antes de caer, y lo que tarda en volver. */
const CHARGE = 165;
const DOWN = 6;
const PULSE = { time: 1.05, damage: 15 };

/**
 * Égida: camina con los suyos bajo una cúpula que para las bombas que llegan
 * de fuera. O se entra a plantarlas dentro, o se la revienta a golpes, o se
 * atraviesa con una Mega Bomba. A quien entra lo echa con una descarga.
 */
export class Aegis extends Robot {
  protected override readonly pushable = 0.25;
  private state: State = 'escort';
  private t = 0;
  private cooldown = rand(1.4, 2.4);
  private charge = CHARGE;
  /** Cuánto se ve la cúpula, de 0 a 1. */
  private open = 0;
  private ripple = 0;
  private stride = rand(0, 6);

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'aegis', x, z, elite, hpScale);
    this.dome = RADIUS;
  }

  override absorb(amount: number): void {
    if (this.dome === 0) return;
    this.charge -= amount;
    this.ripple = 1;
    if (this.charge > 0) {
      this.world.bus.emit('dome:hit', { robot: this });
      return;
    }
    this.dome = 0;
    this.state = 'down';
    this.t = DOWN;
    this.alert('shatter');
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    switch (this.state) {
      case 'escort':
        this.march(dt, 1);
        if (this.cooldown > 0 || dist > RADIUS + 0.2 || !p.alive) break;
        this.state = 'pulse';
        this.t = PULSE.time;
        this.world.hazards.add({ x: this.x, z: this.z, radius: RADIUS, time: PULSE.time, damage: PULSE.damage, color: this.tint, owner: this, quiet: true });
        this.alert('spark');
        break;
      case 'pulse':
        this.drive(0, 0, 9, dt);
        if (this.t > 0) break;
        this.state = 'escort';
        this.cooldown = this.elite ? 2.4 : rand(3, 4);
        this.alert('dome');
        break;
      case 'down':
        this.march(dt, 0.75);
        if (this.t > 0) break;
        this.state = 'escort';
        this.dome = RADIUS;
        this.charge = CHARGE;
        this.alert('dome');
        break;
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.6;
  }

  /** Va con el grupo, un paso por delante; sola, hacia el jugador. */
  private march(dt: number, pace: number): void {
    const p = this.world.player;
    let x = 0;
    let z = 0;
    let n = 0;
    for (const r of this.world.robots.list) {
      if (r === this || !r.active || r.part || r instanceof Aegis || Math.hypot(r.x - this.x, r.z - this.z) > 13) continue;
      x += r.x;
      z += r.z;
      n++;
    }
    const dist = this.distToPlayer();
    const speed = this.speed * pace;
    if (n === 0 || dist > 9 || !this.sees()) {
      if (dist > 2.6) this.chase(speed, 4, dt);
      else this.drive(0, 0, 6, dt);
    } else {
      const dx = (x / n) * 0.6 + p.x * 0.4 - this.x;
      const dz = (z / n) * 0.6 + p.z * 0.4 - this.z;
      const l = Math.hypot(dx, dz);
      const v = Math.min(1, l / 1.5) * speed;
      this.drive((dx / (l || 1)) * v, (dz / (l || 1)) * v, 4, dt);
    }
    const moving = Math.hypot(this.vx, this.vz) > 0.5;
    this.face(moving && dist > 6 ? headingOf(this.vx, this.vz) : this.toPlayer(), 3.5, dt);
  }

  protected override onRecall(): void {
    this.state = this.dome > 0 ? 'escort' : 'down';
    this.cooldown = 1.5;
  }

  protected pose(dt: number): void {
    const { legL, legR, ring } = this.model.parts;
    const run = clamp01(Math.hypot(this.vx, this.vz) / 1.5);
    const s = Math.sin(this.stride) * 0.42 * run;
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    this.open = damp(this.open, this.dome > 0 ? 1 : 0, this.dome > 0 ? 3.5 : 14, dt);
    this.ripple = damp(this.ripple, 0, 4, dt);
    if (ring) {
      ring.rotation.y += dt * (0.6 + this.open * 2.2 + (this.state === 'pulse' ? 9 : 0));
      ring.position.y = 1.32 + this.open * 0.22 + Math.sin(this.age * 2.4) * 0.04;
    }
    this.model.body.position.y = Math.abs(Math.cos(this.stride)) * 0.05 * run;
    this.model.body.rotation.x = this.state === 'down' ? 0.16 : 0;
    this.model.mat.glow = 0.35 + this.open * 0.85 + (this.state === 'pulse' ? 1.6 * (1 - this.t / PULSE.time) : 0);
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'down') {
      // Se ve venir su vuelta.
      const k = 1 - this.t / DOWN;
      if (k > 0.72) d.markers.ring(Mark.Range, this.x, this.z, RADIUS, this.tint, 0.5 + 0.3 * Math.sin(this.age * 20));
      return;
    }
    const weak = 1 - this.charge / CHARGE;
    const flick = weak > 0.5 ? 0.8 + 0.2 * Math.sin(this.age * 38) : 1;
    d.domes.add(this.x, 0.02, this.z, RADIUS * (0.7 + 0.3 * this.open), this.tint, (0.5 + this.ripple * 0.7) * this.open * flick, 0.16 + this.ripple * 0.4, this.age * 0.04);
    d.markers.ring(Mark.Range, this.x, this.z, RADIUS, this.tint, (0.75 + this.ripple * 0.5) * this.open * flick);
  }
}
