import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three';
import type { Texture } from 'three';
import { clamp, lerp, seeded, smooth, TAU } from '../game/math';

export type Ctx = CanvasRenderingContext2D;

export const makeCanvas = (w: number, h: number, read = false): [HTMLCanvasElement, Ctx] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: read }) as Ctx];
};

export const strokeLine = (g: Ctx, x0: number, y0: number, x1: number, y1: number): void => {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
};

/** Ruido de valor enlosable con varias octavas, en 0..1. */
export const fbm = (size: number, cells: number, octaves: number, seed: number): Float32Array => {
  const out = new Float32Array(size * size);
  const rnd = seeded(seed);
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const lat = new Float32Array(n * n);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    // Las columnas se repiten en cada fila: se calculan una sola vez.
    const left = new Uint16Array(size);
    const right = new Uint16Array(size);
    const mix = new Float64Array(size);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * n;
      const x0 = Math.floor(fx);
      left[x] = x0 % n;
      right[x] = (x0 + 1) % n;
      mix[x] = smooth(fx - x0);
    }
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      const r0 = (y0 % n) * n;
      const r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const tx = mix[x]!;
        const c0 = left[x]!;
        const c1 = right[x]!;
        const v = lerp(lerp(lat[r0 + c0]!, lat[r0 + c1]!, tx), lerp(lat[r1 + c0]!, lat[r1 + c1]!, tx), ty);
        out[y * size + x]! += v * amp;
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total;
  return out;
};

/** Ruido RGBA para fuego, humo y ondas. */
export const makeNoiseTexture = (): Texture => {
  const size = 128;
  const a = fbm(size, 4, 4, 11);
  const b = fbm(size, 8, 3, 29);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = clamp((a[i]! - 0.5) * 1.7 + 0.5, 0, 1) * 255;
    data[i * 4 + 1] = clamp((b[i]! - 0.5) * 1.8 + 0.5, 0, 1) * 255;
    data[i * 4 + 2] = 0;
    data[i * 4 + 3] = 255;
  }
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

/** Manchas enlosables en gris, para ensuciar o desgastar. */
export const grimeCanvas = (seed: number, contrast: number): HTMLCanvasElement => {
  const size = 256;
  const n = fbm(size, 5, 5, seed);
  const [c, g] = makeCanvas(size, size);
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    const v = clamp((n[i]! - 0.5) * contrast + 0.5, 0, 1) * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
};

/** Franjas de peligro diagonales dentro de un rectángulo. */
export const hazard = (g: Ctx, x: number, y: number, w: number, h: number, pitch: number, color: string): void => {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = color;
  const m = Math.min(w, h);
  if (w >= h) {
    for (let p = x - m - pitch * 2; p < x + w + pitch; p += pitch) {
      g.beginPath();
      g.moveTo(p, y + h);
      g.lineTo(p + h, y);
      g.lineTo(p + h + pitch / 2, y);
      g.lineTo(p + pitch / 2, y + h);
      g.fill();
    }
  } else {
    for (let p = y - m - pitch * 2; p < y + h + pitch; p += pitch) {
      g.beginPath();
      g.moveTo(x, p + w);
      g.lineTo(x + w, p);
      g.lineTo(x + w, p + pitch / 2);
      g.lineTo(x, p + w + pitch / 2);
      g.fill();
    }
  }
  g.restore();
};

/** Silueta de bomba con mecha: el emblema del juego. */
export const bombGlyph = (g: Ctx, cx: number, cy: number, r: number): void => {
  g.beginPath();
  g.arc(cx, cy + r * 0.12, r * 0.72, 0, TAU);
  g.fill();
  g.save();
  g.translate(cx + r * 0.42, cy - r * 0.5);
  g.rotate(Math.PI / 4);
  g.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.34);
  g.restore();
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.arc(cx + r * 0.92, cy - r * 0.48, r * 0.4, Math.PI * 1.02, Math.PI * 1.55);
  g.stroke();
};
