import { Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { bombGeometry } from '../gfx/models/props';
import { SurfaceMaterial } from '../gfx/materials';
import type { Robot } from './robots/Robot';

/** `Lost`: cayendo al abismo, ya no estalla. */
export const enum BombState { Flying, Armed, Lost, Dead }

let normal: BufferGeometry | null = null;
let mega: BufferGeometry | null = null;

/** Una mina: vuela en parábola, se adhiere y espera. Las reglas viven en BombSystem. */
export class Bomb {
  readonly mat = new SurfaceMaterial({ color: 0xffc070, strength: 0.6 });
  readonly mesh: Mesh;
  state = BombState.Dead;
  mega = false;
  x = 0;
  y = 0;
  z = 0;
  radius = 0;
  /** Radio real de la explosión (crece si hay varias en el mismo robot). El anillo dibuja este valor. */
  blastRadius = 0;
  damage = 0;
  fuse = 0;
  age = 0;
  beep = 0;
  spin = 0;

  // --- vuelo
  fromX = 0;
  fromY = 0;
  fromZ = 0;
  toX = 0;
  toZ = 0;
  flight = 0;
  flightTime = 1;
  arc = 0;
  target: Robot | null = null;
  /** Un Imán ya le ha torcido el vuelo, o un Ronin la ha devuelto: no se la disputan. */
  lured = false;

  // --- adhesión: desplazamiento en el sistema local del robot
  host: Robot | null = null;
  offA = 0;
  offR = 0;
  offY = 0;
  /** Celda del sólido sobre el que descansa, o -1. */
  cell = -1;
  /** Velocidad de caída al abismo. */
  sinking = 0;

  /** El Hacker que la maneja, si la han pirateado. */
  thief: Robot | null = null;

  // --- detonación
  triggerAt = -1;
  depth = 0;
  chain = 0;
  detonateOnLand = false;

  constructor() {
    normal ??= bombGeometry(false);
    mega ??= bombGeometry(true);
    this.mesh = new Mesh(normal, this.mat);
    this.mesh.castShadow = true;
    this.mesh.visible = false;
  }

  launch(isMega: boolean, radius: number, damage: number, fuse: number): void {
    this.mega = isMega;
    this.mesh.geometry = (isMega ? mega : normal) as BufferGeometry;
    this.mesh.visible = true;
    this.state = BombState.Flying;
    this.radius = this.blastRadius = radius;
    this.damage = damage;
    this.fuse = fuse;
    this.age = 0;
    this.beep = 0.35;
    this.flight = 0;
    this.host = null;
    this.target = null;
    this.thief = null;
    this.lured = false;
    this.cell = -1;
    this.triggerAt = -1;
    this.depth = 0;
    this.detonateOnLand = false;
    this.spin = Math.random() * 6.28;
  }

  get armed(): boolean {
    return this.state === BombState.Armed;
  }
}
