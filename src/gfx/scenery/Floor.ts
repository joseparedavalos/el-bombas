import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { CELL } from '../../game/config';
import { COLS, Flow, HALF_D, HALF_W, ROWS, Solid, Tile, tileAt } from '../../game/level';
import type { Level, SectorId } from '../../game/level';
import { seeded } from '../../game/math';
import type { RGB } from '../batches';
import { rgb } from '../color';
import { Finish } from './floorLayers';
import type { FloorLayers } from './floorLayers';
import { LIQUID } from './Liquids';
import { FLOOR_TILE } from './paint';
import { EDGE } from './structure';

/** Acabado, tinte y color de las luces del suelo de cada distrito: [principal, secundario]. */
const LOOK: Record<SectorId, { main: Finish; side: Finish; tint: readonly [number, number, number]; light: number }> = {
  plaza: { main: Finish.Plate, side: Finish.Plate, tint: [0.98, 1.02, 1.1], light: 0x35c8ff },
  neon: { main: Finish.Asphalt, side: Finish.Paving, tint: [0.96, 0.9, 1.1], light: 0xff4fd8 },
  helipuerto: { main: Finish.Concrete, side: Finish.Concrete, tint: [0.86, 0.98, 1.16], light: 0x7fc0ff },
  fundicion: { main: Finish.Plate, side: Finish.Plate, tint: [1.02, 0.78, 0.66], light: 0xff7a2a },
  muelles: { main: Finish.Concrete, side: Finish.Concrete, tint: [1.0, 1.04, 0.9], light: 0xffd257 },
  jardin: { main: Finish.Hex, side: Finish.Hex, tint: [0.94, 1.06, 0.98], light: 0x54ffa6 },
  hangar: { main: Finish.Hull, side: Finish.Hull, tint: [0.98, 0.98, 1.02], light: 0xff8a3a },
  montaje: { main: Finish.Plate, side: Finish.Plate, tint: [1.06, 1.08, 0.88], light: 0xd8f23c },
  solar: { main: Finish.Cell, side: Finish.Hull, tint: [0.86, 0.82, 0.78], light: 0x5f9aff },
  criolab: { main: Finish.Cryo, side: Finish.Cryo, tint: [0.62, 0.68, 0.74], light: 0x4fc4e8 },
  nucleo: { main: Finish.Core, side: Finish.Core, tint: [1.02, 0.98, 1.12], light: 0xb46bff },
};

/** PBR del suelo con todas sus capas en una sola textura: un material y una draw call para todo el mapa. */
class FloorMaterial extends MeshStandardMaterial {
  readonly fx = { uPulse: { value: 1 }, uAlarm: { value: 0 } };

  constructor(private readonly layers: FloorLayers) {
    super({ vertexColors: true, metalness: 1, roughness: 1 });
  }

  override onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    Object.assign(shader.uniforms, this.fx, {
      tFloor: { value: this.layers.color },
      tDetail: { value: this.layers.detail },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLayer;\nattribute vec3 aLight;\nattribute vec3 aSpill;\nvarying vec3 vFloor;\nvarying vec3 vLight;\nvarying vec3 vSpill;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFloor = vec3( position.x, position.z, aLayer * ${FLOOR_TILE.toFixed(1)} ) / ${FLOOR_TILE.toFixed(1)};\nvLight = aLight;\nvSpill = aSpill;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2DArray tFloor;
        uniform sampler2DArray tDetail;
        uniform float uPulse;
        uniform float uAlarm;
        varying vec3 vFloor;
        varying vec3 vLight;
        varying vec3 vSpill;`)
      .replace('#include <map_fragment>', `
        vec4 ebFloor = texture( tFloor, vFloor );
        vec4 ebDetail = texture( tDetail, vFloor );
        diffuseColor.rgb *= ebFloor.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ebDetail.b;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = ebDetail.a;')
      .replace('#include <normal_fragment_maps>', `
        vec2 ebN = ebDetail.xy * 2.0 - 1.0;
        normal = normalize( mat3( viewMatrix ) * vec3( ebN.x, sqrt( max( 0.05, 1.0 - dot( ebN, ebN ) ) ), -ebN.y ) );`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += mix( vLight, vec3( 1.6, 0.08, 0.05 ), uAlarm ) * ( ebFloor.a * uPulse );
        totalEmissiveRadiance += vSpill * diffuseColor.rgb * ( 0.93 + 0.07 * uPulse );
        #ifdef USE_FOG
          // Los charcos devuelven el color del cielo y de los rótulos cercanos.
          float ebWet = smoothstep( 0.24, 0.09, ebDetail.b );
          float ebGrazing = 1.0 - max( 0.0, dot( normal, normalize( vViewPosition ) ) );
          float ebX = vFloor.x * ${FLOOR_TILE.toFixed(1)};
          // Luces estiradas hacia la cámara, como en el asfalto mojado.
          float ebStreak = pow( 0.5 + 0.5 * sin( ebX * 2.3 + sin( ebX * 0.9 ) * 2.0 ), 5.0 ) * ( 0.6 + 0.4 * sin( vFloor.y * 31.0 + ebX ) );
          totalEmissiveRadiance += ( fogColor * ( 2.2 + 5.0 * ebStreak ) + vSpill * ( 0.1 + 0.2 * ebStreak ) ) * ebWet * ( 0.35 + 1.7 * ebGrazing );
        #endif`);
  };

  override customProgramCacheKey = (): string => 'eb-floor';
}

/** Luz de color que un objeto derrama en el suelo que lo rodea: se hornea por vértice. */
interface Spill {
  x: number;
  z: number;
  r: number;
  color: RGB;
}

const NEON = [0xff3fc8, 0x2fe6ff, 0xffb02e, 0x9a6bff, 0x46ffa0, 0xff5a4a] as const;

const findSpills = (level: Level): Spill[] => {
  const out: Spill[] = [];
  const add = (x: number, z: number, r: number, hex: number, gain: number): void => {
    out.push({ x, z, r, color: rgb(hex, gain) });
  };
  for (const p of level.props) {
    const south = p.z + (p.d * CELL) / 2;
    const w = p.w * CELL;
    if (p.kind === 'generador') add(p.x, p.z, 3.6, 0x2ff0ff, 1.5);
    else if (p.kind === 'crisol') add(p.x, p.z, 4, 0xff6a18, 2.2);
    else if (p.kind === 'expendedora') add(p.x, south, 2.6, NEON[(p.seed + 1) % 6]!, 1.6);
    else if (p.kind === 'quiosco') add(p.x, south, 3, NEON[(p.seed + 3) % 6]!, 1.8);
    else if (p.kind === 'horno') for (let x = -w / 2 + 1.1; x < w / 2; x += 2) add(p.x + x, south, 3.4, 0xff6a18, 3);
    else if (p.kind === 'prensa') add(p.x, south, 3.6, 0xff7a20, 1.6);
    else if (p.kind === 'brazo') add(p.x, p.z, 3.2, 0xd8f23c, 0.7);
    else if (p.kind === 'antena') add(p.x, p.z, 4, 0x4f8cff, 1.1);
    else if (p.kind === 'panel') for (let x = -w / 2 + 1.1; x < w / 2; x += 2) add(p.x + x, south, 2.2, 0x4f8cff, 1);
    else if (p.kind === 'capsula') for (let x = -w / 2 + 0.8; x < w / 2; x += 1.6) add(p.x + x, south, 3, 0x7be8ff, 1.2);
    else if (p.kind === 'tanque') add(p.x, p.z, 3.4, level.sectors[p.sector]!.color, 0.9);
    else if (p.kind === 'bobina') add(p.x, p.z, 4.2, 0xb860ff, 1.9);
    else if (p.kind === 'consola') add(p.x, south, 2.4, 0x9cf0c0, 0.8);
    else if (p.kind === 'edificio') for (let x = -w / 2 + 1; x < w / 2; x += 2.2) add(p.x + x, south, 4, NEON[(p.seed + 1) % 6]!, 1.5);
  }
  return out;
};

/** Suelo de todos los distritos de un nivel, con sombra de contacto horneada junto a los objetos. */
export class Floor {
  readonly mesh: Mesh<BufferGeometry, FloorMaterial>;

  constructor(level: Level, layers: FloorLayers) {
    const { tile, flow, sectorOf, sectors, ground, top } = level;
    const position: number[] = [];
    const normal: number[] = [];
    const color: number[] = [];
    const layer: number[] = [];
    const light: number[] = [];
    const spill: number[] = [];
    const index: number[] = [];
    const rnd = seeded(3);
    const spills = findSpills(level);
    const hidesLight = (i: number): boolean => ground[i] === Solid.Block && top[i]! > 0.9;

    // Cuánta luz llega a cada esquina de celda según lo que la rodea.
    const shade = (c: number, r: number): number => {
      let k = 1;
      for (const [dc, dr] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
        const cc = c + dc;
        const rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS) continue;
        const i = rr * COLS + cc;
        if (hidesLight(i)) k -= 0.19;
        else if (tile[i] === Tile.None) k -= 0.045;
      }
      return Math.max(0.4, k);
    };

    // Color que recibe una esquina: objetos encendidos, bordillos, lava y agua.
    const colored = (c: number, r: number, sector: number): RGB => {
      const x = c * CELL - HALF_W;
      const z = r * CELL - HALF_D;
      const sum: [number, number, number] = [0, 0, 0];
      const add = (rgb_: RGB, k: number): void => {
        for (let j = 0; j < 3; j++) sum[j]! += rgb_[j]! * k;
      };
      for (const s of spills) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < s.r) add(s.color, (1 - d / s.r) ** 2);
      }
      const { id, liquid } = sectors[sector]!;
      let edge = 0;
      let wet = 0;
      for (let dr = -2; dr < 2; dr++) {
        for (let dc = -2; dc < 2; dc++) {
          const near = dc >= -1 && dc < 1 && dr >= -1 && dr < 1;
          const what = tileAt(level, c + dc, r + dr);
          if (what === Tile.Liquid) wet = Math.max(wet, near ? 1 : 0.32);
          else if (near && what === Tile.None) edge = 1;
        }
      }
      if (edge) add(rgb(EDGE[id]), 0.9);
      if (wet) add(rgb(LIQUID[liquid].glow), wet * LIQUID[liquid].gain);
      return sum;
    };

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        const t = tile[i];
        // Las cintas transportadoras llevan su propia malla.
        if ((t !== Tile.Main && t !== Tile.Side) || flow[i] !== Flow.None) continue;
        const look = LOOK[sectors[sectorOf[i]!]!.id];
        const base = position.length / 3;
        const k = 0.95 + rnd() * 0.1;
        const lit = rgb(look.light, 1.5);
        for (const [dc, dr] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          position.push((c + dc) * CELL - HALF_W, 0, (r + dr) * CELL - HALF_D);
          normal.push(0, 1, 0);
          const a = shade(c + dc, r + dr) * k;
          color.push(look.tint[0] * a, look.tint[1] * a, look.tint[2] * a);
          layer.push(layers.finishes.indexOf(t === Tile.Side ? look.side : look.main));
          light.push(...lit);
          spill.push(...colored(c + dc, r + dr, sectorOf[i]!));
        }
        index.push(base, base + 3, base + 2, base, base + 2, base + 1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    g.setAttribute('color', new Float32BufferAttribute(color, 3));
    g.setAttribute('aLayer', new Float32BufferAttribute(layer, 1));
    g.setAttribute('aLight', new Float32BufferAttribute(light, 3));
    g.setAttribute('aSpill', new Float32BufferAttribute(spill, 3));
    g.setIndex(index);
    this.mesh = new Mesh(g, new FloorMaterial(layers));
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  set pulse(v: number) {
    this.mesh.material.fx.uPulse.value = v;
  }

  set alarm(v: number) {
    this.mesh.material.fx.uAlarm.value = v;
  }
}
