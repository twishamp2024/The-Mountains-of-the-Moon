import { DAY_SECONDS } from '../core/config';
import { clamp, smooth, TAU } from '../core/math';

/** The single source of game time. Everything that depends on time reads this. */
export class WorldClock {
  /** Hours since midnight of day 0. */
  t = 8;
  paused = false;
  /** Extra speed while sleeping or during a story time-lapse. */
  rate = 1;
  /** Moon age in days (0 new, 14 full). Regions may set it for a story night. */
  moonAge = 12;

  /** Advances by real seconds and returns the game hours that passed. */
  update(dt: number): number {
    if (this.paused) return 0;
    const h = (dt * 24 * this.rate) / DAY_SECONDS;
    this.advance(h);
    return h;
  }
  advance(hours: number) { this.t += hours; this.moonAge = (this.moonAge + hours / 24) % 28; }
  /** Moves forward to the next time the clock reads `hour`. */
  skipTo(hour: number): number {
    const d = (hour - this.hour + 24) % 24 || 24;
    this.advance(d);
    return d;
  }
  get hour() { return this.t % 24; }
  get day() { return Math.floor(this.t / 24); }
  get sunAngle() { return ((this.hour - 6) / 24) * TAU; }
  /** Sine of the sun's elevation: 1 at noon, -1 at midnight. */
  get sunHeight() { return Math.sin(this.sunAngle); }
  /** 0 at night, 1 in full day. */
  get daylight() { return smooth(-0.12, 0.22, this.sunHeight); }
  get isNight() { return this.sunHeight < -0.05; }
  /** Lit fraction of the moon. */
  get moonlight() { return clamp((1 - Math.cos((this.moonAge / 28) * TAU)) / 2); }
  label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour % 1) * 60);
    return `${h}:${m.toString().padStart(2, '0')}`;
  }
  part() {
    const h = this.hour;
    return h < 4.5 ? 'Deep night' : h < 6.5 ? 'Dawn' : h < 11 ? 'Morning' : h < 14 ? 'Noon' : h < 17 ? 'Afternoon' : h < 19 ? 'Dusk' : 'Night';
  }
}
