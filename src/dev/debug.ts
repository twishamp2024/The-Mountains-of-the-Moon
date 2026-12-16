/** Development-only console helpers: window.__game, __run and __auto. Left out of the production build. */
import type { Game } from '../Game';
import { regionById } from '../regions';
const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
export function install(g: Game) {
  const W = window as any; W.__game = g; if (location.hash === '#test') { g.quiet = true; g.input.grab = false; }
  /** Steps the game without drawing: seconds of play, as fast as possible. */
  W.__run = async (sec: number, until?: () => boolean, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) { g.tick(dt, false); await breathe(); if (until?.()) return true; } return !until; };
  /** Starts a region at a beat with sensible kit. */
  W.__go = async (region: string, beat?: string) => {
    if (g.state === 'title' || !g.region) { g.vitals.load({ health: 100, water: 90, food: 90, rest: 90, stamina: 100, heat: 0, wet: 0, ail: {} }); g.bag.load({ items: { canteen: 1, book: 1, photo: 1, biscuit: 6, tin: 3, matches: 20, glass: 1, bedroll: 1, rifle: 1, cartridge: 20, torch: 1, battery: 2, wood: 6, compass: 1, map: 1, bandage: 3, quinine: 3 }, water: 6, clean: true, loaded: 5, charge: 1 }); }
    g.flags.calm = false; await g.enter(region); const d = regionById(region); if (beat && beat !== d.beats[0].id) { const s = { ...fake(g), region, beat }; g.restore(s); await W.__run(0.1); while ((g.state as string) === 'loading') await new Promise((r) => setTimeout(r, 30)); } return g.state;
  };
  /** Moves the player to a spot for a look: x, z, heading in degrees, hour. */
  W.__at = async (x: number, z: number, deg: number, hour?: number, third = true, weather?: any) => { g.story.auto = false; if (hour !== undefined) { g.clock.skipTo(hour); } g.weather.forced = weather ?? 'clear'; g.weather.snap(g.clock); g.camera.shot = null; g.player.pose = null; g.camera.third = third; g.player.locked = false; g.player.teleport(x, z, (deg * Math.PI) / 180, g.world!); g.camera.snap(); g.hud.clear(); g.hud.fade(0, 0); g.world!.scatter.force(); await W.__run(0.5); return [g.player.pos.y.toFixed(1), g.clock.label()]; };
  const fake = (x: Game) => { const s = x.snapshot(); return s; };
  /** Plays the whole story automatically and reports every beat. */
  W.__auto = async (region: string, beat?: string, limit = 400) => {
    const log: string[] = []; const err = (e: ErrorEvent | PromiseRejectionEvent) => log.push('ERROR ' + ((e as any).reason?.stack ?? (e as any).message)); addEventListener('unhandledrejection', err);
    await W.__go(region, beat); g.story.auto = true; g.flags.calm = true; g.flags.mercy = true; let last = '', t0 = 0;
    for (let t = 0; t < limit; t += 0.05) { const k = (g.region?.def.id ?? g.state) + '.' + g.beat; if (k !== last) { log.push(`${k} @${t.toFixed(1)}`); last = k; t0 = t; } if (g.state === 'end') { log.push('END'); break; } if (g.region && g.region.def.id !== region) { log.push('left region'); break; } if (g.state === 'dead') { log.push('DIED ' + g.vitals.cause); break; } if (t - t0 > 60) { log.push('STUCK in ' + k + ' goal ' + JSON.stringify(g.story.goal)); break; } if ((g.state as string) === 'loading') { await new Promise((r) => setTimeout(r, 40)); t -= 0.05; continue; } if (g.hud.choosing) g.hud.key('Digit1'); g.tick(0.05, false); await breathe(); }
    removeEventListener('unhandledrejection', err); g.story.auto = false; return log;
  };
}
