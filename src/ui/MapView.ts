import { clamp } from '../core/math';
import { hash } from '../core/rng';
import type { World } from '../world/World';
import type { Explored } from '../systems/Explore';

/** Draws the region as a hand-inked survey sheet. Unseen country is left blank. */
export function drawMap(w: World, seen: Explored, found: Set<string>, region: string, name: string, me: { x: number; z: number; yaw: number } | null, marks: { x: number; z: number; text: string }[]): HTMLCanvasElement {
  const [W, D] = w.land.size, px = 1100, py = Math.round((px * D) / W), c = document.createElement('canvas'); c.width = px; c.height = py;
  const g = c.getContext('2d')!, img = g.createImageData(px, py), T = w.terrain; let lo = Infinity, hi = -Infinity; for (const h of T.data) { if (h < lo) lo = h; if (h > hi) hi = h; }
  const gap = Math.max(4, Math.round((hi - lo) / 16 / 4) * 4 || 4);
  for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
    const x = (i / px - 0.5) * W, z = (j / py - 0.5) * D, h = T.height(x, z), e = W / px * 2, sx = T.height(x + e, z) - T.height(x - e, z), sz = T.height(x, z + e) - T.height(x, z - e), s = clamp(0.5 - (sx + sz) / (e * 2) * 0.55, 0, 1);
    const k = clamp((seen.at(i / px, j / py) - 0.3 + (hash(i >> 1, j >> 1) - 0.5) * 0.35) * 2.2), line = Math.floor(h / gap) !== Math.floor(T.height(x + W / px, z) / gap) || Math.floor(h / gap) !== Math.floor(T.height(x, z + D / py) / gap);
    const wt = w.water(x, z); let r = 222 - (1 - s) * 70, q = 200 - (1 - s) * 74, b = 150 - (1 - s) * 66; if (line && !wt) { r -= 46; q -= 48; b -= 42; } if (wt) { const m = (j + Math.round(Math.sin(i * 0.12) * 1.5)) % 6 === 0; r = m ? 88 : 138; q = m ? 118 : 160; b = m ? 142 : 160; }
    const n = (hash(i, j, 2) - 0.5) * 9, o = (j * px + i) * 4; img.data[o] = 228 + (r - 228) * k + n; img.data[o + 1] = 211 + (q - 211) * k + n; img.data[o + 2] = 170 + (b - 170) * k + n; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const P = (x: number, z: number): [number, number] => [(x / W + 0.5) * px, (z / D + 0.5) * py];
  g.strokeStyle = '#4b3a26'; g.lineWidth = 3; g.strokeRect(14, 14, px - 28, py - 28); g.lineWidth = 1; g.strokeRect(21, 21, px - 42, py - 42);
  const font = (s: number, it = false) => { g.font = `${it ? 'italic ' : ''}${s}px "Iowan Old Style",Palatino,Georgia,serif`; };
  const text = (t: string, x: number, y: number, col = '#2a2118') => { g.lineWidth = 5; g.strokeStyle = 'rgba(228,211,170,.85)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  for (const p of w.places) if (found.has(region + '.' + p.id)) { const [x, y] = P(p.x, p.z); g.fillStyle = '#9c3324'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.fill(); font(22, true); g.textAlign = x > px * 0.75 ? 'right' : 'left'; text(p.name, x + (x > px * 0.75 ? -11 : 11), y + 7); }
  g.textAlign = 'center'; font(17, true); for (const m of marks) { const [x, y] = P(m.x, m.z); g.strokeStyle = '#24395f'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); text(m.text, x, y + 24, '#24395f'); }
  if (me) { const [x, y] = P(me.x, me.z); g.save(); g.translate(x, y); g.rotate(-me.yaw); g.fillStyle = '#24395f'; g.strokeStyle = '#ead9b0'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -15); g.lineTo(9, 10); g.lineTo(0, 4); g.lineTo(-9, 10); g.closePath(); g.stroke(); g.fill(); g.restore(); }
  font(36); g.textAlign = 'left'; text(name, 42, 64, '#24395f'); g.save(); g.translate(px - 66, 78); g.strokeStyle = g.fillStyle = '#4b3a26'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 32); g.lineTo(0, -28); g.stroke(); g.beginPath(); g.moveTo(0, -38); g.lineTo(7, -18); g.lineTo(-7, -18); g.fill(); font(22); g.textAlign = 'center'; g.fillText('N', 0, 54); g.restore();
  const m = W > 900 ? 200 : 100, bw = (m / W) * px; g.fillStyle = '#4b3a26'; g.fillRect(42, py - 50, bw, 5); g.fillRect(42, py - 56, 2, 16); g.fillRect(40 + bw, py - 56, 2, 16); font(18); g.textAlign = 'left'; text(`${m} metres`, 50 + bw, py - 43);
  return c;
}
