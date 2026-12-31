import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { makeCanvas } from '../textures';
import type { Ctx } from '../textures';

/** Recorte del atlas: esquina superior izquierda e inferior derecha en UV, y proporción ancho/alto. */
export interface Cell {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
  readonly aspect: number;
}

const PAD = 6;

/** Lienzo donde se van colocando dibujos en blanco por estantes; cada uno se tiñe luego por vértice. */
export class Atlas {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: Ctx;
  private readonly cells = new Map<string, Cell>();
  private x = PAD;
  private y = PAD;
  private shelf = 0;

  constructor(private readonly w: number, private readonly h: number) {
    [this.canvas, this.g] = makeCanvas(w, h);
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, w, h);
  }

  add(key: string, w: number, h: number, draw: (g: Ctx, w: number, h: number) => void): this {
    if (this.x + w + PAD > this.w) {
      this.x = PAD;
      this.y += this.shelf + PAD * 2;
      this.shelf = 0;
    }
    if (this.y + h + PAD > this.h) throw new Error(`No cabe «${key}» en el atlas`);
    const { g } = this;
    g.save();
    g.translate(this.x, this.y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.fillStyle = g.strokeStyle = '#fff';
    draw(g, w, h);
    g.restore();
    this.cells.set(key, {
      u0: this.x / this.w, v0: 1 - this.y / this.h, u1: (this.x + w) / this.w, v1: 1 - (this.y + h) / this.h, aspect: w / h,
    });
    this.x += w + PAD * 2;
    this.shelf = Math.max(this.shelf, h);
    return this;
  }

  /** Texto a todo lo ancho y alto de la celda, con las letras separadas. */
  text(key: string, w: number, h: number, value: string, style: { spacing?: number; font?: string; outline?: number } = {}): this {
    return this.add(key, w, h, (g) => {
      const font = style.font ?? '900 100px "Arial Black", "Roboto", system-ui, sans-serif';
      const spacing = (style.spacing ?? 0.06) * 100;
      g.font = font;
      g.textBaseline = 'alphabetic';
      const chars = [...value];
      const widths = chars.map((c) => g.measureText(c).width);
      const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
      // Alto de una mayúscula con tilde.
      const m = g.measureText('ÓÍM');
      const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const sx = Math.min((w - 6) / total, ((h - 6) / tall) * 1.25);
      const sy = Math.min((h - 6) / tall, sx * 1.3);
      g.translate((w - total * sx) / 2, (h - tall * sy) / 2 + m.actualBoundingBoxAscent * sy);
      g.scale(sx, sy);
      let x = 0;
      chars.forEach((c, i) => {
        if (style.outline) {
          g.lineWidth = style.outline * 100;
          g.lineJoin = 'round';
          g.strokeText(c, x, 0);
        } else g.fillText(c, x, 0);
        x += widths[i]! + spacing;
      });
    });
  }

  get(key: string): Cell {
    const c = this.cells.get(key);
    if (!c) throw new Error(`El atlas no tiene «${key}»`);
    return c;
  }

  texture(anisotropy: number): CanvasTexture {
    const t = new CanvasTexture(this.canvas);
    t.colorSpace = NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    return t;
  }
}
