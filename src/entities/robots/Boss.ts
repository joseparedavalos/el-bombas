import { BOSS_NAMES } from '../../game/config';
import type { BossKind } from '../../game/config';
import type { World } from '../../game/World';
import { Robot } from './Robot';

/** Mini-jefe: comparte cuerpo con cualquier robot y añade nombre, furia y refuerzos. */
export abstract class Boss extends Robot {
  protected override readonly heavy: boolean = true;
  protected override readonly pushable: number = 0.05;
  readonly title: string;
  /** Punto que la cámara procura no perder de vista, si es tan grande que se sale de cuadro, y lo que se aleja para ello. */
  gaze: { x: number; z: number; far: number } | null = null;
  private furious = false;

  constructor(world: World, kind: BossKind, x: number, z: number, hpScale: number) {
    super(world, kind, x, z, false, hpScale);
    this.title = BOSS_NAMES[kind];
  }

  /** Vida que le queda, de 0 a 1: lo que enseña su barra. */
  get vitality(): number {
    return Math.max(0, this.hp / this.maxHp);
  }

  /** Por debajo de media vida ataca más rápido y con patrones ampliados. */
  protected get enraged(): boolean {
    if (!this.furious && this.vitality < 0.5) {
      this.furious = true;
      this.world.bus.emit('robot:alert', { robot: this, kind: 'charge' });
    }
    return this.furious;
  }

  protected summon(kind: 'drone' | 'kamikaze', count: number): void {
    const free = Math.max(0, 9 - this.world.robots.count);
    const n = Math.min(count, free);
    if (n === 0) return;
    this.world.bus.emit('robot:alert', { robot: this, kind: 'summon' });
    for (let i = 0; i < n; i++) {
      const a = this.heading + Math.PI + (i - (n - 1) / 2) * 0.9;
      this.world.robots.spawn(kind, this.x + Math.sin(a) * 3.2, this.z + Math.cos(a) * 3.2, false);
    }
  }
}
