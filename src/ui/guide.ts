import type { Device } from '../input/InputManager';
import { h, svg } from './dom';

/** Dibujos de la guía rápida. Las clases animadas (`swipe`, `tap`…) están en el CSS. */
const ART: Record<Device, readonly { art: string; title: string; text: string }[]> = {
  touch: [
    {
      art: '<circle class="base" cx="40" cy="28" r="21"/><path class="hint" d="M40 1v5M40 50v5M13 28h5M62 28h5"/><circle class="knob swipe" cx="40" cy="28" r="10"/>',
      title: 'MOVER', text: 'Pulgar izquierdo',
    },
    {
      art: '<circle class="base amber" cx="22" cy="36" r="15"/><circle class="knob amber pull" cx="22" cy="36" r="9"/><path class="laser" d="M30 30 62 10"/><circle class="ring" cx="64" cy="10" r="8"/><circle class="dot" cx="64" cy="10" r="2"/>',
      title: 'PLANTAR', text: 'Toca, o arrastra y suelta',
    },
    {
      art: '<circle class="wavefx" cx="40" cy="28" r="24"/><circle class="boom tap" cx="40" cy="28" r="17"/><text x="40" y="33" text-anchor="middle">[3]</text>',
      title: 'DETONAR', text: 'Todas tus bombas a la vez',
    },
    {
      art: '<path class="trail" d="M8 20h20M4 29h26M10 38h17"/><path class="fast" d="M44 12 62 28 44 44l-5-5 9-8H34v-7h14l-9-8z"/>',
      title: 'DASH', text: 'Atraviesa ataques',
    },
  ],
  desktop: [
    {
      art: '<g class="key"><rect x="30" y="4" width="20" height="20" rx="4"/><rect x="8" y="28" width="20" height="20" rx="4"/><rect x="30" y="28" width="20" height="20" rx="4"/><rect x="52" y="28" width="20" height="20" rx="4"/></g><g text-anchor="middle"><text x="40" y="18.500">W</text><text x="18" y="42.500">A</text><text x="40" y="42.500">S</text><text x="62" y="42.500">D</text></g>',
      title: 'MOVER', text: 'WASD o flechas',
    },
    {
      art: '<rect class="mouse" x="25" y="4" width="30" height="46" rx="15"/><path class="press" d="M39 5.500v19H26.500V19A13.500 13.500 0 0 1 39 5.500z"/><path class="split" d="M40 4v21M25 25h30"/>',
      title: 'LANZAR', text: 'Apunta y clic izquierdo',
    },
    {
      art: '<rect class="mouse" x="8" y="4" width="30" height="46" rx="15"/><path class="press red" d="M24 5.500v19h12.500V19A13.500 13.500 0 0 0 24 5.500z"/><path class="split" d="M23 4v21M8 25h30"/><g class="key"><rect x="49" y="16" width="22" height="22" rx="4"/></g><text x="60" y="32" text-anchor="middle">E</text>',
      title: 'DETONAR', text: 'Clic derecho o\u00a0E',
    },
    {
      art: '<g class="key"><rect x="5" y="17" width="70" height="22" rx="4"/></g><text x="40" y="32.500" text-anchor="middle">ESPACIO</text>',
      title: 'DASH', text: 'Espacio o Shift',
    },
  ],
};

export const guide = (device: Device): HTMLElement =>
  h('div', 'guide', ...ART[device].map(({ art, title, text }) =>
    h('div', 'card', svg(`<svg viewBox="0 0 80 56">${art}</svg>`), h('b', '', title), h('span', '', text))));
