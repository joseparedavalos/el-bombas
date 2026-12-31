import { Color, MeshBasicMaterial, MeshStandardMaterial, Vector4 } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';

/**
 * Material PBR del juego: un MeshStandardMaterial que lee brillo, metal y
 * rugosidad del atributo `aSurf` de Kit y añade luz de contorno (siluetas
 * legibles sobre suelo oscuro) y destello de daño. Todas las instancias
 * comparten el mismo programa de GPU; solo cambian sus uniforms.
 */
export class SurfaceMaterial extends MeshStandardMaterial {
  readonly fx = {
    uGlow: { value: 1 },
    uFlash: { value: new Vector4(1, 1, 1, 0) },
    uRim: { value: new Vector4(0.5, 0.7, 1, 0.35) },
  };

  constructor(rim?: { color: number; strength: number }) {
    super({ vertexColors: true, metalness: 1, roughness: 1 });
    if (rim) this.setRim(rim.color, rim.strength);
  }

  /** Multiplicador de todas las piezas emisivas (parpadeos, carga de ataque…). */
  set glow(v: number) {
    this.fx.uGlow.value = v;
  }

  get glow(): number {
    return this.fx.uGlow.value;
  }

  /** Mezcla con un color plano: 1 = silueta totalmente blanca. */
  set flash(v: number) {
    this.fx.uFlash.value.w = v;
  }

  get flash(): number {
    return this.fx.uFlash.value.w;
  }

  setFlashColor(hex: number, gain = 1): void {
    const c = new Color(hex);
    this.fx.uFlash.value.set(c.r * gain, c.g * gain, c.b * gain, this.fx.uFlash.value.w);
  }

  setRim(hex: number, strength: number): void {
    const c = new Color(hex);
    this.fx.uRim.value.set(c.r, c.g, c.b, strength);
  }

  override onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    Object.assign(shader.uniforms, this.fx);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSurf;\nvarying vec3 vSurf;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvSurf = aSurf;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vSurf;\nuniform float uGlow;\nuniform vec4 uFlash;\nuniform vec4 uRim;',
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vSurf.z, 0.05, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        totalEmissiveRadiance += vColor.rgb * ( vSurf.x * uGlow );
        float ebRim = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        totalEmissiveRadiance += uRim.rgb * ( ebRim * ebRim * ebRim * uRim.w );
        totalEmissiveRadiance = mix( totalEmissiveRadiance, uFlash.rgb, uFlash.w );
        diffuseColor.rgb *= 1.0 - uFlash.w;
        #ifndef OPAQUE
          // Camuflaje: del cuerpo solo queda el contorno.
          diffuseColor.a = mix( diffuseColor.a, 1.0, ebRim * ebRim * 0.55 );
        #endif`,
      );
  };

  override customProgramCacheKey = (): string => 'eb-surface';
}

/**
 * Para mallas que solo existen para dar sombra: siluetas simples que ahorran
 * dibujar dos veces los modelos detallados. En pantalla no dejan rastro.
 */
export const shadowOnly = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
