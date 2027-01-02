import { clamp01, damp, headingOf, rand } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import type { DrawList } from '../../gfx/DrawList';
import { Robot } from './Robot';

type State = 'walk' | 'dig' | 'under' | 'rise' | 'out' | 'open' | 'stun';

const DIG = 0.62;
const RISE = 0.85;
const OUT = 0.24;
const OPEN = 2.1;
const STUN = 2.9;
const BITE = { radius: 1.9, damage: 19 };
/** Bajo tierra corre mucho más que andando. */
const HASTE = 1.75;
/** Enterrado, solo asoma la aleta; justo antes de salir, ni eso. */
const FIN = -1.02;
const DEEP = -2;

/**
 * Taladro: se entierra, sigue al jugador con la aleta fuera y sale justo
 * debajo de él. Bajo tierra no se le puede apuntar, pero una explosión encima
 * lo saca aturdido; recién salido se queda un par de segundos indefenso.
 */
export class Drill extends Robot {
  protected override readonly climbs = true;
  protected override readonly pushable = 0.6;
  private state: State = 'walk';
  private t = rand(0.5, 1.2);
  private spin = 0;
  private tilt = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'drill', x, z, elite, hpScale);
  }

  private get buried(): boolean {
    return this.state === 'under' || this.state === 'rise' || (this.state === 'dig' && this.t < DIG * 0.35);
  }

  override get active(): boolean {
    return this.able && !this.buried;
  }

  override get grounded(): boolean {
    return !this.buried;
  }

  override disturb(): void {
    this.surface('stun', STUN);
    this.alert('erupt');
    this.alert('stun');
  }

  private surface(state: State, time: number): void {
    this.state = state;
    this.t = time;
    this.vx = this.vz = 0;
    this.elevation = 0;
    this.world.crates.crush(this.x, this.z, 0.9);
  }

  protected think(dt: number): void {
    const p = this.world.player;
    const dist = this.distToPlayer();
    this.t -= dt;
    let depth = 0;
    switch (this.state) {
      case 'walk':
        this.chase(this.speed * 0.8, 5, dt);
        this.face(headingOf(this.steer.x, this.steer.z), 6, dt);
        if (this.t > 0 || !p.alive) break;
        this.state = 'dig';
        this.t = DIG;
        this.alert('dig');
        break;
      case 'dig':
        this.drive(0, 0, 9, dt);
        depth = FIN;
        if (this.t > 0) break;
        this.state = 'under';
        this.t = rand(2.6, 4);
        break;
      case 'under':
        depth = FIN;
        this.chase(this.speed * HASTE, 7, dt);
        this.face(headingOf(this.steer.x, this.steer.z), 9, dt);
        // Sale debajo del jugador o, si no lo alcanza, donde esté cuando se canse.
        if (dist < 0.75 || (this.t <= 0 && dist < 4.5) || !p.alive) {
          this.state = 'rise';
          this.t = RISE;
          this.world.hazards.add({
            x: this.x, z: this.z, radius: BITE.radius, time: RISE, damage: BITE.damage, color: this.tint, owner: this, quiet: true,
          });
          this.alert('lock');
        }
        break;
      case 'rise':
        depth = DEEP;
        this.drive(0, 0, 20, dt);
        if (this.t > 0) break;
        this.surface('out', OUT);
        this.alert('erupt');
        break;
      case 'out':
        if (this.t <= 0) {
          this.state = 'open';
          this.t = this.elite ? OPEN * 0.7 : OPEN;
        }
        break;
      case 'open':
      case 'stun':
        this.drive(0, 0, 8, dt);
        if (this.t <= 0) {
          this.state = 'walk';
          this.t = rand(0.5, 1.1);
        }
        break;
    }
    if (depth < 0) this.elevation = damp(this.elevation, depth, this.state === 'rise' ? 9 : 6, dt);
    this.midY = Math.max(0.15, this.height * 0.5 + this.elevation);
  }

  protected override onRecall(): void {
    this.surface('walk', rand(0.8, 1.4));
  }

  protected pose(dt: number): void {
    const { front } = this.model.parts;
    const b = this.model.body;
    const digging = this.state === 'dig' || this.state === 'under' || this.state === 'rise';
    const speed = this.state === 'out' ? 34 : digging ? 26 : this.state === 'stun' ? 1.5 : this.state === 'open' ? 7 : 11;
    this.spin += speed * dt;
    if (front) front.rotation.z = this.spin;
    // Clava la punta al cavar; al salir se queda empinado hasta que cae de nuevo sobre las orugas.
    const up = this.state === 'out' ? -1.35 : this.state === 'open' ? -1.3 * clamp01((this.t - 0.25) / 0.3) : 0;
    const down = this.state === 'dig' ? 0.95 : 0;
    this.tilt = damp(this.tilt, up + down, this.state === 'out' ? 26 : 9, dt);
    b.rotation.x = this.tilt;
    b.rotation.z = this.state === 'stun' ? Math.sin(this.age * 11) * 0.12 : 0;
    const hop = this.state === 'out' ? Math.sin((1 - this.t / OUT) * Math.PI) * 0.7 : 0;
    b.position.y = Math.max(0, -this.tilt) * 0.42 + hop + (digging ? Math.sin(this.age * 60) * 0.02 : 0);
    this.model.mat.glow = this.state === 'stun' ? 0.35 : this.state === 'open' ? 0.75 : digging ? 1.8 : 1;
  }

  override drawExtra(d: DrawList): void {
    if (this.state === 'under') {
      const beat = 0.5 + 0.5 * Math.sin(this.age * 17);
      d.markers.ring(Mark.Aura, this.x, this.z, 0.95, this.tint, 0.55 + 0.35 * beat);
      d.glows.add(this.x, 0.15, this.z, 0.7 + 0.3 * beat, this.tint, 0.9);
    }
    if (this.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = this.age * 5 + (i / 3) * Math.PI * 2;
        d.glows.add(this.x + Math.sin(a) * 0.62, this.height + 0.3, this.z + Math.cos(a) * 0.62, 0.32, [1, 0.85, 0.2], 1.3);
      }
    }
  }
}
