// Pont iPhone (Capacitor ou Expo) : vibrations, sauvegarde durable, cycle de vie. Sans effet (ou équivalent web) dans un navigateur.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';

export const native = Capacitor.isNativePlatform();
/** données posées par l'application Expo (expo-app/App.js) : { saves, transfer } */
const host = window.__expo || null;
export const expo = !!host && !!window.ReactNativeWebView;
export const post = (t, o) => { if (!expo) return; try { window.ReactNativeWebView.postMessage(JSON.stringify({ t, ...o })); } catch { /* application fermée */ } };
const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const standalone = native || expo || navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches;
/** téléphone ou tablette : rendu allégé */
export const mobile = window.matchMedia('(pointer: coarse)').matches || isIOS || (import.meta.env.DEV && location.search.includes('mobile'));
export const canVibrate = native || expo || (navigator.maxTouchPoints > 0 && 'vibrate' in navigator);

// ───────── vibrations (branchées sur les bruitages) ─────────
const FEEL = {
  click: 'light', coin2: 'light', tick: 'light', jump: 'light', gate: 'medium', boost: 'medium', land: 'medium',
  go: 'heavy', hit: 'heavy', quake: 'heavy', roar: 'heavy', crash: 'error', error: 'warning', build: 'success', level: 'success', win: 'success',
};
const IMPACT = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy };
const NOTIF = { success: NotificationType.Success, warning: NotificationType.Warning, error: NotificationType.Error };
const PULSE = { light: 8, medium: 16, heavy: 30, success: [14, 50, 22], warning: [20, 60, 20], error: [40, 50, 40] };
let hapticsOn = true;
let lastBuzz = 0;

export function setHaptics(on) { hapticsOn = on; }

export function haptic(name) {
  const k = FEEL[name];
  if (!hapticsOn || !k) return;
  const now = performance.now();
  if (now - lastBuzz < 45) return;
  lastBuzz = now;
  if (native) {
    const p = IMPACT[k] ? Haptics.impact({ style: IMPACT[k] }) : Haptics.notification({ type: NOTIF[k] });
    p.catch(() => {});
  } else if (expo) post('haptic', { k });
  else if (canVibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(PULSE[k]);
}

// ───────── sauvegarde ─────────
// iOS peut vider le localStorage d'une app : on garde un double dans les préférences natives.
const stamp = (json) => { try { return JSON.parse(json).savedAt || 0; } catch { return -1; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** À appeler avant de créer la partie : récupère le double natif s'il est plus récent. */
export async function restoreSave(key) {
  if (expo) {
    const v = host.saves?.[key];
    try { if (v && stamp(v) > stamp(localStorage.getItem(key))) localStorage.setItem(key, v); } catch { /* stockage indisponible */ }
    return;
  }
  if (!native) return;
  try {
    const r = await Promise.race([Preferences.get({ key }), wait(1500)]);
    if (r?.value && stamp(r.value) > stamp(localStorage.getItem(key))) localStorage.setItem(key, r.value);
  } catch { /* on garde la sauvegarde locale */ }
}

export function storeSave(key, json) {
  try { localStorage.setItem(key, json); } catch { /* stockage indisponible */ }
  if (expo) post('set', { key, json });
  if (native) Preferences.set({ key, value: json }).catch(() => {});
}

export async function clearSave(key) {
  try { localStorage.removeItem(key); } catch { /* rien */ }
  if (expo) post('del', { key });
  if (native) await Promise.race([Preferences.remove({ key }).catch(() => {}), wait(1500)]);
}

// ───────── cycle de vie ─────────
/** leave : l'app passe derrière (appel, accueil, verrouillage) · back : elle revient (ms d'absence). */
export function onLifecycle({ leave, back }) {
  let since = 0;
  const out = () => { if (!since) { since = Date.now(); leave(); } };
  const inn = () => { if (since) { const ms = Date.now() - since; since = 0; back(ms); } };
  document.addEventListener('visibilitychange', () => (document.hidden ? out() : inn()));
  window.addEventListener('pagehide', out);
  window.addEventListener('pageshow', inn);
  if (expo) host.onState = (s) => (s === 'active' ? inn() : s === 'background' && out());
  if (native) {
    App.addListener('pause', out);
    App.addListener('resume', inn);
  }
}

export function hideSplash() {
  if (native) SplashScreen.hide().catch(() => {});
}

/** le jeu s'affiche : l'application Expo peut retirer son écran de chargement */
export function started() {
  if (!expo) return;
  let done = false;
  const go = () => { if (!done) { done = true; post('ready'); } };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 300);
}

/** relance le jeu ; dans Expo la page n'a pas d'adresse, c'est l'application qui la recharge */
export function reload(clean = false) {
  if (expo) post('reload');
  else if (clean) location.replace(location.pathname);
  else location.reload();
}

/** partie déposée par le Mac, proposée par l'application Expo (ou null) */
export const hostTransfer = () => (expo && host.transfer) || null;
export const transferSeen = () => { if (expo) { post('seen', { code: host.transfer }); host.transfer = null; } };

/** bouton retour d'Android : fn rend vrai si elle a fermé quelque chose */
export function onBack(fn) {
  if (expo) { host.onBack = () => { if (!fn()) post('exit'); }; return; }
  if (!mobile || isIOS || native) return;
  // navigateur ou icône d'accueil : le geste retour ferme d'abord les panneaux au lieu de quitter le jeu
  const arm = () => history.pushState({ valneige: 1 }, '');
  arm();
  window.addEventListener('popstate', () => { if (fn()) arm(); else history.back(); });
}

// ───────── plein écran (navigateurs Android) ─────────
export const canFull = mobile && !isIOS && !standalone && !!document.documentElement.requestFullscreen;
export const inFull = () => !!document.fullscreenElement;
export async function goFull() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch { /* refusé par le navigateur */ }
}
export async function leaveFull() { try { await document.exitFullscreen(); } catch { /* déjà sorti */ } }
/** téléphone modeste : on démarre en qualité légère (Chrome indique la mémoire, pas Safari) */
export const weak = mobile && ((navigator.deviceMemory || 8) <= 3 || (!isIOS && (navigator.hardwareConcurrency || 8) <= 4));

/** Hors ligne pour la version installée depuis Safari (https uniquement). */
export function registerOffline() {
  if (native || expo || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

/** Taille réelle de la page, lue sur la scène 3D : WebKit garde parfois des innerWidth/innerHeight d'avant la rotation. */
export const view = { w: window.innerWidth || 1, h: window.innerHeight || 1 };
export function measure() {
  const c = document.getElementById('scene');
  view.w = c?.clientWidth || window.innerWidth || 1;
  view.h = c?.clientHeight || window.innerHeight || 1;
  return view;
}

/** Clavier iOS : --kb = hauteur recouverte, pour remonter les panneaux du bas. */
export function watchKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const upd = () => {
    const a = document.activeElement;
    const typing = a && a.tagName === 'INPUT';
    const kb = typing ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    document.documentElement.style.setProperty('--kb', (kb > 80 ? Math.round(kb) : 0) + 'px');
  };
  vv.addEventListener('resize', upd);
  vv.addEventListener('scroll', upd);
  document.addEventListener('focusout', () => setTimeout(() => { upd(); if (document.activeElement?.tagName !== 'INPUT') window.scrollTo(0, 0); }, 60));
}
