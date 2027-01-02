import { load, save } from '../game/storage';
import type { World } from '../game/World';
import type { Device } from '../input/InputManager';
import { h, setText } from './dom';
import { replay } from './Hud';

type Step = 'move' | 'throw' | 'detonate' | 'dash' | 'done';
type Tip = Exclude<Step, 'done'> | 'cross';

const TEXT: Record<Tip, Record<Device, string>> = {
  move: { touch: 'Desliza el pulgar izquierdo para moverte', desktop: 'Muévete con W A S D' },
  throw: { touch: 'Toca PLANTAR, o arrástralo para apuntar y suelta', desktop: 'Apunta con el ratón y lanza con clic izquierdo' },
  detonate: { touch: 'Aléjate del anillo y pulsa DETONAR', desktop: 'Aléjate del anillo y detona con clic derecho o E' },
  dash: { touch: 'DASH: atraviesa ataques y explosiones', desktop: 'ESPACIO: dash que atraviesa ataques y explosiones' },
  cross: { touch: 'Sigue las flechas del suelo y cruza el puente', desktop: 'Sigue las flechas del suelo y cruza el puente' },
};

/** Guía de la primera partida: cada consejo desaparece en cuanto se cumple. */
export class Coach {
  readonly root = h('div', 'coach');
  device: Device = 'touch';
  private step: Step = load('guia', false) ? 'done' : 'move';
  private walked = 0;
  private wait = 1.2;
  private shown = 0;
  /** El primer viaje entre distritos tiene su propio consejo, por encima de los demás. */
  private crossing = false;
  private crossed = load('viaje', false);

  constructor(private readonly world: World) {
    const { bus } = world;
    bus.on('bomb:throw', () => this.pass('throw', 'detonate', 0.5));
    bus.on('bomb:detonate', () => this.pass('detonate', 'dash', 2.4));
    bus.on('player:dash', () => this.pass('dash', 'done', 0));
    bus.on('sector:goal', ({ here }) => {
      if (world.demo || here || this.crossed) return;
      this.crossing = true;
      setText(this.root, TEXT.cross[this.device]);
      replay(this.root, 'on');
    });
    bus.on('sector:enter', ({ first }) => {
      if (world.demo || !first || !this.crossing) return;
      this.hide();
      this.crossed = true;
      save('viaje', true);
    });
  }

  private pass(from: Step, to: Step, wait: number): void {
    if (this.world.demo || this.step !== from) return;
    this.step = to;
    this.wait = wait;
    this.root.classList.remove('on');
    if (to === 'done') save('guia', true);
  }

  update(dt: number): void {
    if (this.step === 'move') {
      const p = this.world.player;
      this.walked += Math.hypot(p.vx, p.vz) * dt;
      if (this.walked > 3.5) this.pass('move', 'throw', 0.4);
    }
    const step: Step = this.step;
    if (step === 'done' || this.crossing) return;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.shown = 0;
        replay(this.root, 'on');
      }
      return;
    }
    setText(this.root, TEXT[step][this.device]);
    // Si no se le hace caso, deja de molestar un rato.
    this.shown += dt;
    if (this.shown > 9) {
      this.root.classList.remove('on');
      this.wait = 16;
    }
  }

  hide(): void {
    this.root.classList.remove('on');
    this.wait = 0.8;
    this.crossing = false;
  }
}
