import type { Game } from '../Game';
import { ACTION_NAMES, defaults, keyLabel, saveSettings, type Action } from '../core/settings';
import { ITEMS, type ItemDef, type ItemId } from '../systems/items';
import { AILMENTS, type Ailment } from '../systems/Survival';
import { SLOTS, type Slot } from '../systems/Save';
import type { PaperId } from '../story/papers';
import { drawMap } from './MapView';
import { el } from './dom';

const KINDS: [ItemDef['kind'], string][] = [['food', 'Food and drink'], ['medicine', 'Medicine'], ['supply', 'Supplies'], ['tool', 'Equipment'], ['keepsake', 'Papers and keepsakes']];
/** All full-screen pages: title, pause, settings, saves, satchel, journal, map, camp, loading and endings. */
export class Menus {
  private node: HTMLElement | null = null; page = ''; private back: (() => void) | null = null;
  constructor(private g: Game, private host: HTMLElement) {}
  get open() { return !!this.node; }
  close() { this.node?.remove(); this.node = null; this.page = ''; this.back = null; }
  private show(page: string, n: HTMLElement, back: (() => void) | null = null) { this.close(); this.page = page; this.node = n; this.back = back; this.host.append(n); (n.querySelector('button:not(:disabled)') as HTMLElement | null)?.focus({ preventScroll: true }); }
  /** Escape or the same key again. */
  escape() { if (this.back) this.back(); }
  private panel(page: string, title: string, body: (Node | string)[], back: () => void, single = false, label = 'Back') { this.g.audio.play('page'); this.show(page, el('div.screen', {}, el('div.panel' + (single ? '.single' : ''), { role: 'dialog', 'aria-label': title }, el('h2', {}, title), ...body, el('div.foot', {}, el('button', { onclick: back }, label)))), back); }

  title() {
    const last = this.g.saves.latest(), any = !!last;
    this.show('title', el('div.screen.title', {}, el('div', {}, el('h1', {}, 'The Mountains of the Moon'), el('p', {}, 'A journey through Africa, beginning in 1910, after the novel Chander Pahar by Bibhutibhushan Bandyopadhyay.'),
      el('div.menu', {}, any && el('button', { onclick: () => this.g.loadSlot(last!.slot) }, 'Continue'), el('button', { onclick: () => (any ? this.confirm('Begin again?', 'A new journey replaces the automatic save. Your three numbered saves are kept.', 'Begin', () => this.g.newGame(), () => this.title()) : this.g.newGame()) }, 'New journey'), el('button', { onclick: () => this.saves(false, () => this.title()), disabled: !any }, 'Load'), el('button', { onclick: () => this.settings(() => this.title()) }, 'Settings'), el('button', { onclick: () => this.help(() => this.title()) }, 'Controls'), el('button', { onclick: () => this.credits(() => this.title()) }, 'Credits')))));
  }
  pause() {
    const r = () => this.g.resume();
    this.panel('pause', 'Paused', [el('p.dim', {}, `${this.g.region!.def.name}, ${this.g.dayLabel()}`), el('p', {}, this.g.objectiveText), el('div.stack', { style: 'margin-top:1.2em' },
      el('button', { onclick: () => this.journal(() => this.pause()) }, 'Journal'), el('button', { onclick: () => this.map(() => this.pause()) }, 'Map'), el('button', { onclick: () => this.bag(() => this.pause()) }, 'Satchel'),
      el('button', { onclick: () => this.saves(true, () => this.pause()) }, 'Save'), el('button', { onclick: () => this.saves(false, () => this.pause()) }, 'Load'), el('button', { onclick: () => this.settings(() => this.pause()) }, 'Settings'), el('button', { onclick: () => this.help(() => this.pause()) }, 'Controls'),
      el('button', { onclick: () => this.confirm('Return to the title?', 'Your journey is saved automatically first.', 'Return', () => this.g.toTitle(), () => this.pause()) }, 'Title screen'))], r, true, 'Resume');
  }
  confirm(title: string, text: string, yes: string, ok: () => void, no: () => void) { this.show('confirm', el('div.screen', {}, el('div.panel.single', { role: 'dialog' }, el('h2', {}, title), el('p', {}, text), el('div.foot', {}, el('button', { onclick: ok }, yes), el('button', { onclick: no }, 'Cancel')))), no); }

  saves(save: boolean, back: () => void) {
    const rows = SLOTS.filter((s) => !save || s !== 'auto').map((s: Slot) => {
      const d = this.g.saves.read(s), name = s === 'auto' ? 'Automatic' : `Journal ${s}`, when = d ? new Date(d.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
      return el('div.row', {}, el('span', {}, name, el('br'), el('small', {}, d ? `${d.chapter}. ${when}` : 'Empty')), save ? el('button', { onclick: () => { const go = () => { const ok = this.g.save(s); this.g.hud.toast(ok ? 'Journey saved' : 'The browser refused to store the save'); this.saves(true, back); }; if (d) this.confirm('Write over this save?', `${name} will be replaced.`, 'Save', go, () => this.saves(true, back)); else go(); } }, 'Save here') : el('button', { disabled: !d, onclick: () => this.g.loadSlot(s) }, 'Load'));
    });
    this.panel('saves', save ? 'Save the journey' : 'Load a journey', [save && !this.g.canSave ? el('p', {}, 'You can save again when this moment has passed. The journey was saved when it began.') : el('div', {}, ...rows)], back, true);
  }
  settings(back: () => void) {
    const s = this.g.settings, ap = () => { saveSettings(s); this.g.applySettings(); };
    const range = (n: string, k: 'fov' | 'sensitivity' | 'master' | 'ambience' | 'music' | 'textSpeed', a: number, b: number, st: number) => el('label.row', {}, el('span', {}, n), el('input', { type: 'range', min: a, max: b, step: st, value: String(s[k]), oninput: (e: Event) => { s[k] = +(e.target as HTMLInputElement).value; ap(); } }));
    const tick = (n: string, k: 'invertY' | 'headBob') => el('label.row', {}, el('span', {}, n), el('input', { type: 'checkbox', checked: s[k], onchange: (e: Event) => { s[k] = (e.target as HTMLInputElement).checked; ap(); } }));
    const q = el<HTMLSelectElement>('select', { onchange: () => { s.quality = q.value as typeof s.quality; ap(); } }, ...['low', 'medium', 'high'].map((v) => el('option', { value: v, selected: s.quality === v }, v[0].toUpperCase() + v.slice(1))));
    const keys = (Object.keys(ACTION_NAMES) as Action[]).map((a) => { const b = el('button', { onclick: () => { b.textContent = 'Press a key'; const f = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', f, true); if (e.code !== 'Escape') { const other = (Object.keys(s.keys) as Action[]).find((o) => s.keys[o] === e.code); if (other) s.keys[other] = s.keys[a]; s.keys[a] = e.code; ap(); } this.settings(back); }; addEventListener('keydown', f, true); } }, keyLabel(s.keys[a])); return el('div.row', {}, el('span', {}, ACTION_NAMES[a]), b); });
    this.panel('settings', 'Settings', [el('div.cols', {}, el('div', {}, el('h3', {}, 'Picture'), el('label.row', {}, el('span', {}, 'Quality'), q), range('Field of view', 'fov', 55, 95, 1), tick('Head movement', 'headBob'), el('h3', {}, 'Mouse'), range('Sensitivity', 'sensitivity', 0.2, 3, 0.05), tick('Invert up and down', 'invertY'), el('h3', {}, 'Sound'), range('Everything', 'master', 0, 1, 0.02), range('Surroundings', 'ambience', 0, 1, 0.02), range('Music', 'music', 0, 1, 0.02), el('h3', {}, 'Reading'), range('Dialogue speed', 'textSpeed', 0.5, 2, 0.1), el('p', {}, el('button', { onclick: () => { Object.assign(s, defaults()); ap(); this.settings(back); } }, 'Restore defaults'))), el('div', {}, el('h3', {}, 'Keys'), ...keys))], back);
  }
  help(back: () => void) {
    const k = this.g.settings.keys, L = (a: Action) => keyLabel(k[a]), row = (a: string, b: string) => el('div.row', {}, el('span', {}, a), el('span', {}, b));
    this.panel('help', 'Controls', [el('div.cols', {}, el('div', {}, row('Move', `${L('forward')} ${L('left')} ${L('back')} ${L('right')}`), row('Look', 'Mouse'), row('Sprint', L('sprint')), row('Walk slowly', L('walk')), row('Crouch', L('crouch')), row('Jump', L('jump')), row('Climb', 'Walk into a steep slope'), row('Switch view', L('camera')), row('Camera distance', 'Mouse wheel')), el('div', {}, row('Use, talk, pick up', L('interact')), row('Torch', L('torch')), row('Ready the rifle', L('weapon')), row('Aim and fire', 'Right, then left button'), row('Reload', L('reload')), row('Field glass', `Hold ${L('glass')}`), row('Make a fire or camp', L('camp')), row('Satchel', L('inventory')), row('Journal', L('journal')), row('Map', L('map')), row('Next line of speech', 'Click')))], back);
  }
  bag(back: () => void) {
    const { bag, vitals: v } = this.g, again = () => this.bag(back), use = (id: ItemId) => { this.g.useItem(id); again(); };
    const row = (id: ItemId) => { const d = ITEMS[id], n = bag.count(id), read = id === 'letter' || id === 'gattiletter' || id === 'book' || id === 'map', can = d.kind === 'food' ? id !== 'tea' : d.kind === 'medicine' && id !== 'carbolic'; return el('div.row', {}, el('span', {}, `${d.name}${n > 1 ? ` × ${n}` : ''}`, el('br'), el('small', {}, d.note)), can ? el('button', { onclick: () => use(id) }, d.kind === 'food' ? 'Eat' : 'Use') : read ? el('button', { onclick: () => (id === 'book' ? this.journal(again) : id === 'map' ? this.map(again) : this.paper(id as 'letter' | 'gattiletter', again)) }, 'Read') : ''); };
    const groups = KINDS.map(([k, name]) => { const ids = (Object.keys(bag.items) as ItemId[]).filter((i) => ITEMS[i].kind === k); return ids.length ? el('div', {}, el('h3', {}, name), ...ids.map(row)) : null; });
    const ail = (Object.keys(v.ail) as Ailment[]).map((a) => el('p', {}, `${AILMENTS[a].name}. ${AILMENTS[a].note}`)), word = (n: number, w: string[]) => w[n > 75 ? 0 : n > 45 ? 1 : n > 20 ? 2 : 3];
    this.panel('bag', 'Satchel', [el('div.cols', {}, el('div', {}, el('h3', {}, 'Condition'), el('p', {}, `${word(v.health, ['Strong', 'Bruised and tired', 'Hurt', 'In danger'])}. ${word(v.water, ['Not thirsty', 'A little thirsty', 'Thirsty', 'Parched'])}. ${word(v.food, ['Well fed', 'Could eat', 'Hungry', 'Starving'])}. ${word(v.rest, ['Rested', 'Beginning to tire', 'Tired', 'Exhausted'])}.`), ...ail,
      el('div.row', {}, el('span', {}, `Water: ${Math.floor(bag.water)} of ${bag.waterMax} drinks`, el('br'), el('small', {}, bag.water ? (bag.clean ? 'Clean.' : 'Not boiled. It may make me ill.') : 'Fill the bottles at any pool or stream.')), el('button', { disabled: bag.water < 1, onclick: () => { this.g.drink(); again(); } }, 'Drink')), groups[0], groups[1]), el('div', {}, groups[2], groups[3], groups[4]))], back, false, 'Close');
  }
  paper(id: PaperId, back: () => void) { const t = this.g.papers[id]; this.panel('paper', t.title, t.body.map((p) => el('p', {}, p)), back, true); }
  journal(back: () => void) {
    const { journal } = this.g, cur = this.g.region?.def.id, list = journal.slice().reverse(), life = this.g.notes();
    this.panel('journal', 'Notebook', [el('div.cols', {}, el('div', {}, el('h3', {}, 'Now'), el('p', {}, this.g.objectiveText || 'Nothing pressing.'), this.g.objectiveHint && el('p.dim', {}, el('em', {}, this.g.objectiveHint)), el('h3', {}, 'What I have written'), ...(list.length ? list.slice(0, 60).map((e) => el('div.entry', {}, el('small', {}, `${e.region}, day ${e.day + 1}, ${Math.floor(e.hour)}:${String(Math.floor((e.hour % 1) * 60)).padStart(2, '0')}`), e.text)) : [el('p.dim', {}, 'The first page is still empty.')])), el('div', {}, ...life.flatMap(([t, items]) => [el('h3', {}, t), ...items.map((i) => el('p', {}, i))]), life.length ? '' : el('p.dim', {}, cur ? 'Places, animals and stars I come to know will be noted here.' : '')))].filter(Boolean) as HTMLElement[], back, false, 'Close');
  }
  map(back: () => void) {
    const g = this.g, r = g.region!; if (!r.def.map) { this.panel('map', 'No map', [el('p', {}, r.def.noMap ?? 'There is no map of this place.')], back, true, 'Close'); return; }
    const c = drawMap(g.world!, r.seen, g.found, r.def.id, r.def.name, g.lostNeedle ? null : { x: g.player.pos.x, z: g.player.pos.z, yaw: g.player.yaw }, g.mapMarks());
    this.panel('map', '', [el('div.mapwrap', {}, c), g.lostNeedle ? el('p.dim', {}, 'The compass cannot be trusted here, so I cannot mark where I am.') : ''], back, false, 'Close');
  }
  camp(title: string, lines: string[], acts: { label: string; run: () => void; off?: boolean; note?: string }[], back: () => void) { this.panel('camp', title, [...lines.map((l) => el('p', {}, l)), el('div.stack', { style: 'margin-top:1em' }, ...acts.map((a) => el('button', { disabled: !!a.off, onclick: a.run }, a.label, a.note ? el('small', { style: 'display:block;opacity:.75' }, a.note) : '')))], back, true, 'Leave it'); }

  loading(title: string, text: string) { const i = el('i'), n = el('div.screen.load', {}, el('div', {}, el('h2', {}, title), el('p', {}, text), el('u', {}, i))); this.show('loading', n); return (k: number) => { i.style.width = `${Math.round(k * 100)}%`; }; }
  collapse(cause: string, text: string, again: () => void) { this.show('collapse', el('div.screen', { style: 'background:rgba(5,6,10,.8)' }, el('div.panel.single', {}, el('h2', {}, 'You collapse'), el('p', {}, text), el('p.dim', {}, `Cause: ${cause.toLowerCase()}.`), el('div.stack', { style: 'margin-top:1em' }, el('button', { onclick: again }, 'Go back to the last safe moment'), el('button', { onclick: () => this.saves(false, () => this.collapse(cause, text, again)) }, 'Load another save'), el('button', { onclick: () => this.g.toTitle(false) }, 'Title screen'))))); }
  credits(back: () => void) {
    const p = (t: string) => el('p', {}, t);
    this.show('credits', el('div.screen.credits', {}, el('div', {}, el('h2', {}, 'The Mountains of the Moon'), p('Adapted from Chander Pahar, a novel by Bibhutibhushan Bandyopadhyay, first published in 1937.'), p('Every landscape, animal, person, sound and note of music in this game was made from code. No outside models, pictures, animations or recordings were used.'), p('The journey, its people and its order of events follow the book. Some encounters were added or reshaped for play, and several people the book leaves unnamed were given names here.'), p('The book imagines a geography of its own. The distances and the mountains in this game follow the novel rather than the atlas.'), p('Built with Three.js.'), el('div.menu', { style: 'justify-content:center;margin-top:2em' }, el('button', { onclick: back }, 'Title screen')))), back);
  }
}
