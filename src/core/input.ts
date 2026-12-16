import type { Action, Settings } from './settings';

/** Keyboard and mouse state. Uses pointer lock when the browser allows it, otherwise drag to look. */
export class Input {
  private down = new Set<string>();
  private hit = new Set<string>();
  private virtual = new Set<Action>();
  dx = 0; dy = 0; wheel = 0;
  fire = false; fireHit = false; aim = false;
  enabled = false;
  /** False in automated tests, which must not capture the mouse. */
  grab = true;
  onLockLost: (() => void) | null = null;
  onKey: ((code: string, e: KeyboardEvent) => void) | null = null;

  constructor(private el: HTMLElement, private settings: Settings) {
    addEventListener('keydown', (e) => {
      if (this.enabled && (e.code === 'Tab' || e.code === 'Space' || e.code === 'AltLeft' || e.code.startsWith('Arrow'))) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); this.onKey?.(e.code, e); }
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || (e.buttons & 1 && !this.aim)) { this.dx += e.movementX; this.dy += e.movementY; }
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.locked) this.lock();
      if (e.button === 0) { this.fire = true; this.fireHit = true; }
      if (e.button === 2) this.aim = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (!this.locked && this.enabled) this.onLockLost?.(); });
  }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { if (!this.grab) return; try { (this.el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* drag fallback */ } }
  unlock() { if (this.locked) document.exitPointerLock(); }
  held(a: Action) { return this.enabled && (this.down.has(this.settings.keys[a]) || this.virtual.has(a)); }
  pressed(a: Action) { return this.enabled && this.hit.has(this.settings.keys[a]); }
  /** Lets tests drive the player without a keyboard. */
  press(a: Action, on: boolean) { if (on) { this.virtual.add(a); this.hit.add(this.settings.keys[a]); } else this.virtual.delete(a); }
  clear() { this.down.clear(); this.hit.clear(); this.fire = this.aim = this.fireHit = false; this.dx = this.dy = this.wheel = 0; }
  endFrame() { this.hit.clear(); this.fireHit = false; this.dx = this.dy = this.wheel = 0; }
}
