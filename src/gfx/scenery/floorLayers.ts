import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { clamp, seeded, TAU } from '../../game/math';
import { fbm, grimeCanvas, makeCanvas, strokeLine } from '../textures';
import type { Ctx } from '../textures';

/** Acabados de suelo. Cada nivel elige los suyos: uno por capa de textura. */
export const enum Finish {
  /** Planchas de acero atornilladas. */
  Plate = 0,
  Asphalt = 1,
  /** Baldosas de acera. */
  Paving = 2,
  Concrete = 3,
  /** Hexágonos de cerámica y césped sintético. */
  Hex = 4,
}

/** Metros que cubre una repetición. */
export const FLOOR_TILE = 12;

interface Layer {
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

const gray = (v: number): string => `rgb(${v},${v},${v})`;

const fill = (g: Ctx, s: number, color: string): void => {
  g.fillStyle = color;
  g.fillRect(0, 0, s, s);
};

/** Ensucia con manchas enlosables. */
const dirty = (g: Ctx, s: number, seed: number, contrast: number, alpha: number, mode: GlobalCompositeOperation = 'multiply'): void => {
  g.globalCompositeOperation = mode;
  g.globalAlpha = alpha;
  g.drawImage(grimeCanvas(seed, contrast), 0, 0, s, s);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
};

/** Grano fino que se repite cada cuarto de textura. */
const grain = (g: Ctx, s: number, seed: number, alpha: number): void => {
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
const wrap = (g: Ctx, s: number, fn: () => void): void => {
  for (const dx of [-s, 0, s]) {
    for (const dy of [-s, 0, s]) {
      g.save();
      g.translate(dx, dy);
      fn();
      g.restore();
    }
  }
};

const cracks = (g: Ctx, s: number, seed: number, n: number, color: string, width: number): void => {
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

// --------------------------------------------------------------- planchas

const PLATES = 4;
/** 0 lisa · 1 partida · 2 cuatro subplacas · 3 rejilla · 4 antideslizante */
const PLATE_TYPES = [
  [0, 1, 4, 3],
  [2, 0, 1, 0],
  [0, 3, 0, 4],
  [1, 0, 2, 0],
] as const;

const eachPlate = (s: number, fn: (x: number, y: number, p: number, type: number, ix: number, iy: number) => void): void => {
  const p = s / PLATES;
  for (let iy = 0; iy < PLATES; iy++) for (let ix = 0; ix < PLATES; ix++) fn(ix * p, iy * p, p, PLATE_TYPES[iy]![ix]!, ix, iy);
};

const bolts = (g: Ctx, x: number, y: number, p: number, r: number): void => {
  const m = p * 0.085;
  for (const [bx, by] of [[x + m, y + m], [x + p - m, y + m], [x + m, y + p - m], [x + p - m, y + p - m]] as const) {
    g.beginPath();
    g.arc(bx, by, r, 0, TAU);
    g.fill();
  }
};

const plate: Layer = {
  metal: 0.76,
  bump: 1.7,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    const rnd = seeded(41);
    eachPlate(s, (x, y, p, type) => {
      const k = (type === 3 ? 0.72 : type === 4 ? 0.9 : 1) * (0.88 + rnd() * 0.22);
      g.fillStyle = `rgb(${88 * k},${99 * k},${118 * k})`;
      g.fillRect(x, y, p + 1, p + 1);
      if (type === 3) {
        g.fillStyle = 'rgba(6,9,14,.62)';
        const m = p * 0.17;
        g.fillRect(x + m, y + m, p - 2 * m, p - 2 * m);
      }
      g.fillStyle = 'rgba(210,225,245,.22)';
      bolts(g, x, y, p, u * 0.05);
    });
    // Cuadrícula sutil: una celda = una caja; ayuda a calcular radios a ojo.
    g.strokeStyle = 'rgba(160,190,225,.09)';
    g.lineWidth = Math.max(1, u * 0.02);
    for (let i = 0; i < 8; i++) {
      strokeLine(g, (i * s) / 8, 0, (i * s) / 8, s);
      strokeLine(g, 0, (i * s) / 8, s, (i * s) / 8);
    }
    g.strokeStyle = 'rgba(4,6,10,.8)';
    g.lineWidth = u * 0.055;
    for (let i = 0; i <= PLATES; i++) {
      strokeLine(g, (i * s) / PLATES, 0, (i * s) / PLATES, s);
      strokeLine(g, 0, (i * s) / PLATES, s, (i * s) / PLATES);
    }
    dirty(g, s, 9, 2.4, 0.6);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = `rgba(${rnd() < 0.5 ? '200,215,235' : '6,8,12'},${0.05 + rnd() * 0.12})`;
      g.lineWidth = u * (0.012 + rnd() * 0.03);
      const [x, y, a, l] = [rnd() * s, rnd() * s, rnd() * TAU, u * (0.4 + rnd() * 1.6)];
      strokeLine(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    g.strokeStyle = 'rgba(255,255,255,.3)';
    g.lineWidth = Math.max(1, u * 0.045);
    const arm = 0.14 * u;
    for (let y = 0; y <= PLATES; y++) {
      for (let x = 0; x <= PLATES; x++) {
        const [px, py] = [(x * s) / PLATES, (y * s) / PLATES];
        strokeLine(g, px - arm, py, px + arm, py);
        strokeLine(g, px, py - arm, px, py + arm);
      }
    }
  },
  height(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, gray(140));
    const groove = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
      for (const [k, c] of [[2.2, 124], [1.5, 94], [0.8, 44]] as const) {
        g.strokeStyle = gray(c);
        g.lineWidth = w * u * k;
        strokeLine(g, x0, y0, x1, y1);
      }
    };
    eachPlate(s, (x, y, p, type, ix, iy) => {
      if (type === 1) {
        if ((ix + iy) & 1) groove(x + p / 2, y, x + p / 2, y + p, 0.035);
        else groove(x, y + p / 2, x + p, y + p / 2, 0.035);
      } else if (type === 2) {
        groove(x + p / 2, y, x + p / 2, y + p, 0.035);
        groove(x, y + p / 2, x + p, y + p / 2, 0.035);
      } else if (type === 3) {
        const m = p * 0.17;
        g.fillStyle = gray(106);
        g.fillRect(x + m, y + m, p - 2 * m, p - 2 * m);
        g.fillStyle = gray(30);
        const n = 9;
        const step = (p - 2 * m) / n;
        for (let i = 0; i < n; i++) g.fillRect(x + m + p * 0.02, y + m + step * (i + 0.24), p - 2 * m - p * 0.04, step * 0.52);
      } else if (type === 4) {
        const n = 11;
        const step = p / n;
        g.strokeStyle = gray(196);
        g.lineWidth = u * 0.045;
        g.lineCap = 'round';
        for (let r = 1; r < n; r++) {
          for (let c = 1; c < n; c++) {
            const [cx, cy, d] = [x + c * step, y + r * step, step * 0.26];
            if ((r + c) & 1) strokeLine(g, cx - d, cy - d, cx + d, cy + d);
            else strokeLine(g, cx + d, cy - d, cx - d, cy + d);
          }
        }
        g.lineCap = 'butt';
      }
      g.fillStyle = gray(68);
      bolts(g, x, y, p, u * 0.085);
      g.fillStyle = gray(192);
      bolts(g, x, y, p, u * 0.052);
    });
    for (let i = 0; i <= PLATES; i++) {
      groove((i * s) / PLATES, 0, (i * s) / PLATES, s, 0.06);
      groove(0, (i * s) / PLATES, s, (i * s) / PLATES, 0.06);
    }
  },
  rough(g, s) {
    const u = s / FLOOR_TILE;
    const rnd = seeded(77);
    eachPlate(s, (x, y, p, type) => {
      g.fillStyle = gray(type === 3 ? 175 : type === 4 ? 140 : 100 + rnd() * 34);
      g.fillRect(x, y, p, p);
    });
    // Arañazos pulidos: captan los destellos de las explosiones.
    for (let i = 0; i < 110; i++) {
      g.strokeStyle = gray(50 + rnd() * 40);
      g.globalAlpha = 0.35 + rnd() * 0.4;
      g.lineWidth = 0.6 + rnd() * 1.1;
      const [x, y, a, l] = [rnd() * s, rnd() * s, rnd() * TAU, u * (0.3 + rnd() * 1.3)];
      strokeLine(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    g.globalAlpha = 1;
    dirty(g, s, 5, 2.2, 0.5, 'overlay');
  },
};

// ---------------------------------------------------------------- asfalto

/** Charcos: donde el ruido baja, el suelo es un espejo. */
const puddles = (g: Ctx, s: number, color: string): void => {
  const n = 256;
  const f = fbm(n, 4, 4, 63);
  const [c, h] = makeCanvas(n, n);
  h.fillStyle = color;
  h.fillRect(0, 0, n, n);
  const img = h.getImageData(0, 0, n, n);
  for (let i = 0; i < n * n; i++) img.data[i * 4 + 3] = clamp((0.4 - f[i]!) * 14, 0, 1) * 255;
  h.putImageData(img, 0, 0);
  g.drawImage(c, 0, 0, s, s);
};

const asphalt: Layer = {
  metal: 0.04,
  bump: 0.9,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, 'rgb(66,69,82)');
    const rnd = seeded(5);
    // Parches de reparación.
    for (let i = 0; i < 7; i++) {
      const k = rnd() < 0.5 ? 50 : 78;
      g.fillStyle = `rgba(${k},${k + 2},${k + 12},.55)`;
      const w = u * (1 + rnd() * 2.4);
      const h = u * (0.8 + rnd() * 1.6);
      g.fillRect(rnd() * (s - w), rnd() * (s - h), w, h);
    }
    grain(g, s, 21, 0.5);
    cracks(g, s, 8, 12, 'rgba(12,12,18,.75)', 0.03);
    puddles(g, s, 'rgb(20,21,32)');
    dirty(g, s, 14, 2.2, 0.55);
  },
  height(g, s) {
    fill(g, s, gray(128));
    grain(g, s, 21, 0.55);
    cracks(g, s, 8, 12, gray(40), 0.045);
    puddles(g, s, gray(96));
  },
  rough(g, s) {
    fill(g, s, gray(208));
    dirty(g, s, 31, 2.4, 0.45, 'overlay');
    puddles(g, s, gray(16));
  },
};

// ---------------------------------------------------------------- baldosas

const PAVERS = 8;
const paving: Layer = {
  metal: 0.08,
  bump: 1.5,
  paint(g, s) {
    const p = s / PAVERS;
    const rnd = seeded(17);
    for (let y = 0; y < PAVERS; y++) {
      for (let x = 0; x < PAVERS; x++) {
        const band = x % 4 === 3 || y % 4 === 3;
        const k = (band ? 0.74 : 1) * (0.86 + rnd() * 0.24);
        g.fillStyle = `rgb(${112 * k},${116 * k},${134 * k})`;
        g.fillRect(x * p, y * p, p + 1, p + 1);
      }
    }
    g.strokeStyle = 'rgba(8,9,16,.7)';
    g.lineWidth = s * 0.0034;
    for (let i = 0; i <= PAVERS; i++) {
      strokeLine(g, i * p, 0, i * p, s);
      strokeLine(g, 0, i * p, s, i * p);
    }
    grain(g, s, 23, 0.24);
    dirty(g, s, 26, 2.2, 0.5);
  },
  light(g, s) {
    const p = s / PAVERS;
    g.fillStyle = 'rgba(255,255,255,.75)';
    const d = p * 0.075;
    for (let y = 3; y < PAVERS; y += 4) {
      for (let x = 3; x < PAVERS; x += 4) g.fillRect((x + 0.5) * p - d, (y + 0.5) * p - d, d * 2, d * 2);
    }
  },
  height(g, s) {
    const p = s / PAVERS;
    fill(g, s, gray(140));
    for (const [w, c] of [[0.014, 112], [0.009, 70], [0.004, 30]] as const) {
      g.strokeStyle = gray(c);
      g.lineWidth = s * w;
      for (let i = 0; i <= PAVERS; i++) {
        strokeLine(g, i * p, 0, i * p, s);
        strokeLine(g, 0, i * p, s, i * p);
      }
    }
    // Botones táctiles en la banda.
    g.fillStyle = gray(186);
    for (let y = 0; y < PAVERS; y++) {
      for (let x = 0; x < PAVERS; x++) {
        if (y % 4 !== 3 || x % 4 === 3) continue;
        for (let j = 1; j < 5; j++) for (let i = 1; i < 5; i++) {
          g.beginPath();
          g.arc((x + i / 5) * p, (y + j / 5) * p, p * 0.045, 0, TAU);
          g.fill();
        }
      }
    }
    grain(g, s, 23, 0.16);
  },
  rough(g, s) {
    fill(g, s, gray(150));
    dirty(g, s, 33, 2.6, 0.6, 'overlay');
  },
};

// ---------------------------------------------------------------- hormigón

const SLABS = 3;
const concrete: Layer = {
  metal: 0.05,
  bump: 1.3,
  paint(g, s) {
    const p = s / SLABS;
    const u = s / FLOOR_TILE;
    const rnd = seeded(29);
    for (let y = 0; y < SLABS; y++) {
      for (let x = 0; x < SLABS; x++) {
        const k = 0.88 + rnd() * 0.22;
        g.fillStyle = `rgb(${102 * k},${108 * k},${116 * k})`;
        g.fillRect(x * p, y * p, p + 1, p + 1);
      }
    }
    g.strokeStyle = 'rgba(150,170,195,.08)';
    g.lineWidth = Math.max(1, u * 0.02);
    for (let i = 0; i < 8; i++) {
      strokeLine(g, (i * s) / 8, 0, (i * s) / 8, s);
      strokeLine(g, 0, (i * s) / 8, s, (i * s) / 8);
    }
    g.strokeStyle = 'rgba(10,11,16,.85)';
    g.lineWidth = u * 0.07;
    for (let i = 0; i <= SLABS; i++) {
      strokeLine(g, i * p, 0, i * p, s);
      strokeLine(g, 0, i * p, s, i * p);
    }
    grain(g, s, 27, 0.34);
    cracks(g, s, 12, 8, 'rgba(16,17,22,.6)', 0.025);
    // Marcas de goma y manchas de aceite.
    wrap(g, s, () => {
      const r2 = seeded(52);
      for (let i = 0; i < 6; i++) {
        const [x, y, r] = [r2() * s, r2() * s, u * (0.5 + r2() * 0.9)];
        const f = g.createRadialGradient(x, y, 0, x, y, r);
        f.addColorStop(0, 'rgba(8,8,12,.5)');
        f.addColorStop(0.6, 'rgba(8,8,12,.22)');
        f.addColorStop(1, 'rgba(8,8,12,0)');
        g.fillStyle = f;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    dirty(g, s, 38, 2.3, 0.55);
  },
  height(g, s) {
    const p = s / SLABS;
    const u = s / FLOOR_TILE;
    fill(g, s, gray(140));
    for (const [w, c] of [[0.17, 118], [0.11, 74], [0.05, 30]] as const) {
      g.strokeStyle = gray(c);
      g.lineWidth = u * w;
      for (let i = 0; i <= SLABS; i++) {
        strokeLine(g, i * p, 0, i * p, s);
        strokeLine(g, 0, i * p, s, i * p);
      }
    }
    g.fillStyle = gray(66);
    for (let y = 0; y < SLABS; y++) {
      for (let x = 0; x < SLABS; x++) {
        for (const [a, b] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] as const) {
          g.beginPath();
          g.arc((x + a) * p, (y + b) * p, u * 0.07, 0, TAU);
          g.fill();
        }
      }
    }
    cracks(g, s, 12, 8, gray(60), 0.04);
    grain(g, s, 27, 0.2);
  },
  rough(g, s) {
    fill(g, s, gray(190));
    dirty(g, s, 44, 2.8, 0.6, 'overlay');
  },
};

// -------------------------------------------------------------- hexágonos

const HEX_COLS = 12;
const HEX_ROWS = 14;
const GRASS = 0.42;

type HexFn = (path: (scale: number) => void, value: number, width: number, cx: number, cy: number) => void;

const eachHex = (s: number, fn: HexFn, g: Ctx): void => {
  const w = s / HEX_COLS;
  const row = s / HEX_ROWS;
  const r = row / 1.5;
  const rnd = seeded(91);
  const value = Array.from({ length: HEX_COLS * HEX_ROWS }, () => rnd());
  // El césped crece a manchas: cada tesela mira a sus vecinas.
  const patch = (x: number, y: number): number => {
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += value[((y + dy + HEX_ROWS) % HEX_ROWS) * HEX_COLS + ((x + dx + HEX_COLS) % HEX_COLS)]!;
    return sum / 9;
  };
  for (let y = -1; y <= HEX_ROWS; y++) {
    for (let x = -1; x <= HEX_COLS; x++) {
      const cx = (x + ((y & 1) !== 0 ? 1 : 0.5)) * w;
      const cy = (y + 0.5) * row;
      const v = patch((x + HEX_COLS) % HEX_COLS, (y + HEX_ROWS) % HEX_ROWS);
      fn((k) => {
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + TAU / 12;
          g.lineTo(cx + Math.cos(a) * (w / Math.sqrt(3)) * k, cy + Math.sin(a) * r * k);
        }
        g.closePath();
      }, v, w, cx, cy);
    }
  }
};
const isGrass = (v: number): boolean => v < GRASS + 0.05;

const hex: Layer = {
  metal: 0.06,
  bump: 1.5,
  paint(g, s) {
    fill(g, s, 'rgb(26,34,36)');
    const rnd = seeded(12);
    eachHex(s, (path, v) => {
      const k = 0.88 + rnd() * 0.2;
      g.fillStyle = isGrass(v) ? `rgb(${50 * k},${112 * k},${70 * k})` : `rgb(${132 * k},${146 * k},${148 * k})`;
      path(0.94);
      g.fill();
    }, g);
    // Briznas de césped, un poco más claras o más oscuras que su tesela.
    g.lineWidth = Math.max(1, s / 760);
    eachHex(s, (_path, v, w, cx, cy) => {
      if (!isGrass(v)) return;
      for (let i = 0; i < 26; i++) {
        const a = rnd() * TAU;
        const d = Math.sqrt(rnd()) * w * 0.44;
        const [x, y] = [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
        g.strokeStyle = rnd() < 0.5 ? 'rgba(150,235,150,.4)' : 'rgba(10,40,24,.5)';
        strokeLine(g, x, y, x + (rnd() - 0.5) * w * 0.08, y - w * (0.05 + rnd() * 0.09));
      }
    }, g);
    grain(g, s, 47, 0.3);
    dirty(g, s, 53, 2, 0.42);
  },
  light(g, s) {
    g.lineWidth = s * 0.0042;
    eachHex(s, (path, v) => {
      if (!isGrass(v) || v < GRASS - 0.02) return;
      g.strokeStyle = 'rgba(255,255,255,.7)';
      path(0.97);
      g.stroke();
    }, g);
  },
  height(g, s) {
    fill(g, s, gray(46));
    eachHex(s, (path, v) => {
      for (const [k, c] of [[0.97, 92], [0.93, isGrass(v) ? 122 : 146]] as const) {
        g.fillStyle = gray(c);
        path(k);
        g.fill();
      }
    }, g);
    grain(g, s, 47, 0.22);
  },
  rough(g, s) {
    fill(g, s, gray(170));
    eachHex(s, (path, v) => {
      g.fillStyle = gray(isGrass(v) ? 236 : 92);
      path(0.94);
      g.fill();
    }, g);
    dirty(g, s, 58, 2.4, 0.4, 'overlay');
  },
};

// ----------------------------------------------------------------- montaje

const LAYERS: Record<Finish, Layer> = {
  [Finish.Plate]: plate, [Finish.Asphalt]: asphalt, [Finish.Paving]: paving, [Finish.Concrete]: concrete, [Finish.Hex]: hex,
};

export interface FloorLayers {
  /** Acabado de cada capa, en orden. */
  readonly finishes: readonly Finish[];
  /** rgb = color, a = máscara de luz. */
  readonly color: DataArrayTexture;
  /** rg = normal, b = rugosidad, a = metal. */
  readonly detail: DataArrayTexture;
}

const pixels = (size: number, draw: (g: Ctx, s: number) => void): Uint8ClampedArray => {
  const [, g] = makeCanvas(size, size, true);
  draw(g, size);
  return g.getImageData(0, 0, size, size).data;
};

const arrayTexture = (data: Uint8Array, size: number, depth: number, srgb: boolean, anisotropy: number): DataArrayTexture => {
  const t = new DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, depth);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
};

/** Pinta las capas de suelo de un nivel. Ocurre una sola vez, tras una pantalla de carga. */
export const makeFloorLayers = (finishes: readonly Finish[], high: boolean, anisotropy: number): FloorLayers => {
  const cs = high ? 1024 : 512;
  const ds = 512;
  const color = new Uint8Array(cs * cs * 4 * finishes.length);
  const detail = new Uint8Array(ds * ds * 4 * finishes.length);
  finishes.forEach((finish, l) => {
    const layer = LAYERS[finish];
    const albedo = pixels(cs, (g, s) => layer.paint(g, s));
    const { light } = layer;
    const lit = light ? pixels(cs, (g, s) => {
      fill(g, s, '#000');
      light(g, s);
    }) : null;
    const co = l * cs * cs * 4;
    color.set(albedo, co);
    for (let i = 0; i < cs * cs; i++) color[co + i * 4 + 3] = lit ? lit[i * 4]! : 0;

    const h = pixels(ds, (g, s) => layer.height(g, s));
    const r = pixels(ds, (g, s) => layer.rough(g, s));
    const d = l * ds * ds * 4;
    const m = ds - 1;
    for (let y = 0; y < ds; y++) {
      const up = ((y - 1) & m) * ds;
      const dn = ((y + 1) & m) * ds;
      for (let x = 0; x < ds; x++) {
        const i = y * ds + x;
        const nx = ((h[(y * ds + ((x - 1) & m)) * 4]! - h[(y * ds + ((x + 1) & m)) * 4]!) / 255) * layer.bump;
        const ny = ((h[(up + x) * 4]! - h[(dn + x) * 4]!) / 255) * layer.bump;
        const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
        detail[d + i * 4] = nx * k + 127.5;
        detail[d + i * 4 + 1] = ny * k + 127.5;
        detail[d + i * 4 + 2] = r[i * 4]!;
        detail[d + i * 4 + 3] = layer.metal * 255;
      }
    }
  });
  const depth = finishes.length;
  return { finishes, color: arrayTexture(color, cs, depth, true, anisotropy), detail: arrayTexture(detail, ds, depth, false, anisotropy) };
};
