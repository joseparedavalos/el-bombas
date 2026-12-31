import { idleIntent } from '../game/types';
import type { Intent } from '../game/types';
import { DesktopControls } from './DesktopControls';
import type { FloorPicker } from './DesktopControls';
import { TouchControls } from './TouchControls';

export type Device = 'touch' | 'desktop';
/** Órdenes que no son del personaje. */
export type Command = 'pause' | 'mute' | 'confirm';

/** Une táctil y escritorio en una sola intención y detecta cuál se está usando. */
export class InputManager {
  /** Vibración corta en Android; iOS no la ofrece a las webs. */
  haptics = true;
  readonly touch = new TouchControls((ms) => {
    if (this.haptics) navigator.vibrate?.(ms);
  });
  private readonly desktop: DesktopControls;
  private readonly intent = idleIntent();
  private _device: Device;
  /** Solo con la partida en marcha se capturan teclas y clics de acción. */
  active = false;

  constructor(
    surface: HTMLElement,
    pick: FloorPicker,
    private readonly command: (c: Command) => void,
    private readonly deviceChanged: (d: Device) => void,
  ) {
    this.desktop = new DesktopControls(pick);
    this._device = matchMedia('(hover: none), (pointer: coarse)').matches ? 'touch' : 'desktop';

    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.setDevice('touch');
      else if (e.pointerType === 'mouse') this.setDevice('desktop');
      const onButton = (e.target as Element).closest?.('button, a, .touch') != null;
      if (this.active && e.pointerType !== 'touch' && !onButton) this.desktop.pointerDown(e);
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) this.setDevice('desktop');
        this.desktop.pointerMove(e);
      }
    });
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.repeat) {
        if (e.code === 'KeyP' || e.code === 'Escape') this.command('pause');
        else if (e.code === 'KeyM') this.command('mute');
        else if (e.code === 'Enter') this.command('confirm');
      }
      if (!this.active) return;
      if (this.desktop.keyDown(e)) {
        e.preventDefault();
        this.setDevice('desktop');
      }
    });

    // Nada de menús, zoom ni desplazamiento mientras se juega.
    addEventListener('contextmenu', (e) => e.preventDefault());
    for (const type of ['gesturestart', 'gesturechange', 'dblclick']) {
      document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    }
    surface.addEventListener('touchstart', (e) => e.cancelable && e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (e.cancelable && !(e.target as Element).closest?.('.scroll')) e.preventDefault();
    }, { passive: false });
  }

  get device(): Device {
    return this._device;
  }

  private setDevice(d: Device): void {
    if (d === this._device) return;
    this._device = d;
    this.reset();
    this.deviceChanged(d);
  }

  reset(): void {
    this.touch.reset();
    this.desktop.reset();
  }

  sample(): Intent {
    if (this._device === 'touch') this.touch.fill(this.intent);
    else this.desktop.fill(this.intent);
    return this.intent;
  }
}
