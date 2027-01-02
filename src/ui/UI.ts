import { POWERS } from '../entities/PowerUp';
import { ROBOTS } from '../game/config';
import { LEVELS, Tile, turnOf, waveName } from '../game/level';
import type { LevelId, LiquidKind, SectorId, Turn } from '../game/level';
import type { Best } from '../game/storage';
import type { World } from '../game/World';
import type { Stage } from '../gfx/Stage';
import type { Device, InputManager } from '../input/InputManager';
import { Banner } from './Banner';
import { Coach } from './Coach';
import { button, css, h, num, setText, setTitle } from './dom';
import { FloatingTexts } from './FloatingTexts';
import { guide } from './guide';
import { Hud } from './Hud';
import { icon } from './icons';
import type { IconName } from './icons';
import { Intro } from './Intro';
import { logo } from './logo';

/** `travel` = el telón entre un nivel y el siguiente. */
export type Screen = 'menu' | 'play' | 'pause' | 'over' | 'travel';

export interface Summary {
  /** Ha terminado el último nivel: en vez de reintentar, puede seguir. */
  won: boolean;
  wave: number;
  kills: number;
  maxChain: number;
  score: number;
  best: Best;
  record: boolean;
}

export interface Actions {
  play(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  /** Seguir en el siguiente nivel tras haber ganado. */
  next(): void;
  menu(): void;
  /** Nivel en el que se empezará, por su índice. */
  choose(level: number): void;
  toggle(option: Option): void;
}

export type Option = 'sound' | 'music' | 'shake';

/** Lo que conviene saber al llegar a cada distrito. */
const PLACES: Record<SectorId, string> = {
  plaza: 'Limpia cada distrito para tender el siguiente puente',
  neon: 'Cúbrete tras los coches y los quioscos',
  helipuerto: 'Sin barandillas: empuja a los robots al vacío',
  fundicion: 'Tíralos a la lava. Los canales se cruzan con DASH',
  muelles: 'Contenedores por todas partes: vigila las esquinas',
  jardin: 'El estanque se cruza con DASH',
  hangar: 'Limpia cada módulo para tender el siguiente puente',
  montaje: 'Las cintas te arrastran, y también a tus bombas',
  solar: 'Atento al cielo: los meteoros golpean a todos',
  criolab: 'El refrigerante se cruza con DASH',
  nucleo: 'Tira a los robots al plasma del reactor',
  mercado: 'Una explosión electrifica el charco entero: no lo pises',
  anden: 'Cuando suene la bocina, fuera de las vías',
  club: 'Si la pista se ilumina bajo tus pies, sal de ahí',
  azoteas: 'Los rayos buscan los pararrayos: llévate allí a los robots',
  cima: 'Aquí no hay adónde huir',
};
/** Lo que se lee en el telón mientras se monta el nivel. */
const ARRIVALS: Record<LevelId, string> = {
  ciudad: 'Seis distritos suspendidos sobre el abismo.',
  estacion: 'Cintas que arrastran, lluvia de meteoros y seis máquinas nuevas. En el reactor duerme el LEVIATÁN.',
  barrio: 'Llueve neón sobre la ciudad que fabricó a los robots. En lo más alto, el SHOGUN los controla a todos.',
};
/** Titular al ganar la partida, y lo que se cuenta debajo. */
const FREED: Record<LevelId, [string, string]> = {
  ciudad: ['¡CIUDAD LIBERADA!', ''],
  estacion: ['¡ESTACIÓN LIBERADA!', ''],
  barrio: ['¡BARRIO LIBERADO!', 'Sin el Shogun, los robots bajan las armas'],
};
const SPLASH: Record<LiquidKind, string> = { lava: '¡A LA LAVA!', water: '¡AL AGUA!', coolant: '¡CONGELADO!', plasma: '¡AL PLASMA!' };
const TIPS: Record<number, string> = { 8: 'Élites dorados: siempre sueltan una mejora' };
const BOSS_TIPS: Record<string, string> = {
  COLOSO: 'Haz que embista contra un muro',
  HIDRA: 'No te quedes quieto: sus morteros te siguen',
  NODRIZA: 'Encadena sus enjambres y acércate a pegarle bombas',
  'TITÁN': 'Rompe su cúpula, o haz que se estampe',
  'LEVIATÁN': 'Revienta sus vértebras: la cabeza va acorazada',
  CONVOY: 'Deja bombas en la vía: por debajo no lleva blindaje',
  SHOGUN: 'Rómpele las dos manos y caerá la máscara',
};
const FEATS = ['', '', '', '¡TRIPLE BAJA!', '¡CUÁDRUPLE!', '¡MASACRE!', '¡ANIQUILACIÓN!'];

/** Compone todas las pantallas y traduce los hechos del juego en textos. */
export class UI {
  readonly hud: Hud;
  private readonly texts: FloatingTexts;
  private readonly banner = new Banner();
  private readonly intro = new Intro();
  private readonly coach: Coach;
  private hudTop = 10;
  /** Hasta dónde llega la barra del jefe. */
  private bossFloor = 116;
  private readonly menu: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly over: HTMLElement;
  private readonly travel: HTMLElement;
  private readonly play: HTMLElement;
  private readonly guides: HTMLElement[] = [];
  private readonly record = h('div', 'record');
  private readonly rows: Record<'wave' | 'kills' | 'chain' | 'score' | 'best', HTMLElement>;
  private readonly overTitle = h('h2', 'tear');
  private readonly overNote = h('p', 'note');
  private readonly again: HTMLButtonElement;
  private won = false;
  private readonly start: HTMLButtonElement;
  private readonly levels: HTMLButtonElement[];
  private readonly stamp = { level: h('em'), name: h('strong', 'tear'), text: h('p') };
  private readonly toggles: { option: Option; el: HTMLButtonElement; on: IconName; off: IconName }[] = [];
  private lastBlocked = 0;
  private lastDome = 0;
  screen: Screen = 'menu';

  constructor(
    private readonly root: HTMLElement,
    private readonly world: World,
    stage: Stage,
    private readonly input: InputManager,
    private readonly actions: Actions,
  ) {
    this.texts = new FloatingTexts(stage);
    this.coach = new Coach(world);
    this.hud = new Hud(world, stage, actions.pause, () => actions.toggle('sound'));

    // ---------------------------------------------------------------- menú
    const options = (...list: HTMLElement[]): HTMLElement => h('div', 'options', ...list);
    const menuGuide = h('div', 'guide-slot');
    this.guides.push(menuGuide);
    this.start = button('cta', 'Jugar', actions.play, h('span', '', 'JUGAR'));
    this.levels = LEVELS.map((l, i) => {
      const el = button('level', `Nivel ${i + 1}: ${l.name}`, () => actions.choose(i), h('b', '', String(i + 1)), h('span', '', l.name.split(' ')[0]!));
      el.setAttribute('role', 'radio');
      return el;
    });
    const chooser = h('div', 'levels', ...this.levels);
    chooser.setAttribute('role', 'radiogroup');
    chooser.setAttribute('aria-label', 'Nivel');
    this.menu = h('section', 'screen menu',
      h('div', 'hero', logo(), h('p', 'tagline', 'PLANTA · APILA · DETONA')),
      h('div', 'start',
        this.record,
        chooser,
        this.start,
        options(this.toggle('sound'), this.toggle('music'), this.fullscreen()),
      ),
      menuGuide,
    );

    // --------------------------------------------------------------- pausa
    const pauseGuide = h('div', 'guide-slot');
    this.guides.push(pauseGuide);
    this.pause = h('section', 'screen pause',
      h('div', 'panel',
        h('h2', '', 'PAUSA'),
        button('cta small', 'Continuar', actions.resume, icon('play'), h('span', '', 'CONTINUAR')),
        h('div', 'pair',
          button('ghost', 'Reiniciar', actions.restart, icon('retry'), h('span', '', 'REINICIAR')),
          button('ghost', 'Salir al menú', actions.menu, icon('home'), h('span', '', 'MENÚ')),
        ),
        options(this.toggle('sound'), this.toggle('music'), this.toggle('shake')),
        pauseGuide,
      ),
    );

    // ----------------------------------------------------------- game over
    const stat = (name: IconName, label: string): [HTMLElement, HTMLElement] => {
      const value = h('b');
      return [h('div', 'stat', icon(name), h('span', '', label), value), value];
    };
    const [waveRow, wave] = stat('wave', 'Oleada alcanzada');
    const [killsRow, kills] = stat('robot', 'Robots destruidos');
    const [chainRow, chain] = stat('chain', 'Mayor cadena');
    const [bestRow, best] = stat('trophy', 'Récord');
    const score = h('div', 'final');
    this.rows = { wave, kills, chain, best, score };
    this.again = button('cta', '', () => (this.won ? actions.next() : actions.restart()));
    this.over = h('section', 'screen over',
      h('div', 'panel',
        this.overTitle, h('div', 'result', score, this.overNote),
        h('div', 'stats', waveRow, killsRow, chainRow, bestRow),
        this.again,
        button('ghost', 'Salir al menú', actions.menu, icon('home'), h('span', '', 'MENÚ')),
      ),
    );

    // ------------------------------------------------------- telón de viaje
    this.travel = h('section', 'screen travel', h('div', 'stamp', this.stamp.level, this.stamp.name, this.stamp.text, h('i', 'loading')));
    this.travel.setAttribute('role', 'status');

    this.play = h('div', 'play', this.texts.root, this.hud.root, this.intro.root, this.banner.root, this.coach.root, input.touch.root);
    root.append(this.play, this.menu, this.pause, this.over, this.travel);
    this.setDevice(input.device);
    this.subscribe();
    this.layout();
    this.show('menu');
  }

  // --------------------------------------------------------------- pantallas

  private toggle(option: Option): HTMLButtonElement {
    const [on, off, label] = ({
      sound: ['sound', 'mute', 'Sonido'],
      music: ['music', 'music', 'Música'],
      shake: ['shake', 'shake', 'Vibración de cámara'],
    } as const)[option];
    const el = button('chip', label, () => this.actions.toggle(option), h('i'), h('span', '', label.split(' ')[0]!));
    this.toggles.push({ option, el, on, off });
    return el;
  }

  /** Pantalla completa donde el navegador la permite (Android y escritorio). */
  private fullscreen(): HTMLElement {
    const el = button('chip', 'Pantalla completa', () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }, icon('expand'), h('span', '', 'Pantalla'));
    el.hidden = !document.fullscreenEnabled;
    return el;
  }

  setOption(option: Option, value: boolean): void {
    for (const t of this.toggles) {
      if (t.option !== option) continue;
      t.el.classList.toggle('off', !value);
      t.el.setAttribute('aria-pressed', String(value));
      t.el.firstElementChild!.replaceChildren(icon(value ? t.on : t.off));
    }
    if (option === 'sound') {
      this.hud.soundButton.replaceChildren(icon(value ? 'sound' : 'mute'));
      this.hud.soundButton.setAttribute('aria-label', value ? 'Silenciar' : 'Activar sonido');
    }
  }

  setBest(best: Best): void {
    this.record.classList.toggle('empty', best.score === 0);
    this.record.replaceChildren(
      icon('trophy'),
      h('span', '', 'RÉCORD'),
      h('b', '', best.score > 0 ? num(best.score) : '—'),
      ...(best.wave > 0 ? [h('em', '', `Oleada ${waveName(best.wave)}`)] : []),
    );
  }

  /** Cada nivel tiñe la interfaz a su manera. */
  private skin(id: LevelId): void {
    this.root.dataset['level'] = id;
  }

  /** Marca el nivel elegido en el menú. */
  setLevel(index: number): void {
    this.skin(LEVELS[index]!.id);
    this.levels.forEach((el, i) => {
      el.classList.toggle('on', i === index);
      el.setAttribute('aria-checked', String(i === index));
    });
  }

  /** El menú espera a que se monte un nivel: el fondo se apaga y el botón lo dice. */
  setLoading(on: boolean): void {
    this.root.classList.toggle('loading', on);
    document.body.classList.toggle('veiled', on);
    setText(this.start.firstElementChild as HTMLElement, on ? 'CARGANDO…' : 'JUGAR');
  }

  setDevice(device: Device): void {
    this.root.dataset['device'] = device;
    this.coach.device = device;
    for (const slot of this.guides) slot.replaceChildren(guide(device));
    this.cursor();
  }

  /** Cruz de precisión solo mientras se apunta con el ratón. */
  private cursor(): void {
    document.body.classList.toggle('aiming', this.screen === 'play' && this.input.device === 'desktop');
  }

  /** Escala los controles y textos al tamaño físico de la pantalla. */
  layout(): void {
    const { innerWidth: w, innerHeight: hgt } = window;
    const k = Math.min(1.4, Math.max(0.84, Math.min(w, hgt) / 390));
    this.root.style.setProperty('--k', k.toFixed(3));
    this.root.classList.toggle('wide', w > hgt);
    this.input.touch.setScale(k);
    this.hudTop = this.hud.top.offsetTop;
    this.bossFloor = this.hud.bossFloor;
  }

  show(screen: Screen): void {
    this.screen = screen;
    this.root.dataset['screen'] = screen;
    this.menu.inert = screen !== 'menu';
    this.pause.inert = screen !== 'pause';
    this.travel.inert = screen !== 'travel';
    this.over.inert = screen !== 'over';
    this.play.inert = screen !== 'play';
    this.cursor();
  }

  /** Baja el telón y cuenta adónde se va. */
  announce({ stage, level, lap }: Turn): void {
    setText(this.stamp.level, `NIVEL ${stage}`);
    this.skin(level.id);
    setTitle(this.stamp.name, level.name);
    setText(this.stamp.text, lap > 0 ? `Vuelta ${lap + 1}: han vuelto todos, y vienen más duros.` : ARRIVALS[level.id]);
    this.show('travel');
  }

  /** Deja el marcador listo para una partida nueva o, con `fresh` a falso, para otro nivel de la misma. */
  begin(fresh = true): void {
    this.skin(this.world.grid.level.id);
    if (fresh) this.hud.reset();
    this.texts.clear();
    this.banner.clear();
    this.intro.clear();
    this.coach.hide();
  }

  gameOver(s: Summary): void {
    this.won = s.won;
    this.over.classList.toggle('new-record', s.record);
    this.over.classList.toggle('won', s.won);
    const [freed, epilogue] = FREED[this.world.grid.level.id];
    setText(this.overNote, s.record ? '¡NUEVO RÉCORD!' : epilogue);
    this.overNote.hidden = !s.won || !this.overNote.textContent;
    setTitle(this.overTitle, s.won ? freed : s.record ? '¡NUEVO RÉCORD!' : 'FIN DE LA PARTIDA');
    const label = s.won ? 'CONTINUAR' : 'REINTENTAR';
    this.again.replaceChildren(icon(s.won ? 'play' : 'retry'), h('span', '', label));
    this.again.setAttribute('aria-label', s.won ? 'Continuar en el siguiente nivel' : 'Reintentar');
    setText(this.rows.wave, waveName(s.wave));
    setText(this.rows.kills, num(s.kills));
    setText(this.rows.chain, s.maxChain > 1 ? `x${s.maxChain}` : '—');
    setText(this.rows.score, num(s.score));
    setText(this.rows.best, num(s.best.score));
    this.show('over');
  }

  /** `real` = tiempo real; `dt` = tiempo de juego (los textos se congelan con el hit-stop). */
  update(dt: number, real: number): void {
    if (this.world.demo) return;
    // Bajo el marcador y, si la hay, bajo la barra del mini-jefe.
    this.texts.top = this.world.robots.boss ? this.bossFloor : this.hudTop + 78;
    this.texts.avoid = this.banner.visible ? this.banner.box : null;
    this.texts.update(dt);
    this.hud.update(real);
    this.banner.update(real);
    this.intro.update(real);
    this.play.classList.toggle('busy', this.banner.visible);
    this.coach.update(real);
    if (this.input.device === 'touch') this.input.touch.render(this.world);
  }

  // ------------------------------------------------------------------ textos

  private subscribe(): void {
    const { bus, player } = this.world;
    const { texts, banner } = this;
    const on: typeof bus.on = (type, fn) => bus.on(type, (e) => {
      if (!this.world.demo) fn(e);
    });

    on('score:add', ({ points, x, z, source }) => {
      if (source === 'robot') texts.spawn(`+${num(points)}`, 'points', x, 1.2, z, 0.9 + Math.min(0.6, points / 4000));
      else if (source === 'fall') {
        const { grid, sectors } = this.world;
        const where = grid.tile(x, z) === Tile.Liquid ? SPLASH[sectors.current.liquid] : '¡AL VACÍO!';
        texts.spawn(`${where} +${num(points)}`, 'overload', x, 1.2, z, 0.85);
      }
      else if (source === 'chain') texts.chainBonus(points);
    });
    on('chain:step', ({ count, x, z }) => texts.chainStep(count, x, z));
    on('chain:end', ({ kills }) => {
      if (kills >= 3) banner.show(FEATS[Math.min(kills, FEATS.length - 1)]!, `${kills} robots de una sola cadena`, 'feat', 1.3);
    });
    on('overload', ({ count, robot }) => texts.spawn(`¡SOBRECARGA! x${count}`, 'overload', robot.x, robot.height + 1.1, robot.z, 1 + 0.07 * Math.min(6, count)));
    on('bomb:stick', ({ bomb }) => {
      const r = bomb.host;
      if (r && r.attached > 1) texts.spawn(`x${r.attached}`, 'stack', r.x, r.height + 0.7, r.z, 0.9 + 0.12 * Math.min(6, r.attached));
    });
    on('bomb:denied', () => {
      this.hud.denied();
      texts.spawn('SIN BOMBAS', 'info', player.x, 2.1, player.z, 0.8);
    });
    on('bomb:lost', ({ bomb: b }) => texts.spawn('PERDIDA', 'info', b.x, 0.8, b.z, 0.8));
    on('robot:spawn', ({ robot }) => this.intro.meet(robot.kind));
    on('robot:hit', ({ robot, blocked }) => {
      if (!blocked || this.world.time - this.lastBlocked < 0.5) return;
      this.lastBlocked = this.world.time;
      texts.spawn('¡BLOQUEADO!', 'info', robot.x, robot.height + 0.9, robot.z);
    });
    on('robot:alert', ({ robot, kind }) => {
      if (kind === 'stun') texts.spawn('¡ATURDIDO!', 'overload', robot.x, robot.height + 1, robot.z);
      else if (kind === 'shatter') texts.spawn('¡CÚPULA ROTA!', 'overload', robot.x, 3.4, robot.z, 1.1);
      else if (kind === 'bare') texts.spawn('¡CORAZA ABIERTA!', 'overload', robot.x, robot.midY + 1.8, robot.z, 1.25);
      else if (kind === 'open') texts.spawn('¡REACTOR ABIERTO!', 'overload', robot.x, robot.midY + 2.4, robot.z, 1.25);
      else if (kind === 'mask') texts.spawn('¡A POR LA MÁSCARA!', 'overload', robot.x, 3, robot.z + 1.5, 1.15);
      else if (kind === 'alarm') texts.spawn('¡ALARMA!', 'bad', robot.x, robot.midY + 1, robot.z, 1.15);
    });
    on('bomb:bat', ({ bomb: b }) => texts.spawn('¡DEVUELTA!', 'bad', b.x, b.y + 1, b.z, 1.1));
    on('bomb:hack', ({ bomb: b }) => texts.spawn('¡PIRATEADA!', 'power', b.x, 1.1, b.z).el.style.setProperty('--tint', css(ROBOTS.hacker.color)));
    on('dome:stop', ({ x, y, z }) => {
      if (this.world.time - this.lastDome < 0.8) return;
      this.lastDome = this.world.time;
      texts.spawn('ENTRA EN LA CÚPULA', 'info', x, y + 0.6, z, 0.9);
    });
    on('power:pick', ({ kind, label, x, z }) => {
      const l = texts.spawn(label, 'power', x, 1.9, z);
      l.el.style.setProperty('--tint', `#${POWERS[kind].color.toString(16).padStart(6, '0')}`);
    });
    on('player:hurt', ({ amount, x, z }) => {
      texts.spawn(`-${Math.round(amount)}`, 'bad', x, 2.2, z, 1.1);
      this.hud.jolt();
    });
    on('player:shield', ({ x, z }) => texts.spawn('¡ESCUDO ROTO!', 'power', x, 2.2, z).el.style.setProperty('--tint', '#2ff0ff'));

    on('sector:enter', ({ sector: s }) => banner.show(s.name, PLACES[s.id], 'place', 2.3, css(s.color)));
    on('wave:start', ({ wave, boss }) => {
      if (!boss) banner.show(`OLEADA ${waveName(wave)}`, TIPS[wave] ?? '', 'wave', TIPS[wave] ? 2.8 : 1.7);
    });
    on('boss:spawn', ({ name }) => banner.show(name, BOSS_TIPS[name] ?? '', 'boss', 3));
    on('boss:kill', ({ name }) => banner.show(`${name} ${name.endsWith('A') ? 'DESTRUIDA' : 'DESTRUIDO'}`, '', 'clear', 2.2));
    on('wave:clear', () => this.intro.hush());
    on('wave:clear', ({ wave, bonus }) => {
      const last = turnOf(wave).stage !== turnOf(wave + 1).stage;
      banner.show(last ? '¡NIVEL SUPERADO!' : '¡OLEADA SUPERADA!', `+${num(bonus)} puntos`, 'clear', last ? 2.4 : 1.9);
    });
    on('sector:seal', () => texts.spawn('SIN SALIDA', 'info', player.x, 2.4, player.z, 1.1));
  }
}
