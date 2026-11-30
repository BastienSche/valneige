// Pont iPhone : vibrations, sauvegarde durable, cycle de vie. Sans effet (ou équivalent web) dans un navigateur.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';

export const native = Capacitor.isNativePlatform();
const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const standalone = native || navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
export const canVibrate = native || (navigator.maxTouchPoints > 0 && 'vibrate' in navigator);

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
  } else if (canVibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(PULSE[k]);
}

// ───────── sauvegarde ─────────
// iOS peut vider le localStorage d'une app : on garde un double dans les préférences natives.
const stamp = (json) => { try { return JSON.parse(json).savedAt || 0; } catch { return -1; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** À appeler avant de créer la partie : récupère le double natif s'il est plus récent. */
export async function restoreSave(key) {
  if (!native) return;
  try {
    const r = await Promise.race([Preferences.get({ key }), wait(1500)]);
    if (r?.value && stamp(r.value) > stamp(localStorage.getItem(key))) localStorage.setItem(key, r.value);
  } catch { /* on garde la sauvegarde locale */ }
}

export function storeSave(key, json) {
  try { localStorage.setItem(key, json); } catch { /* stockage indisponible */ }
  if (native) Preferences.set({ key, value: json }).catch(() => {});
}

export async function clearSave(key) {
  try { localStorage.removeItem(key); } catch { /* rien */ }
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
  if (native) {
    App.addListener('pause', out);
    App.addListener('resume', inn);
  }
}

export function hideSplash() {
  if (native) SplashScreen.hide().catch(() => {});
}

/** Hors ligne pour la version installée depuis Safari (https uniquement). */
export function registerOffline() {
  if (native || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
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
