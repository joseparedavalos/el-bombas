import { CELL, PAL } from '../../game/config';
import type { CitySector } from '../../game/level';
import { TAU } from '../../game/math';
import { bombGlyph, strokeLine } from '../textures';
import type { Atlas } from './atlas';
import type { Paint } from './Painter';

/* Pintura del suelo de la ciudad. */

const YELLOW = PAL.yellow;

export const cityGlyphs = (a: Atlas): void => {
  a.add('emblema', 400, 400, (g, s) => {
    const c = s / 2;
    g.lineWidth = s * 0.03;
    g.beginPath();
    g.arc(c, c, s * 0.46, 0, TAU);
    g.stroke();
    g.lineWidth = s * 0.012;
    g.beginPath();
    g.arc(c, c, s * 0.405, 0, TAU);
    g.stroke();
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * TAU;
      const r = i % 9 === 0 ? 0.33 : i % 3 === 0 ? 0.365 : 0.385;
      g.lineWidth = s * (i % 9 === 0 ? 0.03 : 0.012);
      strokeLine(g, c + Math.cos(t) * s * r, c + Math.sin(t) * s * r, c + Math.cos(t) * s * 0.405, c + Math.sin(t) * s * 0.405);
    }
    bombGlyph(g, c - s * 0.02, c + s * 0.02, s * 0.235);
  });
  a.add('tapa', 128, 128, (g, s) => {
    const c = s / 2;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(c, c, s * 0.44, 0, TAU);
    g.stroke();
    for (let i = -3; i <= 3; i++) {
      const w = Math.sqrt(Math.max(0, 0.36 ** 2 - (i * 0.1) ** 2)) * s;
      strokeLine(g, c - w, c + i * s * 0.1, c + w, c + i * s * 0.1);
    }
  });
  a.add('H', 256, 300, (g, w, h) => {
    g.fillRect(0, 0, w * 0.27, h);
    g.fillRect(w * 0.73, 0, w * 0.27, h);
    g.fillRect(w * 0.2, h * 0.385, w * 0.6, h * 0.23);
  });
  a.text('despacio', 320, 90, 'DESPACIO');
  a.text('no-saltar', 420, 56, 'PROHIBIDO SALTAR');
  a.text('caliente', 420, 56, 'METAL FUNDIDO');
  for (let i = 1; i <= 6; i++) a.text(`n${i}`, 150, 130, `0${i}`);
  for (const l of 'ABCDEF') a.text(l, 72, 84, l);
};

export const CITY_PAINT: Record<CitySector, Paint> = {
  plaza(p, s) {
    p.arc(0, 0, 4.35, 0.09, { color: PAL.cyan, alpha: 0.5, glow: 0.35 });
    p.put('emblema', 0, 0, 7.4, undefined, { color: YELLOW, alpha: 0.62 });
    for (let i = 0; i < 4; i++) p.arc(0, 0, 9.4, 0.16, { alpha: 0.4 }, i * (TAU / 4) + 0.5, (i + 1) * (TAU / 4) - 0.5);
    p.put('nombre-plaza', s.x, 6.3, 8.6, undefined, { alpha: 0.75 });
  },
  neon(p, s) {
    const [n, m] = [-3, 4.5];
    const dir = { color: YELLOW, alpha: 0.7 };
    for (const z of [n + 0.24, m - 0.3]) p.rect(s.x0 + 0.4, z, s.x1 - 0.4, z + 0.1, dir);
    p.dashes(s.x0 + 1.2, 0.75, s.x1 - 0.6, 0.75, 0.14, 1.5, 1.35, { alpha: 0.75 });
    for (const x of [30.75, 49.5]) {
      for (let z = n + 0.62; z < m - 0.5; z += 0.95) p.rect(x - 1.7, z, x + 1.7, z + 0.48, { alpha: 0.78 });
    }
    p.put('despacio', 39.6, 2.75, 3.9, 1.5, { alpha: 0.6 });
    p.put('flecha', 43.6, 2.7, 1.4, 2, { turn: Math.PI / 2, alpha: 0.6 });
    p.put('flecha', 41.4, -1.15, 1.4, 2, { turn: -Math.PI / 2, alpha: 0.6 });
    for (const [x, z] of [[35.4, -1.3], [46.2, 1.9], [26.1, 2.9]] as const) p.put('tapa', x, z, 1.15, undefined, { color: 0x9aa4b4, alpha: 0.55 });
    p.put('nombre-neon', s.x + 6.4, 6.05, 10.4, undefined, { color: 0xff8be6, alpha: 0.85, glow: 0.35 });
  },
  helipuerto(p, s) {
    const [x, z] = [22.5, -31];
    p.arc(x, z, 6.4, 0.34, { color: YELLOW, alpha: 0.85 });
    p.arc(x, z, 5.7, 0.1, { alpha: 0.6 });
    for (let i = 0; i < 12; i++) p.arc(x, z, 7.05, 0.42, { color: 0x9fd2ff, alpha: 0.7, glow: 0.7 }, (i / 12) * TAU - 0.035, (i / 12) * TAU + 0.035);
    p.put('H', x, z, 4.1, undefined, { alpha: 0.85 });
    // Plaza de la nave.
    p.corners(30.4, -40.4, 40.6, -31.4, 1.8, 0.2, { color: YELLOW, alpha: 0.8 });
    p.stripes(32, -31.4, 39, -31.4, 0.42, { color: YELLOW, alpha: 0.65 });
    p.dashes(29.6, -30.4, 38.5, -26.6, 0.16, 0.9, 0.7, { color: YELLOW, alpha: 0.6 });
    p.put('no-saltar', 34.6, -24.6, 5.4, undefined, { color: 0xff6a5a, alpha: 0.8 });
    p.put('nombre-helipuerto', s.x - 3.4, -20.6, 10.5, undefined, { alpha: 0.75 });
  },
  fundicion(p, s) {
    p.put('nombre-fundicion', s.x, -30.4, 10.5, undefined, { color: 0xffb070, alpha: 0.75 });
    for (const x of [-18.7, -5.3]) p.put('aviso', x, -30.4, 1.7, undefined, { color: YELLOW, alpha: 0.7 });
    p.put('caliente', s.x, -28.6, 5.2, undefined, { color: YELLOW, alpha: 0.55 });
    p.stripes(s.x0 + 0.6, -40.1, s.x1 - 0.6, -40.1, 0.34, { color: YELLOW, alpha: 0.4 });
  },
  muelles(p, s, level) {
    p.dashes(s.x0 + 0.8, -4.5, s.x1 - 0.8, -4.5, 0.15, 1.4, 1.1, { alpha: 0.6 });
    let n = 0;
    for (const c of level.props) {
      if (c.kind !== 'contenedor') continue;
      const [w, d] = [(c.w * CELL) / 2 + 0.2, (c.d * CELL) / 2 + 0.2];
      p.frame(c.x - w, c.z - d, c.x + w, c.z + d, 0.11, { color: YELLOW, alpha: 0.7 });
      if (c.z + d < s.z1 - 2.5) {
        const [lx, lz] = [c.x - w + 0.45, c.z + d + 0.6];
        p.put('ABCDEF'[n % 6]!, lx, lz, 0.62, undefined, { color: YELLOW, alpha: 0.75 });
        p.put(`n${(n % 5) + 1}`, lx + 0.95, lz, 0.98, undefined, { color: YELLOW, alpha: 0.75 });
      }
      n++;
    }
    // Plazas vacías.
    for (const [x0, z0] of [[-31.6, 0.2], [-49, -1.4]] as const) {
      p.frame(x0, z0, x0 + 6.2, z0 + 3.1, 0.1, { alpha: 0.4 });
      p.dashes(x0 + 0.3, z0 + 0.3, x0 + 5.9, z0 + 2.8, 0.1, 0.5, 0.4, { alpha: 0.3 });
    }
    p.put('nombre-muelles', -33.4, 9.2, 11.5, undefined, { alpha: 0.75 });
  },
  jardin(p, s) {
    p.put('nombre-jardin', s.x, 38.9, 11.5, undefined, { color: 0xb6ffdc, alpha: 0.8, glow: 0.2 });
    for (const r of [9.4, 9.75]) p.arc(s.x, s.z, r, 0.07, { color: 0x7dffc4, alpha: 0.5, glow: 0.4 });
  },
};
