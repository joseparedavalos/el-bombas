import { CELL, PAL } from '../../game/config';
import type { StationSector } from '../../game/level';
import { TAU } from '../../game/math';
import { strokeLine } from '../textures';
import type { Atlas } from './atlas';
import type { Paint } from './Painter';

/* Pintura del suelo de la estación. */

const YELLOW = PAL.yellow;

export const stationGlyphs = (a: Atlas): void => {
  // Emblema de la estación: un planeta con su órbita.
  a.add('orbita', 400, 400, (g, s) => {
    const c = s / 2;
    g.lineWidth = s * 0.026;
    g.beginPath();
    g.arc(c, c, s * 0.46, 0, TAU);
    g.stroke();
    g.lineWidth = s * 0.01;
    g.beginPath();
    g.arc(c, c, s * 0.415, 0, TAU);
    g.stroke();
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * TAU;
      g.lineWidth = s * (i % 6 === 0 ? 0.026 : 0.01);
      strokeLine(g, c + Math.cos(t) * s * 0.36, c + Math.sin(t) * s * 0.36, c + Math.cos(t) * s * 0.415, c + Math.sin(t) * s * 0.415);
    }
    g.beginPath();
    g.arc(c, c, s * 0.17, 0, TAU);
    g.fill();
    g.lineWidth = s * 0.03;
    g.beginPath();
    g.ellipse(c, c, s * 0.31, s * 0.1, -0.5, 0, TAU);
    g.stroke();
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = s * 0.018;
    g.beginPath();
    g.ellipse(c, c, s * 0.262, s * 0.07, -0.5, Math.PI, TAU);
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  });
  a.add('radiacion', 256, 256, (g, s) => {
    const c = s / 2;
    g.beginPath();
    g.arc(c, c, s * 0.09, 0, TAU);
    g.fill();
    for (let i = 0; i < 3; i++) {
      const t = Math.PI / 2 + (i * TAU) / 3;
      g.beginPath();
      g.arc(c, c, s * 0.42, t - 0.52, t + 0.52);
      g.arc(c, c, s * 0.15, t + 0.52, t - 0.52, true);
      g.closePath();
      g.fill();
    }
    g.lineWidth = s * 0.03;
    g.beginPath();
    g.arc(c, c, s * 0.475, 0, TAU);
    g.stroke();
  });
  a.add('copo', 256, 256, (g, s) => {
    const c = s / 2;
    g.lineWidth = s * 0.042;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.save();
      g.translate(c, c);
      g.rotate((i * TAU) / 6);
      strokeLine(g, 0, 0, 0, -s * 0.44);
      for (const [d, l] of [[0.2, 0.09], [0.32, 0.1]] as const) for (const e of [-1, 1]) strokeLine(g, 0, -s * d, e * s * l, -s * (d + l));
      g.restore();
    }
  });
  a.text('07', 260, 230, '07');
  a.text('meteoros', 620, 60, 'LLUVIA DE METEOROS');
  a.text('acceso', 460, 60, 'ACCESO RESTRINGIDO');
  a.text('manos', 420, 56, 'CINTAS EN MARCHA');
  a.text('frio', 300, 60, '−196 °C');
};

export const STATION_PAINT: Record<StationSector, Paint> = {
  hangar(p, s) {
    const orange = 0xff9a4a;
    const [x, z] = [s.x, 31.4];
    p.arc(x, z, 6.2, 0.32, { color: orange, alpha: 0.8 });
    p.arc(x, z, 5.5, 0.09, { alpha: 0.5 });
    p.put('07', x, z, 5, undefined, { alpha: 0.72 });
    for (let i = 0; i < 16; i++) p.arc(x, z, 6.9, 0.4, { color: orange, alpha: 0.8, glow: 0.8 }, (i / 16) * TAU - 0.03, (i / 16) * TAU + 0.03);
    // Pasillo de entrada, del portón al centro de la pista.
    for (const e of [-1, 1]) p.dashes(x + e * 2.6, s.z0 + 1, x + e * 2.6, z - 6.9, 0.16, 0.9, 0.6, { color: orange, alpha: 0.7 });
    for (let i = 0; i < 3; i++) p.put('galones', x, s.z0 + 2 + i * 1.7, 1.5, 1.5, { turn: 0, color: orange, alpha: 0.75 - i * 0.12, glow: 0.4 });
    // Plaza de la nave.
    p.corners(-52, 18.7, -41, 26.9, 1.6, 0.18, { color: YELLOW, alpha: 0.75 });
    p.stripes(-50, 26.9, -43, 26.9, 0.36, { color: YELLOW, alpha: 0.6 });
    p.put('orbita', -26.2, 35.8, 4.6, undefined, { alpha: 0.5 });
    p.put('nombre-hangar', x, 40.3, 9.6, undefined, { alpha: 0.75 });
  },
  montaje(p, s, level) {
    // Franjas a lo largo de las cintas.
    p.frame(-6.5, 23, 15.5, 33.5, 0.34, { color: YELLOW, alpha: 0.16 });
    p.stripes(-6.6, 22.72, 15.6, 22.72, 0.34, { color: YELLOW, alpha: 0.62 });
    p.stripes(-6.6, 33.78, 15.6, 33.78, 0.34, { color: YELLOW, alpha: 0.62 });
    p.stripes(-6.78, 22.9, -6.78, 33.6, 0.34, { color: YELLOW, alpha: 0.62 });
    p.stripes(15.78, 22.9, 15.78, 33.6, 0.34, { color: YELLOW, alpha: 0.62 });
    for (const o of level.props) {
      if (o.kind === 'brazo') p.arc(o.x, o.z, 2.65, 0.1, { color: 0xd8f23c, alpha: 0.6, glow: 0.3 });
      if (o.kind === 'prensa') p.frame(o.x - 3.3, o.z - 1.8, o.x + 3.3, o.z + 1.8, 0.12, { color: 0xff7a2a, alpha: 0.7, glow: 0.3 });
    }
    p.put('manos', -9.4, 28.2, 4.6, undefined, { turn: -Math.PI / 2, color: YELLOW, alpha: 0.7 });
    p.put('manos', 18.4, 28.2, 4.6, undefined, { turn: Math.PI / 2, color: YELLOW, alpha: 0.7 });
    p.put('nombre-montaje', s.x, 38.4, 10.6, undefined, { color: 0xeeffa0, alpha: 0.75 });
  },
  solar(p, s) {
    const blue = 0x86b4ff;
    p.put('meteoros', s.x, 3.4, 7.4, undefined, { color: YELLOW, alpha: 0.62 });
    for (const e of [-1, 1]) p.put('aviso', s.x + e * 4.6, 3.4, 1.05, undefined, { color: YELLOW, alpha: 0.7 });
    p.put('orbita', s.x, 9.75, 6.6, undefined, { color: blue, alpha: 0.42, glow: 0.12 });
    p.arc(s.x, 9.75, 4.4, 0.1, { color: blue, alpha: 0.5, glow: 0.4 });
    for (const z of [-3.2, 16.6]) p.dashes(s.x - 5.4, z, s.x + 5.4, z, 0.12, 0.7, 0.5, { color: blue, alpha: 0.5, glow: 0.3 });
    p.put('nombre-solar', s.x - 1.5, 24.4, 8.8, undefined, { color: 0xc4d8ff, alpha: 0.78 });
  },
  criolab(p, s) {
    const ice = 0x9ceeff;
    p.arc(s.x, s.z + 0.75, 3.3, 0.1, { color: ice, alpha: 0.7, glow: 0.5 });
    for (const [x, z] of [[s.x - 6.3, s.z + 0.75], [s.x + 6.3, s.z + 0.75]] as const) p.put('copo', x, z, 2, undefined, { color: 0xe6fbff, alpha: 0.5, glow: 0.1 });
    p.put('frio', s.x - 5.6, -40.4, 2.6, undefined, { color: ice, alpha: 0.75, glow: 0.2 });
    p.put('acceso', s.x + 5, -40.4, 5, undefined, { color: YELLOW, alpha: 0.6 });
    p.put('nombre-criolab', s.x, -21.6, 9.4, undefined, { color: 0xd4f8ff, alpha: 0.78 });
  },
  nucleo(p, s) {
    const violet = 0xc88aff;
    for (const [r, w, al] of [[9.4, 0.12, 0.7], [13.6, 0.1, 0.5]] as const) p.arc(s.x, s.z, r, w, { color: violet, alpha: al, glow: 0.6 });
    // Radios de energía, del foso a las bobinas.
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * TAU + TAU / 16;
      const [a, b] = [Math.sin(t), Math.cos(t)];
      p.dashes(s.x + a * 9.6, s.z + b * 9.6, s.x + a * 13.4, s.z + b * 13.4, 0.12, 0.5, 0.35, { color: violet, alpha: 0.6, glow: 0.7 });
    }
    for (let i = 0; i < 24; i++) p.arc(s.x, s.z, 10.1, 0.36, { color: YELLOW, alpha: 0.6 }, (i / 24) * TAU, ((i + 0.5) / 24) * TAU);
    for (const e of [-1, 1]) p.put('radiacion', s.x + e * 14.9, s.z, 2.9, undefined, { color: YELLOW, alpha: 0.6 });
    p.put('radiacion', s.x, s.z0 + 5.6 * CELL, 2.9, undefined, { color: YELLOW, alpha: 0.6 });
    p.put('nombre-nucleo', s.x, s.z1 - 4.7 * CELL + 1.6, 11.6, undefined, { color: 0xe6ccff, alpha: 0.78, glow: 0.15 });
  },
};
