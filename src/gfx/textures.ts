import {
  CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping,
  SRGBColorSpace, UnsignedByteType,
} from 'three';
import type { Texture } from 'three';
import { ARENA, CELL } from '../game/config';
import { clamp, lerp, seeded, smooth, TAU } from '../game/math';

type Ctx = CanvasRenderingContext2D;

const W = ARENA.halfW * 2;
const D = ARENA.halfD * 2;
const PLATE = CELL * 2;
/** El relieve se repite cada 4 planchas. */
const TILE = PLATE * 4;

/** 0 lisa · 1 partida · 2 cuatro subplacas · 3 rejilla · 4 antideslizante */
const PLATE_TYPES = [
  [0, 1, 4, 3],
  [2, 0, 1, 0],
  [0, 3, 0, 4],
  [1, 0, 2, 0],
] as const;

const makeCanvas = (w: number, h: number, read = false): [HTMLCanvasElement, Ctx] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: read }) as Ctx];
};

const plateType = (ix: number, iz: number): number => PLATE_TYPES[iz & 3]![ix & 3]!;

const strokeLine = (g: Ctx, x0: number, y0: number, x1: number, y1: number): void => {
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
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      const r0 = (y0 % n) * n;
      const r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const x0 = Math.floor(fx);
        const tx = smooth(fx - x0);
        const c0 = x0 % n;
        const c1 = (x0 + 1) % n;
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

const grimeCanvas = (seed: number, contrast: number): HTMLCanvasElement => {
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

const boltPositions = (x: number, y: number, s: number): [number, number][] => {
  const m = s * 0.085;
  return [[x + m, y + m], [x + s - m, y + m], [x + m, y + s - m], [x + s - m, y + s - m]];
};

/** Mapa de alturas del relieve (gris) para una loseta de 4×4 planchas. */
const drawHeight = (g: Ctx, size: number): void => {
  const u = size / TILE;
  const s = PLATE * u;
  g.fillStyle = '#8c8c8c';
  g.fillRect(0, 0, size, size);
  const groove = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    for (const [k, c] of [[2.2, '#7c7c7c'], [1.5, '#5e5e5e'], [0.8, '#2c2c2c']] as const) {
      g.strokeStyle = c;
      g.lineWidth = w * u * k;
      strokeLine(g, x0, y0, x1, y1);
    }
  };
  for (let iz = 0; iz < 4; iz++) {
    for (let ix = 0; ix < 4; ix++) {
      const x = ix * s;
      const y = iz * s;
      const type = plateType(ix, iz);
      if (type === 1) {
        if ((ix + iz) & 1) groove(x + s / 2, y, x + s / 2, y + s, 0.035);
        else groove(x, y + s / 2, x + s, y + s / 2, 0.035);
      } else if (type === 2) {
        groove(x + s / 2, y, x + s / 2, y + s, 0.035);
        groove(x, y + s / 2, x + s, y + s / 2, 0.035);
      } else if (type === 3) {
        const m = s * 0.17;
        g.fillStyle = '#6a6a6a';
        g.fillRect(x + m, y + m, s - 2 * m, s - 2 * m);
        g.fillStyle = '#1e1e1e';
        const n = 9;
        const step = (s - 2 * m) / n;
        for (let i = 0; i < n; i++) g.fillRect(x + m + s * 0.02, y + m + step * (i + 0.24), s - 2 * m - s * 0.04, step * 0.52);
      } else if (type === 4) {
        const n = 11;
        const step = s / n;
        g.strokeStyle = '#c4c4c4';
        g.lineWidth = u * 0.045;
        g.lineCap = 'round';
        for (let r = 1; r < n; r++) {
          for (let c = 1; c < n; c++) {
            const cx = x + c * step;
            const cy = y + r * step;
            const d = step * 0.26;
            if ((r + c) & 1) strokeLine(g, cx - d, cy - d, cx + d, cy + d);
            else strokeLine(g, cx + d, cy - d, cx - d, cy + d);
          }
        }
        g.lineCap = 'butt';
      }
      for (const [bx, by] of boltPositions(x, y, s)) {
        g.fillStyle = '#444';
        g.beginPath();
        g.arc(bx, by, u * 0.085, 0, TAU);
        g.fill();
        g.fillStyle = '#c0c0c0';
        g.beginPath();
        g.arc(bx, by, u * 0.052, 0, TAU);
        g.fill();
      }
    }
  }
  for (let i = 0; i <= 4; i++) {
    groove(i * s, 0, i * s, size, 0.06);
    groove(0, i * s, size, i * s, 0.06);
  }
};

const heightToNormal = (src: Ctx, size: number, strength: number): HTMLCanvasElement => {
  const h = src.getImageData(0, 0, size, size).data;
  const [c, g] = makeCanvas(size, size);
  const img = g.createImageData(size, size);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const up = ((y - 1) & mask) * size;
    const dn = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const l = h[(y * size + ((x - 1) & mask)) * 4]!;
      const r = h[(y * size + ((x + 1) & mask)) * 4]!;
      const u = h[(up + x) * 4]!;
      const d = h[(dn + x) * 4]!;
      const nx = ((l - r) / 255) * strength;
      const ny = ((d - u) / 255) * strength;
      const k = 127.5 / Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      img.data[i] = nx * k + 127.5;
      img.data[i + 1] = ny * k + 127.5;
      img.data[i + 2] = k + 127.5;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
};

/** G = rugosidad, B = metalicidad (convención de three/glTF). */
const drawOrm = (size: number): HTMLCanvasElement => {
  const [c, g] = makeCanvas(size, size, true);
  const u = size / TILE;
  const s = PLATE * u;
  const rnd = seeded(77);
  const gray = (v: number): string => `rgb(${v},${v},${v})`;
  for (let iz = 0; iz < 4; iz++) {
    for (let ix = 0; ix < 4; ix++) {
      const type = plateType(ix, iz);
      g.fillStyle = gray(type === 3 ? 175 : type === 4 ? 140 : 100 + rnd() * 34);
      g.fillRect(ix * s, iz * s, s, s);
    }
  }
  g.strokeStyle = gray(205);
  g.lineWidth = u * 0.09;
  for (let i = 0; i <= 4; i++) {
    strokeLine(g, i * s, 0, i * s, size);
    strokeLine(g, 0, i * s, size, i * s);
  }
  // Arañazos pulidos: captan los destellos de las explosiones.
  for (let i = 0; i < 110; i++) {
    g.strokeStyle = gray(50 + rnd() * 40);
    g.globalAlpha = 0.35 + rnd() * 0.4;
    g.lineWidth = 0.6 + rnd() * 1.1;
    const x = rnd() * size;
    const y = rnd() * size;
    const a = rnd() * TAU;
    const l = u * (0.3 + rnd() * 1.3);
    strokeLine(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  g.globalAlpha = 0.5;
  g.globalCompositeOperation = 'overlay';
  g.drawImage(grimeCanvas(5, 2.2), 0, 0, size, size);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = 255;
    img.data[i + 2] = 190;
  }
  g.putImageData(img, 0, 0);
  return c;
};

/** Franjas de peligro diagonales dentro de un rectángulo. */
const hazard = (g: Ctx, x: number, y: number, w: number, h: number, pitch: number, color: string): void => {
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

const perimeter = (g: Ctx, u: number, inset: number, width: number, color: string): void => {
  const w = W * u;
  const h = D * u;
  const a = inset * u;
  const b = width * u;
  const p = 0.9 * u;
  hazard(g, a, a, w - 2 * a, b, p, color);
  hazard(g, a, h - a - b, w - 2 * a, b, p, color);
  hazard(g, a, a + b, b, h - 2 * (a + b), p, color);
  hazard(g, w - a - b, a + b, b, h - 2 * (a + b), p, color);
};

/** Silueta de bomba con mecha: el emblema pintado en el centro de la arena. */
const bombGlyph = (g: Ctx, cx: number, cy: number, r: number): void => {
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

const drawAlbedo = (size: number, pillars: readonly PillarRect[]): HTMLCanvasElement => {
  const u = size / W;
  const h = Math.round(D * u);
  const [c, g] = makeCanvas(size, h);
  const s = PLATE * u;
  const rnd = seeded(41);

  for (let iz = 0; iz * PLATE < D; iz++) {
    for (let ix = 0; ix * PLATE < W; ix++) {
      const type = plateType(ix, iz);
      const k = (type === 3 ? 0.72 : type === 4 ? 0.9 : 1) * (0.9 + rnd() * 0.2);
      g.fillStyle = `rgb(${84 * k},${97 * k},${120 * k})`;
      g.fillRect(ix * s, iz * s, s + 1, s + 1);
      if (type === 3) {
        g.fillStyle = 'rgba(6,9,14,.6)';
        const m = s * 0.17;
        g.fillRect(ix * s + m, iz * s + m, s - 2 * m, s - 2 * m);
      }
      g.fillStyle = 'rgba(210,225,245,.22)';
      for (const [bx, by] of boltPositions(ix * s, iz * s, s)) {
        g.beginPath();
        g.arc(bx, by, u * 0.05, 0, TAU);
        g.fill();
      }
    }
  }
  // Cuadrícula sutil: una celda = una caja; ayuda a calcular radios a ojo.
  g.strokeStyle = 'rgba(160,190,225,.09)';
  g.lineWidth = Math.max(1, u * 0.02);
  for (let x = CELL; x < W; x += CELL) strokeLine(g, x * u, 0, x * u, h);
  for (let z = CELL; z < D; z += CELL) strokeLine(g, 0, z * u, size, z * u);
  g.strokeStyle = 'rgba(4,6,10,.8)';
  g.lineWidth = u * 0.055;
  for (let x = 0; x <= W; x += PLATE) strokeLine(g, x * u, 0, x * u, h);
  for (let z = 0; z <= D; z += PLATE) strokeLine(g, 0, z * u, size, z * u);

  // --- Pintura: emblema central y calles hacia las compuertas.
  const cx = (W / 2) * u;
  const cz = (D / 2) * u;
  // Pintura fría y apagada: el ámbar queda reservado para las bombas.
  const paint = 'rgba(176,198,230,.3)';
  g.strokeStyle = paint;
  g.fillStyle = paint;
  g.lineWidth = u * 0.16;
  g.beginPath();
  g.arc(cx, cz, u * 3.6, 0, TAU);
  g.stroke();
  g.lineWidth = u * 0.42;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    g.beginPath();
    g.arc(cx, cz, u * 3.12, a, a + TAU / 48);
    g.stroke();
  }
  bombGlyph(g, cx - u * 0.15, cz + u * 0.1, u * 2.1);
  g.strokeStyle = 'rgba(235,240,250,.26)';
  g.lineWidth = u * 0.1;
  g.setLineDash([u * 0.9, u * 0.6]);
  for (const o of [-1.5, 1.5]) {
    strokeLine(g, cx + o * u, 1.4 * u, cx + o * u, cz - 4.4 * u);
    strokeLine(g, cx + o * u, cz + 4.4 * u, cx + o * u, h - 1.4 * u);
    strokeLine(g, 1.4 * u, cz + o * u, cx - 4.4 * u, cz + o * u);
    strokeLine(g, cx + 4.4 * u, cz + o * u, size - 1.4 * u, cz + o * u);
  }
  g.setLineDash([]);

  // --- Borde de peligro.
  g.fillStyle = 'rgba(8,9,12,.88)';
  const m = 0.12 * u;
  const t = 0.92 * u;
  g.fillRect(m, m, size - 2 * m, t);
  g.fillRect(m, h - m - t, size - 2 * m, t);
  g.fillRect(m, m, t, h - 2 * m);
  g.fillRect(size - m - t, m, t, h - 2 * m);
  perimeter(g, u, 0.2, 0.76, 'rgb(236,168,24)');

  // --- Desgaste: la suciedad se come la pintura.
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.62;
  g.drawImage(grimeCanvas(9, 2.4), 0, 0, size, h);
  g.globalAlpha = 0.3;
  g.drawImage(grimeCanvas(23, 3.2), 0, 0, 96, 96, 0, 0, size, h);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(${rnd() < 0.5 ? '200,215,235' : '6,8,12'},${0.05 + rnd() * 0.12})`;
    g.lineWidth = u * (0.012 + rnd() * 0.03);
    const x = rnd() * size;
    const y = rnd() * h;
    const a = rnd() * TAU;
    const l = u * (0.4 + rnd() * 2);
    strokeLine(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  for (let i = 0; i < 9; i++) {
    const x = rnd() * size;
    const y = rnd() * h;
    const r = u * (0.7 + rnd() * 1.1);
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, 'rgba(4,4,6,.55)');
    f.addColorStop(0.6, 'rgba(4,4,6,.28)');
    f.addColorStop(1, 'rgba(4,4,6,0)');
    g.fillStyle = f;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // --- Oclusión ambiental horneada junto a muros y bloques.
  const edge = 1.5 * u;
  const shade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const f = g.createLinearGradient(x0, y0, x1, y1);
    f.addColorStop(0, 'rgba(2,3,6,.62)');
    f.addColorStop(1, 'rgba(2,3,6,0)');
    g.fillStyle = f;
    g.fillRect(rx, ry, rw, rh);
  };
  shade(0, 0, 0, edge, 0, 0, size, edge);
  shade(0, h, 0, h - edge * 0.7, 0, h - edge, size, edge);
  shade(0, 0, edge, 0, 0, 0, edge, h);
  shade(size, 0, size - edge, 0, size - edge, 0, edge, h);
  for (const p of pillars) {
    const px = (p.x + W / 2) * u;
    const pz = (p.z + D / 2) * u;
    const r = p.half * 1.75 * u;
    const f = g.createRadialGradient(px, pz, p.half * 0.8 * u, px, pz, r);
    f.addColorStop(0, 'rgba(2,3,6,.85)');
    f.addColorStop(1, 'rgba(2,3,6,0)');
    g.fillStyle = f;
    g.fillRect(px - r, pz - r, r * 2, r * 2);
  }
  return c;
};

const drawEmissive = (size: number, pillars: readonly PillarRect[]): HTMLCanvasElement => {
  const u = size / W;
  const h = Math.round(D * u);
  const [c, g] = makeCanvas(size, h);
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, h);
  g.globalCompositeOperation = 'lighter';

  // Resplandor de los tubos de neón del borde sobre el suelo.
  const spill = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const f = g.createLinearGradient(x0, y0, x1, y1);
    f.addColorStop(0, 'rgba(255,126,30,.34)');
    f.addColorStop(0.35, 'rgba(255,110,24,.12)');
    f.addColorStop(1, 'rgba(255,100,20,0)');
    g.fillStyle = f;
    g.fillRect(rx, ry, rw, rh);
  };
  const e = 3.4 * u;
  spill(0, 0, 0, e, 0, 0, size, e);
  spill(0, h, 0, h - e, 0, h - e, size, e);
  spill(0, 0, e, 0, 0, 0, e, h);
  spill(size, 0, size - e, 0, size - e, 0, e, h);
  perimeter(g, u, 0.2, 0.76, 'rgba(255,170,20,.3)');

  const cx = (W / 2) * u;
  const cz = (D / 2) * u;
  const cyan = (a: number): string => `rgba(40,205,255,${a})`;
  // Luz de los generadores.
  for (const p of pillars) {
    const px = (p.x + W / 2) * u;
    const pz = (p.z + D / 2) * u;
    const r = p.half * 2.5 * u;
    const f = g.createRadialGradient(px, pz, p.half * 0.9 * u, px, pz, r);
    f.addColorStop(0, cyan(0.2));
    f.addColorStop(1, cyan(0));
    g.fillStyle = f;
    g.fillRect(px - r, pz - r, r * 2, r * 2);
  }
  // Circuitos que unen el centro con generadores y compuertas.
  g.strokeStyle = cyan(0.34);
  g.lineWidth = Math.max(1, u * 0.045);
  g.beginPath();
  g.arc(cx, cz, u * 4.05, 0, TAU);
  g.stroke();
  for (const p of pillars) {
    const sx = Math.sign(p.x);
    const sz = Math.sign(p.z);
    const px = (p.x + W / 2) * u;
    const pz = (p.z + D / 2) * u;
    g.beginPath();
    g.moveTo(cx + sx * 2.86 * u, cz + sz * 2.86 * u);
    g.lineTo(cx + sx * 4.5 * u, cz + sz * 4.5 * u);
    g.lineTo(px - sx * p.half * u, cz + sz * 4.5 * u);
    g.stroke();
    g.beginPath();
    g.moveTo(px + sx * p.half * u, pz);
    g.lineTo(px + sx * (p.half + 2) * u, pz);
    g.lineTo(px + sx * (p.half + 3.2) * u, pz + sz * 1.2 * u);
    g.lineTo(px + sx * (p.half + 3.2) * u, pz + sz * 4 * u);
    g.stroke();
  }
  // Cruces en las esquinas de cada plancha.
  g.strokeStyle = cyan(0.22);
  const arm = 0.14 * u;
  for (let x = PLATE; x < W; x += PLATE) {
    for (let z = PLATE; z < D; z += PLATE) {
      strokeLine(g, x * u - arm, z * u, x * u + arm, z * u);
      strokeLine(g, x * u, z * u - arm, x * u, z * u + arm);
    }
  }
  return c;
};

export interface PillarRect {
  x: number;
  z: number;
  half: number;
}

export interface FloorTextures {
  map: Texture;
  emissiveMap: Texture;
  normalMap: Texture;
  ormMap: Texture;
}

export const makeFloorTextures = (quality: 'high' | 'low', anisotropy: number, pillars: readonly PillarRect[]): FloorTextures => {
  const big = quality === 'high';
  const nSize = big ? 1024 : 512;
  const [, hg] = makeCanvas(nSize, nSize, true);
  drawHeight(hg, nSize);

  const finish = (c: HTMLCanvasElement, srgb: boolean, tiled: boolean): Texture => {
    const t = new CanvasTexture(c);
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.anisotropy = anisotropy;
    if (tiled) {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(W / TILE, D / TILE);
      // Las V crecen hacia arriba: alinea la esquina superior con la albedo.
      t.offset.set(0, 1 - ((D / TILE) % 1));
    }
    return t;
  };
  return {
    map: finish(drawAlbedo(big ? 2048 : 1024, pillars), true, false),
    emissiveMap: finish(drawEmissive(big ? 1024 : 512, pillars), true, false),
    normalMap: finish(heightToNormal(hg, nSize, big ? 2.6 : 2), false, true),
    ormMap: finish(drawOrm(512), false, true),
  };
};
