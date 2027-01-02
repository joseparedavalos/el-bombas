import { clamp01, damp, headingOf, lerp, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'walk' | 'windup' | 'pull' | 'slam' | 'recover';

/** Radio en el que tuerce el vuelo de las bombas. */
const LURE = 4.4;
const WINDUP = 0.85;
/** Tirón: alcance, lo que dura y a cuántos metros por segundo arrastra (se le gana corriendo en contra). */
const PULL = { reach: 8, time: 1.9, speed: 4.5 };
const SLAM = { radius: 2.7, time: 0.6, damage: 23 };

/**
 * Imán: todo lo que se lanza cerca acaba pegado a él, así que hace de escudo
 * de los demás… y se come sobrecargas enormes. Cuando se cansa, tira del
 * jugador y de las bombas sueltas para aplastarlos.
 */
export class Magnet extends Robot {
  protected override readonly heavy = true;
  protected override readonly pushable = 0.15;
  private state: State = 'walk';
  private t = 0;
  private cooldown = rand(2, 3.4);
  private stride = rand(0, 6);
  private heat = 0;
  private stomp = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'magnet', x, z, elite, hpScale);
    this.lure = LURE;
  }

  protected think(dt: number): void {
    const { player: p, hazards } = this.world;
    const dist = this.distToPlayer();
    this.t -= dt;
    this.cooldown -= dt;
    this.lure = this.state === 'recover' ? 0 : LURE;
    switch (this.state) {
      case 'walk':
        if (dist > 2.4) this.chase(this.speed, 3, dt);
        else this.drive(0, 0, 6, dt);
        this.face(dist < 6 ? this.toPlayer() : headingOf(this.steer.x, this.steer.z), 2.6, dt);
        if (this.cooldown > 0 || !p.alive || dist > PULL.reach - 0.6 || !this.sees()) break;
        this.state = 'windup';
        this.t = WINDUP;
        this.alert('windup');
        break;
      case 'windup':
        this.drive(0, 0, 8, dt);
        this.face(this.toPlayer(), 4, dt);
        if (this.t > 0) break;
        this.state = 'pull';
        this.t = PULL.time;
        this.alert('pull');
        break;
      case 'pull':
        this.drive(0, 0, 8, dt);
        this.face(this.toPlayer(), 4, dt);
        this.haul(dist, dt);
        if (this.t > 0) break;
        this.state = 'slam';
        this.t = SLAM.time;
        hazards.add({ x: this.x, z: this.z, radius: SLAM.radius, time: SLAM.time, damage: SLAM.damage, color: this.tint, owner: this, quiet: true });
        break;
      case 'slam':
        this.drive(0, 0, 10, dt);
        if (this.t > 0) break;
        this.state = 'recover';
        this.t = 1.6;
        this.stomp = 1;
        this.alert('slam');
        break;
      case 'recover':
        this.drive(0, 0, 8, dt);
        if (this.t > 0) break;
        this.state = 'walk';
        this.cooldown = this.elite ? rand(2, 3) : rand(3, 4.4);
        break;
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.4;
  }

  /** Arrastra hacia sí al jugador y a las bombas que haya por el suelo. */
  private haul(dist: number, dt: number): void {
    const { player: p, grid, bombs } = this.world;
    if (p.alive && !p.dashing && dist < PULL.reach && dist > this.radius + 0.7) {
      const step = (PULL.speed * dt) / dist;
      p.x += (this.x - p.x) * step;
      p.z += (this.z - p.z) * step;
      grid.resolve(p, 0.45);
    }
    for (const b of bombs.list) {
      if (!b.armed || b.host || b.cell >= 0) continue;
      const dx = this.x - b.x;
      const dz = this.z - b.z;
      const l = Math.hypot(dx, dz) || 1;
      if (l > PULL.reach) continue;
      b.x += (dx / l) * PULL.speed * 1.5 * dt;
      b.z += (dz / l) * PULL.speed * 1.5 * dt;
      b.fromX = b.x;
      b.fromZ = b.z;
      if (l < this.radius + 0.35) bombs.stick(b, this);
    }
  }

  protected override onRecall(): void {
    this.state = 'walk';
    this.cooldown = 1.6;
  }

  protected pose(dt: number): void {
    const { legL, legR, torso } = this.model.parts;
    const run = clamp01(Math.hypot(this.vx, this.vz) / 1.5);
    const s = Math.sin(this.stride) * 0.4 * run;
    if (legL) legL.rotation.x = s;
    if (legR) legR.rotation.x = -s;
    const want = this.state === 'pull' ? 1 : this.state === 'windup' ? 0.55 : this.state === 'slam' ? 0.8 : 0;
    this.heat = damp(this.heat, want, 7, dt);
    this.stomp = damp(this.stomp, 0, 6, dt);
    // Encara el imán hacia el jugador mientras tira y lo estampa contra el suelo al final.
    const lift = this.state === 'slam' ? -0.7 * (1 - this.t / SLAM.time) : 0;
    if (torso) {
      torso.rotation.x = lerp(0, 0.32, this.heat) + lift + this.stomp * 0.9;
      torso.position.y = 0.72 + Math.sin(this.age * 46) * 0.018 * this.heat;
    }
    this.model.body.position.y = Math.abs(Math.cos(this.stride)) * 0.05 * run - this.stomp * 0.12;
    this.model.mat.glow = this.state === 'recover' ? 0.3 : 0.95 + this.heat * 1.9 + 0.12 * Math.sin(this.age * 5);
  }

  override drawExtra(d: DrawList): void {
    if (this.lure > 0) d.markers.ring(Mark.Preview, this.x, this.z, LURE, this.tint, 0.32);
    if (this.state !== 'pull' && this.state !== 'windup') return;
    const p = this.world.player;
    const on = this.state === 'pull' ? 1 : 1 - this.t / WINDUP;
    // Anillos que se cierran: se lee hacia dónde tira.
    for (let i = 0; i < 3; i++) {
      const k = 1 - ((this.age * 1.15 + i / 3) % 1);
      d.markers.ring(Mark.Wave, this.x, this.z, 0.9 + (PULL.reach - 0.9) * k, this.tint, 0.7 * on * Math.sin(k * Math.PI));
    }
    if (this.state === 'pull' && p.alive && this.distToPlayer() < PULL.reach) {
      d.beams.line(Beam.Warning, this.x, this.midY + 0.3, this.z, p.x, 0.9, p.z, 0.16, this.tint, 0.7);
    }
  }
}
