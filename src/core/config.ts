/** Tunable values shared across systems. Reasons are in docs/technical/architecture.md. */
export const DAY_SECONDS = 24 * 60; // real seconds in one game day: one game hour per minute
export const SAVE_VERSION = 1;

export const MOVE = {
  walk: 1.9, run: 4.2, sprint: 6.4, crouch: 1.0, swim: 1.5, climb: 1.1,
  accel: 11, jump: 4.4, gravity: 13.5,
  height: 1.72, eye: 1.6, crouchEye: 1.0, radius: 0.34,
  /** Slopes steeper than `slide` need climbing. Above `climbMax` nothing can be climbed. (radians) */
  slide: 0.82, climbMax: 1.38, step: 0.55,
};

export type Quality = 'low' | 'medium' | 'high';
export const QUALITY: Record<Quality, { pixelRatio: number; shadow: number; view: number; grass: number; scatter: number }> = {
  low: { pixelRatio: 1, shadow: 0, view: 0.65, grass: 0.35, scatter: 0.6 },
  medium: { pixelRatio: 1.25, shadow: 1024, view: 1, grass: 0.7, scatter: 1 },
  high: { pixelRatio: 2, shadow: 2048, view: 1.25, grass: 1, scatter: 1.35 },
};
