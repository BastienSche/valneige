// Plus aucun défilement : ce qui dépasse est coupé en pages. Flèches, glissement du doigt ou molette.
import { sfx } from '../audio.js';

const vis = (e) => e.offsetHeight > 0;

export class Pager {
  constructor(sheet) {
    this.sheet = sheet;
    this.page = 0;
    this.pages = [];
    this.obs = new MutationObserver(() => this.update());
    this.nav = document.createElement('div');
    this.nav.className = 'pager';
    this.nav.innerHTML = '<button class="pup" aria-label="Page précédente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg></button><b class="num"></b><button class="pdn" aria-label="Page suivante"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>';
    this.nav.querySelector('.pup').addEventListener('click', () => this.turn(-1));
    this.nav.querySelector('.pdn').addEventListener('click', () => this.turn(1));
  }

  /** nouveau contenu : surveille la liste et les gestes */
  attach(page = 0) {
    this.obs.disconnect();
    this.page = page || 0;
    const b = (this.body = this.sheet.querySelector('.body'));
    if (!b) return;
    this.sheet.append(this.nav);
    this.obs.observe(b, { childList: true });
    if (!b.dataset.pg) {
      b.dataset.pg = 1;
      let s = null, done = 0, wheel = 0;
      b.addEventListener('pointerdown', (e) => { s = { x: e.clientX, y: e.clientY, id: e.pointerId }; }, { passive: true });
      b.addEventListener('pointermove', (e) => {
        if (!s || e.pointerId !== s.id || this.pages.length < 2) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        if (Math.abs(dy) > 34 && Math.abs(dy) > Math.abs(dx)) { done = Date.now(); s = null; this.turn(dy < 0 ? 1 : -1); } else if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy)) { done = Date.now(); s = null; this.turn(dx < 0 ? 1 : -1); }
      }, { passive: true });
      for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { s = null; }, { passive: true });
      // un glissement n'appuie sur rien
      b.addEventListener('click', (e) => { if (Date.now() - done < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
      b.addEventListener('wheel', (e) => { if (this.pages.length < 2 || Date.now() - wheel < 260 || Math.abs(e.deltaY) < 4) return; wheel = Date.now(); this.turn(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    }
    this.update();
  }

  _root() {
    const fix = this.body.querySelector(':scope > .pgroot');
    if (fix) return fix;
    let r = this.body.querySelector(':scope > section[data-tab]:not([hidden])') || this.body.querySelector(':scope > .fitw') || this.body;
    for (let k = 0; k < 2; k++) { const c = [...r.children].filter(vis); if (c.length === 1 && c[0].children.length > 2 && c[0].offsetHeight > this.body.clientHeight) r = c[0]; else break; }
    return r;
  }

  /** recoupe en pages */
  update() {
    const b = this.body;
    if (!b || !b.isConnected || !b.clientHeight || b.matches('.tree-body')) { this.sheet.classList.remove('paged'); this.pages = []; this._nav(); return; }
    const root = this._root();
    for (const e of b.querySelectorAll('.pgoff')) e.classList.remove('pgoff');
    for (const e of b.querySelectorAll('[data-pgz]')) { e.style.zoom = ''; delete e.dataset.pgz; }
    this.sheet.classList.remove('paged');
    this.pages = [];
    // volet fixe à côté des pages : réduit s'il est trop haut
    const side = b.querySelector(':scope > .pgside');
    if (side) { const c = getComputedStyle(b), room = b.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom); if (side.offsetHeight > room) { side.style.zoom = Math.max(0.6, (room / side.offsetHeight) * 0.98).toFixed(3); side.dataset.pgz = 1; } }
    if (b.scrollHeight <= b.clientHeight + 2) { this._nav(); return; }
    if (root !== b) root.style.zoom = '';
    this.sheet.classList.add('paged');
    const cs = getComputedStyle(b), avail = b.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 4;
    // rangées d'éléments côte à côte
    const rows = [];
    for (const e of [...root.children].filter(vis)) {
      const t = e.offsetTop, last = rows[rows.length - 1];
      if (last && t < last.bot - 6) { last.list.push(e); last.bot = Math.max(last.bot, t + e.offsetHeight); } else rows.push({ top: t, bot: t + e.offsetHeight, list: [e], head: e.matches('.sec, p.desc, .faux, .cmb-sum') });
    }
    let cur = null;
    rows.forEach((r) => {
      // une page n'est jamais faite de titres seuls : ils gardent au moins une rangée avec eux
      // une rangée qui dépasse à peine entre quand même : la page est un peu réduite plutôt qu'à moitié vide
      if (cur && r.bot - cur.top > avail * 1.09 && cur.rows.some((x) => !x.head)) {
        let k = cur.rows.length;
        while (k > 1 && cur.rows[k - 1].head) k--;
        const heads = cur.rows.splice(k);
        cur = heads.length ? { top: heads[0].top, rows: heads } : null;
        if (cur) this.pages.push(cur);
      }
      if (!cur) { cur = { top: r.top, rows: [] }; this.pages.push(cur); }
      cur.rows.push(r);
    });
    // un simple mot de la fin ne mérite pas sa page
    const end = this.pages[this.pages.length - 1];
    if (this.pages.length > 1 && end.rows.every((r) => r.head)) { this.pages.pop(); this.pages[this.pages.length - 1].rows.push(...end.rows); }
    const tall = this.pages.map((p) => p.rows[p.rows.length - 1].bot - p.top);
    this.pages = this.pages.map((p) => p.rows.flatMap((r) => r.list));
    // une page plus haute que l'écran est réduite (première estimation, ajustée à l'affichage)
    this.pages.forEach((p, k) => { if (tall[k] > avail + 1) for (const e of p) { e.style.zoom = Math.max(0.55, (avail / tall[k]) * 0.98).toFixed(3); e.dataset.pgz = 1; } });
    this.go(this.page);
  }

  /** la page affichée tient entièrement : sinon on la réduit encore, mesure à l'appui */
  _fit() {
    const b = this.body, p = this.pages[this.page];
    if (!b || !p?.length) return;
    for (let k = 0; k < 4 && b.scrollHeight > b.clientHeight + 1; k++) {
      const f = b.clientHeight / b.scrollHeight;
      for (const e of p) { e.style.zoom = Math.max(0.55, (+e.style.zoom || 1) * f * 0.99).toFixed(3); e.dataset.pgz = 1; }
    }
  }

  go(n) {
    this.page = Math.max(0, Math.min(this.pages.length - 1, n || 0));
    this.pages.forEach((p, k) => { for (const e of p) e.classList.toggle('pgoff', k !== this.page); });
    this._nav();
    this._fit();
  }
  turn(d) {
    const was = this.page;
    this.go(this.page + d);
    if (this.page !== was) { sfx('click'); const b = this.body; b.classList.remove('pgin', 'pgin2'); void b.offsetWidth; b.classList.add(d > 0 ? 'pgin' : 'pgin2'); }
  }
  /** va à la page d'un élément */
  show(el) { const k = this.pages.findIndex((p) => p.includes(el) || p.some((e) => e.contains(el))); if (k >= 0) this.go(k); }
  _nav() {
    const n = this.pages.length;
    this.nav.hidden = n < 2;
    this.nav.querySelector('b').textContent = `${this.page + 1}/${n}`;
    this.nav.querySelector('.pup').disabled = this.page <= 0;
    this.nav.querySelector('.pdn').disabled = this.page >= n - 1;
  }
}

/** rangée horizontale trop longue : on ne montre que ce qui tient, avec deux flèches */
export function rowPager(box) {
  const list = [...box.children];
  if (!list.length || !box.clientWidth) return;
  if (box.scrollWidth <= box.clientWidth + 2) return;
  const mk = (t, l) => { const b = document.createElement('button'); b.className = 'rnav'; b.textContent = t; b.setAttribute('aria-label', l); return b; };
  const prev = mk('‹', 'Précédents'), next = mk('›', 'Suivants');
  box.prepend(prev);
  box.append(next);
  const room = box.clientWidth - prev.offsetWidth - next.offsetWidth - 20, pages = [[]];
  let w = 0;
  for (const e of list) { const k = e.offsetWidth + 8; if (w + k > room && pages[pages.length - 1].length) { pages.push([]); w = 0; } pages[pages.length - 1].push(e); w += k; }
  let p = 0;
  const show = () => { pages.forEach((l, k) => l.forEach((e) => { e.style.display = k === p ? '' : 'none'; })); prev.disabled = p <= 0; next.disabled = p >= pages.length - 1; };
  prev.addEventListener('click', (e) => { e.stopPropagation(); if (p > 0) { p--; sfx('click'); show(); } });
  next.addEventListener('click', (e) => { e.stopPropagation(); if (p < pages.length - 1) { p++; sfx('click'); show(); } });
  show();
}
