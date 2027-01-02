import { Group, InstancedMesh } from 'three';
import type { Object3D } from 'three';
import { Bomb } from '../entities/Bomb';
import { POWERS } from '../entities/PowerUp';
import type { PowerKind } from '../entities/PowerUp';
import { isBossKind, isLimbKind } from '../game/config';
import type { RobotKind } from '../game/config';
import { firstWave } from '../game/level';
import type { World } from '../game/World';
import { castOf } from '../systems/WaveSystem';
import { Beam, Mark, fxTime } from './batches';
import type { RGB } from './batches';
import type { DrawList } from './DrawList';
import type { Effects } from './Effects';
import { acquireRobotModel, releaseRobotModel } from './models/robots';
import type { RobotModel } from './models/robots';
import type { Scenery } from './scenery/Scenery';
import type { Stage } from './Stage';

const WHITE: RGB = [1, 1, 1];
const TIMEOUT = 8000;
/** Robots que ya están en la GPU: un nivel solo calienta los que estrena. */
const ready = new Set<RobotKind>();
/** Modelos iguales que se preparan de antemano; del resto se hacen más si hacen falta. */
const COPIES: Partial<Record<RobotKind, number>> = { stinger: 1, vertebra: 9, gatling: 2, howitzer: 2, barracks: 2, hand: 2 };
const copiesOf = (kind: RobotKind): number => COPIES[kind] ?? (isBossKind(kind) ? 1 : 4);

/**
 * Dibuja una vez, tras la pantalla de carga o el telón, un ejemplar de todo lo
 * que puede aparecer en un nivel. Así los shaders y las geometrías ya están en
 * la GPU y la primera explosión no provoca un tirón. Deja el mundo en la
 * última oleada de ese nivel: después hay que ponerlo donde toque.
 */
export const warmUp = async (stage: Stage, world: World, scenery: Scenery, effects: Effects, draw: DrawList): Promise<void> => {
  const show = new Group();
  const models: RobotModel[] = [];
  const add = (o: Object3D, i: number): void => {
    o.visible = true;
    o.position.set(((i % 7) - 3) * 2.4, 0, Math.floor(i / 7) * 3 - 5);
    show.add(o);
  };
  let slot = 0;
  for (const kind of castOf(scenery.level)) {
    if (ready.has(kind)) continue;
    ready.add(kind);
    const copies = copiesOf(kind);
    for (let i = 0; i < copies; i++) {
      const m = acquireRobotModel(kind, i === copies - 1 && !isBossKind(kind) && !isLimbKind(kind));
      models.push(m);
      add(m.root, slot++);
    }
  }
  const bombs = [new Bomb(), new Bomb()];
  bombs.forEach((b, i) => {
    b.launch(i === 1, 1, 1, 1);
    add(b.mesh, slot++);
  });
  stage.scene.add(show);

  // En su última oleada, un nivel ya tiene tendidos todos los puentes.
  const { demo } = world;
  world.demo = true;
  world.travel(firstWave(scenery.level) + scenery.level.route.length - 2);
  scenery.update(0);
  for (const kind of Object.keys(POWERS) as PowerKind[]) world.powers.spawn(kind, 0, 0);
  stage.rig.mode = 'follow';
  stage.rig.update(0.016, { x: 0, z: 0 }, 0, 0);
  stage.resize(true);

  world.animate(0);
  fxTime.value = world.time;
  draw.begin();
  world.draw(draw);
  draw.markers.ring(Mark.Wave, 0, 0, 2, WHITE, 0.1);
  draw.markers.arrow(Mark.Guide, 0, 0, 0, 1, 1, WHITE, 0.1);
  draw.beams.line(Beam.Laser, 0, 1, 0, 1, 1, 1, 0.1, WHITE, 0.1);
  draw.glows.add(0, 1, 0, 1, WHITE, 0.1);
  draw.bars.add(0, 2, 0, 0.5, 1, 1, WHITE, 0.1);
  draw.domes.add(0, 0, 0, 1, WHITE, 0.1);
  draw.stains.shadow(0, 0, 1, 0.1);
  draw.end();
  effects.debris.burst(0, 1, 0, 1, 4, 1, [WHITE]);
  effects.debris.update(0.001);
  effects.ghosts.spawn(0, 0, 0);
  effects.update(0.001, 0.001);

  // También lo que queda fuera de cámara, lo escondido (la lluvia donde no llueve)
  // y lo que aún no ha salido (los trenes): si no, darían un tirón al asomar.
  const culled: Object3D[] = [];
  const hidden: Object3D[] = [];
  const empty: InstancedMesh[] = [];
  stage.scene.traverse((o) => {
    if (o.frustumCulled) culled.push(o);
    o.frustumCulled = false;
    if (o instanceof InstancedMesh && o.count === 0) {
      empty.push(o);
      o.count = 1;
    }
  });
  scenery.root.traverse((o) => {
    if (o.visible) return;
    hidden.push(o);
    o.visible = true;
  });

  await Promise.race([
    stage.post.precompile(stage.scene, stage.rig.camera).catch(() => {}),
    new Promise((done) => setTimeout(done, TIMEOUT)),
  ]);
  stage.render();
  for (const o of culled) o.frustumCulled = true;
  for (const o of hidden) o.visible = false;
  for (const o of empty) o.count = 0;

  stage.scene.remove(show);
  for (const m of models) releaseRobotModel(m);
  for (const b of bombs) b.mat.dispose();
  effects.clear();
  world.demo = demo;
};
