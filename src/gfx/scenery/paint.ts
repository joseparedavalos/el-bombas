import { seeded, TAU } from '../../game/math';
import { grimeCanvas, makeCanvas } from '../textures';
import type { Ctx } from '../textures';

/* Con qué se pintan los suelos: cada acabado es un `Layer` que se repite sin costuras. */

/** Metros que cubre una repetición. */
export const FLOOR_TILE = 12;

export interface Layer {
  /** Color. */
  paint(g: Ctx, s: number): void;
  /** Partes que emiten luz, en blanco sobre negro. */
  light?(g: Ctx, s: number): void;
  /** Relieve en gris. */
  height(g: Ctx, s: number): void;
  /** Rugosidad en gris: negro = espejo. */
  rough(g: Ctx, s: number): void;
  metal: number;
  bump: number;
}

export const gray = (v: number): string => `rgb(${v},${v},${v})`;

export const fill = (g: Ctx, s: number, color: string): void => {
  g.fillStyle = color;
  g.fillRect(0, 0, s, s);
};

/** Ensucia con manchas enlosables. */
export const dirty = (g: Ctx, s: number, seed: number, contrast: number, alpha: number, mode: GlobalCompositeOperation = 'multiply'): void => {
  g.globalCompositeOperation = mode;
  g.globalAlpha = alpha;
  g.drawImage(grimeCanvas(seed, contrast), 0, 0, s, s);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
};

/** Grano fino que se repite cada cuarto de textura. */
export const grain = (g: Ctx, s: number, seed: number, alpha: number): void => {
  const n = 256;
  const [c, h] = makeCanvas(n, n);
  const img = h.createImageData(n, n);
  const rnd = seeded(seed);
  for (let i = 0; i < n * n; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = rnd() * 255;
    img.data[i * 4 + 3] = 255;
  }
  h.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = alpha;
  for (let y = 0; y < s; y += n) for (let x = 0; x < s; x += n) g.drawImage(c, x, y);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
};

/** Dibuja `fn` también en las copias vecinas para que lo que cruza el borde enlace. */
export const wrap = (g: Ctx, s: number, fn: () => void): void => {
  for (const dx of [-s, 0, s]) {
    for (const dy of [-s, 0, s]) {
      g.save();
      g.translate(dx, dy);
      fn();
      g.restore();
    }
  }
};

export const cracks = (g: Ctx, s: number, seed: number, n: number, color: string, width: number): void => {
  const u = s / FLOOR_TILE;
  g.strokeStyle = color;
  g.lineWidth = Math.max(1, u * width);
  g.lineJoin = 'round';
  wrap(g, s, () => {
    const rnd = seeded(seed);
    for (let i = 0; i < n; i++) {
      let x = rnd() * s;
      let y = rnd() * s;
      let a = rnd() * TAU;
      g.beginPath();
      g.moveTo(x, y);
      for (let j = 0; j < 7; j++) {
        a += (rnd() - 0.5) * 1.5;
        x += Math.cos(a) * u * 0.34;
        y += Math.sin(a) * u * 0.34;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
};
