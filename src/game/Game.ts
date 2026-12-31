import { AudioEngine } from '../audio/AudioEngine';
import { Music } from '../audio/Music';
import { Sfx } from '../audio/Sfx';
import { fxTime } from '../gfx/batches';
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
import { LEVELS } from './level';
import type { Level } from './level';
import { damp } from './math';
import { load, loadBest, save } from './storage';
import { TimeFlow } from './TimeFlow';
import { idleIntent } from './types';
import { World } from './World';

/** `dying` = cámara lenta entre el golpe final y la pantalla de Game Over. */
type Phase = 'menu' | 'play' | 'pause' | 'dying' | 'over';

const STEP = 1 / 60;
/** En móvil, las pantallas de 120 Hz se quedan en 60 FPS: misma fluidez, la mitad de calor. */
const MOBILE_GAP = 10;
/** Oleada del escaparate del menú: en la avenida, variada y sin mini-jefe. */
const DEMO_WAVE = 8;

const paint = (): Promise<void> =>
  new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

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
  private phase: Phase = 'menu';
  private last = 0;
  private dyingFor = 0;
  /** El autopiloto juega la partida real (pruebas de resistencia). */
  autoplay = false;

  /** Arranca por etapas, cediendo el paso al navegador para que la carga se vea avanzar. */
  static async boot(canvas: HTMLCanvasElement, root: HTMLElement, progress: (p: number) => void): Promise<Game> {
    const mobile = matchMedia('(hover: none), (pointer: coarse)').matches;
    const stage = new Stage(canvas, mobile);
    progress(0.2);
    await paint();
    const world = new World();
    const noise = makeNoiseTexture();
    const scenery = new Scenery(stage, LEVELS[0]!, world.sectors.spansOf(LEVELS[0]!), noise);
    stage.scene.add(scenery.root);
    progress(0.55);
    await paint();
    const game = new Game(world, stage, scenery, noise, root);
    progress(0.75);
    await paint();
    await warmUp(stage, game.world, scenery, game.effects, game.draw);
    progress(1);
    game.openMenu();
    return game;
  }

  private constructor(
    readonly world: World, readonly stage: Stage, private scenery: Scenery, private readonly noise: Texture, root: HTMLElement,
  ) {
    this.sceneries.set(scenery.level, scenery);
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
      play: () => this.newGame(),
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.newGame(),
      menu: () => this.openMenu(),
      toggle: (o) => this.toggle(o),
    });

    this.audio.attach(window);
    this.sfx = new Sfx(world, this.audio);
    this.music = new Music(this.audio);
    this.setShake(load('sacudida', true));
    this.syncOptions();

    world.bus.on('player:death', () => {
      if (this.phase !== 'play') return;
      this.phase = 'dying';
      this.dyingFor = 0;
      this.input.active = false;
      stage.rig.mode = 'death';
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
    this.restartWorld(true, DEMO_WAVE - 1);
    this.stage.rig.mode = 'orbit';
    this.ui.setBest(loadBest());
    this.ui.show('menu');
  }

  newGame(fromWave = 0): void {
    this.sfx.click(true);
    this.phase = 'play';
    this.restartWorld(false, fromWave);
    this.stage.rig.mode = 'follow';
    // Un plano general de la ciudad que baja en picado hasta El Bombas.
    this.stage.rig.reveal(this.world.player.x, this.world.player.z - 3);
    this.input.reset();
    this.input.active = true;
    this.music.restart();
    this.ui.begin();
    this.ui.show('play');
  }

  private restartWorld(demo: boolean, fromWave: number): void {
    this.flow.reset();
    this.effects.clear();
    this.world.reset(demo, fromWave);
    this.showLevel(this.world.grid.level);
    this.stage.setMood(MOODS[this.world.sectors.current.id], 1);
    this.stage.rig.settle();
  }

  /** Deja a la vista el escenario de un nivel. */
  private showLevel(level: Level): void {
    let next = this.sceneries.get(level);
    if (!next) {
      next = new Scenery(this.stage, level, this.world.sectors.spansOf(level), this.noise);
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

  private finish(): void {
    this.phase = 'over';
    const { score, waves } = this.world;
    const best = loadBest();
    const record = score.score > best.score;
    const next = { score: Math.max(best.score, score.score), wave: Math.max(best.wave, waves.wave) };
    if (!this.autoplay) save('record', next);
    if (record) this.sfx.record();
    this.ui.gameOver({ wave: waves.wave, kills: score.kills, maxChain: score.maxChain, score: score.score, best: next, record });
  }

  private command(c: Command): void {
    if (c === 'mute') this.toggle('sound');
    else if (c === 'pause') {
      if (this.phase === 'play') this.pause();
      else this.resume();
    } else if (this.phase === 'menu' || this.phase === 'over') this.newGame();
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

    if (this.phase === 'dying') {
      this.dyingFor += real;
      if (this.dyingFor > 1.9) this.finish();
    }

    draw.begin();
    world.draw(draw);
    effects.draw(draw, dt);
    draw.end();
    effects.update(dt, real);
    this.scenery.alarm = damp(this.scenery.alarm, world.robots.boss ? 1 : 0, 2, real);
    stage.setMood(MOODS[world.sectors.current.id], 1 - Math.exp(-1.6 * real));
    stage.rig.roam = damp(stage.rig.roam, world.sectors.guiding && !world.sectors.arrived ? 1 : 0, 1.5, real);
    stage.rig.update(paused ? 0 : real, world.player, world.aim.point.x, world.aim.point.z);
    this.scenery.update(dt);
    ui.update(dt, real);
    stage.render();
  }

  /** La música sigue a la acción: menú, respiro, combate o mini-jefe. */
  private scoreMusic(): void {
    const { music, world } = this;
    music.place = world.sectors.current.id;
    if (this.phase === 'menu' || this.phase === 'over' || this.phase === 'dying') music.level = 0;
    else if (this.phase === 'pause') music.level = 1;
    else music.level = world.robots.boss ? 3 : world.waves.resting ? 1 : 2;
    music.update();
  }
}
