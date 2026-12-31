import { BufferAttribute } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { Kit } from '../Kit';
import type { V3 } from '../Kit';

/*
 * Siluetas de los robots para el mapa de sombras: una docena de cajas en lugar
 * de miles de triángulos biselados. Un pelo más pequeñas que el modelo, para
 * que nunca se hagan sombra a sí mismas.
 */

type Draw = (k: Kit) => void;

const box = (k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, rot?: V3): void => {
  k.box(w, h, d, { color: 0, bevel: 0, at: [x, y, z], ...(rot && { rot }) });
};
const limb = (k: Kit, a: V3, b: V3, w: number): void => {
  k.limb(a, b, w, { color: 0, bevel: 0 });
};

/** Por clave de geometría. En un robot con siluetas, las piezas sin entrada aquí no dan sombra. */
export const ROBOT_SHADES: Readonly<Record<string, Draw>> = {
  drone: (k) => {
    k.cyl(0.37, 0.3, 0.3, 10, { color: 0, at: [0, 0.02, 0], bevel: 0 });
    k.radial(4, () => {
      box(k, 0.08, 0.06, 0.4, 0, 0.07, 0.5);
      k.cyl(0.25, 0.25, 0.05, 8, { color: 0, at: [0, 0.12, 0.76], bevel: 0 });
    }, Math.PI / 4);
  },
  kami: (k) => {
    k.ball(0.41, { color: 0, seg: 10, rings: 6 });
    k.mirrorX(() => {
      box(k, 0.09, 0.4, 0.1, 0.23, -0.44, 0.04);
      box(k, 0.15, 0.06, 0.27, 0.24, -0.66, 0.05);
    });
  },
  sniperTorso: (k) => {
    box(k, 0.46, 0.5, 0.36, 0, 0.21, -0.04);
    box(k, 0.94, 0.15, 0.36, 0, 0.45, -0.03);
    box(k, 0.22, 0.3, 0.3, 0, 0.66, 0.02);
    box(k, 0.15, 0.15, 1.6, -0.18, 0.17, 0.74);
    k.mirrorX(() => {
      box(k, 0.1, 0.46, 0.05, 0.24, 0.9, -0.16, [-0.35, 0.3, -0.35]);
      limb(k, [0.16, -0.08, 0], [0.26, -0.52, -0.26], 0.11);
      limb(k, [0.26, -0.52, -0.26], [0.29, -1.02, 0.05], 0.07);
    });
  },
  tankHull: (k) => {
    box(k, 0.94, 0.44, 1.3, 0, 0.5, 0);
    box(k, 1.12, 0.56, 0.9, 0, 1.14, -0.04);
    box(k, 0.4, 0.24, 0.4, 0, 1.52, 0.12);
    k.mirrorX(() => {
      box(k, 0.42, 0.54, 1.64, 0.68, 0.33, 0);
      box(k, 0.32, 0.46, 0.58, 0.76, 1.16, 0);
      limb(k, [0.78, 1.08, 0.2], [0.7, 0.98, 0.96], 0.15);
    });
  },
  houndHull: (k) => {
    box(k, 0.4, 0.33, 0.5, 0, 0.05, 0.22);
    box(k, 0.24, 0.2, 0.5, 0, 0.03, -0.18);
    box(k, 0.32, 0.27, 0.32, 0, 0.05, -0.44);
    limb(k, [0, 0.12, 0.42], [0, 0.34, 0.68], 0.18);
    box(k, 0.25, 0.18, 0.32, 0, 0.37, 0.76);
    box(k, 0.14, 0.1, 0.28, 0, 0.32, 1.02);
    limb(k, [0, 0.14, -0.58], [0, 0.42, -1.1], 0.05);
    k.mirrorX(() => {
      box(k, 0.1, 0.6, 0.12, 0.28, -0.29, 0.26);
      box(k, 0.1, 0.6, 0.12, 0.26, -0.29, -0.42);
    });
  },
  spiderHull: (k) => {
    k.ball(0.39, { color: 0, at: [0, 0.69, -0.42], scale: [1, 0.76, 1.1], seg: 10, rings: 6 });
    box(k, 0.52, 0.34, 0.54, 0, 0.57, 0.12);
    for (const a of [0.62, 1.24, 1.92, 2.52]) {
      for (const s of [-1, 1]) {
        k.group({ at: [0, 0.56, 0], rot: [0, a * s, 0] }, () => {
          limb(k, [0, 0, 0.2], [0, 0.35, 0.62], 0.09);
          limb(k, [0, 0.35, 0.62], [0, -0.54, 0.97], 0.055);
        });
      }
    }
  },
  cyborgTorso: (k) => {
    box(k, 0.5, 0.62, 0.32, 0, 0.32, 0);
    box(k, 1.0, 0.16, 0.32, 0, 0.57, 0);
    box(k, 0.25, 0.4, 0.26, 0, 0.84, 0.01);
    box(k, 0.09, 0.14, 0.96, 0.2, 0.22, 0.6);
    limb(k, [-0.44, 0.5, 0], [-0.36, 0.24, 0.14], 0.1);
    limb(k, [-0.36, 0.24, 0.14], [0.1, 0.2, 0.56], 0.08);
    k.mirrorX(() => {
      box(k, 0.24, 0.56, 0.03, 0.15, -0.22, -0.24, [0.26, 0, 0]);
      limb(k, [0.13, -0.04, 0], [0.16, -0.46, 0.06], 0.15);
      limb(k, [0.16, -0.46, 0.06], [0.16, -0.9, -0.01], 0.11);
      box(k, 0.17, 0.09, 0.32, 0.16, -0.92, 0.06);
    });
  },
  medicHull: (k) => {
    k.cyl(0.34, 0.22, 0.5, 12, { color: 0, at: [0, 0, 0], bevel: 0 });
    k.torus(0.56, 0.032, 16, 3, { color: 0, at: [0, -0.04, 0] });
    k.radial(3, () => box(k, 0.18, 0.1, 0.14, 0, -0.04, 0.56));
    k.mirrorX(() => {
      limb(k, [0.22, -0.16, 0.1], [0.42, -0.3, 0.22], 0.05);
      limb(k, [0.42, -0.3, 0.22], [0.3, -0.42, 0.46], 0.045);
    });
  },
  ghostHull: (k) => {
    k.cyl(0.33, 0.25, 0.86, 10, { color: 0, at: [0, 0.76, 0], bevel: 0 });
    k.cyl(0.1, 0.33, 0.32, 9, { color: 0, at: [0, 0.18, 0], bevel: 0 });
    k.ball(0.24, { color: 0, at: [0, 1.42, -0.03], seg: 8, rings: 6 });
    k.mirrorX(() => {
      box(k, 0.24, 0.1, 0.24, 0.25, 1.13, -0.02);
      limb(k, [0.3, 1.13, 0.02], [0.4, 0.96, 0.44], 0.08);
      box(k, 0.06, 0.03, 0.84, 0.41, 0.97, 0.88);
    });
  },
  turretBase: (k) => {
    k.cyl(0.6, 0.5, 0.18, 12, { color: 0, at: [0, 0.1, 0], bevel: 0 });
    k.cyl(0.28, 0.22, 0.6, 8, { color: 0, at: [0, 0.5, 0], bevel: 0 });
    k.radial(3, () => {
      limb(k, [0, 0.42, 0.24], [0, 0.12, 0.78], 0.17);
      box(k, 0.32, 0.12, 0.32, 0, 0.07, 0.84);
    });
  },
  turretHead: (k) => {
    k.cyl(0.45, 0.32, 0.36, 10, { color: 0, at: [0, 0.16, 0], bevel: 0 });
    box(k, 0.34, 0.24, 0.6, 0, 0.1, 0.4);
    k.mirrorX(() => box(k, 0.14, 0.31, 0.58, 0.46, 0.14, 0.05));
  },
};

/** Índices de la silueta dentro de la geometría a la que va cosida. */
interface ShadeRange {
  readonly visible: number;
  readonly shade: number;
}

/**
 * Cose la silueta detrás de los triángulos visibles. Un cambio de rango de
 * dibujo elige cuál toca: ni una malla ni una llamada de dibujo de más.
 */
export const sewShade = (g: BufferGeometry, draw: Draw): void => {
  const k = new Kit();
  draw(k);
  const s = k.build();
  const base = g.getAttribute('position').count;
  for (const name of ['position', 'normal', 'color', 'aSurf']) {
    const a = g.getAttribute(name).array as Float32Array;
    const b = s.getAttribute(name).array as Float32Array;
    const both = new Float32Array(a.length + b.length);
    both.set(a);
    both.set(b, a.length);
    g.setAttribute(name, new BufferAttribute(both, 3));
  }
  const ia = g.getIndex()!.array;
  const ib = s.getIndex()!.array;
  const range: ShadeRange = { visible: ia.length, shade: ib.length };
  g.setIndex([...ia, ...Array.from(ib, (i) => i + base)]);
  g.setDrawRange(0, range.visible);
  g.userData.shade = range;
};

/** Hace que la malla proyecte su silueta cosida en lugar del modelo entero. */
export const castShade = (m: Mesh): void => {
  const { visible, shade } = m.geometry.userData.shade as ShadeRange;
  m.castShadow = true;
  m.onBeforeShadow = () => m.geometry.setDrawRange(visible, shade);
  m.onAfterShadow = () => m.geometry.setDrawRange(0, visible);
};
