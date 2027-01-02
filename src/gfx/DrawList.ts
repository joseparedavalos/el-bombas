import { Group } from 'three';
import type { Texture } from 'three';
import { Bars, Beams, Domes, Glows, Markers, Stains } from './batches';

/** Primitivas que cualquier entidad puede dibujar cada fotograma sin crear objetos. */
export class DrawList {
  readonly root = new Group();
  readonly markers = new Markers();
  readonly beams = new Beams();
  readonly glows = new Glows();
  readonly bars = new Bars();
  readonly stains: Stains;
  readonly domes: Domes;
  private readonly all;

  constructor(noise: Texture) {
    this.stains = new Stains(noise);
    this.domes = new Domes(noise);
    this.all = [this.stains, this.markers, this.domes, this.beams, this.glows, this.bars] as const;
    for (const b of this.all) this.root.add(b.mesh);
  }

  begin(): void {
    for (const b of this.all) b.begin();
  }

  end(): void {
    for (const b of this.all) b.end();
  }
}
