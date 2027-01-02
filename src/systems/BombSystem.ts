import { Bomb, BombState } from '../entities/Bomb';
import type { Robot } from '../entities/robots/Robot';
import { BOMB, HACK, ROBOTS } from '../game/config';
import { Solid } from '../game/level';
import { Mask } from '../game/MapGrid';
import { angleDelta, clamp, clamp01, invLerp, lerp, distToSegment } from '../game/math';
import type { World } from '../game/World';
import { Mark } from '../gfx/batches';
import type { RGB } from '../gfx/batches';
import { mixRgb, rgb } from '../gfx/color';
import type { DrawList } from '../gfx/DrawList';

export type BlastKind =
  | 'bomb' | 'mega' | 'hacked' | 'barrel' | 'kamikaze' | 'leech' | 'mine' | 'charge' | 'meteor' | 'bolt' | 'vertebra' | 'wagon' | 'boss';

/** Explosiones que son cosa del jugador: si le alcanzan, es culpa suya. */
const OWN: readonly BlastKind[] = ['bomb', 'mega', 'barrel'];
/** Una bomba que estalla bajo la plataforma, pegada a algo que se ha hundido, solo hiere a quien la lleva. */
const DEEP = -1.5;

export interface Blast {
  kind: BlastKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  damage: number;
  /** Eslabón dentro de la cadena: 0 = la que la inició. */
  depth: number;
  chain: number;
  /** Robot al que iba pegada y daño ya calculado para él. */
  host: Robot | null;
  hostDamage: number;
  /** Bombas fundidas en esta explosión (> 1 = ¡SOBRECARGA!). */
  stacked: number;
  playerDamage: number;
  /** Color propio de los ataques enemigos. */
  color?: RGB;
}

interface ChainInfo {
  count: number;
  kills: number;
  x: number;
  z: number;
  last: number;
}

const CYAN = rgb(0x2ff0ff);
const AMBER = rgb(0xffa51c);
const RED = rgb(0xff1f2a, 1.2);
const PINK = rgb(0xff48d0);
const HOT = rgb(0xfff0b0, 1.2);
const VIRUS = rgb(ROBOTS.hacker.color, 1.15);

/** Al acumular bombas en un robot el anillo crece para seguir siendo exacto. */
const stackScale = (n: number): number => Math.min(1.4, 1 + 0.13 * (n - 1));

export class BombSystem {
  readonly list: Bomb[] = [];
  private readonly pool: Bomb[] = [];
  private readonly queue: { at: number; blast: Blast }[] = [];
  private readonly chains = new Map<number, ChainInfo>();
  private nextChain = 1;
  private cooldown = 0;
  /** Un toque durante la recarga del lanzador no se pierde. */
  private buffered = 0;

  constructor(private readonly world: World) {}

  reset(): void {
    for (const b of [...this.list]) this.release(b);
    this.queue.length = 0;
    this.chains.clear();
    this.cooldown = this.buffered = 0;
  }

  /** Bombas en juego (en vuelo o armadas). */
  get count(): number {
    let n = 0;
    for (const b of this.list) if (b.state !== BombState.Lost) n++;
    return n;
  }

  newChain(): number {
    return this.nextChain++;
  }

  // ------------------------------------------------------------------ lanzar

  requestThrow(): void {
    this.buffered = 0.16;
  }

  private tryThrow(): void {
    const p = this.world.player;
    if (!p.alive) return;
    if (this.count >= p.maxBombs) {
      this.buffered = 0;
      this.world.bus.emit('bomb:denied', {});
      return;
    }
    this.buffered = 0;
    this.cooldown = BOMB.throwCooldown;
    const mega = p.megaBombs > 0;
    if (mega) p.megaBombs--;
    const b = this.pool.pop() ?? new Bomb();
    b.launch(mega, mega ? BOMB.mega.radius : p.bombRadius, mega ? BOMB.mega.damage : BOMB.damage, BOMB.fuse);
    if (!b.mesh.parent) this.world.scene.add(b.mesh);
    const aim = this.world.aim;
    b.target = aim.lock;
    b.fromX = b.x = p.muzzle.x;
    b.fromY = b.y = p.muzzle.y;
    b.fromZ = b.z = p.muzzle.z;
    b.toX = aim.point.x;
    b.toZ = aim.point.z;
    const dist = Math.hypot(b.toX - b.x, b.toZ - b.z);
    b.flightTime = clamp(dist / 19, 0.17, 0.46);
    // Si hay algo por medio, un globo más alto lo salva.
    const cover = this.world.grid.raycast(b.x, b.z, b.toX, b.toZ, Mask.Sight, 1) < 0.86;
    b.arc = 0.35 + dist * 0.13 + (cover ? 1.2 : 0);
    this.list.push(b);
    p.kick();
    this.world.bus.emit('bomb:throw', { bomb: b, x: b.x, y: b.y, z: b.z, heading: p.heading });
  }

  // ---------------------------------------------------------------- detonar

  /**
   * Detona todo. Estalla al instante una bomba por grupo y el resto del grupo
   * salta en cadena; las que siguen en el aire lo hacen al tocar su objetivo.
   */
  detonateAll(): void {
    const now = this.world.time;
    const live = this.list.filter((b) => b.triggerAt < 0 && b.state !== BombState.Lost);
    if (live.length === 0) return;
    this.world.bus.emit('bomb:detonate', { count: live.length });
    const armed: Bomb[] = [];
    for (const b of live) {
      // Si la hace estallar él, vuelve a ser su bomba.
      b.thief = null;
      if (b.armed) armed.push(b);
      else b.detonateOnLand = true;
    }
    armed.sort((a, b) => b.blastRadius + (b.host ? 1 : 0) - (a.blastRadius + (a.host ? 1 : 0)));
    const seen = new Set<Bomb>();
    let groups = 0;
    for (const root of armed) {
      if (seen.has(root)) continue;
      seen.add(root);
      const stack = [root];
      for (let a = stack.pop(); a; a = stack.pop()) {
        for (const o of armed) {
          if (seen.has(o) || Math.hypot(o.x - a.x, o.z - a.z) > a.blastRadius) continue;
          seen.add(o);
          stack.push(o);
          // Red de seguridad por si su robot la aleja antes de que llegue la cadena.
          this.trigger(o, now + 0.5, 0, this.newChain(), true);
        }
      }
      this.trigger(root, now + groups * 0.03, 0, this.newChain());
      groups++;
    }
  }

  private trigger(b: Bomb, at: number, depth: number, chain: number, fallback = false): void {
    if (b.triggerAt >= 0 && b.triggerAt <= at) return;
    b.triggerAt = at;
    b.depth = depth;
    b.chain = chain;
    if (!fallback) b.fuse = Math.max(b.fuse, 0.01);
  }

  /** Programa una explosión ajena a las bombas (barriles, kamikazes). */
  schedule(delay: number, blast: Blast): void {
    this.queue.push({ at: this.world.time + delay, blast });
  }

  // --------------------------------------------------------------- simulación

  update(dt: number): void {
    const now = this.world.time;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.buffered = Math.max(0, this.buffered - dt);
    if (this.buffered > 0 && this.cooldown === 0) this.tryThrow();

    this.updateStacks();
    for (const b of [...this.list]) {
      if (b.state === BombState.Dead) continue;
      b.age += dt;
      if (b.state === BombState.Flying) {
        this.fly(b, dt);
        continue;
      }
      if (b.state === BombState.Armed) this.settle(b, dt);
      if (b.thief && b.armed) this.prowl(b, dt);
      if (b.state === BombState.Lost) {
        this.sink(b, dt);
        continue;
      }
      b.fuse -= dt;
      b.beep -= dt;
      if (b.beep <= 0) {
        const urgency = 1 - clamp01(b.fuse / BOMB.fuse);
        b.beep = lerp(0.62, 0.065, Math.pow(urgency, 1.5));
        b.mat.glow = 2.6;
        this.world.bus.emit('bomb:beep', { bomb: b, urgency });
      }
      b.mat.glow = lerp(b.mat.glow, 0.75, 1 - Math.exp(-9 * dt));
      if (b.triggerAt < 0 && b.fuse <= 0) this.trigger(b, now, 0, this.newChain());
      if (b.triggerAt >= 0 && now >= b.triggerAt) this.explode(b);
    }

    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]!;
      if (now < q.at) continue;
      this.queue.splice(i, 1);
      this.blast(q.blast);
    }

    for (const [id, c] of this.chains) {
      if (now - c.last < 0.34) continue;
      this.chains.delete(id);
      if (c.count > 1) this.world.bus.emit('chain:end', { count: c.count, kills: c.kills, x: c.x, z: c.z });
    }
    this.watchPlayer();
  }

  /** Se la traga el abismo. */
  private sink(b: Bomb, dt: number): void {
    b.sinking += 24 * dt;
    b.y -= b.sinking * dt;
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.x += dt * 7;
    if (b.y < -16) this.release(b);
  }

  private lose(b: Bomb): void {
    b.state = BombState.Lost;
    b.sinking = 2;
    this.world.bus.emit('bomb:lost', { bomb: b });
  }

  /** Los Imanes tuercen hacia ellos lo que les pasa cerca. */
  private bend(b: Bomb): void {
    if (b.lured) return;
    for (const r of this.world.robots.list) {
      const dist = Math.hypot(r.x - b.x, r.z - b.z);
      if (r.lure === 0 || !r.active || dist > r.lure) continue;
      b.lured = true;
      if (r === b.target) return;
      b.target = r;
      b.fromX = b.x;
      b.fromY = b.y;
      b.fromZ = b.z;
      b.flight = 0;
      b.flightTime = clamp(dist / 15, 0.12, 0.36);
      b.arc = 0.12;
      this.world.bus.emit('bomb:lure', { bomb: b, robot: r });
      return;
    }
  }

  /** Lo que se lanza desde fuera de una cúpula cae a sus pies. Una Mega Bomba la atraviesa. */
  private deflected(b: Bomb): boolean {
    if (b.mega) return false;
    for (const r of this.world.robots.list) {
      if (r.dome === 0 || !r.active || Math.hypot(b.fromX - r.x, b.fromZ - r.z) < r.dome) continue;
      const flat = Math.hypot(b.x - r.x, b.z - r.z);
      if (Math.hypot(flat, b.y) > r.dome) continue;
      const k = (r.dome + 0.3) / (flat || 1);
      b.x = r.x + (b.x - r.x) * k;
      b.z = r.z + (b.z - r.z) * k;
      this.world.bus.emit('dome:stop', { robot: r, x: b.x, y: b.y, z: b.z });
      this.land(b, b.y, 'ground');
      return true;
    }
    return false;
  }

  /** Un Ronin la devuelve de un tajo, con la mecha corta, a los pies de quien la lanzó. */
  private batted(b: Bomb): boolean {
    if (b.mega || b.lured) return false;
    for (const r of this.world.robots.list) {
      if (!r.active || !r.parries(b)) continue;
      const p = this.world.player;
      const dist = Math.hypot(p.x - b.x, p.z - b.z);
      b.lured = true;
      b.target = null;
      b.fromX = b.x;
      b.fromY = b.y;
      b.fromZ = b.z;
      b.toX = p.x;
      b.toZ = p.z;
      b.flight = 0;
      b.flightTime = clamp(dist / 15, 0.2, 0.6);
      b.arc = 0.5 + dist * 0.16;
      b.fuse = Math.min(b.fuse, BOMB.returned);
      this.world.bus.emit('bomb:bat', { bomb: b, robot: r });
      return true;
    }
    return false;
  }

  /** La piratea un Hacker: a partir de ahora persigue al jugador. */
  hijack(b: Bomb, by: Robot): void {
    b.thief = by;
    b.fuse = HACK.fuse;
    this.world.bus.emit('bomb:hack', { bomb: b, robot: by });
  }

  /** Bomba pirateada: rueda hacia el jugador mientras viva quien la maneja. */
  private prowl(b: Bomb, dt: number): void {
    const { player: p, grid, bus } = this.world;
    if (!b.thief!.able || b.host) {
      b.thief = null;
      bus.emit('bomb:free', { bomb: b });
      return;
    }
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const l = Math.hypot(dx, dz);
    b.cell = -1;
    if (b.y > 0.25 || l < 0.3 || !p.alive || p.away) return;
    b.x += (dx / l) * HACK.speed * dt;
    b.z += (dz / l) * HACK.speed * dt;
    grid.resolve(b, 0.28);
    b.fromX = b.x;
    b.fromZ = b.z;
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.set(b.age * 9, Math.atan2(dx, dz), 0, 'YXZ');
  }

  private fly(b: Bomb, dt: number): void {
    if (this.batted(b)) return;
    this.bend(b);
    if (b.target) {
      if (b.target.active) {
        b.toX = b.target.x;
        b.toZ = b.target.z;
      } else b.target = null;
    }
    b.flight = Math.min(1, b.flight + dt / b.flightTime);
    const t = b.flight;
    const px = b.x;
    const pz = b.z;
    b.x = lerp(b.fromX, b.toX, t);
    b.z = lerp(b.fromZ, b.toZ, t);
    const landY = b.target ? b.target.midY : 0.2;
    b.y = lerp(b.fromY, landY, t) + b.arc * 4 * t * (1 - t);
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.set(t * 9, b.spin, t * 5);
    if (this.deflected(b)) return;

    // Cualquier robot que se cruce se la lleva puesta.
    for (const r of this.world.robots.list) {
      if (!r.active) continue;
      const near = r.distTo(b.x, b.z) < r.radius + 0.2;
      if (r.phantom) {
        if (near) r.kill(0, 0);
        continue;
      }
      if ((near && t > 0.1 && b.y < r.midY + r.height * 0.55) || (t >= 1 && r === b.target)) {
        this.stick(b, r);
        return;
      }
    }
    const { grid } = this.world;
    const top = grid.topAt(b.x, b.z);
    if (top > 0 && t > 0.12 && b.y < top + 0.12) {
      b.cell = grid.cell(b.x, b.z);
      if (top - b.y > 0.55) {
        // Contra un costado: se queda pegada a la pared, a esa altura.
        b.x = px;
        b.z = pz;
        this.land(b, b.y, 'block');
      } else this.land(b, top + 0.2, 'block');
    } else if (t >= 1) {
      if (grid.hollow(b.x, b.z)) this.lose(b);
      else this.land(b, Math.max(0.2, b.y), 'ground');
    }
  }

  /** Se queda pegada a un robot, venga por el aire o rodando por el suelo. */
  stick(b: Bomb, r: Robot): void {
    b.host = r;
    if (r.spine > 0) {
      // En un cuerpo alargado, allí donde ha dado.
      b.offA = Math.atan2(b.x - r.x, b.z - r.z) - r.heading;
      b.offR = Math.hypot(b.x - r.x, b.z - r.z);
      b.offY = b.y - r.midY;
      this.land(b, b.y, 'robot');
      return;
    }
    // Se clava en el lado por el que llegó, separándose de las que ya lleva.
    let a = Math.atan2(b.fromX - r.x, b.fromZ - r.z) - r.heading;
    for (let guard = 0; guard < 8; guard++) {
      const taken = this.list.some((o) => o !== b && o.host === r && Math.abs(angleDelta(o.offA, a)) < 0.55);
      if (!taken) break;
      a += guard % 2 === 0 ? 0.7 * (guard + 1) : -0.7 * (guard + 1);
    }
    b.offA = a;
    b.offR = r.radius * 0.78;
    b.offY = r.height * 0.12;
    this.land(b, b.y, 'robot');
  }

  private land(b: Bomb, y: number, on: 'robot' | 'ground' | 'block'): void {
    b.state = BombState.Armed;
    b.y = y;
    b.mesh.rotation.set(0, b.spin, 0);
    this.settle(b, 0);
    this.updateStacks();
    this.world.bus.emit('bomb:stick', { bomb: b, on });
    if (b.detonateOnLand) this.trigger(b, this.world.time + 0.03, 0, this.newChain());
  }

  /** Mantiene la bomba pegada a su robot, posada en su caja o cayendo al suelo. */
  private settle(b: Bomb, dt: number): void {
    if (b.host?.falling) {
      b.host = null;
      return this.lose(b);
    }
    if (b.host) {
      const r = b.host;
      if (r.alive) {
        const a = r.heading + b.offA;
        b.x = r.x + Math.sin(a) * b.offR;
        b.z = r.z + Math.cos(a) * b.offR;
        b.y = r.midY + b.offY;
        b.mesh.rotation.set(0.9 * Math.cos(a), a, -0.9 * Math.sin(a));
      } else {
        b.host = null;
        b.mesh.rotation.set(0, b.spin, 0);
      }
    } else if (b.cell >= 0 && this.world.grid.cells[b.cell] === Solid.Empty) {
      b.cell = -1;
    }
    if (!b.host && b.cell < 0) {
      if (this.world.grid.hollow(b.x, b.z)) return this.lose(b);
      if (b.y > 0.2) b.y = Math.max(0.2, b.y - dt * 7);
    }
    const pop = 1 + 0.5 * Math.max(0, 1 - (b.age - b.flightTime) * 7);
    b.mesh.scale.setScalar((b.mega ? 1.7 : 1.12) * pop);
    b.mesh.position.set(b.x, b.y, b.z);
  }

  private updateStacks(): void {
    for (const b of this.list) {
      let n = 1;
      if (b.host) {
        n = 0;
        let widest = 0;
        for (const o of this.list) {
          if (o.host !== b.host || !o.armed) continue;
          n++;
          widest = Math.max(widest, o.radius);
        }
        b.host.attached = n;
        b.blastRadius = Math.max(widest, b.radius) * stackScale(Math.max(1, n));
      } else b.blastRadius = b.radius;
    }
  }

  // --------------------------------------------------------------- explosiones

  private explode(b: Bomb): void {
    const host = b.host;
    const hacked = b.thief !== null;
    let stacked = 1;
    let mega = b.mega;
    let hostDamage = b.damage * BOMB.stuckBonus;
    let damage = b.damage;
    if (host) {
      for (const o of [...this.list]) {
        if (o === b || o.host !== host || !o.armed) continue;
        stacked++;
        mega ||= o.mega;
        hostDamage += o.damage * BOMB.stuckBonus;
        damage = Math.max(damage, o.damage);
        this.release(o);
      }
      if (stacked > 1) {
        const mult = 1 + BOMB.overload * (stacked - 1);
        hostDamage *= host.boss ? Math.min(mult, BOMB.overloadBossMax) : mult;
        this.world.bus.emit('overload', { count: stacked, robot: host });
      }
      host.attached = 0;
    }
    this.release(b);
    this.blast({
      kind: hacked ? 'hacked' : mega ? 'mega' : 'bomb',
      x: b.x, y: b.y, z: b.z,
      radius: b.blastRadius,
      damage,
      depth: b.depth,
      chain: b.chain,
      host, hostDamage, stacked,
      playerDamage: hacked ? HACK.damage : BOMB.selfDamage,
    });
  }

  /** Hace saltar las bombas que toque una descarga entre A y B. */
  spark(ax: number, az: number, bx: number, bz: number, reach: number): void {
    for (const b of this.list) {
      if (!b.armed || b.triggerAt >= 0 || distToSegment(b.x, b.z, ax, az, bx, bz) > reach) continue;
      this.trigger(b, this.world.time + 0.05, 0, this.newChain());
    }
  }

  /** Hace saltar, una tras otra, las bombas posadas que cumplan `test`. */
  ignite(test: (b: Bomb) => boolean): void {
    let n = 0;
    for (const b of this.list) {
      if (!b.armed || b.host || b.triggerAt >= 0 || !test(b)) continue;
      this.trigger(b, this.world.time + 0.05 + 0.07 * n++, 0, this.newChain());
    }
  }

  /** Cúpula que protege a un robot de una explosión de fuera. */
  private cover(r: Robot, b: Blast): Robot | null {
    if (b.kind === 'mega') return null;
    for (const d of this.world.robots.list) {
      if (d.dome === 0 || !d.active || Math.hypot(b.x - d.x, b.z - d.z) < d.dome) continue;
      if (r === d || Math.hypot(r.x - d.x, r.z - d.z) < d.dome) return d;
    }
    return null;
  }

  blast(b: Blast): void {
    const w = this.world;
    const enemy = b.kind === 'boss';
    const deep = b.y < DEEP;
    w.bus.emit('blast', b);

    const p = w.player;
    if (!deep && b.playerDamage > 0 && Math.hypot(p.x - b.x, p.z - b.z) <= b.radius) p.hurt(b.playerDamage, b.x, b.z, OWN.includes(b.kind));
    if (!deep) {
      w.crates.blast(b);
      w.puddles.blast(b.x, b.z, b.radius);
    }
    if (enemy) return;

    let info = this.chains.get(b.chain);
    if (!info) this.chains.set(b.chain, (info = { count: 0, kills: 0, x: b.x, z: b.z, last: 0 }));
    info.count += b.stacked;
    info.x = b.x;
    info.z = b.z;
    info.last = w.time;
    if (info.count > 1 && b.depth > 0) w.bus.emit('chain:step', { count: info.count, x: b.x, z: b.z });

    const mult = Math.min(1 + BOMB.chainDamage * b.depth, BOMB.chainDamageMax);
    for (const r of [...w.robots.list]) {
      const host = r === b.host;
      if (!r.able || (deep && !host)) continue;
      const d = r.distTo(b.x, b.z);
      // Una cúpula encaja lo que estalla fuera y le toca, aunque no llegue a quien la lleva.
      if (r.dome > 0 && d >= r.dome && d < r.dome + b.radius && b.kind !== 'mega') r.absorb(b.damage * mult * b.stacked);
      if (!host && d > b.radius + r.radius * 0.3) continue;
      if (!r.active) r.disturb(b);
      if (!r.active && !host) continue;
      if (!host && this.cover(r, b)) continue;
      const pass = r.guard(b, host);
      const amount = (host ? b.hostDamage : b.damage * lerp(1, BOMB.edgeFalloff, clamp01(d / b.radius))) * mult * pass;
      if (r.damage(amount, b.x, b.z, b.depth, b.chain, pass < 0.5)) info.kills++;
    }
    if (deep) return;

    for (const o of this.list) {
      if (!o.armed || Math.hypot(o.x - b.x, o.z - b.z) > b.radius + 0.12) continue;
      // La cadena manda sobre la red de seguridad de detonateAll.
      if (o.triggerAt < 0 || o.triggerAt > w.time + BOMB.chainDelay) {
        o.triggerAt = -1;
        this.trigger(o, w.time + BOMB.chainDelay, b.depth + 1, b.chain);
      }
    }
  }

  /** Daño que ya tienen asegurado las bombas pegadas o en camino a un robot. */
  promisedDamage(r: Robot): number {
    let sum = 0;
    let n = 0;
    for (const b of this.list) {
      if (b.host !== r && b.target !== r) continue;
      if (b.host && b.host !== r) continue;
      sum += b.damage * BOMB.stuckBonus;
      n++;
    }
    return n > 1 ? sum * (1 + BOMB.overload * (n - 1)) : sum;
  }

  private watchPlayer(): void {
    const p = this.world.player;
    let level: 0 | 1 | 2 = 0;
    if (p.alive) {
      for (const b of this.list) {
        if (!b.armed || b.y < DEEP || Math.hypot(p.x - b.x, p.z - b.z) > b.blastRadius) continue;
        level = b.fuse < BOMB.urgent + 0.15 || b.triggerAt >= 0 ? 2 : (Math.max(level, 1) as 1 | 2);
        if (level === 2) break;
      }
      if (level < 2 && this.queue.some(({ blast: q }) => q.playerDamage > 0 && Math.hypot(p.x - q.x, p.z - q.z) < q.radius)) level = 2;
    }
    if (level !== p.danger) {
      p.danger = level;
      this.world.bus.emit('player:danger', { level });
    }
  }

  private release(b: Bomb): void {
    b.state = BombState.Dead;
    b.host = null;
    b.target = null;
    b.thief = null;
    b.mesh.visible = false;
    const i = this.list.indexOf(b);
    if (i >= 0) this.list.splice(i, 1);
    this.pool.push(b);
  }

  // ------------------------------------------------------------------- dibujo

  draw(d: DrawList): void {
    const t = this.world.time;
    const p = this.world.player;
    for (const b of this.list) {
      const lamp = b.thief ? VIRUS : b.mega ? PINK : b.fuse < BOMB.urgent ? RED : AMBER;
      if (b.state !== BombState.Armed) {
        d.glows.add(b.x, b.y, b.z, 0.85, lamp, 1.1);
        if (!this.world.grid.hollow(b.x, b.z)) d.stains.shadow(b.x, b.z, 0.32, 0.4);
        continue;
      }
      d.glows.add(b.x, b.y + 0.1, b.z, 0.5 + 0.3 * b.mat.glow, lamp, 0.55 + 0.35 * b.mat.glow);
      if (!b.host) d.stains.shadow(b.x, b.z, 0.42, 0.55);
      // Varias bombas en un robot comparten un único anillo, el de la primera.
      if (b.host && this.list.some((o) => o !== b && o.host === b.host && o.armed && this.list.indexOf(o) < this.list.indexOf(b))) continue;
      if (b.y < DEEP) continue;

      const frac = clamp01(b.fuse / BOMB.fuse);
      const urgent = b.fuse < BOMB.urgent;
      // Cambio rápido: a medio camino entre cian y ámbar solo hay un gris que no dice nada.
      let color = mixRgb(CYAN, AMBER, invLerp(0.84, 0.76, frac));
      let pulse = 0;
      if (urgent) {
        const beat = 0.5 + 0.5 * Math.sin(t * lerp(16, 38, 1 - b.fuse / BOMB.urgent));
        color = mixRgb(RED, HOT, beat * 0.25);
        pulse = 0.35 + 0.65 * beat;
      } else if (b.host && b.host.attached > 1) {
        color = mixRgb(color, HOT, 0.16 + 0.14 * Math.sin(t * 12));
        pulse = 0.22 + 0.1 * Math.sin(t * 12);
      }
      if (b.thief) {
        // Pirateada: magenta y a tirones, como una señal con interferencias.
        color = VIRUS;
        pulse = 0.3 + 0.5 * Math.abs(Math.sin(t * 23) * Math.sin(t * 7.3));
      }
      if (b.triggerAt >= 0) pulse = 1;
      // Si el jugador está dentro, el relleno avisa aunque quede mecha.
      const inside = p.alive && Math.hypot(p.x - b.x, p.z - b.z) < b.blastRadius;
      if (inside && !urgent) pulse = Math.max(pulse, 0.2 + 0.12 * Math.sin(t * 9));
      d.markers.ring(Mark.Bomb, b.x, b.z, b.blastRadius, color, 1, b.thief ? clamp01(b.fuse / HACK.fuse) : frac, pulse);
    }
  }
}
