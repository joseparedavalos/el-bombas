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
  splitterHull: (k) => box(k, 0.94, 0.94, 0.94, 0, 0, 0),
  shardHull: (k) => box(k, 0.55, 0.55, 0.55, 0, 0, 0),
  bomberTorso: (k) => {
    box(k, 0.8, 0.62, 0.52, 0, 0.36, 0);
    k.ball(0.24, { color: 0, at: [0, 0.86, 0.02], seg: 8, rings: 6 });
    k.mirrorX(() => {
      box(k, 0.28, 0.22, 0.42, 0.52, 0.61, 0, [0, 0, -0.2]);
      box(k, 0.26, 0.46, 0.26, 0.2, 0.4, -0.42);
      limb(k, [0.2, -0.04, 0], [0.2, -0.62, 0.02], 0.18);
      box(k, 0.23, 0.12, 0.4, 0.21, -0.65, 0.06);
    });
    limb(k, [-0.64, 0.22, 0.14], [-0.5, 0.14, 0.52], 0.13);
  },
  bomberLoad: (k) => k.cyl(0.29, 0.26, 0.36, 8, { color: 0, at: [0, -0.94, 0.09], bevel: 0 }),
  drillHull: (k) => {
    box(k, 0.66, 0.44, 1.0, 0, 0.52, -0.12);
    box(k, 0.07, 0.5, 0.5, 0, 0.94, -0.24);
    k.group({ at: [0, 0.5, 0.5], rot: [Math.PI / 2, 0, 0] }, () => k.cyl(0.03, 0.36, 0.94, 9, { color: 0, at: [0, 0.47, 0], bevel: 0 }));
    k.mirrorX(() => box(k, 0.23, 0.4, 1.16, 0.5, 0.24, -0.08));
  },
  teslaHull: (k) => {
    k.cyl(0.36, 0.26, 0.3, 10, { color: 0, at: [0, 0.2, 0], bevel: 0 });
    k.cyl(0.15, 0.15, 1.1, 8, { color: 0, at: [0, 0.92, 0], bevel: 0 });
    k.cyl(0.36, 0.36, 0.15, 12, { color: 0, at: [0, 1.5, 0], bevel: 0 });
    k.ball(0.16, { color: 0, at: [0, 1.66, 0], seg: 8, rings: 6 });
    k.radial(3, () => limb(k, [0, 0.22, 0.28], [0, 0.03, 0.55], 0.08));
  },
  aegisTorso: (k) => {
    k.cyl(0.55, 0.36, 0.5, 6, { color: 0, at: [0, 0.38, 0], bevel: 0 });
    k.cyl(0.26, 0.4, 0.24, 6, { color: 0, at: [0, 0.72, 0], bevel: 0 });
    k.torus(0.62, 0.045, 12, 3, { color: 0, at: [0, 0.82, 0] });
    k.mirrorX(() => {
      box(k, 0.07, 0.56, 0.5, 0.84, 0.18, 0.14, [0, 0, 0.12]);
      limb(k, [0.24, -0.02, 0], [0.29, -0.52, 0], 0.2);
      box(k, 0.28, 0.12, 0.44, 0.29, -0.56, 0.06);
    });
  },
  magnetTorso: (k) => {
    box(k, 0.72, 0.5, 0.6, 0, 0.2, -0.06);
    for (let i = 0; i < 5; i++) {
      k.group({ at: [0, 0.74, 0], rot: [0, Math.PI / 2 + (i / 4) * Math.PI, 0] }, () => box(k, 0.44, 0.36, 0.32, 0, 0, 0.56));
    }
    k.mirrorX(() => {
      box(k, 0.33, 0.37, 0.62, 0.56, 0.74, 0.34);
      limb(k, [0.3, -0.04, 0], [0.33, -0.6, 0], 0.24);
      box(k, 0.36, 0.14, 0.54, 0.33, -0.63, 0.06);
    });
  },
  roninTorso: (k) => {
    box(k, 0.5, 0.66, 0.32, 0, 0.3, 0);
    box(k, 1.0, 0.16, 0.34, 0, 0.55, 0);
    k.cyl(0.08, 0.62, 0.3, 14, { color: 0, at: [0, 1.01, 0], bevel: 0 });
    limb(k, [0.34, 0.13, 0.34], [0.46, -0.16, -0.76], 0.06);
    k.mirrorX(() => {
      box(k, 0.2, 0.5, 0.28, 0.16, -0.34, 0);
      limb(k, [0.16, -0.58, 0], [0.16, -0.92, 0], 0.1);
      limb(k, [0.42, 0.48, 0], [0.45, 0.2, 0.08], 0.1);
    });
  },
  roninArm: (k) => box(k, 0.05, 0.06, 1.36, 0.02, -0.16, 1.2, [-0.2, 0, 0]),
  bikerHull: (k) => {
    for (const z of [0.8, -0.78]) k.cyl(0.4, 0.4, 0.16, 12, { color: 0, at: [0, 0.43, z], rot: [0, 0, Math.PI / 2], bevel: 0 });
    box(k, 0.3, 0.42, 1.3, 0, 0.52, 0);
    box(k, 0.34, 0.24, 0.66, 0, 0.74, 0.66, [0.3, 0, 0]);
    box(k, 0.3, 0.26, 0.56, 0, 1.0, -0.16, [0.5, 0, 0]);
    k.ball(0.18, { color: 0, at: [0, 1.27, 0.2], seg: 8, rings: 6 });
    k.mirrorX(() => limb(k, [0.2, 1.08, 0], [0.33, 0.9, 0.32], 0.09));
  },
  hackerHull: (k) => {
    k.cyl(0.22, 0.34, 0.9, 9, { color: 0, at: [0, 0.52, 0], bevel: 0 });
    box(k, 0.68, 0.24, 0.3, 0, 1.14, 0);
    box(k, 0.5, 0.38, 0.46, 0, 1.62, -0.06);
    box(k, 0.4, 0.46, 0.18, 0, 1.0, -0.36);
    k.mirrorX(() => limb(k, [0.05, 1.8, -0.04], [0.24, 2.16, -0.12], 0.03));
    limb(k, [0.42, 0.9, 0.1], [0.24, 0.94, 0.42], 0.09);
  },
  mirageHull: (k) => {
    k.cyl(0.28, 0.06, 0.66, 10, { color: 0, at: [0, 0.42, 0], bevel: 0 });
    k.cyl(0.26, 0.26, 0.46, 10, { color: 0, at: [0, 0.98, 0], bevel: 0 });
    box(k, 0.28, 0.26, 0.42, 0, 1.47, 0.06);
    k.mirrorX(() => {
      box(k, 0.26, 0.46, 0.12, 0.44, 0.94, 0.14, [-0.2, -0.45, 0.2]);
      box(k, 0.1, 0.3, 0.05, 0.16, 1.74, -0.06, [-0.2, 0.25, -0.24]);
    });
  },
  mirageTail: (k) => {
    for (let i = -2; i <= 2; i++) {
      k.group({ rot: [0, i * 0.46, 0] }, () => k.group({ rot: [-1.05 - Math.abs(i) * 0.14, 0, 0] }, () => box(k, 0.17, 0.96, 0.15, 0, 0.5, 0)));
    }
  },
  leechHull: (k) => {
    k.ball(0.26, { color: 0, at: [0, 0.25, -0.06], scale: [1, 0.66, 1.16], seg: 8, rings: 5 });
    box(k, 0.18, 0.1, 0.2, 0, 0.2, 0.28);
    k.mirrorX(() => {
      for (const a of [0.75, 1.5, 2.25]) k.group({ at: [0, 0.2, -0.02], rot: [0, a, 0] }, () => limb(k, [0, 0.13, 0.3], [0, -0.17, 0.5], 0.04));
    });
  },
  watcherHull: (k) => {
    k.cyl(0.46, 0.46, 0.26, 12, { color: 0, at: [0, 0, 0], bevel: 0 });
    k.mirrorX(() => {
      box(k, 0.5, 0.1, 0.12, 0.62, 0.05, 0);
      k.cyl(0.38, 0.38, 0.07, 12, { color: 0, at: [1.12, 0.07, 0], bevel: 0 });
    });
  },
  leviathanHead: (k) => {
    box(k, 1.26, 0.56, 1.2, 0, 0.1, -0.25);
    box(k, 0.92, 0.38, 1.04, 0, 0.05, 0.76);
    box(k, 0.8, 0.14, 1.1, 0, -0.36, 0.74);
    k.mirrorX(() => {
      limb(k, [0.52, 0.36, -0.3], [0.94, 0.62, -1.0], 0.17);
      limb(k, [0.94, 0.62, -1.0], [0.9, 0.98, -1.44], 0.08);
      box(k, 0.42, 0.05, 1.0, 0.86, 0.08, -0.94);
    });
  },
  vertebraHull: (k) => {
    k.group({ rot: [Math.PI / 2, 0, 0] }, () => k.lathe([[0.4, -0.58], [0.7, -0.3], [0.7, 0.3], [0.4, 0.58]], 8, { color: 0, flat: true }));
    box(k, 0.56, 0.24, 0.5, 0, 0.76, 0);
    k.mirrorX(() => {
      limb(k, [0.76, -0.12, 0.1], [1.12, -0.36, -0.22], 0.12);
      limb(k, [1.12, -0.36, -0.22], [1.19, -0.56, -0.58], 0.06);
    });
  },
  convoyHull: (k) => {
    box(k, 2.5, 1.9, 5.2, 0, 1.05, -0.55);
    box(k, 1.9, 0.5, 2.1, 0, 2.2, 0.72);
    box(k, 2.1, 1.8, 1.0, 0, 1.1, 2.5);
    k.mirrorX(() => {
      box(k, 0.34, 0.6, 0.34, 0.56, 2.66, 1.1);
      limb(k, [0.66, 1.98, 2.3], [1.06, 2.8, 2.62], 0.26);
      limb(k, [1.06, 2.8, 2.62], [0.98, 3.04, 3.06], 0.13);
    });
  },
  gunnerHull: (k) => {
    box(k, 2.5, 1.9, 4.2, 0, 1.05, 0);
    k.cyl(0.8, 0.7, 0.8, 10, { color: 0, at: [0, 2.4, 0], bevel: 0 });
  },
  barracksHull: (k) => {
    box(k, 2.5, 1.9, 4.2, 0, 1.05, 0);
    box(k, 1.5, 0.3, 4, 0, 2.12, 0);
  },
  // La máscara asoma sobre el abismo: su sombra no cae en ningún sitio hasta que se desploma.
  shogunHull: (k) => {
    box(k, 2.6, 3, 1.9, 0, 0, 0);
  },
  handHull: (k) => {
    box(k, 1.9, 0.6, 1.5, 0, 0.6, -0.3);
    box(k, 1.5, 1.0, 0.6, 0, 0.62, -1.3);
    limb(k, [-0.86, 0.56, -0.5], [-1.38, 0.5, 0.06], 0.4);
    limb(k, [-1.38, 0.5, 0.06], [-1.32, 0.3, 0.9], 0.28);
  },
  handFingers: (k) => {
    for (const x of [-0.78, -0.26, 0.26, 0.78]) {
      limb(k, [x, 0, 0], [x * 1.16, 0.02, 0.84], 0.34);
      limb(k, [x * 1.16, 0.02, 0.84], [x * 1.24, -0.5, 1.7], 0.24);
    }
  },
  stingerHull: (k) => {
    k.group({ rot: [Math.PI / 2, 0, 0] }, () => k.cyl(0.44, 0.14, 1.2, 8, { color: 0, at: [0, -0.06, 0], bevel: 0 }));
    limb(k, [0, 0.05, -0.6], [0, 0.15, -1.5], 0.09);
    k.mirrorX(() => limb(k, [0.4, 0.06, -0.7], [0.42, 0.08, -1.34], 0.08));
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
