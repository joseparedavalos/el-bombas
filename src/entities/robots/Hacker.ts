import { chance, clamp01, damp, headingOf, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Beam, Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import type { Bomb } from '../Bomb';
import { Robot } from './Robot';

type State = 'roam' | 'link' | 'aim';

/** Conexión con una bomba: lo que tarda y hasta dónde llega. */
const LINK = { time: 0.9, reach: 10.5 };
const AIM = 0.6;
const SHOT = { speed: 7.4, damage: 9, spread: 0.3 };

/**
 * Hacker: se queda lejos y piratea las bombas que hay en el suelo, que echan a
 * rodar hacia quien las puso. Siguen estallando con DETONAR, así que se pueden
 * aprovechar; y si él cae, quedan libres.
 */
export class Hacker extends Robot {
  private state: State = 'roam';
  private t = 0;
  private cooldown = rand(1.4, 2.6);
  private scan = rand(0.5, 1.2);
  private side = chance(0.5) ? 1 : -1;
  private turn = rand(1, 2.5);
  private prey: Bomb | null = null;
  private busy = 0;
  private sway = rand(0, 6);

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'hacker', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const { player: p, bombs } = this.world;
    this.t -= dt;
    this.cooldown -= dt;
    this.scan -= dt;
    switch (this.state) {
      case 'roam': {
        this.turn -= dt;
        if (this.turn <= 0) {
          this.turn = rand(1.2, 2.8);
          this.side = -this.side;
        }
        const ready = this.hold(5.8, 8, this.side, 5, dt);
        this.face(this.toPlayer(), 6, dt);
        if (!p.alive) break;
        if (this.scan <= 0) {
          this.prey = this.find();
          this.scan = 0.25;
          if (this.prey) {
            this.state = 'link';
            this.t = LINK.time;
            this.alert('hack');
            break;
          }
        }
        if (ready && this.cooldown <= 0) {
          this.state = 'aim';
          this.t = AIM;
          this.alert('aim');
        }
        break;
      }
      case 'link': {
        const b = this.prey;
        this.drive(0, 0, 8, dt);
        if (!b || !this.fits(b, 2)) {
          this.release(0.7);
          break;
        }
        this.face(headingOf(b.x - this.x, b.z - this.z), 8, dt);
        if (this.t > 0) break;
        bombs.hijack(b, this);
        this.release(this.elite ? rand(0.9, 1.5) : rand(2.2, 3.2));
        break;
      }
      case 'aim':
        this.drive(0, 0, 8, dt);
        this.face(this.toPlayer(), 4, dt);
        if (this.t > 0) break;
        this.cast();
        this.state = 'roam';
        this.cooldown = this.elite ? rand(1.8, 2.6) : rand(2.8, 4);
        break;
    }
    this.busy = damp(this.busy, this.state === 'roam' ? 0 : 1, 10, dt);
  }

  private release(wait: number): void {
    this.prey = null;
    this.state = 'roam';
    this.scan = wait;
    this.cooldown = Math.max(this.cooldown, 0.8);
  }

  /** ¿Se puede piratear esta bomba? Ni las Mega, ni las que llevan pegadas los robots. */
  private fits(b: Bomb, slack = 0): boolean {
    return b.armed && !b.host && !b.thief && !b.mega && b.triggerAt < 0 && b.fuse > 0.5
      && Math.hypot(b.x - this.x, b.z - this.z) < LINK.reach + slack;
  }

  /** La bomba suelta más cercana al jugador que no esté pirateando otro. */
  private find(): Bomb | null {
    const { bombs, player: p, robots } = this.world;
    let best: Bomb | null = null;
    let bestD = Infinity;
    for (const b of bombs.list) {
      if (!this.fits(b) || b.fuse < LINK.time + 0.4) continue;
      if (robots.list.some((r) => r instanceof Hacker && r.prey === b)) continue;
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  /** Paquetes de datos lentos, en abanico: hay que pasar entre ellos. */
  private cast(): void {
    const n = this.elite ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const a = this.heading + (i - (n - 1) / 2) * SHOT.spread;
      const s = Math.sin(a);
      const c = Math.cos(a);
      this.world.shots.fire(this.x + s * 0.7, 1.15, this.z + c * 0.7, s * SHOT.speed, c * SHOT.speed, SHOT.damage, this.tint, 0.22);
    }
    this.alert('shoot');
  }

  protected override onRecall(): void {
    this.release(1);
    this.cooldown = 1.4;
  }

  protected pose(dt: number): void {
    const b = this.model.body;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const fwd = this.vx * s + this.vz * c;
    const side = this.vx * c - this.vz * s;
    b.position.y = 0.05 + Math.sin(this.age * 2.1 + this.sway) * 0.035;
    b.rotation.set(0.05 + fwd * 0.04 + this.busy * 0.1, 0, -side * 0.05);
    const { ring, armR } = this.model.parts;
    if (ring) {
      ring.rotation.y += dt * (0.7 + this.busy * 7);
      ring.position.y = 1.12 + Math.sin(this.age * 2.6) * 0.05;
      ring.scale.setScalar(1 + this.busy * 0.14);
    }
    if (armR) armR.rotation.set(-0.35 - this.busy * 1.15, 0, 0);
    const flick = this.busy > 0.1 ? 0.8 + Math.random() * 0.45 : 1;
    this.model.mat.glow = (1 + this.busy * 1.1) * flick;
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'aim') {
      const k = 1 - clamp01(this.t / AIM);
      d.glows.add(this.x + Math.sin(this.heading) * 0.7, 1.15, this.z + Math.cos(this.heading) * 0.7, 0.3 + 0.6 * k, this.tint, 1.2);
      return;
    }
    const b = this.prey;
    if (this.state !== 'link' || !b) {
      // Un hilo lo une a la bomba que maneja: se ve de quién es.
      for (const o of this.world.bombs.list) {
        if (o.thief === this) d.beams.line(Beam.Warning, this.x, 1.3, this.z, o.x, 0.35, o.z, 0.05, this.tint, 0.45);
      }
      return;
    }
    // Barra de carga en el aire: cuando la línea se cierra, la bomba es suya.
    const k = 1 - clamp01(this.t / LINK.time);
    const hx = this.x + Math.sin(this.heading) * 0.45;
    const hz = this.z + Math.cos(this.heading) * 0.45;
    d.beams.line(Beam.Warning, hx, 1.45, hz, b.x, 0.3, b.z, 0.06, this.tint, 0.35 + 0.3 * k);
    d.beams.line(Beam.Laser, hx, 1.45, hz, hx + (b.x - hx) * k, 1.45 - 1.15 * k, hz + (b.z - hz) * k, 0.1, this.tint, 1);
    d.glows.add(hx, 1.45, hz, 0.5, this.tint, 1);
    d.markers.ring(Mark.Preview, b.x, b.z, b.blastRadius * (1.5 - 0.5 * k), this.tint, 0.5 + 0.5 * k);
  }
}
