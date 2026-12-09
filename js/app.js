// Zeetapee: The Last Key — app shell: lobby, campaigns, HUD, action sheets.
import { createStore } from './store.js';
import * as E from './engine.js';
import * as D from './data.js';
import { World3D } from './world3d.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const aj = (o) => esc(JSON.stringify(o));
const app = $('#app');
let store, world = null, G = null;

/* ---------------- toasts / helpers ---------------- */
function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3300);
}
const me = () => G && G.st && G.st.players[store.uid];
const fmt = (n) => Math.floor(n);
const heroUrl = (f) => new URL('assets/' + f, document.baseURI).href;
const costChips = (cost, p) => Object.entries(cost).map(([k, v]) => `<span class="cost ${p && (p.res[k] || 0) < v ? 'no' : ''}">${v}${D.RES[k].e}</span>`).join('');
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}h ${m}m` : `${m}:${String(r).padStart(2, '0')}`; };
const ownerName = (st, id) => (st.players[id] || {}).name || 'Unclaimed';

/* ---------------- boot & routing ---------------- */
document.addEventListener('click', onActClick);
(async function boot() {
  try { store = await createStore(); }
  catch (e) { console.error(e); app.innerHTML = `<div class="splash"><div class="logo">ZEETAPEE</div><p>Couldn’t connect: ${esc(e.message)}<br><a href="manual.html">Read the manual</a> and play over text meanwhile.</p></div>`; return; }
  window.addEventListener('hashchange', route);
  route();
})();

function route() {
  leaveGame();
  const m = location.hash.match(/^#\/c\/(.+)$/);
  if (m) enterGame(decodeURIComponent(m[1])); else renderHome();
}

/* ---------------- sheets ---------------- */
function closeSheet() { const el = $('.sheet-wrap'); if (el) el.remove(); if (G) { G.sheetId = null; } }
function openSheet(title, html, { tall = false, onMount } = {}) {
  const old = $('.sheet-wrap'); const keepScroll = old && old.querySelector('.sheet-b') ? old.querySelector('.sheet-b').scrollTop : 0; if (old) old.remove();
  const el = document.createElement('div'); el.className = 'sheet-wrap';
  el.innerHTML = `<div class="sheet ${tall ? 'tall' : ''}"><div class="sheet-h"><b>${title}</b><button class="x" data-close>✕</button></div><div class="sheet-b">${html}</div></div>`;
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
  document.body.appendChild(el);
  const b = $('.sheet-b', el); b.scrollTop = keepScroll;
  if (onMount) onMount(b, el);
  return el;
}

/* ================================================================== */
/*                               HOME                                 */
/* ================================================================== */
function renderHome() {
  const online = store.kind === 'online';
  app.innerHTML = `<div class="home" style="--bgimg:url(${heroUrl('hero1.jpg')})"><div class="wrap">
    <div class="brand"><div class="tl">The Last Key</div><h1 class="logo">ZEETAPEE</h1><p>Infinite paths. Only one victor.</p></div>
    <div class="card"><div class="row" style="margin-bottom:10px"><span class="badge ${online ? 'on' : 'loc'}">${online ? '● Online realms' : '◌ Local sandbox'}</span>
      ${online ? '' : '<small class="muted" style="flex:3">Add your Firebase config to play with friends online. Open this page in two tabs to test two players.</small>'}</div>
      <label class="f" style="margin-top:0">Your hero’s name</label><input id="nm" maxlength="16" placeholder="Wanderer" value="${esc(store.name)}">
      <div class="row" style="margin-top:12px"><button class="btn gold" id="bCreate">⚔️ New Campaign</button><button class="btn" id="bJoin">🔑 Join by Code</button></div></div>
    <div class="card"><h3>Your Campaigns</h3><div id="camps" class="list"><small class="muted">Loading…</small></div></div>
    <div class="footer"><a href="manual.html">📖 Manual &amp; Text-Play Rules</a>${online && store.isGuest ? '<a href="#" id="gsign">🔐 Save account (Google)</a>' : ''}</div>
  </div></div>`;
  store.listMine((arr) => {
    const el = $('#camps'); if (!el) return;
    el.innerHTML = arr.length ? arr.map((c) => `<div class="camp" data-cid="${esc(c.cid)}"><div><b>${esc(c.name)}</b><br><small>Code ${esc(c.code || '—')}</small></div><span>▶</span></div>`).join('') : '<small class="muted">No campaigns yet — create one, or join a friend’s with their code.</small>';
    el.querySelectorAll('.camp').forEach((n) => n.onclick = () => { saveName(); location.hash = '#/c/' + encodeURIComponent(n.dataset.cid); });
  });
  const saveName = () => { const v = $('#nm').value.trim(); if (v) store.setName(v); return v; };
  $('#bCreate').onclick = () => { if (!saveName()) { toast('Pick a hero name first', 'bad'); $('#nm').focus(); return; } createDialog(); };
  $('#bJoin').onclick = () => { if (!saveName()) { toast('Pick a hero name first', 'bad'); $('#nm').focus(); return; } joinDialog(); };
  const gs = $('#gsign'); if (gs) gs.onclick = async (e) => { e.preventDefault(); try { await store.signInGoogle(); toast('Account saved ✔', 'good'); renderHome(); } catch (er) { toast(er.message, 'bad'); } };
}

function createDialog() {
  const local = store.kind === 'local';
  openSheet('New Campaign', `
    <label class="f">Realm name</label><input id="cn" maxlength="40" placeholder="The Shattered Keyboard" value="">
    <label class="f">Victory</label>
    <div class="seg" id="winSeg"><button class="on" data-v="race">🏁 Race to P</button><button data-v="sandbox">🌍 Endless sandbox</button></div>
    <div id="corWrap"><label class="f">Coronation (how long the first to reach P must hold it)</label>
      <select id="cor">${D.CORONATIONS.map((c, i) => `<option value="${c.ms}" ${i === 1 ? 'selected' : ''}>${c.label}</option>`).join('')}</select></div>
    <label class="f">Max players</label><select id="mx">${[2, 3, 4, 5, 6, 8].map((n) => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select>
    ${local ? '<label class="f"><input type="checkbox" id="bots" checked style="width:auto"> Add a rival warlock (AI)</label>' : ''}
    <p class="muted" style="font-size:13px">Everyone in a campaign shares one world. Switch between ⚡ Quick and 🏰 Saga play any time — no need to start over.</p>
    <button class="btn gold" id="go" style="width:100%;margin-top:6px">Create Realm</button>`,
  { onMount(b) {
    let win = 'race';
    b.querySelectorAll('#winSeg button').forEach((x) => x.onclick = () => { b.querySelectorAll('#winSeg button').forEach((y) => y.classList.remove('on')); x.classList.add('on'); win = x.dataset.v; $('#corWrap', b).style.display = win === 'race' ? '' : 'none'; });
    $('#go', b).onclick = async () => {
      const btn = $('#go', b); btn.disabled = true;
      try {
        const cid = await store.createCampaign({ name: $('#cn', b).value.trim() || `${store.name}'s Realm`, win, coronationMs: parseInt($('#cor', b).value, 10), max: parseInt($('#mx', b).value, 10), bots: local ? $('#bots', b).checked : false, player: { name: store.name } });
        closeSheet(); location.hash = '#/c/' + encodeURIComponent(cid);
      } catch (e) { toast(e.message, 'bad'); btn.disabled = false; }
    };
  } });
}
function joinDialog() {
  openSheet('Join a Realm', `<label class="f">Invite code</label><input id="jc" maxlength="8" placeholder="ABCDE" style="text-transform:uppercase;letter-spacing:.3em;font-size:22px;text-align:center"><button class="btn gold" id="go" style="width:100%;margin-top:12px">Enter</button>`, {
    onMount(b) { $('#go', b).onclick = async () => { try { const cid = await store.findByCode($('#jc', b).value); closeSheet(); location.hash = '#/c/' + encodeURIComponent(cid); } catch (e) { toast(e.message, 'bad'); } }; },
  });
}

/* ================================================================== */
/*                               GAME                                 */
/* ================================================================== */
async function enterGame(cid) {
  app.innerHTML = `<div class="splash"><div class="logo">ZEETAPEE</div><p>Entering the realm…</p></div>`;
  let meta; try { meta = await store.getMeta(cid); } catch (e) { meta = null; }
  if (!meta) { app.innerHTML = `<div class="splash"><div class="logo">ZEETAPEE</div><p>That realm couldn’t be found.<br><a href="#/">← Back</a></p></div>`; return; }
  if (!(await store.isMember(cid))) {
    app.innerHTML = `<div class="home" style="--bgimg:url(${heroUrl('hero2.jpg')})"><div class="wrap"><div class="brand"><div class="tl">You are invited to</div><h1 class="logo" style="font-size:40px">${esc(meta.name)}</h1></div>
      <div class="card"><label class="f" style="margin-top:0">Your hero’s name</label><input id="nm" maxlength="16" value="${esc(store.name)}" placeholder="Wanderer">
      <button class="btn gold" id="jn" style="width:100%;margin-top:12px">⚔️ Enter the Realm</button><p class="footer"><a href="#/">← Back</a></p></div></div></div>`;
    $('#jn').onclick = async () => { const n = $('#nm').value.trim(); if (!n) return toast('Pick a name', 'bad'); store.setName(n); try { await store.join(cid, { name: n }); } catch (e) { return toast(e.message, 'bad'); } enterGame(cid); };
    return;
  }
  G = { cid, st: null, sel: null, sheetId: null, chat: [], lastLog: -1, tab: 'chat', lastText: '', ticking: false };
  buildGameDom();
  world = new World3D($('#stage'), { onPick: (k) => select(k) });
  G.unsub = store.subscribe(cid, { state: onState, chat: (c) => { G.chat = c; if (G.sheetId === 'chat') refreshChat(); }, error: (e) => toast('Sync error: ' + (e.message || e), 'bad') });
  G.timer = setInterval(tick, 1000);
  window.__zp = { get st() { return G && G.st; }, world, store, G }; // handy for debugging in the console
}

function leaveGame() {
  closeSheet();
  if (G) { clearInterval(G.timer); G.unsub && G.unsub(); G = null; }
  if (world) { world.destroy(); world = null; }
}

function buildGameDom() {
  app.innerHTML = `<div class="game quick" id="game">
    <div id="stage"></div>
    <div class="hud hud-top">
      <div class="bar"><button class="ibtn" id="bMenu" aria-label="Menu">☰</button><div class="ttl"><b id="tName">…</b><small id="tSub"></small></div><button class="ibtn" id="bMap" aria-label="Overview">🗺️</button><button class="ibtn" id="bChat" aria-label="Chat and log">💬</button></div>
      <div class="res"><div class="chips" id="chips"></div>
        <div class="apwrap"><div class="apbar"><i id="apFill"></i></div><div class="apt" id="apTxt"></div>
          <div class="mode"><button data-m="quick">⚡ Quick</button><button data-m="saga">🏰 Saga</button></div></div></div>
      <div class="plist" id="plist"></div><div id="banner"></div>
    </div>
    <div class="feed" id="feed"></div>
    <div class="hud hud-bot"><div id="tilep"></div><div class="dock" id="dock"></div></div>
  </div>`;
  $('#bMenu').onclick = () => showSheet('menu'); $('#bChat').onclick = () => showSheet('chat');
  $('#bMap').onclick = () => { G.over = !G.over; if (G.over) world.focusBoard(); else world.focus(me().pos, 15); };
  document.querySelectorAll('.mode button').forEach((b) => b.onclick = () => doAct({ a: 'mode', mode: b.dataset.m }));
  // generic action buttons inside any sheet / panel
}
function onActClick(e) {
  const b = e.target.closest('[data-a]'); if (!b || !G) return;
  const a = JSON.parse(b.dataset.a); const closeAfter = b.hasAttribute('data-close-after');
  doAct(a).then((r) => { if (r && r.ok && closeAfter) closeSheet(); });
}

/* ---------------- state flow ---------------- */
function onState(st) {
  if (!G) return;
  const first = !G.st; const prevPos = G.st && G.st.players[store.uid] && G.st.players[store.uid].pos; G.st = st;
  if (!st.players[store.uid]) return;
  world.setState(st, store.uid);
  // new log entries → fx + toasts
  const maxI = st.log.length ? st.log[st.log.length - 1].i : 0;
  if (first) { G.lastLog = maxI; const p = me(); G.sel = null; world.focus(p.pos, 17); }
  else {
    for (const l of st.log) if (l.i > G.lastLog) {
      if (['combat', 'spawn', 'spell', 'build', 'win', 'gather', 'fall'].includes(l.k) && l.key) world.fx(l.key, l.k);
      const mine = l.u === store.uid;
      if (!mine && ['combat', 'spawn', 'win', 'crown', 'ally', 'fall', 'forge', 'ambush', 'spell'].includes(l.k)) toast(l.m, l.k === 'win' ? 'epic' : l.k === 'combat' || l.k === 'ambush' ? 'bad' : '');
      else if (mine && ['win'].includes(l.k)) toast(l.m, 'epic');
      pushFeed(l.m);
    }
    G.lastLog = maxI;
  }
  const np = me().pos; if (!first && prevPos && prevPos !== np) { world.focus(np); }
  renderAll();
}
function pushFeed(m) { const f = $('#feed'); if (!f) return; const d = document.createElement('div'); d.textContent = m; f.appendChild(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 9000); }

function renderAll() { renderHUD(); renderPlayers(); renderDock(); renderTilePanel(); refreshHighlights(); refreshLiveSheet(); }

function renderHUD() {
  const st = G.st, p = me(); if (!p) return; const now = store.now();
  $('#tName').textContent = st.name;
  $('#tSub').textContent = `Era ${st.era} · Code ${st.set.code || '—'} · ${Object.keys(st.players).length} players`;
  $('#chips').innerHTML = Object.entries(D.RES).map(([k, r]) => `<span>${r.e} ${fmt(p.res[k])}</span>`).join('');
  document.querySelectorAll('.mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === p.mode));
  $('#game').classList.toggle('saga', p.mode === 'saga'); $('#game').classList.toggle('quick', p.mode !== 'saga');
  const b = $('#banner');
  if (st.crown) {
    const h = st.players[st.crown.uid]; const left = st.crown.since + st.set.coronationMs - now;
    b.innerHTML = `<div class="banner">👑 <b>${esc(h ? h.name : '?')}</b> holds the Last Key (${D.GOAL})${st.set.coronationMs ? ` — crowned in <b id="cLeft">${clock(left)}</b>. Stop them!` : ''}</div>`;
  } else b.innerHTML = '';
  tickAP();
}
function tickAP() {
  const p = me(); if (!p) return; const now = store.now(); const ap = E.apOf(p, now), cap = E.capOf(p);
  $('#apFill').style.width = Math.min(100, (ap / cap) * 100) + '%';
  let note = '';
  if (p.mode === 'saga') note = E.sagaActive(p, now) ? ' 🔥' : ' (idle)';
  else if (ap < cap) { const frac = ap - Math.floor(ap); note = ` +1 in ${clock((1 - frac) * D.CONF.QUICK_MS)}`; }
  $('#apTxt').innerHTML = `<b>⚡ ${fmt(ap)}/${cap}</b><br><small class="muted">${note}</small>`;
}
function tick() {
  if (!G || !G.st) return;
  tickAP();
  const st = G.st, now = store.now();
  if (st.crown) {
    const left = st.crown.since + st.set.coronationMs - now; const el = $('#cLeft'); if (el) el.textContent = clock(left);
    if (left <= 0 && !G.ticking && me()) { G.ticking = true; store.act(G.cid, { a: 'tick' }).finally(() => setTimeout(() => { G && (G.ticking = false); }, 4000)); }
  }
}

function renderPlayers() {
  const st = G.st; const crown = st.crown && st.crown.uid;
  $('#plist').innerHTML = Object.values(st.players).map((p) => `<div class="pchip ${p.id === store.uid ? 'me' : ''}" data-pid="${esc(p.id)}"><i style="background:${p.color}"></i>${esc(p.emoji || '🙂')} <b>${esc(p.name)}</b> <span class="muted">${p.pos}</span>${crown === p.id ? '👑' : ''}${E.isAlly(st, store.uid, p.id) && p.id !== store.uid ? '🤝' : ''}</div>`).join('');
  document.querySelectorAll('.pchip').forEach((c) => c.onclick = () => { const p = st.players[c.dataset.pid]; if (p) select(p.pos); });
}

function renderDock() {
  const p = me(); const saga = p.mode === 'saga';
  const items = saga
    ? [['🧭', 'Move', 'move'], ['⛏️', 'Gather', 'gather'], ['🏗️', 'Build', 'build'], ['🔮', 'Magic', 'magic'], ['🛡️', 'Army', 'army'], ['🐉', 'Summon', 'summon'], ['✍️', 'Forge', 'forge'], ['🤝', 'Allies', 'allies'], ['⌨️', 'Text', 'text']]
    : [['🧭', 'Move', 'move'], ['⛏️', 'Gather', 'gather'], ['⚔️', 'Fight', 'fight'], ['🏗️', 'Build', 'build'], ['⋯', 'More', 'more']];
  $('#dock').innerHTML = items.map(([e, l, id]) => `<button data-d="${id}"><span>${e}</span>${l}</button>`).join('');
  document.querySelectorAll('#dock button').forEach((b) => b.onclick = () => dockTap(b.dataset.d));
}
function dockTap(id) {
  if (id === 'gather') return doAct({ a: 'gather' });
  if (id === 'fight') return quickFight();
  if (id === 'more') return showSheet('more');
  showSheet(id);
}
function quickFight() {
  const p = me(), st = G.st; const keys = [p.pos, ...Object.values(D.neighbors(p.pos))];
  for (const k of keys) {
    if (k === D.START) continue;
    const foes = Object.values(st.players).some((q) => q.id !== p.id && q.pos === k && !E.isAlly(st, p.id, q.id)) || st.regions[k].mon.some((m) => !(m.by && E.isAlly(st, m.by, p.id))) || st.regions[k].st.some((s) => !E.isAlly(st, s.by, p.id));
    if (foes) return doAct({ a: 'attack', key: k });
  }
  toast('No enemies in reach. Move closer — or summon trouble 🐉', '');
}

async function doAct(action) {
  if (!G) return;
  const p = me(); const txt = actionText(action, p);
  const r = await store.act(G.cid, action);
  if (!r.ok) { toast(r.error, 'bad'); return r; }
  if (action.a !== 'mode' && action.a !== 'tick') { G.lastText = txt; toast(r.msg, 'good'); }
  else if (action.a === 'mode') toast(r.msg, 'good');
  return r;
}
function actionText(a, p) {
  const st = G.st;
  switch (a.a) {
    case 'move': { const d = D.dirBetween(p.pos, a.to); return `${d ? D.DIR_EMOJI[d] : '🌀'}${a.to}`; }
    case 'attack': return `⚔️${a.key || p.pos}`;
    case 'summon': return `${(D.CREATURES[a.type] || st.bestiary[a.type] || { e: '✨' }).e}${a.wild ? a.key : ''}`;
    case 'build': return `${(D.STRUCTS[a.kind] || st.bestiary[a.kind] || { e: '🏗️' }).e}`;
    case 'spell': return `${D.SPELLS[a.spell].e}${a.key || ''}`;
    case 'gather': return '⛏️'; case 'ambush': return '🪤';
    case 'train': return `${D.UNITS[a.type].e}${a.n > 1 ? a.n : ''}`;
    case 'blink': return `🌀${a.to}`;
    case 'ally': return `🤝${(st.players[a.to] || {}).name || ''}`;
    default: return '';
  }
}

/* ---------------- selection / tile panel ---------------- */
function select(k) {
  if (!G || !G.st || !me()) return;
  G.sel = k; world.focus(k); renderTilePanel(); refreshHighlights(); refreshLiveSheet();
}
function moveInfo(k) {
  const p = me(); if (!Object.values(D.neighbors(p.pos)).includes(k)) return null;
  try { return { cost: E.moveCost(G.st, p, k) }; } catch (e) { return { err: e.message }; }
}
function refreshHighlights() {
  const p = me(), st = G.st; if (!p) return;
  const moves = Object.values(D.neighbors(p.pos)).filter((k) => !moveInfo(k).err);
  const foes = [p.pos, ...Object.values(D.neighbors(p.pos))].filter((k) => k !== D.START && (Object.values(st.players).some((q) => q.id !== p.id && q.pos === k && !E.isAlly(st, p.id, q.id)) || st.regions[k].mon.some((m) => !(m.by && E.isAlly(st, m.by, p.id)))));
  world.highlight({ sel: G.sel, moves, foes });
}
function renderTilePanel() {
  const el = $('#tilep'); const k = G.sel; if (!k) { el.innerHTML = ''; return; }
  const st = G.st, p = me(), r = st.regions[k], T = D.TERRAIN[r.t]; const dd = D.dist(p.pos, k);
  const here = Object.values(st.players).filter((q) => q.pos === k);
  const own = E.regionOwner(st, k);
  const tags = [
    ...r.st.map((s) => { const d = E.structDef(st, s.k); return `<span class="tag" style="border-color:${(st.players[s.by] || {}).color || '#888'}">${d.e} ${esc(d.n)} <small class="muted">${fmt(s.hp)}hp</small></span>`; }),
    ...r.mon.map((m) => { const d = E.unitDef(st, m.k); return `<span class="tag" style="border-color:#ff6b7f">${d.e} ${esc(d.n)} <small class="muted">${fmt(m.hp)}hp${m.by ? ' · ' + esc(ownerName(st, m.by)) : ''}</small></span>`; }),
    ...here.map((q) => `<span class="tag" style="border-color:${q.color}">${esc(q.emoji || '🙂')} ${esc(q.name)} <small class="muted">⚔️${E.powerOf(st, q)}</small></span>`),
  ].join('');
  const acts = [];
  const mi = moveInfo(k);
  if (mi && !mi.err) acts.push(`<button class="btn" data-a="${aj({ a: 'move', to: k })}">${D.DIR_EMOJI[D.dirBetween(p.pos, k)]} Move here · ${mi.cost}⚡</button>`);
  else if (mi && mi.err) acts.push(`<button class="btn ghost" disabled>🚫 ${esc(mi.err.slice(0, 44))}…</button>`);
  if (k === p.pos) {
    acts.push(`<button class="btn ghost" data-a="${aj({ a: 'gather' })}">⛏️ Gather</button>`);
    if (k !== D.START) acts.push(`<button class="btn ghost" data-a="${aj({ a: 'ambush' })}">🪤 Ambush</button>`);
    acts.push(`<button class="btn ghost" id="bDecree">📜 Name this land</button>`);
  }
  if (dd <= 1 && k !== D.START) acts.push(`<button class="btn ghost" data-a="${aj({ a: 'attack', key: k })}">⚔️ Attack</button>`);
  if (dd >= 1 && dd <= 2 && k !== D.START && k !== D.GOAL) acts.push(`<button class="btn ghost" id="bMagicHere">🔮 Reshape land</button>`);
  if (dd >= 1 && dd <= 2 && k !== D.START) acts.push(`<button class="btn ghost" id="bUnleash">🐉 Unleash a beast</button>`);
  if (dd >= 1 && dd <= 3) acts.push(`<button class="btn ghost" data-a="${aj({ a: 'blink', to: k })}">🌀 Blink · ✨40</button>`);
  const portals = (kk) => st.regions[kk].st.some((s) => (D.STRUCTS[s.k] || {}).portal && E.isAlly(st, s.by, p.id));
  if (k !== p.pos && portals(k) && portals(p.pos)) acts.push(`<button class="btn" data-a="${aj({ a: 'portal', to: k })}">🚪 Portal · 1⚡</button>`);
  el.innerHTML = `<div class="tilep"><h4><span>${T.e} Key ${k} · ${T.n}${r.n ? ' — “' + esc(r.n) + '”' : ''}</span><button class="x" id="tpX">✕</button></h4>
    ${r.dc ? `<p>📜 “${esc(r.dc)}”</p>` : ''}<p class="muted">${own ? 'Ruled by ' + esc(ownerName(st, own)) + ' · ' : ''}${r.st.length}/4 slots · move cost ${T.cost >= 99 ? '🌊 blocked' : T.cost + '⚡'}</p>
    <div class="tags">${tags || '<span class="muted" style="font-size:13px">Empty land.</span>'}</div><div class="acts">${acts.join('')}</div></div>`;
  $('#tpX').onclick = () => { G.sel = null; renderTilePanel(); refreshHighlights(); refreshLiveSheet(); };
  const d = $('#bDecree'); if (d) d.onclick = () => showSheet('decree');
  const m = $('#bMagicHere'); if (m) m.onclick = () => showSheet('magic');
  const u = $('#bUnleash'); if (u) u.onclick = () => showSheet('summon');
}

/* ================================================================== */
/*                              SHEETS                                */
/* ================================================================== */
const LIVE = new Set(['move', 'build', 'magic', 'army', 'summon', 'allies', 'more']);
function showSheet(id) { G.sheetId = id; renderSheet(); }
function refreshLiveSheet() { if (G && G.sheetId && LIVE.has(G.sheetId)) renderSheet(); }

function renderSheet() {
  const id = G.sheetId, st = G.st, p = me(); if (!p) return;
  const S = sheets[id]; if (!S) return;
  const out = S(st, p);
  const prev = G.sheetId; openSheet(out.title, out.html, { tall: out.tall, onMount: out.mount }); G.sheetId = prev;
}

const sheets = {
  more: () => ({ title: 'More', html: `<div class="grid">${[['🔮', 'Magic', 'magic'], ['🛡️', 'Army', 'army'], ['🐉', 'Summon', 'summon'], ['✍️', 'Forge a Legend', 'forge'], ['🤝', 'Allies', 'allies'], ['⌨️', 'Text Commands', 'text'], ['🪤', 'Ambush', 'ambush']].map(([e, l, id]) => `<button class="card-btn" data-go="${id}"><span class="big">${e}</span><b>${l}</b></button>`).join('')}</div>`,
    mount: (b) => b.querySelectorAll('[data-go]').forEach((x) => x.onclick = () => { if (x.dataset.go === 'ambush') { closeSheet(); doAct({ a: 'ambush' }); } else showSheet(x.dataset.go); }) }),

  move: (st, p) => {
    const n = D.neighbors(p.pos); const cell = (d) => { const k = n[d]; if (!k) return '<div></div>'; const mi = moveInfo(k); const r = st.regions[k]; return `<button ${mi.err ? 'disabled' : ''} data-a="${aj({ a: 'move', to: k })}" data-close-after><b>${D.DIR_EMOJI[d]}</b>${k} ${D.TERRAIN[r.t].e}<small>${mi.err ? 'blocked' : mi.cost + '⚡'}${r.mon.length ? ' · 👾' : ''}</small></button>`; };
    return { title: `Move from ${p.pos}`, html: `<div class="dpad"><div></div>${cell('up')}<div></div>${cell('left')}<div class="mid">📍</div>${cell('right')}<div></div>${cell('down')}<div></div></div><p class="muted" style="text-align:center;font-size:13px">One key at a time — or tap glowing keys on the map. Race to <b>${D.GOAL}</b>!</p>` };
  },

  build: (st, p) => {
    const r = st.regions[p.pos];
    const items = [...Object.entries(D.STRUCTS), ...Object.entries(st.bestiary).filter(([, v]) => v.type === 'structure')];
    const html = `<p class="muted" style="margin-top:0">Building at <b>${p.pos}</b> (${r.st.length}/${D.CONF.SLOTS} slots) · 3⚡ each</p><div class="grid">` + items.map(([k, d]) => {
      let why = ''; if (d.on && !d.on.includes(r.t)) why = `Only on ${d.on.join('/')}`; else if (r.t === 'water' && !d.bridge) why = 'Not on water'; else if (!E.canAfford(p, d.cost)) why = 'Need resources'; else if (d.max && r.st.some((s) => s.k === k)) why = 'One per key'; else if (r.st.length >= D.CONF.SLOTS) why = 'Key full';
      return `<button class="card-btn" ${why ? 'disabled' : ''} data-a="${aj({ a: 'build', kind: k })}" data-close-after><span class="big">${d.e}</span><b>${esc(d.n)}</b><small>${costChips(d.cost, p)}</small><small class="muted">${esc(d.d || (d.custom ? 'Your creation' : ''))} ${why ? `<i class="warn">${why}</i>` : ''}</small></button>`;
    }).join('') + '</div>';
    return { title: '🏗️ Build', html };
  },

  magic: (st, p) => {
    const tgt = G.sel && D.dist(p.pos, G.sel) <= 2 ? G.sel : p.pos;
    const sacred = tgt === D.START || tgt === D.GOAL;
    const html = `<p class="muted" style="margin-top:0">Target: <b>Key ${tgt}</b> (${D.TERRAIN[st.regions[tgt].t].n}). Tap another key within 2 steps to retarget. 2⚡ per spell.</p><div class="grid">` +
      Object.entries(D.SPELLS).map(([k, s]) => { const dis = sacred || st.regions[tgt].t === s.to || !E.canAfford(p, s.cost); return `<button class="card-btn" ${dis ? 'disabled' : ''} data-a="${aj({ a: 'spell', spell: k, key: tgt })}"><span class="big">${s.e}</span><b>${s.n}</b><small>${costChips(s.cost, p)}</small><small class="muted">${esc(s.d)}</small></button>`; }).join('') +
      `</div>${sacred ? '<p class="warn">Z and P are sacred ground.</p>' : ''}`;
    return { title: '🔮 Magic', html };
  },

  army: (st, p) => {
    const a = E.armyTotals(st, p);
    const units = Object.entries(p.army).map(([t, n]) => { const u = E.unitDef(st, t); return `<span class="tag">${u.e} ${esc(u.n)} ×${n}</span>`; }).join('');
    const up = (s, lab) => { const n = p.up[s]; const c = { gold: 40 * (n + 1), mana: 8 * n }; return `<button class="card-btn" ${n >= 10 || !E.canAfford(p, c) ? 'disabled' : ''} data-a="${aj({ a: 'upgrade', stat: s })}"><b>${lab} Lv ${n}</b><small>${n >= 10 ? 'MAX' : costChips(c, p)}</small></button>`; };
    const home = p.pos === D.START || st.regions[p.pos].st.some((s) => s.by === p.id);
    const disc = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'barracks') ? 0.75 : 1;
    const tr = D.TRAINABLE.map((t) => { const u = D.UNITS[t]; const c1 = {}, c5 = {}; for (const [k, v] of Object.entries(u.cost)) { c1[k] = Math.max(1, Math.ceil(v * disc)); c5[k] = Math.max(1, Math.ceil(v * 5 * disc)); }
      return `<div class="it"><span style="font-size:26px">${u.e}</span><div class="grow"><b>${u.n}</b> <small class="muted">⚔️${u.atk} ❤️${u.hp}</small><br><small>${costChips(c1, p)}</small></div><button ${!home || !E.canAfford(p, c1) ? 'disabled style="opacity:.4"' : ''} data-a="${aj({ a: 'train', type: t, n: 1 })}">+1</button><button ${!home || !E.canAfford(p, c5) ? 'disabled style="opacity:.4"' : ''} data-a="${aj({ a: 'train', type: t, n: 5 })}">+5</button></div>`; }).join('');
    return { title: '🛡️ Army', html: `<div class="tags">${units}</div><p class="muted">Power <b>⚔️ ${E.powerOf(st, p)}</b> · attack ${Math.round(a.atk)} · health ${Math.round(a.hp)}</p>
      <h4 style="margin:10px 0 4px">Upgrades <small class="muted">2⚡</small></h4><div class="grid">${up('atk', '⚔️ Strength')}${up('hp', '🛡️ Toughness')}</div>
      <h4 style="margin:12px 0 4px">Train troops <small class="muted">1⚡ · ${home ? 'ready' : 'only at Z or your own keys'}</small></h4><div class="list">${tr}</div>` };
  },

  summon: (st, p) => {
    const sel = G.sel && G.sel !== p.pos ? G.sel : null;
    const roost = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'roost'); const reach = roost ? 3 : 2;
    const can = sel && D.dist(p.pos, sel) <= reach && sel !== D.START;
    const list = [...D.SUMMONABLE.map((k) => [k, D.CREATURES[k]]), ...Object.entries(st.bestiary).filter(([, v]) => v.type === 'creature')];
    return { title: '🐉 Summon', html: `<p class="muted" style="margin-top:0">3⚡ each. <b>Tame</b> a beast to fight beside you, or <b>unleash</b> it on a key within ${reach} steps${can ? ` — <b class="good">target: ${sel}</b>` : ' (tap a key on the map to choose a target)'}. Wild beasts ambush anyone who enters — except you and your allies.</p><div class="grid">` +
      list.map(([k, d]) => { const base = d.cost || { mana: 40, gold: 30 }; const cost = roost ? Object.fromEntries(Object.entries(base).map(([a, v]) => [a, Math.max(1, Math.ceil(v * 0.7))])) : base; const afford = E.canAfford(p, cost);
        return `<div class="card-btn"><span class="big">${d.e}</span><b>${esc(d.n)}</b><small class="muted">⚔️${d.atk} ❤️${d.hp}${d.fly ? ' · flies' : ''}</small><small>${costChips(cost, p)}</small>
          <div class="row" style="gap:6px;margin-top:4px"><button class="btn" style="padding:7px;font-size:12px;box-shadow:none" ${afford ? '' : 'disabled'} data-a="${aj({ a: 'summon', type: k })}">Tame</button><button class="btn gold" style="padding:7px;font-size:12px;box-shadow:none" ${afford && can ? '' : 'disabled'} data-a="${aj({ a: 'summon', type: k, key: sel, wild: true })}">Unleash</button></div></div>`; }).join('') + '</div>' };
  },

  allies: (st, p) => {
    const others = Object.values(st.players).filter((q) => q.id !== p.id);
    const html = others.length ? '<div class="list">' + others.map((q) => {
      const ally = E.isAlly(st, p.id, q.id), out = st.prop[`${p.id}|${q.id}`], inc = st.prop[`${q.id}|${p.id}`];
      const btn = ally ? `<button class="red" data-a="${aj({ a: 'break', with: q.id })}">Break</button>` : inc ? `<button data-a="${aj({ a: 'ally', to: q.id })}">Accept 🤝</button>` : out ? '<small class="muted">Offer sent</small>' : `<button data-a="${aj({ a: 'ally', to: q.id })}">Propose 🤝</button>`;
      const gift = ally ? `<button data-a="${aj({ a: 'gift', to: q.id, res: 'gold', amt: 20 })}">🎁 20🪙</button>` : '';
      return `<div class="it"><i style="width:12px;height:12px;border-radius:50%;background:${q.color}"></i><div class="grow"><b>${esc(q.emoji || '')} ${esc(q.name)}</b> ${ally ? '🤝' : ''}<br><small class="muted">at ${q.pos} · ⚔️${E.powerOf(st, q)} · ${q.wins ? '🏆' + q.wins : 'no crowns yet'}</small></div>${gift}${btn}</div>`;
    }).join('') + '</div><p class="muted" style="font-size:13px">Allies can share keys without fighting, ignore each other’s beasts, use each other’s portals and share castle defenses.</p>' : '<p class="muted">You’re the only one here. Share the code <b>' + esc(st.set.code || '') + '</b> with friends!</p>';
    return { title: '🤝 Allies', html };
  },

  decree: (st, p) => ({ title: '📜 Name this land', html: `<label class="f" style="margin-top:0">Name of ${p.pos}</label><input id="dn" maxlength="24" placeholder="Dragonmaw Reach" value="${esc(st.regions[p.pos].n || '')}"><label class="f">Decree / inscription</label><input id="dt" maxlength="80" placeholder="Whoever reads this is already doomed." value="${esc(st.regions[p.pos].dc || '')}"><button class="btn gold" id="dg" style="width:100%;margin-top:12px">Etch into the land · 1⚡</button>`,
    mount: (b) => { $('#dg', b).onclick = async () => { const r = await doAct({ a: 'decree', name: $('#dn', b).value, text: $('#dt', b).value }); if (r && r.ok) closeSheet(); }; } }),

  forge: (st, p) => ({ title: '✍️ Forge a Legend', tall: true, html: `<p class="muted" style="margin-top:0">Invent anything. Name it, pick an emoji, spend points — it becomes part of the world forever. 4⚡</p>
    <div class="seg" id="fk"><button class="on" data-k="creature">🐲 Creature</button><button data-k="structure">🏛️ Structure</button></div>
    <label class="f">Name</label><input id="fn" maxlength="18" placeholder="Pumpkin King">
    <label class="f">Emoji</label><div class="emojis" id="fe">${['🎃', '🦑', '🦖', '🧛', '🐲', '🦅', '👻', '🤖', '🧞', '🦂', '🐍', '🌋', '⚡', '🌙', '🔮', '🗿'].map((e, i) => `<button class="${i === 0 ? 'on' : ''}">${e}</button>`).join('')}</div>
    <input id="fx" maxlength="4" placeholder="…or type your own emoji" style="margin-bottom:6px">
    <div id="fc"><label class="f">⚔️ Attack points: <b id="va">8</b></label><input type="range" id="fa" min="1" max="15" value="8"><label class="f">❤️ Health points: <b id="vh">8</b></label><input type="range" id="fh" min="1" max="15" value="8"><label class="f"><input type="checkbox" id="ff" style="width:auto"> 🪽 Flies (+4 points, crosses water)</label></div>
    <div id="fs" style="display:none"><label class="f">Role</label><select id="fr"><option value="defense">🛡️ Defense</option><option value="gold">🪙 Gold income</option><option value="wood">🪵 Wood income</option><option value="stone">🪨 Stone income</option><option value="mana">✨ Mana income</option></select><label class="f">Power: <b id="vp">6</b></label><input type="range" id="fp" min="1" max="12" value="6"></div>
    <p id="fcost" style="font-size:14px"></p><button class="btn gold" id="fgo" style="width:100%">Forge it!</button>`,
    mount: (b) => {
      let kind = 'creature', emoji = '🎃';
      const upd = () => {
        $('#va', b).textContent = $('#fa', b).value; $('#vh', b).textContent = $('#fh', b).value; $('#vp', b).textContent = $('#fp', b).value;
        let cost;
        if (kind === 'creature') { const pts = +$('#fa', b).value + +$('#fh', b).value + ($('#ff', b).checked ? 4 : 0); cost = { mana: pts * 5, gold: pts * 4 }; $('#fcost', b).innerHTML = `${pts}/28 points · Attack ${(+$('#fa', b).value) * 3} · Health ${(+$('#fh', b).value) * 10} · ${costChips(cost, me())}${pts > 28 ? ' <b class="warn">Too many points!</b>' : ''}`; }
        else { const pts = +$('#fp', b).value; cost = { gold: pts * 8, stone: pts * 6, mana: pts * 4 }; $('#fcost', b).innerHTML = `Built at ${me().pos} immediately · ${costChips(cost, me())}`; }
      };
      b.querySelectorAll('#fk button').forEach((x) => x.onclick = () => { b.querySelectorAll('#fk button').forEach((y) => y.classList.remove('on')); x.classList.add('on'); kind = x.dataset.k; $('#fc', b).style.display = kind === 'creature' ? '' : 'none'; $('#fs', b).style.display = kind === 'creature' ? 'none' : ''; upd(); });
      b.querySelectorAll('#fe button').forEach((x) => x.onclick = () => { b.querySelectorAll('#fe button').forEach((y) => y.classList.remove('on')); x.classList.add('on'); emoji = x.textContent; $('#fx', b).value = ''; });
      b.querySelectorAll('input[type=range],#ff').forEach((x) => x.oninput = upd); upd();
      $('#fgo', b).onclick = async () => {
        const e = $('#fx', b).value.trim() || emoji;
        const a = kind === 'creature' ? { a: 'forge', kind, name: $('#fn', b).value, emoji: e, atk: +$('#fa', b).value, hp: +$('#fh', b).value, fly: $('#ff', b).checked } : { a: 'forge', kind, name: $('#fn', b).value, emoji: e, role: $('#fr', b).value, pts: +$('#fp', b).value };
        const r = await doAct(a); if (r && r.ok) closeSheet();
      };
    } }),

  text: (st, p) => ({ title: '⌨️ Text Commands', tall: true, html: `<p class="muted" style="margin-top:0">Same game, played in emoji — exactly like over SMS. Type a command, or tap a quick move.</p>
    <div class="emojis" id="qm">${Object.entries(D.neighbors(p.pos)).map(([d, k]) => `<button style="width:auto;padding:0 12px;font-size:16px">${D.DIR_EMOJI[d]}${k}</button>`).join('')}<button style="width:auto;padding:0 12px;font-size:16px">⛏️</button><button style="width:auto;padding:0 12px;font-size:16px">🪤</button><button style="width:auto;padding:0 12px;font-size:16px">status</button></div>
    <div class="row"><input id="ti" placeholder="➡️X   ⚔️X   🐉S   build castle   train knight 3" autocapitalize="off" autocomplete="off" style="flex:4"><button class="btn" id="tg" style="flex:1;padding:12px">Send</button></div>
    <pre id="tout" style="white-space:pre-wrap;font:14px/1.4 system-ui,sans-serif;margin:10px 0;color:#cfd4ff"></pre>
    <div class="row"><button class="btn ghost" id="tcopy">📋 Copy my last move</button><button class="btn ghost" id="tstat">📋 Copy status</button></div>
    <p class="muted" style="font-size:13px">Paste your move into a text message to a friend — they can type it in too. Full list in the <a href="manual.html" target="_blank">manual</a>.</p>`,
    mount: (b) => {
      const send = async (txt) => {
        const cur = G.st; const r = E.parseCommand(txt, cur, store.uid);
        if (r.status) { $('#tout', b).textContent = E.statusText(cur, store.uid, store.now()); return; }
        if (r.error) { $('#tout', b).textContent = '❌ ' + r.error; return; }
        const res = await doAct(r.act); $('#tout', b).textContent = res.ok ? '✅ ' + res.msg : '❌ ' + res.error;
        if (res.ok) $('#ti', b).value = '';
      };
      $('#tg', b).onclick = () => send($('#ti', b).value); $('#ti', b).onkeydown = (e) => { if (e.key === 'Enter') send($('#ti', b).value); };
      b.querySelectorAll('#qm button').forEach((x) => x.onclick = () => send(x.textContent));
      const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copied ✔', 'good'); } catch { toast('Copy failed — select it manually: ' + t); } };
      $('#tcopy', b).onclick = () => copy(G.lastText || '⛏️'); $('#tstat', b).onclick = () => copy(`${me().name}\n` + E.statusText(G.st, store.uid, store.now()));
    } }),

  chat: () => ({ title: '💬 Realm Chat & Log', tall: true, html: `<div class="tabs"><button data-t="chat" class="${G.tab === 'chat' ? 'on' : ''}">Chat</button><button data-t="log" class="${G.tab === 'log' ? 'on' : ''}">Chronicle</button></div><div id="cbody"></div>`,
    mount: (b) => { b.querySelectorAll('.tabs button').forEach((x) => x.onclick = () => { G.tab = x.dataset.t; renderSheet(); }); refreshChat(b); } }),

  menu: (st, p) => ({ title: esc(st.name), tall: true, html: `<div class="card" style="margin-top:0"><b>Invite friends</b><p class="muted" style="margin:4px 0">Code <b style="font-size:22px;letter-spacing:.2em;color:var(--gold)">${esc(st.set.code || '—')}</b></p><div class="row"><button class="btn ghost" id="mCopy">📋 Copy invite link</button><button class="btn ghost" id="mShare">📤 Share</button></div></div>
    <div class="card"><b>Play your way</b><p class="muted" style="font-size:13px;margin:4px 0"><b>⚡ Quick</b> — a trickle of action points (1 every 6 min, up to ${D.CONF.QUICK_CAP}). Perfect for a few minutes here and there.<br><b>🏰 Saga</b> — while you’re actively playing, points flow ~18× faster (cap ${D.CONF.SAGA_CAP}) for a weekend-long grind. Same realm, same hero — flip any time.</p></div>
    <div class="card"><b>Realm</b><p class="muted" style="font-size:13px;margin:4px 0">${st.set.win === 'race' ? `🏁 Race to <b>${D.GOAL}</b> — hold it ${st.set.coronationMs ? clock(st.set.coronationMs) : 'instantly (classic)'} to be crowned. The world persists into the next era.` : '🌍 Endless sandbox — build, conquer, create.'}<br>Era ${st.era}.</p>
      ${st.legends.length ? '<b>🏆 Legends</b>' + st.legends.slice().reverse().map((l) => `<div class="logline">Era ${l.era}: <b style="color:${l.color}">${esc(l.name)}</b></div>`).join('') : ''}</div>
    <div class="row"><a class="btn ghost" style="text-align:center;text-decoration:none;color:inherit" href="manual.html" target="_blank">📖 Manual</a><a class="btn ghost" style="text-align:center;text-decoration:none;color:inherit" href="#/">🏠 Lobby</a></div>`,
    mount: (b) => {
      const link = location.href.split('#')[0] + '#/c/' + encodeURIComponent(G.cid);
      $('#mCopy', b).onclick = async () => { try { await navigator.clipboard.writeText(`Join my Zeetapee realm! Code ${st.set.code}\n${link}`); toast('Invite copied ✔', 'good'); } catch { toast(link); } };
      $('#mShare', b).onclick = async () => { if (navigator.share) try { await navigator.share({ title: 'Zeetapee: The Last Key', text: `Join my realm — code ${st.set.code}`, url: link }); } catch { /* cancelled */ } else $('#mCopy', b).click(); };
    } }),
};

function refreshChat(root) {
  const b = root || $('#cbody'); const host = (root ? $('#cbody', root) : b); if (!host) return;
  if (G.tab === 'log') {
    host.innerHTML = G.st.log.slice().reverse().map((l) => `<div class="logline">${esc(l.m)}</div>`).join('') || '<p class="muted">Nothing yet.</p>'; return;
  }
  if (!host.querySelector('.chat')) {
    host.innerHTML = `<div class="chat" id="cmsgs"></div><div class="row"><input id="ci" maxlength="280" placeholder="Say something… or threaten someone" style="flex:4"><button class="btn" id="cs" style="flex:1;padding:12px">Send</button></div>`;
    const send = async () => { const i = $('#ci'); const t = i.value.trim(); if (!t) return; i.value = ''; await store.sendChat(G.cid, t); };
    $('#cs').onclick = send; $('#ci').onkeydown = (e) => { if (e.key === 'Enter') send(); };
  }
  const box = $('#cmsgs'); if (!box) return;
  box.innerHTML = G.chat.map((m) => `<div class="msg ${m.u === store.uid ? 'me' : ''}"><b>${esc(m.n)}</b>${esc(m.x)}</div>`).join('') || '<p class="muted">Be the first to speak.</p>';
  box.scrollTop = box.scrollHeight;
}
