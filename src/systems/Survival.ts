import { clamp, lerp } from '../core/math';

export type Ailment = 'poison' | 'fever' | 'leg' | 'wound' | 'venom' | 'grief';
export const AILMENTS: Record<Ailment, { name: string; note: string }> = {
  poison: { name: 'Sick stomach', note: 'Drink clean water and rest.' }, fever: { name: 'Fever', note: 'Quinine and sleep.' }, leg: { name: 'Injured leg', note: 'Bind it and go slowly.' },
  wound: { name: 'Open wound', note: 'Needs a bandage.' }, venom: { name: 'Poisoned', note: 'Keep still. It will pass.' }, grief: { name: 'Alone', note: '' },
};
/** What the surroundings do to the body this moment. */
export interface Exposure { air: number; sun: number; rain: number; wind: number; fire: number; shelter: boolean; water: number; effort: number; sprinting: boolean; climbing: boolean; swimming: boolean; asleep: boolean; resting: boolean; used?: number }
export interface VitalsData { health: number; water: number; food: number; rest: number; stamina: number; heat: number; wet: number; ail: Partial<Record<Ailment, number>> }

/**
 * Shankar's condition. All needs run from 100 (well) to 0.
 * Rates are per game hour, so an hour of play (60 real seconds) never swings a need by more than a few points at rest.
 */
export class Survival {
  health = 100; water = 100; food = 100; rest = 100; stamina = 100;
  /** Body heat: -100 freezing, 0 comfortable, 100 heat stroke. */
  heat = 0; wet = 0;
  /** Hours each ailment will last. */
  ail: Partial<Record<Ailment, number>> = {};
  /** Temperature the skin feels, in Celsius. */
  felt = 24;
  /** Story moments can hold the body steady. */
  frozen = false; mercy = false;
  cause = '';
  onDeath: ((cause: string) => void) | null = null;
  onWarn: ((text: string) => void) | null = null;
  private warned = new Map<string, number>(); private breath = 0; private empty = false;

  has(a: Ailment) { return (this.ail[a] ?? 0) > 0; }
  give(a: Ailment, hours: number) { this.ail[a] = Math.max(this.ail[a] ?? 0, hours); }
  cure(a: Ailment) { delete this.ail[a]; }
  damage(n: number, cause: string) { if (this.health <= 0 || this.frozen) return; this.health = Math.max(this.mercy ? 8 : 0, this.health - n); this.cause = cause; if (this.health <= 0) this.onDeath?.(cause); }
  eat(food: number, water = 0, rest = 0) { this.food = clamp(this.food + food, 0, 100); this.water = clamp(this.water + water, 0, 100); this.rest = clamp(this.rest + rest, 0, 100); }

  /** Movement penalty: 1 when well. */
  get speed() { return (this.has('leg') ? 0.62 : 1) * (this.rest < 20 ? lerp(0.75, 1, this.rest / 20) : 1) * (this.water < 12 ? 0.82 : 1) * (this.has('fever') ? 0.88 : 1) * (this.has('venom') ? 0.55 : 1) * (this.health < 22 ? 0.85 : 1); }
  get canSprint() { return !this.empty && !this.has('leg') && !this.has('venom') && this.rest > 6; }
  get canClimb() { return !this.empty; }
  get limp() { return this.has('leg') ? 1 : 0; }
  /** Overall weakness, 0 fit to 1 failing. Scavengers notice. */
  get weakness() { return clamp((100 - this.health) / 130 + (this.has('leg') ? 0.3 : 0) + (this.rest < 15 ? 0.2 : 0)); }
  get staminaMax() { return clamp(0.42 + this.rest / 130 + Math.min(this.food, 40) / 300, 0.35, 1) * 100; }

  update(dt: number, hours: number, e: Exposure) {
    if (this.health <= 0) return;
    // Stamina works in real seconds: it is about breath, not about the day.
    const drain = e.sprinting ? 8 : e.climbing ? 6.5 : e.swimming ? 3.2 : 0;
    if (drain) { this.stamina = Math.max(0, this.stamina - drain * dt * (this.has('fever') ? 1.4 : 1)); this.breath = 0.8; } else if ((this.breath -= dt) < 0) this.stamina = Math.min(this.staminaMax, this.stamina + (e.resting ? 24 : 15) * dt);
    if (this.stamina <= 0) this.empty = true; else if (this.stamina > 22) this.empty = false;

    // Temperature
    this.wet = e.water > 0.5 ? Math.min(1, this.wet + dt * 0.5) : e.rain > 0 ? Math.min(1, this.wet + e.rain * hours * 2.2) : Math.max(0, this.wet - hours * (0.5 + e.sun * 1.4 + e.fire * 2.5));
    const bare = e.air + e.sun * 6 - this.wet * 8 - e.wind * (e.air < 20 ? 3 : 1) + (e.shelter && e.air < 18 ? 4 : 0) + (e.asleep ? 3 : 0) + e.effort * 3;
    // A fire warms someone who is cold. Nobody sits close enough to overheat.
    this.felt = bare + e.fire * clamp(27 - bare, 0, 24);
    const limit = 33 + (e.used ?? 0), target = this.felt > limit ? clamp((this.felt - limit) * 8, 0, 100) : this.felt < 9 ? -clamp((9 - this.felt) * 7, 0, 100) : 0;
    this.heat += (target - this.heat) * (1 - Math.exp(-hours * 1.5));
    if (this.frozen) return;

    const sleep = e.asleep ? 0.5 : 1, hot = Math.max(0, this.heat) / 100;
    this.water = Math.max(0, this.water - hours * sleep * (2.6 + hot * 8.5 + e.effort * 2.4) * (this.has('poison') ? 1.7 : 1) * (this.has('fever') ? 1.4 : 1));
    this.food = Math.max(0, this.food - hours * sleep * (1.5 + e.effort * 1.5 + Math.max(0, -this.heat) / 60));
    this.rest = e.asleep ? Math.min(100, this.rest + hours * 12.5) : e.resting ? Math.min(100, this.rest + hours * 2) : Math.max(0, this.rest - hours * (3.4 + e.effort * 2.6));
    for (const k in this.ail) { const a = k as Ailment; this.ail[a] = this.ail[a]! - hours * (e.asleep ? 1.8 : 1); if (this.ail[a]! <= 0) delete this.ail[a]; }

    let hurt = 0, why = '';
    const add = (n: number, w: string) => { if (n > 0) { hurt += n; why = w; } };
    add(this.water <= 0 ? 9 : 0, 'Thirst'); add(this.food <= 0 ? 3.2 : 0, 'Hunger'); add(this.heat > 72 ? (this.heat - 72) * 0.4 : 0, 'Heat stroke'); add(this.heat < -62 ? (-62 - this.heat) * 0.3 : 0, 'Cold');
    add(this.has('poison') ? 2.2 : 0, 'Bad water'); add(this.has('fever') ? 2 : 0, 'Fever'); add(this.has('wound') ? 2.6 : 0, 'An untreated wound'); add(this.has('venom') ? 4 : 0, 'Poison');
    if (hurt) this.damage(hurt * hours, why); else if (this.water > 25 && this.food > 20) this.health = Math.min(100, this.health + hours * (e.asleep ? 6 : 2.2));

    this.warn(this.water < 25, 'water', 'My mouth is dry. I must find water.'); this.warn(this.food < 20, 'food', 'I have not eaten for too long.'); this.warn(this.rest < 18, 'rest', 'I can hardly keep my eyes open.');
    this.warn(this.heat > 60, 'hot', 'This heat is dangerous. Shade, quickly.'); this.warn(this.heat < -50, 'cold', 'The cold is getting into my bones. I need a fire.');
    for (const [k, t] of this.warned) this.warned.set(k, t - hours);
  }
  private warn(on: boolean, key: string, text: string) { if (on && (this.warned.get(key) ?? 0) <= 0) { this.warned.set(key, 5); this.onWarn?.(text); } }
  data(): VitalsData { return { health: this.health, water: this.water, food: this.food, rest: this.rest, stamina: this.stamina, heat: this.heat, wet: this.wet, ail: { ...this.ail } }; }
  load(d: VitalsData) { Object.assign(this, { ...d, ail: { ...d.ail } }); this.empty = false; }
  /** After a collapse: weak, but able to go on. */
  revive() { this.health = Math.max(this.health, 55); this.water = Math.max(this.water, 55); this.food = Math.max(this.food, 45); this.rest = Math.max(this.rest, 45); this.heat = 0; this.stamina = 60; delete this.ail.venom; delete this.ail.wound; delete this.ail.poison; }
}
