type Child = Node | string | null | undefined | false;

/** Crea un elemento con clases e hijos. */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...children: Child[]): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  for (const c of children) if (c) el.append(c);
  return el;
};

/** Convierte marcado SVG propio en un nodo. */
export const svg = (markup: string, cls = ''): SVGElement => {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  const el = t.content.firstElementChild as SVGElement;
  if (cls) el.setAttribute('class', cls);
  el.setAttribute('aria-hidden', 'true');
  return el;
};

export const button = (cls: string, label: string, onPress: () => void, ...children: Child[]): HTMLButtonElement => {
  const b = h('button', cls, ...children);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    // Sin foco residual: la barra espaciadora es el dash, no "pulsar otra vez".
    b.blur();
    onPress();
  });
  return b;
};

/** 0xff7a1a → #ff7a1a */
export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Escribe texto solo si cambió: evita recalcular estilos sin motivo. */
export const setText = (el: HTMLElement, text: string): void => {
  if (el.textContent !== text) el.textContent = text;
};

/** Titular que se descompone al salir: el CSS pinta dos copias rotas a partir de `data-text`. */
export const setTitle = (el: HTMLElement, text: string): void => {
  setText(el, text);
  el.dataset['text'] = text;
};

/** 12345 → 12.345 (Intl no separa los millares de cuatro cifras en español). */
export const num = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
