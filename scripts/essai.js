// Essai automatique dans la page (jamais livré) : injecté par .github/workflows/telephones.yml dans l'app iPhone et Chrome Android simulés.
(async () => {
  const log = (k, v) => console.info('[essai] ' + k + ' ' + (typeof v === 'string' ? v : JSON.stringify(v ?? '')));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const errs = [];
  addEventListener('error', (e) => errs.push(e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  addEventListener('unhandledrejection', (e) => errs.push('promesse ' + (e.reason?.message || e.reason)));
  const hud = () => document.getElementById('hud');
  // selon le moteur, les mesures sous « zoom » CSS sont déjà converties (STD) ou non
  const STD = () => { const h = hud()?.getBoundingClientRect().width; return !h || Math.abs(h - innerWidth) < 2; };
  const K = (e) => { if (STD()) return 1; let z = 1; for (let n = e; n && n !== document.documentElement; n = n.parentElement) z *= +getComputedStyle(n).zoom || 1; return z; };
  const rect = (e) => { const r = e.getBoundingClientRect(), k = K(e); return { x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k, r: r.right * k, b: r.bottom * k }; };
  const vis = (e) => { if (!e) return false; for (let n = e; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.1) return false; } const r = rect(e); return r.w > 2 && r.h > 2; };
  const nom = (e) => (e?.id ? '#' + e.id : '') + '.' + String(e?.className?.baseVal ?? e?.className ?? '').split(' ').slice(0, 2).join('.') + '«' + (e?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 22) + '»';
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);visibility:hidden';
  document.body.append(probe);
  const ps = getComputedStyle(probe), safe = { t: parseFloat(ps.paddingTop), r: parseFloat(ps.paddingRight), b: parseFloat(ps.paddingBottom), l: parseFloat(ps.paddingLeft) };
  const point = (t, x, y, type, id = 1) => t.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const tap = async (sel, n = 0) => {
    const e = [...document.querySelectorAll(sel)].filter(vis)[n];
    if (!e) { log('ABSENT', sel); return false; }
    const r = rect(e), x = r.x + r.w / 2, y = r.y + r.h / 2, t = document.elementFromPoint(x, y);
    if (!t || !(t === e || e.contains(t) || t.contains(e))) log('COUVERT', nom(e) + ' par ' + nom(t) + ` ${Math.round(x)},${Math.round(y)}`);
    const z = t && (e.contains(t) || t === e) ? t : e;
    point(z, x, y, 'pointerdown'); point(z, x, y, 'pointerup'); z.click();
    await wait(650);
    return true;
  };
  const fps = async (ms) => { let n = 0, on = true; const t0 = performance.now(); const f = () => { n++; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f); await wait(ms); on = false; return +(n / ((performance.now() - t0) / 1000)).toFixed(1); };
  /** rien hors de l'écran, sous l'encoche, coupé ou qui défile */
  const audit = (lab) => {
    const roots = [...document.querySelectorAll('.modal.open .panel, .sheet.open, .top, .bottom, .side, .dtop, .dbot, .ski-top, .ski-res .panel, .fauxbox')].filter(vis), bad = [];
    const top = roots.find((r) => r.matches('.modal.open .panel, .fauxbox, .ski-res .panel'));
    for (const root of top ? [top] : roots) {
      for (const e of root.querySelectorAll('button, b, p, h2, small, span')) {
        if (!vis(e) || !/[\p{L}\p{N}]/u.test(e.textContent) || e.closest('.worlds, .tree')) continue;
        const r = rect(e);
        if (r.r > innerWidth + 1 || r.x < -1 || r.b > innerHeight + 1 || r.y < -1) bad.push('hors ' + nom(e));
        else if (e.matches('button') && (r.r > innerWidth - safe.r + 10 || r.x < safe.l - 10)) bad.push('encoche ' + nom(e));
        const c = getComputedStyle(e);
        if (c.overflowX === 'hidden' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 4) bad.push('coupé ' + nom(e));
      }
      for (const e of [root, ...root.querySelectorAll('*')]) { const c = getComputedStyle(e); if (/auto|scroll/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 20) bad.push('défile ' + nom(e)); }
    }
    log('écran', `${lab} : ${bad.length ? [...new Set(bad)].slice(0, 6).join(' | ') : 'ok'}${document.querySelector('.sheet.paged .pager b') ? ' (page ' + document.querySelector('.pager b').textContent + ')' : ''}`);
  };
  const shot = async (n) => { log('CAPTURE', n); await wait(window.__pause ?? 1500); };

  try {
    for (let i = 0; i < 240 && !(document.getElementById('b-build') && !document.getElementById('loading')); i++) await wait(500);
    log('appareil', { ua: navigator.userAgent.slice(0, 120), w: innerWidth, h: innerHeight, dpr: devicePixelRatio, safe, zoom: +K(hud()).toFixed(3), std: STD(), coeurs: navigator.hardwareConcurrency, mem: navigator.deviceMemory, portrait: matchMedia('(orientation: portrait)').matches });
    await wait(6000);
    if (vis(document.querySelector('.modal.open .ok'))) { audit('bienvenue'); await shot('bienvenue'); await tap('.modal.open .ok'); }
    audit('jeu'); await shot('jeu'); log('fps jeu', await fps(4000));
    // carte : glisser un doigt, pincer
    const cv = document.getElementById('scene'), cx = innerWidth / 2, cy = innerHeight / 2;
    point(cv, cx, cy, 'pointerdown'); for (let i = 1; i <= 8; i++) { point(cv, cx - i * 14, cy, 'pointermove'); await wait(16); } point(cv, cx - 112, cy, 'pointerup'); await wait(400);
    point(cv, cx - 40, cy, 'pointerdown', 1); point(cv, cx + 40, cy, 'pointerdown', 2); for (let i = 1; i <= 8; i++) { point(cv, cx - 40 - i * 9, cy, 'pointermove', 1); point(cv, cx + 40 + i * 9, cy, 'pointermove', 2); await wait(16); } point(cv, cx - 112, cy, 'pointerup', 1); point(cv, cx + 112, cy, 'pointerup', 2); await wait(500);
    await shot('zoom'); await tap('#b-home');
    // tous les écrans
    await tap('#b-build'); audit('construire'); await shot('construire');
    if (document.querySelector('.sheet.paged')) { await tap('.pager .pdn'); audit('construire page 2'); await tap('.pager .pup'); }
    for (let n = 0; n < 4; n++) { await tap('.tabs.four button', n); audit('construire onglet ' + n); } await shot('agrandir'); await tap('.sheet .close');
    await tap('#b-shop'); for (let n = 0; n < 5; n++) { await tap('.shoptabs button', n); audit('boutique ' + n); if (n === 1) await shot('ouvriers'); }
    await tap('.shoptabs button', 0); await tap('.sbtn.eur', 0); audit('commande'); await shot('commande'); await tap('.modal.open .ok2'); await tap('.sheet .close');
    await tap('#b-goals'); for (let n = 0; n < 4; n++) { await tap('.ptabs button', n); audit('objectifs ' + n); } await tap('.sheet .close');
    await tap('#b-stats'); for (let n = 0; n < 3; n++) { await tap('.ptabs button', n); audit('bilan ' + n); } await tap('.sheet .close');
    await tap('#b-set'); const nT = document.querySelectorAll('.ptabs button').length; for (let n = 0; n < nT; n++) { await tap('.ptabs button', n); audit('réglages ' + n); } await tap('.ptabs button', 1); await shot('son'); await tap('.sheet .close');
    await tap('#b-adv'); audit('conseils'); await tap('[data-a=combo]'); audit('combos'); await shot('combos'); await tap('.sheet .close');
    await tap('#b-map'); for (let n = 0; n < 3; n++) { await tap('.ptabs button', n); audit('carte ' + n); } await tap('.ptabs button', 0); await shot('carte'); await tap('.sheet .close');
    await tap('#h-lvl'); audit('compétences'); await shot('competences'); await tap('.sheet .close');
    // ski
    await tap('#b-ski'); audit('choix piste'); await tap('.sheet .body button, .sheet .body .card'); await wait(4500); log('fps ski', await fps(2500)); await shot('ski');
    const pad = document.querySelector('.ski-pad.r'); if (vis(pad)) { const r = rect(pad); point(pad, r.x + r.w / 2, r.b - 40, 'pointerdown', 3); await wait(900); point(pad, r.x + r.w / 2, r.b - 40, 'pointerup', 3); } else log('ABSENT', 'ski-pad'); await wait(700); await tap('.ski-jump'); await wait(700); log('ski', document.getElementById('k-time')?.textContent + ' s, ' + document.getElementById('k-speed')?.textContent + ' km/h, ' + (document.getElementById('k-off')?.textContent || 'sur piste')); await shot('ski2');
    for (let i = 0; i < 80 && !vis(document.querySelector('.ski-res .panel')); i++) await wait(500); audit('bilan ski'); await shot('bilan-ski'); await tap('.ski-res .home2');
    // tracer
    await tap('#b-draw'); await wait(1200); audit('tracer'); await shot('tracer'); if (vis(document.querySelector('.dtop .dx, .dtop button'))) await tap('.dtop button');
    await wait(800); log('fps fin', await fps(4000));
    log('journal', localStorage.getItem('valneige.journal') || 'vide'); log('erreurs', errs.length ? errs : 'aucune'); log('FIN', '');
  } catch (e) { log('PANNE', e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' < ')); log('FIN', ''); }
})();
