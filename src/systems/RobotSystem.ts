import type { BossKind, MinionKind } from '../game/config';
import { WAVES } from '../game/config';
import { rand } from '../game/math';
import type { World } from '../game/World';
import type { DrawList } from '../gfx/DrawList';
import { Aegis } from '../entities/robots/Aegis';
import { Biker } from '../entities/robots/Biker';
import { Bomber } from '../entities/robots/Bomber';
import type { Boss } from '../entities/robots/Boss';
import { Colossus } from '../entities/robots/Colossus';
import { Convoy } from '../entities/robots/Convoy';
import { Cyborg } from '../entities/robots/Cyborg';
import { Drill } from '../entities/robots/Drill';
import { Drone } from '../entities/robots/Drone';
import { Ghost } from '../entities/robots/Ghost';
import { Hacker } from '../entities/robots/Hacker';
import { Hound } from '../entities/robots/Hound';
import { Hydra } from '../entities/robots/Hydra';
import { Kamikaze } from '../entities/robots/Kamikaze';
import { Leech } from '../entities/robots/Leech';
import { Leviathan } from '../entities/robots/Leviathan';
import { Magnet } from '../entities/robots/Magnet';
import { Medic } from '../entities/robots/Medic';
import { Mirage } from '../entities/robots/Mirage';
import { Mothership } from '../entities/robots/Mothership';
import type { Robot } from '../entities/robots/Robot';
import { Ronin } from '../entities/robots/Ronin';
import { Sniper } from '../entities/robots/Sniper';
import { Spider } from '../entities/robots/Spider';
import { Shard, Splitter } from '../entities/robots/Splitter';
import { Shogun } from '../entities/robots/Shogun';
import { Tank } from '../entities/robots/Tank';
import { Tesla } from '../entities/robots/Tesla';
import { Titan } from '../entities/robots/Titan';
import { Turret } from '../entities/robots/Turret';
import { Watcher } from '../entities/robots/Watcher';

const MINIONS: Record<MinionKind, new (w: World, x: number, z: number, elite: boolean, hp: number) => Robot> = {
  drone: Drone, kamikaze: Kamikaze, sniper: Sniper, tank: Tank,
  hound: Hound, spider: Spider, cyborg: Cyborg, medic: Medic, ghost: Ghost, turret: Turret,
  splitter: Splitter, shard: Shard, bomber: Bomber, drill: Drill, tesla: Tesla, aegis: Aegis, magnet: Magnet,
  ronin: Ronin, biker: Biker, hacker: Hacker, mirage: Mirage, leech: Leech, watcher: Watcher,
};
const BOSSES: Record<BossKind, new (w: World, x: number, z: number, hp: number) => Boss> = {
  colossus: Colossus, hydra: Hydra, mothership: Mothership, titan: Titan, leviathan: Leviathan, convoy: Convoy, shogun: Shogun,
};

/** Censo de robots: creación, separación entre cuerpos y limpieza. */
export class RobotSystem {
  readonly list: Robot[] = [];
  boss: Boss | null = null;
  /** Vida y velocidad extra por oleada (las fija WaveSystem). */
  hpScale = 1;
  speedScale = 1;
  /** Robots condenados tras caer el mini-jefe. */
  private readonly doomed: { robot: Robot; at: number }[] = [];

  constructor(private readonly world: World) {
    world.bus.on('robot:kill', ({ robot }) => {
      if (robot !== this.boss) return;
      this.boss = null;
      world.bus.emit('boss:kill', { robot, name: (robot as Boss).title });
      this.collapse();
    });
  }

  reset(): void {
    for (const r of this.list) r.dispose();
    this.list.length = 0;
    this.doomed.length = 0;
    this.boss = null;
    this.hpScale = this.speedScale = 1;
  }

  spawn(kind: MinionKind, x: number, z: number, elite: boolean): Robot {
    const p = this.world.grid.ground({ x, z }, 0.7);
    const r = new MINIONS[kind](this.world, p.x, p.z, elite, this.hpScale);
    this.list.push(r);
    return r;
  }

  /** Suma un robot ya creado (las piezas de un jefe). */
  join(r: Robot): void {
    this.list.push(r);
  }

  spawnBoss(kind: BossKind, x: number, z: number, hpScale: number): void {
    const b = new BOSSES[kind](this.world, x, z, hpScale);
    this.boss = b;
    this.list.push(b);
    this.world.bus.emit('boss:spawn', { robot: b, name: b.title });
  }

  /** Al caer el jefe, sus esbirros se desconectan en cascada. */
  private collapse(): void {
    let delay = 0.25;
    for (const r of this.list) {
      if (r.boss || !r.alive) continue;
      this.doomed.push({ robot: r, at: this.world.time + delay });
      delay += rand(0.06, 0.16);
    }
  }

  update(dt: number): void {
    // Por índice: los jefes añaden refuerzos a la lista mientras se recorre.
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i]!;
      if (r.alive) r.update(dt);
    }

    for (let i = this.doomed.length - 1; i >= 0; i--) {
      const d = this.doomed[i]!;
      if (this.world.time < d.at) continue;
      this.doomed.splice(i, 1);
      if (d.robot.alive) {
        d.robot.hp = 0;
        d.robot.kill(0, this.world.bombs.newChain());
      }
    }

    this.separate();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i]!;
      if (r.alive) continue;
      this.list.splice(i, 1);
      r.dispose();
    }
  }

  private separate(): void {
    const l = this.list;
    for (let i = 0; i < l.length; i++) {
      const a = l[i]!;
      // Lo que pasa muy por encima no empuja a nadie.
      if (!a.active || a.phantom || a.midY > 2.8) continue;
      for (let j = i + 1; j < l.length; j++) {
        const b = l[j]!;
        // El cuerpo de un jefe se ordena solo.
        if (!b.active || b.phantom || b.midY > 2.8 || ((a.part || a.boss) && (b.part || b.boss))) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = (a.radius + b.radius) * 1.06;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const wa = b.weight / (a.weight + b.weight);
        a.nudge((-dx / d) * push * wa, (-dz / d) * push * wa);
        b.nudge((dx / d) * push * (1 - wa), (dz / d) * push * (1 - wa));
      }
      // El jugador no atraviesa robots (salvo en pleno dash).
      const p = this.world.player;
      if (!p.alive || p.dashing) continue;
      const dx = p.x - a.x;
      const dz = p.z - a.z;
      const d = Math.hypot(dx, dz);
      const min = a.radius * 0.8 + 0.38;
      if (d < min && d > 1e-4) {
        p.x += (dx / d) * (min - d);
        p.z += (dz / d) * (min - d);
        this.world.grid.resolve(p, 0.45);
      }
    }
  }

  /** Enemigos sueltos: las piezas de un jefe no cuentan. */
  get count(): number {
    let n = 0;
    for (const r of this.list) if (!r.part) n++;
    return n;
  }

  /** Huecos libres hasta el tope de robots simultáneos. */
  get room(): number {
    return WAVES.maxAlive - this.count;
  }

  animate(dt: number): void {
    for (const r of this.list) if (r.alive) r.animate(dt);
  }

  draw(d: DrawList): void {
    for (const r of this.list) if (r.alive) r.draw(d);
  }
}
