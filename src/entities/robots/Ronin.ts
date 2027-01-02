import { angleDelta, chance, clamp01, damp, headingOf, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import type { Bomb } from '../Bomb';
import { Robot } from './Robot';

type State = 'stalk' | 'draw' | 'dash' | 'recover';

const DRAW = 0.8;
/** El final del aviso ya no cambia de rumbo: es la ventana para apartarse. */
const COMMIT = 0.3;
const CUT = { speed: 27, reach: 7.4, beyond: 2.1, width: 0.62, damage: 18 };
const REST = 1.25;
/** Guardia: a qué distancia batea una bomba, hacia dónde cubre y lo que tarda en poder repetir. */
const GUARD = { reach: 1.5, arc: 1.9, rest: 1.3 };

/**
 * Ronin: la bomba que le llega de frente vuelve de un tajo, a punto de
 * estallar. Después del golpe tarda un momento en recuperar la guardia: la
 * segunda sí entra. También se le pilla desde el suelo, o de espaldas, cuando
 * acaba de cruzar la pista con su corte.
 */
export class Ronin extends Robot {
  private state: State = 'stalk';
  private t = 0;
  private cooldown = rand(1.2, 2.4);
  private side = chance(0.5) ? 1 : -1;
  private turn = rand(1, 2.4);
  private reach = 0;
  private hit = false;
  /** Cortes que le quedan en esta acometida: los élite encadenan dos. */
  private cuts = 0;
  private open = 0;
  private stride = rand(0, 6);
  private swing = 0;
  private from = { x: 0, z: 0 };
  private arm = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'ronin', x, z, elite, hpScale);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    this.t -= dt;
    this.cooldown -= dt;
    this.open -= dt;
    switch (this.state) {
      case 'stalk': {
        this.turn -= dt;
        if (this.turn <= 0) {
          this.turn = rand(1, 2.6);
          this.side = -this.side;
        }
        const ready = this.hold(3.8, 5.8, this.side, 6, dt);
        this.face(ready || this.distToPlayer() < 9 ? this.toPlayer() : headingOf(this.vx, this.vz), 8, dt);
        if (ready && this.cooldown <= 0 && p.alive) this.prepare();
        break;
      }
      case 'draw':
        this.drive(0, 0, 14, dt);
        if (this.t > COMMIT) {
          this.face(this.toPlayer(), 9, dt);
          this.reach = this.landing();
        }
        if (this.t > 0) break;
        if (this.reach === 0) {
          this.state = 'stalk';
          this.cooldown = rand(0.5, 1);
          break;
        }
        this.state = 'dash';
        this.t = this.reach / CUT.speed;
        this.hit = false;
        this.airborne = true;
        this.swing = 1;
        this.from = { x: this.x, z: this.z };
        this.alert('slash');
        break;
      case 'dash':
        this.vx = Math.sin(this.heading) * CUT.speed;
        this.vz = Math.cos(this.heading) * CUT.speed;
        // Lo que haya por medio sale cortado en dos.
        this.world.crates.crush(this.x, this.z, this.radius);
        if (!this.hit && this.distToPlayer() < this.radius + 0.55) this.hit = p.hurt(CUT.damage, this.x, this.z);
        if (this.t > 0) break;
        this.airborne = false;
        this.vx *= 0.12;
        this.vz *= 0.12;
        if (--this.cuts > 0 && p.alive) {
          this.heading = this.toPlayer();
          this.prepare(DRAW * 0.72);
        } else {
          this.state = 'recover';
          this.t = REST;
        }
        break;
      case 'recover':
        // Enfunda dándole la espalda: es el momento de castigarlo.
        this.drive(0, 0, 7, dt);
        if (this.t > 0) break;
        this.state = 'stalk';
        this.cooldown = this.elite ? rand(1, 1.8) : rand(1.7, 3);
        break;
    }
    this.stride += Math.hypot(this.vx, this.vz) * dt * 2.4;
  }

  /** Desenvaina, si no hay ya otro a punto de cortar. */
  private prepare(time = DRAW): void {
    if (this.world.robots.list.some((r) => r instanceof Ronin && r !== this && r.state === 'draw')) {
      this.cooldown = rand(0.25, 0.5);
      if (this.state === 'dash') this.state = 'stalk';
      return;
    }
    if (this.state !== 'dash') this.cuts = this.elite ? 2 : 1;
    this.state = 'draw';
    this.t = time;
    this.reach = this.landing();
    this.alert('draw');
  }

  private landing(): number {
    return this.lunge(Math.min(CUT.reach, this.distToPlayer() + CUT.beyond));
  }

  override parries(b: Bomb): boolean {
    if (this.state !== 'stalk' || this.open > 0 || this.jolt > 0) return false;
    if (b.y > this.height + 0.9 || Math.hypot(b.x - this.x, b.z - this.z) > GUARD.reach) return false;
    if (Math.abs(angleDelta(this.heading, headingOf(b.fromX - this.x, b.fromZ - this.z))) > GUARD.arc) return false;
    this.open = this.elite ? GUARD.rest * 0.65 : GUARD.rest;
    this.swing = 1;
    this.alert('parry');
    return true;
  }

  protected override onRecall(): void {
    this.state = 'stalk';
    this.airborne = false;
    this.cooldown = 1;
  }

  protected pose(dt: number): void {
    const run = clamp01(Math.hypot(this.vx, this.vz) / 3);
    const s = Math.sin(this.stride) * 0.6 * run;
    const { legL, legR, torso, armR } = this.model.parts;
    const dash = this.state === 'dash';
    if (legL) legL.rotation.x = dash ? 0.95 : s;
    if (legR) legR.rotation.x = dash ? -0.85 : -s;
    this.swing = damp(this.swing, 0, 9, dt);
    // -1 = hoja atrás, lista para cortar · 0 = en guardia · 1 = envainando.
    this.arm = damp(this.arm, this.state === 'draw' ? -1 : this.state === 'recover' ? 1 : 0, 13, dt);
    const back = Math.max(0, -this.arm);
    const rest = Math.max(0, this.arm);
    if (armR) armR.rotation.set(-0.35 + back * 0.55 + rest * 0.9, 0.55 + back * 1.5 - this.swing * 2.5 - rest * 0.2, back * 0.3, 'YXZ');
    if (torso) {
      torso.position.y = 0.98 + Math.abs(Math.cos(this.stride)) * 0.04 * run - back * 0.16 - (dash ? 0.14 : 0);
      torso.rotation.set(0.06 + back * 0.3 + (dash ? 0.5 : 0) + rest * 0.12, back * 0.55 - this.swing * 0.5, 0, 'YXZ');
    }
    const ready = this.state === 'stalk' && this.open <= 0;
    this.model.mat.glow = this.state === 'draw' ? 1.3 + 1.3 * (1 - clamp01(this.t / DRAW)) : dash ? 2.4 : ready ? 1.15 : 0.45 + this.swing * 1.6;
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'draw' && this.reach > 0) {
      const k = 1 - clamp01(this.t / DRAW);
      d.markers.lane(this.x, this.z, this.heading, this.reach + 0.5, CUT.width, this.tint, 0.4 + 0.6 * k, k);
    } else if (this.state === 'dash' || (this.state === 'recover' && this.t > REST - 0.22)) {
      // El tajo queda un instante suspendido en el aire.
      const a = this.state === 'dash' ? 1 : (this.t - REST + 0.22) / 0.22;
      d.beams.line(Beam.Laser, this.from.x, 0.95, this.from.z, this.x, 0.95, this.z, 0.42 * a + 0.05, this.tint, 1.2 * a);
    }
  }
}
