import { Group, Mesh } from 'three';
import type { Object3D, Texture } from 'three';
import type { Level } from '../../game/level';
import { damp } from '../../game/math';
import type { Span } from '../../systems/SectorSystem';
import { fxTime } from '../batches';
import { Kit } from '../Kit';
import { SurfaceMaterial, shadowOnly } from '../materials';
import type { Stage } from '../Stage';
import { Bridges } from './Bridges';
import { DECOR } from './decor';
import { Decals } from './Decals';
import { findRuns } from './edges';
import { Floor } from './Floor';
import { makeFloorLayers } from './floorLayers';
import { Liquids } from './Liquids';
import { BLACKOUT, DAWN } from './mood';
import type { Mood } from './mood';
import { PROP_MODELS } from './props';
import { Rain } from './Rain';
import { PROP_SHADES } from './shades';
import { Signs } from './Signs';
import { buildEdges, findMouths } from './structure';
import { THEMES } from './theme';
import type { Backdrop, Extras } from './theme';
import { Wet } from './wet';

/** Apagón (s): cuándo se va la luz, cuándo vuelve y a qué velocidad corre por la ciudad (m/s). */
const OUTAGE = { off: 0.74, on: 2.5, spread: 130, back: 75 };

/** Todo lo que se ve de un nivel y no se mueve por las reglas: distritos, puentes, fondo y sus animaciones. */
export class Scenery {
  readonly root = new Group();
  /** 0 = calma, 1 = alarma (oleada con mini-jefe): tiñe las luces del suelo. */
  alarm = 0;
  /** Segundos desde que despegó la nave que lleva al siguiente nivel; 0 = en tierra. */
  lift = 0;
  /** Ambiente que se impone al del distrito: el del apagón y el de la ciudad libre. */
  mood: Mood | null = null;

  private readonly mat = new SurfaceMaterial({ color: 0x8fb0ff, strength: 0.1 });
  private readonly floor: Floor;
  private readonly backdrop: Backdrop;
  private readonly bridges: Bridges;
  private readonly signs: Signs;
  private readonly extras: Extras;
  private readonly wet: Wet | null;
  private readonly rain: Rain | null;
  private t = 0;
  /** Segundos desde que se fue la luz, o -1. */
  private dark = -1;
  private onPower: (on: boolean) => void = () => {};

  /** `charge` = tensión de cada charco, tal como la lleva la simulación. */
  constructor(private readonly stage: Stage, readonly level: Level, private readonly spans: readonly Span[], charge: readonly number[], noise: Texture) {
    const anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy());
    const theme = THEMES[level.id];
    const runs = findRuns(level);
    const mouths = findMouths(level, runs);
    const { mat } = this;
    // Lo que lleva al nivel siguiente despega: es una pieza aparte.
    const props = level.props.filter((p) => p !== level.exit?.vessel);

    this.wet = theme.wet ? new Wet(level, stage, charge) : null;
    this.rain = this.wet && new Rain(stage, this.wet.mask);
    this.floor = new Floor(level, makeFloorLayers(theme.finishes, stage.highDetail, anisotropy), this.wet);
    this.backdrop = theme.backdrop(stage);
    this.signs = new Signs(level, theme.signs, anisotropy, fxTime, mouths);
    this.bridges = new Bridges(level, spans, mat);
    this.root.add(
      this.floor.mesh, this.backdrop.root, new Liquids(level, noise).mesh,
      new Decals(level, noise, anisotropy, runs, mouths).mesh, this.signs.mesh, this.bridges.root,
    );
    if (this.rain) this.root.add(this.rain.mesh);

    // Dos mallas por distrito: lo que se apoya en el suelo y lo que rodea y cuelga de la plataforma.
    for (const sector of level.sectors) {
      const solid = new Kit();
      for (const p of props) {
        if (p.sector === sector.index) solid.group({ at: [p.x, 0, p.z] }, () => PROP_MODELS[p.kind](solid, p, level));
      }
      const around = new Kit();
      buildEdges(around, runs, sector);
      theme.support(around, level, sector);
      DECOR[sector.id](around);
      for (const g of [solid.build([0, 0.7, 0.45], 'south'), around.build(undefined, 'south')]) {
        const mesh = new Mesh(g, mat);
        mesh.receiveShadow = true;
        this.root.add(mesh);
      }
    }

    const shades = new Kit();
    for (const p of props) shades.group({ at: [p.x, 0, p.z] }, () => PROP_SHADES[p.kind](shades, p, level));
    for (const m of mouths) {
      for (const s of [-1, 1]) {
        const [x, z] = [m.x + (Math.cos(m.heading) * s * m.width) / 2, m.z - (Math.sin(m.heading) * s * m.width) / 2];
        shades.box(0.36, 0.95, 0.36, { color: 0, at: [x, 0.48, z], bevel: 0 });
      }
    }
    const shade = new Mesh(shades.build(), shadowOnly);
    shade.castShadow = true;
    this.root.add(shade);

    this.extras = theme.extras(level, mat);
    this.root.add(...this.extras.still, ...this.extras.moving);

    const moving = new Set<Object3D>(this.extras.moving);
    this.root.traverse((o) => {
      if (moving.has(o)) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
  }

  /** Se va la luz de toda la ciudad desde ese punto y, al rato, vuelve. Avisa de las dos cosas cuando pasan. */
  cut(x: number, z: number, onPower: (on: boolean) => void): void {
    this.dark = 0;
    this.onPower = onPower;
    this.stage.blackout.value.set(x, z, 0, 0);
  }

  /** Deja el escenario como al llegar al nivel. */
  reset(): void {
    this.lift = 0;
    this.dark = -1;
    this.mood = null;
    this.stage.blackout.value.set(0, 0, 0, 0);
    this.setPower(1);
  }

  /** Corriente que llega a las luces del decorado, de 0 a 1. */
  private setPower(v: number): void {
    this.mat.glow = v;
    this.signs.power.value = v;
  }

  private outage(dt: number): number {
    if (this.dark < 0) return 1;
    const { off, on, spread, back } = OUTAGE;
    const was = this.dark;
    this.dark += dt;
    const t = this.dark;
    if (was < off && t >= off) this.onPower(false);
    if (was < on && t >= on) this.onPower(true);
    const b = this.stage.blackout.value;
    b.z = Math.max(0, t - off) * spread;
    b.w = Math.max(0, t - on) * back;
    this.mood = t > on ? DAWN : t > off ? BLACKOUT : null;
    // Los tubos no se apagan ni se encienden de golpe: parpadean.
    const flicker = Math.sin(t * 71) * Math.sin(t * 43) > 0.1 ? 1 : 0.12;
    const v = t < off ? 1 : t < off + 0.35 ? flicker * 0.7 : t < on ? 0.04 : t < on + 0.6 ? flicker : 1;
    this.setPower(v);
    return v;
  }

  update(dt: number): void {
    this.t += dt;
    const power = this.outage(dt);
    const { focus } = this.stage.rig;
    this.backdrop.update(focus.x, focus.z);
    this.bridges.update(dt);
    const gates = this.signs.gates.value;
    for (const [i, s] of this.spans.entries()) gates[i] = s.t < 0 ? 0 : damp(gates[i]!, 1.05, s.t > 900 ? 60 : 3.2, dt);
    this.extras.update(this.t, this.lift);
    this.wet?.update();
    this.rain?.update();

    this.floor.pulse = (0.9 + 0.1 * Math.sin(this.t * 1.9)) * power;
    this.floor.alarm = this.alarm * (0.55 + 0.45 * Math.sin(this.t * 5.5));
  }
}
