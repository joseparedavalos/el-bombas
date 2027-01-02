import './ui/styles.css';
import { Game } from './game/Game';

const splash = document.getElementById('splash') as HTMLElement;
const say = (text: string): void => {
  splash.querySelector('p')!.textContent = text;
};

const boot = async (): Promise<void> => {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const root = document.getElementById('ui') as HTMLElement;
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) {
    say('Este navegador no tiene WebGL 2 activo. Prueba con una versión reciente de Chrome o Safari.');
    return;
  }
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  const game = await Game.boot(canvas, root, (p) => splash.style.setProperty('--p', String(p)));
  const params = new URLSearchParams(location.search);
  if (params.has('debug')) {
    const { debug } = await import('./debug');
    debug(game, params);
  }
  game.start();
  splash.classList.add('done');
  setTimeout(() => splash.remove(), 600);
};

boot().catch((error: unknown) => {
  console.error(error);
  say('No se pudo iniciar el juego. Recarga la página para intentarlo de nuevo.');
});
