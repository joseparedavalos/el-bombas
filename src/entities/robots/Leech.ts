import { BLASTS } from '../../game/config';
import { clamp01, damp, headingOf, lerp, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'scuttle' | 'crouch' | 'leap' | 'recover' | 'latched' | 'flung';

const CROUCH = 0.42;
const COMMIT = 0.18;
const LEAP = { speed: 12.5, max: 4, from: 3.3 };
/** Segundos agarrado antes de estallar: da para recargar un dash y usarlo. */
const LATCH = 2.8;
/** Al sacudírselo sale despedido y revienta donde caiga. */
const FLUNG = { time: 0.75, speed: 9.5 };

/**
 * Parásito: salta a la espalda de El Bombas, se agarra y empieza a pitar. Un
 * dash se lo sacude, y entonces es una granada: revienta donde caiga. Como
 * todos revientan al morir, una sola bomba se lleva por delante al enjambre.
 */
export class Leech extends Robot {
  protected override readonly pushable = 1.3;
  private state: State = 'scuttle';
  private t = 0;
  private cooldown = rand(0.3, 1);
  private reach = 0;
  private hop = 0;
  private tick = 0;
  private stride = rand(0, 6);
  private readonly weave = rand(0, 6);
  /** Sitio que ocupa en la espalda. */
  private seat = 0;
  private spinning = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'leech', x, z, elite, hpScale);
  }

  /** Agarrado ya no se le puede apuntar: o dash, o nada. */
  override get active(): boolean {
    return super.active && this.state !== 'latched';
  }

  override get clinging(): boolean {
    return this.state === 'latched';
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.t -= dt;
    this.cooldown -= dt;
    switch (this.state) {
      case 'scuttle': {
        this.chase(this.speed, 9, dt);
        // En zigzag, como un bicho.
        const w = Math.sin(this.age * 6.5 + this.weave) * 2.4;
        const a = headingOf(this.vx, this.vz);
        this.x += Math.cos(a) * w * dt;
        this.z -= Math.sin(a) * w * dt;
        if (Math.hypot(this.vx, this.vz) > 0.4) this.face(a + Math.cos(this.age * 6.5 + this.weave) * 0.4, 14, dt);
        if (this.cooldown <= 0 && p.alive && this.distToPlayer() < LEAP.from && this.sees(0.6)) {
          this.state = 'crouch';
          this.t = CROUCH;
          this.heading = this.toPlayer();
          this.reach = this.landing();
          this.alert('crouch');
        }
        break;
      }
      case 'crouch':
        this.drive(0, 0, 14, dt);
        if (this.t > COMMIT) {
          this.face(this.toPlayer(), 10, dt);
          this.reach = this.landing();
        }
        if (this.t > 0) break;
        if (this.reach === 0) {
          this.state = 'scuttle';
          this.cooldown = 0.5;
          break;
        }
        this.state = 'leap';
        this.t = this.reach / LEAP.speed;
        this.airborne = true;
        this.alert('leap');
        break;
      case 'leap':
        this.vx = Math.sin(this.heading) * LEAP.speed;
        this.vz = Math.cos(this.heading) * LEAP.speed;
        this.hop = Math.sin(clamp01(1 - this.t / (this.reach / LEAP.speed)) * Math.PI) * 0.8;
        if (p.alive && !p.away && p.invuln <= 0 && this.distToPlayer() < 0.85) {
          this.latch();
          break;
        }
        if (this.t <= 0) this.ground('recover', 0.7);
        break;
      case 'recover':
        this.drive(0, 0, 8, dt);
        if (this.t > 0) break;
        this.state = 'scuttle';
        this.cooldown = rand(0.2, 0.7);
        break;
      case 'latched':
        this.cling(dt);
        break;
      case 'flung':
        this.hop = Math.sin(clamp01(1 - this.t / FLUNG.time) * Math.PI) * 1.1;
        this.spinning += dt * 15;
        this.drive(0, 0, 2.2, dt);
        if (this.t <= 0) this.burst();
        break;
    }
    this.midY = this.height * 0.55 + this.hop;
    this.stride += Math.hypot(this.vx, this.vz) * dt * 5;
  }

  private landing(): number {
    return this.lunge(Math.min(LEAP.max, this.distToPlayer() + 0.9));
  }

  private ground(state: State, time: number): void {
    this.state = state;
    this.t = time;
    this.airborne = false;
    this.hop = 0;
  }

  private latch(): void {
    const taken = new Set<number>();
    for (const r of this.world.robots.list) if (r instanceof Leech && r.state === 'latched') taken.add(r.seat);
    this.seat = 0;
    while (taken.has(this.seat)) this.seat++;
    this.state = 'latched';
    this.t = LATCH;
    this.tick = 0;
    this.vx = this.vz = 0;
    this.airborne = true;
    this.alert('latch');
  }

  /** Va a caballito, pitando cada vez más deprisa. */
  private cling(dt: number): void {
    const p = this.world.player;
    if (!p.alive || p.away) return this.ground('recover', 0.6);
    const a = p.heading + Math.PI + [0, 0.9, -0.9, 1.8, -1.8][this.seat % 5]!;
    this.x = p.x + Math.sin(a) * 0.34;
    this.z = p.z + Math.cos(a) * 0.34;
    this.vx = this.vz = 0;
    this.heading = a + Math.PI;
    this.hop = 0.86 + (this.seat > 2 ? 0.3 : 0);
    if (p.dashing) {
      const out = headingOf(-p.vx, -p.vz) + rand(-0.5, 0.5);
      this.state = 'flung';
      this.t = FLUNG.time;
      this.vx = Math.sin(out) * FLUNG.speed;
      this.vz = Math.cos(out) * FLUNG.speed;
      this.alert('shake');
      return;
    }
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = lerp(0.07, 0.42, clamp01(this.t / LATCH));
      this.flash = 1;
      this.alert('tick');
    }
    if (this.t <= 0) this.burst();
  }

  private burst(): void {
    this.kill(0, this.world.bombs.newChain());
  }

  protected override onDeath(depth: number, chain: number): void {
    const b = BLASTS.leech;
    const own = this.hp > 0;
    this.world.bombs.schedule(own ? 0 : 0.07, {
      kind: 'leech', x: this.x, y: 0.5, z: this.z,
      radius: b.radius * (this.elite ? 1.25 : 1), damage: b.damage, depth: own ? 0 : depth + 1, chain,
      host: null, hostDamage: 0, stacked: 1, playerDamage: b.playerDamage, color: this.tint,
    });
  }

  protected override onRecall(): void {
    this.ground('scuttle', 0);
  }

  protected pose(dt: number): void {
    const b = this.model.body;
    const low = this.state === 'crouch' ? 1 - clamp01(this.t / CROUCH) * 0.4 : 0;
    const on = this.state === 'latched';
    b.position.y = damp(b.position.y, this.hop - low * 0.06, 30, dt);
    b.rotation.set(
      on ? -1.15 : this.state === 'flung' ? this.spinning : low * 0.25,
      0,
      this.state === 'scuttle' ? Math.sin(this.stride) * 0.16 : 0,
    );
    this.model.mat.glow = on || this.state === 'flung' ? 1.2 + Math.random() * 1.6 : this.state === 'crouch' ? 1.2 + low * 1.4 : 1;
  }

  override draw(d: DrawList): void {
    super.draw(d);
    if (this.state !== 'latched' && this.state !== 'flung') return;
    const k = this.state === 'latched' ? 1 - clamp01(this.t / LATCH) : 1 - clamp01(this.t / FLUNG.time);
    // La zona va con él: agarrado, es la que pisa el jugador.
    if (this.state === 'flung' || this.seat === 0) {
      d.markers.ring(Mark.Danger, this.x, this.z, BLASTS.leech.radius * (this.elite ? 1.25 : 1), this.tint, 0.55 + 0.45 * k, k);
    }
    d.glows.add(this.x, 0.4 + this.hop, this.z, 0.5 + 0.5 * this.flash, this.tint, 0.7 + this.flash);
  }

  override drawExtra(d: DrawList): void {
    if (this.state !== 'crouch' || this.reach === 0) return;
    const k = 1 - clamp01(this.t / CROUCH);
    d.markers.lane(this.x, this.z, this.heading, this.reach + 0.2, 0.3, this.tint, 0.35 + 0.6 * k, k);
  }
}
