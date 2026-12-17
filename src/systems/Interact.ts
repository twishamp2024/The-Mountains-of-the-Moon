import type { Game } from '../Game';
import type { QuadKind } from '../gen/animals';
import type { Fire } from '../world/Fire';
import { dist2 } from '../core/math';
import { keyLabel } from '../core/settings';
import { openCamp } from './Camp';

/** Portions of meat he can carry away from an animal he has shot. */
const MEAT: Partial<Record<QuadKind, number>> = { antelope: 3, zebra: 4, buffalo: 4 };
interface Choice { label: string; hold: number; act: () => void | Promise<void>; id: string }
/** Finds what the player is looking at and runs it when the key is pressed or held. */
export class Interact {
  private held = 0; private id = ''; private latch = false;
  constructor(private g: Game) {}
  find(): Choice | null {
    const g = this.g, w = g.world!, p = g.player.pos, f = g.player.forward; let best: Choice | null = null, bs = Infinity;
    for (const i of w.items.values()) {
      const dx = i.pos.x - p.x, dz = i.pos.z - p.z, d = Math.hypot(dx, dz); if (d > i.radius || Math.abs(i.pos.y - p.y - 0.6) > 2.4 || (i.enabled && !i.enabled())) continue;
      const dot = d < 0.9 ? 1 : (dx * f.x + dz * f.z) / (d * Math.hypot(f.x, f.z) || 1); if (dot < 0.1) continue;
      const s = d - dot * 1.5; if (s < bs) { bs = s; best = { label: i.label, hold: i.hold ?? 0, act: i.act, id: i.id }; }
    }
    if (best) return best;
    for (const a of g.wild!.animals) if (a.state === 'dead' && !a.butchered && MEAT[a.kind] && dist2(p.x, p.z, a.x, a.z) < 2.6) return { label: 'Cut some meat', hold: 1.6, id: 'meat', act: () => { a.butchered = true; g.bag.add('rawmeat', MEAT[a.kind]!); g.audio.play('pick'); g.think(g.flags.hunted ? 'Enough for today. The rest belongs to the jackals.' : 'I am sorry. Thank you. I must cook it before it turns.'); g.flags.hunted = true; } };
    let fire: Fire | null = null; for (const k of w.fires) if (!k.endless && dist2(p.x, p.z, k.x, k.z) < 2.4) fire = k;
    if (fire && fire.lit && fire.fuel < 2 && g.bag.has('wood')) { const k = fire; return { label: 'Add wood to the fire', hold: 0.3, id: 'feed', act: () => { g.bag.take('wood'); k.add(2); g.audio.play('crack'); } }; }
    if (fire) { const k = fire; return { label: k.lit ? 'Sit by the fire' : 'Ashes', hold: 0, id: 'fire', act: () => openCamp(g, k) }; }
    if (g.player.mode !== 'swim') { const b = w.nearWater(p.x + f.x * 1, p.z + f.z * 1, 0.9); if (b) { const full = g.bag.water >= g.bag.waterMax; return full ? { label: `Drink from ${b.name}`, hold: 0.5, id: 'drink', act: () => g.drinkFrom(b) } : { label: `Fill the water bottle from ${b.name}`, hold: 0.8, id: 'fill', act: () => g.fillFrom(b) }; } }
    return null;
  }
  update(dt: number) {
    const g = this.g, c = g.story.scene || g.story.hands || g.asleep ? null : this.find(), down = g.input.held('interact');
    if (!down) this.latch = false;
    if (!c) { g.hud.setPrompt('', ''); this.held = 0; this.id = ''; return; }
    if (c.id !== this.id) { this.id = c.id; this.held = 0; }
    if (down && !this.latch) { this.held += dt; if (this.held >= c.hold) { this.latch = true; this.held = 0; g.hud.setPrompt('', ''); g.audio.play('click'); void c.act(); return; } } else this.held = 0;
    g.hud.setPrompt(keyLabel(g.settings.keys.interact), c.label, c.hold ? this.held / c.hold : 0);
  }
}
