import { PerspectiveCamera, Vector3 } from 'three';
import type { Vec2 } from '../game/MapGrid';
import { clamp, damp, dampAngle, lerp } from '../game/math';

const FOV = 40;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const PITCH = 54 * (Math.PI / 180);
/** Alto y ancho mínimos (en metros, en el plano del jugador) que deben verse. */
const VIEW_H = 15.6;
const VIEW_W = 12.4;

export type CameraMode = 'orbit' | 'follow' | 'death';

/** Algo enorme que no cabe en cuadro. `far` = cuánto se aleja la cámara para abarcarlo. */
export interface Gaze extends Vec2 {
  far: number;
}

/**
 * Cámara cenital inclinada (54°). Sigue al jugador con suavidad, se adelanta
 * hacia la mira y vibra según el "trauma" acumulado por las explosiones.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 220);
  mode: CameraMode = 'orbit';
  /** De viaje entre distritos la cámara se aleja un poco: 0..1. */
  roam = 0;
  /** La cámara se inclina hacia ello sin perder al jugador. */
  gaze: Gaze | null = null;
  /** Escala global de la vibración (accesibilidad). */
  shakeScale = 1;
  /** Hay controles táctiles en pantalla: el jugador no debe quedar debajo. */
  thumbs = false;

  /** Punto del suelo al que mira. */
  readonly focus = new Vector3();
  private yaw = 0.5;
  private pitch = 0.6;
  private dist = 26;
  /** Distancia de encuadre con la que se calculó `dist`. */
  private framed = 0;
  private lookX = 0;
  private lookZ = 0;
  private leanX = 0;
  private leanZ = 0;
  /** Cuánto se ha alejado para abarcarlo. */
  private wide = 0;
  private trauma = 0;
  private readonly kickV = new Vector3();
  private time = 0;
  private readonly glance = { x: 0, z: 0, t: 0, life: 0 };

  /** Distancia que encuadra lo mismo en vertical y en horizontal. */
  private frameDistance(): number {
    return Math.max(VIEW_H / (2 * TAN), VIEW_W / (2 * TAN * this.camera.aspect));
  }

  get distance(): number {
    return this.dist;
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Empujón seco en una dirección (retroceso, onda expansiva cercana). */
  kick(dx: number, dz: number, amount: number): void {
    this.kickV.x += dx * amount;
    this.kickV.z += dz * amount;
  }

  /** Mira un momento hacia un punto de interés (llegada de un mini-jefe). */
  glanceAt(x: number, z: number, seconds: number): void {
    Object.assign(this.glance, { x, z, t: 0, life: seconds });
  }

  update(dt: number, target: { x: number; z: number }, aimX: number, aimZ: number): void {
    this.time += dt;
    const cam = this.camera;
    const portrait = cam.aspect < 1;
    const base = this.frameDistance();
    // Al girar el teléfono se ve lo mismo desde el primer instante, sin esperar a la cámara.
    if (this.framed > 0) this.dist *= base / this.framed;
    this.framed = base;

    if (this.mode === 'orbit') {
      // Vaivén en vez de vuelta completa: los edificios quedan siempre al fondo.
      this.yaw = Math.sin(this.time * 0.11) * 0.62;
      this.pitch = damp(this.pitch, 0.72, 2, dt);
      this.dist = damp(this.dist, portrait ? base * 1.02 : base * 1.22, 2, dt);
      this.focus.x = damp(this.focus.x, target.x, 1.4, dt);
      this.focus.z = damp(this.focus.z, target.z, 1.4, dt);
    } else {
      const death = this.mode === 'death';
      this.yaw = dampAngle(this.yaw, 0, 3.4, dt);
      this.pitch = damp(this.pitch, death ? 0.78 : PITCH, 3.4, dt);
      this.dist = damp(this.dist, death ? base * 0.66 : base * (1 + this.roam * 0.13 + this.wide), death ? 1.6 : 2.6, dt);

      // Adelanto hacia la mira, muy amortiguado para no marear.
      const lead = death ? 0 : 0.24;
      this.lookX = damp(this.lookX, (aimX - target.x) * lead, 4.5, dt);
      this.lookZ = damp(this.lookZ, (aimZ - target.z) * lead, 4.5, dt);

      const at = death ? null : this.gaze;
      const dz = at ? at.z - target.z : 0;
      // En vertical se ve de sobra hacia el fondo: solo se inclina si aun así quedaría bajo el marcador.
      const lean = clamp(dz * 0.45, -5.5, 3);
      this.leanX = damp(this.leanX, at ? clamp((at.x - target.x) * 0.3, -3, 3) : 0, 2.2, dt);
      this.leanZ = damp(this.leanZ, portrait ? Math.min(lean * 0.35, clamp(dz + 11, -5.5, 0)) : lean, 2.2, dt);
      this.wide = damp(this.wide, at ? at.far * (portrait ? 0.6 : 1) : 0, 1.6, dt);

      let fx = target.x + this.lookX + this.leanX;
      let fz = target.z + this.lookZ + this.leanZ;
      // En vertical los pulgares tapan el tercio inferior: el jugador se encuadra más arriba.
      if (this.thumbs && portrait) fz += 3.1;

      const g = this.glance;
      if (g.t < g.life) {
        g.t += dt;
        const w = Math.sin(Math.min(1, g.t / g.life) * Math.PI) * 0.6;
        fx = lerp(fx, g.x, w);
        fz = lerp(fz, g.z, w);
      }
      const follow = death ? 5 : 6.5;
      this.focus.x = damp(this.focus.x, death ? target.x : fx, follow, dt);
      this.focus.z = damp(this.focus.z, death ? target.z : fz, follow, dt);
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.55);
    this.kickV.multiplyScalar(Math.exp(-11 * dt));
    const s = this.trauma * this.trauma * this.shakeScale;
    const t = this.time * 34;
    const sx = (Math.sin(t * 1.03) + Math.sin(t * 2.17 + 1.3) * 0.6) * s * 0.42;
    const sy = (Math.sin(t * 1.31 + 4.1) + Math.sin(t * 1.93 + 2.2) * 0.6) * s * 0.42;
    const roll = Math.sin(t * 0.87 + 0.7) * s * 0.022;

    const fx = this.focus.x + sx + this.kickV.x * this.shakeScale;
    const fz = this.focus.z + sy + this.kickV.z * this.shakeScale;
    const ch = Math.cos(this.pitch) * this.dist;
    cam.position.set(fx + Math.sin(this.yaw) * ch, Math.sin(this.pitch) * this.dist, fz + Math.cos(this.yaw) * ch);
    cam.lookAt(fx, 0, fz);
    cam.rotateZ(roll);
    cam.updateMatrixWorld();
  }

  /** Corte a un plano general sobre (x, z) que baja en picado hasta el jugador. */
  reveal(x: number, z: number): void {
    this.settle();
    this.focus.set(x, 0, z);
    this.yaw = 0.32;
    this.pitch = 0.98;
    this.framed = this.frameDistance();
    this.dist = this.framed * 2.5;
  }

  /** Olvida sacudidas y miradas de la partida anterior; la transición sigue siendo suave. */
  settle(): void {
    this.lookX = this.lookZ = this.leanX = this.leanZ = this.wide = 0;
    this.gaze = null;
    this.trauma = 0;
    this.roam = 0;
    this.kickV.set(0, 0, 0);
    this.glance.life = 0;
  }
}
