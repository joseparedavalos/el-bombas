import { TAU, chance, clamp01, damp, rand } from '../../game/math';
import { Mask } from '../../game/MapGrid';
import type { World } from '../../game/World';
import { Beam } from '../../gfx/batches';
import { rgb } from '../../gfx/color';
import type { DrawList } from '../../gfx/DrawList';
import type { RobotKind } from '../../game/config';
import { Robot } from './Robot';

const AIM = 0.72;
const SHOT = { count: 3, gap: 0.13, speed: 12.5, damage: 9 };
/** Cada cuánto cambia de sitio con una copia, y lo que tarda en rehacer las que pierde. */
const SWAP = [3.8, 5.4] as const;
const REMAKE = 4.6;
const WHITE = rgb(0xffffff);

/** Lo que tienen en común el original y sus copias: pose, vuelo y fogonazos. */
abstract class Trickster extends Robot {
  protected override readonly flying = true;
  /** Sitio que ocupa alrededor del jugador. */
  slot = 0;
  /** 1 recién cambiado de sitio; se apaga solo. */
  glitch = 0;
  /** 0..1 mientras apunta. */
  aiming = 0;
  recoil = 0;
  private reach = 0;
  private bob = rand(0, 6);

  constructor(world: World, kind: RobotKind, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, kind, x, z, elite, hpScale);
    this.midY = 1.2;
  }

  /** Flota hacia su sitio en el corro. */
  protected gather(slot: number, radius: number, dt: number): void {
    const p = this.world.player;
    const dx = p.x + Math.sin(slot) * radius - this.x;
    const dz = p.z + Math.cos(slot) * radius - this.z;
    const l = Math.hypot(dx, dz) || 1;
    const v = this.speed * Math.min(1.5, l / 1.6) * (this.aiming > 0 ? 0.15 : 1);
    this.drive((dx / l) * v, (dz / l) * v, 4, dt);
    this.face(this.toPlayer(), this.aiming > 0 ? 3.4 : 8, dt);
    if (this.aiming > 0) {
      const s = Math.sin(this.heading);
      const c = Math.cos(this.heading);
      this.reach = this.world.grid.raycast(this.x, this.z, this.x + s * 13, this.z + c * 13, Mask.Sight, 1.2) * 13;
    }
  }

  protected pose(dt: number): void {
    this.glitch = Math.max(0, this.glitch - dt * 2.6);
    this.recoil = damp(this.recoil, 0, 12, dt);
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    const b = this.model.body;
    // Al cambiar de sitio la imagen se rompe en tiras un instante.
    const tear = this.glitch > 0 ? (Math.random() - 0.5) * this.glitch * 0.5 : 0;
    b.position.set(tear, 0.16 + Math.sin(this.age * 2.3 + this.bob) * 0.07, 0);
    b.rotation.set((this.vx * s + this.vz * c) * 0.045 - this.recoil * 0.25, 0, -(this.vx * c - this.vz * s) * 0.05);
    b.scale.set(1 + this.glitch * 0.5 * Math.random(), 1 - this.glitch * 0.3, 1);
    const { tail } = this.model.parts;
    if (tail) {
      tail.rotation.set(0.1 + Math.sin(this.age * 1.9 + this.bob) * 0.1 - this.aiming * 0.25, Math.sin(this.age * 1.3) * 0.12, 0);
      tail.scale.setScalar(1 + this.aiming * 0.16);
    }
    this.model.mat.glow = 1 + this.aiming * 1.1 + this.glitch * 1.5 + this.recoil * 0.7;
  }

  override drawExtra(d: DrawList): void {
    if (this.aiming > 0) {
      const s = Math.sin(this.heading);
      const c = Math.cos(this.heading);
      const x = this.x + s * 0.6;
      const z = this.z + c * 0.6;
      d.beams.line(Beam.Warning, x, 1.25, z, this.x + s * this.reach, 1.05, this.z + c * this.reach, 0.04 + 0.05 * this.aiming, this.tint, 0.35 + 0.6 * this.aiming);
      d.glows.add(x, 1.25, z, 0.3 + 0.45 * this.aiming, this.tint, 1);
    }
    if (this.recoil > 0.3) d.glows.add(this.x + Math.sin(this.heading) * 0.8, 1.25, this.z + Math.cos(this.heading) * 0.8, 1.1 * this.recoil, WHITE, 0.9);
  }
}

/**
 * Copia del Espejismo. Se mueve, apunta y amaga como el original, pero ni
 * dispara ni da sombra, y la imagen le tiembla. Se deshace con tocarla.
 */
export class Echo extends Trickster {
  override readonly phantom = true;
  private blink = rand(0.4, 1.6);

  constructor(world: World, readonly source: Mirage, x: number, z: number) {
    super(world, 'echo', x, z, false, 1);
    this.spawnIn = 0.01;
    this.glitch = 1;
  }

  protected think(dt: number): void {
    if (!this.source.alive) return this.kill(0, 0);
    this.aiming = this.source.aiming;
    this.gather(this.source.angle + this.slot, this.source.orbit, dt);
  }

  protected override pose(dt: number): void {
    super.pose(dt);
    this.blink -= dt;
    if (this.blink < -0.09) this.blink = rand(0.5, 2);
    // Lo que la delata: parpadea de vez en cuando y se le ve el trasluz.
    this.model.mat.opacity = this.blink < 0 ? 0.25 : 0.86;
  }
}

/**
 * Espejismo: zorro holográfico que se rodea de copias de sí mismo. Solo el de
 * verdad dispara, da sombra y se queda con las bombas pegadas. Cada poco (o
 * al encajar un golpe) se cambia por una de ellas.
 */
export class Mirage extends Trickster {
  /** Giro del corro alrededor del jugador, que también siguen las copias. */
  angle = rand(0, TAU);
  orbit = 5.6;
  private readonly echoes: Echo[] = [];
  private spin = chance(0.5) ? 0.42 : -0.42;
  private cooldown = rand(1.6, 2.6);
  private swapIn = rand(...SWAP);
  private remake = 0.25;
  private aim = -1;
  private shots = 0;
  private gap = 0;

  constructor(world: World, x: number, z: number, elite: boolean, hpScale: number) {
    super(world, 'mirage', x, z, elite, hpScale);
  }

  private get copies(): number {
    return this.elite ? 3 : 2;
  }

  protected think(dt: number): void {
    const { player: p } = this.world;
    this.angle += this.spin * dt;
    this.cooldown -= dt;
    this.swapIn -= dt;
    this.remake -= dt;
    for (let i = this.echoes.length - 1; i >= 0; i--) if (!this.echoes[i]!.alive) this.echoes.splice(i, 1);
    if (this.remake <= 0) {
      this.remake = REMAKE;
      this.fill();
    }

    if (this.aim >= 0) {
      this.aim += dt;
      this.aiming = clamp01(this.aim / AIM);
      if (this.aim >= AIM) this.fire(dt);
    } else if (this.cooldown <= 0 && p.alive && this.distToPlayer() < 9.5 && this.sees()) {
      this.aim = 0;
      this.shots = 0;
      this.gap = 0;
      this.alert('aim');
    } else if (this.swapIn <= 0) this.swap();
    this.gather(this.angle + this.slot, this.orbit, dt);
  }

  /** Rehace las copias que falten y reparte los sitios. */
  private fill(): void {
    const { robots } = this.world;
    const n = this.copies + 1;
    while (this.echoes.length < this.copies) {
      const e = new Echo(this.world, this, this.x, this.z);
      this.echoes.push(e);
      robots.join(e);
    }
    const all: Trickster[] = [this, ...this.echoes];
    const first = this.slot;
    all.forEach((t, i) => (t.slot = first + (i / n) * TAU));
    this.glitch = 1;
    this.alert('swap');
  }

  /** Cambia de sitio con una copia. Las bombas que lleve pegadas se van con él. */
  private swap(): void {
    this.swapIn = rand(...SWAP);
    // Mejor con una que esté lejos: con una recién hecha, el truco no engaña a nadie.
    const far = this.echoes.filter((o) => Math.hypot(o.x - this.x, o.z - this.z) > 3);
    const from = far.length > 0 ? far : this.echoes;
    const e = from[Math.floor(Math.random() * from.length)];
    if (!e) return;
    [this.x, e.x] = [e.x, this.x];
    [this.z, e.z] = [e.z, this.z];
    [this.slot, e.slot] = [e.slot, this.slot];
    [this.heading, e.heading] = [e.heading, this.heading];
    this.glitch = e.glitch = 1;
    this.alert('swap');
  }

  private fire(dt: number): void {
    this.gap -= dt;
    if (this.gap > 0) return;
    this.gap = SHOT.gap;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    this.world.shots.fire(this.x + s * 0.7, 1.2, this.z + c * 0.7, s * SHOT.speed, c * SHOT.speed, SHOT.damage, this.tint, 0.17);
    this.recoil = 1;
    for (const e of this.echoes) e.recoil = 1;
    this.alert('burst');
    if (++this.shots < (this.elite ? SHOT.count + 2 : SHOT.count)) return;
    this.aim = -1;
    this.aiming = 0;
    this.cooldown = this.elite ? rand(1.4, 2.2) : rand(2.2, 3.4);
  }

  override damage(amount: number, fromX: number, fromZ: number, depth: number, chain: number, blocked: boolean): boolean {
    const dead = super.damage(amount, fromX, fromZ, depth, chain, blocked);
    // Un buen golpe lo obliga a escabullirse enseguida.
    if (!dead) this.swapIn = Math.min(this.swapIn, 0.35);
    return dead;
  }

  protected override onDeath(): void {
    for (const e of this.echoes) if (e.alive) e.kill(0, 0);
  }

  protected override onRecall(): void {
    this.aim = -1;
    this.aiming = 0;
    this.cooldown = 1.2;
  }
}
