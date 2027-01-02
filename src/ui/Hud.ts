import { BOMB, MAX_SHIELD, PLAYER, ROBOTS } from '../game/config';
import { turnOf, waveName } from '../game/level';
import type { PropKind } from '../game/level';
import { clamp, clamp01, damp } from '../game/math';
import type { World } from '../game/World';
import type { Stage } from '../gfx/Stage';
import type { Boss } from '../entities/robots/Boss';
import { button, css, h, num, setText } from './dom';
import { icon } from './icons';
import { Minimap } from './Minimap';

const ARROWS = 10;

/** Cómo se llama lo que lleva al nivel siguiente. */
const RIDE: Partial<Record<PropKind, string>> = { nave: 'SUBE A LA NAVE', capsula: 'CORRE A LA CÁPSULA' };

/** Marcador en partida: vida, escudo, bombas, plano, oleada, puntos, combo, destino, jefe y flechas de aviso. */
export class Hud {
  readonly root: HTMLElement;
  readonly soundButton: HTMLButtonElement;
  /** Fila superior: su posición ya incluye el notch. */
  readonly top: HTMLElement;
  private readonly hp = h('i', 'fill');
  private readonly hpLag = h('i', 'lag');
  private readonly hpText = h('span', 'value');
  private readonly life: HTMLElement;
  private readonly shields = h('div', 'shields');
  private readonly ammo = h('div', 'ammo');
  private readonly wave = h('div', 'wave');
  private readonly left: HTMLElement;
  private readonly leftText = h('b');
  private readonly score = h('div', 'score');
  private readonly combo: HTMLElement;
  private readonly comboText = h('b');
  private readonly comboBar = h('i');
  private readonly boss: HTMLElement;
  private readonly bossName = h('span');
  private readonly bossFill = h('i', 'fill');
  private readonly bossLag = h('i', 'lag');
  private readonly alert: HTMLElement;
  private readonly alertText = h('b');
  private readonly arrows: HTMLElement[] = [];
  private readonly map: Minimap;
  /** Durante el viaje: hacia dónde, a qué distrito y cuánto falta. */
  private readonly goal: HTMLElement;
  private readonly goalArrow = icon('arrow');
  private readonly goalName = h('b');
  private readonly goalLeft = h('span');

  private shownScore = 0;
  private lag = 1;
  private bossFrac = 1;
  private shownAmmo = '';
  private shownShield = -1;
  private shownMultiplier = 1;

  constructor(private readonly world: World, private readonly stage: Stage, onPause: () => void, onSound: () => void) {
    this.life = h('div', 'life', icon('heart'), h('div', 'bar', this.hpLag, this.hp), this.hpText);
    this.soundButton = button('round', 'Silenciar', onSound, icon('sound'));
    this.left = h('div', 'left', icon('robot'), this.leftText);
    this.combo = h('div', 'combo', this.comboText, h('div', 'timer', this.comboBar));
    this.boss = h('div', 'boss', h('div', 'name', icon('warn'), this.bossName), h('div', 'bar', this.bossLag, this.bossFill));
    this.alert = h('div', 'alert', icon('warn'), this.alertText);
    this.map = new Minimap(world);
    this.goal = h('div', 'goal', this.goalArrow, h('div', '', this.goalName, this.goalLeft));
    const arrowLayer = h('div', 'arrows');
    for (let i = 0; i < ARROWS; i++) {
      const a = h('div', 'arrow', icon('arrow'));
      this.arrows.push(a);
      arrowLayer.append(a);
    }
    this.top = h('div', 'top',
      h('div', 'status', this.life, h('div', 'gear', this.shields, this.ammo), this.map.root),
      h('div', 'center', this.wave, this.score, this.combo),
      h('div', 'buttons', this.left, this.soundButton, button('round', 'Pausa', onPause, icon('pause'))),
    );
    this.root = h('div', 'hud', arrowLayer, this.top, this.boss, this.goal, this.alert);
    for (let i = 0; i < MAX_SHIELD; i++) this.shields.append(icon('shield', 'icon off'));
  }

  reset(): void {
    this.shownScore = 0;
    this.lag = this.bossFrac = 1;
    this.shownMultiplier = 1;
    this.combo.classList.remove('on');
  }

  /** Un golpe: el marcador entero da un respingo. */
  jolt(): void {
    replay(this.root, 'jolt');
  }

  /** Sacudida del contador de bombas al intentar lanzar sin existencias. */
  denied(): void {
    replay(this.ammo, 'nope');
  }

  update(dt: number): void {
    const { player: p, score: s, waves, robots, bombs, grid } = this.world;
    const frac = clamp01(p.hp / PLAYER.hp);
    this.lag = frac > this.lag ? frac : damp(this.lag, frac, 3.5, dt);
    this.hp.style.transform = `scaleX(${frac.toFixed(3)})`;
    this.hpLag.style.transform = `scaleX(${this.lag.toFixed(3)})`;
    setText(this.hpText, String(Math.ceil(p.hp)));
    this.life.classList.toggle('low', frac < 0.3);

    if (p.shield !== this.shownShield) {
      this.shownShield = p.shield;
      [...this.shields.children].forEach((c, i) => c.setAttribute('class', i < p.shield ? 'icon' : 'icon off'));
    }
    const free = Math.max(0, p.maxBombs - bombs.count);
    const ammo = `${free}/${p.maxBombs}/${p.megaBombs}`;
    if (ammo !== this.shownAmmo) {
      this.shownAmmo = ammo;
      this.ammo.replaceChildren(
        ...Array.from({ length: Math.min(p.maxBombs, BOMB.maxCount) }, (_, i) => h('i', i < free ? (i < p.megaBombs ? 'mega' : 'on') : '')),
      );
      this.ammo.classList.toggle('none', free === 0);
    }

    // Recién llegado a un nivel, la última oleada librada fue de otro.
    const next = turnOf(waves.wave + 1);
    const fresh = waves.wave === 0 || (next.local === 1 && next.level === grid.level);
    setText(this.wave, fresh ? 'PREPÁRATE' : `OLEADA ${waveName(waves.wave)}`);
    const n = waves.resting ? 0 : waves.remaining;
    if (n > 0) setText(this.leftText, String(n));
    this.left.classList.toggle('on', n > 0);
    this.shownScore = Math.abs(s.score - this.shownScore) < 2 ? s.score : damp(this.shownScore, s.score, 11, dt);
    setText(this.score, num(this.shownScore));

    const on = s.multiplier > 1;
    this.combo.classList.toggle('on', on);
    if (on) {
      setText(this.comboText, `x${s.multiplier}`);
      this.comboBar.style.transform = `scaleX(${clamp01(s.comboLeft).toFixed(3)})`;
      if (s.multiplier > this.shownMultiplier) replay(this.combo, 'pop');
    }
    this.shownMultiplier = s.multiplier;

    this.map.update(dt);
    this.updateBoss(robots.boss, dt);
    this.updateGoal();
    this.updateAlert();
    this.updateArrows();
  }

  /** Píxel en el que acaba la barra del jefe. */
  get bossFloor(): number {
    return this.boss.offsetTop + this.boss.offsetHeight + 8;
  }

  private updateBoss(b: Boss | null, dt: number): void {
    this.boss.classList.toggle('on', b !== null);
    this.root.classList.toggle('with-boss', b !== null);
    if (!b) return;
    const frac = b.vitality;
    if (b.spawnIn > 0) this.bossFrac = 1;
    this.bossFrac = damp(this.bossFrac, frac, 3, dt);
    setText(this.bossName, b.title);
    this.boss.style.setProperty('--tint', css(ROBOTS[b.kind].color));
    this.bossFill.style.transform = `scaleX(${(b.spawnIn > 0 ? 1 - b.spawnIn / 2.1 : frac).toFixed(3)})`;
    this.bossLag.style.transform = `scaleX(${this.bossFrac.toFixed(3)})`;
  }

  private updateGoal(): void {
    const { sectors, player: p } = this.world;
    const on = sectors.guiding && !sectors.arrived;
    if (on !== this.goal.classList.contains('on')) {
      if (on) replay(this.goal, 'on');
      else this.goal.classList.remove('on');
    }
    if (!on) return;
    const { target, distance, ahead, leaving } = sectors;
    const ride = this.world.grid.level.exit?.vessel.kind;
    this.goal.style.setProperty('--tint', leaving ? 'var(--accent)' : css(target.color));
    setText(this.goalName, leaving && ride ? RIDE[ride]! : target.name);
    setText(this.goalLeft, distance < 0 ? 'Tendiendo el puente…' : `a ${Math.max(5, Math.round(distance / 5) * 5)} m`);
    // La cámara mira al norte: arriba en pantalla es −Z.
    this.goalArrow.style.transform = `rotate(${Math.atan2(ahead.x - p.x, p.z - ahead.z).toFixed(2)}rad)`;
    this.goalArrow.style.opacity = distance < 0 ? '.35' : '1';
  }

  /** Aviso sobre el protagonista cuando está dentro de su propia explosión o lleva algo agarrado. */
  private updateAlert(): void {
    const p = this.world.player;
    // Un Parásito a la espalda corre más prisa que cualquier otra cosa.
    const stuck = this.world.robots.list.some((r) => r.clinging);
    const on = p.alive && (stuck || p.danger > 0);
    this.alert.classList.toggle('on', on);
    if (!on) return;
    this.alert.classList.toggle('now', stuck || p.danger === 2);
    setText(this.alertText, stuck ? '¡DASH!' : p.danger === 2 ? '¡SAL DE AHÍ!' : 'EN TU RADIO');
    const s = this.stage.toScreen(p.x, 2.35, p.z);
    this.alert.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }

  /** Flechas en el borde hacia los robots que quedan fuera de la pantalla. */
  private updateArrows(): void {
    const { x: w, y: hgt } = this.stage.size;
    const mx = 26;
    const top = 96;
    const bottom = 34;
    let i = 0;
    for (const r of this.world.robots.list) {
      if (i >= ARROWS) break;
      if (r.part && !r.phantom) continue;
      const s = this.stage.toScreen(r.x, 0.8, r.z);
      if (s.x > 6 && s.x < w - 6 && s.y > 40 && s.y < hgt - 6) continue;
      const x = clamp(s.x, mx, w - mx);
      const y = clamp(s.y, top, hgt - bottom);
      const a = Math.atan2(s.x - x || s.x - w / 2, -(s.y - y || 0.001));
      const el = this.arrows[i++]!;
      const near = clamp01(1.25 - Math.hypot(s.x - x, s.y - y) / 420);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${a.toFixed(3)}rad) scale(${(r.boss ? 1.6 : 0.75 + near * 0.35).toFixed(2)})`;
      el.style.color = css(ROBOTS[r.kind].color);
      el.classList.add('on');
    }
    for (; i < ARROWS; i++) this.arrows[i]!.classList.remove('on');
  }
}

/** Reinicia una animación CSS de una sola pasada. */
export const replay = (el: HTMLElement, cls: string): void => {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};
