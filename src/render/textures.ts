import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { seeded } from '../sim/world';
import { bumps } from './noise';

type Draw = (c: CanvasRenderingContext2D, n: number, r: () => number) => void;
function make(n: number, seed: number, draw: Draw, repeat = true) {
  const el = document.createElement('canvas'); el.width = el.height = n;
  draw(el.getContext('2d')!, n, seeded(seed));
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
const speckle = (c: CanvasRenderingContext2D, n: number, r: () => number, count: number, colors: string[], min: number, max: number, alpha = 0.4) => {
  c.globalAlpha = alpha;
  for (let i = 0; i < count; i++) { c.fillStyle = colors[(r() * colors.length) | 0]; const s = min + r() * (max - min); c.fillRect(r() * n, r() * n, s, s); }
  c.globalAlpha = 1;
};

/** Water with short bright and dark strokes, so the eye can judge height and speed over it. */
const water = (seed: number, base: string, strokes: string[]) => make(512, seed, (c, n, r) => {
  c.fillStyle = base; c.fillRect(0, 0, n, n); c.lineWidth = 2;
  for (let i = 0; i < 900; i++) {
    const x = r() * n, y = r() * n, w = 8 + r() * 26; c.globalAlpha = 0.12 + r() * 0.3; c.strokeStyle = strokes[(r() * 4) | 0];
    for (const d of [0, -n]) { c.beginPath(); c.moveTo(x + d, y); c.quadraticCurveTo(x + d + w / 2, y - 4 * r(), x + d + w, y); c.stroke(); }
  }
  c.globalAlpha = 1;
});

export const textures = {
  sandstone: () => make(256, 25, (c, n, r) => {
    c.fillStyle = '#885537'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 4; i++) for (let j = -1; j < 2; j++) {
      const v = r() * 24;
      c.fillStyle = `rgb(${182 + v},${109 + v},${67 + v})`; c.fillRect(128 * j + (i % 2) * 64, 64 * i, 126, 62);
    }
    speckle(c, n, r, 2300, ['#6a3427', '#ffe3ae'], 1, 4, 0.16);
  }),
  board: () => make(512, 27, (c, n) => {
    c.fillStyle = '#ffc839'; c.fillRect(0, 0, n, n);
    c.scale(1, 4); c.strokeStyle = c.fillStyle = '#18222c'; c.lineWidth = 6; c.strokeRect(5, 5, 502, 118);
    c.textAlign = 'center'; c.font = 'bold 58px sans-serif'; c.fillText('SKY JUNCTION', 256, 84);
  }, false),
  score: () => make(512, 19, (c, n) => {
    c.fillStyle = '#0b2340'; c.fillRect(0, 0, n, n);
    c.fillStyle = '#15817e'; c.fillRect(0, 0, n, 118);
    c.textAlign = 'center'; c.scale(1, 2.4);
    c.fillStyle = '#fff9de'; c.font = 'bold 30px sans-serif'; c.fillText('CRICKET   •   LIVE', 256, 36);
    c.fillStyle = '#ffcb51'; c.font = 'bold 82px monospace'; c.fillText('124 / 3', 256, 136);
    c.fillStyle = '#f2f8ff'; c.font = 'bold 26px monospace'; c.fillText('OVERS  15.2     TARGET  168', 256, 192);
  }, false),
  sea: () => water(28, '#2f7f8c', ['#1f6573', '#5fa9b0', '#266f7d', '#8fcac9']),
  river: () => water(30, '#2c7d80', ['#1d6468', '#57a5a2', '#256f73', '#9fd0c8']),
  ripples: () => bumps(41, 1.35), rough: () => bumps(42, 1.15),
  // Flood water carries mud.
  flood: () => water(29, '#6d6046', ['#574c36', '#8b7d5e', '#5f543c', '#a89a78']),
  rock: () => make(256, 31, (c, n, r) => {
    c.fillStyle = '#c4beb3'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) { c.globalAlpha = 0.1 + r() * 0.16; c.fillStyle = r() < 0.5 ? '#8d8578' : '#eae5da'; const x = r() * n, y = r() * n, w = 10 + r() * 46; for (const a of [0, -n, n]) for (const b of [0, -n, n]) { c.beginPath(); c.ellipse(x + a, y + b, w, w * 0.4, 0.3, 0, 7); c.fill(); } }
    c.strokeStyle = '#5c554b'; c.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) { c.globalAlpha = 0.25 + r() * 0.35; let x = r() * n, y = r() * n; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) c.lineTo((x += r() * 26 - 6), (y += r() * 16 - 8)); c.stroke(); }
    c.globalAlpha = 1; speckle(c, n, r, 2600, ['#9a9387', '#ece7dc', '#7d766a'], 1, 3, 0.35);
  }),
  pantile: () => make(256, 32, (c, _n, r) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = 200 + r() * 55, g = c.createLinearGradient(x * 32, 0, x * 32 + 32, 0); g.addColorStop(0, `rgb(${v * 0.55},${v * 0.52},${v * 0.5})`); g.addColorStop(0.5, `rgb(${v},${v * 0.97},${v * 0.94})`); g.addColorStop(1, `rgb(${v * 0.6},${v * 0.57},${v * 0.55})`);
      c.fillStyle = g; c.fillRect(x * 32, y * 32, 32, 32); c.fillStyle = 'rgba(30,14,8,.5)'; c.fillRect(x * 32, y * 32, 32, 4);
    }
  }),
  plank: () => make(256, 33, (c, n, r) => {
    for (let i = 0; i < 8; i++) {
      const v = 185 + r() * 60; c.fillStyle = `rgb(${v},${v * 0.97},${v * 0.92})`; c.fillRect(i * 32, 0, 32, n);
      for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(60,38,20,${0.08 + r() * 0.18})`; c.fillRect(i * 32 + r() * 30, 0, 1 + r() * 2, n); }
      c.fillStyle = 'rgba(25,14,8,.7)'; c.fillRect(i * 32, 0, 2, n); c.fillRect(i * 32, r() * n, 32, 2);
    }
  }),
  puff: () => make(128, 34, (c, n, r) => {
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, s = 8 + r() * (54 - d) * 0.75, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, n, n); }
  }, false),
  marble: () => make(512, 35, (c, n, r) => {
    for (let y = 0; y < 4; y++) for (let x = -1; x < 2; x++) { const v = 236 + r() * 19; c.fillStyle = `rgb(${v},${v - 2},${v - 7})`; c.fillRect(x * 256 + (y % 2) * 128, y * 128, 256, 128); }
    for (let i = 0; i < 26; i++) { c.globalAlpha = 0.05 + r() * 0.1; c.strokeStyle = r() < 0.6 ? '#8f8a84' : '#b79f7c'; c.lineWidth = 1 + r() * 3; let x = r() * n, y = r() * n; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) c.lineTo((x += r() * 50 - 10), (y += r() * 34 - 17)); c.stroke(); }
    c.globalAlpha = 0.4; c.fillStyle = '#a39c90'; for (let y = 0; y < 4; y++) { c.fillRect(0, y * 128, n, 2); for (let x = 0; x < 2; x++) c.fillRect((x * 256 + (y % 2) * 128) % n, y * 128, 2, 128); } c.globalAlpha = 1;
  }),
  tile: () => make(256, 12, (c, n, r) => {
    c.fillStyle = '#eee4ce'; c.fillRect(0, 0, n, n);
    speckle(c, n, r, 2400, ['#c9b7a3', '#fffaf1'], 1, 3);
    c.strokeStyle = '#baa992';
    for (let i = 0; i < n; i += 64) for (let j = 0; j < n; j += 64) c.strokeRect(i, j, 64, 64);
  }),
  rug: () => make(256, 13, (c, n) => {
    c.fillStyle = '#a53831'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 64) for (let j = 0; j < n; j += 64) {
      c.save(); c.translate(i + 32, j + 32); c.rotate(Math.PI / 4);
      for (const [w, color] of [[40, '#f6c47c'], [35, '#286369'], [23, '#e88746'], [14, '#fff2c8']] as const) {
        c.fillStyle = color; c.fillRect(-w / 2, -w / 2, w, w);
      }
      c.restore();
    }
  }),
  grass: () => make(512, 1, (c, n, r) => {
    c.fillStyle = '#6f8f45'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) {
      c.strokeStyle = ['#5c7d38', '#86a455', '#7a984a', '#a3b065', '#4f6f33'][(r() * 5) | 0]; c.globalAlpha = 0.45;
      const x = r() * n, y = r() * n; c.beginPath(); c.moveTo(x, y); c.lineTo(x + r() * 6 - 3, y - 3 - r() * 7); c.stroke();
    }
    c.globalAlpha = 1; speckle(c, n, r, 260, ['#c9b27a', '#e6dfae'], 1, 3, 0.7);
  }),
  dust: () => make(512, 2, (c, n, r) => {
    c.fillStyle = '#b09a78'; c.fillRect(0, 0, n, n);
    speckle(c, n, r, 7000, ['#9c8664', '#c4b08e', '#8d7a5b', '#d0bf9f'], 1, 5); speckle(c, n, r, 200, ['#6f6250', '#7c8a4e'], 3, 9, 0.6);
  }),
  asphalt: () => make(512, 3, (c, n, r) => {
    c.fillStyle = '#85888b'; c.fillRect(0, 0, n, n); speckle(c, n, r, 12000, ['#74777a', '#959899', '#a4a6a6', '#6a6d70'], 1, 3);
    c.strokeStyle = '#6b6e71'; c.lineWidth = 2; c.strokeRect(0, 0, n, n);
  }),
  concrete: () => make(256, 4, (c, n, r) => {
    c.fillStyle = '#d6d3cc'; c.fillRect(0, 0, n, n); speckle(c, n, r, 2500, ['#c4c0b7', '#e2dfd8', '#b7b3a9'], 1, 7, 0.35);
    c.strokeStyle = 'rgba(90,86,78,.35)'; c.lineWidth = 2; c.strokeRect(0, 0, n, n);
    for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(70,64,54,.09)'; c.fillRect(r() * n, 0, 4 + r() * 14, n * (0.3 + r() * 0.7)); }
  }),
  brick: () => make(256, 5, (c, n, r) => {
    c.fillStyle = '#c9bba8'; c.fillRect(0, 0, n, n);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const v = r() * 34; c.fillStyle = `rgb(${168 + v},${92 + v * 0.7},${66 + v * 0.5})`; c.fillRect(x * 32 + (y % 2) * 16 + 1.5, y * 16 + 1.5, 29, 13); }
  }),
  metal: () => make(128, 6, (c, n) => { for (let x = 0; x < n; x += 16) { const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#c9c9c9'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(x, 0, 16, n); } }),
  glow: () => make(128, 11, (c, n) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fff"); g.addColorStop(0.45, "#ffffff66"); g.addColorStop(1, "#ffffff00");
    c.fillStyle = g; c.fillRect(0, 0, n, n);
  }, false),
  crop: () => make(256, 8, (c, n, r) => {
    c.fillStyle = '#aaa'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 6000; i++) {
      const x = r() * n, y = r() * n, v = 180 + 40 * Math.cos(x * Math.PI / 32) + r() * 50;
      c.strokeStyle = `rgb(${v},${v},${v})`;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + r() * 12 - 6, y - r() * 20); c.stroke();
    }
  }),
  solar: () => make(256, 9, (c, n) => {
    c.fillStyle = '#182e56'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i += 16) {
      c.fillStyle = '#6783a9'; c.fillRect(i, 0, 1, n); c.fillRect(0, i, n, 1);
    }
    c.strokeStyle = '#bbcddd'; c.lineWidth = 6; c.strokeRect(0, 0, n, n);
  }),
  carton: () => make(128, 10, (c, n, r) => {
    c.fillStyle = '#d59f69'; c.fillRect(0, 0, n, n);
    c.fillStyle = '#b88250'; c.fillRect(55, 0, 18, n);
    c.fillStyle = '#fff6d9'; c.fillRect(12, 36, 32, 22);
    c.fillStyle = '#423834';
    for (let x = 15; x < 40; x += 3) c.fillRect(x, 40, r() * 2 + 0.5, 12);
    c.strokeStyle = '#94633b'; c.lineWidth = 4; c.strokeRect(0, 0, n, n);
  }),
  pad: () => make(256, 7, (c, n) => {
    c.fillStyle = '#f4f1e8'; c.beginPath(); c.arc(n / 2, n / 2, n / 2, 0, 7); c.fill();
    c.strokeStyle = '#e4521b'; c.lineWidth = 16; c.beginPath(); c.arc(n / 2, n / 2, n / 2 - 14, 0, 7); c.stroke();
    c.fillStyle = '#1d2a26'; c.fillRect(84, 70, 20, 116); c.fillRect(152, 70, 20, 116); c.fillRect(84, 118, 88, 20);
  }, false),
  charge: () => make(256, 7, (c, n) => {
    c.fillStyle = '#1c2c3a'; c.beginPath(); c.arc(n / 2, n / 2, n / 2, 0, 7); c.fill();
    c.strokeStyle = '#4fc3ff'; c.lineWidth = 14; c.beginPath(); c.arc(n / 2, n / 2, n / 2 - 14, 0, 7); c.stroke();
    c.fillStyle = '#ffe14a'; c.beginPath(); for (const [x, y] of [[146, 44], [78, 142], [120, 142], [104, 212], [180, 106], [134, 106]]) c.lineTo(x, y); c.closePath(); c.fill();
  }, false),
};
