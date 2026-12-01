import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-800.css';
import './style.css';
import * as THREE from 'three';
import { World } from './world/world.js';
import { Game } from './game.js';
import { META_KEY, loadMeta, meta, saveKey } from './meta.js';
import { applyStation } from './stations.js';
import { note } from './journal.js';
import { BANK_KEY, loadBank } from './shop/bank.js';
import { Staff } from './workers.js';
import { worldArt, worldSky } from './ui/worldart.js';
import { ECON } from './config.js';
import { BATCHED } from './world/batch.js';
import { Hazards } from './hazards.js';
import { CameraRig } from './controls.js';
import { HUD } from './ui/hud.js';
import { sfx, unlockAudio, setWorld, setVolumes, volumesOf, setScene, pauseAudio, resumeAudio } from './audio.js';
import { mobile, native, expo, restoreSave, onLifecycle, hideSplash, setHaptics, registerOffline, watchKeyboard, onBack, reload, started, view, measure, weak, canFull, goFull } from './native.js';
import { heightAt, pickTerrain } from './world/terrain.js';
import { Highlighter } from './highlight.js';
import { DrawTool } from './draw.js';
import { PlaceTool } from './place.js';
import { ClearTool } from './clear.js';
import { EdgePan } from './edge.js';
import { SkiRun } from './ski.js';
import { Extras } from './extras.js';

const canvas = document.getElementById('scene');

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 1, 3600);
  const world = new World(scene);
  const game = new Game(world);
  const rig = new CameraRig(camera, canvas);
  const hud = new HUD(game, rig, camera);
  const hl = new Highlighter(renderer, scene, camera, [world.sky.sun, world.sky.hemi]);
  const draw = new DrawTool(game, rig, camera, canvas, hud);
  const place = new PlaceTool(game, rig, camera, canvas, hud);
  const axe = new ClearTool(game, rig, camera, canvas, hud);
  const edge = new EdgePan(rig, canvas);
  const ski = new SkiRun(game, rig, camera, hud);
  const extras = new Extras(game, hud);
  const hazards = new Hazards(game, hud);
  Object.assign(hud, { hl, draw, place, axe, ski, extras, hazards });
  const staff = new Staff(game, hud, extras, hazards);
  game.ready = true;
  let lastFall = 0;
  world.onTreeFall = () => { const t = performance.now(); if (t - lastFall > 90) { lastFall = t; sfx('timber'); rig.shake = Math.max(rig.shake, 0.12); } };

  let lowDpr = 1;
  // téléphone modeste : qualité légère au premier lancement (modifiable dans les réglages)
  if (weak && !game.state.flags.q) { game.state.flags.q = 1; game.state.settings.quality = 'low'; }
  function applyQuality() {
    const high = game.state.settings.quality === 'high';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? (high ? 1.7 : 1.15) : high ? 2 : 1.25) * lowDpr);
    renderer.shadowMap.enabled = high;
    world.sky.sun.castShadow = high;
    // sur téléphone, les ombres sont recalculées une image sur trois
    renderer.shadowMap.autoUpdate = !mobile;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }
  function resize() {
    const { w, h } = measure();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (!ski.active) camera.fov = w < h ? 56 : 44;
    camera.aspect = Math.max(0.2, Math.min(6, camera.aspect));
    camera.updateProjectionMatrix();
    world.fx.resize(h, renderer.getPixelRatio());
    hl.resize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    hud.resize();
    renderer.shadowMap.needsUpdate = true;
  }
  // iOS annonce la nouvelle taille un peu après la rotation
  new ResizeObserver(() => { const a = view.w, b = view.h; measure(); if (a !== view.w || b !== view.h) resize(); }).observe(renderer.domElement);
  window.addEventListener('resize', () => { resize(); setTimeout(resize, 250); });
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  applyQuality();
  hud.onQuality = applyQuality;

  setWorld(ECON.id);
  game.state.settings.vol = volumesOf(game.state.settings);
  setVolumes(game.state.settings.vol);
  setHaptics(game.state.settings.haptics);
  game.on('sfx', sfx);
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('touchend', unlockAudio, { passive: true });

  // ─── pointage : survol souris, pression tactile, sélection ───
  const ray = new THREE.Raycaster();
  ray.layers.enable(BATCHED);
  const nd = new THREE.Vector2();
  const ground = new THREE.Vector3();
  let tapGround = null;
  function pickAt(x, y, touch) {
    nd.set((x / view.w) * 2 - 1, -(y / view.h) * 2 + 1);
    ray.setFromCamera(nd, camera);
    const far = pickTerrain(ray.ray, ground);
    tapGround = far > 0 ? ground.clone() : null;
    let found = null;
    for (const h of ray.intersectObjects([...world.pickables], true)) {
      if (far > 0 && h.distance > far + 5) break;
      let o = h.object;
      while (o && !o.userData.pick) o = o.parent;
      if (!o) continue;
      const pk = o.userData.pick;
      found = pk.kind === 'gift' ? { kind: 'gift', id: o } : { kind: pk.kind, id: pk.id };
      break;
    }
    if (found && (found.kind === 'yeti' || found.kind === 'gift')) return found;
    const v = hud.nearestVisitor(x, y, touch ? 20 : 13);
    if (v) return { kind: 'visitor', id: v };
    return found;
  }
  function choose(h) {
    if (!h) {
      if (hud.sheet.classList.contains('open')) { hud.closeSheet(); return; }
      if (tapGround) { sfx('click'); hud.openTerrain(tapGround); }
      return;
    }
    if (h.kind === 'decor') { sfx('click'); hud.openDecor(h.id); return; }
    if (h.kind === 'yeti') extras.hitYeti();
    else if (h.kind === 'gift') { const g = extras.gifts.find((x) => x.m === h.id); if (g) extras.openGift(g); }
    else if (h.kind === 'visitor') { sfx('click'); hud.selectVisitor(h.id); }
    else {
      // premier toucher : on ramasse les pièces · second : on ouvre
      const ent = { plot: world.plots, lift: world.lifts, slope: world.slopes }[h.kind]?.[h.id];
      if (ent && hud.grabTip(ent)) return;
      sfx('click');
      hud.select(h.kind, h.id);
    }
  }
  rig.onTap = (x, y, type) => { hud.press = null; choose(pickAt(x, y, type !== 'mouse')); };
  let hoverEv = null;
  let hoverT = 0;
  let pressAt = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') hoverEv = e.buttons ? null : { x: e.clientX, y: e.clientY };
    else if (pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 14) { hud.press = null; pressAt = null; }
    if (e.buttons && e.pointerType === 'mouse') hud.hover(null);
  });
  canvas.addEventListener('pointerleave', () => { hoverEv = null; hud.hover(null); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || draw.active || place.active || axe.active || ski.active) return;
    pressAt = { x: e.clientX, y: e.clientY };
    const h = pickAt(e.clientX, e.clientY, true);
    hud.press = h && h.kind !== 'visitor' ? h : null;
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { pressAt = null; setTimeout(() => { hud.press = null; }, 160); });
  function hoverTick(dt) {
    hoverT += dt;
    if (hoverT < 0.05) return;
    hoverT = 0;
    if (!hoverEv || draw.active || place.active || axe.active || ski.active) return;
    const h = pickAt(hoverEv.x, hoverEv.y, false);
    if (h) hud.hover(h.kind, h.id, hoverEv.x, hoverEv.y);
    else hud.hover(null);
  }

  rig.setBounds(world.bounds());
  // vue de départ : survol du sommet vers le village
  const port = () => view.h > view.w;
  const home = () => new THREE.Vector3(4, 14, port() ? -46 : -14);
  rig.target.set(0, 130, -190);
  camera.position.set(170, 250, 40);
  camera.lookAt(rig.target);
  rig.home = (time = 1.4) => rig.flyTo(home(), port() ? 290 : 225, { az: 0.1, polar: 1.3, time });
  rig.home(3.6);

  let last = performance.now(), lost = 0;
  let slowT = 0;
  let frames = 0;
  let slowRuns = 0;
  let sceneT = 0, shadowTick = 0, tick = 0, pace = 16;
  let lastFps = 0;
  // une erreur dans un morceau du jeu ne doit jamais figer les autres (three arrête sa boucle à la première exception)
  const seen = {};
  const safe = (f) => {
    try { return f(); } catch (e) {
      const k = e?.message || String(e), t = performance.now();
      if (t - (seen[k] ?? -1e5) < 8000) return undefined;
      seen[k] = t;
      if (window.reportError) window.reportError(e); else note('Erreur : ' + k, e);
    }
    return undefined;
  };
  const upright = () => mobile && import.meta.env.PROD && view.h > view.w * 1.05;
  let stood = false, standT = 0, goodT = 0, lostT = 0;
  const good = { p: new THREE.Vector3(), t: new THREE.Vector3(), f: 44 };
  /** caméra folle : on revient à la dernière bonne vue ; mémoire graphique perdue sans prévenir : on relance */
  function heal(now) {
    const c = camera.position, t = rig.target;
    if (Number.isFinite(c.x + c.y + c.z + t.x + t.y + t.z + camera.fov + camera.quaternion.w + rig.shift + rig.shiftX + camera.projectionMatrix.elements[0] + camera.projectionMatrix.elements[5] + camera.projectionMatrix.elements[8] + camera.projectionMatrix.elements[9]) && c.lengthSq() < 4e6) {
      if (now - goodT > 400 && !ski.active) { goodT = now; good.p.copy(c); good.t.copy(t); good.f = camera.fov; }
    } else {
      note('Caméra remise en place');
      c.copy(good.p);
      t.copy(good.t);
      camera.fov = good.f;
      camera.up.set(0, 1, 0);
      camera.lookAt(t);
      camera.updateProjectionMatrix();
      rig.fly = rig.follow = null;
      rig.shift = rig.shiftX = rig.shiftTo = rig.shiftXTo = rig.shake = 0;
      camera.clearViewOffset();
      resize();
      rig.touch.reset();
      rig.touch.distTo = null;
      if (ski.active) ski.camReset();
    }
    if (now - lostT > 1000) { lostT = now; if (renderer.getContext().isContextLost()) lost ||= setTimeout(() => reload(), 4000); }
  }
  function frame(now) {
    // téléphone debout : le jeu attend en silence (écran « Tourne ton téléphone »)
    if (upright()) {
      last = now;
      if (!stood) { stood = true; safe(() => ski.interrupted()); }
      pauseAudio();
      // iOS annonce parfois la rotation trop tôt : on remesure jusqu'à ce que ce soit vrai
      if (now - standT > 250) { standT = now; const w = view.w; measure(); if (view.w !== w) resize(); }
      return;
    }
    if (stood) { stood = false; resumeAudio(); resize(); }
    // écrans 120 Hz (Android) : 60 images par seconde suffisent, la batterie dit merci
    if (mobile && import.meta.env.PROD) {
      const raw = now - tick;
      tick = now;
      pace += (Math.min(40, raw) - pace) * 0.05;
      if (pace < 9.5 && now - last < 12) return;
    }
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    safe(() => game.update(dt));
    const tool = draw.active ? draw : place.active ? place : axe.active ? axe : null;
    const pan = ski.active ? null : safe(() => edge.update(dt, tool, tool?.finger || null));
    safe(() => rig.update(dt));
    safe(() => { if (pan) tool?.onPan?.(pan); });
    safe(() => ski.update(dt, now / 1000));
    safe(() => extras.update(dt, !ski.active && !draw.active && !place.active && !axe.active));
    safe(() => { place.update(); axe.update(); });
    safe(() => hazards.update(dt));
    safe(() => staff.update(dt));
    safe(() => draw.update(dt, now / 1000));
    safe(() => hoverTick(dt));
    safe(() => world.update(dt * game.state.speed, dt, {
      hour: game.hour, weather: game.state.weather, cam: camera.position, focus: rig.target, dist: ski.active ? 100 : rig.distance, visitors: game.sim.count, clear: draw.active || place.active || axe.active || !!hud.mode || !!world.growing,
    }));
    safe(() => game.sim.render());
    safe(() => hud.update(dt));
    sceneT += dt;
    if (sceneT > 0.4) {
      sceneT = 0;
      safe(() => setScene({ hour: game.hour, night: game.isNight, weather: game.state.weather, visitors: game.sim.count, dist: rig.distance, menu: hud.sheet.classList.contains('open') || hud.modal.classList.contains('open'), alert: hazards.slides.length > 0 || hazards.erupt > 0 || (!!extras.yeti && !extras.yeti.flee), paused: game.state.speed === 0 }));
    }
    // secousse de caméra
    let sx = 0, sy = 0;
    if (rig.shake > 0.01) {
      const a = rig.shake * rig.shake * Math.min(3, rig.distance * 0.02);
      sx = (Math.random() - 0.5) * a;
      sy = (Math.random() - 0.5) * a;
      camera.position.x += sx;
      camera.position.y += sy;
      rig.shake = Math.max(0, rig.shake - dt * 2.2);
    }
    if (mobile && ++shadowTick % 3 === 0) renderer.shadowMap.needsUpdate = true;
    heal(now);
    // la nuit reste lisible sur un téléphone, et les pistes sont éclairées quand on skie
    const bright = 0.9 * (1 + (world.sky.night || 0) * (ski.active ? 1.15 : 0.35));
    renderer.toneMappingExposure += (bright - renderer.toneMappingExposure) * Math.min(1, dt * 3);
    safe(() => renderer.render(scene, camera));
    safe(() => hl.render(dt, now / 1000));
    camera.position.x -= sx;
    camera.position.y -= sy;
    // baisse la résolution si l'appareil peine
    frames++;
    slowT += dt;
    if (slowT > (mobile ? 2.5 : 4)) {
      const fps = frames / slowT;
      // 30 images/s stables = mode économie d'énergie : inutile de dégrader l'image
      const capped = fps > 27 && fps < 31.5 && Math.abs(fps - lastFps) < 1.5;
      lastFps = fps;
      slowRuns = fps < (mobile ? 42 : 24) && !capped && !document.hidden && rig.fly === null ? slowRuns + 1 : 0;
      if (slowRuns > 1) {
        slowRuns = 0;
        if (lowDpr > (mobile ? 0.8 : 0.7)) { lowDpr -= 0.12; applyQuality(); }
        else if (game.state.settings.quality === 'high' && fps < 27) { game.state.settings.quality = 'low'; lowDpr = 0.9; applyQuality(); }
      }
      frames = 0;
      slowT = 0;
      frame.fps = fps;
    }
  }
  measure();
  if (native || expo) setTimeout(() => console.info('[taille]', view.w, view.h, window.innerWidth, window.innerHeight, matchMedia('(orientation: portrait)').matches ? 'debout' : 'couché', Math.round(frame.fps || 0)), 6000);
  renderer.setAnimationLoop(frame);
  onLifecycle({
    leave() {
      game.save();
      pauseAudio();
      ski.interrupted();
    },
    back(ms) {
      last = performance.now();
      frames = slowT = slowRuns = 0;
      resumeAudio();
      if (game.awayGains(ms / 1000) && !ski.active) hud.welcome();
    },
  });
  watchKeyboard();
  onBack(() => hud.back?.());
  registerOffline();
  // iOS peut reprendre la mémoire graphique en arrière-plan : on relance si elle ne revient pas
  canvas.addEventListener('webglcontextlost', () => { game.save(); pauseAudio(); clearTimeout(lost); lost = setTimeout(() => reload(), 4000); });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lost); lost = 0; resumeAudio(); applyQuality(); });

  const loading = document.getElementById('loading');
  loading.classList.add('out');
  started();
  setTimeout(() => loading.remove(), 900);
  hud.welcome();
  hud.receive?.();
  if (import.meta.env.DEV) {
    // outils de test : adv(s) avance la simulation sans attendre l'affichage
    const adv = (sec, step = 1 / 30) => { for (let t = 0; t < sec; t += step) frame(last + step * 1000); };
    const view = (x, y, z, r, az = 0.12, polar = 1.08) => {
      rig.fly = null;
      rig.target.set(x, y, z);
      camera.position.setFromSpherical(new THREE.Spherical(r, polar, az)).add(rig.target);
      adv(0.1);
    };
    window.__g = { game, world, rig, camera, scene, renderer, hud, frame, THREE, heightAt, adv, view, ski, draw, extras, staff, hl, pickAt, hazards, meta, place, axe, edge };
  }
}

// mobile : horizontal seulement. Android peut tourner l'écran tout seul, une fois en plein écran.
document.documentElement.classList.toggle('touch', mobile);
// navigateur Android : plein écran au premier toucher (sinon la barre d'adresse mange un tiers de l'écran couché)
if (canFull) window.addEventListener('pointerup', () => goFull(), { once: true });
document.getElementById('turn')?.addEventListener('click', () => goFull()); // sans effet sur iPhone : c'est au joueur de tourner

// laisse l'écran de chargement s'afficher avant la construction du monde
setTimeout(async () => {
  hideSplash();
  await restoreSave(META_KEY);
  loadMeta();
  await restoreSave(BANK_KEY);
  loadBank();
  if (import.meta.env.DEV) meta.current = new URLSearchParams(location.search).get('station') || meta.current;
  applyStation(meta.current);
  if (ECON.id !== 'valneige') {
    const L = document.getElementById('loading');
    L.style.background = worldSky(ECON.id);
    L.insertAdjacentHTML('afterbegin', worldArt(ECON.id));
    document.querySelector('.loading-title').textContent = ECON.name;
    document.querySelector('.loading-sub').textContent = 'Direction la montagne…';
  }
  await restoreSave(saveKey(ECON.id));
  await new Promise((r) => setTimeout(r, 30));
  try { start(); } catch (e) {
    console.error(e);
    const s = document.querySelector('.loading-sub');
    if (s) s.textContent = 'Impossible de démarrer la 3D : ' + e.message;
    started();
  }
}, 80);
