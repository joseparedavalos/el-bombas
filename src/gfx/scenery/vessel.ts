import { Group, Mesh } from 'three';
import type { Object3D } from 'three';
import type { Level, Prop } from '../../game/level';
import { clamp01, smooth } from '../../game/math';
import { Kit } from '../Kit';
import { shadowOnly } from '../materials';
import type { SurfaceMaterial } from '../materials';
import { PROP_MODELS } from './props';
import { PROP_SHADES } from './shades';

/** Lo que lleva al nivel siguiente: una pieza aparte, con su sombra, que despega cuando El Bombas sube. */
export interface Vessel {
  readonly root: Object3D;
  /** `lift` = segundos desde el despegue; 0 = en tierra. */
  fly(lift: number): void;
}

/** La nave sube a pulso, baja el morro y sale disparada hacia el oeste. */
const cruise = (o: Object3D, { x, z }: Prop, lift: number): void => {
  const rise = smooth(clamp01(lift / 1.5));
  const dash = Math.max(0, lift - 1.1);
  o.position.set(x - dash * dash * 9, rise * 3.4 + dash * dash * 1.6 + Math.sin(lift * 9) * 0.05 * rise, z);
  o.rotation.set(Math.sin(lift * 3.1) * 0.05 * rise, 0, clamp01(dash * 1.6) * 0.3);
};

/** La cápsula se suelta con una sacudida, salta por encima del borde y se tira de cabeza hacia el planeta. */
const dive = (o: Object3D, { x, z }: Prop, lift: number): void => {
  const free = Math.max(0, lift - 0.55);
  const shake = clamp01(lift * 4) * (1 - clamp01(free * 2));
  o.position.set(x + Math.sin(lift * 61) * 0.05 * shake, Math.max(0, 5.2 * free - 4.4 * free * free), z - free * free * 7.5);
  o.rotation.set(-clamp01(free * 0.9) * 1.5, free * 0.9, Math.sin(lift * 47) * 0.02 * shake);
};

export const makeVessel = (level: Level, mat: SurfaceMaterial): Vessel => {
  const p = level.exit!.vessel;
  const body = new Kit();
  PROP_MODELS[p.kind](body, p, level);
  const shade = new Kit();
  PROP_SHADES[p.kind](shade, p, level);
  const cast = new Mesh(shade.build(), shadowOnly);
  cast.castShadow = true;
  const root = new Group();
  // Se le ve por todos los lados: nada de quitarle las caras del norte.
  root.add(new Mesh(body.build([0, 0.7, 0.45]), mat), cast);
  const move = p.kind === 'nave' ? cruise : dive;
  const fly = (lift: number): void => move(root, p, lift);
  fly(0);
  return { root, fly };
};
