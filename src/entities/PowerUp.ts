import type { Mesh } from 'three';

export type PowerKind = 'bomb' | 'radius' | 'speed' | 'shield' | 'mega';

export const POWERS: Record<PowerKind, { label: string; color: number }> = {
  bomb: { label: '+1 BOMBA', color: 0xffae1c },
  radius: { label: '+RADIO', color: 0xff5a3c },
  speed: { label: '+VELOCIDAD', color: 0x7dff4a },
  shield: { label: 'ESCUDO', color: 0x2ff0ff },
  mega: { label: '¡MEGA BOMBA!', color: 0xff48d0 },
};

export interface PowerUp {
  kind: PowerKind;
  x: number;
  z: number;
  age: number;
  mesh: Mesh;
  /** Impulso inicial al salir despedido de la caja. */
  vx: number;
  vz: number;
}
