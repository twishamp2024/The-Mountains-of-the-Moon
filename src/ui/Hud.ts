import { clamp } from '../core/math';
import { AILMENTS, type Ailment, type Survival } from '../systems/Survival';
import { el } from './dom';

const ICON = {
  health: 'M20 29C9 21 10 13 15.5 13c2.6 0 4 2 4.500 3 .5-1 1.900-3 4.500-3C30 13 31 21 20 29z', water: 'M20 10c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13z',
  food: 'M14 10v7a3 3 0 0 0 2 3v10h2V20a3 3 0 0 0 2-3v-7h-1.500v6h-1v-6h-1v6h-1v-6zM25 10c-3 1-3.500 6-3 10h2v10h2V10z', rest: 'M25 25A9 9 0 0 1 17 11a9.500 9.500 0 1 0 11.500 12.500A9 9 0 0 1 25 25z',
};
type Vital = keyof typeof ICON;
/** Everything drawn over the world while playing. */
export class Hud {
  readonly root = el('div.hud.off');
  private vit = {} as Record<Vital, { e: HTMLElement; c: SVGCircleElement }>;
  private stam = el('div.stam', {}, el('i')); private ails = el('div.ails'); private clock = el('div.clockbox'); private gear = el('div.gear'); private compass = el('div.compass'); private dot = el('div.dot');
  private prompt = el('div.prompt'); private goal = el('div.goal'); private toasts = el('div.toasts'); private sub = el('div.sub'); private top = el('div'); private veil = el('div.veil', {}, el('div')); private cold = el('div.vig.cold'); private hot = el('div.vig.hot'); private tired = el('div.vig.dark'); private hurtV = el('div.hurt'); private glass = el('div.glass'); private mini = el('div.mini.hide'); private choiceBox: HTMLElement | null = null;
  private goalT = 0; private hurtT = 0; private marks: { e: HTMLElement; a: number }[] = []; private flying = false; private goalText = ''; private lastPrompt = ''; private picker: ((i: number) => void) | null = null;
  onChoice: ((open: boolean) => void) | null = null;

  constructor(readonly host: HTMLElement) {
    const box = el('div.vitals');
    for (const k of Object.keys(ICON) as Vital[]) { const e = el('div.vital', { title: k }); e.innerHTML = `<svg viewBox="0 0 40 40" aria-label="${k}"><circle class="bg" cx="20" cy="20" r="17"/><circle class="fg" cx="20" cy="20" r="17" transform="rotate(-90 20 20)" stroke-dasharray="106.8"/><path d="${ICON[k]}"/></svg>`; box.append(e); this.vit[k] = { e, c: e.querySelector('.fg')! }; }
    for (let i = 0; i < 24; i++) { const a = i * 15, n = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 3], e = n ? el(a ? 'i' : 'i.n', {}, n) : el('i.t'); this.compass.append(e); this.marks.push({ e, a }); }
    this.root.append(this.cold, this.hot, this.tired, box, this.stam, this.ails, this.clock, this.gear, this.compass, this.dot, this.prompt, this.goal, this.toasts, this.mini);
    this.top.append(el('div.bar.t'), el('div.bar.b'));
    host.append(this.glass, this.root, this.top, this.hurtV, this.veil, this.sub);
  }
  show(on: boolean) { this.root.classList.toggle('off', !on); }
  bars(on: boolean) { this.top.className = on ? 'bars' : ''; this.root.classList.toggle('cine', on); }
  timeFlies(on: boolean) { this.flying = on; }
  clear() { this.say('', '', 'speech'); this.choiceBox?.remove(); if (this.choiceBox) this.onChoice?.(false); this.choiceBox = null; this.picker = null; this.bars(false); this.card('', []); this.mini.classList.add('hide'); this.setPrompt('', ''); this.toasts.replaceChildren(); this.timeFlies(false); }

  say(name: string, text: string, kind: 'speech' | 'think' | 'narrate') { this.sub.className = 'sub ' + kind; this.sub.replaceChildren(); if (text) this.sub.append(name ? el('b', {}, name) : '', el('p', {}, text)); }
  choose(prompt: string, options: string[]): Promise<number> {
    this.choiceBox?.remove();
    return new Promise((ok) => { const done = (i: number) => { box.remove(); this.choiceBox = null; this.picker = null; this.onChoice?.(false); ok(i); }, box = el('div.choice.panelless', {}, el('p', {}, prompt), ...options.map((o, i) => el('button', { onclick: () => done(i) }, `${i + 1}.  ${o}`))); this.picker = (i) => { if (i < options.length) done(i); }; this.choiceBox = box; this.host.append(box); this.onChoice?.(true); (box.querySelector('button') as HTMLElement).focus(); });
  }
  key(code: string) { const m = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (m) this.picker?.(+m[1] - 1); }
  get choosing() { return !!this.choiceBox; }
  fade(to: number, sec: number) { this.veil.style.transition = `opacity ${sec}s`; this.veil.style.opacity = String(to); }
  card(title: string, lines: string[]) { const d = this.veil.firstElementChild!; d.replaceChildren(); if (title) d.append(el('h2', {}, title)); lines.forEach((l, i) => d.append(el('p', { style: `animation-delay:${0.5 + i * 1.1}s` }, l))); }
  setGoal(text: string, hint = '') { this.goalText = text; this.goal.replaceChildren(text, hint ? el('small', {}, hint) : ''); this.flashGoal(); }
  flashGoal() { if (!this.goalText) return; this.goalT = 11; this.goal.classList.add('on'); }
  toast(text: string, title = '', ms = 3600) { const e = el('div.toast', {}, title ? el('b', {}, title) : '', text); this.toasts.append(e); while (this.toasts.childElementCount > 5) this.toasts.firstChild!.remove(); setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 650); }, ms); }
  setPrompt(key: string, label: string, hold = 0) { const id = key + label; if (id !== this.lastPrompt) { this.lastPrompt = id; if (label) this.prompt.replaceChildren(el('kbd', {}, key, el('i')), label); this.prompt.classList.toggle('on', !!label); this.dot.classList.toggle('on', !!label); } if (label) (this.prompt.querySelector('kbd i') as HTMLElement).style.transform = `scaleX(${hold})`; }
  hurt(k: number) { this.hurtT = clamp(Math.max(this.hurtT, k)); }
  setGlass(on: boolean) { this.glass.classList.toggle('on', on); }
  /** A sweeping needle with a target zone, used for a few tense moments. */
  meter(text: string | null, at = 0, lo = 0, hi = 0) { this.mini.classList.toggle('hide', text === null); if (text === null) return; this.mini.innerHTML = ''; this.mini.append(text, el('u', {}, el('b', { style: `left:${lo * 100}%;width:${(hi - lo) * 100}%` }), el('i', { style: `left:${at * 100}%` }))); }

  update(dt: number, v: Survival, o: { time: string; part: string; temp: number; compass: number | null; gear: string; aim: boolean; scene: boolean }) {
    const set = (k: Vital, n: number) => { const { e, c } = this.vit[k]; c.style.strokeDashoffset = String(106.8 * (1 - n / 100)); e.classList.toggle('low', n < 40); e.classList.toggle('bad', n < 16); };
    set('health', v.health); set('water', v.water); set('food', v.food); set('rest', v.rest);
    const s = v.stamina / 100; this.stam.classList.toggle('on', v.stamina < v.staminaMax - 2); (this.stam.firstChild as HTMLElement).style.transform = `scaleX(${s})`;
    const names = Object.keys(v.ail).map((a) => AILMENTS[a as Ailment].name).join(' · '); if (this.ails.textContent !== names) this.ails.textContent = names;
    const c = `${o.part}|${Math.round(o.temp)}°C  ${o.time}`; if (this.clock.dataset.v !== c) { this.clock.dataset.v = c; this.clock.replaceChildren(el('b', {}, o.part), el('span', {}, c.split('|')[1])); }
    if (this.gear.textContent !== o.gear) this.gear.textContent = o.gear;
    this.compass.style.display = o.compass === null ? 'none' : '';
    if (o.compass !== null) { const w = this.compass.clientWidth || 380; for (const m of this.marks) { const d = ((m.a - o.compass + 540) % 360) - 180; m.e.style.left = w / 2 + (d / 75) * (w / 2) + 'px'; m.e.style.display = Math.abs(d) > 80 ? 'none' : ''; } }
    this.dot.classList.toggle('aim', o.aim); this.dot.style.display = o.scene ? 'none' : '';
    if (this.goalT > 0 && (this.goalT -= dt) <= 0) this.goal.classList.remove('on');
    this.hurtT = Math.max(0, this.hurtT - dt * 0.8); this.hurtV.style.opacity = String(this.hurtT * 0.9 + (v.health < 25 ? 0.22 : 0));
    this.cold.style.opacity = String(clamp((-v.heat - 35) / 60) * 0.65); this.hot.style.opacity = String(clamp((v.heat - 40) / 60) * 0.6); this.tired.style.opacity = String(clamp((22 - v.rest) / 22) * 0.8 + (this.flying ? 0.3 : 0));
  }
}
