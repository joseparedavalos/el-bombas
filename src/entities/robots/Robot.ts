import { ELITE, ROBOTS, WAVES, isBossKind, isLimbKind } from '../../game/config';
import type { RobotKind, RobotStats } from '../../game/config';
import { HALF_D, HALF_W, Solid } from '../../game/level';
import { Mask } from '../../game/MapGrid';
import type { Vec2 } from '../../game/MapGrid';
import type { AlertKind } from '../../game/events';
import { clamp, clamp01, damp, easeOutBack, headingOf, turnToward } from '../../game/math';
import type { World } from '../../game/World';
import { Mark } from '../../gfx/batches';
import type { RGB } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import { acquireRobotModel, releaseRobotModel } from '../../gfx/models/robots';
import type { RobotModel } from '../../gfx/models/robots';
import type { Blast } from '../../systems/BombSystem';
import type { Bomb } from '../Bomb';

const GOLD = rgb(ELITE.color);
/** Lo que tarda en perderse de vista quien cae por un borde. */
const PLUNGE = 0.95;
/** Frenado del empuje: un impulso `v` desplaza `v / DRAG` metros. */
const DRAG = 7;
/** Con el borde a menos de esto, la onda expansiva lo tira. */
const OVERBOARD = 1.6;

/** Base común: vida, portal de aparición, inercia, caídas, destello de daño y barra. */
export abstract class Robot implements Vec2 {
  readonly model: RobotModel;
  readonly boss: boolean;
  /** Pieza del cuerpo de un jefe: no cuenta como enemigo suelto. */
  readonly part: boolean;
  readonly radius: number;
  readonly height: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly tint: RGB;

  vx = 0;
  vz = 0;
  hp: number;
  heading = 0;
  alive = true;
  age = 0;
  /** Tiempo que le queda al portal; hasta entonces es intocable. */
  spawnIn: number;
  /** Bombas que lleva pegadas (lo escribe BombSystem). */
  attached = 0;
  /** Altura del centro del cuerpo: punto de impacto de la mira y las bombas. */
  midY: number;
  /** Radio de la cúpula que lo rodea y que para lo que llegue de fuera; 0 = no lleva. */
  dome = 0;
  /** Radio en el que atrae las bombas que pasan volando; 0 = no atrae. */
  lure = 0;
  /** Solo es luz: no empuja a nadie y las bombas lo atraviesan (y lo deshacen). */
  readonly phantom: boolean = false;
  /** Cuerpo alargado: metros que se extiende su eje por delante y por detrás del centro; 0 = es redondo. */
  readonly spine: number = 0;

  protected readonly steer: Vec2 = { x: 0, z: 0 };
  protected flash = 0;
  /** Altura a la que está el cuerpo respecto al suelo; negativa = enterrado. */
  protected elevation = 0;
  protected readonly flying: boolean = false;
  protected readonly heavy: boolean = false;
  /** Pasa por encima de cajas y barriles sin romperlos. */
  protected readonly climbs: boolean = false;
  /** 1 = lo empuja cualquier cosa; 0 = ni se inmuta. */
  protected readonly pushable: number = 1;
  /** En pleno salto: solo lo detienen los muros. */
  protected airborne = false;
  /** Segundos que le quedan tieso por una descarga. */
  protected jolt = 0;

  private readonly spawnTime: number;
  private knockX = 0;
  private knockZ = 0;
  /** Segundos que lleva cayendo; 0 = con los pies en el suelo. */
  private plunge = 0;
  private stray = 0;
  private hpLag = 1;
  private barTime = 0;

  constructor(
    protected readonly world: World,
    readonly kind: RobotKind,
    public x: number,
    public z: number,
    readonly elite: boolean,
    hpScale: number,
  ) {
    const s: RobotStats = ROBOTS[kind];
    this.boss = isBossKind(kind);
    this.part = isLimbKind(kind);
    const scale = elite ? ELITE.scale : 1;
    this.radius = s.radius * scale;
    this.height = s.height * scale;
    this.maxHp = this.hp = s.hp * hpScale * (elite ? ELITE.hp : 1);
    this.speed = s.speed * (elite ? ELITE.speed : 1) * world.robots.speedScale;
    this.tint = rgb(elite ? ELITE.color : s.color);
    this.midY = this.height * 0.55;
    this.spawnTime = this.boss ? 2.1 : WAVES.spawnTime;
    this.spawnIn = this.spawnTime;
    this.model = acquireRobotModel(kind, elite);
    this.model.root.visible = false;
    world.scene.add(this.model.root);
    this.heading = this.toPlayer();
  }

  /** Está en la pelea, se le pueda alcanzar o no: sus ataques siguen adelante. */
  get able(): boolean {
    return this.alive && this.spawnIn <= 0 && this.plunge === 0;
  }

  /** ¿Se le puede apuntar, pegar y herir? */
  get active(): boolean {
    return this.able;
  }

  /** Tiene los pies en el suelo. */
  get grounded(): boolean {
    return !this.flying && !this.airborne;
  }

  /** Metros desde un punto hasta su centro o, si es alargado, hasta su eje. */
  distTo(x: number, z: number): number {
    const dx = x - this.x;
    const dz = z - this.z;
    if (this.spine === 0) return Math.hypot(dx, dz);
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const along = clamp(dx * s + dz * c, -this.spine, this.spine);
    return Math.hypot(dx - s * along, dz - c * along);
  }

  /** Camuflado: la mira no lo fija sola. */
  get hidden(): boolean {
    return false;
  }

  /** Acorazado: mejor apuntar a otra cosa mientras la haya. */
  get tough(): boolean {
    return false;
  }

  /** Va camino del fondo: ya no cuenta para nadie. */
  get falling(): boolean {
    return this.plunge > 0;
  }

  protected abstract think(dt: number): void;
  protected abstract pose(dt: number): void;

  /** Parte del daño de una explosión que atraviesa su blindaje. `host` = la bomba la llevaba pegada. */
  guard(_blast: Blast, _host: boolean): number {
    return 1;
  }

  /** Una explosión le alcanza donde no se le puede herir (bajo tierra…). */
  disturb(_blast: Blast): void {}

  /** Lo que encaja su cúpula. */
  absorb(_amount: number): void {}

  /** Va agarrado al jugador: solo un dash se lo quita de encima. */
  get clinging(): boolean {
    return false;
  }

  /** ¿Es peligroso pisar aquí por algo que haya dejado a su paso? Lo usa el autopiloto. */
  threatens(_x: number, _z: number, _margin: number): boolean {
    return false;
  }

  /** ¿Devuelve de un golpe esta bomba que le llega por el aire? */
  parries(_bomb: Bomb): boolean {
    return false;
  }

  /** Lo que ocurre al morir (el Kamikaze estalla…). */
  protected onDeath(_depth: number, _chain: number): void {}

  drawExtra(_d: DrawList): void {}

  // ------------------------------------------------------------- simulación

  update(dt: number): void {
    this.age += dt;
    if (this.plunge > 0) {
      this.plunge += dt;
      this.x += this.knockX * dt;
      this.z += this.knockZ * dt;
      this.midY = this.height * 0.55 + this.drop;
      if (this.plunge > PLUNGE) this.alive = false;
      return;
    }
    if (this.spawnIn > 0) {
      this.spawnIn -= dt;
      this.heading = this.toPlayer();
      if (this.spawnIn <= 0) this.world.bus.emit('robot:spawn', { robot: this });
      return;
    }
    if (this.jolt > 0) {
      this.jolt -= dt;
      this.drive(0, 0, 9, dt);
    } else this.think(dt);
    if (this.alive) this.move(dt);
  }

  /** Una descarga lo deja tieso. A los jefes ni les hace cosquillas. */
  shock(seconds: number): void {
    if (!this.boss && !this.part) this.jolt = Math.max(this.jolt, seconds);
  }

  protected move(dt: number): void {
    this.knockX = damp(this.knockX, 0, DRAG, dt);
    this.knockZ = damp(this.knockZ, 0, DRAG, dt);
    this.x += (this.vx + this.knockX) * dt;
    this.z += (this.vz + this.knockZ) * dt;
    if (this.flying) {
      this.x = clamp(this.x, -HALF_W, HALF_W);
      this.z = clamp(this.z, -HALF_D, HALF_D);
    } else this.walk();
    // Quien se queda muy atrás se teletransporta: la pelea no se enfría.
    this.stray = this.world.sectors.strayed(this.x, this.z) ? this.stray + dt : 0;
    if (this.stray > (this.boss ? 4 : 1.8)) this.recall();
  }

  private walk(): void {
    const { grid, crates } = this.world;
    if (this.heavy) crates.crush(this.x, this.z, this.radius);
    // Una onda expansiva puede sacarlo por el borde; su propio pie, nunca.
    const tossed = !this.boss && Math.hypot(this.knockX, this.knockZ) > 2.4;
    const mask = this.airborne ? Mask.Leap : tossed ? Mask.Tossed : this.heavy || this.climbs ? Mask.Heavy : Mask.Walk;
    this.onWall(grid.resolve(this, this.radius, mask) !== 0);
    if (this.airborne || !grid.hollow(this.x, this.z)) return;
    if (this.boss) grid.ground(this, this.radius);
    else this.fall();
  }

  protected onWall(_hit: boolean): void {}

  private fall(): void {
    this.plunge = 1e-3;
    const speed = Math.hypot(this.knockX, this.knockZ) || 1;
    this.knockX *= 3 / speed;
    this.knockZ *= 3 / speed;
    this.world.bus.emit('robot:kill', { robot: this, chainDepth: 0, x: this.x, z: this.z, fell: true });
  }

  /** Altura respecto al suelo mientras cae. */
  private get drop(): number {
    return -13 * this.plunge * this.plunge;
  }

  private recall(): void {
    const at = this.world.sectors.spot(this.boss ? 8 : 10, this.boss);
    this.x = at.x;
    this.z = at.z;
    this.vx = this.vz = this.knockX = this.knockZ = this.stray = 0;
    this.spawnIn = this.spawnTime;
    this.onRecall();
  }

  /** Al teletransportarse se olvida del ataque que tuviera a medias. */
  protected onRecall(): void {}

  push(dx: number, dz: number): void {
    this.knockX += dx * this.pushable;
    this.knockZ += dz * this.pushable;
  }

  /** Separación entre cuerpos: desplazamiento directo, repartido por peso. */
  nudge(dx: number, dz: number): void {
    this.x += dx;
    this.z += dz;
  }

  get weight(): number {
    return this.boss || this.part ? 30 : this.heavy ? 6 : 1;
  }

  /** Devuelve true si el golpe lo destruye. */
  damage(amount: number, fromX: number, fromZ: number, depth: number, chain: number, blocked: boolean): boolean {
    if (!this.able) return false;
    this.hp -= amount;
    this.barTime = 2.6;
    if (!blocked) {
      this.flash = 1;
      const dx = this.x - fromX;
      const dz = this.z - fromZ;
      const l = Math.hypot(dx, dz) || 1;
      const kick = Math.max(5.6 + Math.min(4.4, amount * 0.028), this.overboard(dx / l, dz / l));
      this.push((dx / l) * kick, (dz / l) * kick);
    }
    this.world.bus.emit('robot:hit', { robot: this, amount, blocked });
    if (this.hp > 0) return false;
    this.kill(depth, chain);
    return true;
  }

  /**
   * Empuje que hace falta para que la onda lo tire por un borde que tenga a la
   * espalda; 0 si no lo hay. Los bordes son un arma: conviene que se note.
   */
  private overboard(dx: number, dz: number): number {
    const { grid } = this.world;
    for (let d = 0.5; d <= OVERBOARD; d += 0.5) {
      const x = this.x + dx * d;
      const z = this.z + dz * d;
      if (grid.hollow(x, z)) return (d + 0.6) * DRAG;
      if (grid.solidAt(x, z) !== Solid.Empty) return 0;
    }
    return 0;
  }

  kill(depth: number, chain: number): void {
    if (!this.alive) return;
    this.alive = false;
    this.world.bus.emit('robot:kill', { robot: this, chainDepth: depth, x: this.x, z: this.z, fell: false });
    this.onDeath(depth, chain);
  }

  /** Lo repara un aliado. */
  mend(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.barTime = Math.max(this.barTime, 0.6);
  }

  dispose(): void {
    this.alive = false;
    releaseRobotModel(this.model);
  }

  // ------------------------------------------------------------------ ayudas

  protected toPlayer(): number {
    const p = this.world.player;
    return headingOf(p.x - this.x, p.z - this.z);
  }

  protected distToPlayer(): number {
    const p = this.world.player;
    return Math.hypot(p.x - this.x, p.z - this.z);
  }

  protected face(angle: number, rate: number, dt: number): void {
    this.heading = turnToward(this.heading, angle, rate * dt);
  }

  /** Acelera hacia la velocidad pedida. */
  protected drive(vx: number, vz: number, accel: number, dt: number): void {
    this.vx = damp(this.vx, vx, accel, dt);
    this.vz = damp(this.vz, vz, accel, dt);
  }

  /** Avanza hacia el jugador esquivando obstáculos. */
  protected chase(speed: number, accel: number, dt: number): void {
    const p = this.world.player;
    this.world.nav.steer(this.steer, this.x, this.z, p.x, p.z, this.radius, this.heavy || this.climbs);
    this.drive(this.steer.x * speed, this.steer.z * speed, accel, dt);
  }

  /** Anuncia un ataque o un gesto: de aquí salen sonido y efectos. */
  protected alert(kind: AlertKind): void {
    this.world.bus.emit('robot:alert', { robot: this, kind });
  }

  /** ¿Hay línea de tiro a la altura `y`? */
  protected sees(y = 1.2): boolean {
    const p = this.world.player;
    return this.world.grid.raycast(this.x, this.z, p.x, p.z, Mask.Sight, y) === 1;
  }

  /**
   * Se mantiene entre `near` y `far` metros del jugador, con vista, y se
   * desplaza de lado hacia `side` (±1). Devuelve si está en posición de tiro.
   */
  protected hold(near: number, far: number, side: number, accel: number, dt: number): boolean {
    const dist = this.distToPlayer();
    const sees = this.sees();
    if (!sees || dist > far + 2.5) {
      this.chase(this.speed, accel, dt);
      return false;
    }
    const a = this.toPlayer();
    const back = dist < near ? -1.25 : dist > far ? 0.8 : 0;
    const s = Math.sin(a);
    const c = Math.cos(a);
    this.drive((s * back + c * side * 0.75) * this.speed, (c * back - s * side * 0.75) * this.speed, accel, dt);
    return true;
  }

  /**
   * Hasta dónde puede lanzarse de frente, `want` metros como mucho, para caer
   * sobre suelo firme; 0 si no hay dónde.
   */
  protected lunge(want: number): number {
    const { grid } = this.world;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const wall = grid.raycast(this.x, this.z, this.x + s * want, this.z + c * want, Mask.Leap) * want;
    for (let d = Math.min(want, wall - 0.5); d > 1.6; d -= 0.3) {
      if (grid.raycast(this.x + s * d, this.z + c * d, this.x + s * (d + 0.4), this.z + c * (d + 0.4), Mask.Walk) === 1
        && !grid.hollow(this.x + s * d, this.z + c * d)) return d;
    }
    return 0;
  }

  // ------------------------------------------------------------------ dibujo

  animate(dt: number): void {
    const root = this.model.root;
    root.position.set(this.x, this.drop + this.elevation, this.z);
    root.rotation.set(this.plunge * 2.6, this.heading, this.plunge * 1.7);
    const base = this.elite ? ELITE.scale : 1;
    if (this.spawnIn > 0) {
      const k = 1 - this.spawnIn / (this.spawnTime * 0.34);
      root.visible = k > 0;
      if (k > 0) {
        const s = Math.max(0.02, easeOutBack(k)) * base;
        root.scale.set(s, s * (2 - Math.min(1, k)), s);
        this.model.mat.flash = 1 - k;
      }
      this.pose(dt);
      return;
    }
    root.visible = true;
    root.scale.setScalar(base);
    this.flash = Math.max(0, this.flash - dt * 7.5);
    this.model.mat.flash = this.jolt > 0 ? Math.max(this.flash, Math.random() * 0.7) : this.flash;
    this.hpLag = damp(this.hpLag, clamp01(this.hp / this.maxHp), 5, dt);
    this.barTime = Math.max(0, this.barTime - dt);
    this.pose(dt);
  }

  draw(d: DrawList): void {
    if (this.plunge > 0) return;
    if (this.spawnIn > 0) {
      const k = 1 - this.spawnIn / this.spawnTime;
      const r = this.radius + 0.7;
      d.markers.ring(Mark.Spawn, this.x, this.z, r, this.tint, 0.95, k);
      d.beams.line(0, this.x, 0, this.z, this.x, 5 + 3 * k, this.z, r * 0.6 * (1 - k * 0.5), this.tint, 0.12 + 0.4 * k);
      return;
    }
    // Bajo tierra solo deja ver lo que él mismo quiera enseñar.
    if (!this.active) {
      this.drawExtra(d);
      return;
    }
    if (!this.phantom && !this.world.grid.hollow(this.x, this.z)) {
      const a = this.hidden ? 0.16 : this.flying ? 0.45 : 0.6;
      d.stains.shadow(this.x, this.z, this.radius * 1.55, a / (1 + Math.max(0, this.elevation) * 0.35));
    }
    if (this.elite) {
      d.markers.ring(Mark.Aura, this.x, this.z, this.radius + 0.5, GOLD, 0.95);
    }
    if (!this.boss && !this.hidden && (this.barTime > 0 || (this.elite && this.hp < this.maxHp))) {
      const a = this.elite ? 1 : Math.min(1, this.barTime * 2);
      d.bars.add(this.x, this.elevation + this.height + 0.55, this.z, 0.42 + this.radius * 0.4, clamp01(this.hp / this.maxHp), this.hpLag, this.tint, a);
    }
    this.drawExtra(d);
  }
}
