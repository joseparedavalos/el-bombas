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
import { tube } from './slumProps';
import { EDGE } from './structure';
import type { Wet } from './wet';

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
  mercado: { main: Finish.Street, side: Finish.Street, tint: [1.0, 0.94, 1.08], light: 0xff3d9a },
  anden: { main: Finish.Metro, side: Finish.Metro, tint: [0.9, 1.0, 1.1], light: 0x22d8ff },
  club: { main: Finish.Lounge, side: Finish.Dance, tint: [1, 1, 1], light: 0xb04dff },
  azoteas: { main: Finish.Tar, side: Finish.Tar, tint: [1.02, 1.0, 1.06], light: 0xffd23a },
  cima: { main: Finish.Throne, side: Finish.Throne, tint: [1, 0.96, 1], light: 0xff2a3c },
};
/** La pista de baile elige el color de cada panel sobre la marcha: se avisa con una luz negativa. */
const DISCO = -1;

/** PBR del suelo con todas sus capas en una sola textura: un material y una draw call para todo el mapa. */
class FloorMaterial extends MeshStandardMaterial {
  readonly fx = { uPulse: { value: 1 }, uAlarm: { value: 0 } };

  constructor(private readonly layers: FloorLayers, private readonly wet: Wet | null) {
    super({ vertexColors: true, metalness: 1, roughness: 1 });
  }

  override onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    Object.assign(shader.uniforms, this.fx, {
      tFloor: { value: this.layers.color },
      tDetail: { value: this.layers.detail },
    }, this.wet?.uniforms);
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
        #if defined( USE_FOG ) && ! defined( EB_WET )
          // Los charcos devuelven el color del cielo y de los rótulos cercanos.
          float ebWet = smoothstep( 0.24, 0.09, ebDetail.b );
          float ebGrazing = 1.0 - max( 0.0, dot( normal, normalize( vViewPosition ) ) );
          float ebX = vFloor.x * ${FLOOR_TILE.toFixed(1)};
          // Luces estiradas hacia la cámara, como en el asfalto mojado.
          float ebStreak = pow( 0.5 + 0.5 * sin( ebX * 2.3 + sin( ebX * 0.9 ) * 2.0 ), 5.0 ) * ( 0.6 + 0.4 * sin( vFloor.y * 31.0 + ebX ) );
          totalEmissiveRadiance += ( fogColor * ( 2.2 + 5.0 * ebStreak ) + vSpill * ( 0.1 + 0.2 * ebStreak ) ) * ebWet * ( 0.35 + 1.7 * ebGrazing );
        #endif`);
    if (this.wet) this.soak(shader, this.wet);
  };

  /** Añade charcos, lluvia y reflejos al shader ya modificado. */
  private soak(shader: WebGLProgramParametersWithUniforms, wet: Wet): void {
    shader.vertexShader = shader.vertexShader
      .replace('attribute float aLayer;', `attribute float aLayer;${wet.vertexHead}`)
      .replace('#include <project_vertex>', `#include <project_vertex>${wet.vertexBody}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform sampler2DArray tFloor;', `#define EB_WET\nuniform sampler2DArray tFloor;${wet.fragmentHead}`)
      .replace('float roughnessFactor = ebDetail.b;', /* glsl */ `
        vec2 ebAt = vFloor.xy * ${FLOOR_TILE.toFixed(1)};
        float ebPool = 0.0;
        float ebEdge = 0.0;
        if ( vPuddle > -0.5 ) {
          ebEdge = ebPuddle( texture2D( tMask, ebCells( ebAt ) ).r, ebAt );
          ebPool = smoothstep( -0.03, 0.05, ebEdge );
        }
        // Agua estancada en los charcos y una película en lo que ya era liso.
        float ebFilm = max( ebPool, 0.72 * ( 1.0 - smoothstep( 0.09, 0.46, ebDetail.b ) ) );
        diffuseColor.rgb *= 1.0 - 0.62 * ebPool;
        float roughnessFactor = mix( ebDetail.b, 0.05, ebPool );
        vec2 ebWave = vec2( 0.0 );
        if ( ebFilm > 0.15 && uRain > 0.02 ) ebWave = ( ebDrops( ebAt, 1.7, 0.0 ) + ebDrops( ebAt, 2.6, 0.37 ) ) * ebFilm;`)
      .replace('vec2 ebN = ebDetail.xy * 2.0 - 1.0;', 'vec2 ebN = ( ebDetail.xy * 2.0 - 1.0 ) * ( 1.0 - max( ebPool * 0.95, ebFilm * 0.7 ) ) + ebWave * 0.35;')
      // El agua refleja el barrio, no el estudio de luces que da brillo a los metales.
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        radiance *= 1.0 - 0.94 * ebFilm;`)
      .replace('mix( vLight, vec3( 1.6, 0.08, 0.05 ), uAlarm )', 'mix( ebLamp, vec3( 1.6, 0.08, 0.05 ), uAlarm )')
      .replace('totalEmissiveRadiance += mix( ebLamp', /* glsl */ `
        vec3 ebLamp = vLight;
        if ( vLight.r < 0.0 ) {
          // Pista de baile: cada panel cambia de color a cada golpe de la música.
          vec2 id = floor( ebAt / ${CELL.toFixed(2)} );
          float n = ebHash( id + floor( uBeat ) * 1.7 );
          vec3 hue = n < 0.3 ? vec3( 1.0, 0.1, 0.5 ) : n < 0.55 ? vec3( 0.08, 0.8, 1.0 ) : n < 0.75 ? vec3( 0.5, 0.15, 1.0 ) : vec3( 1.0, 0.5, 0.05 );
          ebLamp = hue * ( 0.1 + 0.75 * step( 0.5, ebHash( id + floor( uBeat ) * 3.1 + 9.0 ) ) * exp( -2.2 * fract( uBeat ) ) );
        }
        totalEmissiveRadiance += mix( ebLamp`)
      .replace('totalEmissiveRadiance += vSpill * diffuseColor.rgb * ( 0.93 + 0.07 * uPulse );', /* glsl */ `
        totalEmissiveRadiance += vSpill * diffuseColor.rgb * ( 0.93 + 0.07 * uPulse );
        if ( ebFilm > 0.02 ) {
          float ebGraze = 1.0 - max( 0.0, dot( normal, normalize( vViewPosition ) ) );
          // Torres de neón que quedan fuera de plano: bandas verticales de luz en los charcos.
          float ebBand = pow( 0.5 + 0.5 * sin( ebAt.x * 1.9 + sin( ebAt.x * 0.71 + 2.0 ) * 2.4 + ebWave.x * 5.0 ), 4.0 );
          vec3 ebSky = fogColor * ( 1.6 + 3.0 * ebGraze + ebPool * ( 2.0 + 7.0 * ebBand ) ) + vSpill * ( 0.05 + 0.1 * ebPool );
          if ( uMirror > 0.0 ) ebSky += ebReflect( ( ebDetail.xy * 2.0 - 1.0 ) * 0.02 * ( 1.0 - ebPool ) + ebWave * 0.09, fract( ebDetail.x * 7.0 + ebDetail.y * 13.0 + ebHash( floor( ebAt * 40.0 ) ) ) ) * uMirror;
          else ebSky += vSpill * 0.16;
          totalEmissiveRadiance += ebSky * ebFilm * ( 0.3 + 0.9 * ebGraze + 0.3 * ebPool );
        }
        if ( ebPool > 0.0 ) {
          // Orilla: un filo de luz dice dónde empieza el agua.
          totalEmissiveRadiance += vec3( 0.2, 0.62, 0.8 ) * ( ebPool * ( 1.0 - smoothstep( 0.05, 0.1, ebEdge ) ) * ( 0.2 + 0.12 * sin( uTime * 2.2 + ( ebAt.x + ebAt.y ) * 0.8 ) ) );
          float ebVolt = uCharge[ int( vPuddle + 0.5 ) ];
          if ( ebVolt > 0.0 ) {
            float live = step( 0.99, ebVolt );
            float web = ebArcs( ebAt ) * mix( step( 0.62, ebHash( floor( ebAt * 0.8 ) + floor( uTime * 15.0 ) ) ) * ebVolt, 1.0, live );
            totalEmissiveRadiance += ebPool * ( vec3( 0.25, 0.75, 1.0 ) * ( web * 2.1 + 0.34 * live ) + vec3( 0.8 ) * web * web );
          }
        }`);
  }

  override customProgramCacheKey = (): string => (this.wet ? `eb-floor-wet-${this.wet.puddles}` : 'eb-floor');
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
    else if (p.kind === 'local') for (let x = -w / 2 + 1; x < w / 2; x += 2.2) add(p.x + x, south, 4, tube(p.seed + (x < 0 ? 0 : 2)), 1.9);
    else if (p.kind === 'puesto') add(p.x, south - 0.4, 3.4, 0xff9a4a, 2);
    else if (p.kind === 'farol') add(p.x, p.z, 3.6, tube(p.seed + 1), 1.5);
    else if (p.kind === 'columna') add(p.x, p.z, 2.6, p.seed % 2 ? 0x22e6ff : 0xff2f9a, 1.3);
    else if (p.kind === 'valla') for (let x = -w / 2 + 1; x < w / 2; x += 1.6) add(p.x + x, south, 3.4, tube(p.seed), 1.6);
    else if (p.kind === 'altavoz') add(p.x, south, 2.8, 0xff2f9a, 1.4);
    else if (p.kind === 'cabina') add(p.x, south, 4, 0xb04dff, 1.9);
    else if (p.kind === 'barra') for (let z = p.z - 4.4; z < p.z + 5; z += 2.2) add(p.x, z, 2.6, 0xff2f9a, 1.1);
    else if (p.kind === 'pararrayos') add(p.x, p.z, 2.6, 0x8fd8ff, 1);
    else if (p.kind === 'escape' && level.id === 'barrio') add(p.x, p.z, 3.4, 0xff6a1e, 1.6);
    else if (p.kind === 'guardian') add(p.x, p.z, 3.8, 0xff2a3c, 1.6);
    else if (p.kind === 'edificio') for (let x = -w / 2 + 1; x < w / 2; x += 2.2) add(p.x + x, south, 4, NEON[(p.seed + 1) % 6]!, 1.5);
  }
  return out;
};

/** Suelo de todos los distritos de un nivel, con sombra de contacto horneada junto a los objetos. */
export class Floor {
  readonly mesh: Mesh<BufferGeometry, FloorMaterial>;

  constructor(level: Level, layers: FloorLayers, wet: Wet | null = null) {
    const { tile, flow, rail, sectorOf, sectors, ground, top } = level;
    const position: number[] = [];
    const normal: number[] = [];
    const color: number[] = [];
    const layer: number[] = [];
    const light: number[] = [];
    const spill: number[] = [];
    const puddle: number[] = [];
    const index: number[] = [];
    const owners = wet?.owners();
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
        // Las cintas transportadoras y las vías llevan su propia malla.
        if ((t !== Tile.Main && t !== Tile.Side) || flow[i] !== Flow.None || rail[i]) continue;
        const look = LOOK[sectors[sectorOf[i]!]!.id];
        const base = position.length / 3;
        const k = 0.95 + rnd() * 0.1;
        const finish = t === Tile.Side ? look.side : look.main;
        const lit = finish === Finish.Dance ? [DISCO, DISCO, DISCO] : rgb(look.light, 1.5);
        for (const [dc, dr] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          position.push((c + dc) * CELL - HALF_W, 0, (r + dr) * CELL - HALF_D);
          normal.push(0, 1, 0);
          const a = shade(c + dc, r + dr) * k;
          color.push(look.tint[0] * a, look.tint[1] * a, look.tint[2] * a);
          layer.push(layers.finishes.indexOf(finish));
          light.push(...lit);
          if (owners) puddle.push(owners[i]!);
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
    if (owners) g.setAttribute('aPuddle', new Float32BufferAttribute(puddle, 1));
    g.setIndex(index);
    this.mesh = new Mesh(g, new FloorMaterial(layers, wet));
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
