import { Color, InstancedMesh, Matrix4, Object3D } from 'three';
import type { BufferGeometry, Scene } from 'three';
import { premultiplied } from './batches';

const MAX = 7;
const LIFE = 0.34;

/** Estela del dash: siluetas holográficas del protagonista que se apagan. */
export class Ghosts {
  private readonly mesh: InstancedMesh;
  private readonly age = new Float32Array(MAX).fill(LIFE);
  private readonly dummy = new Object3D();
  private readonly color = new Color();
  private head = 0;
  private live = false;

  constructor(scene: Scene, geometry: BufferGeometry) {
    this.mesh = new InstancedMesh(geometry, premultiplied(
      /* glsl */ `
      varying vec3 vC; varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 w = instanceMatrix * vec4( position, 1.0 );
        vN = mat3( instanceMatrix ) * normal; vV = cameraPosition - w.xyz; vC = instanceColor; vY = w.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
      /* glsl */ `
      varying vec3 vC; varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
        float scan = 0.75 + 0.25 * sin( vY * 42.0 );
        gl_FragColor = vec4( vC * ( 0.10 + f * f * 0.85 ) * scan, 0.0 );
      }`,
    ), MAX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    const hidden = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) {
      this.mesh.setMatrixAt(i, hidden);
      this.mesh.setColorAt(i, this.color.setRGB(0, 0, 0));
    }
    scene.add(this.mesh);
  }

  spawn(x: number, z: number, heading: number): void {
    this.dummy.position.set(x, 0, z);
    this.dummy.rotation.y = heading;
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(this.head, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.age[this.head] = 0;
    this.head = (this.head + 1) % MAX;
    this.live = true;
  }

  update(dt: number): void {
    this.mesh.visible = this.live;
    if (!this.live) return;
    this.live = false;
    for (let i = 0; i < MAX; i++) {
      this.age[i]! += dt;
      const k = Math.max(0, 1 - this.age[i]! / LIFE);
      if (k > 0) this.live = true;
      this.mesh.setColorAt(i, this.color.setRGB(0.12 * k, 0.95 * k, 1.25 * k));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.age.fill(LIFE);
    this.live = true;
    this.update(0);
  }

  /** Para precompilar su shader aunque no haya ninguna estela. */
  get object(): InstancedMesh {
    return this.mesh;
  }
}
