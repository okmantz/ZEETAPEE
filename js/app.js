// Zeetapee: The Last Key — app shell: lobby, hero select, map + explore views, HUD, action sheets.
// Two layers, one persistent campaign: the 3D world map (choose where to go) and the explorer (walk around inside a territory).
// It is a turn-based game: on your turn you may move once and create once. Nothing costs anything.
import { createStore } from './store.js';
import * as E from './engine.js';
import * as D from './data.js';
import { World3D } from './world3d.js';
import { installIcons, icon, plain } from './icons.js';
installIcons();
import * as W from './world.js';
import { renderSettings, prefs, applyPrefs } from './settings.js';
import { Explore3D } from './explore3d.js';
import { heroSelect } from './hero.js';
import { entryPoint } from './local.js';
import * as CR from './creation.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const aj = (o) => esc(JSON.stringify(o));
const app = $('#app');
let store, world = null, ex = null, G = null;

/* ---------------- toasts / helpers ---------------- */
function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3600);
}
const me = () => G && G.st && G.st.players[store.uid];
const fmt = (n) => Math.floor(n);
const assetUrl = (f) => new URL('assets/' + f, document.baseURI).href;
const costChips = () => '';
const _unusedCostChips = (cost, p) => Object.entries(cost).map(([k, v]) => `<span class="cost ${p && (p.res[k] || 0) < v ? 'no' : ''}">${v}${D.RES[k].e}</span>`).join('');
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}h ${m}m` : `${m}:${String(r).padStart(2, '0')}`; };
const ownerName = (st, id) => (st.players[id] || {}).name || 'Unclaimed';
const raceOf = (p) => D.RACES[p && p.race] || D.RACES.human;
const costText = () => '';
const _unusedCostText = (c) => Object.entries(c || {}).map(([k, v]) => `${v}${D.RES[k].e}`).join(' ');
const NEEDS_AT = new Set(['harvest', 'search', 'investigate', 'delve', 'raid', 'quest']);
const seenGuide = () => { try { return localStorage.getItem('zp:guided') === '1'; } catch { return true; } };
const setGuide = () => { try { localStorage.setItem('zp:guided', '1'); } catch { /* ignore */ } };

/* ---------------- boot & routing ---------------- */
document.addEventListener('click', onActClick);
applyPrefs();
(async function boot() {
  try { store = await createStore(); }
  catch (e) { console.error(e); app.innerHTML = `<div class="splash"><div class="logo">ZEETAPEE</div><p>Couldn’t connect: ${esc(e.message)}<br><a href="manual.html">Read the manual</a> and play over text meanwhile.</p></div>`; return; }
  window.addEventListener('hashchange', route);
  route();
})();

function route() {
  leaveGame();
  const m = location.hash.match(/^#\/c\/(.+)$/);
  if (m) enterGame(decodeURIComponent(m[1]));
  else if (location.hash === '#/settings') renderSettings({ app, store, toast, openGuide: guideSheet, esc });
  else renderHome();
  window.dispatchEvent(new Event('zp:ready'));
}

/* ---------------- sheets ---------------- */
function closeSheet() { const el = $('.sheet-wrap'); if (el) el.remove(); const was = G && G.sheetId; if (G) { G.sheetId = null; } if (was === 'digest' && G) store.act(G.cid, { a: 'seen' }); }
function openSheet(title, html, { tall = false, onMount } = {}) {
  const old = $('.sheet-wrap'); const keepScroll = old && old.querySelector('.sheet-b') ? old.querySelector('.sheet-b').scrollTop : 0; if (old) old.remove();
  const el = document.createElement('div'); el.className = 'sheet-wrap' + (G ? '' : ' modal');
  el.innerHTML = `<div class="sheet ${tall ? 'tall' : ''}" role="dialog" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}"><div class="sheet-h"><b>${title}</b><button class="x" data-close aria-label="Close">✕</button></div><div class="sheet-b">${html}</div></div>`;
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === el) closeSheet(); });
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
  app.innerHTML = `<div class="home" style="--bgimg:url(${assetUrl('maps/continent-1600.webp')})"><div class="wrap">
    <nav class="topnav"><span></span><a href="#/settings" class="gear" aria-label="Settings">⚙︎<b>Settings</b></a></nav>
    <div class="brand"><div class="tl">The Last Key</div><h1 class="logo">ZEETAPEE</h1><div class="zp-line"><i>Z</i><u></u><em>26 territories · one journey</em><u></u><i>P</i></div></div>
    <div class="card"><label class="f" style="margin-top:0">Your name</label><input id="nm" maxlength="16" placeholder="Wanderer" value="${esc(store.name)}" autocomplete="nickname" enterkeyhint="done">
      <div class="big-actions">
        <button class="bigbtn gold" id="bSolo"><span>🧙</span><b>Play Solo</b><small>You vs AI rivals · starts in seconds</small></button>
        <button class="bigbtn" id="bFriends"><span>👥</span><b>Play with Friends</b><small>Shared world · invite by code</small></button>
      </div>
      <button class="btn ghost full" id="bJoin" style="margin-top:10px">🔑 Join a friend’s realm with a code</button>
      <p class="mini ${online ? 'good' : 'muted'}" style="margin:12px 0 0;text-align:center">${online ? '● Online — realms are shared and always saved' : '◌ Local sandbox on this device. Add your Firebase config to play with friends online.'}</p></div>
    <div class="card"><h3>Your realms</h3><div id="camps" class="list"><small class="muted">Loading…</small></div></div>
    <div class="footer"><a href="manual.html">📖 Manual</a><a href="text-guide.html">💬 Play over text</a><a href="#" id="bGuide">🎓 How to play</a>${online && store.isGuest ? '<a href="#" id="gsign">🔐 Save account</a>' : ''}</div>
  </div></div>`;
  store.listMine((arr) => {
    const el = $('#camps'); if (!el) return;
    el.innerHTML = arr.length ? arr.map((c) => `<div class="camp" data-cid="${esc(c.cid)}"><i class="av" style="background-image:url(${assetUrl((D.RACES[c.race] || D.RACES.human).img)})"></i><div class="grow"><b>${esc(c.name)}</b><br><small>${c.mode === 'solo' ? 'Solo' : 'Shared'} · code ${esc(c.code || '—')}</small></div><button class="x" data-forget="${esc(c.cid)}" aria-label="Remove from list">✕</button><span>▶</span></div>`).join('') : '<small class="muted">No realms yet — start one above. It takes 20 seconds.</small>';
    el.querySelectorAll('.camp').forEach((n) => n.onclick = (e) => {
      const f = e.target.closest('[data-forget]');
      if (f) { e.stopPropagation(); if (confirm('Remove this realm from your list? (The realm itself is not deleted.)')) store.forget(f.dataset.forget); return; }
      saveName(); location.hash = '#/c/' + encodeURIComponent(n.dataset.cid);
    });
  });
  const saveName = () => { const v = $('#nm').value.trim(); if (v) store.setName(v); return v; };
  const need = () => { if (!saveName()) { toast('Type your name first', 'bad'); $('#nm').focus(); return false; } return true; };
  $('#bSolo').onclick = () => { if (need()) createDialog('solo'); };
  $('#bFriends').onclick = () => { if (need()) createDialog('multi'); };
  $('#bJoin').onclick = () => { if (need()) joinDialog(); };
  $('#bGuide').onclick = (e) => { e.preventDefault(); guideSheet(); };
  const gs = $('#gsign'); if (gs) gs.onclick = async (e) => { e.preventDefault(); try { await store.signInGoogle(); toast('Account saved ✔', 'good'); renderHome(); } catch (er) { toast(er.message, 'bad'); } };
}

function createDialog(mode) {
  const solo = mode === 'solo';
  openSheet(solo ? '🧙 New Solo Realm' : '👥 New Shared Realm', `
    <label class="f" style="margin-top:0">Realm name</label><input id="cn" maxlength="40" placeholder="${esc(store.name || 'My')}’s Realm" value="">
    <label class="f">How do you win?</label>
    <div class="goals" id="goals">${Object.entries(D.VICTORY).map(([k, v], i) => `<button class="goal ${i === 0 ? 'on' : ''}" data-v="${k}"><span>${v.e}</span><b>${v.n}</b><small>${esc(v.d)}</small></button>`).join('')}</div>
    <details class="adv"><summary>⚙️ Advanced options</summary>
      <div id="tgW" style="display:none"><label class="f" id="tgL">Target</label><select id="tg"></select></div>
      <div id="corWrap"><label class="f">The Last Key</label><select id="cor"><option value="1" selected>Hold P through one full round to be crowned</option><option value="0">Crowned the moment you reach P</option></select></div>
      <label class="f">Turn timer</label><select id="tm">${D.CONF.TURN_OPTIONS.map(([ms, l]) => `<option value="${ms}" ${ms === (solo ? 0 : 86400000) ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${solo ? '' : `<label class="f">Max players</label><select id="mx">${[2, 3, 4, 5, 6, 8].map((n) => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select>`}
      <label class="f">AI rivals</label><select id="bots">${[0, 1, 2, 3].map((n) => `<option ${n === (solo ? 1 : 0) ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </details>
    <p class="muted mini" style="margin:12px 0 0">Next you’ll pick your hero. ${solo ? 'You can invite friends to a solo realm later — just share its code.' : 'You’ll get an invite code to share.'}</p>
    <button class="btn gold" id="go" style="width:100%;margin-top:10px">Choose your hero →</button>`,
  { onMount(b) {
    let win = 'race';
    const upd = () => {
      const v = D.VICTORY[win]; $('#corWrap', b).style.display = win === 'race' ? '' : 'none';
      $('#tgW', b).style.display = v.goals ? '' : 'none';
      if (v.goals) { $('#tgL', b).textContent = `Target (${v.unit})`; $('#tg', b).innerHTML = v.goals.map((g) => `<option ${g === v.def ? 'selected' : ''}>${g}</option>`).join(''); }
    };
    b.querySelectorAll('.goal').forEach((x) => x.onclick = () => { b.querySelectorAll('.goal').forEach((y) => y.classList.remove('on')); x.classList.add('on'); win = x.dataset.v; upd(); });
    upd();
    $('#go', b).onclick = async () => {
      const name = $('#cn', b).value.trim() || `${store.name}’s Realm`; const bots = parseInt($('#bots', b).value, 10); const max = solo ? 1 + bots : parseInt($('#mx', b).value, 10);
      const goal = D.VICTORY[win].goals ? parseInt($('#tg', b).value, 10) : null; const cor = parseInt($('#cor', b).value, 10); const tm = parseInt($('#tm', b).value, 10);
      closeSheet();
      const race = await heroSelect({ campaign: name, players: 1 + bots, max, bg: assetUrl('maps/celestial-1600.webp') });
      if (!race) return createDialog(mode);
      try {
        const cid = await store.createCampaign({ name, win, coronationMs: cor, turnMs: tm, goal, max, bots, mode, player: { name: store.name, color: D.PLAYER_COLORS[0], race } });
        location.hash = '#/c/' + encodeURIComponent(cid);
      } catch (e) { toast(e.message, 'bad'); }
    };
  } });
}
function joinDialog() {
  openSheet('🔑 Join a Realm', `<label class="f" style="margin-top:0">Invite code</label><input id="jc" maxlength="8" placeholder="ABCDE" style="text-transform:uppercase;letter-spacing:.3em;font-size:24px;text-align:center" autocapitalize="characters" autocomplete="off"><button class="btn gold" id="go" style="width:100%;margin-top:12px">Find realm</button>`, {
    onMount(b) { $('#go', b).onclick = async () => { try { const cid = await store.findByCode($('#jc', b).value); closeSheet(); location.hash = '#/c/' + encodeURIComponent(cid); } catch (e) { toast(e.message, 'bad'); } }; $('#jc', b).focus(); },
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
    app.innerHTML = `<div class="home" style="--bgimg:url(${assetUrl('maps/celestial-1600.webp')})"><div class="wrap"><div class="brand"><div class="tl">You are invited to</div><h1 class="logo" style="font-size:40px">${esc(meta.name)}</h1></div>
      <div class="card"><label class="f" style="margin-top:0">Your name</label><input id="nm" maxlength="16" value="${esc(store.name)}" placeholder="Wanderer">
      <button class="btn gold" id="jn" style="width:100%;margin-top:12px">Choose your hero →</button><p class="footer"><a href="#/">← Back</a></p></div></div></div>`;
    $('#jn').onclick = async () => {
      const n = $('#nm').value.trim(); if (!n) return toast('Type your name first', 'bad'); store.setName(n);
      const race = await heroSelect({ campaign: meta.name, players: 2, max: 4, bg: assetUrl('maps/celestial-1600.webp') }); if (!race) return;
      try { await store.join(cid, { name: n, color: D.PLAYER_COLORS[Math.floor(Math.random() * D.PLAYER_COLORS.length)], race }); } catch (e) { return toast(e.message, 'bad'); }
      route();
    };
    return;
  }
  G = { cid, st: null, sel: null, sheetId: null, arg: null, chat: [], lastLog: -1, tab: 'chat', lastText: '', ticking: false, view: 'map', near: null, nearList: [], arrive: null };
  buildGameDom();
  world = new World3D($('#stage'), { onPick: (k) => select(k), onBetween: (id) => { G.arg = id; showSheet('between'); }, style: prefs().map });
  world.onStyle = (id) => prefs({ map: id });
  world.setFrontier(!!prefs().frontier); world.onFrontier = (on) => prefs({ frontier: on });
  G.unsub = store.subscribe(cid, { state: onState, chat: (c) => { G.chat = c; if (G.sheetId === 'chat') refreshChat(); }, error: (e) => toast('Sync error: ' + (e.message || e), 'bad') });
  G.timer = setInterval(tick, 1000);
  window.__zp = { get st() { return G && G.st; }, get world() { return world; }, get ex() { return ex; }, store, get G() { return G; }, E, D }; // handy for debugging in the console
}

function leaveGame() {
  closeSheet();
  if (G) { clearInterval(G.timer); G.unsub && G.unsub(); }
  G = null;
  if (ex) { ex.destroy(); ex = null; }
  if (world) { world.destroy(); world = null; }
}

function buildGameDom() {
  app.innerHTML = `<div class="game" id="game">
    <div id="stage"></div><div id="exstage"></div>
    <div class="hud hud-top">
      <div class="bar"><button class="ibtn" id="bMenu" aria-label="Menu"><svg class="ic" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
        <button class="ttl" id="bTtl"><b id="tName">…</b><small id="tSub"></small></button>
        <button class="turnpill" id="turnPill" aria-label="Turn"><span class="tdot"></span><span id="tTxt"></span></button>
        <button class="ibtn" id="bPlayers" aria-label="Players and alliances">${icon('people')}</button><button class="ibtn" id="bChat" aria-label="Chat and activity">${icon('chat')}<i id="chatDot" class="dot" hidden></i></button><button class="ibtn" id="bHelp" aria-label="How to play">${icon('help')}</button></div>
      <div class="turnbar" id="turnBar"></div>
      <button class="hint" id="hint"></button><div id="banner"></div>
    </div>
    <div class="feed" id="feed"></div>
    <div class="exui" id="exui" hidden>
      <div class="exname" id="exname"></div>
      <canvas id="mini" class="minimap" width="150" height="150"></canvas>
      <div class="exbtns"><button id="exMap" aria-label="Back to the world map">${icon('map')}<span>Map</span></button><button id="exFight" aria-label="Army and magic">${icon('shield')}<span>Army</span></button><button id="exMore" aria-label="More">${icon('more')}<span>More</span></button></div>
      <div class="joy" id="joy"><i></i></div>
      <div class="ctx" id="ctx"></div>
    </div>
    <div class="hud hud-bot" id="hudBot"><div id="tilep"></div><div class="dock" id="dock"></div></div>
    <form class="cbar" id="cbar" autocomplete="off">
      <button type="button" class="cwhere" id="cWhere" aria-label="Where to create"><span id="cWhereT">Here</span></button>
      <input id="cText" maxlength="280" placeholder="Create anything…  “summon a dragon”, “raise a stone wall”" enterkeyhint="send" autocapitalize="off">
      <button class="csend" id="cGo" type="submit" aria-label="Make it real">${icon('magic')}</button>
    </form>
  </div>`;
  $('#bMenu').onclick = () => showSheet('menu'); $('#bTtl').onclick = () => showSheet('menu'); $('#bChat').onclick = () => showSheet('chat');
  $('#bPlayers').onclick = () => showSheet('allies'); $('#bHelp').onclick = () => guideSheet(); $('#turnPill').onclick = () => showSheet('energy');
  $('#hint').onclick = () => { const h = G.hintAct; if (h) h(); };
  $('#exMap').onclick = () => leaveExplore(); $('#exFight').onclick = () => showSheet('army'); $('#exMore').onclick = () => showSheet('more');
  $('#cbar').onsubmit = (e) => { e.preventDefault(); createFromBar(); };
  $('#cWhere').onclick = () => keyPicker();
  setupJoystick();
}
/* ---- the create bar: type anything, optionally pick a key (default: the key you stand on) ---- */
const hasKeyInText = (t) => /\b(on|at|in|onto|upon)\s+(?:key\s+|the\s+key\s+)?[a-z]\b/i.test(t) || /\b(here|ahead|north|south|east|west|left|right|up|down)\b/i.test(t);
async function createFromBar() {
  if (!G || !G.st) return; const inp = $('#cText'); let t = inp.value.trim(); if (!t) { inp.focus(); return; }
  if (G.cbKey && !hasKeyInText(t)) t += ` on ${G.cbKey}`;
  const r = E.parseCommand(t, G.st, store.uid); if (!r.act) { toast(r.error || 'Describe what you imagine.', 'bad'); return; }
  const res = await doAct(r.act);
  if (res && res.ok) { inp.value = ''; G.cbKey = null; renderCbar(); if (ex && G.view === 'explore') ex.burst('magic'); }
}
function renderCbar() {
  const el = $('#cWhereT'); if (!el || !G || !G.st) return; const p = me(); if (!p) return;
  el.textContent = G.cbKey ? `On ${G.cbKey}` : `Here · ${p.pos}`; $('#cWhere').classList.toggle('far', !!G.cbKey && G.cbKey !== p.pos);
}
function keyPicker() {
  const p = me(); const rows = D.ROWS || ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  const html = `<p class="muted" style="margin-top:0">Where should it appear? Anywhere on the keyboard — you are at <b>${p.pos}</b>. Z stays a sanctuary.</p><div class="kpick">${rows.map((r) => `<div>${[...r].map((k) => `<button data-k="${k}" class="${k === (G.cbKey || p.pos) ? 'on' : ''} ${k === p.pos ? 'me' : ''}">${k}</button>`).join('')}</div>`).join('')}</div>
    <button class="btn ghost full" id="kHere" style="margin-top:12px">Back to “here” (${p.pos})</button>`;
  openSheet('Create on which key?', html, { onMount: (b) => { b.querySelectorAll('.kpick button').forEach((x) => x.onclick = () => { G.cbKey = x.dataset.k === p.pos ? null : x.dataset.k; closeSheet(); renderCbar(); $('#cText').focus(); }); $('#kHere', b).onclick = () => { G.cbKey = null; closeSheet(); renderCbar(); }; } });
}
function onActClick(e) {
  const b = e.target.closest('[data-a]'); if (!b || !G) return;
  const a = JSON.parse(b.dataset.a); const closeAfter = b.hasAttribute('data-close-after');
  doAct(a).then((r) => { if (r && r.ok && closeAfter) closeSheet(); });
}

/* ---------------- state flow ---------------- */
function onState(st) {
  if (!G) return;
  E.ensureState(st, store.now());
  const first = !G.st; const prevPos = G.st && G.st.players[store.uid] && G.st.players[store.uid].pos; G.st = st;
  if (!st.players[store.uid]) return;
  world.setState(st, store.uid);
  const maxI = st.log.length ? st.log[st.log.length - 1].i : 0; const p = me();
  if (first) {
    G.lastLog = maxI; G.sel = null; world.focus(p.pos, 20);
    const dg = E.digestFor(st, store.uid);
    if (dg.length) setTimeout(() => { if (G && !G.sheetId) showSheet('digest'); }, 600);
    else if (!seenGuide()) setTimeout(() => { if (G && !G.sheetId) guideSheet(); }, 700);
  } else {
    for (const l of st.log) if (l.i > G.lastLog) {
      if (['combat', 'spawn', 'spell', 'build', 'win', 'gather', 'fall', 'raze', 'discover'].includes(l.k) && l.key) world.fx(l.key, l.k === 'raze' ? 'combat' : l.k === 'discover' ? 'win' : l.k);
      const mine = l.u === store.uid;
      if (l.tg === store.uid && l.k === 'raze') toast(l.m, 'bad');
      else if (!mine && ['combat', 'spawn', 'win', 'crown', 'ally', 'fall', 'forge', 'ambush', 'spell', 'event', 'discover'].includes(l.k)) toast(l.m, l.k === 'win' ? 'epic' : l.k === 'combat' || l.k === 'ambush' ? 'bad' : '');
      else if (mine && l.k === 'win') toast(l.m, 'epic');
      if (ex && l.key === p.pos && !mine) ex.burst(l.k === 'combat' || l.k === 'raze' ? 'combat' : 'magic');
      pushFeed(l.m);
    }
    G.lastLog = maxI;
  }
  const myTurn = !st.tn || st.tn.uid === store.uid;
  if (!first && G.wasMine === false && myTurn) { toast('Your turn. Move once, create once.', 'epic'); try { navigator.vibrate && navigator.vibrate(60); } catch { /* ignore */ } }
  G.wasMine = myTurn;
  const np = p.pos;
  if (!first && prevPos && prevPos !== np) { arrivalCard(np); world.focus(np); if (G.view === 'explore' && ex) reloadExplore(G.arrive); G.arrive = null; }
  else if (G.view === 'explore' && ex) ex.update(st, store.now());
  renderAll();
}
function arrivalCard(k) {
  const w = W.WORLD[k]; if (!w) return; const old = $('.arrive'); if (old) old.remove();
  const el = document.createElement('div'); el.className = 'arrive';
  el.innerHTML = `<i style="background-image:url(${assetUrl(W.territoryThumb(k))})"></i><div><small>You arrive in</small><b>${esc(E.regionName(G.st, k))}</b><em>${esc(w.tag)}</em></div>`;
  document.body.appendChild(el); setTimeout(() => el.classList.add('out'), 3200); setTimeout(() => el.remove(), 3800);
}
function pushFeed(m) { const f = $('#feed'); if (!f) return; const d = document.createElement('div'); d.textContent = m; f.appendChild(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 9000); }

function renderAll() { renderHUD(); renderHint(); renderDock(); renderTilePanel(); refreshHighlights(); refreshLiveSheet(); renderCbar(); if (G.view === 'explore') renderCtx(); }

function renderHUD() {
  const st = G.st, p = me(); if (!p) return; const now = store.now();
  $('#tName').textContent = st.name;
  const R = raceOf(p);
  $('#tSub').textContent = `${p.name} the ${R.n}${D.VICTORY[st.set.win] ? ' · ' + D.VICTORY[st.set.win].n : ''}`;
  $('#game').classList.toggle('ex', G.view === 'explore');
  const tn = st.tn || { uid: store.uid, n: 1, mv: 0, cr: 0 }; const mine = tn.uid === store.uid; const cur = st.players[tn.uid];
  $('#game').classList.toggle('waiting', !mine);
  $('#tTxt').textContent = mine ? 'Your turn' : `${cur ? cur.name : '…'}'s turn`;
  $('#turnPill').classList.toggle('mine', mine);
  const slot = (on, label, ic) => `<span class="slot ${on ? 'ready' : 'used'}">${icon(ic)}<b>${label}</b><i>${on ? 'ready' : 'used'}</i></span>`;
  const left = (st.set.turnMs && tn.t) ? Math.max(0, tn.t + st.set.turnMs - now) : 0;
  $('#turnBar').innerHTML = `<span class="rd">Round ${tn.n}</span>` + (mine
    ? `${slot(!tn.mv, 'Move', 'compass')}${slot(!tn.cr, 'Create', 'magic')}<button class="endturn" id="endTurn">End turn</button>`
    : `<span class="wait">${cur && cur.bot ? 'Rivals are playing…' : 'Waiting for ' + esc(cur ? cur.name : 'the next player') + (left ? ' · ' + clock(left) : '')}</span>`)
    + (st.set.turnMs && mine && left ? `<span class="tleft" id="tLeft">${icon('hourglass')}${clock(left)}</span>` : '');
  const et = $('#endTurn'); if (et) et.onclick = () => doAct({ a: 'endturn' });
  const b = $('#banner');
  if (st.crown) {
    const h = st.players[st.crown.uid];
    b.innerHTML = `<div class="banner">${icon('crown')}<span><b>${esc(h ? h.name : '?')}</b> holds the Last Key (${D.GOAL})${st.set.coronationMs ? ' and is crowned if they hold it until their next turn. Stop them.' : '.'}</span></div>`;
  } else b.innerHTML = '';
}
function tick() {
  if (!G || !G.st) return;
  const st = G.st, now = store.now();
  const el = $('#tLeft'); if (el && st.tn && st.set.turnMs) el.lastChild.textContent = clock(Math.max(0, st.tn.t + st.set.turnMs - now));
  if (st.set.turnMs && st.tn && now - st.tn.t > st.set.turnMs + 1500 && !G.ticking && me()) { G.ticking = true; store.act(G.cid, { a: 'tick' }).finally(() => setTimeout(() => { G && (G.ticking = false); }, 4000)); }
}

/* ---------------- "what should I do?" ---------------- */
function pathTo(st, p, target) { // breadth-first search over steps and known passes
  const prev = { [p.pos]: null }; const q = [p.pos]; const fly = E.armyTotals(st, p).fly;
  while (q.length) {
    const k = q.shift(); if (k === target) break;
    for (const r of E.routesFrom(st, p, k)) { if (r.to in prev) continue; const rg = st.regions[r.to]; if (rg.t === 'water' && !fly && !rg.st.some((s) => (D.STRUCTS[s.k] || {}).bridge)) continue; prev[r.to] = k; q.push(r.to); }
  }
  if (!(target in prev)) return null;
  const path = []; let k = target; while (k !== null) { path.unshift(k); k = prev[k]; } return path;
}
function nextHint(st, p, now) {
  const w = st.set.win; const tn = st.tn || {}; const mine = !tn.uid || tn.uid === p.id;
  if (!mine) { const c = st.players[tn.uid]; return { t: `${c ? c.name : 'Another player'} is taking their turn.`, act: null }; }
  if (st.crown && st.crown.uid !== p.id) { const h = st.players[st.crown.uid]; return { t: `${h ? h.name : 'Someone'} holds ${D.GOAL}. Stop them: block the road or send a beast.`, act: () => select(D.GOAL) }; }
  if (tn.mv && tn.cr) return { t: 'Both actions used. End your turn.', act: () => doAct({ a: 'endturn' }) };
  if (p.quest) { const q = p.quest; return { t: `${q.txt} (${q.have}/${q.need})`, act: () => showSheet('journal') }; }
  if (w === 'race') {
    const path = pathTo(st, p, D.GOAL);
    if (p.pos === D.GOAL) return { t: 'You stand on the Last Key. Hold it until your next turn.', act: null };
    if (path) return { t: tn.mv ? `Move used. Create something to help or hinder, then end your turn.` : `Reach the Last Key (${D.GOAL}), ${path.length - 1} step${path.length > 2 ? 's' : ''} away. Tap to go.`, act: () => (tn.mv ? $('#cText').focus() : showSheet('move')) };
    return { t: `The way to ${D.GOAL} is cut off. Create a bridge, a passage, or a spell.`, act: () => $('#cText').focus() };
  }
  if (w === 'conquest') { const n = E.ownedKeys(st, p.id).length; return { t: `Rule ${st.set.goal} territories. You hold ${n}. Create a castle or raise a banner.`, act: () => $('#cText').focus() }; }
  if (w === 'renown') return { t: `Earn ${st.set.goal} renown (${p.renown || 0}). Explore ruins, delve caves, slay monsters.`, act: () => (G.view === 'explore' ? null : enterExplore()) };
  return { t: 'Sandbox: create and reshape the world however you like.', act: () => $('#cText').focus() };
}
function renderHint() {
  const el = $('#hint'); const p = me(); if (!p) return; const h = nextHint(G.st, p, store.now()); G.hintAct = h.act; el.textContent = h.t; el.classList.toggle('tap', !!h.act);
}

/* ---------------- dock (map view) ---------------- */
function renderDock() {
  const items = [['compass', 'Travel', 'move'], ['tree', 'Explore', 'explore'], ['magic', 'Create', 'imagine'], ['sword', 'Fight', 'fight'], ['more', 'More', 'more']];
  $('#dock').innerHTML = items.map(([e, l, id]) => `<button data-d="${id}" class="${id === 'imagine' ? 'hot' : ''}">${icon(e)}<span>${l}</span></button>`).join('');
  document.querySelectorAll('#dock button').forEach((b) => b.onclick = () => dockTap(b.dataset.d));
  $('#hudBot').style.display = G.view === 'map' ? '' : 'none';
}
function dockTap(id) {
  if (id === 'explore') return enterExplore();
  if (id === 'fight') return quickFight();
  showSheet(id);
}
function quickFight() {
  const p = me(), st = G.st; const keys = [p.pos, ...Object.values(D.neighbors(p.pos))];
  for (const k of keys) {
    if (k === D.START) continue;
    const foes = Object.values(st.players).some((q) => q.id !== p.id && q.pos === k && !E.isAlly(st, p.id, q.id)) || st.regions[k].mon.some((m) => !(m.by && E.isAlly(st, m.by, p.id))) || st.regions[k].st.some((s) => !s.by || !E.isAlly(st, s.by, p.id));
    if (foes) return doAct({ a: 'attack', key: k });
  }
  toast('No enemies in reach. Travel closer — or explore to find camps and beasts.', '');
}

async function doAct(action) {
  if (!G) return;
  if (ex && G.view === 'explore' && !action.at && NEEDS_AT.has(action.a)) action.at = ex.getPos();
  const p = me(); const txt = actionText(action, p);
  const r = await store.act(G.cid, action);
  if (!r.ok) { toast(r.error, 'bad'); return r; }
  if (action.a === 'move') { /* the arrival card announces it */ }
  else if (action.a !== 'mode' && action.a !== 'tick' && action.a !== 'pos' && action.a !== 'seen') { G.lastText = txt || G.lastText; toast(r.msg, 'good'); }
  else if (action.a === 'mode') toast(r.msg, 'good');
  return r;
}
function actionText(a, p) {
  const st = G.st;
  switch (a.a) {
    case 'move': { const d = D.dirBetween(p.pos, a.to); return `${d ? D.DIR_EMOJI[d] : '🌀'}${a.to}`; }
    case 'attack': return `⚔️${a.key || p.pos}`;
    case 'summon': return `${(D.CREATURES[a.type] || st.bestiary[a.type] || { e: '✨' }).e}${a.wild ? a.key : ''}`;
    case 'build': return a.kind === 'banner' ? '🚩' : `${(D.STRUCTS[a.kind] || st.bestiary[a.kind] || { e: '🏗️' }).e}`;
    case 'spell': return `${D.SPELLS[a.spell].e}${a.key || ''}`;
    case 'gather': case 'harvest': return '⛏️'; case 'ambush': return '🪤';
    case 'train': return `${D.UNITS[a.type].e}${a.n > 1 ? a.n : ''}`;
    case 'blink': return `🌀${a.to}`;
    case 'ally': return `🤝${(st.players[a.to] || {}).name || ''}`;
    case 'delve': return '🕳️'; case 'search': return '🔍'; case 'investigate': return '🗿';
    default: return '';
  }
}

/* ---------------- "what will this cost?" — the one rule, shown before you commit ---------------- */
function preview(act) {
  const p = me(); if (!G || !G.st || !p) return null;
  if (ex && G.view === 'explore' && !act.at && NEEDS_AT.has(act.a)) act = { ...act, at: ex.getPos() };
  return E.previewAction(G.st, store.uid, act, store.now());
}
function previewLine(pr) {
  if (!pr) return '';
  if (!pr.ok) return `<span class="pv no">${esc(pr.error)}</span>`;
  return `<span class="pv ok">Free</span>`;
}

/* ================================================================== */
/*                         MAP VIEW (layer 1)                          */
/* ================================================================== */
function select(k) {
  if (!G || !G.st || !me()) return;
  if (G.view !== 'map') return;
  G.sel = k; world.focus(k); renderTilePanel(); refreshHighlights(); refreshLiveSheet();
}
function moveInfo(k) {
  const p = me(); if (!E.routesFrom(G.st, p, p.pos).some((r) => r.to === k)) return null;
  const pr = preview({ a: 'move', to: k }); return pr.ok ? { cost: 0 } : { err: pr.error };
}
function refreshHighlights() {
  const p = me(), st = G.st; if (!p || !world) return;
  const moves = E.routesFrom(st, p, p.pos).map((r) => r.to).filter((k) => { const m = moveInfo(k); return m && !m.err; });
  const foes = [p.pos, ...Object.values(D.neighbors(p.pos))].filter((k) => k !== D.START && (Object.values(st.players).some((q) => q.id !== p.id && q.pos === k && !E.isAlly(st, p.id, q.id)) || st.regions[k].mon.some((m) => !(m.by && E.isAlly(st, m.by, p.id)))));
  world.highlight({ sel: G.sel, moves, foes });
}
function poiSummary(r) { return (r.po || []).map((x) => { const i = D.poiInfo(x); return `<span class="tag">${i.e} ${esc(i.n)}</span>`; }).join(''); }
function renderTilePanel() {
  const el = $('#tilep'); const k = G.sel; $('#game').classList.toggle('tile', !!(k && G.view === 'map'));
  if (!k || G.view !== 'map') { el.innerHTML = ''; return; }
  const st = G.st, p = me(), r = st.regions[k], T = D.TERRAIN[r.t]; const dd = D.dist(p.pos, k);
  const here = Object.values(st.players).filter((q) => q.pos === k);
  const own = E.regionOwner(st, k);
  const tags = [
    ...r.st.map((s) => { const d = E.structDef(st, s.k); return `<span class="tag" style="border-color:${(st.players[s.by] || {}).color || '#888'}">${d.e} ${esc(d.n)} <small class="muted">${fmt(s.hp)}hp</small></span>`; }),
    ...r.mon.map((m) => { const d = E.unitDef(st, m.k); return `<span class="tag" style="border-color:#ff6b7f">${d.e} ${esc(d.n)} <small class="muted">${fmt(m.hp)}hp${m.by ? ' · ' + esc(ownerName(st, m.by)) : ''}</small></span>`; }),
    ...here.map((q) => `<span class="tag" style="border-color:${q.color}">${raceOf(q).e} ${esc(q.name)} <small class="muted">⚔️${E.powerOf(st, q)}</small></span>`),
    poiSummary(r),
  ].join('');
  const acts = []; const mi = moveInfo(k);
  const route = E.routesFrom(st, p, p.pos).find((x) => x.to === k);
  if (mi && !mi.err) acts.push(`<button class="btn" data-a="${aj({ a: 'move', to: k })}">${route.via === 'pass' ? '🕳️ Hidden path' : D.DIR_EMOJI[D.dirBetween(p.pos, k)] + ' Go here'}${r.mon.some((m) => !m.by) ? ' ⚠️' : ''}</button>`);
  else if (mi && mi.err) acts.push(`<button class="btn ghost" disabled>🚫 ${esc(mi.err.slice(0, 48))}</button>`);
  if (k === p.pos) acts.push(`<button class="btn" id="bEnter">🌲 Explore inside</button>`);
  if (dd <= 1 && k !== D.START && k !== p.pos) acts.push(`<button class="btn ghost" data-a="${aj({ a: 'attack', key: k })}">⚔️ Attack</button>`);
  if (dd >= 1 && dd <= 2 && k !== D.START && k !== D.GOAL) acts.push(`<button class="btn ghost" id="bMagicHere">🔮 Reshape land</button>`);
  if (dd >= 1 && dd <= 2 && k !== D.START) acts.push(`<button class="btn ghost" id="bUnleash">🐉 Unleash a beast</button>`);
  const portals = (kk) => st.regions[kk].st.some((s) => (D.STRUCTS[s.k] || {}).portal && E.isAlly(st, s.by, p.id));
  if (k !== p.pos && portals(k) && portals(p.pos)) acts.push(`<button class="btn" data-a="${aj({ a: 'portal', to: k })}">🚪 Portal</button>`);
  const wd = W.WORLD[k];
  el.innerHTML = `<div class="tilep"><div class="tp-art" style="background-image:linear-gradient(180deg,rgba(10,9,24,0) 30%,rgba(10,9,24,.92)),url(${assetUrl(W.territoryArt(k))})"><button class="x" id="tpX" aria-label="Close">✕</button><b class="tp-k">${k}</b><h4>${esc(E.regionName(st, k))}</h4><small>${T.e} ${T.n}${r.t !== wd.terrain ? ' · reshaped' : ''} · ${esc(wd.tag)}</small></div>
    <div class="tp-b">${r.dc ? `<p>📜 “${esc(r.dc)}”</p>` : `<p class="muted mini lore">${esc(wd.lore)}</p>`}<p class="muted mini">${own ? 'Ruled by ' + esc(ownerName(st, own)) + ' · ' : ''}${r.st.length}/4 buildings</p>
    <div class="tags">${tags || '<span class="muted mini">Open land.</span>'}</div><div class="acts">${acts.join('')}</div></div></div>`;
  $('#tpX').onclick = () => { G.sel = null; renderTilePanel(); refreshHighlights(); };
  const en = $('#bEnter'); if (en) en.onclick = () => enterExplore();
  const m = $('#bMagicHere'); if (m) m.onclick = () => showSheet('magic');
  const u = $('#bUnleash'); if (u) u.onclick = () => showSheet('summon');
}

/* ================================================================== */
/*                      EXPLORE VIEW (layer 2)                         */
/* ================================================================== */
function exitsFor(st, p) { return Object.entries(D.neighbors(p.pos)).map(([dir, to]) => ({ dir, to, via: 'step' })); }
function enterExplore(at = null) {
  if (!G || !G.st || !me()) return;
  const p = me(); G.view = 'explore'; G.sel = null; closeSheet();
  world.pause(); $('#stage').style.visibility = 'hidden'; $('#exui').hidden = false; $('#exstage').style.display = 'block';
  if (ex) { ex.destroy(); ex = null; }
  try {
    ex = new Explore3D($('#exstage'), { onNear: onNear, onGate: onGate, onAction: () => ctxRun(0), onMove: (pos) => { store.act(G.cid, { a: 'pos', at: pos }); } });
    ex.attachMinimap($('#mini'));
    ex.load(G.st, p.pos, store.uid, { at, exits: exitsFor(G.st, p) });
  } catch (e) { console.error(e); toast('Couldn’t start 3D exploration on this device — staying on the map.', 'bad'); leaveExplore(); return; }
  $('#exname').textContent = `📍 ${E.regionName(G.st, p.pos)} · ${D.TERRAIN[G.st.regions[p.pos].t].n}`;
  renderAll();
  if (!G.exTip) { G.exTip = 1; toast('Drag to look around. Use the stick to walk. The big button does the right thing.', ''); }
}
function reloadExplore(dir) {
  const p = me(); const at = dir ? entryPoint(dir) : null;
  ex.load(G.st, p.pos, store.uid, { at, exits: exitsFor(G.st, p) });
  $('#exname').textContent = `📍 ${E.regionName(G.st, p.pos)} · ${D.TERRAIN[G.st.regions[p.pos].t].n}`;
}
function leaveExplore() {
  if (!G) return; const pos = ex && ex.getPos();
  if (ex) { ex.destroy(); ex = null; }
  G.view = 'map'; G.near = null; $('#exui').hidden = true; $('#exstage').style.display = 'none'; $('#stage').style.visibility = '';
  if (world) { world.resume(); world.focus(me().pos, 15); }
  if (pos) store.act(G.cid, { a: 'pos', at: pos });
  renderAll();
}
async function onGate(exit) {
  if (!G || !me()) return; const from = me().pos;
  const r = await doAct({ a: 'move', to: exit.to });
  if (!r || !r.ok || me().pos === from) { if (ex) { const p = ex.getPos(); ex.pos = [p[0] * 0.8, p[1] * 0.8]; ex.target = null; } return; }
  G.arrive = exit.dir; // onState (already delivered) reloads the explorer; make sure when it was a bit late
  if (ex && ex.key !== me().pos) { reloadExplore(exit.dir); G.arrive = null; renderAll(); }
}
function onNear(top, list) { if (!G) return; G.near = top; G.nearList = list || []; renderCtx(); }

const NODE = { tree: ['🌳', 'Chop tree'], log: ['🪵', 'Saw log'], crop: ['🌾', 'Forage grain'], ore: ['⛏️', 'Mine ore'], crystal: ['💎', 'Cut crystal'], shroom: ['🍄', 'Pick glowshroom'], seam: ['🪙', 'Pan gold'], ice: ['🧊', 'Chip ice'], pearl: ['🦪', 'Dive for pearls'], treasure: ['☄️', 'Claim meteor treasure'] };
function ctxItems() {
  if (!G || !G.st || !me()) return []; const out = [];
  for (const n of (G.nearList || []).slice(0, 4)) {
    if (n.type === 'node') { if (out.some((o) => o.nk === n.node.k)) continue; const [e, l] = NODE[n.node.k] || ['✋', 'Harvest']; out.push({ nk: n.node.k, e, l, act: { a: 'harvest', node: n.id }, off: n.depleted ? 'Regrowing…' : '', fx: { kind: 'gather', x: n.x, z: n.z } }); }
    else if (n.type === 'mon') { const d = E.unitDef(G.st, n.mon.k) || {}; out.push({ e: '⚔️', l: `Fight ${d.n || 'beast'}`, act: { a: 'attack', key: G.st.players[store.uid].pos }, fx: { kind: 'combat', x: n.x, z: n.z } }); }
    else if (n.type === 'pass') { const known = E.passKnown(G.st, me(), n.poi.pass); const other = n.poi.pass.a === ex.key ? n.poi.pass.b : n.poi.pass.a; out.push(known ? { e: '🕳️', l: `Take hidden path → ${other}`, act: { a: 'move', to: other } } : { e: '🔍', l: 'Search the strange rock', act: { a: 'search' }, fx: { kind: 'discover', x: n.x, z: n.z } }); }
    else if (n.type === 'poi') { const po = n.poi.po; const i = D.poiInfo(po); const lab = { village: 'Enter village', camp: 'Raider camp', cave: 'Explore cave', ruin: 'Investigate ruin', stronghold: 'Approach stronghold' }[n.poi.k]; out.push({ e: i.e, l: lab, sheet: n.poi.k === 'village' ? 'village' : 'place', arg: n.poi.id }); }
    else if (n.type === 'plot' && !out.some((o) => o.sheet === 'build')) out.push({ e: '🏗️', l: 'Build here', sheet: 'build' });
  }
  return out;
}
function renderCtx() {
  const el = $('#ctx'); if (!el || G.view !== 'explore') return; const items = ctxItems(); G.ctx = items;
  if (!items.length) { el.innerHTML = `<div class="ctxhint">Walk up to something — trees, caves, villages, beasts…</div>`; return; }
  el.innerHTML = items.map((it, i) => {
    const pr = it.act ? preview(it.act) : null;
    return `<button class="ctxbtn ${i === 0 ? 'main' : 'sub'} ${it.off || (pr && !pr.ok) ? 'dim' : ''}" data-ci="${i}"><span class="ce">${it.e}</span><span class="cl"><b>${esc(it.l)}</b>${it.off ? `<small>${it.off}</small>` : pr ? `<small>${pr.ok ? '' + (pr.cost && Object.keys(pr.cost).length ? ' ' + costText(pr.cost) : '') : esc(pr.error.slice(0, 40))}</small>` : ''}</span></button>`;
  }).join('');
  el.querySelectorAll('.ctxbtn').forEach((b) => b.onclick = () => ctxRun(+b.dataset.ci));
}
async function ctxRun(i) {
  const it = (G.ctx || [])[i]; if (!it || G.sheetId) return;
  if (it.sheet) { G.arg = it.arg || null; return showSheet(it.sheet); }
  const r = await doAct({ ...it.act });
  if (r && r.ok && ex) { if (it.fx) { ex.burst(it.fx.kind, it.fx.x, it.fx.z); ex.pop(r.msg.length < 16 ? r.msg : '✔', it.fx.x, it.fx.z); } }
}
function setupJoystick() {
  const joy = $('#joy'), knob = $('i', joy); let id = null, cx = 0, cy = 0; const R = 46;
  const set = (e) => { let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > R) { dx = dx / d * R; dy = dy / d * R; } knob.style.transform = `translate(${dx}px,${dy}px)`; if (ex) ex.setInput(dx / R, -dy / R); };
  joy.addEventListener('pointerdown', (e) => { id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e); e.preventDefault(); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; if (ex) ex.setInput(0, 0); };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
}

/* ================================================================== */
/*                              SHEETS                                */
/* ================================================================== */
const LIVE = new Set(['between', 'move', 'build', 'magic', 'army', 'summon', 'allies', 'more', 'village', 'place', 'journal', 'energy']);
function showSheet(id) { G.sheetId = id; renderSheet(); }
function refreshLiveSheet() { if (G && G.sheetId && LIVE.has(G.sheetId) && !document.activeElement.matches('input,select,textarea')) renderSheet(); }

function renderSheet() {
  const id = G.sheetId, st = G.st, p = me(); if (!p) return;
  const S = sheets[id]; if (!S) return;
  const out = S(st, p);
  const prev = G.sheetId; openSheet(out.title, out.html, { tall: out.tall, onMount: out.mount }); G.sheetId = prev;
}
const banner = (art, title, sub) => art ? `<div class="banner-art" style="background-image:linear-gradient(180deg,rgba(8,10,28,0) 35%,rgba(8,10,28,.88)),url(${assetUrl('places/' + art)})"><h3>${title}</h3><small>${sub || ''}</small></div>` : `<div class="banner-art plain"><h3>${title}</h3><small>${sub || ''}</small></div>`;
const actBtn = (act, label, cls = 'btn gold', close = true) => { const pr = preview(act); const bad = pr && !pr.ok; return `<button class="${cls} full" ${bad ? 'disabled' : ''} data-a="${aj(act)}" ${close ? 'data-close-after' : ''}>${label}</button><div class="pvrow">${previewLine(pr)}</div>`; };

const sheets = {
  between: (st, p) => {
    const id = G.arg; const pr = W.betweenPair(id) || ['?', '?']; const sites = (st.between && st.between[id]) || [];
    const near = pr.some((k) => D.dist(p.pos, k) <= 1);
    const list = sites.map((x) => `<div class="it"><span style="font-size:26px">${x.e || '✦'}</span><div class="grow"><b>${esc(x.n)}</b><br><small class="muted">${esc((W.SITE_KINDS[x.k] || {}).n || '')} · founded by ${esc(ownerName(st, x.by))}${x.d ? ' · “' + esc(x.d) + '”' : ''}</small></div></div>`).join('');
    const kinds = Object.entries(W.SITE_KINDS).map(([k, v]) => { const act = { a: 'found', between: id, kind: k }; const pv = preview(act); return `<button class="card-btn" ${pv && !pv.ok ? 'disabled' : ''} data-found="${k}"><span class="big">${v.e}</span><b>${esc(v.n)}</b><small>${pv && pv.ok ? previewLine(pv) : esc((pv && pv.error || v.d).slice(0, 60))}</small></button>`; }).join('');
    return { title: '✦ The Borderland', tall: true, html: `<p class="muted" style="margin-top:0"><b>${esc(E.regionName(st, pr[0]))}</b> ↔ <b>${esc(E.regionName(st, pr[1]))}</b><br>The space between territories is part of the world. Found something new here — it <b>expands</b> the map; the original 26 never change. (${sites.length}/${W.SITE_CAP} sites)</p>
      ${list ? `<div class="list">${list}</div>` : ''}${near && sites.length < W.SITE_CAP ? `<h4 class="sh">Found something</h4><label class="f" style="margin-top:0">Name it</label><input id="fn" maxlength="24" placeholder="e.g. The Glass Meridian"><label class="f">A line of lore (optional)</label><input id="ft" maxlength="80" placeholder="Who lives there? What does it want?"><div class="grid" style="margin-top:10px">${kinds}</div>` : `<p class="muted">${near ? 'This borderland is full.' : 'Travel to one of these two territories to found something here.'}</p>`}`,
      mount: (b) => b.querySelectorAll('[data-found]').forEach((x) => x.onclick = async () => { const r = await doAct({ a: 'found', between: id, kind: x.dataset.found, name: $('#fn', b).value, text: $('#ft', b).value }); if (r && r.ok) { if (world) world.fx(pr[0], 'found'); closeSheet(); } }) };
  },
  more: () => ({ title: 'More', html: `<div class="grid">${[['🔮', 'Magic', 'magic'], ['🛡️', 'Army', 'army'], ['🐉', 'Summon', 'summon'], ['📜', 'Journal', 'journal'], ['📖', 'Chronicle', 'chronicle'], ['👤', 'Profile', 'profile'], ['✍️', 'Forge', 'forge'], ['🤝', 'Allies', 'allies'], ['⌨️', 'Text play', 'text'], ['🪤', 'Ambush', 'ambush'], ['🔄', 'My realms', 'realms'], ['❓', 'How to play', 'guide']].map(([e, l, id]) => `<button class="card-btn" data-go="${id}"><span class="big">${e}</span><b>${l}</b></button>`).join('')}</div>`,
    mount: (b) => b.querySelectorAll('[data-go]').forEach((x) => x.onclick = () => { const g = x.dataset.go; if (g === 'ambush') { closeSheet(); doAct({ a: 'ambush' }); } else if (g === 'guide') { closeSheet(); guideSheet(); } else showSheet(g); }) }),

  move: (st, p) => {
    const n = D.neighbors(p.pos);
    const cell = (d) => { const k = n[d]; if (!k) return '<div></div>'; const mi = moveInfo(k); const r = st.regions[k]; const mon = r.mon.some((m) => !m.by);
      return `<button ${mi && mi.err ? 'disabled' : ''} data-a="${aj({ a: 'move', to: k })}" data-close-after><b>${D.DIR_EMOJI[d]}</b>${k} ${D.TERRAIN[r.t].e}<small>${mi && mi.err ? 'blocked' : ''}${mon ? ' ⚠️' : ''}</small><small class="nm">${esc(E.regionName(st, k).slice(0, 14))}</small></button>`; };
    const passes = E.routesFrom(st, p, p.pos).filter((r) => r.via === 'pass').map((r) => { const mi = moveInfo(r.to); return `<div class="it"><span style="font-size:24px">🕳️</span><div class="grow"><b>${esc(r.name)}</b><br><small class="muted">to ${r.to} · ${esc(E.regionName(st, r.to))}</small></div><button ${mi && mi.err ? 'disabled' : ''} data-a="${aj({ a: 'move', to: r.to })}" data-close-after>Go</button></div>`; }).join('');
    const path = st.set.win === 'race' ? pathTo(st, p, D.GOAL) : null; const nxt = path && path[1];
    return { title: `🧭 Travel from ${p.pos}`, html: `<div class="dpad"><div></div>${cell('up')}<div></div>${cell('left')}<div class="mid">📍<small>${p.pos}</small></div>${cell('right')}<div></div>${cell('down')}<div></div></div>
      ${nxt ? `<button class="btn gold full" style="margin-top:12px" data-a="${aj({ a: 'move', to: nxt })}" data-close-after>🏁 Next step toward ${D.GOAL}: ${nxt}</button>` : ''}
      ${passes ? `<h4 class="sh">Hidden paths you know</h4><div class="list">${passes}</div>` : ''}
      <p class="muted mini" style="text-align:center">One key at a time, and moving is free. Tap a key on the map for details. Explore inside a territory to find secret passages that skip whole regions.</p>` };
  },

  build: (st, p) => {
    const r = st.regions[p.pos];
    const own = E.regionOwner(st, p.pos);
    const items = [...Object.entries(D.STRUCTS), ...Object.entries(st.bestiary).filter(([, v]) => v.type === 'structure')];
    const html = `<p class="muted" style="margin-top:0">Building at <b>${esc(E.regionName(st, p.pos))}</b> (${p.pos}) · ${r.st.length}/${D.CONF.SLOTS} slots${own ? ` · ruled by <b>${esc(ownerName(st, own))}</b>` : ' · unclaimed'}</p><div class="grid">` + items.map(([k, d]) => {
      const pr = preview({ a: 'build', kind: k });
      return `<button class="card-btn" ${pr && !pr.ok ? 'disabled' : ''} data-a="${aj({ a: 'build', kind: k })}" data-close-after><span class="big">${d.e}</span><b>${esc(d.n)}</b><small>${pr && pr.ok ? previewLine(pr) : costChips(d.cost, p)}</small><small class="muted">${esc(d.d || (d.custom ? 'Your creation' : ''))}</small>${pr && !pr.ok ? `<i class="warn">${esc(pr.error)}</i>` : ''}</button>`;
    }).join('') + '</div>';
    return { title: '🏗️ Build', html };
  },

  magic: (st, p) => {
    const tgt = G.sel && D.dist(p.pos, G.sel) <= 2 ? G.sel : p.pos;
    const sacred = tgt === D.START || tgt === D.GOAL;
    const html = `<p class="muted" style="margin-top:0">Target: <b>Key ${tgt}</b> (${D.TERRAIN[st.regions[tgt].t].n}). Tap another key within 2 steps to retarget.</p><div class="grid">` +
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
      <h4 style="margin:10px 0 4px">Upgrades</h4><div class="grid">${up('atk', '⚔️ Strength')}${up('hp', '🛡️ Toughness')}</div>
      <h4 style="margin:12px 0 4px">Train troops <small class="muted">${home ? 'ready' : 'only at Z or your own keys'}</small></h4><div class="list">${tr}</div>` };
  },

  summon: (st, p) => {
    const sel = G.sel && G.sel !== p.pos ? G.sel : null;
    const roost = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'roost'); const reach = roost ? 3 : 2;
    const can = sel && D.dist(p.pos, sel) <= reach && sel !== D.START;
    const list = [...D.SUMMONABLE.map((k) => [k, D.CREATURES[k]]), ...Object.entries(st.bestiary).filter(([, v]) => v.type === 'creature')];
    return { title: '🐉 Summon', html: `<p class="muted" style="margin-top:0"><b>Tame</b> a beast to fight beside you, or <b>unleash</b> it on a key within ${reach} steps${can ? ` — <b class="good">target: ${sel}</b>` : ' (tap a key on the map to choose a target)'}. Wild beasts ambush anyone who enters — except you and your allies.</p><div class="grid">` +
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
      return `<div class="it"><i style="width:12px;height:12px;border-radius:50%;background:${q.color}"></i><div class="grow"><b>${(D.RACES[q.race] || {}).e || ''} ${esc(q.name)}</b> ${ally ? '🤝' : ''}<br><small class="muted">at ${q.pos} · ⚔️${E.powerOf(st, q)} · ${q.wins ? '🏆' + q.wins : 'no crowns yet'}</small></div>${gift}${btn}</div>`;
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

  imagine: (st, p) => {
    const mine = []; for (const k of D.KEYS) { const r = st.regions[k]; for (const m of r.mon) { const d = st.bestiary[m.k]; if (d && d.cr && d.by === p.id) mine.push({ k, e: d.e, n: d.n, hp: Math.round(m.hp), kind: 'mon' }); } for (const x of r.st) { const d = st.bestiary[x.k]; if (d && d.cr && x.by === p.id) mine.push({ k, e: d.e, n: d.n, hp: x.hp, kind: 'st' }); } for (const w of (r.wip || [])) if (w.by === p.id) mine.push({ k, e: '🏗️', n: `${w.n} (${w.done}/${w.need})`, kind: 'wip' }); }
    const army = Object.entries(p.army).filter(([t]) => st.bestiary[t] && st.bestiary[t].cr).map(([t, n]) => `${st.bestiary[t].e} ${esc(st.bestiary[t].n)}${n > 1 ? ' ×' + n : ''}`);
    const ex = ['summon a stone golem that guards the pass', 'create a forest with a river and an abandoned castle', 'raise an army of skeletons', 'a loyal ancient fire dragon with four wings', 'open a portal to another dimension', 'turn the river into lava', 'create a mountain range blocking the route', 'create a plague that infects the wolf', 'create an antidote'];
    return { title: '✨ Imagine', tall: true, html: `<p class="muted" style="margin-top:0"><b>Imagination is the resource.</b> Describe it in your own words — nothing to pay. Your limits are your turn, the <i>scale</i> of the idea and its <i>consequences</i>. Add “on F” to create on another key. Mastery: <b>${CR.masteryTitle(p)}</b>.</p>
      <textarea id="im" rows="3" maxlength="280" placeholder="summon a massive stone golem that breaks a passage through the mountain…" style="width:100%;font-size:16px"></textarea>
      <div class="pvrow" id="impv" style="min-height:22px"></div>
      <div class="row"><button class="btn gold" id="imgo" style="flex:3">✨ Make it real</button><button class="btn ghost" id="imrn" style="flex:1">🎲</button></div>
      <pre id="imout" style="white-space:pre-wrap;font:14px/1.45 system-ui,sans-serif;margin:10px 0;color:#cfd4ff"></pre>
      <h4 class="sh">💡 Try</h4><div class="emojis" id="imex">${ex.map((x) => `<button style="width:auto;padding:6px 10px;font-size:13px;text-align:left">${esc(x)}</button>`).join('')}</div>
      <h4 class="sh">🌍 Yours in the world</h4>${mine.length || army.length ? mine.map((x) => `<div class="it"><span>${x.e}</span><div class="grow"><b>${esc(x.n)}</b> <small class="muted">at ${x.k}${x.kind === 'wip' ? '' : ' · ' + x.hp + ' HP'}</small></div></div>`).join('') + (army.length ? `<div class="it"><span>🎖️</span><div class="grow">With you: ${army.join(', ')}</div></div>` : '') : '<p class="muted mini">Nothing yet. Imagine something.</p>'}
      <p class="muted" style="font-size:13px">Also try: <i>befriend the golem · negotiate with the dragon · inspect the wolf · collapse the passage · continue · attack the barrier</i>. <a href="manual.html#imagine" target="_blank">Full guide</a>.</p>`,
      mount: (b) => {
        const ta = $('#im', b); let t0;
        const pv = () => { clearTimeout(t0); t0 = setTimeout(() => { const txt = ta.value.trim(); if (!txt) { $('#impv', b).textContent = ''; return; } const r = E.parseCommand(txt, G.st, store.uid); if (!r.act) { $('#impv', b).textContent = '❌ ' + (r.error || ''); return; } const x = E.previewAction(G.st, store.uid, r.act, store.now()); $('#impv', b).innerHTML = x.ok ? `Possible. Free.` : `❌ ${esc(x.error)}`; }, 250); };
        ta.oninput = pv;
        $('#imgo', b).onclick = async () => { const txt = ta.value.trim(); if (!txt) return; const r = E.parseCommand(txt, G.st, store.uid); if (!r.act) { $('#imout', b).textContent = '❌ ' + (r.error || 'Try “summon…”'); return; } const res = await doAct(r.act); $('#imout', b).textContent = res.ok ? res.msg : '❌ ' + res.error; if (res.ok) { ta.value = ''; $('#impv', b).textContent = ''; } };
        $('#imrn', b).onclick = () => { ta.value = ex[Math.floor(Math.random() * ex.length)]; pv(); };
        b.querySelectorAll('#imex button').forEach((x) => x.onclick = () => { ta.value = x.textContent; pv(); ta.focus(); });
        ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#imgo', b).click(); } };
      } };
  },

  text: (st, p) => ({ title: '⌨️ Text Commands', tall: true, html: `<p class="muted" style="margin-top:0">Same game, played in emoji — exactly like over SMS. Type a command, or tap a quick move.</p>
    <div class="emojis" id="qm">${Object.entries(D.neighbors(p.pos)).map(([d, k]) => `<button style="width:auto;padding:0 12px;font-size:16px">${D.DIR_EMOJI[d]}${k}</button>`).join('')}<button style="width:auto;padding:0 12px;font-size:16px">⛏️</button><button style="width:auto;padding:0 12px;font-size:16px">🪤</button><button style="width:auto;padding:0 12px;font-size:16px">status</button></div>
    <div class="row"><input id="ti" placeholder="➡️X   ⚔️X   build castle   summon a stone golem that guards the pass" autocapitalize="off" autocomplete="off" style="flex:4"><button class="btn" id="tg" style="flex:1;padding:12px">Send</button></div>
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

  chat: () => ({ title: '💬 Realm Chat & Log', tall: true, html: `<div class="tabs"><button data-t="chat" class="${G.tab === 'chat' ? 'on' : ''}">Chat</button><button data-t="log" class="${G.tab === 'log' ? 'on' : ''}">Activity</button></div><div id="cbody"></div>`,
    mount: (b) => { b.querySelectorAll('.tabs button').forEach((x) => x.onclick = () => { G.tab = x.dataset.t; renderSheet(); }); refreshChat(b); } }),


  village: (st, p) => {
    const r = st.regions[p.pos]; const po = (r.po || []).find((x) => x.id === G.arg) || (r.po || []).find((x) => x.k === 'village'); if (!po) return { title: 'Village', html: '<p class="muted">There is no village here.</p>' };
    const i = D.poiInfo(po); const news = st.hist.slice(-4).reverse();
    const q = p.quest;
    const resSel = (id, def) => `<select id="${id}">${Object.entries(D.RES).map(([k, v]) => `<option value="${k}" ${k === def ? 'selected' : ''}>${v.e} ${v.n}</option>`).join('')}</select>`;
    return { title: `${i.e} ${esc(i.n)}`, tall: true, html: `${banner(i.art, esc(i.n), esc(i.d))}
      <h4 class="sh">📜 Quest</h4>${q ? `<div class="quest"><b>${esc(q.txt)}</b><div class="pbar"><i style="width:${Math.min(100, q.have / q.need * 100)}%"></i></div><small class="muted">${q.have}/${q.need} · reward ${costText({ ...q.rw, renown: undefined })} +${q.rw.renown}⭐</small><button class="btn ghost" style="margin-top:8px" data-a="${aj({ a: 'quest', op: 'abandon' })}">Abandon quest</button></div>` : actBtn({ a: 'quest', op: 'accept', poi: po.id }, '🙋 Ask the villagers for work', 'btn gold', false)}
      <h4 class="sh">🤝 Trade </h4>
      <div class="row" style="gap:6px">${resSel('tg', 'wood')}<span style="flex:0">→</span>${resSel('tr', 'gold')}<select id="tn" style="flex:.6">${[5, 10, 20, 40].map((n) => `<option ${n === 10 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div id="tpv" class="pvrow"></div><button class="btn full" id="tgo">Trade</button>
      <h4 class="sh">🗣️ Rumors</h4>${news.length ? news.map((h) => `<div class="logline">${esc(h.m)}</div>`).join('') : '<p class="muted mini">All quiet in the realm.</p>'}`,
      mount: (b) => {
        const act = () => ({ a: 'trade', give: $('#tg', b).value, get: $('#tr', b).value, n: +$('#tn', b).value });
        const upd = () => { const pr = preview(act()); $('#tpv', b).innerHTML = previewLine(pr); $('#tgo', b).disabled = !pr || !pr.ok; };
        b.querySelectorAll('select').forEach((s) => s.onchange = upd); upd();
        $('#tgo', b).onclick = async () => { const r2 = await doAct(act()); if (r2 && r2.ok && ex) ex.pop('🤝'); };
      } };
  },

  place: (st, p) => {
    const r = st.regions[p.pos]; const po = (r.po || []).find((x) => x.id === G.arg); if (!po) return { title: 'Place', html: '<p class="muted">Nothing here.</p>' };
    const i = D.poiInfo(po); let body = '';
    if (po.k === 'camp') { const gs = (po.g || []).map((g) => `${(D.CREATURES[g.k] || {}).e || '👾'}`).join(' '); body = `<p>${(po.g || []).length ? `Guards: <b>${gs}</b>` : 'The camp is empty. Raiders return later.'}</p>${actBtn({ a: 'raid', poi: po.id }, '⚔️ Raid the camp')}`; }
    else if (po.k === 'cave') body = `<div class="pbar"><i style="width:${(po.d || 0) / 3 * 100}%"></i></div><p class="muted mini">Depth ${po.d || 0} of 3 — each level is harder, and pays better. Refills after a day.</p>${actBtn({ a: 'delve', poi: po.id }, '🕳️ Delve deeper')}`;
    else if (po.k === 'ruin') body = `<p>${po.f ? `Plundered by <b>${esc(ownerName(st, po.f))}</b>.` : 'Untouched. The first to investigate keeps the spoils (and may find a relic).'}</p>${actBtn({ a: 'investigate', poi: po.id }, '🗿 Investigate the ruin')}`;
    else if (po.k === 'stronghold') {
      const c = r.st.find((s) => s.k === 'castle'); const lord = c && c.by && st.players[c.by]; const guards = r.mon.filter((m) => !m.by);
      body = `<p>${lord ? `Held by <b style="color:${lord.color}">${esc(lord.name)}</b>${E.isAlly(st, lord.id, p.id) ? ' — your ally. Troops can muster here.' : '.'}` : 'A neutral fortress, held by ancient guardians.'} ${c ? `<small class="muted">${fmt(c.hp)} HP</small>` : ''}</p>${guards.length ? `<p>Guardians: ${guards.map((m) => (D.CREATURES[m.k] || {}).e || '👾').join(' ')}</p>` : ''}
        ${c && !(c.by && E.isAlly(st, c.by, p.id)) ? actBtn({ a: 'attack', key: p.pos }, guards.length ? '⚔️ Fight the guardians' : '🏰 Lay siege to the castle', 'btn gold', false) : '<p class="muted mini">Claim it by defeating its guardians, then sieging the castle.</p>'}`;
    }
    return { title: `${i.e} ${esc(i.n)}`, html: `${banner(i.art, esc(i.n), esc(i.d))}${body}` };
  },

  journal: (st, p) => {
    const q = p.quest; const passes = (st.passes || []).filter((x) => E.passKnown(st, p, x));
    return { title: '📜 Journal', html: `<h4 class="sh" style="margin-top:0">Current quest</h4>${q ? `<div class="quest"><b>${esc(q.txt)}</b><div class="pbar"><i style="width:${Math.min(100, q.have / q.need * 100)}%"></i></div><small class="muted">${q.have}/${q.need}</small></div>` : '<p class="muted">No quest. Ask the villagers for work in any 🏘️ village.</p>'}
      <h4 class="sh">Your legend</h4><div class="stats"><div><b>${p.renown || 0}</b><small>⭐ Renown</small></div><div><b>${p.kills || 0}</b><small>🗡️ Slain</small></div><div><b>${p.found || 0}</b><small>🔎 Secrets</small></div><div><b>${E.ownedKeys(st, p.id).length}</b><small>🏰 Territories</small></div></div>
      <h4 class="sh">Hidden paths found</h4>${passes.length ? passes.map((x) => `<div class="logline">🕳️ <b>${esc(x.n)}</b>: ${x.a} ⇄ ${x.b}</div>`).join('') : '<p class="muted mini">None yet. Look for cracked rocks with a purple shimmer while exploring.</p>'}` };
  },

  chronicle: (st) => {
    const ICON = { war: '⚔️', build: '🏗️', raze: '🔥', spell: '🔮', event: '☄️', discover: '🔎', ally: '🤝', crown: '👑', win: '🏆', join: '🚪', forge: '✨', decree: '📜', info: '🌍' };
    let era = null; let html = '';
    for (const h of st.hist.slice().reverse()) { if (h.era !== era) { era = h.era; html += `<h4 class="sh">Era ${era}</h4>`; } html += `<div class="logline" ${h.key ? `data-key="${h.key}"` : ''}>${ICON[h.k] || '•'} ${esc(h.m)}</div>`; }
    return { title: '📖 Chronicle of the realm', tall: true, html: `<p class="muted mini" style="margin-top:0">Everything that permanently changed the world. Tap an entry to see where on the map.</p>${html || '<p class="muted">The story has just begun.</p>'}`,
      mount: (b) => b.querySelectorAll('[data-key]').forEach((x) => x.onclick = () => { closeSheet(); if (G.view === 'explore') leaveExplore(); select(x.dataset.key); }) };
  },

  profile: (st, p) => {
    const R = raceOf(p); const a = E.armyTotals(st, p);
    return { title: `${R.e} ${esc(p.name)}`, tall: true, html: `<div class="profile"><div class="pic" style="background-image:url(${assetUrl('races/' + R.img)})"></div><div><h3 style="margin:0">${esc(R.n)}</h3><p class="muted mini" style="margin:2px 0">${esc(R.role)}</p><p class="mini">${esc(R.d)}</p></div></div>
      <ul class="perks">${R.perks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="stats"><div><b>${E.powerOf(st, p)}</b><small>⚔️ Power</small></div><div><b>${p.renown || 0}</b><small>⭐ Renown</small></div><div><b>${p.kills || 0}</b><small>🗡️ Slain</small></div><div><b>${p.wins || 0}</b><small>🏆 Crowns</small></div></div>
      <h4 class="sh">Army</h4><div class="tags">${Object.entries(p.army).map(([t, n]) => { const u = E.unitDef(st, t) || {}; return `<span class="tag">${u.e || '?'} ${esc(u.n || t)} ×${n}</span>`; }).join('')}</div>` };
  },

  energy: (st, p) => {
    const tn = st.tn || {}; const laws = [['Imagination is the resource', 'Nothing you create or move costs gold, wood or energy. Describe it and it can exist.'], ['One move, one creation', 'Each turn you may move to one place and create one thing, on any key. Then the turn passes.'], ['Scale has consequences', 'A mountain range is harder to raise than a campfire, and a dragon has a will of its own.'], ['Everything is real', 'What you make is shared with every player. It has strengths, weaknesses and an owner others can fight, befriend or outwit.'], ['Possibility, not permission', 'Renown and mastery unlock grander things to imagine, never the right to try.']];
    return { title: 'Turns and the Five Laws', tall: true, html: `<p style="margin-top:0">Round <b>${tn.n || 1}</b>. ${tn.uid === p.id ? 'It is <b>your turn</b>.' : 'Waiting for <b>' + esc((st.players[tn.uid] || {}).name || 'another player') + '</b>.'}</p>
      <div class="laws">${laws.map(([t, d], i) => `<div class="law"><span>${i + 1}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>
      <p class="muted mini">Type “summon a dragon on F” to hinder a rival on another key. With no key named, it appears where you stand. ${st.set.turnMs ? 'Idle players are skipped when the turn timer runs out.' : 'This realm has no turn timer.'}</p>` };
  },

  realms: () => ({ title: '🔄 My realms', html: '<div id="rl" class="list"><small class="muted">Loading…</small></div><button class="btn ghost full" style="margin-top:10px" id="rlHome">🏠 Back to lobby</button>', mount: (b) => {
    $('#rlHome', b).onclick = () => { location.hash = '#/'; };
    store.listMine((arr) => { const el = $('#rl'); if (!el) return; el.innerHTML = arr.map((c) => `<div class="camp ${c.cid === G.cid ? 'cur' : ''}" data-cid="${esc(c.cid)}"><i class="av" style="background-image:url(${assetUrl((D.RACES[c.race] || D.RACES.human).img)})"></i><div class="grow"><b>${esc(c.name)}</b><br><small>${c.mode === 'solo' ? 'Solo' : 'Shared'} · ${esc(c.code || '')}</small></div><span>${c.cid === G.cid ? '●' : '▶'}</span></div>`).join(''); el.querySelectorAll('.camp').forEach((n) => n.onclick = () => { closeSheet(); location.hash = '#/c/' + encodeURIComponent(n.dataset.cid); }); });
  } }),

  digest: (st, p) => {
    const dg = E.digestFor(st, store.uid);
    return { title: '🌅 While you were away…', html: `<div>${dg.map((l) => `<div class="logline ${l.k === 'raze' ? 'bad' : ''}">${esc(l.m)}</div>`).join('') || '<p class="muted">Quiet times.</p>'}</div><button class="btn gold full" style="margin-top:12px" data-close>Continue</button>` };
  },

  menu: (st, p) => ({ title: esc(st.name), tall: true, html: `<div class="card" style="margin-top:0"><b>Invite friends</b><p class="muted" style="margin:4px 0">Code <b style="font-size:22px;letter-spacing:.2em;color:var(--gold)">${esc(st.set.code || '—')}</b></p><div class="row"><button class="btn ghost" id="mCopy">📋 Copy invite link</button><button class="btn ghost" id="mShare">📤 Share</button></div>
      ${st.set.host === store.uid ? `<button class="btn ghost full" style="margin-top:8px" data-a="${aj({ a: 'lock', on: !st.set.locked })}">${st.set.locked ? '🔓 Open realm to new heroes' : '🔒 Close realm to new heroes'}</button>` : ''}</div>
    <div class="card"><b>Goal</b><p class="muted" style="font-size:14px;margin:4px 0">${D.VICTORY[st.set.win] ? D.VICTORY[st.set.win].e + ' <b>' + D.VICTORY[st.set.win].n + '</b> — ' + esc(D.VICTORY[st.set.win].d) : ''}${st.set.win === 'race' && st.set.coronationMs ? ` Hold ${D.GOAL} for ${clock(st.set.coronationMs)} to be crowned.` : ''}${st.set.goal && st.set.win !== 'race' && st.set.win !== 'sandbox' ? ` Target: <b>${st.set.goal}</b>.` : ''}</p>
      ${st.legends.length ? '<b>🏆 Legends</b>' + st.legends.slice().reverse().map((l) => `<div class="logline">Era ${l.era}: <b style="color:${l.color}">${esc(l.name)}</b> ${(D.RACES[l.race] || {}).e || ''}</div>`).join('') : ''}</div>
    <div class="card"><b>The rules of the world</b><p class="muted" style="font-size:14px;margin:4px 0">Nothing costs anything. Each turn you may <b>move once</b> and <b>create once</b>, on any key. Anything possible in the world can be imagined; the limits are your actions, the scale of the idea and the consequences.</p></div>
    <div class="grid" style="margin-top:6px"><button class="card-btn" data-go="energy"><span class="big">⚖️</span><b>Turns and laws</b></button><button class="card-btn" data-go="chronicle"><span class="big">📖</span><b>Chronicle</b></button><button class="card-btn" data-go="realms"><span class="big">🔄</span><b>My realms</b></button><button class="card-btn" data-go="text"><span class="big">⌨️</span><b>Text play</b></button></div>
    <div class="row" style="margin-top:10px"><a class="btn ghost" style="text-align:center;text-decoration:none;color:inherit" href="#/settings">⚙︎ Settings</a><a class="btn ghost" style="text-align:center;text-decoration:none;color:inherit" href="manual.html" target="_blank">📖 Manual</a><a class="btn ghost" style="text-align:center;text-decoration:none;color:inherit" href="#/">🏠 Lobby</a></div>`,
    mount: (b) => {
      const link = location.href.split('#')[0] + '#/c/' + encodeURIComponent(G.cid);
      $('#mCopy', b).onclick = async () => { try { await navigator.clipboard.writeText(`Join my Zeetapee realm! Code ${st.set.code}\n${link}`); toast('Invite copied ✔', 'good'); } catch { toast(link); } };
      $('#mShare', b).onclick = async () => { if (navigator.share) try { await navigator.share({ title: 'Zeetapee: The Last Key', text: `Join my realm — code ${st.set.code}`, url: link }); } catch { /* cancelled */ } else $('#mCopy', b).click(); };
      b.querySelectorAll('[data-go]').forEach((x) => x.onclick = () => showSheet(x.dataset.go));
    } }),
};

/* ---------------- first-run guide ---------------- */
function guideSheet() {
  const goal = G && G.st ? G.st.set.win : 'race';
  const slides = [
    ['🗺️', 'Two layers, one world', 'The <b>map</b> shows the 26 permanent territories of the original landscape — three rows, just like your keyboard. Pick where to go. Tap <b>🌲 Explore</b> to walk around <i>inside</i> a territory — find villages, caves, ruins, monsters and secret paths.'],
    ['🎯', 'Your goal', goal === 'race' ? `Be first to the <b>Last Key (${D.GOAL})</b> and hold it. The line at the top of the screen always tells you the next thing to do.` : goal === 'conquest' ? 'Rule enough territories. Claim land with a 🚩 banner or build a castle. The top line tracks your progress.' : goal === 'renown' ? 'Earn ⭐ renown by exploring, fighting and building. The top line tracks your progress.' : 'No ending — build, explore and reshape the world with friends.'],
    ['🧭', 'Take turns', 'Tap <b>Travel</b> and pick a direction. Moving is free: one key per turn. You can also tap any key on the map.'],
    ['🕹️', 'Explore', 'Drag the stick to walk, drag the screen to look around. Walk up to something and the <b>big button</b> does the right thing: chop, mine, talk, fight, build. Walk to a glowing archway to cross into the next territory.'],
    ['⚖️', 'Everything follows the same rules', 'Nothing costs anything. On your turn you may move once and create once, on any key — even to hinder a rival. Your changes (castles, bridges, floods, dragons) stay for everyone, forever.'],
  ];
  let i = 0;
  const html = () => `<div class="guide"><div class="gi">${slides[i][0]}</div><h3>${slides[i][1]}</h3><p>${slides[i][2]}</p><div class="dots">${slides.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="row"><button class="btn ghost" id="gp" ${i === 0 ? 'disabled' : ''}>Back</button><button class="btn gold" id="gn">${i === slides.length - 1 ? 'Let’s play!' : 'Next'}</button></div></div>`;
  const draw = () => { const el = openSheet('How to play', html(), { onMount: (b) => { $('#gp', b).onclick = () => { i--; draw(); }; $('#gn', b).onclick = () => { if (i === slides.length - 1) { setGuide(); closeSheet(); } else { i++; draw(); } }; } }); if (G) G.sheetId = 'guide'; return el; };
  draw();
}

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

