import type { Quality } from './config';

export interface Settings {
  quality: Quality; fov: number; sensitivity: number; invertY: boolean;
  master: number; ambience: number; music: number; headBob: boolean; textSpeed: number;
  keys: Record<Action, string>;
}
export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'crouch' | 'walk' | 'interact' |
  'camera' | 'journal' | 'map' | 'inventory' | 'torch' | 'camp' | 'weapon' | 'reload' | 'glass';

export const DEFAULT_KEYS: Record<Action, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', crouch: 'KeyC',
  walk: 'AltLeft', interact: 'KeyE', camera: 'KeyV', journal: 'KeyJ', map: 'KeyM', inventory: 'Tab', torch: 'KeyF',
  camp: 'KeyB', weapon: 'KeyQ', reload: 'KeyR', glass: 'KeyG',
};
export const ACTION_NAMES: Record<Action, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', jump: 'Jump / climb / swim up',
  sprint: 'Sprint', crouch: 'Crouch', walk: 'Walk slowly', interact: 'Interact', camera: 'Switch view', journal: 'Journal',
  map: 'Map', inventory: 'Satchel', torch: 'Torch', camp: 'Make camp', weapon: 'Ready rifle', reload: 'Reload', glass: 'Field glass',
};
const KEY = 'motm.settings';
export const defaults = (): Settings => ({
  quality: 'medium', fov: 70, sensitivity: 1, invertY: false, master: 0.8, ambience: 0.9, music: 0.6, headBob: true,
  textSpeed: 1, keys: { ...DEFAULT_KEYS },
});
export function loadSettings(): Settings {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const ok = { ...d, ...s, keys: { ...d.keys, ...(s.keys ?? {}) } } as Settings;
    if (!['low', 'medium', 'high'].includes(ok.quality)) ok.quality = 'medium';
    return ok;
  } catch { return d; }
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ } }
export const keyLabel = (code: string) =>
  code.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('AltLeft', 'Alt').replace('ControlLeft', 'Ctrl');
