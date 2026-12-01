import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const LAYER = 1;

/**
 * Surbrillance type jeu vidéo : l'objet est rendu en silhouette dans un masque
 * basse résolution, puis on dessine son contour lumineux par-dessus l'image.
 * Coût nul quand rien n'est en surbrillance.
 */
export class Highlighter {
  constructor(renderer, scene, camera, lights) {
    this.r = renderer;
    this.scene = scene;
    this.cam = camera;
    for (const l of lights) l.layers.enable(LAYER); // mêmes lumières = pas de recompilation
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, stencilBuffer: false });
    this.maskMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, toneMapped: false, side: THREE.DoubleSide });
    this.u = {
      uMask: { value: this.rt.texture }, uPx: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color('#ffd23a') },
      uAmt: { value: 0 }, uTime: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uMask; uniform vec2 uPx; uniform vec3 uColor; uniform float uAmt; uniform float uTime; varying vec2 vUv;
        void main() {
          float m = texture2D(uMask, vUv).r;
          float near = 0.0, far = 0.0;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.7853982;
            vec2 o = vec2(cos(a), sin(a)) * uPx;
            near = max(near, texture2D(uMask, vUv + o * 1.6).r);
            far += texture2D(uMask, vUv + o * 4.2).r + texture2D(uMask, vUv + o * 7.5).r * 0.6;
          }
          float edge = near * (1.0 - m);
          float glow = clamp(far / 8.0, 0.0, 1.0) * (1.0 - m);
          float pulse = 0.5 + 0.5 * sin(uTime * 5.0);
          float scan = m * (0.10 + 0.10 * pulse + 0.10 * smoothstep(0.9, 1.0, sin(vUv.y * 60.0 - uTime * 7.0)));
          float a = clamp(edge + glow * 0.55 + scan, 0.0, 1.0) * uAmt;
          if (a < 0.004) discard;
          gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * 0.45), a);
          #include <colorspace_fragment>
        }`,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, mat);
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene();
    this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.objs = [];
    this.key = null;
    this.amt = 0;
  }

  resize(w, h) {
    this.rt.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    this.u.uPx.value.set(1 / (w >> 1), 1 / (h >> 1));
  }

  /** objs : liste d'Object3D ; key : identifiant pour éviter le travail inutile */
  set(key, objs = [], color = '#ffd23a') {
    if (key === this.key) return;
    for (const o of this.objs) o.traverse((c) => c.layers.disable(LAYER));
    this.key = key;
    this.objs = objs;
    for (const o of objs) o.traverse((c) => { if (c.isMesh && c.visible) c.layers.enable(LAYER); });
    if (key) {
      this.u.uColor.value.set(color);
      this.amt = Math.min(this.amt, 0.35);
    }
  }

  render(dt, time) {
    this.amt = lerp(this.amt, this.key ? 1 : 0, clamp(dt * 14, 0, 1));
    if (this.amt < 0.02 || !this.objs.length) return;
    const r = this.r;
    const mask = this.cam.layers.mask;
    const bg = this.scene.background;
    const auto = r.shadowMap.autoUpdate;
    const ac = r.autoClear;
    const cc = this._cc || (this._cc = new THREE.Color());
    r.getClearColor(cc);
    const ca = r.getClearAlpha();
    try {
      this.cam.layers.set(LAYER);
      this.scene.background = null;
      this.scene.overrideMaterial = this.maskMat;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.rt);
      r.setClearColor(0x000000, 0);
      r.autoClear = true;
      r.render(this.scene, this.cam);
    } finally {
      // remis en place même en cas d'erreur : sinon tout l'écran reste noir
      r.setRenderTarget(null);
      this.scene.overrideMaterial = null;
      this.scene.background = bg;
      this.cam.layers.mask = mask;
      r.setClearColor(cc, ca);
      r.autoClear = ac;
      r.shadowMap.autoUpdate = auto;
    }
    this.u.uAmt.value = this.amt;
    this.u.uTime.value = time;
    r.autoClear = false;
    try { r.render(this.qScene, this.qCam); } finally { r.autoClear = ac; }
  }
}
