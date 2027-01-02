import {
  BufferGeometry, ClampToEdgeWrapping, Color, Float32BufferAttribute, HalfFloatType, LinearFilter, Mesh, NoBlending,
  OrthographicCamera, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget,
} from 'three';
import type { Camera, IUniform, Scene, Texture, WebGLRenderer } from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const LEVELS = 4;

/**
 * Cadena de posproceso propia y barata para móvil:
 *   escena HDR → umbral a 1/4 → 3 reducciones → 3 ampliaciones (Kawase dual)
 *   → composición con bloom, viñeta, daño, tone mapping y tramado.
 * Todo el bloom ocurre a 1/4 de resolución o menos.
 */
export class PostFX {
  /** Golpe visual: separa los canales RGB en explosiones grandes. */
  readonly punch: IUniform<number> = { value: 0 };
  /** Viñeta de daño / vida baja. */
  readonly hurt: IUniform<number> = { value: 0 };
  readonly hurtColor: IUniform<Color> = { value: new Color(1, 0.03, 0.02) };
  /** Desatura la imagen (pausa y muerte). */
  readonly fade: IUniform<number> = { value: 0 };
  /** Interferencia: cuánta (0..1) y una semilla que cambia unas veinte veces por segundo. */
  readonly glitch: IUniform<Vector2> = { value: new Vector2() };
  /** Luces del fotograma anterior, desenfocadas, y cuánto las devuelve un suelo mojado (0 = no hay). */
  readonly mirror: IUniform<Texture | null> = { value: null };
  readonly mirrorGain: IUniform<number> = { value: 0 };
  bloom = true;

  private scene: WebGLRenderTarget;
  private readonly chain: WebGLRenderTarget[] = [];
  private readonly type;
  private samples = 0;
  /** Muestras de antialias que la GPU admite de verdad para este formato. */
  private readonly maxSamples: number;
  private readonly size = new Vector2(1, 1);

  private readonly tri: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly bright: ShaderMaterial;
  private readonly down: ShaderMaterial;
  private readonly up: ShaderMaterial;
  private readonly final: ShaderMaterial;

  constructor(private readonly renderer: WebGLRenderer) {
    const gl = renderer.getContext();
    const hdr = gl.getExtension('EXT_color_buffer_half_float') ?? gl.getExtension('EXT_color_buffer_float');
    this.type = hdr ? HalfFloatType : UnsignedByteType;
    // Algunas GPU de Android anuncian 4 muestras pero no en formato HDR: pedirlas daría pantalla negra.
    const gl2 = gl as WebGL2RenderingContext;
    const list = gl2.getInternalformatParameter(gl2.RENDERBUFFER, hdr ? gl2.RGBA16F : gl2.RGBA8, gl2.SAMPLES) as Int32Array | null;
    this.maxSamples = list?.length ? Math.max(...list) : 0;
    this.scene = this.target(1, 1, true);
    for (let i = 0; i < LEVELS; i++) this.chain.push(this.target(1, 1, false));

    const pass = (fragmentShader: string, uniforms: Record<string, IUniform>, toneMapped = false): ShaderMaterial =>
      new ShaderMaterial({
        vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped,
      });

    this.bright = pass(/* glsl */ `
      uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 c = texture2D( tMap, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 1.0, -1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( -1.0, 1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 1.0, 1.0 ) ).rgb;
        c = min( c * 0.25, vec3( 12.0 ) );
        float l = max( c.r, max( c.g, c.b ) );
        float s = clamp( l - 0.55, 0.0, 1.1 );
        s = s * s / 2.2;
        gl_FragColor = vec4( c * max( s, l - 1.1 ) / max( l, 1e-4 ), 1.0 );
      }`, { tMap: { value: null }, uTexel: { value: new Vector2() } });

    this.down = pass(/* glsl */ `
      uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 c = texture2D( tMap, vUv ).rgb * 4.0;
        c += texture2D( tMap, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 1.0, -1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( -1.0, 1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 1.0, 1.0 ) ).rgb;
        gl_FragColor = vec4( c / 8.0, 1.0 );
      }`, { tMap: { value: null }, uTexel: { value: new Vector2() } });

    this.up = pass(/* glsl */ `
      uniform sampler2D tMap; uniform sampler2D tAdd; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 c = texture2D( tMap, vUv + uTexel * vec2( -1.0, 0.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 1.0, 0.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 0.0, -1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( 0.0, 1.0 ) ).rgb;
        c += texture2D( tMap, vUv + uTexel * vec2( -0.5, 0.5 ) ).rgb * 2.0;
        c += texture2D( tMap, vUv + uTexel * vec2( 0.5, 0.5 ) ).rgb * 2.0;
        c += texture2D( tMap, vUv + uTexel * vec2( -0.5, -0.5 ) ).rgb * 2.0;
        c += texture2D( tMap, vUv + uTexel * vec2( 0.5, -0.5 ) ).rgb * 2.0;
        gl_FragColor = vec4( c / 12.0 + texture2D( tAdd, vUv ).rgb, 1.0 );
      }`, { tMap: { value: null }, tAdd: { value: null }, uTexel: { value: new Vector2() } });

    this.final = pass(/* glsl */ `
      uniform sampler2D tScene; uniform sampler2D tBloom;
      uniform float uBloom; uniform float uPunch; uniform float uHurt; uniform vec3 uHurtColor; uniform float uFade;
      uniform float uAspect; uniform vec2 uGlitch;
      varying vec2 vUv;
      float hash( float n ) { return fract( sin( n ) * 43758.5453 ); }
      void main() {
        vec2 q = vUv - 0.5;
        float r2 = dot( q, q );
        vec2 uv = vUv;
        vec2 o = q * ( uPunch * ( 0.35 + r2 ) );
        float torn = 0.0;
        float id = 0.0;
        if ( uGlitch.x > 0.004 ) {
          // Interferencia: unas franjas saltan de lado y los colores se separan.
          float bands = 6.0 + 18.0 * hash( uGlitch.y );
          id = floor( vUv.y * bands + hash( uGlitch.y + 3.0 ) );
          torn = step( 1.0 - 0.5 * uGlitch.x, hash( id * 12.9 + uGlitch.y * 7.3 ) );
          uv.x += torn * ( hash( id + uGlitch.y ) - 0.5 ) * 0.2 * uGlitch.x;
          o.x += uGlitch.x * ( 0.003 + 0.013 * torn );
        }
        vec3 c;
        if ( abs( o.x ) + abs( o.y ) > 0.0004 ) {
          c.r = texture2D( tScene, uv - o ).r;
          c.g = texture2D( tScene, uv ).g;
          c.b = texture2D( tScene, uv + o ).b;
        } else {
          c = texture2D( tScene, uv ).rgb;
        }
        c += texture2D( tBloom, uv ).rgb * uBloom;
        if ( uGlitch.x > 0.004 ) {
          c = mix( c, c.brg * 1.25, torn * step( 0.72, hash( id * 3.7 + uGlitch.y ) ) );
          c *= 1.0 - 0.34 * uGlitch.x * step( 0.5, fract( gl_FragCoord.y * 0.25 ) );
        }
        c *= 1.0 - smoothstep( 0.18, 0.72, r2 ) * 0.55;
        // La viñeta de daño respeta los bordes tanto en vertical como en horizontal.
        vec2 e = abs( q ) * 2.0;
        float edge = max( pow( e.x, 5.0 * max( 1.0, uAspect ) ), pow( e.y, 5.0 * max( 1.0, 1.0 / uAspect ) ) );
        c = mix( c, uHurtColor * ( 0.35 + 0.65 * edge ), clamp( uHurt * edge, 0.0, 0.85 ) );
        float g = dot( c, vec3( 0.21, 0.72, 0.07 ) );
        c = mix( c, vec3( g ) * vec3( 0.86, 0.94, 1.1 ), uFade * 0.8 ) * ( 1.0 - uFade * 0.35 );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Tramado: evita bandas en los degradados oscuros.
        float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        gl_FragColor.rgb += ( n - 0.5 ) / 255.0;
      }`, {
      tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0 }, uAspect: { value: 1 },
      uPunch: this.punch, uHurt: this.hurt, uHurtColor: this.hurtColor, uFade: this.fade, uGlitch: this.glitch,
    }, true);

    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new Mesh(g, this.final);
    this.tri.frustumCulled = false;
  }

  /**
   * Compila los shaders de la escena contra el mismo destino con el que se
   * dibuja: three.js genera programas distintos para pantalla y para textura.
   */
  async precompile(scene: Scene, camera: Camera): Promise<void> {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    // Sin la extensión, la versión asíncrona solo añade un aviso en consola.
    const ready = r.extensions.has('KHR_parallel_shader_compile') ? r.compileAsync(scene, camera) : void r.compile(scene, camera);
    r.setRenderTarget(null);
    await ready;
  }

  configure(wanted: number, bloom: boolean): void {
    this.bloom = bloom;
    const samples = Math.min(wanted, this.maxSamples);
    if (samples === this.samples) return;
    this.samples = samples;
    this.scene.dispose();
    this.scene = this.target(this.size.x, this.size.y, true);
  }

  setSize(w: number, h: number): void {
    this.size.set(w, h);
    this.scene.setSize(w, h);
    let bw = Math.max(1, Math.round(w / 4));
    let bh = Math.max(1, Math.round(h / 4));
    for (const t of this.chain) {
      t.setSize(bw, bh);
      bw = Math.max(1, bw >> 1);
      bh = Math.max(1, bh >> 1);
    }
    this.final.uniforms['uAspect']!.value = w / h;
  }

  render(scene: Scene, camera: Camera): void {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);

    if (this.bloom) {
      const c = this.chain;
      this.run(this.bright, this.scene, c[0]!);
      for (let i = 1; i < LEVELS; i++) this.run(this.down, c[i - 1]!, c[i]!);
      // Al subir se reutiliza el nivel destino como fuente: cada nivel suma
      // su propio detalle, así que hace falta un búfer aparte por nivel.
      let src = c[LEVELS - 1]!;
      for (let i = LEVELS - 2; i >= 0; i--) {
        const dst = this.upTarget(i);
        this.up.uniforms['tAdd']!.value = c[i]!.texture;
        this.run(this.up, src, dst);
        src = dst;
      }
      this.final.uniforms['tBloom']!.value = src.texture;
      this.mirror.value = this.ups[1]!.texture;
    }
    this.mirrorGain.value = this.bloom ? 1 : 0;
    this.final.uniforms['uBloom']!.value = this.bloom ? 0.5 : 0;
    this.final.uniforms['tScene']!.value = this.scene.texture;
    this.draw(this.final, null);
  }

  private readonly ups: WebGLRenderTarget[] = [];

  private upTarget(i: number): WebGLRenderTarget {
    const like = this.chain[i]!;
    const t = (this.ups[i] ??= this.target(like.width, like.height, false));
    if (t.width !== like.width || t.height !== like.height) t.setSize(like.width, like.height);
    return t;
  }

  private run(m: ShaderMaterial, from: WebGLRenderTarget, to: WebGLRenderTarget): void {
    m.uniforms['tMap']!.value = from.texture;
    (m.uniforms['uTexel']!.value as Vector2).set(1 / from.width, 1 / from.height);
    this.draw(m, to);
  }

  private draw(m: ShaderMaterial, to: WebGLRenderTarget | null): void {
    this.tri.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.tri, this.cam);
  }

  private target(w: number, h: number, main: boolean): WebGLRenderTarget {
    return new WebGLRenderTarget(w, h, {
      type: this.type,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      depthBuffer: main,
      samples: main ? this.samples : 0,
      generateMipmaps: false,
    });
  }
}
