import { seeded, TAU } from '../../game/math';
import { strokeLine } from '../textures';
import type { Ctx } from '../textures';
import { FLOOR_TILE, dirty, fill, grain, gray, wrap } from './paint';
import type { Layer } from './paint';

/* Suelos de la estación orbital. */

/** Rectángulo de esquinas recortadas, el motivo de todos los paneles de a bordo. */
const chamfered = (g: Ctx, x: number, y: number, w: number, h: number, e: number): void => {
  g.beginPath();
  g.moveTo(x + e, y);
  g.lineTo(x + w - e, y);
  g.lineTo(x + w, y + e);
  g.lineTo(x + w, y + h - e);
  g.lineTo(x + w - e, y + h);
  g.lineTo(x + e, y + h);
  g.lineTo(x, y + h - e);
  g.lineTo(x, y + e);
  g.closePath();
};

// ----------------------------------------------------------------- casco

/** [x, y, ancho, alto, tipo] en celdas de 1,5 m: 0 lisa · 1 con trampilla · 2 rejilla · 3 color */
const PANELS = [
  [0, 0, 3, 2, 0], [3, 0, 2, 2, 1], [5, 0, 3, 3, 0],
  [0, 2, 2, 3, 0], [2, 2, 3, 3, 3], [5, 3, 2, 2, 2], [7, 3, 1, 2, 0],
  [0, 5, 3, 3, 1], [3, 5, 2, 1, 2], [3, 6, 2, 2, 0], [5, 5, 3, 3, 0],
] as const;
const UNITS = 8;

const eachPanel = (s: number, fn: (x: number, y: number, w: number, h: number, type: number, i: number) => void): void => {
  const u = s / UNITS;
  PANELS.forEach(([x, y, w, h, type], i) => fn(x * u, y * u, w * u, h * u, type, i));
};

export const hull: Layer = {
  metal: 0.42,
  bump: 1.5,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, 'rgb(34,39,48)');
    const rnd = seeded(61);
    eachPanel(s, (x, y, w, h, type) => {
      const k = 0.9 + rnd() * 0.18;
      const m = u * 0.045;
      g.fillStyle = type === 2 ? `rgb(${58 * k},${64 * k},${74 * k})` : `rgb(${122 * k},${130 * k},${142 * k})`;
      chamfered(g, x + m, y + m, w - m * 2, h - m * 2, u * 0.26);
      g.fill();
      if (type === 3) {
        // Banda de color de la flota.
        g.save();
        g.clip();
        g.fillStyle = 'rgba(206,104,44,.72)';
        g.fillRect(x, y + h * 0.62, w, h * 0.13);
        g.fillStyle = 'rgba(60,68,82,.8)';
        g.fillRect(x, y + h * 0.77, w, h * 0.05);
        g.restore();
      }
      if (type === 1) {
        g.strokeStyle = 'rgba(30,36,46,.75)';
        g.lineWidth = u * 0.05;
        chamfered(g, x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, u * 0.2);
        g.stroke();
        g.fillStyle = 'rgba(230,238,250,.14)';
        g.fill();
      }
    });
    // Cuadrícula sutil: una celda = una caja.
    g.strokeStyle = 'rgba(24,30,40,.16)';
    g.lineWidth = Math.max(1, u * 0.02);
    for (let i = 0; i < UNITS; i++) {
      strokeLine(g, (i * s) / UNITS, 0, (i * s) / UNITS, s);
      strokeLine(g, 0, (i * s) / UNITS, s, (i * s) / UNITS);
    }
    grain(g, s, 71, 0.16);
    dirty(g, s, 66, 2.1, 0.5);
    // Rozaduras de los patines de aterrizaje.
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(16,18,24,${0.08 + rnd() * 0.16})`;
      g.lineWidth = u * (0.03 + rnd() * 0.06);
      const [x, y, a, l] = [rnd() * s, rnd() * s, (rnd() - 0.5) * 0.7, u * (0.6 + rnd() * 1.8)];
      strokeLine(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    g.fillStyle = 'rgba(255,255,255,.62)';
    eachPanel(s, (x, y, w, h, type) => {
      if (type === 1) {
        for (const [a, b] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]] as const) g.fillRect(x + w * a - u * 0.05, y + h * b - u * 0.05, u * 0.1, u * 0.1);
      } else if (type === 3) g.fillRect(x + w * 0.3, y + h * 0.845, w * 0.4, u * 0.05);
    });
  },
  height(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, gray(40));
    eachPanel(s, (x, y, w, h, type) => {
      for (const [m, c] of [[0.045, 92], [0.09, 128], [0.14, 146]] as const) {
        g.fillStyle = gray(c);
        chamfered(g, x + u * m, y + u * m, w - u * m * 2, h - u * m * 2, u * 0.26);
        g.fill();
      }
      if (type === 1) {
        for (const [k, c] of [[0.09, 104], [0.04, 60]] as const) {
          g.strokeStyle = gray(c);
          g.lineWidth = u * k;
          chamfered(g, x + w * 0.24, y + h * 0.24, w * 0.52, h * 0.52, u * 0.2);
          g.stroke();
        }
      } else if (type === 2) {
        g.fillStyle = gray(52);
        const n = Math.round(h / u / 0.17);
        for (let i = 1; i < n - 1; i++) g.fillRect(x + u * 0.3, y + (i / n) * h, w - u * 0.6, (h / n) * 0.5);
      }
      g.fillStyle = gray(84);
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        g.beginPath();
        g.arc(x + (a > 0 ? u * 0.42 : w - u * 0.42), y + (b > 0 ? u * 0.42 : h - u * 0.42), u * 0.05, 0, TAU);
        g.fill();
      }
    });
  },
  rough(g, s) {
    fill(g, s, gray(190));
    eachPanel(s, (x, y, w, h, type, i) => {
      g.fillStyle = gray(type === 2 ? 170 : 104 + ((i * 37) % 40));
      g.fillRect(x, y, w, h);
    });
    dirty(g, s, 69, 2.6, 0.55, 'overlay');
  },
};

// ------------------------------------------------------------ fotovoltaico

const CELLS = 8;

export const cell: Layer = {
  metal: 0.5,
  bump: 0.8,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    fill(g, s, 'rgb(104,112,126)');
    const rnd = seeded(83);
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const k = 0.82 + rnd() * 0.36;
        const f = g.createLinearGradient(x * p, y * p, (x + 1) * p, (y + 1) * p);
        f.addColorStop(0, `rgb(${24 * k},${44 * k},${92 * k})`);
        f.addColorStop(0.5, `rgb(${30 * k},${58 * k},${118 * k})`);
        f.addColorStop(1, `rgb(${20 * k},${36 * k},${80 * k})`);
        g.fillStyle = f;
        const m = p * 0.035;
        chamfered(g, x * p + m, y * p + m, p - m * 2, p - m * 2, p * 0.1);
        g.fill();
        // Dedos finos y dos barras colectoras.
        g.strokeStyle = 'rgba(150,176,214,.16)';
        g.lineWidth = Math.max(1, u * 0.012);
        for (let i = 1; i < 12; i++) strokeLine(g, x * p + m, y * p + (i / 12) * p, (x + 1) * p - m, y * p + (i / 12) * p);
        g.strokeStyle = 'rgba(190,208,232,.42)';
        g.lineWidth = u * 0.035;
        for (const k2 of [0.33, 0.67]) strokeLine(g, (x + k2) * p, y * p + m, (x + k2) * p, (y + 1) * p - m);
      }
    }
    // Cada cuatro celdas, un pasillo técnico.
    g.fillStyle = 'rgb(92,98,110)';
    for (let i = 0; i < CELLS; i += 4) {
      g.fillRect(i * p - u * 0.12, 0, u * 0.24, s);
      g.fillRect(0, i * p - u * 0.12, s, u * 0.24);
      g.fillRect(s - u * 0.12, 0, u * 0.12, s);
      g.fillRect(0, s - u * 0.12, s, u * 0.12);
    }
    dirty(g, s, 88, 1.9, 0.4);
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    g.fillStyle = 'rgba(255,255,255,.5)';
    for (let y = 0; y <= CELLS; y += 4) {
      for (let x = 0; x <= CELLS; x += 4) {
        const a = u * 0.09;
        g.fillRect(x * p - a * 3, y * p - a * 0.35, a * 6, a * 0.7);
        g.fillRect(x * p - a * 0.35, y * p - a * 3, a * 0.7, a * 6);
      }
    }
  },
  height(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    fill(g, s, gray(150));
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        g.fillStyle = gray(112);
        chamfered(g, x * p + p * 0.03, y * p + p * 0.03, p * 0.94, p * 0.94, p * 0.1);
        g.fill();
        g.fillStyle = gray(120);
        chamfered(g, x * p + p * 0.05, y * p + p * 0.05, p * 0.9, p * 0.9, p * 0.1);
        g.fill();
      }
    }
    g.fillStyle = gray(170);
    for (let i = 0; i <= CELLS; i += 4) {
      g.fillRect(i * p - u * 0.12, 0, u * 0.24, s);
      g.fillRect(0, i * p - u * 0.12, s, u * 0.24);
    }
  },
  rough(g, s) {
    fill(g, s, gray(66));
    dirty(g, s, 90, 2.2, 0.5, 'overlay');
    const u = s / FLOOR_TILE;
    g.fillStyle = gray(150);
    for (let i = 0; i <= CELLS; i += 4) {
      g.fillRect((i * s) / CELLS - u * 0.12, 0, u * 0.24, s);
      g.fillRect(0, (i * s) / CELLS - u * 0.12, s, u * 0.24);
    }
  },
};

// ------------------------------------------------------------ laboratorio

const TILES = 8;

export const cryo: Layer = {
  metal: 0.1,
  bump: 1.2,
  paint(g, s) {
    const p = s / TILES;
    const rnd = seeded(101);
    for (let y = 0; y < TILES; y++) {
      for (let x = 0; x < TILES; x++) {
        const dark = (x % 4 === 0) !== (y % 4 === 0);
        const k = (dark ? 0.66 : 1) * (0.92 + rnd() * 0.14);
        g.fillStyle = `rgb(${112 * k},${136 * k},${150 * k})`;
        g.fillRect(x * p, y * p, p + 1, p + 1);
      }
    }
    g.strokeStyle = 'rgba(18,34,46,.62)';
    g.lineWidth = s * 0.0038;
    for (let i = 0; i <= TILES; i++) {
      strokeLine(g, i * p, 0, i * p, s);
      strokeLine(g, 0, i * p, s, i * p);
    }
    // Escarcha: penachos blancos que crecen desde las juntas.
    wrap(g, s, () => {
      const r2 = seeded(107);
      for (let i = 0; i < 26; i++) {
        const [x, y, r] = [Math.round(r2() * TILES) * p, r2() * s, p * (0.3 + r2() * 0.6)];
        const f = g.createRadialGradient(x, y, 0, x, y, r);
        f.addColorStop(0, 'rgba(226,246,255,.42)');
        f.addColorStop(0.5, 'rgba(214,240,252,.16)');
        f.addColorStop(1, 'rgba(214,240,252,0)');
        g.fillStyle = f;
        g.fillRect(x - r, y - r, r * 2, r * 2);
        g.strokeStyle = 'rgba(236,250,255,.3)';
        g.lineWidth = Math.max(1, s * 0.0012);
        for (let j = 0; j < 9; j++) {
          const a = r2() * TAU;
          const l = r * (0.35 + r2() * 0.55);
          strokeLine(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
        }
      }
    });
    grain(g, s, 103, 0.18);
    dirty(g, s, 109, 1.9, 0.36);
  },
  light(g, s) {
    const p = s / TILES;
    g.fillStyle = 'rgba(255,255,255,.5)';
    // Líneas guía empotradas, a trazos.
    for (let i = 0; i < TILES; i++) {
      if (i % 4 === 0) continue;
      g.fillRect((i + 0.2) * p, p * 0.47, p * 0.6, p * 0.06);
      g.fillRect(p * 0.47, (i + 0.2) * p, p * 0.06, p * 0.6);
    }
  },
  height(g, s) {
    const p = s / TILES;
    fill(g, s, gray(142));
    for (const [w, c] of [[0.013, 112], [0.007, 62]] as const) {
      g.strokeStyle = gray(c);
      g.lineWidth = s * w;
      for (let i = 0; i <= TILES; i++) {
        strokeLine(g, i * p, 0, i * p, s);
        strokeLine(g, 0, i * p, s, i * p);
      }
    }
    grain(g, s, 103, 0.12);
  },
  rough(g, s) {
    fill(g, s, gray(74));
    dirty(g, s, 112, 2.8, 0.75, 'overlay');
  },
};

// --------------------------------------------------------------- reactor

const OCT = 4;

/** Octógonos grandes con un rombo entre cada cuatro. */
const eachOctagon = (g: Ctx, s: number, fn: (path: (k: number) => void, x: number, y: number, p: number) => void): void => {
  const p = s / OCT;
  for (let y = 0; y < OCT; y++) {
    for (let x = 0; x < OCT; x++) {
      const [cx, cy] = [(x + 0.5) * p, (y + 0.5) * p];
      fn((k) => {
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) / 8) * TAU;
          g.lineTo(cx + Math.cos(a) * p * 0.54 * k, cy + Math.sin(a) * p * 0.54 * k);
        }
        g.closePath();
      }, x, y, p);
    }
  }
};

export const core: Layer = {
  metal: 0.7,
  bump: 1.6,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, 'rgb(40,38,54)');
    const rnd = seeded(131);
    eachOctagon(g, s, (path, x, y, p) => {
      const k = 0.86 + rnd() * 0.24;
      g.fillStyle = `rgb(${82 * k},${80 * k},${104 * k})`;
      path(0.965);
      g.fill();
      if ((x + y) % 2 === 0) {
        // Rejilla de ventilación.
        g.fillStyle = 'rgba(8,7,14,.55)';
        path(0.56);
        g.fill();
      } else {
        g.strokeStyle = 'rgba(178,174,214,.2)';
        g.lineWidth = u * 0.05;
        path(0.62);
        g.stroke();
        strokeLine(g, (x + 0.5) * p, (y + 0.06) * p, (x + 0.5) * p, (y + 0.2) * p);
      }
    });
    g.strokeStyle = 'rgba(150,146,196,.08)';
    g.lineWidth = Math.max(1, u * 0.02);
    for (let i = 0; i < 8; i++) {
      strokeLine(g, (i * s) / 8, 0, (i * s) / 8, s);
      strokeLine(g, 0, (i * s) / 8, s, (i * s) / 8);
    }
    grain(g, s, 137, 0.2);
    dirty(g, s, 139, 2.3, 0.55);
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / OCT;
    // Venas de energía entre octógonos.
    g.strokeStyle = 'rgba(255,255,255,.4)';
    g.lineWidth = u * 0.05;
    for (let y = 0; y <= OCT; y++) {
      for (let x = 0; x <= OCT; x++) {
        const d = p * 0.13;
        g.beginPath();
        g.moveTo(x * p, y * p - d);
        g.lineTo(x * p + d, y * p);
        g.lineTo(x * p, y * p + d);
        g.lineTo(x * p - d, y * p);
        g.closePath();
        g.stroke();
      }
    }
    g.fillStyle = 'rgba(255,255,255,.26)';
    eachOctagon(g, s, (_path, x, y, q) => {
      if ((x + y) % 2 !== 0) return;
      for (let i = -1; i <= 1; i++) g.fillRect((x + 0.5) * q - q * 0.16, (y + 0.5 + i * 0.11) * q - u * 0.025, q * 0.32, u * 0.05);
    });
  },
  height(g, s) {
    fill(g, s, gray(44));
    eachOctagon(g, s, (path, x, y, p) => {
      for (const [k, c] of [[0.985, 88], [0.955, 126], [0.93, 146]] as const) {
        g.fillStyle = gray(c);
        path(k);
        g.fill();
      }
      if ((x + y) % 2 !== 0) return;
      g.fillStyle = gray(110);
      path(0.58);
      g.fill();
      g.save();
      path(0.55);
      g.clip();
      g.fillStyle = gray(36);
      const n = 9;
      for (let i = 0; i < n; i++) g.fillRect(x * p, (y + 0.22 + (i / n) * 0.56) * p, p, (p * 0.56) / n / 1.9);
      g.restore();
    });
  },
  rough(g, s) {
    fill(g, s, gray(150));
    const rnd = seeded(149);
    eachOctagon(g, s, (path) => {
      g.fillStyle = gray(92 + rnd() * 40);
      path(0.95);
      g.fill();
    });
    dirty(g, s, 151, 2.4, 0.55, 'overlay');
  },
};
