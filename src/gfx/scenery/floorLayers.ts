import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { makeCanvas } from '../textures';
import type { Ctx } from '../textures';
import { asphalt, concrete, hex, paving, plate } from './cityFloors';
import { fill } from './paint';
import type { Layer } from './paint';
import { dance, lounge, metro, street, tar, throne } from './slumFloors';
import { cell, core, cryo, hull } from './stationFloors';

/** Acabados de suelo. Cada nivel elige los suyos: uno por capa de textura. */
export const enum Finish {
  /** Planchas de acero atornilladas. */
  Plate = 0,
  Asphalt = 1,
  /** Baldosas de acera. */
  Paving = 2,
  Concrete = 3,
  /** Hexágonos de cerámica y césped sintético. */
  Hex = 4,
  /** Paneles claros del casco de una nave. */
  Hull = 5,
  /** Células fotovoltaicas. */
  Cell = 6,
  /** Baldosa helada de laboratorio. */
  Cryo = 7,
  /** Losas oscuras del reactor, con venas de luz. */
  Core = 8,
  /** Losas de calle, parcheadas y con canaletas. */
  Street = 9,
  /** Baldosa de andén. */
  Metro = 10,
  /** Mármol negro del club. */
  Lounge = 11,
  /** Paneles de luz de la pista de baile. */
  Dance = 12,
  /** Tela asfáltica de azotea. */
  Tar = 13,
  /** Piedra negra con la hoja de cáñamo grabada. */
  Throne = 14,
}

const LAYERS: Record<Finish, Layer> = {
  [Finish.Plate]: plate, [Finish.Asphalt]: asphalt, [Finish.Paving]: paving, [Finish.Concrete]: concrete, [Finish.Hex]: hex,
  [Finish.Hull]: hull, [Finish.Cell]: cell, [Finish.Cryo]: cryo, [Finish.Core]: core,
  [Finish.Street]: street, [Finish.Metro]: metro, [Finish.Lounge]: lounge, [Finish.Dance]: dance, [Finish.Tar]: tar, [Finish.Throne]: throne,
};

export interface FloorLayers {
  /** Acabado de cada capa, en orden. */
  readonly finishes: readonly Finish[];
  /** rgb = color, a = máscara de luz. */
  readonly color: DataArrayTexture;
  /** rg = normal, b = rugosidad, a = metal. */
  readonly detail: DataArrayTexture;
}

const pixels = (size: number, draw: (g: Ctx, s: number) => void): Uint8ClampedArray => {
  const [, g] = makeCanvas(size, size, true);
  draw(g, size);
  return g.getImageData(0, 0, size, size).data;
};

const arrayTexture = (data: Uint8Array, size: number, depth: number, srgb: boolean, anisotropy: number): DataArrayTexture => {
  const t = new DataArrayTexture(data as Uint8Array<ArrayBuffer>, size, size, depth);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
};

/** Pinta las capas de suelo de un nivel. Ocurre una sola vez, tras una pantalla de carga. */
export const makeFloorLayers = (finishes: readonly Finish[], high: boolean, anisotropy: number): FloorLayers => {
  const cs = high ? 1024 : 512;
  const ds = 512;
  const color = new Uint8Array(cs * cs * 4 * finishes.length);
  const detail = new Uint8Array(ds * ds * 4 * finishes.length);
  finishes.forEach((finish, l) => {
    const layer = LAYERS[finish];
    const albedo = pixels(cs, (g, s) => layer.paint(g, s));
    const { light } = layer;
    const lit = light ? pixels(cs, (g, s) => {
      fill(g, s, '#000');
      light(g, s);
    }) : null;
    const co = l * cs * cs * 4;
    color.set(albedo, co);
    for (let i = 0; i < cs * cs; i++) color[co + i * 4 + 3] = lit ? lit[i * 4]! : 0;

    const h = pixels(ds, (g, s) => layer.height(g, s));
    const r = pixels(ds, (g, s) => layer.rough(g, s));
    const d = l * ds * ds * 4;
    const m = ds - 1;
    for (let y = 0; y < ds; y++) {
      const up = ((y - 1) & m) * ds;
      const dn = ((y + 1) & m) * ds;
      for (let x = 0; x < ds; x++) {
        const i = y * ds + x;
        const nx = ((h[(y * ds + ((x - 1) & m)) * 4]! - h[(y * ds + ((x + 1) & m)) * 4]!) / 255) * layer.bump;
        const ny = ((h[(up + x) * 4]! - h[(dn + x) * 4]!) / 255) * layer.bump;
        const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
        detail[d + i * 4] = nx * k + 127.5;
        detail[d + i * 4 + 1] = ny * k + 127.5;
        detail[d + i * 4 + 2] = r[i * 4]!;
        detail[d + i * 4 + 3] = layer.metal * 255;
      }
    }
  });
  const depth = finishes.length;
  return { finishes, color: arrayTexture(color, cs, depth, true, anisotropy), detail: arrayTexture(detail, ds, depth, false, anisotropy) };
};
