import type { Place } from '../world/World';
const N = 64;
/** Which parts of a region have been seen, and which places found. Packed into a short string for saving. */
export class Explored {
  readonly cells = new Uint8Array(N * N);
  constructor(readonly w: number, readonly d: number, data?: string) { if (data) for (let i = 0; i < data.length && i < (N * N) / 4; i++) { const v = parseInt(data[i], 16) || 0; for (let b = 0; b < 4; b++) this.cells[i * 4 + b] = (v >> b) & 1; } }
  reveal(x: number, z: number, r: number) { const ci = ((x + this.w / 2) / this.w) * N, cj = ((z + this.d / 2) / this.d) * N, ri = (r / this.w) * N, rj = (r / this.d) * N; for (let j = Math.max(0, Math.floor(cj - rj)); j <= Math.min(N - 1, cj + rj); j++) for (let i = Math.max(0, Math.floor(ci - ri)); i <= Math.min(N - 1, ci + ri); i++) if (((i + 0.5 - ci) / ri) ** 2 + ((j + 0.5 - cj) / rj) ** 2 <= 1) this.cells[j * N + i] = 1; }
  at(u: number, v: number) { const x = u * N - 0.5, y = v * N - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, c = (a: number, b: number) => (a < 0 || b < 0 || a >= N || b >= N ? 0 : this.cells[b * N + a]); return (c(i, j) * (1 - f) + c(i + 1, j) * f) * (1 - g) + (c(i, j + 1) * (1 - f) + c(i + 1, j + 1) * f) * g; }
  get share() { let n = 0; for (const c of this.cells) n += c; return n / (N * N); }
  data() { let s = ''; for (let i = 0; i < N * N; i += 4) s += (this.cells[i] | (this.cells[i + 1] << 1) | (this.cells[i + 2] << 2) | (this.cells[i + 3] << 3)).toString(16); return s; }
}
export const visible = (p: Place, found: Set<string>, region: string) => found.has(region + '.' + p.id);
