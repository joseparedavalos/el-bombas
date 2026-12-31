import { clamp } from '../game/math';
import type { Intent } from '../game/types';
import type { World } from '../game/World';
import { h, setText, svg } from '../ui/dom';
import { icon } from '../ui/icons';

type Control = 'move' | 'aim' | 'detonate' | 'dash';

/** Un dedo apoyado. Cada `pointerId` maneja un único control hasta que se levanta. */
interface Finger {
  control: Control;
  /** Centro del joystick, en píxeles CSS. */
  ox: number;
  oy: number;
  x: number;
  y: number;
  dragged: boolean;
  /** Empezó sobre el botón PLANTAR (un toque simple también lanza). */
  onButton: boolean;
}

const RADIUS = 58;
const DEAD = 0.13;

/**
 * Doble joystick virtual con multitouch real.
 *  · Mitad izquierda: joystick flotante de movimiento.
 *  · Botón PLANTAR: tocar = planta en la retícula; arrastrar = apunta y, al
 *    soltar, lanza. Volver al centro antes de soltar cancela.
 *  · Resto de la mitad derecha: joystick de mira flotante.
 *  · DETONAR y DASH responden al apoyar el dedo, no al levantarlo.
 */
export class TouchControls {
  readonly root: HTMLDivElement;
  private readonly fingers = new Map<number, Finger>();
  private readonly moveBase: HTMLElement;
  private readonly moveKnob: HTMLElement;
  private readonly aimBase: HTMLElement;
  private readonly aimKnob: HTMLElement;
  private readonly plant: HTMLElement;
  private readonly boom: HTMLElement;
  private readonly boomCount: HTMLElement;
  private readonly dash: HTMLElement;
  private readonly dashRing: SVGElement;
  private scale = 1;

  private wantThrow = false;
  private wantDetonate = false;
  private wantDash = false;
  /** Vector de mira del último arrastre: se conserva el fotograma en que se suelta. */
  private released: { x: number; z: number } | null = null;

  constructor(private readonly buzz: (ms: number) => void) {
    const c = (el: HTMLElement, control: Control): HTMLElement => {
      el.dataset['control'] = control;
      return el;
    };
    this.moveKnob = h('i', 'knob');
    this.moveBase = h('div', 'stick stick-move', this.moveKnob);
    this.aimKnob = h('i', 'knob');
    this.aimBase = h('div', 'stick stick-aim', this.aimKnob);
    this.plant = c(h('div', 'pad pad-plant', icon('bomb'), h('b', '', 'PLANTAR')), 'aim');
    this.plant.dataset['button'] = '1';
    this.boomCount = h('strong', '', '[0]');
    this.boom = c(h('div', 'pad pad-boom', h('b', '', 'DETONAR'), this.boomCount), 'detonate');
    this.dashRing = svg('<svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="46"/><circle class="fill" cx="50" cy="50" r="46" pathLength="100"/></svg>', 'recharge');
    this.dash = c(h('div', 'pad pad-dash', this.dashRing, icon('dash'), h('b', '', 'DASH')), 'dash');
    this.root = h('div', 'touch',
      c(h('div', 'zone zone-move'), 'move'),
      c(h('div', 'zone zone-aim'), 'aim'),
      this.moveBase, this.aimBase, this.plant, this.dash, this.boom,
    );
    const r = this.root;
    r.addEventListener('pointerdown', this.down);
    r.addEventListener('pointermove', this.move);
    r.addEventListener('pointerup', this.up);
    r.addEventListener('pointercancel', this.cancel);
    r.addEventListener('lostpointercapture', this.cancel);
    // iOS: sin esto aparecen la lupa, el menú contextual o el rebote de la página.
    for (const type of ['touchstart', 'touchmove', 'touchend'] as const) {
      r.addEventListener(type, (e) => e.cancelable && e.preventDefault(), { passive: false });
    }
  }

  /** Tamaño relativo de los controles (lo fija la interfaz según la pantalla). */
  setScale(k: number): void {
    this.scale = k;
  }

  private find(control: Control): Finger | undefined {
    for (const f of this.fingers.values()) if (f.control === control) return f;
    return undefined;
  }

  private readonly down = (e: PointerEvent): void => {
    const target = (e.target as Element).closest<HTMLElement>('[data-control]');
    if (!target) return;
    e.preventDefault();
    const control = target.dataset['control'] as Control;
    if (control === 'detonate') {
      this.wantDetonate = true;
      this.press(this.boom);
      this.buzz(14);
    } else if (control === 'dash') {
      this.wantDash = true;
      this.press(this.dash);
      this.buzz(8);
    }
    // Un control ocupado se queda con su primer dedo, salvo el de movimiento.
    const busy = this.find(control);
    if (busy && control !== 'move') return;
    if (busy) for (const [id, f] of this.fingers) if (f === busy) this.fingers.delete(id);

    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* puntero sintético o ya liberado: sigue funcionando sin captura */
    }
    // El centro es siempre donde cae el dedo: tocar PLANTAR por el borde no es arrastrar.
    this.fingers.set(e.pointerId, {
      control, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, dragged: false,
      onButton: target.dataset['button'] === '1',
    });
  };

  private readonly move = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    const r = RADIUS * this.scale;
    const dx = f.x - f.ox;
    const dy = f.y - f.oy;
    const d = Math.hypot(dx, dy);
    if (d > r * 0.24) f.dragged = true;
    // El joystick de movimiento persigue al pulgar si se va lejos.
    if (f.control === 'move' && d > r * 1.45) {
      const k = (d - r * 1.45) / d;
      f.ox += dx * k;
      f.oy += dy * k;
    }
  };

  private readonly up = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.control !== 'aim') return;
    const v = this.vector(f);
    if (f.dragged && Math.hypot(v.x, v.z) > 0.22) {
      this.wantThrow = true;
      this.released = v;
    } else if (f.onButton && !f.dragged) {
      this.wantThrow = true;
    } else return;
    this.press(this.plant);
    this.buzz(10);
  };

  private readonly cancel = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
  };

  /** Desplazamiento normalizado (0..1) del dedo respecto al centro. */
  private vector(f: Finger): { x: number; z: number } {
    const r = RADIUS * this.scale;
    const x = (f.x - f.ox) / r;
    const z = (f.y - f.oy) / r;
    const l = Math.hypot(x, z);
    return l > 1 ? { x: x / l, z: z / l } : { x, z };
  }

  private press(el: HTMLElement): void {
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }

  reset(): void {
    this.fingers.clear();
    this.wantThrow = this.wantDetonate = this.wantDash = false;
    this.released = null;
  }

  /** Vuelca el estado en la intención del jugador y consume las pulsaciones. */
  fill(out: Intent): void {
    const move = this.find('move');
    out.moveX = out.moveZ = 0;
    if (move) {
      const v = this.vector(move);
      const l = Math.hypot(v.x, v.z);
      if (l > DEAD) {
        // Velocidad máxima al 75 % del recorrido: menos esfuerzo para el pulgar.
        const m = clamp((l - DEAD) / (0.75 - DEAD), 0, 1) / l;
        out.moveX = v.x * m;
        out.moveZ = v.z * m;
      }
    }
    const aim = this.find('aim');
    const v = this.released ?? (aim?.dragged ? this.vector(aim) : null);
    out.aim = v && Math.hypot(v.x, v.z) > 0.12 ? { mode: 'stick', x: v.x, z: v.z } : { mode: 'auto' };
    out.throwBomb = this.wantThrow;
    out.detonate = this.wantDetonate;
    out.dash = this.wantDash;
    this.wantThrow = this.wantDetonate = this.wantDash = false;
    this.released = null;
  }

  /** Refleja en pantalla joysticks, contador y recarga. */
  render(world: World): void {
    const place = (base: HTMLElement, knob: HTMLElement, f: Finger | undefined): void => {
      const on = f !== undefined;
      base.classList.toggle('on', on);
      if (!f) return;
      const r = RADIUS * this.scale;
      const v = this.vector(f);
      base.style.transform = `translate3d(${f.ox}px, ${f.oy}px, 0)`;
      knob.style.transform = `translate3d(${v.x * r}px, ${v.z * r}px, 0)`;
    };
    place(this.moveBase, this.moveKnob, this.find('move'));
    const aim = this.find('aim');
    place(this.aimBase, this.aimKnob, aim?.dragged ? aim : undefined);
    this.plant.classList.toggle('aiming', aim?.dragged === true);

    const p = world.player;
    const active = world.bombs.count;
    setText(this.boomCount, `[${active}]`);
    this.boom.classList.toggle('ready', active > 0);
    this.boom.classList.toggle('hot', active > 1);
    this.boom.classList.toggle('risk', p.danger > 0 && active > 0);
    this.plant.classList.toggle('empty', active >= p.maxBombs);
    this.plant.classList.toggle('mega', p.megaBombs > 0);
    this.plant.classList.toggle('locked', world.aim.lock !== null);
    const ready = 1 - p.dashCooldown / 1.2;
    this.dash.classList.toggle('ready', ready >= 1);
    this.dashRing.style.setProperty('--left', String(Math.round((1 - clamp(ready, 0, 1)) * 100)));
  }
}
