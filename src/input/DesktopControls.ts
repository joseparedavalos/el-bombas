import type { Intent } from '../game/types';

/** Rayo del cursor contra el suelo y contra la altura de un robot. */
export type FloorPicker = (clientX: number, clientY: number) => { x: number; z: number; bodyX: number; bodyZ: number } | null;

const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
} as const;

/** Teclado (por posición física, sirve en cualquier distribución) y ratón. */
export class DesktopControls {
  private readonly held = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  private wantThrow = false;
  private wantDetonate = false;
  private wantDash = false;

  constructor(private readonly pick: FloorPicker) {
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
  }

  /** Devuelve true si la tecla es del juego (y hay que evitar su efecto en la página). */
  keyDown(e: KeyboardEvent): boolean {
    this.held.add(e.code);
    const first = !e.repeat;
    switch (e.code) {
      case 'KeyE':
        if (first) this.wantDetonate = true;
        return true;
      case 'Space':
      case 'ShiftLeft':
      case 'ShiftRight':
        if (first) this.wantDash = true;
        return true;
      default:
        return Object.values(KEYS).some((list) => (list as readonly string[]).includes(e.code));
    }
  }

  pointerMove(e: PointerEvent): void {
    this.mouse = { x: e.clientX, y: e.clientY };
  }

  pointerDown(e: PointerEvent): void {
    this.pointerMove(e);
    if (e.button === 0) this.wantThrow = true;
    else if (e.button === 2) this.wantDetonate = true;
  }

  reset(): void {
    this.held.clear();
    this.wantThrow = this.wantDetonate = this.wantDash = false;
  }

  fill(out: Intent): void {
    const on = (k: keyof typeof KEYS): number => (KEYS[k].some((c) => this.held.has(c)) ? 1 : 0);
    const x = on('right') - on('left');
    const z = on('down') - on('up');
    const l = Math.hypot(x, z) || 1;
    out.moveX = x / l;
    out.moveZ = z / l;
    // Se recalcula cada fotograma: la cámara se mueve aunque el ratón no.
    const hit = this.mouse && this.pick(this.mouse.x, this.mouse.y);
    out.aim = hit ? { mode: 'point', ...hit } : { mode: 'auto' };
    out.throwBomb = this.wantThrow;
    out.detonate = this.wantDetonate;
    out.dash = this.wantDash;
    this.wantThrow = this.wantDetonate = this.wantDash = false;
  }
}
