import { Color, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { Scene } from 'three';
import { ARENA } from '../game/config';
import { rand } from '../game/math';
import type { RGB } from './batches';
import { Kit } from './Kit';
import { SurfaceMaterial } from './materials';

const MAX = 150;
const GRAVITY = 21;

interface Chunk {
  readonly pos: Vector3;
  readonly vel: Vector3;
  readonly axis: Vector3;
  readonly rot: Quaternion;
  readonly size: Vector3;
  spin: number;
  life: number;
}

/** Restos metálicos: caen, rebotan y ruedan. Un solo InstancedMesh para todos. */
export class Debris {
  private readonly mesh: InstancedMesh;
  private readonly chunks: Chunk[] = [];
  private head = 0;
  private live = false;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly c = new Color();

  constructor(scene: Scene) {
    const k = new Kit();
    k.box(1, 1, 1, { color: 0xffffff, metal: 0.55, rough: 0.42, bevel: 0 });
    k.box(0.5, 0.3, 1.04, { color: 0xffffff, metal: 0.3, rough: 0.5, glow: 0.9, bevel: 0 });
    this.mesh = new InstancedMesh(k.build(), new SurfaceMaterial({ color: 0xffffff, strength: 0.25 }), MAX);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    const hidden = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) {
      this.chunks.push({ pos: new Vector3(), vel: new Vector3(), axis: new Vector3(0, 1, 0), rot: new Quaternion(), size: new Vector3(), spin: 0, life: 0 });
      this.mesh.setMatrixAt(i, hidden);
      this.mesh.setColorAt(i, this.c.setRGB(1, 1, 1));
    }
    scene.add(this.mesh);
  }

  /** Lanza `n` trozos desde un cuerpo de radio `r`, repartiendo los colores dados. */
  burst(x: number, y: number, z: number, r: number, n: number, force: number, colors: readonly RGB[]): void {
    for (let i = 0; i < n; i++) {
      const c = this.chunks[this.head]!;
      const a = rand(0, Math.PI * 2);
      const out = rand(0.25, 1);
      c.pos.set(x + Math.sin(a) * r * out * 0.6, y + rand(-0.2, 0.4) * r, z + Math.cos(a) * r * out * 0.6);
      c.vel.set(Math.sin(a) * force * out, rand(0.55, 1.25) * force, Math.cos(a) * force * out);
      c.axis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      c.rot.setFromAxisAngle(c.axis, rand(0, 6));
      const s = rand(0.12, 0.27) * (0.65 + r * 0.55);
      c.size.set(s, s * rand(0.35, 0.8), s * rand(0.7, 1.5));
      c.spin = rand(6, 18);
      c.life = rand(1.1, 2.3);
      const col = colors[i % colors.length]!;
      this.mesh.setColorAt(this.head, this.c.setRGB(col[0], col[1], col[2]));
      this.head = (this.head + 1) % MAX;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.live = this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.live) return;
    let alive = 0;
    for (let i = 0; i < MAX; i++) {
      const c = this.chunks[i]!;
      if (c.life <= 0) continue;
      c.life -= dt;
      alive++;
      c.vel.y -= GRAVITY * dt;
      c.pos.addScaledVector(c.vel, dt);
      const floor = c.size.y * 0.5;
      if (c.pos.y < floor && c.vel.y < 0) {
        c.pos.y = floor;
        c.vel.y = c.vel.y < -1.4 ? -c.vel.y * 0.36 : 0;
        c.vel.x *= 0.62;
        c.vel.z *= 0.62;
        c.spin *= 0.55;
      }
      if (Math.abs(c.pos.x) > ARENA.halfW - 0.1) {
        c.pos.x = Math.sign(c.pos.x) * (ARENA.halfW - 0.1);
        c.vel.x *= -0.5;
      }
      if (Math.abs(c.pos.z) > ARENA.halfD - 0.1) {
        c.pos.z = Math.sign(c.pos.z) * (ARENA.halfD - 0.1);
        c.vel.z *= -0.5;
      }
      if (c.spin > 0.2) c.rot.premultiply(this.q.setFromAxisAngle(c.axis, c.spin * dt));
      const shrink = c.life <= 0 ? 0 : Math.min(1, c.life * 3.2);
      this.m.compose(c.pos, c.rot, this.s.copy(c.size).multiplyScalar(shrink));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.live = this.mesh.visible = alive > 0;
  }

  clear(): void {
    for (const c of this.chunks) if (c.life > 0) c.life = 1e-4;
    this.live = true;
    this.update(0.001);
  }
}
