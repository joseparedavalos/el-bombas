import { chance, clamp01, damp, distToSegment, headingOf, rand } from '../../game/math';
import { Mask } from '../../game/MapGrid';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'roam' | 'charge' | 'live' | 'stun';

const CHARGE = 0.95;
const LIVE = 1.7;
/** Largo máximo del arco y distancia a la que quema. */
const SPAN = 10.5;
const REACH = 0.5;
const DAMAGE = 14;
/** Altura del arco: las cajas lo cortan. */
const ARC_Y = 1.15;
/** Descarga de la que se ha quedado sin pareja. */
const NOVA = { radius: 2.3, time: 0.95, damage: 13 };
const WHITE = rgb(0xffffff, 1.3);

/**
 * Tesla: cazan de dos en dos. Se ponen una a cada lado del jugador y cierran
 * el circuito: el arco quema lo que cruza y hace saltar las bombas que toca.
 * Si cae una, la otra se queda un momento sin corriente.
 */
export class Tesla extends Robot {
  protected override readonly pushable = 0.9;
  private state: State = 'roam';
  private t = 0;
  private cooldown = rand(1.2, 2.2);
  private mate: Tesla | null = null;
  /** De la pareja, la que lleva la cuenta. */
  private leads = false;
  /** Rumbo desde el jugador en el que se coloca. */
  private post = rand(0, 6.28);
  private turn = chance(0.5) ? 1 : -1;
  private heat = 0;
  private phase = rand(0, 6);

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'tesla', x, z, elite, hpScale);
  }

  private pair(): void {
    if (this.mate?.active) return;
    this.mate = null;
    this.leads = false;
    let best = Infinity;
    for (const r of this.world.robots.list) {
      if (!(r instanceof Tesla) || r === this || !r.active || r.mate?.active) continue;
      const d = Math.hypot(r.x - this.x, r.z - this.z);
      if (d >= best) continue;
      best = d;
      this.mate = r;
    }
    if (!this.mate) return;
    this.mate.mate = this;
    this.leads = true;
    this.mate.leads = false;
    const p = this.world.player;
    this.post = headingOf(this.x - p.x, this.z - p.z);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.t -= dt;
    this.cooldown -= dt;
    if (this.state === 'stun') {
      this.drive(0, 0, 6, dt);
      if (this.t <= 0) this.state = 'roam';
      return;
    }
    this.pair();
    const m = this.mate;
    const dist = this.distToPlayer();
    if (m && !this.leads) this.post = m.post + Math.PI;
    else this.post += this.turn * 0.35 * dt;

    // Busca su sitio alrededor del jugador; con el arco encendido apenas se mueve.
    const pace = this.speed * (this.state === 'live' ? 0.5 : this.state === 'charge' ? 0.3 : 1);
    const radius = m ? 4 : 2.2;
    if (dist > 8.5 || !this.sees()) this.chase(pace, 5, dt);
    else {
      const dx = p.x + Math.sin(this.post) * radius - this.x;
      const dz = p.z + Math.cos(this.post) * radius - this.z;
      const l = Math.hypot(dx, dz);
      const v = Math.min(1, l) * pace;
      this.drive((dx / (l || 1)) * v, (dz / (l || 1)) * v, 5, dt);
    }
    this.face(m ? headingOf(m.x - this.x, m.z - this.z) : this.toPlayer(), 7, dt);

    if (!m) this.alone(dist);
    else if (this.leads) this.lead(m, dist);
  }

  private alone(dist: number): void {
    if (this.state !== 'roam') this.idle(1.4);
    if (this.cooldown > 0 || dist > 3.4 || !this.world.player.alive) return;
    this.cooldown = rand(2.6, 3.6);
    this.world.hazards.add({ x: this.x, z: this.z, radius: NOVA.radius, time: NOVA.time, damage: NOVA.damage, color: this.tint, owner: this, quiet: true });
    this.state = 'charge';
    this.t = NOVA.time;
    this.alert('spark');
  }

  private lead(m: Tesla, dist: number): void {
    const p = this.world.player;
    if (this.state === 'roam') {
      if (this.cooldown > 0 || !p.alive || dist > 9 || !this.linked(m)) return;
      this.both(m, 'charge', CHARGE);
      this.alert('spark');
    } else if (this.state === 'charge') {
      if (this.t > 0) return;
      if (!this.linked(m)) return this.split(m);
      this.both(m, 'live', LIVE);
      this.alert('arc');
    } else {
      if (!this.linked(m) || this.t <= 0) return this.split(m);
      if (p.alive && distToSegment(p.x, p.z, this.x, this.z, m.x, m.z) < REACH) p.hurt(DAMAGE, (this.x + m.x) / 2, (this.z + m.z) / 2);
      this.world.bombs.spark(this.x, this.z, m.x, m.z, REACH);
    }
  }

  private linked(m: Tesla): boolean {
    return Math.hypot(m.x - this.x, m.z - this.z) < SPAN && this.world.grid.raycast(this.x, this.z, m.x, m.z, Mask.Sight, ARC_Y) === 1;
  }

  private both(m: Tesla, state: State, time: number): void {
    this.state = m.state = state;
    this.t = m.t = time;
  }

  private split(m: Tesla): void {
    const wait = rand(1.7, 2.7) * (this.elite || m.elite ? 0.7 : 1);
    this.idle(wait);
    m.idle(wait);
  }

  private idle(wait: number): void {
    this.state = 'roam';
    this.cooldown = wait;
  }

  protected override onDeath(): void {
    const m = this.mate;
    if (!m?.active) return;
    m.state = 'stun';
    m.t = 2.2;
    m.alert('stun');
  }

  protected override onRecall(): void {
    this.idle(1);
  }

  protected pose(dt: number): void {
    const want = this.state === 'live' ? 1 : this.state === 'charge' ? 0.6 : 0;
    this.heat = damp(this.heat, want, 8, dt);
    const b = this.model.body;
    const out = this.state === 'stun';
    b.position.y = out ? 0.02 : 0.16 + Math.sin(this.age * 3 + this.phase) * 0.05;
    b.rotation.x = clamp01(Math.hypot(this.vx, this.vz) / this.speed) * 0.12 + (out ? 0.22 : 0);
    b.rotation.z = out ? Math.sin(this.age * 9) * 0.08 : 0;
    const { ring } = this.model.parts;
    if (ring) {
      ring.rotation.y += dt * (2 + this.heat * 16);
      ring.position.y = 1.02 + Math.sin(this.age * 7) * 0.05 * (0.3 + this.heat);
    }
    const flick = this.heat > 0.1 ? 0.75 + Math.random() * 0.5 : 1;
    this.model.mat.glow = out ? 0.2 : (0.9 + this.heat * 1.9) * flick;
  }

  override drawExtra(d: DrawList): void {
    const top = this.height + 0.1;
    if (this.state === 'charge') d.glows.add(this.x, top, this.z, 0.5 + (1 - clamp01(this.t / CHARGE)) * 0.9, this.tint, 1.3);
    const m = this.mate;
    if (!m?.active || !this.leads) return;
    if (this.state === 'charge') {
      const k = 1 - clamp01(this.t / CHARGE);
      d.beams.line(Beam.Warning, this.x, ARC_Y, this.z, m.x, ARC_Y, m.z, 0.06 + 0.06 * k, this.tint, 0.45 + 0.55 * k);
      d.beams.line(Beam.Warning, this.x, 0.06, this.z, m.x, 0.06, m.z, REACH * 2, this.tint, 0.16 + 0.24 * k);
    } else if (this.state === 'live') {
      d.beams.line(Beam.Laser, this.x, 0.06, this.z, m.x, 0.06, m.z, REACH * 2, this.tint, 0.4);
      this.bolt(d, m, top, 0.34, 0.26, this.tint, 1);
      this.bolt(d, m, top, 0.2, 0.1, WHITE, 1);
      d.glows.add(this.x, top, this.z, 1.5, this.tint, 1.5);
      d.glows.add(m.x, top, m.z, 1.5, this.tint, 1.5);
    }
  }

  /** Rayo quebrado que cambia en cada fotograma. */
  private bolt(d: DrawList, m: Tesla, top: number, jitter: number, width: number, color: typeof WHITE, alpha: number): void {
    const n = 7;
    const l = Math.hypot(m.x - this.x, m.z - this.z) || 1;
    const sx = (m.z - this.z) / l;
    const sz = -(m.x - this.x) / l;
    let [ax, ay, az] = [this.x, top, this.z];
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const o = i === n ? 0 : rand(-jitter, jitter);
      const x = this.x + (m.x - this.x) * k + sx * o;
      const z = this.z + (m.z - this.z) * k + sz * o;
      // Cuelga entre las dos bobinas y pasa a la altura del pecho.
      const y = i === n ? top : ARC_Y + (top - ARC_Y) * (2 * k - 1) ** 2 + rand(-jitter, jitter) * 0.6;
      d.beams.line(Beam.Laser, ax, ay, az, x, y, z, width, color, alpha);
      [ax, ay, az] = [x, y, z];
    }
  }
}
