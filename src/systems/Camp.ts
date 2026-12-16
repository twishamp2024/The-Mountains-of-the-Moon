import type { Game } from '../Game';
import type { Fire } from '../world/Fire';
import { Animal } from '../entities/Animal';
import type { ItemId } from './items';

/** Checks whether a fire could be laid here, and says why not. */
export function campProblem(g: Game): string | null {
  const w = g.world!, p = g.player, f = p.forward, x = p.pos.x + f.x * 1.6, z = p.pos.z + f.z * 1.6;
  if (p.mode !== 'walk' || p.depth > 0.1 || w.water(x, z)) return 'I need dry ground for a fire.';
  if (w.terrain.slope(x, z) > 0.42) return 'The ground is too steep here.';
  if (g.weather.rain > 0.5 && !w.sheltered(x, z)) return 'No fire would take in this rain.';
  if (w.colliders.hits(x, p.pos.y + 0.4, z, 0.5)) return 'There is no room here.';
  if (!g.bag.has('wood', 2)) return 'I need two bundles of firewood.';
  if (!g.bag.has('matches')) return 'I have no matches left.';
  return null;
}
export function makeFire(g: Game) {
  const bad = campProblem(g); if (bad) { g.think(bad); return null; }
  const p = g.player, f = p.forward; g.bag.take('wood', 2); g.bag.take('matches'); g.audio.play('match');
  const fire = g.world!.addFire(p.pos.x + f.x * 1.6, p.pos.z + f.z * 1.6, 4, 1, false, g.world!.floor(p.pos.x + f.x * 1.6, p.pos.z + f.z * 1.6, p.pos.y)); g.hud.toast('It should burn for about four hours.', 'Fire lit'); return fire;
}
/** An honest reading of how safe it is to sleep here. The game uses the same facts. */
export function danger(g: Game, fire: Fire | null): { risk: number; why: string[] } {
  const w = g.world!, p = g.player.pos, why: string[] = []; let r = 0.16;
  if (w.sheltered(p.x, p.z)) { r -= 0.11; why.push('There is shelter over my head.'); } else why.push('I would be lying in the open.');
  if (fire?.lit) { r -= 0.12; why.push(`The fire will last about ${Math.max(1, Math.round(fire.fuel))} hour${fire.fuel >= 1.5 ? 's' : ''}.`); } else why.push('Without a fire, anything may come close.');
  if (w.nearWater(p.x, p.z, 24)) { r += 0.05; why.push('Animals come to this water after dark.'); }
  if (g.companions()) { r -= 0.05; why.push('We can take turns to watch.'); }
  const t = g.wild!.threat(p.x, p.z); if (t && t.d < 60) { r += 0.5; why.push('Something is moving out there now.'); }
  return { risk: Math.max(0, r), why };
}
export function openCamp(g: Game, fire: Fire | null) {
  const again = () => openCamp(g, fire), b = g.bag, { why } = danger(g, fire), lit = !!fire?.lit, raw = (['rawfish', 'rawmeat'] as ItemId[]).filter((i) => b.has(i));
  const dawn = (6 - g.clock.hour + 24) % 24 || 24, acts = [
    { label: lit ? 'Add firewood' : 'Light it again', off: !fire || !b.has('wood') || (!lit && !b.has('matches')), note: `${b.count('wood')} bundle${b.count('wood') === 1 ? '' : 's'} left`, run: () => { if (!lit) { b.take('matches'); g.audio.play('match'); } b.take('wood'); fire!.add(2); again(); } },
    ...raw.map((i) => ({ label: i === 'rawfish' ? 'Roast the fish' : 'Roast the meat', off: !lit, note: '', run: () => { const n = b.count(i); b.take(i, n); b.add(i === 'rawfish' ? 'fish' : 'meat', n); g.clock.advance(0.3); g.audio.play('eat'); again(); } })),
    ...(b.water > 0 && !b.clean ? [{ label: 'Boil the water', off: !lit, note: 'Makes it safe to drink', run: () => { b.clean = true; g.clock.advance(0.3); again(); } }] : []),
    ...(b.has('tea') ? [{ label: 'Make tea', off: !lit || b.water < 1, note: 'Uses one drink of water', run: () => { b.take('tea'); b.water--; b.clean = true; g.vitals.eat(0, 18, 8); g.audio.play('drink'); again(); } }] : []),
    { label: 'Rest for an hour', off: false, note: '', run: () => { g.menus.close(); void g.sleep(1, fire, false); } },
    { label: 'Sleep for four hours', off: g.vitals.rest > 92, note: g.vitals.rest > 92 ? 'I am not tired' : '', run: () => { g.menus.close(); void g.sleep(4, fire, true); } },
    { label: 'Sleep until dawn', off: g.vitals.rest > 92 || dawn > 14, note: dawn > 14 ? 'It is too early in the day' : '', run: () => { g.menus.close(); void g.sleep(dawn, fire, true); } },
  ];
  g.openMenu(() => g.menus.camp(fire ? (lit ? 'By the fire' : 'Cold ashes') : 'Make a bed', why, acts, () => g.resume()));
}
/** Something comes to the camp in the dark. */
export function nightVisitor(g: Game) {
  const w = g.world!, wild = g.wild!, list = wild.prowlers; if (!list.length) return false;
  const s = list[Math.floor(Math.random() * list.length)], a = Math.random() * 6.283, x = g.player.pos.x + Math.cos(a) * 17, z = g.player.pos.z + Math.sin(a) * 17;
  const k = new Animal(s.kind, Math.floor(Math.random() * 99)).put(x, z, w); wild.add(k); k.set(k.sp.nature === 'predator' ? 'stalk' : 'circle', 25); g.audio.voice(k.sp.voice ?? 'jackal', x, k.y + 1, z, 0.9); return true;
}
