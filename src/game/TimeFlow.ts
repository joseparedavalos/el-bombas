import { damp } from './math';

/**
 * Ritmo del tiempo de juego: micro parones en los impactos fuertes y cámara
 * lenta en los momentos clave. La cámara y la interfaz siguen en tiempo real.
 */
export class TimeFlow {
  private stop = 0;
  private slow = 0;
  private slowScale = 1;
  private scale = 1;

  /** Congela la acción unos milisegundos. No se acumulan: gana el más largo. */
  hitStop(seconds: number): void {
    this.stop = Math.max(this.stop, seconds);
  }

  slowMotion(scale: number, seconds: number): void {
    this.slowScale = scale;
    this.slow = seconds;
    this.scale = scale;
  }

  reset(): void {
    this.stop = this.slow = 0;
    this.scale = 1;
  }

  /** Convierte tiempo real en tiempo de juego. */
  advance(real: number): number {
    if (this.stop > 0) {
      this.stop -= real;
      return real * 0.04;
    }
    if (this.slow > 0) this.slow -= real;
    this.scale = damp(this.scale, this.slow > 0 ? this.slowScale : 1, this.slow > 0 ? 20 : 5, real);
    return real * this.scale;
  }
}
