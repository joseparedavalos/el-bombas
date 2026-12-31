import type { Game } from './game/Game';
import { h } from './ui/dom';

/**
 * Herramientas de desarrollo; solo se descargan con ?debug en la URL.
 *   ?debug          contador de FPS, llamadas de dibujo y nivel de calidad
 *   ?debug&auto     el autopiloto juega la partida real
 *   ?debug&wave=6   empieza en una oleada concreta
 *   ?q=baja         fuerza la calidad (ultra, alta, media, baja)
 * Expone el juego en `window.__EB`.
 */
export const debug = (game: Game, params: URLSearchParams): void => {
  (window as unknown as { __EB: Game }).__EB = game;
  const box = h('pre');
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:40;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#9ff;background:#000a;pointer-events:none';
  document.body.append(box);

  const frame = game.frame.bind(game);
  let frames = 0;
  let cpu = 0;
  let since = performance.now();
  game.frame = (real) => {
    const t = performance.now();
    frame(real);
    cpu += performance.now() - t;
    frames++;
    if (t - since < 500) return;
    const { calls, triangles } = game.stage.renderer.info.render;
    const { robots, waves } = game.world;
    box.textContent =
      `${((frames * 1000) / (t - since)).toFixed(0)} fps · ${(cpu / frames).toFixed(1)} ms cpu · ${game.stage.tierName}\n` +
      `${calls} dibujos · ${(triangles / 1000).toFixed(0)}k triángulos\noleada ${waves.wave} · ${robots.list.length} robots`;
    frames = cpu = 0;
    since = t;
  };

  const wave = Number(params.get('wave')) || 0;
  if (params.has('auto')) game.autoplay = true;
  if (wave > 0 || game.autoplay) game.newGame(Math.max(0, wave - 1));
};
