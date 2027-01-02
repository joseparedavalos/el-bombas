import { clamp, damp, easeOutBack } from '../game/math';
import type { Stage } from '../gfx/Stage';
import { h, num, setText } from './dom';

export type TextStyle = 'points' | 'chain' | 'overload' | 'power' | 'info' | 'bad' | 'stack';

interface Label {
  readonly el: HTMLElement;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  size: number;
  /** Desplazamiento lateral para que no se pisen. */
  jitter: number;
  /** Media anchura y media altura en píxeles. */
  half: number;
  tall: number;
  /** Rótulos grandes: se apartan unos de otros. */
  big: boolean;
  /** Posición en pantalla y cuánto se ha apartado en vertical. */
  px: number;
  py: number;
  shift: number;
}

const LIFE: Record<TextStyle, number> = { points: 0.75, chain: 1.15, overload: 1.2, power: 1.3, info: 0.9, bad: 0.9, stack: 0.7 };
const POOL = 20;

/** Textos que saltan desde un punto de la arena. Reutiliza siempre los mismos nodos. */
export class FloatingTexts {
  readonly root = h('div', 'floats');
  private readonly labels: Label[] = [];
  private head = 0;
  private chain: Label | null = null;
  /** Altura mínima en píxeles: por debajo del marcador o de la barra del mini-jefe. */
  top = 92;
  /** Rótulo central visible, que también hay que esquivar. */
  avoid: { y: number; half: number; tall: number } | null = null;
  /** Rótulos grandes vivos, del más antiguo al más nuevo. */
  private readonly alive: Label[] = [];

  constructor(private readonly stage: Stage) {
    for (let i = 0; i < POOL; i++) {
      const el = h('span');
      this.root.append(el);
      this.labels.push({ el, x: 0, y: 0, z: 0, age: 1, life: 0, size: 1, jitter: 0, half: 0, tall: 0, big: false, px: 0, py: 0, shift: 0 });
    }
  }

  spawn(text: string, style: TextStyle, x: number, y: number, z: number, size = 1): Label {
    const l = this.labels[this.head]!;
    this.head = (this.head + 1) % POOL;
    if (l === this.chain) this.chain = null;
    l.el.className = style;
    setText(l.el, text);
    const small = style === 'points';
    Object.assign(l, { x, y, z, age: 0, life: LIFE[style], size, big: !small, shift: NaN, jitter: small ? Math.random() * 34 - 17 : 0 });
    this.measure(l);
    return l;
  }

  /** Un único rótulo por cadena que crece con cada eslabón. */
  chainStep(count: number, x: number, z: number): void {
    const size = Math.min(1.75, 0.95 + count * 0.075);
    if (this.chain && this.chain.age < this.chain.life) {
      setText(this.chain.el, `CADENA x${count}`);
      Object.assign(this.chain, { x, z, age: 0, size });
      this.measure(this.chain);
    } else this.chain = this.spawn(`CADENA x${count}`, 'chain', x, 1.6, z, size);
    this.chain.el.style.setProperty('--heat', String(Math.min(1, (count - 2) / 8)));
  }

  /** Cierra la cadena mostrando lo que ha valido. */
  chainBonus(points: number): void {
    const c = this.chain;
    if (!c || c.age >= c.life) return;
    c.el.append(h('small', '', `+${num(points)}`));
    c.age = Math.min(c.age, 0.2);
    this.measure(c);
  }

  private measure(l: Label): void {
    l.half = l.el.offsetWidth / 2;
    l.tall = l.el.offsetHeight / 2;
    // Ninguno se sale por los lados, por estrecha que sea la pantalla.
    l.size = Math.min(l.size, (this.stage.size.x / 2 - 12) / Math.max(1, l.half));
  }

  clear(): void {
    this.chain = null;
    for (const l of this.labels) {
      l.life = 0;
      l.el.style.opacity = '0';
    }
  }

  update(dt: number): void {
    const { alive } = this;
    alive.length = 0;
    for (const l of this.labels) {
      if (l.age >= l.life) {
        if (l.life > 0) {
          l.life = 0;
          l.el.style.opacity = '0';
        }
        continue;
      }
      l.age += dt;
      if (l.big) alive.push(l);
      else this.place(l, dt, 0);
    }
    alive.sort((a, b) => b.age - a.age);
    for (let i = 0; i < alive.length; i++) this.place(alive[i]!, dt, i);

    for (const l of this.labels) {
      if (l.life === 0) continue;
      const t = l.age / l.life;
      const pop = easeOutBack(Math.min(1, l.age * 7.5));
      l.el.style.transform = `translate3d(${l.px.toFixed(1)}px, ${(l.py + l.shift).toFixed(1)}px, 0) translate(-50%, -50%) scale(${(pop * l.size).toFixed(3)})`;
      l.el.style.opacity = t > 0.68 ? String(Math.max(0, 1 - (t - 0.68) / 0.32)) : '1';
    }
  }

  /** Posición en pantalla; los `older` primeros rótulos vivos ya están colocados y se respetan. */
  private place(l: Label, dt: number, older: number): void {
    const { size } = this.stage;
    const p = this.stage.toScreen(l.x, l.y, l.z);
    const t = Math.min(1, l.age / l.life);
    const rise = 46 * (1 - Math.pow(1 - t, 2.4));
    const half = l.half * l.size + 8;
    const tall = l.tall * l.size;
    l.px = clamp(p.x + l.jitter, half, Math.max(half, size.x - half));
    l.py = clamp(p.y - rise, this.top + tall, size.y - 20 - tall);
    let y = l.py;
    const dodge = (ox: number, oy: number, oHalf: number, oTall: number): void => {
      const gap = tall + oTall;
      if (Math.abs(l.px - ox) > half + oHalf || Math.abs(y - oy) >= gap) return;
      y = y <= oy && oy - gap >= this.top + tall ? oy - gap : oy + gap;
    };
    const a = this.avoid;
    if (l.big && a) dodge(size.x / 2, a.y, a.half, a.tall);
    for (let i = 0; i < older; i++) {
      const o = this.alive[i]!;
      dodge(o.px, o.py + o.shift, o.half * o.size, o.tall * o.size);
    }
    const shift = y - l.py;
    l.shift = Number.isNaN(l.shift) ? shift : damp(l.shift, shift, 16, dt);
  }
}
