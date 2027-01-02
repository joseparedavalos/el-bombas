import { ROBOTS } from '../game/config';
import type { RobotKind } from '../game/config';
import { css, h, setText } from './dom';
import { replay } from './Hud';
import { icon } from './icons';

/** Nombre de cada robot y cómo tratarlo, en una línea. Los mini-jefes tienen su propio rótulo. */
const WHO: Partial<Record<RobotKind, readonly [name: string, tip: string]>> = {
  drone: ['DRON', 'Frágil, pero ataca en grupo.'],
  hound: ['CIBERSABUESO', 'Se agacha y salta: sal de su línea.'],
  kamikaze: ['KAMIKAZE', 'Hazlo estallar entre los suyos.'],
  cyborg: ['CÍBORG', 'Esquiva bombas: lánzale dos seguidas.'],
  spider: ['ARAÑA', 'Siembra minas: detónalas con bombas.'],
  tank: ['BLINDADO', 'Escudo frontal: ataca por la espalda.'],
  ghost: ['ESPECTRO', 'Se camufla. Una explosión lo delata.'],
  sniper: ['FRANCOTIRADOR', 'Muévete cuando el láser quede fijo.'],
  turret: ['CENTINELA', 'Su rayo barre: cúbrete o usa DASH.'],
  medic: ['REPARADOR', 'Cura a los demás: a por él primero.'],
  splitter: ['DIVISOR', 'Se parte en dos: remátalo en cadena.'],
  bomber: ['DEMOLEDOR', 'Haz estallar sus cargas a su lado.'],
  drill: ['TALADRO', 'Bajo tierra, una explosión lo saca.'],
  tesla: ['TESLA', 'Van en pareja: no cruces su arco.'],
  aegis: ['ÉGIDA', 'Su cúpula para bombas: entra en ella.'],
  magnet: ['IMÁN', 'Atrae tus bombas: aprovecha y apila.'],
  ronin: ['RONIN', 'Devuelve la primera: lánzale dos.'],
  leech: ['PARÁSITO', 'Si se te agarra, sacúdetelo con DASH.'],
  biker: ['MOTORISTA', 'Su estela quema. Ponle bombas delante.'],
  hacker: ['HACKER', 'Roba tus bombas: detónalas tú antes.'],
  mirage: ['ESPEJISMO', 'Solo el de verdad tiene sombra.'],
  watcher: ['VIGÍA', 'No te pares bajo su foco.'],
};
const SECONDS = 3.6;

/** Ficha del robot que aparece por primera vez en la partida. */
export class Intro {
  readonly root: HTMLElement;
  private readonly name = h('b');
  private readonly tip = h('span');
  private readonly met = new Set<RobotKind>();
  private readonly queue: RobotKind[] = [];
  private left = 0;

  constructor() {
    this.root = h('div', 'intro', h('div', 'head', icon('robot'), h('em', '', 'NUEVO'), this.name), this.tip);
  }

  meet(kind: RobotKind): void {
    if (this.met.has(kind) || !WHO[kind]) return;
    this.met.add(kind);
    this.queue.push(kind);
  }

  clear(): void {
    this.met.clear();
    this.queue.length = 0;
    this.left = 0;
    this.root.classList.remove('on');
  }

  /** Se acabó el combate: lo que quedara por presentar esperará a que vuelva a salir. */
  hush(): void {
    for (const kind of this.queue.splice(0)) this.met.delete(kind);
    this.left = Math.min(this.left, 0.1);
  }

  update(dt: number): void {
    if (this.left > 0) {
      this.left -= dt;
      if (this.left > 0) return;
      this.root.classList.remove('on');
      // Un respiro entre ficha y ficha.
      this.left = this.queue.length > 0 ? 0.01 : 0;
    }
    const kind = this.queue.shift();
    if (!kind) return;
    const [name, tip] = WHO[kind]!;
    setText(this.name, name);
    setText(this.tip, tip);
    this.root.style.setProperty('--tint', css(ROBOTS[kind].color));
    replay(this.root, 'on');
    this.left = SECONDS;
  }
}
