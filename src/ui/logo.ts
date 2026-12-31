import { svg } from './dom';

/*
 * Rótulo dibujado a mano: letras macizas con esquinas cortadas y una mina en
 * lugar de la "O". Al ser vectorial se ve igual en cualquier dispositivo.
 */
const E = 'M12 0H78L71 27H30V42H66L60 67H30V83H78L71 110H12L0 98V12Z';
const L = 'M0 0H30V83H74L67 110H12L0 98Z';
const B = 'M0 0H64L80 15V42L69 54 82 67V94L66 110H0ZM29 24V44H50L53 41V27L50 24ZM29 65V86H52L55 83V68L52 65Z';
const M = 'M0 110V0H28L54 40 80 0H108V110H79V50L54 88 29 50V110Z';
const A = 'M0 110 31 0H69L100 110H69L64 91H36L31 110ZM42 68H58L50 36Z';
const S = 'M15 0H80L73 26H32L29 29V39L32 42H66L81 57V95L66 110H2L9 84H48L52 80V71L48 68H15L0 53V15Z';

const word = (letters: readonly (readonly [string, number])[], gap: number): { path: string; width: number } => {
  let x = 0;
  let path = '';
  for (const [d, w] of letters) {
    if (d) path += `<path transform="translate(${x})" d="${d}"/>`;
    x += w + gap;
  }
  return { path, width: x - gap };
};

export const logo = (): SVGElement => {
  const small = word([[E, 78], [L, 74]], 9);
  const big = word([[B, 82], ['', 112], [M, 108], [B, 82], [A, 100], [S, 81]], 9);
  const bomb = 82 + 9 + 56;
  const letters = `<g transform="translate(6 0) scale(.62)">${small.path}</g><g transform="translate(0 84)" fill-rule="evenodd">${big.path}</g>`;
  return svg(`
  <svg viewBox="-26 -22 ${big.width + 62} 250" class="logo" role="img">
    <defs>
      <linearGradient id="eb-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6df"/><stop offset=".42" stop-color="#ffc13a"/>
        <stop offset=".5" stop-color="#ff8a16"/><stop offset="1" stop-color="#f2480a"/>
      </linearGradient>
      <linearGradient id="eb-el" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#8fe9ff"/></linearGradient>
      <radialGradient id="eb-ball" cx=".36" cy=".3" r=".85">
        <stop offset="0" stop-color="#7d8aa3"/><stop offset=".35" stop-color="#2d3648"/><stop offset="1" stop-color="#0a0d14"/>
      </radialGradient>
      <pattern id="eb-tape" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="skewX(-38)">
        <rect width="22" height="22" fill="#ffc21f"/><rect width="11" height="22" fill="#10131a"/>
      </pattern>
    </defs>
    <g transform="skewX(-7) translate(20 0)">
      <rect x="124" y="29" width="${big.width - 124}" height="22" fill="url(#eb-tape)" stroke="#07090e" stroke-width="5"/>
      <g fill="#07090e" stroke="#07090e" stroke-width="20" stroke-linejoin="round">${letters}<circle cx="${bomb}" cy="139" r="55"/></g>
      <g transform="translate(0 7)" fill="#7a2205">${letters}</g>
      <g transform="translate(6 0) scale(.62)" fill="url(#eb-el)">${small.path}</g>
      <g transform="translate(0 84)" fill="url(#eb-fill)" fill-rule="evenodd">${big.path}</g>
      <g transform="translate(${bomb} 139)">
        <rect x="15" y="-66" width="26" height="22" rx="3" transform="rotate(32 28 -55)" fill="#aab6c9" stroke="#07090e" stroke-width="5"/>
        <circle r="53" fill="url(#eb-ball)" stroke="#07090e" stroke-width="4"/>
        <ellipse rx="53" ry="17" fill="none" stroke="#5c2a00" stroke-width="13"/>
        <path d="M-53 0A53 17 0 0 0 53 0" fill="none" stroke="#ffb21f" stroke-width="9"/>
        <path d="M-53 0A53 17 0 0 0 53 0" fill="none" stroke="#fff3c4" stroke-width="3"/>
        <circle cy="17" r="10.500" fill="#ff3b1f" stroke="#07090e" stroke-width="4"/><circle cx="-3" cy="14" r="3.500" fill="#ffd9c9"/>
        <path d="M-34-27A43 43 0 0 1-8-42" fill="none" stroke="#dbe6f7" stroke-width="6" stroke-linecap="round" opacity=".75"/>
        <path d="M37-64C42-82 58-88 72-80" fill="none" stroke="#07090e" stroke-width="11" stroke-linecap="round"/>
        <path d="M37-64C42-82 58-88 72-80" fill="none" stroke="#d9a35c" stroke-width="5" stroke-linecap="round"/>
        <g class="spark" transform="translate(74 -79)">
          <path d="M0-24 5-7 22-12 9 1 20 15 3 9-3 26-7 8-24 11-11-1-20-15-4-8Z" fill="#ffd23a"/>
          <circle r="7" fill="#fff"/>
        </g>
      </g>
    </g>
  </svg>`);
};
