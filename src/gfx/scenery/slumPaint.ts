import { PAL, TRAIN } from '../../game/config';
import type { SlumSector } from '../../game/level';
import { TAU } from '../../game/math';
import { strokeLine } from '../textures';
import type { Atlas } from './atlas';
import { addKana } from './kana';
import type { Paint } from './Painter';

/* Pintura del suelo de Barrio Cero. */

const YELLOW = PAL.yellow;
const PINK = 0xff5aa8;
const CYAN = 0x6ff0ff;

export const slumGlyphs = (a: Atlas): void => {
  // Blasón del Shogun: tres hojas dentro de un anillo.
  a.add('blason', 420, 420, (g, s) => {
    const c = s / 2;
    g.lineWidth = s * 0.05;
    g.beginPath();
    g.arc(c, c, s * 0.46, 0, TAU);
    g.stroke();
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(c, c);
      g.rotate((i / 3) * TAU);
      g.beginPath();
      g.moveTo(0, -s * 0.02);
      g.bezierCurveTo(-s * 0.3, -s * 0.1, -s * 0.2, -s * 0.4, 0, -s * 0.39);
      g.bezierCurveTo(s * 0.2, -s * 0.4, s * 0.3, -s * 0.1, 0, -s * 0.02);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.lineWidth = s * 0.014;
      strokeLine(g, 0, -s * 0.06, 0, -s * 0.33);
      for (const e of [-1, 1]) for (const d of [0.12, 0.2, 0.28]) strokeLine(g, 0, -s * d, e * s * 0.1, -s * (d + 0.07));
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  });
  // Disco de vinilo con una bomba en la galleta.
  a.add('vinilo', 300, 300, (g, s) => {
    const c = s / 2;
    g.lineWidth = s * 0.012;
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.arc(c, c, s * (0.48 - i * 0.034), 0.3 * i, 0.3 * i + TAU * 0.86);
      g.stroke();
    }
    g.beginPath();
    g.arc(c, c, s * 0.18, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(c, c, s * 0.03, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  });
  a.add('rayo', 200, 200, (g, s) => {
    g.beginPath();
    for (const [x, y] of [[0.6, 0.04], [0.2, 0.56], [0.46, 0.56], [0.36, 0.96], [0.8, 0.4], [0.54, 0.4]] as const) g.lineTo(x * s, y * s);
    g.closePath();
    g.fill();
  });
  a.text('tren', 420, 56, 'CUIDADO CON EL TREN');
  a.text('pista', 420, 56, 'NO PISAR LA LUZ');
  a.text('tension', 360, 56, 'ALTA TENSIÓN');
  a.text('caida', 300, 56, 'SIN BARANDILLA');
  addKana(a, 'ボンバス', 92);
  addKana(a, 'クラブ', 92);
  addKana(a, 'メトロ', 92);
  addKana(a, '火', 128);
  addKana(a, '王', 128);
};

export const SLUM_PAINT: Record<SlumSector, Paint> = {
  mercado(p, s) {
    // Paso de peatones gastado que cruza la calle, y plazas de los puestos.
    for (let i = 0; i < 9; i++) p.rect(-39.4 + i * 0.78, 27.2, -38.95 + i * 0.78, 30.4, { color: 0xb8b4d8, alpha: 0.3 });
    for (let i = 0; i < 9; i++) p.rect(-39.4 + i * 0.78, 36.2, -38.95 + i * 0.78, 38.6, { color: 0xb8b4d8, alpha: 0.26 });
    p.dashes(s.x0 + 3, 33.6, s.x1 - 3, 33.6, 0.12, 1.6, 1.1, { color: YELLOW, alpha: 0.5 });
    p.put('ボンバス', -27.6, 40.2, 4.4, undefined, { color: PINK, alpha: 0.5, glow: 0.15 });
    p.put('火', -23.4, 31.2, 2.2, undefined, { color: PINK, alpha: 0.4, glow: 0.1 });
    p.put('nombre-mercado', s.x + 0.5, 42.7, 9.4, undefined, { color: 0xffc4dc, alpha: 0.78 });
  },
  anden(p, s, level) {
    for (const t of level.tracks) {
      if (t.sector !== s.index) continue;
      // Baldosa rugosa amarilla y franja de peligro a los dos lados de cada vía.
      for (const e of [-1, 1]) {
        const z = t.z + e * (TRAIN.half + 0.72);
        p.rect(t.x0, z - 0.22, t.x1, z + 0.22, { color: YELLOW, alpha: 0.72 });
        p.dashes(t.x0, z, t.x1, z, 0.3, 0.1, 0.16, { color: 0x6a5208, alpha: 0.55 });
        p.stripes(t.x0, z + e * 0.42, t.x1, z + e * 0.42, 0.26, { color: 0xff3a3a, alpha: 0.62 });
      }
      for (let x = t.x0 + 6; x < t.x1 - 3; x += 12) {
        p.put('tren', x + 3, t.z + TRAIN.half + 1.66, 3.9, undefined, { color: YELLOW, alpha: 0.66 });
        p.put('flecha', x - 1, t.z - TRAIN.half - 1.74, 0.9, undefined, { turn: (t.dir * Math.PI) / 2, color: CYAN, alpha: 0.7, glow: 0.4 });
      }
    }
    p.put('メトロ', -33, -3, 4.2, undefined, { color: CYAN, alpha: 0.5, glow: 0.2 });
    for (const x of [-45, -9]) p.arc(x, -3, 1.9, 0.1, { color: CYAN, alpha: 0.5, glow: 0.4 });
    p.put('nombre-anden', -21, 8.6, 8.6, undefined, { color: 0xc8f8ff, alpha: 0.8 });
  },
  club(p, s) {
    const violet = 0xd08aff;
    // Marco encendido de la pista: dentro, el suelo da calambre.
    p.frame(-3.4, 25.1, 15.4, 38.9, 0.14, { color: violet, alpha: 0.9, glow: 1.3 });
    p.stripes(-3.5, 24.76, 15.5, 24.76, 0.3, { color: YELLOW, alpha: 0.6 });
    p.stripes(-3.5, 39.24, 15.5, 39.24, 0.3, { color: YELLOW, alpha: 0.6 });
    p.put('pista', 6, 40.1, 4, undefined, { color: YELLOW, alpha: 0.72 });
    p.put('クラブ', -7.2, 32, 2.9, undefined, { turn: -Math.PI / 2, color: PINK, alpha: 0.6, glow: 0.4 });
    p.put('vinilo', 19.2, 32, 3, undefined, { color: violet, alpha: 0.6, glow: 0.3 });
    p.put('nombre-club', s.x, 43.2, 9, undefined, { color: 0xf0d4ff, alpha: 0.8, glow: 0.1 });
  },
  azoteas(p, s, level) {
    for (const o of level.props) {
      if (o.kind !== 'pararrayos') continue;
      p.arc(o.x, o.z, 1.7, 0.16, { color: YELLOW, alpha: 0.7 });
      p.put('rayo', o.x, o.z + 2.4, 1, undefined, { color: YELLOW, alpha: 0.75, glow: 0.2 });
    }
    p.put('tension', 31.6, 8.4, 3.6, undefined, { color: YELLOW, alpha: 0.6 });
    p.put('caida', 52.6, 8.4, 3.3, undefined, { color: 0xff5a4a, alpha: 0.6 });
    p.arc(42, -4.6, 2.4, 0.14, { alpha: 0.5 });
    p.put('ボンバス', 42, -4.6, 3.1, undefined, { alpha: 0.5 });
    p.put('nombre-azoteas', s.x, 11.9, 8.2, undefined, { color: 0xfffcb0, alpha: 0.78 });
  },
  cima(p, s) {
    const red = 0xd01428;
    p.put('blason', s.x, -28.4, 7.6, undefined, { color: red, alpha: 0.5, glow: 0.3 });
    p.arc(s.x, -28.4, 4.6, 0.1, { color: 0xffb070, alpha: 0.6, glow: 0.4 });
    for (const e of [-1, 1]) {
      p.put('王', s.x + e * 10.4, -28.4, 2.3, undefined, { color: red, alpha: 0.5, glow: 0.35 });
      p.dashes(s.x + e * 5.4, -28.4, s.x + e * 8.8, -28.4, 0.1, 0.5, 0.35, { color: red, alpha: 0.7, glow: 0.8 });
    }
    p.stripes(s.x0 + 2, s.z0 + 0.95, s.x1 - 2, s.z0 + 0.95, 0.36, { color: red, alpha: 0.7, glow: 0.4 });
    p.put('nombre-cima', s.x - 8.4, s.z1 - 1.5, 5.4, undefined, { color: 0xffc0b8, alpha: 0.8, glow: 0.15 });
  },
};
