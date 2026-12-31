import { clamp, damp, headingOf, rand, TAU } from '../../game/math';
import type { World } from '../../game/World';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { Boss } from './Boss';

type State = 'drift' | 'spin' | 'spiral' | 'bombard';

const ROSE = rgb(0xff3d8b);

/** Margen con el borde del distrito: siempre queda suelo debajo al que lanzar bombas. */
const MARGIN = 2.6;

/** NODRIZA: flota sobre el distrito, escupe espirales, bombardea su estela y suelta enjambres. */
export class Mothership extends Boss {
  protected override readonly heavy = false;
  protected override readonly flying = true;
  private state: State = 'drift';
  private t = 0;
  private cooldown = 1.8;
  private step = 0;
  private spin = 0;
  private spinSpeed = 0.8;
  private orbit = rand(0, TAU);
  private swarm = 3;
  private tick = 0;
  private aim = 0;

  constructor(world: World, x: number, z: number, hpScale: number) {
    super(world, 'mothership', x, z, hpScale);
    this.midY = 1.9;
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const rage = this.enraged;
    this.t -= dt;
    this.cooldown -= dt;
    this.swarm -= dt;
    this.tick -= dt;

    // Órbita lenta alrededor del jugador, sin salirse del distrito.
    this.orbit += dt * (rage ? 0.62 : 0.45);
    const r = 5.2;
    const { x0, x1, z0, z1 } = this.world.sectors.target;
    const tx = clamp(p.x + Math.sin(this.orbit) * r, x0 + MARGIN, x1 - MARGIN);
    const tz = clamp(p.z + Math.cos(this.orbit) * r, z0 + MARGIN, z1 - MARGIN);
    const dx = tx - this.x;
    const dz = tz - this.z;
    const l = Math.hypot(dx, dz) || 1;
    const v = this.state === 'spiral' ? 0.35 : this.state === 'bombard' ? 1.9 : 1;
    const s = this.speed * v * Math.min(1, l / 1.5);
    this.drive((dx / l) * s, (dz / l) * s, 2.6, dt);
    this.face(this.toPlayer(), 1.6, dt);
    this.spinSpeed = damp(this.spinSpeed, this.state === 'spin' || this.state === 'spiral' ? 6 : 0.9, 3, dt);
    this.spin += this.spinSpeed * dt;

    if (this.swarm <= 0) {
      this.swarm = rage ? 7.5 : 10;
      this.summon(Math.random() < 0.6 ? 'drone' : 'kamikaze', rage ? 4 : 3);
    }

    switch (this.state) {
      case 'drift':
        if (this.cooldown > 0 || !p.alive) break;
        if (this.step++ % 2 === 0) {
          this.state = 'spin';
          this.t = 0.8;
          this.world.bus.emit('robot:alert', { robot: this, kind: 'charge' });
        } else {
          this.state = 'bombard';
          this.t = rage ? 2.6 : 2;
          this.tick = 0;
        }
        break;
      case 'spin':
        if (this.t <= 0) {
          this.state = 'spiral';
          this.t = rage ? 3.2 : 2.4;
          this.tick = 0;
          this.aim = headingOf(p.x - this.x, p.z - this.z) + 0.5;
        }
        break;
      case 'spiral':
        if (this.tick <= 0) {
          this.tick = 0.13;
          this.aim += 0.23;
          const arms = rage ? 4 : 3;
          for (let i = 0; i < arms; i++) {
            const a = this.aim + (i / arms) * TAU;
            this.world.shots.fire(this.x + Math.sin(a) * 2, 1, this.z + Math.cos(a) * 2, Math.sin(a) * 6.2, Math.cos(a) * 6.2, 11, ROSE, 0.28);
          }
          this.world.bus.emit('robot:alert', { robot: this, kind: 'burst' });
        }
        if (this.t <= 0) this.finish(rage ? 1.2 : 1.9);
        break;
      case 'bombard':
        if (this.tick <= 0) {
          this.tick = rage ? 0.28 : 0.36;
          this.world.hazards.add({
            x: p.x + p.vx * 0.45 + rand(-0.9, 0.9), z: p.z + p.vz * 0.45 + rand(-0.9, 0.9),
            radius: 1.7, time: 0.95, damage: 17, color: ROSE, owner: this,
            shell: { x: this.x, y: 1.6, z: this.z },
          });
          this.world.bus.emit('robot:alert', { robot: this, kind: 'mortar' });
        }
        if (this.t <= 0) this.finish(rage ? 1.3 : 2);
        break;
    }
  }

  private finish(cooldown: number): void {
    this.state = 'drift';
    this.cooldown = cooldown;
  }

  protected pose(): void {
    const b = this.model.body;
    b.position.y = 1.9 + Math.sin(this.age * 1.6) * 0.12;
    b.rotation.set(this.vz * 0.05, 0, -this.vx * 0.05);
    const ring = this.model.parts.ring;
    if (ring) ring.rotation.y = this.spin;
    this.model.mat.glow = this.state === 'spin' ? 1 + 1.3 * (1 - this.t / 0.8) : this.hp < this.maxHp * 0.5 ? 1.3 : 1;
  }

  override drawExtra(d: DrawList): void {
    d.glows.add(this.x, 0.3, this.z, 2.6, ROSE, 0.35);
    if (this.state === 'spin') d.glows.add(this.x, 1.8, this.z, 3.4 * (1 - this.t / 0.8), ROSE, 1);
  }
}
