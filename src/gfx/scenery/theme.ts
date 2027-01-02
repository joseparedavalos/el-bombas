import type { Object3D } from 'three';
import type { Level, LevelId, Sector } from '../../game/level';
import type { Kit } from '../Kit';
import type { SurfaceMaterial } from '../materials';
import type { Stage } from '../Stage';
import { buildBeltRails } from './Belts';
import { City } from './City';
import { cityExtras } from './cityExtras';
import { buildDecks } from './decks';
import { Finish } from './floorLayers';
import { Mega } from './Mega';
import { Look } from './Signs';
import type { Sign } from './Signs';
import { buildSlums } from './slumDecor';
import { slumExtras } from './slumExtras';
import { Space } from './Space';
import { buildKeel } from './stationDecor';
import { stationExtras } from './stationExtras';
import { buildPylons, EDGE } from './structure';

/** Lo que se ve allá abajo. Acompaña a la cámara: `update` recibe el punto que mira. */
export interface Backdrop {
  readonly root: Object3D;
  update(x: number, z: number): void;
}

/** Piezas de un nivel con vida propia. Las `still` no cambian de sitio (aunque giren sus instancias). */
export interface Extras {
  readonly still: readonly Object3D[];
  readonly moving: readonly Object3D[];
  /** `lift` = segundos desde que despegó la nave de salida; 0 = sigue posada. */
  update(t: number, lift: number): void;
}
export type ExtrasMaker = (level: Level, mat: SurfaceMaterial) => Extras;

/** Lo que distingue a un nivel de otro, aparte de lo que decide cada distrito. */
export interface Theme {
  /** Acabados de suelo que usa: una capa de textura cada uno. */
  readonly finishes: readonly Finish[];
  backdrop(stage: Stage): Backdrop;
  /** Lo que sostiene un distrito y se pierde hacia abajo. */
  support(k: Kit, level: Level, sector: Sector): void;
  /** Rótulos sueltos, además de los que lleve cada edificio. */
  readonly signs: readonly Sign[];
  /** Llueve: suelo mojado con reflejos, charcos y gotas. */
  readonly wet?: boolean;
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
    signs: [
      { key: 'logo', x: 9.2, y: 2.75, z: -15.3, w: 8.6, tilt: 0.62, color: 0xffa62e, gain: 1.35, look: Look.Holo },
      { key: 'PISTA 3', x: 20.2, y: 6.5, z: -45.4, w: 4.4, tilt: 0.5, color: EDGE.helipuerto, gain: 1.4, look: Look.Holo },
      { key: 'CARGA', x: -44, y: 6.2, z: -14.2, w: 4, tilt: 0.55, color: EDGE.muelles, gain: 1.4 },
      { key: 'VIVERO', x: -18.6, y: 3.1, z: 31.4, w: 3, tilt: 0.6, color: EDGE.jardin, gain: 1.3 },
      { key: '¡CALIENTE!', x: -7.5, y: 2.75, z: -40.2, w: 3.2, tilt: 0.5, color: EDGE.fundicion, gain: 1.3 },
    ],
    extras: cityExtras,
  },
  estacion: {
    finishes: [Finish.Plate, Finish.Hull, Finish.Cell, Finish.Cryo, Finish.Core],
    backdrop: (stage) => new Space(stage.haze, stage.cityGlow),
    support(k, level, sector) {
      buildKeel(k, sector);
      buildBeltRails(k, level, sector);
    },
    signs: [
      { key: 'HANGAR 7', x: -37.5, y: 7.2, z: 13.7, w: 7.4, tilt: 0.5, color: EDGE.hangar, gain: 1.3, look: Look.Holo },
      { key: 'EN MARCHA', x: -4.6, y: 5.1, z: 16.2, w: 4.6, tilt: 0.55, color: EDGE.montaje, gain: 1.4 },
      { key: 'LÍNEA 04', x: 13.4, y: 5.1, z: 16.2, w: 4.2, tilt: 0.55, color: 0xffae1c, gain: 1.4 },
      { key: '¡METEOROS!', x: 54.8, y: 4.2, z: -8, w: 4.6, tilt: 0.5, color: 0xff5a30, gain: 1.4, look: Look.Holo },
      { key: 'CRIOLAB', x: 36, y: 4.6, z: -45.6, w: 5.2, tilt: 0.5, color: EDGE.criolab, gain: 1.2, look: Look.Holo },
      { key: '−196 °C', x: 27.6, y: 3.9, z: -45.4, w: 2.9, tilt: 0.55, color: 0x6fd8ff, gain: 1.3 },
      { key: '¡PELIGRO!', x: 44.6, y: 3.9, z: -45.4, w: 3.1, tilt: 0.55, color: 0xffb02e, gain: 1.3 },
      { key: 'REACTOR', x: -19.5, y: 5.4, z: -44.2, w: 6.4, tilt: 0.5, color: EDGE.nucleo, gain: 1.5, look: Look.Holo },
    ],
    extras: stationExtras,
  },
  barrio: {
    finishes: [Finish.Street, Finish.Metro, Finish.Lounge, Finish.Dance, Finish.Tar, Finish.Throne],
    backdrop: (stage) => new Mega(stage.haze, stage.cityGlow, stage.blackout),
    support: buildSlums,
    wet: true,
    signs: [
      { key: 'MERCADO', x: -36, y: 5.74, z: 17.6, w: 5.2, tilt: 0.3, color: 0xffb02e, gain: 1.5 },
      { key: 'メトロ', x: -43, y: 4.3, z: -17.9, w: 3.6, tilt: 0.5, color: EDGE.anden, gain: 1.6 },
      { key: 'ANDÉN 0', x: -21, y: 4.5, z: -17.7, w: 5.6, tilt: 0.5, color: EDGE.anden, gain: 1.4, look: Look.Holo },
      { key: '¡NO CRUZAR!', x: -4, y: 4.2, z: -17.9, w: 4.4, tilt: 0.5, color: 0xff3b4a, gain: 1.5 },
      { key: 'logo', x: 9.8, y: 3.6, z: 17.0, w: 12, h: 4.4, tilt: 0.14, color: EDGE.club, gain: 1, look: Look.Screen },
      { key: 'CLUB VOLTAJE', x: 9.8, y: 8.6, z: 16.6, w: 9.6, tilt: 0.5, color: 0xff3fc8, gain: 1.5, look: Look.Holo },
      { key: '|クラブ', x: -3.6, y: 4, z: 17.3, w: 1.2, tilt: 0.14, color: 0x22e6ff, gain: 1.7 },
      { key: 'ボンバス', x: 51.8, y: 2.98, z: -14.5, w: 10.1, h: 3.66, tilt: 0.5, color: 0xff2f9a, gain: 1.05, look: Look.Screen },
      { key: 'デンキ', x: 40.6, y: 3.2, z: -15.1, w: 3.2, tilt: 0.5, color: 0xffd23a, gain: 1.6 },
    ],
    extras: slumExtras,
  },
};
