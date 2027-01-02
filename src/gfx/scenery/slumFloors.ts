import { seeded, TAU } from '../../game/math';
import { strokeLine } from '../textures';
import type { Ctx } from '../textures';
import { FLOOR_TILE, cracks, dirty, fill, grain, gray, wrap } from './paint';
import type { Layer } from './paint';

/*
 * Suelos de Barrio Cero. Casi todos están mojados: cuanto más oscura sea su
 * rugosidad, más refleja (ver `Floor`).
 */

const CELLS = 8;

/** Manchas de agua: las mismas en color y en rugosidad. */
const wetPatches = (g: Ctx, s: number, seed: number, n: number, color: (k: number) => string): void => {
  wrap(g, s, () => {
    const rnd = seeded(seed);
    for (let i = 0; i < n; i++) {
      const [x, y, r] = [rnd() * s, rnd() * s, (0.06 + rnd() * 0.12) * s];
      const k = 0.5 + rnd() * 0.5;
      g.save();
      g.translate(x, y);
      g.rotate(rnd() * TAU);
      g.scale(1, 0.4 + rnd() * 0.5);
      const f = g.createRadialGradient(0, 0, r * 0.3, 0, 0, r);
      f.addColorStop(0, color(k));
      f.addColorStop(0.7, color(k * 0.8));
      f.addColorStop(1, color(0));
      g.fillStyle = f;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    }
  });
};

// ----------------------------------------------------------------- calle

/** Losas de la calle: filas a matajunta, con una canaleta cada seis metros. */
const eachSlab = (s: number, fn: (x: number, y: number, w: number, h: number, i: number) => void): void => {
  const u = s / FLOOR_TILE;
  let i = 0;
  for (let row = 0; row < 16; row++) {
    const y = row * 0.75;
    const shift = (row % 4) * 0.45;
    for (let c = 0; c < 8; c++) fn((((c * 1.5 + shift) % 12) + 0) * u, y * u, 1.5 * u, 0.75 * u, i++);
  }
};

const GUTTERS = [2.25, 8.25] as const;

export const street: Layer = {
  metal: 0.12,
  bump: 1.35,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, 'rgb(30,30,40)');
    const rnd = seeded(211);
    wrap(g, s, () => eachSlab(s, (x, y, w, h, i) => {
      const k = 0.82 + ((i * 37) % 23) / 60;
      g.fillStyle = `rgb(${66 * k},${65 * k},${80 * k})`;
      g.fillRect(x + u * 0.02, y + u * 0.02, w - u * 0.04, h - u * 0.04);
    }));
    // Parches de asfalto y cemento de mil obras.
    wrap(g, s, () => {
      const r2 = seeded(217);
      for (let i = 0; i < 6; i++) {
        const [x, y, w, h] = [r2() * s, r2() * s, u * (1 + r2() * 2), u * (0.7 + r2() * 1.2)];
        g.fillStyle = i % 2 ? 'rgba(38,37,46,.95)' : 'rgba(88,84,92,.55)';
        g.fillRect(x, y, w, h);
      }
    });
    // Canaletas de desagüe con su rejilla.
    for (const z of GUTTERS) {
      g.fillStyle = 'rgb(20,21,28)';
      g.fillRect(0, (z - 0.2) * u, s, 0.4 * u);
      g.fillStyle = 'rgb(92,98,116)';
      for (let i = 0; i < 96; i++) g.fillRect((i / 96) * s, (z - 0.16) * u, u * 0.06, 0.32 * u);
    }
    cracks(g, s, 223, 16, 'rgba(10,10,16,.75)', 0.03);
    grain(g, s, 227, 0.26);
    dirty(g, s, 229, 2.6, 0.62);
    wetPatches(g, s, 233, 9, (k) => `rgba(14,13,24,${0.55 * k})`);
    // Papeles y colillas.
    for (let i = 0; i < 60; i++) {
      g.fillStyle = ['rgba(214,206,190,.35)', 'rgba(190,60,80,.35)', 'rgba(80,160,190,.3)'][i % 3]!;
      g.save();
      g.translate(rnd() * s, rnd() * s);
      g.rotate(rnd() * TAU);
      g.fillRect(0, 0, u * (0.04 + rnd() * 0.1), u * (0.03 + rnd() * 0.06));
      g.restore();
    }
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    // Tubos bajo la rejilla.
    g.fillStyle = 'rgba(255,255,255,.34)';
    for (const z of GUTTERS) for (let i = 0; i < 96; i++) g.fillRect((i / 96) * s + u * 0.065, (z - 0.07) * u, u * 0.055, 0.14 * u);
  },
  height(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, gray(58));
    wrap(g, s, () => eachSlab(s, (x, y, w, h, i) => {
      for (const [m, c] of [[0.02, 112], [0.05, 132 + ((i * 29) % 18)]] as const) {
        g.fillStyle = gray(c);
        g.fillRect(x + u * m, y + u * m, w - u * m * 2, h - u * m * 2);
      }
    }));
    for (const z of GUTTERS) {
      g.fillStyle = gray(70);
      g.fillRect(0, (z - 0.2) * u, s, 0.4 * u);
      g.fillStyle = gray(150);
      for (let i = 0; i < 96; i++) g.fillRect((i / 96) * s, (z - 0.16) * u, u * 0.06, 0.32 * u);
    }
    cracks(g, s, 223, 16, gray(70), 0.04);
    grain(g, s, 227, 0.13);
  },
  rough(g, s) {
    fill(g, s, gray(116));
    dirty(g, s, 239, 2.7, 0.8, 'overlay');
    wetPatches(g, s, 233, 9, (k) => `rgba(18,18,18,${0.95 * k})`);
  },
};

// ----------------------------------------------------------------- andén

export const metro: Layer = {
  metal: 0.3,
  bump: 1.3,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    fill(g, s, 'rgb(24,29,40)');
    const rnd = seeded(241);
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const k = (0.9 + rnd() * 0.18) * ((x + y) % 4 === 0 ? 0.8 : 1);
        g.fillStyle = `rgb(${64 * k},${76 * k},${98 * k})`;
        g.fillRect(x * p + u * 0.025, y * p + u * 0.025, p - u * 0.05, p - u * 0.05);
        // Cada baldosa, partida en dos por una junta fina.
        g.fillStyle = 'rgba(18,24,36,.5)';
        if ((x + y) % 2) g.fillRect(x * p, (y + 0.5) * p - u * 0.012, p, u * 0.024);
        else g.fillRect((x + 0.5) * p - u * 0.012, y * p, u * 0.024, p);
      }
    }
    // Pisadas de un millón de viajeros.
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(8,10,18,${0.1 + rnd() * 0.16})`;
      g.lineWidth = u * (0.02 + rnd() * 0.05);
      const [x, y, l] = [rnd() * s, rnd() * s, u * (0.4 + rnd() * 1.4)];
      strokeLine(g, x, y, x + l, y + (rnd() - 0.5) * u * 0.3);
    }
    grain(g, s, 251, 0.16);
    dirty(g, s, 257, 2.1, 0.45);
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    // Guías empotradas: una línea larga y puntos en los cruces.
    g.fillStyle = 'rgba(255,255,255,.46)';
    for (let i = 0; i < CELLS; i++) if (i % 4 === 2) g.fillRect(0, i * p - u * 0.03, s, u * 0.06);
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (let y = 0; y < CELLS; y += 4) {
      for (let x = 0; x < CELLS; x += 2) {
        g.beginPath();
        g.arc((x + 0.5) * p, (y + 0.5) * p, u * 0.06, 0, TAU);
        g.fill();
      }
    }
  },
  height(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    fill(g, s, gray(60));
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        for (const [m, c] of [[0.02, 110], [0.05, 142]] as const) {
          g.fillStyle = gray(c);
          g.fillRect(x * p + u * m, y * p + u * m, p - u * m * 2, p - u * m * 2);
        }
        g.fillStyle = gray(96);
        if ((x + y) % 2) g.fillRect(x * p, (y + 0.5) * p - u * 0.015, p, u * 0.03);
        else g.fillRect((x + 0.5) * p - u * 0.015, y * p, u * 0.03, p);
      }
    }
  },
  rough(g, s) {
    const p = s / CELLS;
    fill(g, s, gray(140));
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        g.fillStyle = gray(66 + ((x * 31 + y * 17) % 34));
        g.fillRect(x * p + 1, y * p + 1, p - 2, p - 2);
      }
    }
    dirty(g, s, 263, 2.6, 0.7, 'overlay');
    wetPatches(g, s, 269, 6, (k) => `rgba(22,22,22,${0.85 * k})`);
  },
};

// ------------------------------------------------------------------ club

/** Triángulos de un mosaico 7 × 8: sirve para el mármol del club y para la cima. */
const eachTriangle = (s: number, cols: number, rows: number, fn: (pts: readonly (readonly [number, number])[], i: number) => void): void => {
  const w = s / cols;
  const h = s / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = (c + off) * w;
      const y = r * h;
      // La copia que se sale por un lado es la misma que entra por el otro.
      const id = (r * cols + ((c + cols) % cols)) * 2;
      fn([[x, y], [x + w, y], [x + w / 2, y + h]], id);
      fn([[x + w / 2, y + h], [x + w * 1.5, y + h], [x + w, y]], id + 1);
    }
  }
};

const trace = (g: Ctx, pts: readonly (readonly [number, number])[]): void => {
  g.beginPath();
  pts.forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
};

const hash = (n: number): number => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

export const lounge: Layer = {
  metal: 0.35,
  bump: 0.7,
  paint(g, s) {
    fill(g, s, 'rgb(30,25,46)');
    eachTriangle(s, 7, 8, (pts, i) => {
      const k = 0.7 + hash(i) * 0.75;
      g.fillStyle = `rgb(${40 * k},${33 * k},${62 * k})`;
      trace(g, pts);
      g.fill();
      g.strokeStyle = 'rgba(8,5,16,.9)';
      g.lineWidth = s * 0.0028;
      g.stroke();
    });
    // Chispas del terrazo.
    const rnd = seeded(271);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['rgba(255,120,210,.5)', 'rgba(120,220,255,.5)', 'rgba(220,210,255,.4)'][i % 3]!;
      const r = s * (0.0006 + rnd() * 0.0014);
      g.fillRect(rnd() * s, rnd() * s, r, r);
    }
    dirty(g, s, 277, 1.8, 0.35);
  },
  light(g, s) {
    g.strokeStyle = 'rgba(255,255,255,.42)';
    g.lineWidth = s * 0.0034;
    eachTriangle(s, 7, 8, (pts, i) => {
      if (hash(i + 7) > 0.2) return;
      trace(g, pts);
      g.stroke();
    });
  },
  height(g, s) {
    fill(g, s, gray(128));
    g.strokeStyle = gray(84);
    g.lineWidth = s * 0.004;
    eachTriangle(s, 7, 8, (pts) => {
      trace(g, pts);
      g.stroke();
    });
  },
  rough(g, s) {
    fill(g, s, gray(44));
    dirty(g, s, 281, 2, 0.5, 'overlay');
  },
};

/** Pista de baile: un panel de luz por celda. El color y el ritmo los pone el shader. */
export const dance: Layer = {
  metal: 0.1,
  bump: 0.9,
  paint(g, s) {
    const p = s / CELLS;
    fill(g, s, 'rgb(20,18,30)');
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        g.fillStyle = 'rgb(46,43,64)';
        g.fillRect(x * p + p * 0.05, y * p + p * 0.05, p * 0.9, p * 0.9);
        g.fillStyle = 'rgba(160,156,190,.25)';
        g.fillRect(x * p + p * 0.1, y * p + p * 0.1, p * 0.8, p * 0.12);
      }
    }
    dirty(g, s, 283, 1.7, 0.3);
  },
  light(g, s) {
    const p = s / CELLS;
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        const [cx, cy] = [(x + 0.5) * p, (y + 0.5) * p];
        const f = g.createRadialGradient(cx, cy, p * 0.05, cx, cy, p * 0.62);
        f.addColorStop(0, 'rgba(255,255,255,.62)');
        f.addColorStop(1, 'rgba(255,255,255,.3)');
        g.fillStyle = f;
        g.fillRect(x * p + p * 0.07, y * p + p * 0.07, p * 0.86, p * 0.86);
      }
    }
  },
  height(g, s) {
    const p = s / CELLS;
    fill(g, s, gray(70));
    for (let y = 0; y < CELLS; y++) {
      for (let x = 0; x < CELLS; x++) {
        for (const [m, c] of [[0.04, 110], [0.07, 140]] as const) {
          g.fillStyle = gray(c);
          g.fillRect(x * p + p * m, y * p + p * m, p * (1 - m * 2), p * (1 - m * 2));
        }
      }
    }
  },
  rough(g, s) {
    fill(g, s, gray(54));
    dirty(g, s, 293, 1.9, 0.4, 'overlay');
  },
};

// --------------------------------------------------------------- azotea

export const tar: Layer = {
  metal: 0.06,
  bump: 1.25,
  paint(g, s) {
    const u = s / FLOOR_TILE;
    fill(g, s, 'rgb(54,50,62)');
    // Tela asfáltica a tiras de metro y medio, con solapes desiguales.
    const rnd = seeded(307);
    const p = s / CELLS;
    for (let i = 0; i < CELLS; i++) {
      const k = 0.86 + rnd() * 0.3;
      g.fillStyle = `rgb(${60 * k},${55 * k},${68 * k})`;
      g.fillRect(i * p, 0, p, s);
      g.fillStyle = 'rgba(16,14,22,.8)';
      g.fillRect(i * p - u * 0.03, 0, u * 0.06, s);
      for (const y of [rnd(), rnd()]) {
        g.fillStyle = 'rgba(16,14,22,.6)';
        g.fillRect(i * p, y * s, p, u * 0.05);
      }
    }
    wrap(g, s, () => {
      const r2 = seeded(311);
      for (let i = 0; i < 7; i++) {
        // Remiendos brillantes de alquitrán y pintura vieja.
        g.fillStyle = i % 3 ? 'rgba(24,21,32,.9)' : 'rgba(112,58,70,.35)';
        g.save();
        g.translate(r2() * s, r2() * s);
        g.rotate((r2() - 0.5) * 0.5);
        g.fillRect(0, 0, u * (0.7 + r2() * 1.5), u * (0.5 + r2()));
        g.restore();
      }
    });
    grain(g, s, 313, 0.34);
    dirty(g, s, 317, 2.5, 0.6);
    wetPatches(g, s, 331, 10, (k) => `rgba(12,11,20,${0.6 * k})`);
  },
  light(g, s) {
    const u = s / FLOOR_TILE;
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (const [x, y] of [[3, 3], [9, 3], [3, 9], [9, 9]] as const) {
      g.fillRect((x - 0.22) * u, (y - 0.03) * u, 0.44 * u, 0.06 * u);
      g.fillRect((x - 0.03) * u, (y - 0.22) * u, 0.06 * u, 0.44 * u);
    }
  },
  height(g, s) {
    const u = s / FLOOR_TILE;
    const p = s / CELLS;
    fill(g, s, gray(128));
    for (let i = 0; i < CELLS; i++) {
      for (const [w, c] of [[0.12, 148], [0.05, 82]] as const) {
        g.fillStyle = gray(c);
        g.fillRect(i * p - u * w * 0.5, 0, u * w, s);
      }
    }
    grain(g, s, 313, 0.26);
  },
  rough(g, s) {
    fill(g, s, gray(150));
    dirty(g, s, 337, 2.8, 0.8, 'overlay');
    wetPatches(g, s, 331, 10, (k) => `rgba(14,14,14,${0.96 * k})`);
  },
};

// ------------------------------------------------------------------ cima

/** Piedra negra pulida con la hoja de cáñamo grabada, y alguna hoja encendida. */
export const throne: Layer = {
  metal: 0.45,
  bump: 1.1,
  paint(g, s) {
    fill(g, s, 'rgb(26,20,28)');
    const mid = (pts: readonly (readonly [number, number])[]): readonly [number, number] => [
      (pts[0]![0] + pts[1]![0] + pts[2]![0]) / 3, (pts[0]![1] + pts[1]![1] + pts[2]![1]) / 3,
    ];
    eachTriangle(s, 7, 8, (pts, i) => {
      const k = 0.78 + hash(i * 3) * 0.5;
      g.fillStyle = `rgb(${52 * k},${40 * k},${50 * k})`;
      trace(g, pts);
      g.fill();
      const c = mid(pts);
      g.strokeStyle = 'rgba(206,160,110,.3)';
      g.lineWidth = s * 0.0026;
      trace(g, pts);
      g.stroke();
      for (const q of pts) strokeLine(g, c[0], c[1], q[0], q[1]);
    });
    dirty(g, s, 347, 2, 0.45);
  },
  light(g, s) {
    eachTriangle(s, 7, 8, (pts, i) => {
      if (hash(i * 5 + 2) > 0.11) return;
      const c = [(pts[0]![0] + pts[1]![0] + pts[2]![0]) / 3, (pts[0]![1] + pts[1]![1] + pts[2]![1]) / 3] as const;
      g.strokeStyle = 'rgba(255,255,255,.55)';
      g.lineWidth = s * 0.004;
      trace(g, pts);
      g.stroke();
      for (const q of pts) strokeLine(g, c[0], c[1], q[0], q[1]);
    });
  },
  height(g, s) {
    fill(g, s, gray(140));
    g.strokeStyle = gray(70);
    g.lineWidth = s * 0.0044;
    eachTriangle(s, 7, 8, (pts) => {
      const c = [(pts[0]![0] + pts[1]![0] + pts[2]![0]) / 3, (pts[0]![1] + pts[1]![1] + pts[2]![1]) / 3] as const;
      trace(g, pts);
      g.stroke();
      for (const q of pts) strokeLine(g, c[0], c[1], q[0], q[1]);
    });
  },
  rough(g, s) {
    fill(g, s, gray(52));
    dirty(g, s, 349, 2.2, 0.6, 'overlay');
  },
};
