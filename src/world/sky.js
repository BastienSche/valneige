import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../util.js';
import { THEME } from '../config.js';
import { mobile } from '../native.js';

// Couleurs clés selon l'heure (h décimale)
const KEYS = [
  { h: 0, top: '#070d22', hor: '#18244a', sun: '#6d86c9', sunI: 0.0, hemiSky: '#2a3d70', hemiGround: '#0d1428', hemiI: 0.55, fog: '#182548' },
  { h: 5.8, top: '#0b1430', hor: '#2a2f5a', sun: '#6d86c9', sunI: 0.0, hemiSky: '#2e4275', hemiGround: '#121a33', hemiI: 0.6, fog: '#1f2c54' },
  { h: 7, top: '#3d5590', hor: '#f4a67e', sun: '#ffb27a', sunI: 1.1, hemiSky: '#8fa8d8', hemiGround: '#5a5f78', hemiI: 0.6, fog: '#c9a9a8' },
  { h: 8.5, top: '#4f97e4', hor: '#cfe4f6', sun: '#fff0dc', sunI: 2.3, hemiSky: '#a6cbf7', hemiGround: '#7f90b4', hemiI: 0.85, fog: '#cfe2f3' },
  { h: 12, top: '#3c88de', hor: '#d6ebfa', sun: '#fffaf0', sunI: 2.7, hemiSky: '#a9cffa', hemiGround: '#8496ba', hemiI: 0.9, fog: '#d6e8f7' },
  { h: 15.5, top: '#4a8fe0', hor: '#d9e7f5', sun: '#fff2dd', sunI: 2.4, hemiSky: '#a8caf4', hemiGround: '#8290b2', hemiI: 0.85, fog: '#d3e2f1' },
  { h: 17.4, top: '#5f86c6', hor: '#ffbf8a', sun: '#ffb27a', sunI: 2.0, hemiSky: '#b5b8e0', hemiGround: '#9a90ac', hemiI: 1.35, fog: '#e8bfa6' },
  { h: 18.2, top: '#4a5f9f', hor: '#ff9d6e', sun: '#ff8f5c', sunI: 1.2, hemiSky: '#9c9cd0', hemiGround: '#7d7298', hemiI: 1.25, fog: '#c995a0' },
  { h: 19, top: '#26336b', hor: '#8f5f8c', sun: '#d98a9a', sunI: 0.3, hemiSky: '#6f78b4', hemiGround: '#47446c', hemiI: 0.95, fog: '#55507c' },
  { h: 20, top: '#0a1128', hor: '#1d2650', sun: '#6d86c9', sunI: 0.0, hemiSky: '#2c3f72', hemiGround: '#10172e', hemiI: 0.6, fog: '#1d2a50' },
  { h: 24, top: '#070d22', hor: '#18244a', sun: '#6d86c9', sunI: 0.0, hemiSky: '#2a3d70', hemiGround: '#0d1428', hemiI: 0.55, fog: '#182548' },
].map((k) => ({
  ...k,
  top: new THREE.Color(k.top), hor: new THREE.Color(k.hor), sun: new THREE.Color(k.sun),
  hemiSky: new THREE.Color(k.hemiSky), hemiGround: new THREE.Color(k.hemiGround), fog: new THREE.Color(k.fog),
}));

const SPACE_TOP = new THREE.Color('#03040c'), SPACE_HOR = new THREE.Color('#171d38');
const GREY_TOP = new THREE.Color('#8e9bb0');
const GREY_HOR = new THREE.Color('#c4ccd8');

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // toujours au fond
}`;

const skyFrag = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunVis;
uniform float uStars;
uniform float uTime;
uniform float uAurora;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  float t = pow(smoothstep(-0.05, 0.75, h), 0.65);
  vec3 col = mix(uHor, uTop, t);
  // halo du soleil
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 6.0 + pow(sd, 18.0) * 0.35) * uSunVis;
  // étoiles
  if (uStars > 0.01 && d.y > 0.0) {
    vec3 p = d * 260.0;
    vec3 c = floor(p);
    float r = hash(c);
    if (r > 0.9965) {
      vec3 f = fract(p) - 0.5;
      float s = smoothstep(0.32, 0.0, length(f));
      float tw = 0.7 + 0.3 * sin(uTime * 2.0 + r * 80.0);
      col += vec3(s * tw) * uStars * smoothstep(0.0, 0.25, d.y);
    }
  }
  // aurores boréales
  if (uAurora > 0.01 && d.y > 0.02) {
    vec2 q = d.xz / (d.y + 0.35);
    float s = sin(q.x * 2.2 + sin(q.y * 1.3 + uTime * 0.16) * 1.6 + uTime * 0.1);
    float band = pow(1.0 - abs(s), 5.0);
    float rays = 0.55 + 0.45 * sin(q.x * 26.0 + sin(q.y * 7.0 + uTime * 0.5) * 2.0 + uTime * 0.7);
    float fall = smoothstep(0.02, 0.2, d.y) * (1.0 - smoothstep(0.45, 0.95, d.y));
    vec3 au = mix(vec3(0.1, 1.0, 0.55), vec3(0.62, 0.25, 1.0), smoothstep(0.1, 0.6, d.y + 0.15 * s));
    col += au * band * rays * fall * uAurora * 0.75;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uTop: { value: new THREE.Color() },
      uHor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uSunVis: { value: 1 },
      uStars: { value: 0 },
      uTime: { value: 0 },
      uAurora: { value: 0 },
    };
    this.tint = new THREE.Color(THEME.sky);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: skyVert, fragmentShader: skyFrag,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#888888', 0.8);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#ffffff', 2.5);
    this.sun.castShadow = true;
    const size = mobile ? 1024 : 2048;
    this.sun.shadow.mapSize.set(size, size);
    const sc = this.sun.shadow.camera;
    sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 10; sc.far = 900;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun);
    scene.add(this.sun.target);

    scene.fog = new THREE.Fog('#d6e8f7', 300, 1400);
    this.night = 0;
    this.sunDir = new THREE.Vector3();
    this._a = {};
    this.weatherAmt = { cloud: 0, snow: 0, fog: 0 };
    this.clear = 0; // 1 = brume masquée (mode tracé)
  }

  setShadowQuality(high) {
    const s = high ? 2048 : 1024;
    this.sun.shadow.mapSize.set(s, s);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  /**
   * @param hour  heure décimale 0..24
   * @param weather 'sun'|'cloud'|'snow'|'fog'
   * @param focus point visé par la caméra (pour l'ombre)
   * @param clear masque brume et intempéries (mode tracé)
   */
  update(hour, weather, focus, dt, time, clear = false, dist = 200) {
    // transitions douces de météo
    const tgt = { cloud: weather === 'cloud' ? 1 : weather === 'snow' ? 0.85 : weather === 'fog' ? 0.6 : 0, snow: weather === 'snow' ? 1 : 0, fog: weather === 'fog' ? 1 : 0 };
    for (const k in this.weatherAmt) this.weatherAmt[k] = lerp(this.weatherAmt[k], tgt[k], clamp(dt * 0.6, 0, 1));
    this.clear = clear ? Math.min(1, this.clear + dt * 2.5) : Math.max(0, this.clear - dt * 1.2);
    // en altitude on passe au-dessus de la brume
    const high = smoothstep(70, 150, focus.y);
    const cl = Math.max(this.clear * this.clear * (3 - 2 * this.clear), high);
    const A = this.weatherAmt;
    const W = { cloud: A.cloud * (1 - cl * 0.7), snow: A.snow * (1 - cl), fog: A.fog * (1 - cl) };

    if (THEME.polar !== 1) hour = clamp(12.4 + (hour - 12.4) * THEME.polar, 0, 24); // jours courts
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= hour) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = clamp((hour - a.h) / (b.h - a.h), 0, 1);
    const u = this.uniforms;
    u.uTop.value.copy(a.top).lerp(b.top, t);
    u.uHor.value.copy(a.hor).lerp(b.hor, t);
    if (THEME.skyK) {
      u.uTop.value.lerp(this.tint, THEME.skyK * 0.8);
      u.uHor.value.lerp(this.tint, THEME.skyK * 0.6);
    }
    // ciel noir étoilé, même en plein jour
    if (THEME.space) { u.uTop.value.lerp(SPACE_TOP, THEME.space); u.uHor.value.lerp(SPACE_HOR, THEME.space); }
    const dayF = smoothstep(6.2, 8, hour) * (1 - smoothstep(17.8, 19.6, hour));
    const grey = Math.max(W.cloud * 0.75, W.fog * 0.9) * (0.25 + dayF * 0.75);
    u.uTop.value.lerp(GREY_TOP, grey * 0.8 * (0.3 + 0.7 * dayF));
    u.uHor.value.lerp(GREY_HOR, grey * 0.8 * (0.3 + 0.7 * dayF));

    // soleil : se lève à l'est (+x), passe au sud (+z), se couche à l'ouest
    const th = ((hour - 6.4) / 12.2) * Math.PI;
    const elev = Math.sin(th);
    this.sunDir.set(Math.cos(th) * 0.9, Math.max(elev, -0.3) * 0.75 + 0.02, 0.55 + Math.max(0, elev) * 0.25).normalize();
    u.uSunDir.value.copy(this.sunDir);
    u.uSunColor.value.copy(a.sun).lerp(b.sun, t);
    u.uSunVis.value = smoothstep(-0.08, 0.05, elev) * (1 - W.cloud * 0.85);
    this.night = 1 - smoothstep(5.8, 7.4, hour) * (1 - smoothstep(18.2, 19.8, hour));
    u.uStars.value = Math.max(this.night * (1 - W.cloud * 0.9), THEME.space ? 0.9 : 0);
    u.uTime.value = time;
    u.uAurora.value = THEME.aurora * this.night * (1 - W.cloud * 0.6);

    const sunI = lerp(a.sunI, b.sunI, t) * (1 - W.cloud * 0.55) * (1 - W.fog * 0.3);
    this.sun.color.copy(a.sun).lerp(b.sun, t);
    // la nuit : clair de lune
    const moon = this.night;
    const lightDir = this.sunDir.clone();
    if (elev < 0.08) {
      lightDir.set(-0.4, 0.75, 0.5).normalize();
      this.sun.color.lerp(new THREE.Color('#8fa6e6'), moon);
    }
    this.sun.intensity = Math.max(sunI * 1.3, moon * 0.8 * (1 + (THEME.nightK || 0) * 0.7));
    this.hemi.color.copy(a.hemiSky).lerp(b.hemiSky, t);
    this.hemi.groundColor.copy(a.hemiGround).lerp(b.hemiGround, t);
    this.hemi.intensity = lerp(a.hemiI, b.hemiI, t) * 1.3 * (1 + W.cloud * 0.3) * (1 + (THEME.nightK || 0) * this.night); // roche noire : la nuit reste lisible

    const fog = this.scene.fog;
    fog.color.copy(a.fog).lerp(b.fog, t);
    if (THEME.skyK) fog.color.lerp(this.tint, THEME.skyK * 0.4);
    if (THEME.space) fog.color.lerp(SPACE_HOR, THEME.space);
    fog.color.lerp(GREY_HOR, grey * 0.7);
    // la brume commence derrière le point regardé, quel que soit le zoom
    const D = Math.max(60, dist);
    fog.near = lerp(lerp(lerp(Math.max(700, D * 1.6), D * 1.05, W.snow), D * 0.8, W.fog), 5000, cl);
    fog.far = lerp(lerp(lerp(3200, D * 3.4 + 320, W.snow), D * 2.2 + 220, W.fog), 14000, cl);
    u.uHor.value.lerp(fog.color, Math.max(W.snow, W.fog) * 0.8);
    u.uTop.value.lerp(fog.color, Math.max(W.snow, W.fog) * 0.5);

    // ombre centrée sur la zone regardée
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(lightDir, 400);
    this.sun.shadow.camera.updateProjectionMatrix();
    this.dome.position.copy(focus);
    this.dome.position.y = 0;
  }
}
