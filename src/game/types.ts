/** Cómo se está apuntando ahora mismo. */
export type AimInput =
  /**
   * Ratón: punto del suelo bajo el cursor. `bodyX/Z` es el mismo rayo a la
   * altura de un robot: señalar su cuerpo también lo fija.
   */
  | { mode: 'point'; x: number; z: number; bodyX?: number; bodyZ?: number }
  /** Joystick derecho: vector de módulo 0..1 (la longitud es la distancia). */
  | { mode: 'stick'; x: number; z: number }
  /** Táctil sin tocar la mira: busca al robot más cercano. */
  | { mode: 'auto' };

/** Lo que quiere hacer quien controla al jugador: persona o autopiloto. */
export interface Intent {
  moveX: number;
  moveZ: number;
  aim: AimInput;
  throwBomb: boolean;
  detonate: boolean;
  dash: boolean;
}

export const idleIntent = (): Intent => ({
  moveX: 0, moveZ: 0, aim: { mode: 'auto' }, throwBomb: false, detonate: false, dash: false,
});
