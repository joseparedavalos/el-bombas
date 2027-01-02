import { AudioEngine } from '../audio/AudioEngine';
import { Music } from '../audio/Music';
import { Sfx } from '../audio/Sfx';
import { fxBeat, fxTime } from '../gfx/batches';
import { DrawList } from '../gfx/DrawList';
import { Effects } from '../gfx/Effects';
import { MOODS } from '../gfx/scenery/mood';
import { Scenery } from '../gfx/scenery/Scenery';
import { Stage } from '../gfx/Stage';
import { makeNoiseTexture } from '../gfx/textures';
import { warmUp } from '../gfx/warmup';
import { Autopilot } from '../input/Autopilot';
import { InputManager } from '../input/InputManager';
import type { Command } from '../input/InputManager';
import type { Texture } from 'three';
import { UI } from '../ui/UI';
import type { Option } from '../ui/UI';
import { BEAT } from './config';
import { firstWave, LEVELS, turnOf } from './level';
import type { Level } from './level';
import { clamp, damp } from './math';
import { load, loadBest, save } from './storage';
import { TimeFlow } from './TimeFlow';
import { idleIntent } from './types';
import { World } from './World';

/**
 * `dying` = cámara lenta entre el golpe final y la pantalla de Game Over;
 * `leaving` = la nave despega con El Bombas dentro; `travel` = telón echado
 * mientras se prepara el nivel siguiente.
 */
type Phase = 'menu' | 'play' | 'pause' | 'dying' | 'over' | 'leaving' | 'travel';

const STEP = 1 / 60;
/** En móvil, las pantallas de 120 Hz se quedan en 60 FPS: misma fluidez, la mitad de calor. */
const MOBILE_GAP = 10;
/** Oleada del escaparate del menú en cada nivel: en la avenida y en el reactor, variadas y sin mini-jefe. */
const DEMO_WAVES = [8, 14, 17];
/** Segundos desde que se sube a la nave hasta que baja el telón. */
const TAKEOFF = 2.5;
/** Milisegundos: lo que tarda el telón (o el fondo del menú) en taparlo todo y lo que se deja leer. */
const CURTAIN = 380;
const CARD = 2600;

const paint = (): Promise<void> =>
  new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, Math.max(0, ms)));

/** Une todas las piezas y lleva el ciclo de la partida. */
export class Game {
  readonly flow = new TimeFlow();
  readonly audio = new AudioEngine();
  readonly input: InputManager;
  readonly ui: UI;
  readonly effects: Effects;
  private readonly sfx: Sfx;
  private readonly music: Music;
  private readonly draw: DrawList;
  private readonly bot = new Autopilot(0.12);
  private readonly idle = idleIntent();
  /** Escenarios ya construidos: cada nivel se levanta la primera vez que hace falta. */
  private readonly sceneries = new Map<Level, Scenery>();
  private scenery!: Scenery;
  /** Nivel en el que se colocó la cámara por última vez. */
  private settled: Level | null = null;
  private phase: Phase = 'menu';
  private last = 0;
  /** Segundos que lleva la fase en curso (solo `dying` y `leaving`). */
  private clock = 0;
  /** Índice del nivel elegido en el menú. */
  private chosen = clamp(Math.round(load('nivel', 0)) || 0, 0, LEVELS.length - 1);
  /** Se está montando un nivel: el bucle no dibuja. */
  private loading = false;
  /** Han pulsado JUGAR mientras se montaba. */
  private eager = false;
  /** La demo del menú ha llegado al final de su nivel. */
  private demoOver = false;
  /** La partida ha terminado bien: se puede seguir en el nivel siguiente. */
  private won = false;
  /** El autopiloto juega la partida real (pruebas de resistencia). */
  autoplay = false;

  /** Arranca por etapas, cediendo el paso al navegador para que la carga se vea avanzar. */
  static async boot(canvas: HTMLCanvasElement, root: HTMLElement, progress: (p: number) => void): Promise<Game> {
    const mobile = matchMedia('(hover: none), (pointer: coarse)').matches;
    const stage = new Stage(canvas, mobile);
    progress(0.2);
    await paint();
    const game = new Game(new World(), stage, makeNoiseTexture(), root);
    progress(0.35);
    await paint();
    await game.raise(LEVELS[game.chosen]!, () => progress(0.7));
    progress(1);
    game.openMenu();
    return game;
  }

  private constructor(readonly world: World, readonly stage: Stage, private readonly noise: Texture, root: HTMLElement) {
    this.draw = new DrawList(noise);
    stage.scene.add(world.scene, this.draw.root);
    this.effects = new Effects(world, stage, this.flow, noise);

    this.input = new InputManager(
      stage.canvas,
      (px, py) => {
        const floor = stage.pick(px, py, 0);
        const body = stage.pick(px, py, 0.9);
        return floor && body && { x: floor.x, z: floor.z, bodyX: body.x, bodyZ: body.z };
      },
      (c) => this.command(c),
      (d) => {
        stage.rig.thumbs = d === 'touch';
        this.ui.setDevice(d);
      },
    );
    stage.rig.thumbs = this.input.device === 'touch';
    this.ui = new UI(root, world, stage, this.input, {
      play: () => this.play(),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.retry(),
      next: () => void this.travel(),
      menu: () => this.openMenu(),
      choose: (level) => void this.choose(level),
      toggle: (o) => this.toggle(o),
    });
    this.ui.setLevel(this.chosen);

    this.audio.attach(window);
    this.sfx = new Sfx(world, this.audio);
    this.music = new Music(this.audio);
    this.setShake(load('sacudida', true));
    this.syncOptions();

    world.bus.on('player:death', () => {
      if (this.phase !== 'play') return;
      this.phase = 'dying';
      this.clock = 0;
      this.input.active = false;
      stage.rig.mode = 'death';
    });
    world.bus.on('level:leave', ({ level }) => {
      if (this.phase === 'menu') this.demoOver = true;
      if (this.phase !== 'play') return;
      this.input.active = false;
      if (level.exit) this.board(level);
      else if (this.autoplay) void this.travel();
      else this.finish(true);
    });

    // Con el Shogun se va la luz de la ciudad entera.
    world.bus.on('boss:kill', ({ robot }) => {
      if (robot.kind === 'shogun') this.scenery.cut(robot.x, robot.z, (on) => this.sfx.cityLights(on));
    });

    addEventListener('resize', () => this.ui.layout());
    // Nadie quiere volver de una notificación y encontrarse muerto.
    addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      else stage.stale = true;
    });
    stage.canvas.addEventListener('webglcontextlost', () => this.pause());
  }

  // ----------------------------------------------------------------- estados

  private openMenu(): void {
    this.phase = 'menu';
    this.input.active = false;
    this.world.reset(true, DEMO_WAVES[this.chosen]! - 1);
    this.settle();
    this.stage.rig.mode = 'orbit';
    this.ui.setBest(loadBest());
    this.ui.show('menu');
  }

  /** Cambia el nivel en el que se empieza. El menú lo enseña de fondo en cuanto está montado. */
  private async choose(index: number): Promise<void> {
    if (this.loading || this.phase !== 'menu' || index === this.chosen) return;
    this.chosen = index;
    save('nivel', index);
    this.sfx.click();
    this.ui.setLevel(index);
    const level = LEVELS[index]!;
    if (!this.sceneries.has(level)) {
      this.loading = true;
      this.eager = false;
      this.ui.setLoading(true);
      await sleep(CURTAIN);
      await this.raise(level);
      this.loading = false;
      this.ui.setLoading(false);
    }
    if (this.eager) this.play();
    else this.openMenu();
  }

  /** JUGAR: desde la primera oleada del nivel elegido. */
  private play(): void {
    this.eager = this.loading;
    if (!this.loading) this.newGame(firstWave(LEVELS[this.chosen]!) - 1);
  }

  /** REINTENTAR: desde el principio del nivel en el que se estaba. */
  private retry(): void {
    this.newGame(firstWave(this.world.grid.level) - 1);
  }

  /** Partida nueva, como si ya se hubieran superado `fromWave` oleadas. */
  newGame(fromWave = 0): void {
    this.sfx.click(true);
    this.world.reset(false, fromWave);
    this.settle();
    this.music.restart();
    this.ui.begin();
    this.enter();
  }

  /** El mundo acaba de cambiar de sitio: escenario, luz y cámara lo siguen sin transición. */
  private settle(): void {
    const { rig } = this.stage;
    const { player, grid: { level }, sectors } = this.world;
    this.flow.reset();
    this.effects.clear();
    this.won = this.demoOver = false;
    this.showLevel(level);
    this.scenery.reset();
    this.stage.setMood(MOODS[sectors.current.id], 1);
    rig.settle();
    // A otro nivel se llega de golpe: la cámara no cruza el vacío que hay entre los dos.
    if (level !== this.settled) rig.focus.set(player.x, 0, player.z);
    this.settled = level;
  }

  /** A jugar, con un plano general que baja en picado hasta El Bombas. */
  private enter(): void {
    const { rig } = this.stage;
    this.phase = 'play';
    rig.mode = 'follow';
    rig.reveal(this.world.player.x, this.world.player.z - 3);
    if (this.world.grid.level.id === 'barrio') {
      this.effects.disturb(1);
      this.sfx.jam();
    }
    this.input.reset();
    this.input.active = true;
    this.ui.show('play');
    // Si se ha ido a otra pestaña mientras se cargaba, le espera en pausa.
    if (document.hidden) this.pause();
  }

  /** Sube a la nave, que despega hacia el nivel siguiente. */
  private board(level: Level): void {
    this.phase = 'leaving';
    this.clock = 0;
    this.input.reset();
    this.world.player.board();
    const { vessel: { kind, x, z } } = level.exit!;
    // La nave se va hacia el oeste; la cápsula, hacia el norte.
    if (kind === 'nave') this.stage.rig.glanceAt(x - 4, z, TAKEOFF * 2);
    else this.stage.rig.glanceAt(x, z - 3, TAKEOFF * 2);
  }

  /** Telón, montaje del nivel que toca y llegada, con todo lo que el jugador lleve ganado. */
  private async travel(): Promise<void> {
    if (this.phase === 'travel') return;
    const { world, ui } = this;
    const cleared = world.waves.wave;
    const turn = turnOf(cleared + 1);
    this.phase = 'travel';
    this.input.active = false;
    this.sfx.travel();
    ui.announce(turn);
    const since = performance.now();
    await sleep(CURTAIN);
    this.loading = true;
    await this.raise(turn.level);
    world.travel(cleared);
    this.settle();
    ui.begin(false);
    await sleep(CARD - (performance.now() - since));
    this.loading = false;
    this.enter();
  }

  /**
   * Monta el escenario de un nivel la primera vez que hace falta y lo deja todo
   * en la GPU. El mundo queda en ese nivel, sin preparar: luego toca `reset` o `travel`.
   */
  private async raise(level: Level, built: () => void = () => {}): Promise<void> {
    if (this.sceneries.has(level)) return;
    this.showLevel(level);
    built();
    await paint();
    await warmUp(this.stage, this.world, this.scenery, this.effects, this.draw);
  }

  /** Deja a la vista el escenario de un nivel. */
  private showLevel(level: Level): void {
    let next = this.sceneries.get(level);
    if (!next) {
      next = new Scenery(this.stage, level, this.world.sectors.spansOf(level), this.world.puddles.charge, this.noise);
      this.sceneries.set(level, next);
      this.stage.scene.add(next.root);
    }
    for (const s of this.sceneries.values()) s.root.visible = s === next;
    this.scenery = next;
  }

  pause(): void {
    if (this.phase !== 'play') return;
    this.phase = 'pause';
    this.input.active = false;
    this.input.reset();
    this.ui.show('pause');
  }

  private resume(): void {
    if (this.phase !== 'pause') return;
    // Si el navegador no devuelve la GPU, seguir a ciegas no sirve: se empieza de nuevo.
    if (this.stage.lost) return location.reload();
    this.sfx.click();
    this.phase = 'play';
    this.input.reset();
    this.input.active = true;
    this.ui.show('play');
  }

  /** Fin de la partida: por haber caído o por haber terminado el último nivel. */
  private finish(won = false): void {
    this.phase = 'over';
    this.won = won;
    const { score, waves } = this.world;
    const best = loadBest();
    const record = score.score > best.score;
    const next = { score: Math.max(best.score, score.score), wave: Math.max(best.wave, waves.wave) };
    if (!this.autoplay) save('record', next);
    if (record || won) this.sfx.record();
    this.ui.gameOver({ won, wave: waves.wave, kills: score.kills, maxChain: score.maxChain, score: score.score, best: next, record });
  }

  private command(c: Command): void {
    if (c === 'mute') this.toggle('sound');
    else if (c === 'pause') {
      if (this.phase === 'play') this.pause();
      else this.resume();
    } else if (this.phase === 'menu') this.play();
    else if (this.phase === 'over') void (this.won ? this.travel() : this.retry());
    else if (this.phase === 'pause') this.resume();
  }

  private toggle(option: Option): void {
    const { audio, stage } = this;
    if (option === 'sound') audio.muted = !audio.muted;
    else if (option === 'music') audio.musicOn = !audio.musicOn;
    else {
      this.setShake(stage.rig.shakeScale === 0);
      save('sacudida', stage.rig.shakeScale > 0);
      stage.rig.addTrauma(0.5);
    }
    this.syncOptions();
    this.sfx.click();
  }

  /** Una sola opción para la sacudida de cámara y la vibración del teléfono. */
  private setShake(on: boolean): void {
    this.stage.rig.shakeScale = on ? 1 : 0;
    this.input.haptics = on;
  }

  private syncOptions(): void {
    this.ui.setOption('sound', !this.audio.muted);
    this.ui.setOption('music', this.audio.musicOn);
    this.ui.setOption('shake', this.stage.rig.shakeScale > 0);
  }

  // ------------------------------------------------------------------- bucle

  start(): void {
    this.last = performance.now();
    const loop = (now: number): void => {
      requestAnimationFrame(loop);
      const ms = now - this.last;
      if (this.stage.mobile && ms < MOBILE_GAP) return;
      this.last = now;
      if (document.hidden) return;
      if (this.loading) {
        this.scoreMusic();
        return;
      }
      // En pausa apenas se dibuja: esos fotogramas no dicen nada del rendimiento.
      if (this.phase !== 'pause') this.stage.governor.sample(ms);
      this.frame(Math.min(ms / 1000, 0.05));
    };
    requestAnimationFrame(loop);
  }

  /** Un fotograma completo. `real` = segundos transcurridos en el mundo real. */
  frame(real: number): void {
    const { world, stage, effects, draw, ui } = this;
    stage.resize();
    const paused = this.phase === 'pause';
    const fade = stage.post.fade;
    fade.value = damp(fade.value, paused ? 1 : this.phase === 'over' ? 0.45 : 0, 9, real);
    this.scoreMusic();
    // En pausa la imagen queda quieta: no hace falta gastar batería redibujándola.
    if (paused && fade.value > 0.995 && !stage.stale) return;

    const dt = paused ? 0 : this.flow.advance(real);
    if (dt > 0) {
      const intent = this.phase === 'menu' || this.autoplay
        ? this.bot.update(world, dt)
        : this.phase === 'play' ? this.input.sample() : this.idle;
      const steps = Math.max(1, Math.ceil(dt / STEP - 0.1));
      for (let i = 0; i < steps; i++) {
        world.step(dt / steps, intent);
        intent.throwBomb = intent.detonate = intent.dash = false;
      }
      world.animate(dt);
    }
    fxTime.value = world.time;
    // Sin sonido, lo que baila sigue el tempo de la pista.
    fxBeat.value = this.music.beat ?? (world.time * BEAT.bpm) / 60;

    if (this.demoOver) this.openMenu();
    if (this.phase === 'dying' || this.phase === 'leaving') this.clock += real;
    if (this.phase === 'dying' && this.clock > 1.9) this.finish();
    if (this.phase === 'leaving') {
      this.scenery.lift = this.clock;
      if (this.clock > TAKEOFF) void this.travel();
    }

    draw.begin();
    world.draw(draw);
    effects.draw(draw, dt);
    draw.end();
    effects.update(dt, real);
    this.scenery.alarm = damp(this.scenery.alarm, world.robots.boss ? 1 : 0, 2, real);
    stage.setMood(this.scenery.mood ?? MOODS[world.sectors.current.id], 1 - Math.exp((this.scenery.mood ? -3 : -1.6) * real));
    stage.rig.roam = damp(stage.rig.roam, world.sectors.guiding && !world.sectors.arrived ? 1 : 0, 1.5, real);
    stage.rig.gaze = world.robots.boss?.gaze ?? null;
    stage.rig.update(paused ? 0 : real, world.player, world.aim.point.x, world.aim.point.z);
    this.scenery.update(dt);
    ui.update(dt, real);
    stage.render();
  }

  /** La música sigue a la acción: menú, respiro, combate o mini-jefe. */
  private scoreMusic(): void {
    const { music, world, phase } = this;
    music.place = world.sectors.current.id;
    music.stage = world.grid.level.id;
    if (phase === 'menu' || phase === 'over' || phase === 'dying' || phase === 'travel') music.level = 0;
    else if (phase === 'pause' || phase === 'leaving') music.level = 1;
    else music.level = world.robots.boss ? 3 : world.waves.resting ? 1 : 2;
    music.update();
  }
}
