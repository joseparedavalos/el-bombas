import { svg } from './dom';

const PATHS = {
  pause: '<rect x="6" y="4.5" width="4.4" height="15" rx="1"/><rect x="13.6" y="4.5" width="4.4" height="15" rx="1"/>',
  play: '<path d="M7 4.2v15.6c0 .8.9 1.3 1.6.8l11.6-7.8a1 1 0 0 0 0-1.6L8.6 3.4c-.7-.5-1.6 0-1.6.8z"/>',
  sound: '<path d="M4 9v6h3.6L13 19.6V4.4L7.6 9z"/><path d="M16 8.4a5 5 0 0 1 0 7.2M18.4 5.8a8.6 8.6 0 0 1 0 12.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mute: '<path d="M4 9v6h3.6L13 19.6V4.4L7.6 9z"/><path d="M16.4 9.4l5.2 5.2M21.6 9.4l-5.2 5.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  home: '<path d="M12 3.2 2.8 11.4h2.6V20h5v-5.4h3.2V20h5v-8.6h2.6z"/>',
  retry: '<path d="M12 4.6a7.5 7.5 0 1 0 7.4 8.8h-3a4.6 4.6 0 1 1-1.3-4.3l-2.6 2.6H20V4.2l-2.8 2.8A7.5 7.5 0 0 0 12 4.6z"/>',
  dash: '<path d="M13.4 5.2 20.2 12l-6.8 6.8-2.2-2.2 3-3H8.6v-3.2h5.6l-3-3z"/><path d="M3 8h4M2 12h3.6M3 16h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  bomb: '<circle cx="10.6" cy="14" r="7"/><path d="m15 8.6 2-2 1.6 1.6-2 2z"/><path d="M18 6.4c.4-1.6 1.5-2.4 3-2.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  chain: '<path d="M9.6 7H7a5 5 0 0 0 0 10h2.6M14.4 7H17a5 5 0 0 1 0 10h-2.6M8 12h8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  robot: '<path d="M11 2.5h2V6h4.2A2.8 2.8 0 0 1 20 8.8v6.4a2.8 2.8 0 0 1-2.8 2.8H6.8A2.8 2.8 0 0 1 4 15.2V8.8A2.8 2.8 0 0 1 6.800 6H11zM8.6 9.400a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zm6.800 0a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800zM7.500 19.600h9V22h-9z" fill-rule="evenodd"/>',
  wave: '<path d="M4 20V10h3.600v10zM10.200 20V4h3.600v16zM16.400 20v-7H20v7z"/>',
  trophy: '<path d="M7 3h10v2h3.400v3.200a4 4 0 0 1-3.700 4A5.200 5.200 0 0 1 13.300 15v2.400H16V20H8v-2.600h2.700V15a5.200 5.200 0 0 1-3.400-2.800 4 4 0 0 1-3.700-4V5H7zm0 4H5.600v1.200c0 .9.600 1.700 1.400 1.900zm10 3.100c.8-.2 1.400-1 1.400-1.900V7H17z" fill-rule="evenodd"/>',
  heart: '<path d="M12 20.400S3 15 3 8.900A4.900 4.900 0 0 1 12 6.200a4.900 4.900 0 0 1 9 2.700c0 6.100-9 11.500-9 11.500z"/>',
  shield: '<path d="M12 2.600 4 5.600v5.800c0 5 3.400 8.500 8 10 4.600-1.500 8-5 8-10V5.600z"/>',
  music: '<path d="M9 4.600 20 2.800v12.400a3.200 3.200 0 1 1-2.200-3V7.400L11.200 8.500v8.700A3.200 3.200 0 1 1 9 14.200z"/>',
  shake: '<path d="M8 4.500h8a1.600 1.600 0 0 1 1.600 1.600v11.800a1.600 1.600 0 0 1-1.600 1.600H8a1.600 1.600 0 0 1-1.600-1.600V6.100A1.600 1.600 0 0 1 8 4.500z"/><path d="M3.700 8v8M20.300 8v8M1.300 10v4M22.700 10v4" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/>',
  expand: '<path d="M4 9.500V4h5.500M14.500 4H20v5.500M20 14.500V20h-5.500M9.500 20H4v-5.500" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
  warn: '<path d="M12 2.800 1.800 20.600h20.400zM10.900 9.200h2.200l-.3 6h-1.600zm1.100 7.200a1.300 1.300 0 1 1 0 2.600 1.300 1.300 0 0 1 0-2.600z" fill-rule="evenodd"/>',
  arrow: '<path d="M12 2.500 21 20l-9-4.200L3 20z"/>',
} as const;

export type IconName = keyof typeof PATHS;

export const icon = (name: IconName, cls = 'icon'): SVGElement =>
  svg(`<svg viewBox="0 0 24 24" fill="currentColor">${PATHS[name]}</svg>`, cls);
