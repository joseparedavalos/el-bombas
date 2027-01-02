import { PointLight } from 'three';
import type { Scene } from 'three';
import type { RGB } from './batches';

interface Slot {
  light: PointLight;
  age: number;
  life: number;
  peak: number;
}

/**
 * Luces puntuales reutilizables para destellos. El número es fijo desde el
 * arranque: cambiarlo obligaría a recompilar todos los shaders en plena partida.
 */
export class LightPool {
  private readonly slots: Slot[] = [];

  constructor(scene: Scene, count: number) {
    for (let i = 0; i < count; i++) {
      const light = new PointLight(0xffffff, 0, 10, 1.6);
      light.position.set(0, -50, 0);
      scene.add(light);
      this.slots.push({ light, age: 1, life: 1, peak: 0 });
    }
  }

  flash(x: number, y: number, z: number, color: RGB, intensity: number, distance: number, life: number): void {
    // Roba la luz que menos esté aportando ahora mismo.
    let best = this.slots[0]!;
    for (const s of this.slots) if (s.light.intensity < best.light.intensity) best = s;
    if (best.light.intensity > intensity) return;
    best.light.position.set(x, y, z);
    best.light.color.setRGB(color[0], color[1], color[2]);
    best.light.distance = distance;
    best.light.intensity = intensity;
    best.peak = intensity;
    best.age = 0;
    best.life = life;
  }

  update(dt: number): void {
    for (const s of this.slots) {
      if (s.light.intensity === 0) continue;
      s.age += dt;
      const k = Math.max(0, 1 - s.age / s.life);
      s.light.intensity = s.peak * k * k;
    }
  }

  clear(): void {
    for (const s of this.slots) s.light.intensity = 0;
  }
}
