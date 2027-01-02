import { angleDelta, chance, clamp01, damp, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

const REACH = 7;
const HEAL = 21;
const AIM = 0.6;

/**
 * Reparador: vuela detrás de los suyos y los cura con un rayo. No ataca
 * mientras tenga a quién ayudar: conviene derribarlo antes que a nadie.
 */
export class Medic extends Robot {
  protected override readonly flying = true;
  /** A quién está curando. */
  private patient: Robot | null = null;
  private search = 0;
  private cooldown = rand(1, 2);
  private aim = 0;
  private side = chance(0.5) ? 1 : -1;
  private lift = 1.5;
  private pitch = 0;
  private roll = 0;
  private readonly phase = rand(0, 6);

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'medic', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.search -= dt;
    this.cooldown -= dt;
    if (this.search <= 0) {
      this.search = 0.3;
      const next = this.triage();
      if (next && next !== this.patient) this.alert('heal');
      this.patient = next;
    }
    const patient = this.patient?.active ? this.patient : null;
    if (patient) {
      this.aim = 0;
      // Se coloca al otro lado de su paciente, a cubierto del jugador.
      const dx = patient.x - p.x;
      const dz = patient.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      this.goTo(patient.x + (dx / l) * 3 + (dz / l) * this.side * 1.2, patient.z + (dz / l) * 3 - (dx / l) * this.side * 1.2, dt);
      this.face(Math.atan2(patient.x - this.x, patient.z - this.z), 7, dt);
      if (Math.hypot(patient.x - this.x, patient.z - this.z) < REACH) patient.mend(HEAL * (this.elite ? 1.7 : 1) * dt);
    } else if (this.world.robots.list.some((r) => r !== this && r.active && !(r instanceof Medic))) {
      this.follow(dt);
    } else this.fight(dt);

    const over = this.world.grid.topAt(this.x + this.vx * 0.2, this.z + this.vz * 0.2);
    this.lift = damp(this.lift, over > 1 ? over + 0.75 : 1.5, 7, dt);
    this.midY = this.lift;
  }

  /** El compañero más malherido a su alcance. */
  private triage(): Robot | null {
    let best: Robot | null = null;
    let worst = 0.97;
    for (const r of this.world.robots.list) {
      if (r === this || !r.active || r.part || r.hp <= 0) continue;
      const f = r.hp / r.maxHp + (r === this.patient ? -0.08 : 0);
      if (f < worst && Math.hypot(r.x - this.x, r.z - this.z) < 16) {
        worst = f;
        best = r;
      }
    }
    return best;
  }

  /** Nadie herido: acompaña al grupo manteniéndose lejos del jugador. */
  private follow(dt: number): void {
    const a = this.toPlayer();
    const back = this.distToPlayer() < 9.5 ? 3 : 0;
    let x = this.x - Math.sin(a) * back + Math.cos(a) * this.side * 1.4;
    let z = this.z - Math.cos(a) * back - Math.sin(a) * this.side * 1.4;
    const mate = this.world.robots.list.find((r) => r !== this && r.active);
    if (mate && Math.hypot(mate.x - this.x, mate.z - this.z) > 6) {
      x = mate.x;
      z = mate.z;
    }
    if (chance(dt * 0.4)) this.side = -this.side;
    this.goTo(x, z, dt);
    this.face(a, 5, dt);
  }

  /** Solo ante el peligro: se defiende con disparos lentos. */
  private fight(dt: number): void {
    const p = this.world.player;
    const a = this.toPlayer();
    this.hold(4.5, 7, this.side, 5, dt);
    this.face(a, 6, dt);
    if (this.aim > 0) {
      this.aim -= dt;
      this.vx *= Math.exp(-5 * dt);
      this.vz *= Math.exp(-5 * dt);
      if (this.aim <= 0) {
        const s = Math.sin(this.heading);
        const c = Math.cos(this.heading);
        this.world.shots.fire(this.x + s * 0.6, 1.1, this.z + c * 0.6, s * 9.5, c * 9.5, 9, this.tint, 0.22);
        this.alert('burst');
        this.cooldown = rand(1.1, 1.9);
      }
    } else if (this.cooldown <= 0 && p.alive && this.distToPlayer() < 9 && Math.abs(angleDelta(this.heading, a)) < 0.4) {
      this.aim = AIM;
      this.alert('aim');
    }
  }

  private goTo(x: number, z: number, dt: number): void {
    const dx = x - this.x;
    const dz = z - this.z;
    const l = Math.hypot(dx, dz);
    const v = this.speed * Math.min(1, l / 1.2);
    this.drive((dx / (l || 1)) * v, (dz / (l || 1)) * v, 5, dt);
  }

  protected override onRecall(): void {
    this.patient = null;
    this.aim = 0;
  }

  protected pose(dt: number): void {
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    this.pitch = damp(this.pitch, (this.vx * s + this.vz * c) * 0.06, 8, dt);
    this.roll = damp(this.roll, -(this.vx * c - this.vz * s) * 0.07, 8, dt);
    const b = this.model.body;
    b.position.y = this.lift + Math.sin(this.age * 2.6 + this.phase) * 0.09;
    b.rotation.set(this.pitch, 0, this.roll);
    const { ring } = this.model.parts;
    if (ring) ring.rotation.y += dt * (this.patient ? 6 : 1.6);
    this.model.mat.glow = this.patient ? 1.5 + 0.35 * Math.sin(this.age * 14) : this.aim > 0 ? 2.2 - this.aim : 1;
  }

  override drawExtra(d: DrawList): void {
    d.glows.add(this.x, 0.2, this.z, 0.9, this.tint, 0.25);
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const x = this.x + s * 0.5;
    const z = this.z + c * 0.5;
    const r = this.patient;
    if (r?.active && Math.hypot(r.x - this.x, r.z - this.z) < REACH) {
      d.beams.line(Beam.Laser, x, this.lift, z, r.x, r.midY, r.z, 0.13 + 0.04 * Math.sin(this.age * 20), this.tint, 0.95);
      d.glows.add(r.x, r.midY, r.z, r.radius * 1.7, this.tint, 0.5);
      d.markers.ring(Mark.Pad, r.x, r.z, r.radius + 0.5, this.tint, 0.9);
    } else if (this.aim > 0) {
      const k = clamp01(1 - this.aim / AIM);
      d.beams.line(Beam.Warning, x, 1.2, z, this.x + s * 9, 1, this.z + c * 9, 0.05 + 0.04 * k, this.tint, 0.4 + 0.5 * k);
    }
  }
}
