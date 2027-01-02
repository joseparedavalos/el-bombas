import { Group } from 'three';
import { Player } from '../entities/Player';
import type { DrawList } from '../gfx/DrawList';
import { AimSystem } from '../systems/AimSystem';
import { BeltSystem } from '../systems/BeltSystem';
import { BombSystem } from '../systems/BombSystem';
import { CrateSystem } from '../systems/CrateSystem';
import { HazardSystem } from '../systems/HazardSystem';
import { MineSystem } from '../systems/MineSystem';
import { NavField } from '../systems/NavField';
import { PanelSystem } from '../systems/PanelSystem';
import { PowerUpSystem } from '../systems/PowerUpSystem';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { PuddleSystem } from '../systems/PuddleSystem';
import { RobotSystem } from '../systems/RobotSystem';
import { ScoreSystem } from '../systems/ScoreSystem';
import { SectorSystem } from '../systems/SectorSystem';
import { StormSystem } from '../systems/StormSystem';
import { TrainSystem } from '../systems/TrainSystem';
import { WaveSystem } from '../systems/WaveSystem';
import { KITS } from './config';
import { Emitter } from './events';
import type { GameBus } from './events';
import { turnOf } from './level';
import { MapGrid } from './MapGrid';
import type { Intent } from './types';

/**
 * La simulación completa. No conoce la cámara, el audio ni la interfaz: recibe
 * una intención, avanza el tiempo y anuncia lo que pasa por `bus`.
 */
export class World {
  readonly bus: GameBus = new Emitter();
  readonly scene = new Group();
  readonly grid = new MapGrid();
  /** Rutas hacia el jugador. */
  readonly nav = new NavField(this.grid);
  readonly sectors = new SectorSystem(this);
  readonly player = new Player(this);
  readonly aim = new AimSystem(this);
  readonly robots = new RobotSystem(this);
  readonly bombs = new BombSystem(this);
  readonly shots = new ProjectileSystem(this);
  readonly hazards = new HazardSystem(this);
  readonly mines = new MineSystem(this);
  readonly powers = new PowerUpSystem(this);
  readonly crates = new CrateSystem(this);
  readonly belts = new BeltSystem(this);
  readonly storm = new StormSystem(this);
  readonly puddles = new PuddleSystem(this);
  readonly panels = new PanelSystem(this);
  readonly trains = new TrainSystem(this);
  readonly waves = new WaveSystem(this);
  readonly score = new ScoreSystem(this);

  /** Tiempo de juego. No se reinicia entre partidas: también mueve los shaders. */
  time = 0;
  /** Partida de escaparate tras el menú: el jugador no puede morir. */
  demo = false;

  constructor() {
    this.scene.add(this.player.model.root);
  }

  /** Partida nueva, como si ya se hubieran superado `fromWave` oleadas. */
  reset(demo: boolean, fromWave = 0): void {
    this.demo = demo;
    this.player.reset();
    if (!demo) for (const kind of KITS[turnOf(fromWave + 1).level.index]!) this.player.apply(kind);
    this.score.reset();
    this.travel(fromWave);
  }

  /** Deja al jugador, con lo que lleve ganado, ante la oleada que toca y en su nivel. */
  travel(fromWave: number): void {
    this.robots.reset();
    this.bombs.reset();
    this.shots.reset();
    this.hazards.reset();
    this.mines.reset();
    this.powers.reset();
    this.grid.load(turnOf(fromWave + 1).level);
    this.sectors.reset(fromWave);
    this.puddles.reset();
    this.panels.reset();
    this.trains.reset();
    // Se empieza en el distrito de la oleada que toca, un poco por debajo del centro.
    const { x, z } = this.sectors.target;
    const at = this.grid.ground({ x, z: z + 2.2 }, 0.45);
    this.player.place(at.x, at.z);
    this.crates.reset();
    this.aim.reset();
    this.waves.start(fromWave);
    this.player.animate(0);
  }

  step(dt: number, intent: Intent): void {
    this.time += dt;
    this.player.update(dt, intent);
    this.nav.update(this.player.x, this.player.z);
    this.aim.update(dt, intent.aim, intent.throwBomb);
    if (this.player.alive) {
      if (intent.throwBomb) this.bombs.requestThrow();
      if (intent.detonate) this.bombs.detonateAll();
    }
    this.robots.update(dt);
    this.belts.update(dt);
    this.trains.update(dt);
    this.bombs.update(dt);
    this.shots.update(dt);
    this.storm.update(dt);
    this.hazards.update(dt);
    this.puddles.update(dt);
    this.panels.update(dt);
    this.mines.update(dt);
    this.crates.update(dt);
    this.powers.update(dt);
    this.sectors.update(dt);
    this.waves.update(dt);
    this.score.update(dt);
  }

  /** Poses de los modelos: una vez por fotograma, no por subpaso. */
  animate(dt: number): void {
    this.player.animate(dt);
    this.robots.animate(dt);
  }

  draw(d: DrawList): void {
    this.sectors.draw(d);
    this.panels.draw(d);
    this.trains.draw(d);
    this.crates.draw(d);
    this.mines.draw(d);
    this.powers.draw(d);
    this.hazards.draw(d);
    this.robots.draw(d);
    this.bombs.draw(d);
    this.shots.draw(d);
    this.player.draw(d);
    this.aim.draw(d);
  }
}
