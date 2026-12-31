import { BufferGeometry, Float32BufferAttribute, Mesh, MeshLambertMaterial } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { BELT_SPEED, CELL } from '../../game/config';
import { COLS, FLOW_DIR, Flow, HALF_D, HALF_W, ROWS } from '../../game/level';
import type { Level, Sector } from '../../game/level';
import { fxTime } from '../batches';
import type { Kit } from '../Kit';

const flowAt = ({ flow }: Level, c: number, r: number): Flow => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? Flow.None : flow[r * COLS + c]!);

/** Cintas transportadoras: goma con listones y galones encendidos que avanzan a la velocidad real de arrastre. */
export const makeBelts = (level: Level): Mesh | null => {
  const position: number[] = [];
  const normal: number[] = [];
  const belt: number[] = [];
  const index: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const f = flowAt(level, c, r);
      if (f === Flow.None) continue;
      const [dx, dz] = FLOW_DIR[f];
      const x = (c + 0.5) * CELL - HALF_W;
      const z = (r + 0.5) * CELL - HALF_D;
      // A qué lado queda la otra mitad de la cinta: los galones se dibujan centrados en las dos celdas.
      const twin = flowAt(level, c - dz, r + dx) === f ? 1 : flowAt(level, c + dz, r - dx) === f ? -1 : 0;
      const base = position.length / 3;
      for (const [u, v] of [[-1, -1], [-1, 1], [1, 1], [1, -1]] as const) {
        const px = x + (u * CELL) / 2;
        const pz = z + (v * CELL) / 2;
        position.push(px, 0.004, pz);
        normal.push(0, 1, 0);
        const along = px * dx + pz * dz;
        const across = (px - x) * -dz + (pz - z) * dx;
        belt.push(along, (across - (twin * CELL) / 2) / CELL);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  if (!index.length) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('aBelt', new Float32BufferAttribute(belt, 2));
  g.setIndex(index);
  const mat = new MeshLambertMaterial({ color: 0x3b414c });
  mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
    shader.uniforms['uTime'] = fxTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aBelt;\nvarying vec2 vBelt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBelt = aBelt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vBelt;\nvec3 ebChevron;')
      .replace('#include <map_fragment>', /* glsl */ `
        float ebRun = vBelt.x - uTime * ${BELT_SPEED.toFixed(2)};
        float ebAcross = abs( vBelt.y );
        // Listones de goma.
        float ebSlat = abs( fract( ebRun / 0.375 ) - 0.5 ) * 2.0;
        diffuseColor.rgb *= 0.62 + 0.55 * smoothstep( 0.12, 0.34, ebSlat );
        diffuseColor.rgb *= 1.0 - 0.45 * smoothstep( 0.86, 0.98, ebAcross );
        float ebTip = fract( ( ebRun - ( 1.0 - ebAcross ) * 0.8 ) / 3.0 );
        float ebMark = smoothstep( 0.02, 0.035, ebTip ) * smoothstep( 0.15, 0.135, ebTip ) * smoothstep( 0.72, 0.68, ebAcross ) * step( 0.12, ebSlat );
        ebChevron = vec3( 0.68, 0.88, 0.05 ) * ebMark;
        diffuseColor.rgb += vec3( 0.55, 0.62, 0.10 ) * ebMark;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += ebChevron * 0.55;');
  };
  mat.customProgramCacheKey = () => 'eb-belt';
  const mesh = new Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
};

/** Guías a ras de suelo a los lados de las cintas. */
export const buildBeltRails = (k: Kit, level: Level, sector: Sector): void => {
  const rail = { color: 0x8a94a4, metal: 0.8, rough: 0.34 } as const;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (flowAt(level, c, r) === Flow.None || level.sectorOf[r * COLS + c] !== sector.index) continue;
      const x = (c + 0.5) * CELL - HALF_W;
      const z = (r + 0.5) * CELL - HALF_D;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (flowAt(level, c + dc, r + dr) !== Flow.None) continue;
        const h = CELL / 2;
        k.box(dc ? 0.16 : CELL + 0.16, 0.09, dc ? CELL + 0.16 : 0.16, { ...rail, at: [x + dc * h, 0.035, z + dr * h], bevel: 0 });
        k.box(dc ? 0.05 : CELL * 0.5, 0.02, dc ? CELL * 0.5 : 0.05, { color: 0xd8f23c, glow: 1.5, at: [x + dc * h, 0.085, z + dr * h], bevel: 0 });
      }
    }
  }
};
