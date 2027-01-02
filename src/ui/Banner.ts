import { h, setText, setTitle } from './dom';
import { replay } from './Hud';

export type Tone = 'wave' | 'boss' | 'clear' | 'feat' | 'place';

interface Notice {
  title: string;
  subtitle: string;
  tone: Tone;
  seconds: number;
  tint: string;
}

/** Rótulos grandes (oleadas, mini-jefes, hazañas). Uno cada vez, por orden. */
export class Banner {
  readonly root: HTMLElement;
  private readonly title = h('strong', 'tear');
  private readonly subtitle = h('span');
  private readonly queue: Notice[] = [];
  private left = 0;
  /** Hueco que ocupa en pantalla mientras se ve (los textos flotantes lo rodean). */
  readonly box = { y: 0, half: 0, tall: 0 };

  constructor() {
    this.root = h('div', 'banner', this.title, this.subtitle);
  }

  show(title: string, subtitle: string, tone: Tone, seconds: number, tint = ''): void {
    // Las hazañas ceden el paso: no tapan un aviso importante.
    if (tone === 'feat' && (this.left > 0 || this.queue.length > 0)) return;
    if (this.queue.length > 1) this.queue.shift();
    this.queue.push({ title, subtitle, tone, seconds, tint });
  }

  clear(): void {
    this.queue.length = 0;
    this.left = 0;
    this.root.className = 'banner';
  }

  update(dt: number): void {
    if (this.left > 0) {
      this.left -= dt;
      if (this.left < 0.25) this.root.classList.add('out');
      if (this.left > 0) return;
    }
    // Sin más avisos se queda en «out» (invisible) hasta el siguiente.
    const n = this.queue.shift();
    if (!n) return;
    this.left = n.seconds;
    setTitle(this.title, n.title);
    setText(this.subtitle, n.subtitle);
    this.root.style.setProperty('--tint', n.tint || 'currentColor');
    this.root.className = `banner is-${n.tone}`;
    replay(this.root, 'on');
    const { offsetTop, offsetHeight } = this.root;
    this.box.y = offsetTop + offsetHeight / 2;
    this.box.half = this.title.offsetWidth / 2;
    this.box.tall = offsetHeight / 2;
  }

  get visible(): boolean {
    return this.left > 0.15;
  }
}
