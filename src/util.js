export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;

export function weightedPick(items, weightFn) {
  let total = 0;
  const w = items.map((it) => {
    const x = Math.max(0, weightFn(it));
    total += x;
    return x;
  });
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= w[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NB = '\u00a0'; // un montant n'est jamais coupé en fin de ligne
export function fmtMoney(n) {
  if (n >= 5e15) return '∞' + NB + '€'; // triche
  const neg = n < 0;
  const a = Math.abs(n);
  let s;
  const sig = (x) => String(x >= 100 ? Math.round(x) : +x.toFixed(x >= 10 ? 1 : 2)).replace('.', ',');
  if (a >= 1e15) s = sig(a / 1e15) + NB + 'P€';
  else if (a >= 1e12) s = sig(a / 1e12) + NB + 'T€';
  else if (a >= 1e9) s = sig(a / 1e9) + NB + 'Md€';
  else if (a >= 999950) s = sig(a / 1e6) + NB + 'M€';
  else if (a >= 1e5 && a < 999950) s = (a / 1e3).toFixed(1).replace('.0', '').replace('.', ',') + NB + 'k€';
  else s = Math.round(a).toLocaleString('fr-FR').replace(/\s/g, NB) + NB + '€';
  return (neg ? '-' : '') + s;
}

/** montant court pour les petits espaces */
export function fmtShort(n) {
  const a = Math.abs(n);
  return a >= 1e4 && a < 999500 ? `${n < 0 ? '-' : ''}${Math.round(a / 1e3)}${NB}k€` : fmtMoney(n);
}

export function fmtTime(minutes) {
  const m = Math.floor(minutes) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutElastic = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
};

export function angleLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
