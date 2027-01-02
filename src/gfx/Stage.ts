import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial,
  PCFShadowMap, PMREMGenerator, SRGBColorSpace, Scene, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import type { IUniform, WebGLRenderTarget } from 'three';
import { lerp } from '../game/math';
import { CameraRig } from './CameraRig';
import { LightPool } from './LightPool';
import { PostFX } from './PostFX';
import { FrameGovernor, TIERS, initialTier } from './quality';
import type { Mood } from './scenery/mood';

/** Del suelo hacia el sol, y mitad del recuadro que cubre el mapa de sombras. */
const SUN = new Vector3(-11, 24, 9);
const SHADE_W = 21;
const SHADE_H = 18;

/** Renderer, escena, luces y calidad. No sabe nada de las reglas del juego. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly rig = new CameraRig();
  readonly post: PostFX;
  readonly lights: LightPool;
  readonly governor: FrameGovernor;
  readonly highDetail: boolean;
  /** Tamaño del lienzo en píxeles CSS. */
  readonly size = new Vector2(1, 1);
  /**
   * El lienzo ya no muestra el último fotograma (giro del teléfono, contexto
   * recuperado, vuelta de otra app): hay que redibujarlo incluso en pausa.
   */
  stale = true;

  /** Color de la bruma y del fondo, y resplandor de la ciudad de abajo: los leen los shaders del decorado. */
  readonly haze = new Color(0x0b1a30);
  readonly cityGlow = new Color(0x3aa8ff);
  /** Lluvia: 0 = seco, 1 = aguacero. */
  readonly rain: IUniform<number> = { value: 0 };
  /** Apagón: (x, z) de donde sale, hasta dónde ha llegado la oscuridad y hasta dónde ha vuelto la luz. */
  readonly blackout: IUniform<Vector4> = { value: new Vector4() };

  private readonly v = new Vector3();
  private readonly sun = new DirectionalLight(0xdce9ff, 2.5);
  private readonly sky = new HemisphereLight(0xa4c6ff, 0x1c2c44, 0.85);
  /** Ejes horizontal y vertical del mapa de sombras. */
  private readonly shadeX = new Vector3(0, 1, 0).cross(SUN).normalize();
  private readonly shadeY = SUN.clone().normalize().cross(this.shadeX);
  private readonly tint = new Color();
  private env: WebGLRenderTarget | null = null;
  private tier: number;

  constructor(readonly canvas: HTMLCanvasElement, readonly mobile: boolean) {
    this.renderer = new WebGLRenderer({
      canvas,
      // El antialias lo hace el render target multimuestra de PostFX.
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;

    this.scene.background = this.haze;
    const fog = new Fog(0, 30, 70);
    fog.color = this.haze;
    this.scene.fog = fog;
    this.scene.add(this.sky);

    const sun = this.sun;
    sun.castShadow = true;
    const c = sun.shadow.camera;
    c.left = -SHADE_W;
    c.right = SHADE_W;
    c.top = SHADE_H;
    c.bottom = -SHADE_H;
    c.near = 1;
    c.far = 56;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.2;
    this.scene.add(sun, sun.target);

    this.lights = new LightPool(this.scene, mobile ? 3 : 4);
    this.post = new PostFX(this.renderer);
    const { tier, locked } = initialTier(mobile);
    this.tier = tier;
    this.highDetail = tier < 2;
    this.governor = new FrameGovernor(tier, locked, (t) => this.setTier(t));
    this.buildEnvironment();
    this.setTier(tier);

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
      // Lo que hubiera en la GPU murió con el contexto anterior: no hay nada que liberar.
      this.env = null;
      this.buildEnvironment();
      this.setTier(this.tier);
    });
  }

  /** La GPU nos ha echado (pasa en móviles tras un rato en segundo plano). */
  get lost(): boolean {
    return this.renderer.getContext().isContextLost();
  }

  get tierName(): string {
    return TIERS[this.tier]!.name;
  }

  private setTier(i: number): void {
    const t = TIERS[i]!;
    this.tier = i;
    this.post.configure(t.samples, t.bloom);
    this.sun.castShadow = t.shadow > 0;
    if (t.shadow > 0 && this.sun.shadow.mapSize.x !== t.shadow) {
      this.sun.shadow.mapSize.set(t.shadow, t.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.resize(true);
  }

  resize(force = false): void {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    if (!force && w === this.size.x && h === this.size.y) return;
    this.stale = true;
    this.size.set(w, h);
    const dpr = Math.min(window.devicePixelRatio || 1, 2, TIERS[this.tier]!.dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const px = this.renderer.getDrawingBufferSize(new Vector2());
    this.post.setSize(px.x, px.y);
    this.rig.camera.aspect = w / h;
    this.rig.camera.updateProjectionMatrix();
  }

  /** Proyecta un punto del mundo a píxeles CSS. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } {
    const v = this.v.set(x, y, z).project(this.rig.camera);
    return { x: (v.x * 0.5 + 0.5) * this.size.x, y: (0.5 - v.y * 0.5) * this.size.y };
  }

  /** Punto del plano horizontal a la altura `height` que hay bajo un píxel. */
  pick(clientX: number, clientY: number, height: number): { x: number; z: number } | null {
    const cam = this.rig.camera;
    const v = this.v.set((clientX / this.size.x) * 2 - 1, 1 - (clientY / this.size.y) * 2, 0.5).unproject(cam).sub(cam.position);
    if (v.y > -1e-4) return null;
    const t = (height - cam.position.y) / v.y;
    return { x: cam.position.x + v.x * t, z: cam.position.z + v.z * t };
  }

  /** Se acerca al ambiente de un distrito. `k` = 1 lo aplica de golpe. */
  setMood(m: Mood, k: number): void {
    const { tint, sky, sun } = this;
    this.haze.lerp(tint.setHex(m.haze), k);
    this.cityGlow.lerp(tint.setHex(m.city), k);
    sky.color.lerp(tint.setHex(m.sky), k);
    sky.groundColor.lerp(tint.setHex(m.ground), k);
    sky.intensity = lerp(sky.intensity, m.fill, k);
    sun.color.lerp(tint.setHex(m.sun), k);
    sun.intensity = lerp(sun.intensity, m.key, k);
    this.rain.value = lerp(this.rain.value, m.rain ?? 0, k);
  }

  /**
   * El sol acompaña a la cámara, así un solo mapa de sombras sirve para todo
   * el nivel. Avanza de téxel en téxel: si no, los bordes temblarían al andar.
   */
  private followSun(): void {
    const { sun, shadeX, shadeY, v } = this;
    const { focus, distance } = this.rig;
    // En pantalla se ve más suelo por delante del jugador que por detrás.
    v.set(focus.x, 0, focus.z - distance * 0.13);
    const snap = (axis: Vector3, size: number, texels: number): void => {
      const step = size / Math.max(1, texels);
      const at = v.dot(axis);
      v.addScaledVector(axis, Math.round(at / step) * step - at);
    };
    snap(shadeX, SHADE_W * 2, sun.shadow.mapSize.x);
    snap(shadeY, SHADE_H * 2, sun.shadow.mapSize.y);
    sun.target.position.copy(v);
    sun.position.copy(v).add(SUN);
  }

  render(): void {
    const fog = this.scene.fog as Fog;
    fog.near = this.rig.distance + 6;
    fog.far = this.rig.distance + 52;
    this.followSun();
    this.renderer.info.reset();
    this.post.render(this.scene, this.rig.camera);
    this.stale = false;
  }

  /** Estudio virtual con paneles de luz: da reflejos metálicos sin texturas externas. */
  private buildEnvironment(): void {
    const room = new Scene();
    const box = new BoxGeometry(1, 1, 1);
    const add = (hex: number, gain: number, x: number, y: number, z: number, w: number, h: number, d: number, inside = false): void => {
      const m = new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(gain) });
      if (inside) m.side = BackSide;
      const mesh = new Mesh(box, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      room.add(mesh);
    };
    add(0x1a2233, 1, 0, 0, 0, 40, 24, 40, true);
    add(0xdfeaff, 9, -4, 11, 2, 9, 0.3, 14);
    add(0xbcd2ff, 5, 9, 11, -6, 5, 0.3, 9);
    add(0xff8a3a, 7, -19, 2, 0, 0.4, 2.4, 26);
    add(0x38d8ff, 6, 19, 3, 0, 0.4, 2.4, 26);
    add(0xffa050, 4, 0, 2.5, 19, 24, 1.6, 0.4);
    add(0x5a8cff, 5, 0, 5, -19, 26, 3, 0.4);
    const pmrem = new PMREMGenerator(this.renderer);
    this.env?.dispose();
    this.env = pmrem.fromScene(room, 0.03);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();
    box.dispose();
    room.traverse((o) => {
      if (o instanceof Mesh) (o.material as MeshBasicMaterial).dispose();
    });
  }
}
