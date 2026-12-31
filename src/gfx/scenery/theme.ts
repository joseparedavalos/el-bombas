import type { Object3D } from 'three';
import type { Level, LevelId, Sector } from '../../game/level';
import type { Kit } from '../Kit';
import type { SurfaceMaterial } from '../materials';
import type { Stage } from '../Stage';
import { City } from './City';
import { cityExtras } from './cityExtras';
import { buildDecks } from './decor';
import { Finish } from './floorLayers';
import { buildPylons } from './structure';

/** Lo que se ve allá abajo. Acompaña a la cámara: `update` recibe el punto que mira. */
export interface Backdrop {
  readonly root: Object3D;
  update(x: number, z: number): void;
}

/** Piezas de un nivel con vida propia. Las `still` no cambian de sitio (aunque giren sus instancias). */
export interface Extras {
  readonly still: readonly Object3D[];
  readonly moving: readonly Object3D[];
  update(t: number): void;
}
export type ExtrasMaker = (level: Level, mat: SurfaceMaterial) => Extras;

/** Lo que distingue a un nivel de otro, aparte de lo que decide cada distrito. */
export interface Theme {
  /** Acabados de suelo que usa: una capa de textura cada uno. */
  readonly finishes: readonly Finish[];
  backdrop(stage: Stage): Backdrop;
  /** Lo que sostiene un distrito y se pierde hacia abajo. */
  support(k: Kit, level: Level, sector: Sector): void;
  readonly extras: ExtrasMaker;
}

export const THEMES: Record<LevelId, Theme> = {
  ciudad: {
    finishes: [Finish.Plate, Finish.Asphalt, Finish.Paving, Finish.Concrete, Finish.Hex],
    backdrop: (stage) => new City(stage.haze, stage.cityGlow),
    support(k, level, sector) {
      buildPylons(k, sector);
      buildDecks(k, level, sector);
    },
    extras: cityExtras,
  },
};
