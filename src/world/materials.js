import * as THREE from 'three';

function std(hex, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0, flatShading: true, ...opts });
}

export const MAT = {
  wood: std('#8b5a35'),
  woodDark: std('#5a3720'),
  woodLight: std('#c9925c'),
  roof: std('#7a2f2a'),
  roofSlate: std('#46505e'),
  roofGreen: std('#355a45'),
  snow: std('#f3f7fc', { roughness: 1 }),
  ice: std('#cfe9f7', { roughness: 0.3, metalness: 0.1 }),
  stone: std('#8a8c90'),
  concrete: std('#b7bac0'),
  metal: std('#7d8590', { metalness: 0.5, roughness: 0.5 }),
  steel: std('#c7ccd3', { metalness: 0.6, roughness: 0.4 }),
  dark: std('#2a2d33'),
  white: std('#f5f5f5'),
  cream: std('#efe3c8'),
  red: std('#d8443a'),
  blue: std('#2f6fd6'),
  yellow: std('#f2c230'),
  green: std('#3aa55c'),
  orange: std('#f08a24'),
  pink: std('#e86aa6'),
  teal: std('#2bb3a8'),
  purple: std('#7d4cc2'),
  glass: std('#2d4256', { roughness: 0.25, metalness: 0.3, emissive: '#ffb35c', emissiveIntensity: 0 }),
  bulb: std('#fff2c0', { emissive: '#ffcf7a', emissiveIntensity: 0.2 }),
  neon: std('#ff5fa8', { emissive: '#ff5fa8', emissiveIntensity: 0.6 }),
  water: std('#41b8db', { roughness: 0.1, metalness: 0.1, emissive: '#1a6f8a', emissiveIntensity: 0.25 }),
  gold: std('#ffcf2e', { emissive: '#ffb400', emissiveIntensity: 0.55, metalness: 0.4, roughness: 0.35 }),
  lava: std('#ff5a1a', { emissive: '#ff3c00', emissiveIntensity: 1.6 }),
  asphalt: std('#4a4d52', { roughness: 0.95 }),
  path: std('#e3ded6', { roughness: 1 }),
  fire: std('#ff8a3a', { emissive: '#ff6a1a', emissiveIntensity: 1.4 }),
};

const signMats = [];
const signCache = new Map();

function signMaterial({ text, bg, fg, w, h, font, border, emoji }) {
  const cw = 512;
  const ch = Math.round((cw * h) / w);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  const r = ch * 0.18;
  g.beginPath();
  g.roundRect(0, 0, cw, ch, r);
  g.fill();
  if (border) {
    g.strokeStyle = border;
    g.lineWidth = ch * 0.07;
    g.beginPath();
    g.roundRect(ch * 0.06, ch * 0.06, cw - ch * 0.12, ch - ch * 0.12, r * 0.8);
    g.stroke();
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = ch * 0.56;
  const label = (emoji ? emoji + ' ' : '') + text;
  g.font = `${font} ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
  while (g.measureText(label).width > cw * 0.88 && size > 10) {
    size -= 2;
    g.font = `${font} ${size}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
  }
  g.fillText(label, cw / 2, ch / 2 + size * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15, roughness: 0.7 });
  signMats.push(mat);
  return mat;
}

/** Panneau texte (texture canvas, partagée entre panneaux identiques), s'illumine la nuit. */
export function makeSign(text, { bg = '#5a3720', fg = '#fff4dc', w = 6, h = 1.4, font = 'bold', border = '#f2c230', emoji = '' } = {}) {
  const key = [text, bg, fg, w, h, font, border, emoji].join('|');
  let mat = signCache.get(key);
  if (!mat) {
    mat = signMaterial({ text, bg, fg, w, h, font, border, emoji });
    signCache.set(key, mat);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.12), MAT.woodDark);
  back.position.z = -0.07;
  mesh.add(back);
  mesh.castShadow = false;
  return mesh;
}

/** Ajuste les matériaux émissifs selon la nuit (0..1). */
export function setNightMaterials(night) {
  MAT.glass.emissiveIntensity = night * 1.7;
  MAT.glass.color.set(night > 0.5 ? '#3a3020' : '#2d4256');
  MAT.bulb.emissiveIntensity = 0.25 + night * 3;
  MAT.neon.emissiveIntensity = 0.6 + night * 2.2;
  MAT.fire.emissiveIntensity = 1.2 + night * 1.5;
  for (const m of signMats) m.emissiveIntensity = 0.12 + night * 0.75;
}
