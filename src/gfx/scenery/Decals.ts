import { Mesh, MeshLambertMaterial } from 'three';
import type { BufferGeometry, Texture, WebGLProgramParametersWithUniforms } from 'three';
import { CELL, PAL } from '../../game/config';
import { Tile } from '../../game/level';
import type { Level, LevelId, SectorId } from '../../game/level';
import { hazard } from '../textures';
import { Atlas } from './atlas';
import { CITY_PAINT, cityGlyphs } from './cityPaint';
import type { Run } from './edges';
import { LIQUID } from './Liquids';
import { Painter } from './Painter';
import type { Paint } from './Painter';
import { SLUM_PAINT, slumGlyphs } from './slumPaint';
import { STATION_PAINT, stationGlyphs } from './stationPaint';
import { EDGE } from './structure';
import type { Mouth } from './structure';

const YELLOW = PAL.yellow;

const SHORT: Record<SectorId, string> = {
  plaza: 'PLAZA', neon: 'NEÓN', helipuerto: 'HELIPUERTO', fundicion: 'FUNDICIÓN', muelles: 'MUELLES', jardin: 'JARDÍN',
  hangar: 'HANGAR', montaje: 'MONTAJE', solar: 'CAMPO SOLAR', criolab: 'CRIOLAB', nucleo: 'NÚCLEO',
  mercado: 'MERCADO', anden: 'ANDÉN', club: 'CLUB', azoteas: 'AZOTEAS', cima: 'LA CIMA',
};
const PAINT: Record<SectorId, Paint> = { ...CITY_PAINT, ...STATION_PAINT, ...SLUM_PAINT };
/** Dibujos que solo usa un nivel. */
const GLYPHS: Record<LevelId, (a: Atlas) => void> = { ciudad: cityGlyphs, estacion: stationGlyphs, barrio: slumGlyphs };

const drawAtlas = ({ id: level, sectors }: Level): Atlas => {
  const a = new Atlas(2048, 1024);
  a.add('flecha', 200, 200, (g, s) => {
    g.beginPath();
    for (const [x, y] of [[0.5, 0.06], [0.94, 0.5], [0.68, 0.5], [0.68, 0.94], [0.32, 0.94], [0.32, 0.5], [0.06, 0.5]] as const) g.lineTo(x * s, y * s);
    g.closePath();
    g.fill();
  });
  a.add('galones', 200, 200, (g, s) => {
    for (let i = 0; i < 3; i++) {
      const y = s * (0.06 + i * 0.3);
      g.beginPath();
      for (const [x, d] of [[0.5, 0], [0.94, 0.3], [0.94, 0.46], [0.5, 0.16], [0.06, 0.46], [0.06, 0.3]] as const) g.lineTo(x * s, y + d * s);
      g.closePath();
      g.globalAlpha = 1 - i * 0.28;
      g.fill();
    }
  });
  a.add('aviso', 200, 200, (g, s) => {
    g.lineWidth = s * 0.075;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.1);
    g.lineTo(s * 0.93, s * 0.87);
    g.lineTo(s * 0.07, s * 0.87);
    g.closePath();
    g.stroke();
    g.fillRect(s * 0.455, s * 0.36, s * 0.09, s * 0.27);
    g.fillRect(s * 0.455, s * 0.69, s * 0.09, s * 0.085);
  });
  a.add('solido', 16, 16, (g, s) => g.fillRect(0, 0, s, s));
  a.add('peligro', 1024, 48, (g, w, h) => hazard(g, 0, 0, w, h, w / 16, '#fff'));
  for (const s of sectors) a.text(`nombre-${s.id}`, 660, 76, s.name);
  for (const { id } of sectors) a.text(`corto-${id}`, 320, 72, SHORT[id]);
  GLYPHS[level](a);
  return a;
};

/** Pintura del suelo: rótulos, carriles, franjas y flechas. Recibe luz y sombras como el resto. */
export class Decals {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;

  constructor(level: Level, noise: Texture, anisotropy: number, runs: readonly Run[], mouths: readonly Mouth[]) {
    const atlas = drawAtlas(level);
    const p = new Painter(atlas);
    for (const s of level.sectors) PAINT[s.id](p, s, level);

    for (const o of level.props) {
      // Zona de seguridad alrededor de las máquinas.
      if (o.kind !== 'generador' && o.kind !== 'crisol' && o.kind !== 'bobina') continue;
      const h = (o.w * CELL) / 2 + 0.26;
      const st = { color: YELLOW, alpha: 0.62 };
      p.stripes(o.x - h - 0.16, o.z - h, o.x + h + 0.16, o.z - h, 0.32, st);
      p.stripes(o.x - h - 0.16, o.z + h, o.x + h + 0.16, o.z + h, 0.32, st);
      p.stripes(o.x - h, o.z - h + 0.16, o.x - h, o.z + h - 0.16, 0.32, st);
      p.stripes(o.x + h, o.z - h + 0.16, o.x + h, o.z + h - 0.16, 0.32, st);
    }

    // Franjas a lo largo de los canales, y una línea fina en el borde del abismo.
    const inward: Record<Run['side'], readonly [number, number]> = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] };
    for (const r of runs) {
      const { id, liquid } = level.sectors[r.sector]!;
      const [ix, iz] = inward[r.side];
      const h = r.length / 2;
      const along = (off: number): [number, number, number, number] => ix === 0
        ? [r.x - h, r.z + iz * off, r.x + h, r.z + iz * off]
        : [r.x + ix * off, r.z - h, r.x + ix * off, r.z + h];
      if (r.over === Tile.Liquid) {
        const { hot, line } = LIQUID[liquid];
        if (hot) p.stripes(...along(0.34), 0.38, { color: line, alpha: 0.72 });
        else p.dashes(...along(0.36), 0.08, r.length, 1, { color: line, alpha: 0.75, glow: 0.6 });
      } else if (r.over === Tile.None) p.dashes(...along(0.42), 0.09, r.length, 1, { color: EDGE[id], alpha: 0.4, glow: 0.25 });
    }

    // En cada puente, a dónde lleva.
    for (const m of mouths) {
      const b = level.bridges[m.bridge]!;
      const to = level.sectors[b.a === m.sector ? b.b : b.a]!;
      const [sx, sz] = [Math.sin(m.heading), Math.cos(m.heading)];
      const color = EDGE[to.id];
      p.put('galones', m.x - sx * 1.5, m.z - sz * 1.5, 1.7, 1.7, { turn: m.heading, color, alpha: 0.85, glow: 0.6 });
      const back = Math.abs(sx) > 0.5 ? 4 : 3.1;
      const wide = 1.05 + SHORT[to.id].length * 0.27;
      p.put(`corto-${to.id}`, m.x - sx * back, m.z - sz * back, wide, wide * 0.24, { color, alpha: 0.9, glow: 0.5 });
    }

    const mat = new MeshLambertMaterial({
      vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    const tAtlas = { value: atlas.texture(anisotropy) };
    mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
      shader.uniforms['tAtlas'] = tAtlas;
      shader.uniforms['tNoise'] = { value: noise };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aFx;\nvarying vec2 vFx;\nvarying vec4 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx;\nvAt = vec4( uv, position.xz );');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tAtlas;\nuniform sampler2D tNoise;\nvarying vec2 vFx;\nvarying vec4 vAt;')
        .replace('#include <map_fragment>', /* glsl */ `
          // Pintura gastada: el ruido se la va comiendo, sin llegar a borrarla.
          float ebWear = texture2D( tNoise, vAt.zw * 0.13 ).r * 0.6 + texture2D( tNoise, vAt.zw * 0.61 ).g * 0.4;
          diffuseColor.a = texture2D( tAtlas, vAt.xy ).r * vFx.x * ( 0.3 + 0.7 * smoothstep( 0.27, 0.48, ebWear + vFx.y * 0.3 ) );`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFx.y;');
    };
    mat.customProgramCacheKey = () => 'eb-decal';
    this.mesh = new Mesh(p.build(), mat);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    // Después de todo lo opaco y antes que las manchas y los avisos.
    this.mesh.renderOrder = 0.9;
  }
}
