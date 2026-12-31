import { Group } from 'three';
import type { Object3D } from 'three';
import { Bomb } from '../entities/Bomb';
import { POWERS } from '../entities/PowerUp';
import type { PowerKind } from '../entities/PowerUp';
import { ROBOTS, isBossKind } from '../game/config';
import type { RobotKind } from '../game/config';
import { firstWave } from '../game/level';
import type { World } from '../game/World';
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

/**
 * Dibuja una vez, tras la pantalla de carga, un ejemplar de todo lo que puede
 * aparecer. Así los shaders y las geometrías ya están en la GPU y la primera
 * explosión no provoca un tirón.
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
  for (const kind of Object.keys(ROBOTS) as RobotKind[]) {
    const copies = isBossKind(kind) ? 1 : 4;
    for (let i = 0; i < copies; i++) {
      const m = acquireRobotModel(kind, i === copies - 1 && !isBossKind(kind));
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
  world.reset(true, firstWave(scenery.level) + scenery.level.route.length - 2);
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

  // También lo que queda fuera de cámara: si no, cada distrito daría un tirón al asomar.
  const culled: Object3D[] = [];
  stage.scene.traverse((o) => {
    if (o.frustumCulled) culled.push(o);
    o.frustumCulled = false;
  });

  await Promise.race([
    stage.post.precompile(stage.scene, stage.rig.camera).catch(() => {}),
    new Promise((done) => setTimeout(done, TIMEOUT)),
  ]);
  stage.render();
  for (const o of culled) o.frustumCulled = true;

  stage.scene.remove(show);
  for (const m of models) releaseRobotModel(m);
  for (const b of bombs) b.mat.dispose();
  effects.clear();
};
