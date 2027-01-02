import { COMBO, ELITE, ROBOTS, WAVES } from '../game/config';
import type { GameEvents } from '../game/events';
import type { World } from '../game/World';

/** Puntos, combo y estadísticas de la partida. Solo escucha hechos de la simulación. */
export class ScoreSystem {
  score = 0;
  combo = 0;
  multiplier = 1;
  kills = 0;
  maxChain = 0;
  /** Fracción de tiempo que le queda al combo (0..1). */
  comboLeft = 0;

  constructor(private readonly world: World) {
    const bus = world.bus;
    bus.on('robot:kill', ({ robot, chainDepth, x, z, fell }) => {
      // Un kamikaze que se inmola por su cuenta no da puntos.
      if (robot.hp > 0 && !fell) return;
      if (!robot.part) this.kills++;
      this.bump(robot.boss ? COMBO.perLevel : 1);
      const base = ROBOTS[robot.kind].score * (robot.elite ? ELITE.score : 1);
      this.add(base * (1 + 0.25 * chainDepth) * (fell ? 1.5 : 1), x, z, fell ? 'fall' : 'robot');
    });
    bus.on('crate:break', ({ x, z, barrel }) => this.add(barrel ? 25 : 10, x, z, 'crate'));
    bus.on('chain:step', ({ count }) => {
      this.maxChain = Math.max(this.maxChain, count);
      this.bump(1);
    });
    bus.on('chain:end', ({ count, x, z }) => {
      this.maxChain = Math.max(this.maxChain, count);
      this.add(15 * count * count, x, z, 'chain');
    });
    bus.on('overload', ({ count, robot }) => {
      this.bump(1);
      this.add(60 * (count - 1), robot.x, robot.z, 'overload');
    });
    bus.on('power:pick', ({ x, z }) => this.add(50, x, z, 'power'));
    bus.on('wave:clear', ({ bonus }) => {
      this.score += bonus;
    });
    // Recibir un golpe cuesta la mitad del combo.
    bus.on('player:hurt', () => this.setCombo(Math.floor(this.combo / 2)));
  }

  reset(): void {
    this.score = this.kills = this.maxChain = 0;
    this.setCombo(0);
  }

  private add(points: number, x: number, z: number, source: GameEvents['score:add']['source']): void {
    const total = Math.round((points * this.multiplier) / 5) * 5;
    this.score += total;
    this.world.bus.emit('score:add', { points: total, x, z, source });
  }

  private bump(n: number): void {
    this.setCombo(this.combo + n);
  }

  private setCombo(combo: number): void {
    this.combo = combo;
    this.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(combo / COMBO.perLevel));
    this.comboLeft = combo > 0 ? 1 : 0;
    this.world.bus.emit('combo', { combo, multiplier: this.multiplier });
  }

  update(dt: number): void {
    if (this.combo === 0) return;
    // Entre oleadas el combo se congela: no se castiga la pausa.
    if (this.world.waves.resting) return;
    this.comboLeft -= dt / COMBO.window;
    if (this.comboLeft <= 0) this.setCombo(0);
  }

  /** Bonificación por limpiar una oleada. */
  static waveBonus(wave: number): number {
    return wave * 100 + (wave % WAVES.bossEvery === 0 ? 500 : 0);
  }
}
