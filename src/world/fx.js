import * as THREE from 'three';
import { THEME } from '../config.js';
import { rand, clamp, lerp } from '../util.js';

function softCircle() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.65)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Particules génériques (poudreuse, fumée, vapeur, confettis) en un seul Points.
const VERT = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
varying vec4 vColor;
uniform float uScale;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec4 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor.rgb, vColor.a * t.a);
  if (gl_FragColor.a < 0.01) discard;
  #include <colorspace_fragment>
}`;

const MAXP = 2400;
const MAXSNOW = 2600;

export class FX {
  constructor(scene) {
    this.scene = scene;
    const tex = softCircle();
    this.uniforms = { uMap: { value: tex }, uScale: { value: 600 } };
    // particules
    this.p = [];
    for (let i = 0; i < MAXP; i++) this.p.push({ life: 0 });
    this.next = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAXP * 3);
    this.size = new Float32Array(MAXP);
    this.col = new Float32Array(MAXP * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4));
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);

    // neige qui tombe
    const sg = new THREE.BufferGeometry();
    this.spos = new Float32Array(MAXSNOW * 3);
    this.svel = new Float32Array(MAXSNOW);
    for (let i = 0; i < MAXSNOW; i++) {
      this.spos[i * 3] = rand(-110, 110);
      this.spos[i * 3 + 1] = rand(0, 110);
      this.spos[i * 3 + 2] = rand(-110, 110);
      this.svel[i] = rand(5, 11);
    }
    sg.setAttribute('position', new THREE.BufferAttribute(this.spos, 3));
    this.snowMat = new THREE.PointsMaterial({ map: tex, color: THEME.flake || '#ffffff', size: 1.25, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.snow = new THREE.Points(sg, this.snowMat);
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    scene.add(this.snow);
    this.snowAmt = 0;

    // poussières du monde : lucioles, braises, pétales…
    if (THEME.air) {
      const n = 260, ag = new THREE.BufferGeometry();
      this.apos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { this.apos[i * 3] = rand(-110, 110); this.apos[i * 3 + 1] = rand(0, 90); this.apos[i * 3 + 2] = rand(-110, 110); }
      const ac = new Float32Array(n * 3), c = new THREE.Color();
      for (let i = 0; i < n; i++) { c.set(THEME.air.colors[i % THEME.air.colors.length]); ac.set([c.r, c.g, c.b], i * 3); }
      ag.setAttribute('position', new THREE.BufferAttribute(this.apos, 3));
      ag.setAttribute('color', new THREE.BufferAttribute(ac, 3));
      this.airMat = new THREE.PointsMaterial({ map: tex, vertexColors: true, size: THEME.air.size || 1.2, transparent: true, opacity: 0.9, depthWrite: false, fog: false, ...(THEME.air.glow ? { blending: THREE.AdditiveBlending } : {}) });
      this.air = new THREE.Points(ag, this.airMat);
      this.air.frustumCulled = false;
      scene.add(this.air);
    }

    this.emitters = new Map(); // id -> [{type,x,y,z,...}]
    this._acc = 0;
  }

  resize(h, dpr) {
    this.uniforms.uScale.value = h * dpr * 0.9;
  }

  spawn(x, y, z, o) {
    const i = this.next;
    this.next = (this.next + 1) % MAXP;
    const p = this.p[i];
    p.x = x; p.y = y; p.z = z;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.life = p.max = o.life || 1;
    p.s0 = o.s0 || 1; p.s1 = o.s1 ?? p.s0;
    p.a = o.a ?? 0.8;
    p.grav = o.grav || 0;
    p.drag = o.drag ?? 0.5;
    const c = o.color || [1, 1, 1];
    p.r = c[0]; p.g = c[1]; p.b = c[2];
  }

  /** nuage de poudreuse (construction, chute) */
  puff(x, y, z, n = 24, r = 4, speed = 5) {
    for (let k = 0; k < n; k++) {
      const a = rand(Math.PI * 2);
      this.spawn(x + Math.cos(a) * rand(r), y + rand(1), z + Math.sin(a) * rand(r), {
        vx: Math.cos(a) * rand(speed), vy: rand(1, speed * 0.8), vz: Math.sin(a) * rand(speed),
        life: rand(0.7, 1.6), s0: rand(0.8, 1.6), s1: rand(2.5, 4), a: 0.75, grav: -2, drag: 1.6,
      });
    }
  }

  spray(x, y, z, dirx, dirz) {
    this.spawn(x, y + 0.15, z, {
      vx: dirx * rand(1, 3) + rand(-0.6, 0.6), vy: rand(0.6, 1.8), vz: dirz * rand(1, 3) + rand(-0.6, 0.6),
      life: rand(0.35, 0.7), s0: 0.35, s1: 1.1, a: 0.55, grav: -3, drag: 1.2,
    });
  }

  sparkle(x, y, z, color = [1, 0.82, 0.2]) {
    for (let k = 0; k < 7; k++) {
      const a = rand(Math.PI * 2), e = rand(-1, 1);
      this.spawn(x, y, z, { vx: Math.cos(a) * 3, vy: e * 3 + 1.5, vz: Math.sin(a) * 3, life: rand(0.25, 0.5), s0: 0.5, s1: 0.1, a: 1, drag: 2, color });
    }
  }

  /** gerbe de feu d'artifice */
  burst(x, y, z, color, n = 85, sp = 15) {
    for (let k = 0; k < n; k++) {
      const u = rand(-1, 1), a = rand(Math.PI * 2), r = Math.sqrt(1 - u * u);
      const s = sp * rand(0.75, 1.05);
      this.spawn(x, y, z, { vx: r * Math.cos(a) * s, vy: u * s, vz: r * Math.sin(a) * s, life: rand(1.1, 1.9), s0: 1.7, s1: 0.5, a: 1, grav: -4.5, drag: 1.1, color: Math.random() < 0.18 ? [1, 1, 1] : color });
    }
  }

  confetti(x, y, z, n = 60) {
    const cols = [[0.9, 0.2, 0.2], [0.2, 0.5, 0.95], [0.98, 0.78, 0.15], [0.2, 0.75, 0.35], [0.95, 0.4, 0.75], [1, 1, 1]];
    for (let k = 0; k < n; k++) {
      const a = rand(Math.PI * 2);
      const sp = rand(3, 11);
      this.spawn(x, y, z, {
        vx: Math.cos(a) * sp, vy: rand(9, 18), vz: Math.sin(a) * sp, life: rand(1.4, 2.6), s0: 0.65, s1: 0.5, a: 1,
        grav: -13, drag: 0.9, color: cols[k % cols.length],
      });
    }
  }

  setEmitters(id, list) {
    if (!list || !list.length) this.emitters.delete(id);
    else this.emitters.set(id, list);
  }

  update(dt, focus, weather, night, dist = 150, clear = 0) {
    // émetteurs (cheminées, vapeur)
    this._acc += dt;
    if (this._acc > 0.16) {
      this._acc = 0;
      for (const list of this.emitters.values()) {
        for (const e of list) {
          if (e.type === 'smoke' && Math.random() < 0.6) {
            const g = 0.72 - night * 0.35;
            this.spawn(e.x + rand(-0.2, 0.2), e.y, e.z + rand(-0.2, 0.2), {
              vx: rand(0.3, 0.9), vy: rand(1.4, 2.2), vz: rand(-0.3, 0.3), life: rand(2.2, 3.6), s0: 0.7, s1: 3.2, a: 0.34, drag: 0.15, color: [g, g, g + 0.03],
            });
          } else if (e.type === 'steam') {
            this.spawn(e.x + rand(-e.w / 2, e.w / 2), e.y, e.z + rand(-e.d / 2, e.d / 2), {
              vx: rand(-0.2, 0.4), vy: rand(0.6, 1.3), vz: rand(-0.2, 0.2), life: rand(1.6, 2.8), s0: 1, s1: 3, a: 0.22, drag: 0.2,
            });
          } else if (e.type === 'cannon' && Math.random() < 0.8) {
            this.spawn(e.x, e.y, e.z, {
              vx: e.dx * rand(4, 7), vy: rand(2, 4), vz: e.dz * rand(4, 7), life: rand(1.2, 2), s0: 0.5, s1: 3.4, a: 0.4, grav: -3, drag: 0.7,
            });
          }
        }
      }
    }
    // intégration
    for (let i = 0; i < MAXP; i++) {
      const p = this.p[i];
      if (p.life > 0) {
        p.life -= dt;
        const dr = Math.max(0, 1 - p.drag * dt);
        p.vx *= dr; p.vz *= dr;
        p.vy = p.vy * dr + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const t = 1 - clamp(p.life / p.max, 0, 1);
        this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
        this.size[i] = lerp(p.s0, p.s1, t);
        this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.g; this.col[i * 4 + 2] = p.b;
        this.col[i * 4 + 3] = p.life <= 0 ? 0 : p.a * (1 - t * t);
      } else if (this.col[i * 4 + 3] !== 0) {
        this.col[i * 4 + 3] = 0;
        this.size[i] = 0;
      }
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.aSize.needsUpdate = a.aColor.needsUpdate = true;

    if (this.air) {
      const A = THEME.air, t = performance.now() * 0.001, P = this.apos, k = clamp(dist / 170, 0.35, 1.5);
      this.airMat.opacity = (A.night ? 0.12 + night * 0.88 : 0.85) * (1 - clear * 0.7);
      for (let i = 0; i < P.length / 3; i++) {
        P[i * 3] += (Math.sin(t * 0.7 + i) * 1.5 + (A.wind || 0)) * dt;
        P[i * 3 + 2] += Math.cos(t * 0.5 + i * 1.7) * 1.4 * dt;
        let y = P[i * 3 + 1] + (A.vy + Math.sin(t + i * 2.1) * 0.8) * dt;
        if (y < -4) y += 94; else if (y > 90) y -= 94;
        if (P[i * 3] > 110) P[i * 3] -= 220;
        P[i * 3 + 1] = y;
      }
      this.air.geometry.attributes.position.needsUpdate = true;
      this.air.scale.setScalar(k);
      this.air.position.set(focus.x, focus.y - 6, focus.z + dist * 0.25);
    }
    // neige
    this.snowAmt = lerp(this.snowAmt, weather === 'snow' ? 1 : 0, clamp(dt * 0.6, 0, 1));
    const snow = this.snowAmt * (1 - clear);
    this.snow.visible = snow > 0.02;
    if (this.snow.visible) {
      this.snowMat.opacity = snow * 0.85;
      const t = performance.now() * 0.001;
      const S = this.spos;
      for (let i = 0; i < MAXSNOW; i++) {
        let y = S[i * 3 + 1] - this.svel[i] * dt;
        S[i * 3] += (Math.sin(t * 0.8 + i) * 1.2 + 1.6) * dt;
        S[i * 3 + 2] += Math.cos(t * 0.6 + i * 1.7) * 1.1 * dt;
        if (y < -4) y += 114;
        if (S[i * 3] > 110) S[i * 3] -= 220;
        S[i * 3 + 1] = y;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
      const k = clamp(dist / 170, 0.35, 1.5);
      this.snow.scale.setScalar(k);
      this.snow.position.set(focus.x, focus.y - 8, focus.z + dist * 0.25);
    }
  }
}
