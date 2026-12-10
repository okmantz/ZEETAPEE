// Zeetapee — THE WORLD MAP (layer 1).
//
// The original landscape, painted: 26 permanent territories laid out as the three rows of a keyboard.
// This view is a pan / pinch-zoom canvas made of DOM layers (fast on phones, crisp at any size):
//     painted map  →  route lines (SVG)  →  territory medallions, structures, beasts, heroes  →  mist & vignette
// The public API matches the old 3D board (setState / highlight / focus / fx / pause / resume / destroy),
// so the rest of the app does not care how the world is drawn.

import { KEYS, POS, START, GOAL, neighbors, TERRAIN, STRUCTS, CREATURES, RACES } from './data.js';
import { WORLD, MAPS, BETWEEN, SITE_KINDS, linkKind, heroArt, territoryThumb, CREATURE_ART, betweenId } from './world.js';
import { passKnown, isCastle } from './engine.js';

const assetUrl = (f) => new URL('assets/' + f, document.baseURI).href;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const POI_ICON = { village: '🏘️', camp: '⛺', cave: '🕳️', ruin: '🗿', stronghold: '🏯' };
const TERRAIN_BADGE = { water: '🌊', meadow: '🌾', forest: '🌲', mountain: '⛰️', swamp: '🪷', desert: '🏜️', tundra: '❄️' };
const FX_COLOR = { combat: '#ff5d3b', spawn: '#b388ff', build: '#ffd88a', spell: '#4cc9f0', win: '#ffd23f', gather: '#7bd88f', move: '#ffffff', fall: '#999999', found: '#7ff7e0' };

export class WorldMap {
  constructor(host, { onPick, onBetween, style } = {}) {
    this.host = host; this.onPick = onPick || (() => {}); this.onBetween = onBetween || (() => {});
    this.styleId = MAPS[style] ? style : 'continent';
    this.map = MAPS[this.styleId];
    this.v = { x: 0, y: 0, s: 0.6 };
    this.hl = { sel: null, moves: [], foes: [] };
    this.nodes = {}; this.pawns = {}; this.sig = {}; this.betweenEls = {};
    this.frontier = false; this.paused = false; this.st = null; this.me = null;
    this._build();
    this._bindInput();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize(true);
    this.fitInitial();
  }

  /* ---------------------------------------------------------------- DOM */
  _build() {
    const m = this.map;
    this.host.classList.add('wm');
    this.host.innerHTML = `
      <div class="wm-pan" style="width:${m.w}px;height:${m.h}px">
        <img class="wm-img" alt="" draggable="false" src="${assetUrl(m.img)}">
        <div class="wm-motes">${Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;top:${(i * 53) % 100}%;animation-delay:${-(i * 1.7) % 14}s;animation-duration:${9 + (i % 7) * 2}s"></i>`).join('')}</div>
        <svg class="wm-svg" viewBox="0 0 ${m.w} ${m.h}" width="${m.w}" height="${m.h}"><g class="links"></g><g class="passes"></g></svg>
        <div class="wm-layer wm-between"></div>
        <div class="wm-layer wm-nodes"></div>
        <div class="wm-layer wm-pawns"></div>
        <div class="wm-layer wm-fxl"></div>
      </div>
      <div class="wm-vig"></div>
      <div class="wm-tools">
        <button data-t="in" aria-label="Zoom in">＋</button><button data-t="out" aria-label="Zoom out">－</button>
        <button data-t="me" aria-label="Centre on my hero" class="gold">⌖</button>
        <button data-t="frontier" aria-label="Show the borderlands between territories" class="fr-btn">✦</button>
        <button data-t="style" aria-label="Switch map style">🗺️</button>
      </div>`;
    this.pan = this.host.querySelector('.wm-pan'); this.img = this.host.querySelector('.wm-img');
    this.layerNodes = this.host.querySelector('.wm-nodes'); this.layerPawns = this.host.querySelector('.wm-pawns');
    this.layerFx = this.host.querySelector('.wm-fxl'); this.layerBetween = this.host.querySelector('.wm-between');
    this.gLinks = this.host.querySelector('.links'); this.gPasses = this.host.querySelector('.passes');
    this._nodes(); this._betweenNodes();
    this.host.querySelector('.wm-tools').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t;
      if (t === 'in') this.zoomBy(1.35); else if (t === 'out') this.zoomBy(1 / 1.35);
      else if (t === 'me') { const p = this.st && this.st.players[this.me]; if (p) this.focus(p.pos); }
      else if (t === 'frontier') this.setFrontier(!this.frontier);
      else if (t === 'style') this.setStyle(this.styleId === 'continent' ? 'celestial' : 'continent');
    });
  }

  _nodes() {
    this.layerNodes.innerHTML = '';
    const m = this.map;
    for (const k of KEYS) {
      const [fx, fy] = m.pos[k]; const W = WORLD[k];
      const n = document.createElement('div');
      n.className = `wm-node t-${W.terrain}${k === START ? ' is-start' : ''}${k === GOAL ? ' is-goal' : ''}`;
      n.dataset.k = k; n.style.left = (fx * m.w) + 'px'; n.style.top = (fy * m.h) + 'px';
      n.innerHTML = `<span class="lab">${esc(W.name)}</span><span class="sts"></span>
        <span class="ring"></span><button class="disc" aria-label="${esc(W.name)} (${k})"><b>${k}</b></button>
        <span class="mons"></span><span class="side"></span>`;
      this.layerNodes.appendChild(n); this.nodes[k] = n;
    }
  }

  _betweenNodes() {
    this.layerBetween.innerHTML = ''; this.betweenEls = {};
    const m = this.map;
    for (const s of BETWEEN) {
      const [ax, ay] = m.pos[s.a], [bx, by] = m.pos[s.b];
      const el = document.createElement('div'); el.className = 'wm-bt'; el.dataset.b = s.id;
      el.style.left = (((ax + bx) / 2) * m.w) + 'px'; el.style.top = (((ay + by) / 2) * m.h) + 'px';
      el.innerHTML = `<button class="gem" aria-label="The borderland between ${s.a} and ${s.b}"><i></i></button><span class="sites"></span>`;
      this.layerBetween.appendChild(el); this.betweenEls[s.id] = el;
    }
  }

  setStyle(id, silent) {
    if (!MAPS[id] || id === this.styleId) return;
    this.styleId = id; this.map = MAPS[id];
    try { localStorage.setItem('zp:map', id); } catch { /* ignore */ }
    const cur = this.centerKey();
    this.pan.style.width = this.map.w + 'px'; this.pan.style.height = this.map.h + 'px';
    this.host.querySelector('.wm-svg').setAttribute('viewBox', `0 0 ${this.map.w} ${this.map.h}`);
    this.host.querySelector('.wm-svg').setAttribute('width', this.map.w); this.host.querySelector('.wm-svg').setAttribute('height', this.map.h);
    this.hiLoaded = false;
    this.img.src = assetUrl(this.map.img);
    this._nodes(); this._betweenNodes(); this.sig = {}; this.pawns = {}; this.layerPawns.innerHTML = '';
    this.resize(true);
    if (this.st) this.setState(this.st, this.me);
    this.highlight(this.hl);
    this.focus(cur || START, null, true);
    if (!silent && this.onStyle) this.onStyle(id);
  }

  setFrontier(on) {
    this.frontier = !!on; this.host.classList.toggle('fr', this.frontier);
    const b = this.host.querySelector('.fr-btn'); if (b) b.classList.toggle('on', this.frontier);
    if (this.onFrontier) this.onFrontier(this.frontier);
  }

  /* ---------------------------------------------------------------- camera */
  pos(k) { const [fx, fy] = this.map.pos[k]; return { x: fx * this.map.w, y: fy * this.map.h }; }
  resize(force) {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.W = w; this.H = h;
    this.minS = Math.min(w / this.map.w, h / this.map.h) * 0.98;
    this.maxS = 2.4;
    this.v.s = clamp(this.v.s, this.minS, this.maxS);
    this._clamp(); this._apply(force);
  }
  fitInitial() {
    const spacing = this.map.w * 0.093;
    const s = clamp(this.W / (spacing * 4.2), this.minS, 1.35);
    this.v.s = s;
    this.focus(START, null, true);
  }
  _clamp() {
    const { s } = this.v; const mw = this.map.w * s, mh = this.map.h * s; const mx = this.W * 0.06, my = this.H * 0.06;
    this.v.x = mw <= this.W ? (this.W - mw) / 2 : clamp(this.v.x, this.W - mw - mx, mx);
    this.v.y = mh <= this.H ? (this.H - mh) / 2 : clamp(this.v.y, this.H - mh - my, my);
  }
  _apply() {
    const { x, y, s } = this.v;
    this.pan.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
    this.host.style.setProperty('--f', Math.max(1, 40 / (62 * s)).toFixed(3));
    this.host.style.setProperty('--inv', (1 / s).toFixed(3));
    this.host.classList.toggle('lbl', s >= 0.5); this.host.classList.toggle('zoomed', s >= 1.05);
    if (s > 1.05 && !this.hiLoaded && this.map.hi) { this.hiLoaded = true; const im = new Image(); const id = this.styleId; im.onload = () => { if (this.styleId === id) this.img.src = im.src; }; im.src = assetUrl(this.map.hi); }
  }
  centerKey() {
    const cx = (this.W / 2 - this.v.x) / this.v.s, cy = (this.H / 2 - this.v.y) / this.v.s; let best = null, bd = 1e9;
    for (const k of KEYS) { const p = this.pos(k); const d = Math.hypot(p.x - cx, p.y - cy); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  zoomBy(f, cx = this.W / 2, cy = this.H / 2) {
    const s0 = this.v.s, s1 = clamp(s0 * f, this.minS, this.maxS); if (s1 === s0) return;
    this.v.x = cx - ((cx - this.v.x) / s0) * s1; this.v.y = cy - ((cy - this.v.y) / s0) * s1; this.v.s = s1; this._clamp(); this._apply();
  }
  focus(key, _legacy, instant) {
    const p = this.pos(key); if (!this.W) return;
    let s = this.v.s; const target = { s: s < 0.45 ? Math.min(this.maxS, Math.max(this.minS, this.W / (this.map.w * 0.093 * 4.2))) : s };
    target.x = this.W / 2 - p.x * target.s; target.y = this.H * 0.42 - p.y * target.s;
    const keep = { ...this.v }; this.v = { ...target }; this._clamp(); const end = { ...this.v }; this.v = keep;
    if (instant || this.paused) { this.v = end; this._apply(); return; }
    this._tween = { from: { ...this.v }, to: end, t: 0 };
    if (!this._raf) this._raf = requestAnimationFrame((t) => this._tick(t));
  }
  focusBoard() { this.v.s = this.minS; this._clamp(); this._apply(); }
  _tick(now) {
    this._raf = null; const tw = this._tween; if (!tw) return;
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000); this._last = now; tw.t = Math.min(1, tw.t + dt * 2.4);
    const e = 1 - Math.pow(1 - tw.t, 3);
    this.v.x = tw.from.x + (tw.to.x - tw.from.x) * e; this.v.y = tw.from.y + (tw.to.y - tw.from.y) * e; this.v.s = tw.from.s + (tw.to.s - tw.from.s) * e; this._apply();
    if (tw.t < 1) this._raf = requestAnimationFrame((t) => this._tick(t)); else { this._tween = null; this._last = 0; }
  }

  /* ---------------------------------------------------------------- input */
  _bindInput() {
    const h = this.host; const ptrs = new Map(); let g = null;
    h.style.touchAction = 'none';
    const down = (e) => {
      if (e.target.closest('.wm-tools')) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._tween = null;
      if (ptrs.size === 1) g = { sx: e.clientX, sy: e.clientY, vx: this.v.x, vy: this.v.y, t: performance.now(), moved: false, tap: e.target };
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; g = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), s: this.v.s, vx: this.v.x, vy: this.v.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, moved: true }; }
    };
    const move = (e) => {
      if (!ptrs.has(e.pointerId) || !g) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const r = h.getBoundingClientRect();
      if (g.pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const f = d / g.d; const s1 = clamp(g.s * f, this.minS, this.maxS);
        const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top; const gx = g.cx - r.left, gy = g.cy - r.top;
        this.v.x = cx - ((gx - g.vx) / g.s) * s1; this.v.y = cy - ((gy - g.vy) / g.s) * s1; this.v.s = s1; this._clamp(); this._apply(); return;
      }
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 7) g.moved = true;
      if (g.moved) { this.v.x = g.vx + dx; this.v.y = g.vy + dy; this._clamp(); this._apply(); }
    };
    const up = (e) => {
      const had = ptrs.delete(e.pointerId); if (!had || !g) return;
      if (!g.pinch && !g.moved && performance.now() - g.t < 600) this._tap(e);
      if (ptrs.size === 0) g = null; else if (ptrs.size === 1) { const [p] = [...ptrs.values()]; g = { sx: p.x, sy: p.y, vx: this.v.x, vy: this.v.y, t: 0, moved: true }; }
    };
    h.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    h.addEventListener('wheel', (e) => { e.preventDefault(); const r = h.getBoundingClientRect(); this._tween = null; this.zoomBy(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    h.addEventListener('dblclick', (e) => { const r = h.getBoundingClientRect(); this.zoomBy(1.6, e.clientX - r.left, e.clientY - r.top); });
    this._unbind = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }
  _tap(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return;
    const bt = el.closest('.wm-bt'); if (bt && this.host.contains(bt) && (this.frontier || bt.classList.contains('has'))) { this.onBetween(bt.dataset.b); return; }
    const pw = el.closest('.wm-pawn'); if (pw && pw.dataset.k) { this.onPick(pw.dataset.k); return; }
    const n = el.closest('.wm-node'); if (n && this.host.contains(n)) this.onPick(n.dataset.k);
  }

  /* ---------------------------------------------------------------- state → DOM */
  setState(st, myId) {
    this.st = st; this.me = myId;
    const crown = st.crown && st.crown.uid;
    for (const k of KEYS) {
      const r = st.regions[k]; const n = this.nodes[k]; if (!n) continue;
      const own = ownerOf(st, k);
      const sig = JSON.stringify([r.t, r.st.map((s) => s.k + s.by), r.mon.map((m) => m.k), own && own.color, (r.po || []).map((x) => x.k + (x.f || '') + ((x.g || []).length)), (r.fx || []).length, r.env ? 1 : 0, (r.wip || []).length]);
      if (this.sig[k] === sig) continue; this.sig[k] = sig;
      n.classList.toggle('owned', !!own); if (own) n.style.setProperty('--oc', own.color); else n.style.removeProperty('--oc');
      n.classList.toggle('hot', r.mon.some((m) => !m.by));
      n.classList.toggle('reshaped', r.t !== WORLD[k].terrain);
      // structures
      const sts = n.querySelector('.sts');
      sts.innerHTML = r.st.slice(0, 4).map((s) => {
        const def = st.bestiary[s.k] && st.bestiary[s.k].custom ? st.bestiary[s.k] : STRUCTS[s.k] || st.bestiary[s.k] || { e: '🏗️', n: '?' }; const o = st.players[s.by];
        const big = isCastle(st, s.k);
        return `<i class="st${big ? ' big' : ''}" style="--pc:${o ? o.color : '#cfd4ff'}" title="${esc(def.n || '')}">${def.e || '🏗️'}</i>`;
      }).join('') + ((r.wip || []).length ? '<i class="st wip">🏗️</i>' : '') + ((r.fx || []).filter((f) => f.hp > 0).length ? '<i class="st fx">✨</i>' : '');
      // beasts
      const mons = n.querySelector('.mons'); const ms = r.mon.slice(0, 2);
      mons.innerHTML = ms.map((m) => {
        const def = CREATURES[m.k] || st.bestiary[m.k] || { e: '👾', n: '?' }; const art = CREATURE_ART[m.k]; const wild = !m.by;
        return `<i class="mon${wild ? ' wild' : ''}" title="${esc(def.n || '')}">${art && !def.custom ? `<img alt="" src="${assetUrl(art)}">` : `<b>${def.e || '👾'}</b>`}</i>`;
      }).join('') + (r.mon.length > 2 ? `<small>+${r.mon.length - 2}</small>` : '');
      // side icons: places of interest + reshaped terrain badge
      const side = n.querySelector('.side');
      const poi = (r.po || []).filter((x) => !(x.k === 'camp' && !(x.g || []).length) && !(x.k === 'stronghold' && r.st.some((q) => q.k === 'castle'))).slice(0, 2);
      side.innerHTML = poi.map((x) => `<i>${POI_ICON[x.k] || '❔'}</i>`).join('') + (r.t !== WORLD[k].terrain ? `<i class="rs" title="Reshaped by magic">${TERRAIN_BADGE[r.t] || '✨'}</i>` : '');
    }
    this._syncBetween(st); this._syncPasses(st, myId); this._syncPawns(st, myId, crown);
  }

  _syncBetween(st) {
    const sig = JSON.stringify(st.between || {}); if (this._bsig === sig) return; this._bsig = sig;
    for (const s of BETWEEN) {
      const el = this.betweenEls[s.id]; if (!el) continue; const sites = (st.between && st.between[s.id]) || [];
      el.classList.toggle('has', sites.length > 0);
      el.querySelector('.sites').innerHTML = sites.map((x) => { const o = st.players[x.by]; return `<i class="site k-${x.k}" style="--pc:${o ? o.color : '#9ef'}" title="${esc(x.n)}">${x.e || (SITE_KINDS[x.k] || {}).e || '✦'}</i>`; }).join('');
    }
  }

  _syncPasses(st, myId) {
    const me = st.players[myId]; const sig = JSON.stringify((st.passes || []).map((p) => me && passKnown(st, me, p) ? p.a + p.b + (p.open ? 'o' : '') : ''));
    if (this._psig === sig && this._pstyle === this.styleId) return; this._psig = sig; this._pstyle = this.styleId;
    let out = '';
    for (const p of st.passes || []) {
      if (!me || !passKnown(st, me, p)) continue;
      const a = this.pos(p.a), b = this.pos(p.b); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.hypot(a.x - b.x, a.y - b.y) * 0.28;
      out += `<path d="M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}" class="pass${p.open ? ' open' : ''}"/>`;
    }
    this.gPasses.innerHTML = out;
  }

  _syncPawns(st, myId, crownId) {
    const at = {};
    for (const p of Object.values(st.players)) (at[p.pos] ||= []).push(p);
    for (const id of Object.keys(this.pawns)) if (!st.players[id]) { this.pawns[id].el.remove(); delete this.pawns[id]; }
    for (const p of Object.values(st.players)) {
      let pw = this.pawns[p.id];
      const R = RACES[p.race] || RACES.human;
      if (!pw) {
        const el = document.createElement('div'); el.className = 'wm-pawn';
        el.innerHTML = `<i class="crown">👑</i><span class="pic"></span><em></em>`;
        this.layerPawns.appendChild(el); pw = this.pawns[p.id] = { el, pos: null };
      }
      const el = pw.el; el.dataset.k = p.pos; el.classList.toggle('me', p.id === myId); el.classList.toggle('bot', !!p.bot);
      el.style.setProperty('--pc', p.color); el.querySelector('.pic').style.backgroundImage = `url(${assetUrl(R.img || heroArt(p.race))})`;
      el.querySelector('em').textContent = p.name; el.querySelector('.crown').style.display = crownId === p.id ? '' : 'none';
      const g = at[p.pos]; const idx = g.indexOf(p), n = g.length; const base = this.pos(p.pos);
      const spread = Math.min(n, 4); const dx = (idx - (spread - 1) / 2) * 48;
      const x = base.x + dx, y = base.y + 52;
      if (pw.pos && pw.pos !== p.pos) { el.classList.add('hop'); setTimeout(() => el.classList.remove('hop'), 900); }
      pw.pos = p.pos; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.zIndex = p.id === myId ? 5 : 3;
    }
  }

  /* ---------------------------------------------------------------- interaction state */
  highlight({ sel = null, moves = [], foes = [] } = {}) {
    this.hl = { sel, moves, foes };
    for (const k of KEYS) {
      const n = this.nodes[k]; if (!n) continue;
      n.classList.toggle('sel', k === sel); n.classList.toggle('mv', moves.includes(k)); n.classList.toggle('foe', foes.includes(k));
    }
    // route lines from my territory to the places I can go
    const me = this.st && this.st.players[this.me]; let out = '';
    if (me) {
      const a = this.pos(me.pos);
      for (const k of moves) { const b = this.pos(k); out += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="lk ${linkKind(me.pos, k)}${k === sel ? ' sel' : ''}"/>`; }
      if (sel && sel !== me.pos && !moves.includes(sel)) { const b = this.pos(sel); out += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="lk far sel"/>`; }
    }
    this.gLinks.innerHTML = out;
  }

  fx(key, kind) {
    if (!this.nodes[key]) return; const p = this.pos(key); const c = FX_COLOR[kind] || '#fff';
    const el = document.createElement('div'); el.className = 'wm-fx k-' + kind; el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; el.style.setProperty('--fc', c);
    const sparks = kind === 'win' ? 14 : kind === 'combat' ? 10 : 7;
    el.innerHTML = '<u></u><u></u>' + Array.from({ length: sparks }, (_, i) => `<s style="--a:${(i / sparks) * 360}deg;--d:${30 + (i % 3) * 14}px"></s>`).join('');
    this.layerFx.appendChild(el); setTimeout(() => el.remove(), 1500);
    if (kind === 'combat') { this.host.classList.add('shake'); setTimeout(() => this.host.classList.remove('shake'), 380); }
  }

  pause() { this.paused = true; }
  resume() { this.paused = false; this.resize(true); }
  destroy() {
    if (this._raf) cancelAnimationFrame(this._raf); this.ro.disconnect(); if (this._unbind) this._unbind(); this.host.classList.remove('wm', 'fr', 'lbl', 'zoomed'); this.host.innerHTML = '';
  }
}

function ownerOf(st, k) {
  const r = st.regions[k]; const s = r.st.find((q) => isCastle(st, q.k) && q.by) || r.st.find((q) => q.by);
  return s && st.players[s.by] ? st.players[s.by] : null;
}
