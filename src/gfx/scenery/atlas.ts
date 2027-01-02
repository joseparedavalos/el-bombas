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

interface Piece {
  key: string;
  w: number;
  h: number;
  draw: (g: Ctx, w: number, h: number) => void;
}

/** Lienzo de dibujos en blanco; cada uno se tiñe luego por vértice. Se reparten por estantes, de más alto a más bajo. */
export class Atlas {
  private canvas!: HTMLCanvasElement;
  private readonly cells = new Map<string, Cell>();
  private readonly pending: Piece[] = [];

  /** El alto es el que haga falta, hasta `max`. */
  constructor(private readonly w: number, private readonly max = 2048) {}

  add(key: string, w: number, h: number, draw: Piece['draw']): this {
    this.pending.push({ key, w, h, draw });
    return this;
  }

  /** Coloca y dibuja lo que se haya añadido. Una sola vez: al pedir la primera celda ya tiene que estar todo. */
  private pack(): void {
    let x = PAD;
    let y = PAD;
    let shelf = 0;
    const placed = this.pending.splice(0).sort((a, b) => b.h - a.h).map((piece) => {
      if (x + piece.w + PAD > this.w) {
        x = PAD;
        y += shelf + PAD * 2;
        shelf = 0;
      }
      const at = { piece, x, y };
      x += piece.w + PAD * 2;
      shelf = Math.max(shelf, piece.h);
      return at;
    });
    const tall = Math.ceil((y + shelf + PAD) / 64) * 64;
    if (tall > this.max) throw new Error(`Los dibujos no caben en el atlas: ${tall} > ${this.max}`);
    const [canvas, g] = makeCanvas(this.w, tall);
    this.canvas = canvas;
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.w, tall);
    for (const { piece: { key, w, h, draw }, x, y } of placed) {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      g.fillStyle = g.strokeStyle = '#fff';
      draw(g, w, h);
      g.restore();
      this.cells.set(key, { u0: x / this.w, v0: 1 - y / tall, u1: (x + w) / this.w, v1: 1 - (y + h) / tall, aspect: w / h });
    }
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
    if (this.pending.length) this.pack();
    const c = this.cells.get(key);
    if (!c) throw new Error(`El atlas no tiene «${key}»`);
    return c;
  }

  texture(anisotropy: number): CanvasTexture {
    if (this.pending.length) this.pack();
    const t = new CanvasTexture(this.canvas);
    t.colorSpace = NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    return t;
  }
}
