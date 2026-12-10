// Zeetapee storage layer. Two interchangeable backends:
//   FirebaseStore — real-time multiplayer (needs js/firebase-config.js filled in)
//   LocalStore    — local sandbox in this browser (open two tabs = two players, plus a rival bot)
// Both expose the exact same methods, so the UI never cares which one it talks to.

import * as E from './engine.js';
import { PLAYER_COLORS, BOT_NAMES } from './data.js';

const FB_VER = '10.14.1';
const rid = (n = 5) => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const seed32 = () => (Math.random() * 4294967296) >>> 0;

export async function createStore() {
  let cfg = null;
  try { cfg = (await import('./firebase-config.js')).firebaseConfig; } catch (e) { /* no config file */ }
  const configured = cfg && cfg.apiKey && !/PASTE|YOUR/i.test(cfg.apiKey) && cfg.databaseURL;
  const store = configured ? new FirebaseStore(cfg) : new LocalStore();
  await store.init();
  return store;
}

const BOT_RACES = ['orc', 'drow', 'dwarf', 'tiefling'];
function addBots(st, n, now) {
  for (let i = 0; i < n; i++) E.addPlayer(st, 'bot-' + rid(4), BOT_NAMES[i % BOT_NAMES.length], PLAYER_COLORS[(i + 1) % PLAYER_COLORS.length], now, { bot: true, race: BOT_RACES[i % BOT_RACES.length] });
}

/* ======================= Firebase ======================= */
class FirebaseStore {
  constructor(cfg) { this.cfg = cfg; this.kind = 'online'; this.offset = 0; }
  async init() {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    const [app, auth, db] = await Promise.all([
      import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js'),
    ]);
    this.fb = { ...app, ...auth, ...db };
    this.app = app.initializeApp(this.cfg);
    this.auth = auth.getAuth(this.app);
    this.db = db.getDatabase(this.app);
    const user = await new Promise((res) => {
      const off = auth.onAuthStateChanged(this.auth, (u) => { off(); res(u); });
    });
    this.user = user || (await auth.signInAnonymously(this.auth)).user;
    this.uid = this.user.uid;
    this.name = localStorage.getItem('zp:name') || this.user.displayName || '';
    db.onValue(db.ref(this.db, '.info/serverTimeOffset'), (s) => { this.offset = s.val() || 0; });
  }
  now() { return Date.now() + this.offset; }
  get isGuest() { return this.user.isAnonymous; }
  setName(n) { this.name = n; localStorage.setItem('zp:name', n); }

  async signInGoogle() {
    const { GoogleAuthProvider, linkWithPopup, signInWithPopup } = this.fb;
    const prov = new GoogleAuthProvider();
    try { const r = await linkWithPopup(this.auth.currentUser, prov); this.user = r.user; }
    catch (e) {
      if (e.code === 'auth/credential-already-in-use' || e.code === 'auth/email-already-in-use') {
        const r = await signInWithPopup(this.auth, prov); this.user = r.user; this.uid = r.user.uid;
      } else throw e;
    }
  }

  listMine(cb) {
    const { ref, onValue } = this.fb;
    return onValue(ref(this.db, `users/${this.uid}/camps`), (s) => {
      const v = s.val() || {};
      cb(Object.entries(v).map(([cid, x]) => ({ cid, ...x })).sort((a, b) => (b.t || 0) - (a.t || 0)));
    });
  }

  async createCampaign(o) {
    const { ref, push, update, get } = this.fb;
    const cid = push(ref(this.db, 'campaigns')).key;
    let code = rid(5);
    for (let i = 0; i < 5; i++) { if (!(await get(ref(this.db, `codes/${code}`))).exists()) break; code = rid(5); }
    const now = this.now();
    const st = E.newCampaign({ name: o.name, seed: seed32(), win: o.win, coronationMs: o.coronationMs, turnMs: o.turnMs, goal: o.goal, mode: o.mode || 'multi', host: this.uid, now });
    st.set.max = o.mode === 'solo' ? 1 + (o.bots || 0) : (o.max || 8); st.set.code = code;
    E.addPlayer(st, this.uid, o.player.name, o.player.color, now, { race: o.player.race });
    addBots(st, o.bots || 0, now);
    const u = {};
    u[`campaigns/${cid}/meta`] = { name: st.name, code, owner: this.uid, created: now };
    u[`campaigns/${cid}/members/${this.uid}`] = { name: o.player.name, t: now };
    u[`campaigns/${cid}/state`] = JSON.stringify(st);
    u[`codes/${code}`] = cid;
    u[`users/${this.uid}/camps/${cid}`] = { name: st.name, code, t: now, race: o.player.race, mode: st.set.mode };
    await update(ref(this.db), u);
    return cid;
  }

  async getMeta(cid) { const { ref, get } = this.fb; const s = await get(ref(this.db, `campaigns/${cid}/meta`)); return s.exists() ? s.val() : null; }
  async isMember(cid) { const { ref, get } = this.fb; return (await get(ref(this.db, `campaigns/${cid}/members/${this.uid}`))).exists(); }
  async findByCode(code) {
    const { ref, get } = this.fb;
    const s = await get(ref(this.db, `codes/${String(code).trim().toUpperCase()}`));
    if (!s.exists()) throw new Error('No campaign with that code.');
    return s.val();
  }

  async join(cid, player) {
    const { ref, get, set, runTransaction } = this.fb;
    const meta = await get(ref(this.db, `campaigns/${cid}/meta`));
    if (!meta.exists()) throw new Error('Campaign not found.');
    await set(ref(this.db, `campaigns/${cid}/members/${this.uid}`), { name: player.name, t: this.now() });
    let err = null;
    await runTransaction(ref(this.db, `campaigns/${cid}/state`), (cur) => {
      if (cur === null) return cur;
      const st = JSON.parse(cur);
      E.ensureState(st, this.now());
      if (!st.players[this.uid]) {
        if (st.set.locked) { err = 'The founder has closed this realm to new heroes.'; return; }
        if (Object.values(st.players).filter((p) => !p.bot).length >= (st.set.max || 8)) { err = 'This realm is full.'; return; }
        E.addPlayer(st, this.uid, player.name, player.color, this.now(), { race: player.race });
      }
      return JSON.stringify(st);
    });
    if (err) throw new Error(err);
    await set(ref(this.db, `users/${this.uid}/camps/${cid}`), { name: meta.val().name, code: meta.val().code, t: this.now(), race: player.race });
  }

  subscribe(cid, h) {
    const { ref, onValue, query, limitToLast } = this.fb;
    const u1 = onValue(ref(this.db, `campaigns/${cid}/state`), (s) => {
      const v = s.val(); if (v) h.state(JSON.parse(v));
    }, (e) => h.error && h.error(e));
    const u2 = onValue(query(ref(this.db, `campaigns/${cid}/chat`), limitToLast(60)), (s) => {
      const out = []; s.forEach((c) => { out.push(c.val()); }); h.chat && h.chat(out);
    }, () => {});
    return () => { u1(); u2(); };
  }

  async act(cid, action) {
    const { ref, runTransaction } = this.fb;
    let result = { ok: false, error: 'The realm is busy — try again.' };
    const now = this.now();
    try {
      await runTransaction(ref(this.db, `campaigns/${cid}/state`), (cur) => {
        if (cur === null) return cur;
        const st = JSON.parse(cur);
        const r = E.applyAction(st, this.uid, action, now);
        result = r;
        if (!r.ok) return; // abort
        if (!['pos', 'seen', 'lock', 'mode'].includes(action.a)) E.runBots(st, now);
        return JSON.stringify(st);
      });
    } catch (e) { return { ok: false, error: 'Connection problem: ' + e.message }; }
    return result;
  }

  async forget(cid) { const { ref, remove } = this.fb; await remove(ref(this.db, `users/${this.uid}/camps/${cid}`)); }
  async sendChat(cid, text) {
    const { ref, push, serverTimestamp } = this.fb;
    await push(ref(this.db, `campaigns/${cid}/chat`), { u: this.uid, n: this.name, x: String(text).slice(0, 280), t: serverTimestamp() });
  }
}

/* ======================= Local sandbox ======================= */
class LocalStore {
  constructor() { this.kind = 'local'; this.listeners = new Set(); }
  async init() {
    this.uid = sessionStorage.getItem('zp:uid');
    if (!this.uid) { this.uid = 'L' + rid(8); sessionStorage.setItem('zp:uid', this.uid); }
    this.name = localStorage.getItem('zp:name') || '';
    this.bc = ('BroadcastChannel' in window) ? new BroadcastChannel('zeetapee') : null;
    const ping = () => this.listeners.forEach((f) => f());
    if (this.bc) this.bc.onmessage = ping;
    window.addEventListener('storage', ping);
  }
  now() { return Date.now(); }
  get isGuest() { return true; }
  setName(n) { this.name = n; localStorage.setItem('zp:name', n); }
  async signInGoogle() { throw new Error('Google sign-in needs the online (Firebase) setup.'); }
  _idx() { try { return JSON.parse(localStorage.getItem('zp:camps') || '{}'); } catch { return {}; } }
  _load(cid) { const s = localStorage.getItem('zp:c:' + cid); return s ? JSON.parse(s) : null; }
  _save(cid, rec) { localStorage.setItem('zp:c:' + cid, JSON.stringify(rec)); this.bc && this.bc.postMessage(cid); this.listeners.forEach((f) => f()); }

  listMine(cb) {
    const f = () => cb(Object.entries(this._idx()).map(([cid, x]) => ({ cid, ...x })).sort((a, b) => (b.t || 0) - (a.t || 0)));
    this.listeners.add(f); f(); return () => this.listeners.delete(f);
  }
  async createCampaign(o) {
    const cid = 'local-' + rid(6), code = rid(5), now = this.now();
    const st = E.newCampaign({ name: o.name, seed: seed32(), win: o.win, coronationMs: o.coronationMs, turnMs: o.turnMs, goal: o.goal, mode: o.mode || 'multi', host: this.uid, now });
    st.set.max = o.mode === 'solo' ? 1 + (o.bots || 0) : (o.max || 8); st.set.code = code;
    E.addPlayer(st, this.uid, o.player.name, o.player.color, now, { race: o.player.race });
    addBots(st, o.bots === undefined ? 1 : o.bots, now);
    this._save(cid, { st, chat: [] });
    const idx = this._idx(); idx[cid] = { name: st.name, code, t: now, race: o.player.race, mode: st.set.mode }; localStorage.setItem('zp:camps', JSON.stringify(idx));
    return cid;
  }
  async getMeta(cid) { const r = this._load(cid); return r ? { name: r.st.name, code: r.st.set.code } : null; }
  async isMember(cid) { const r = this._load(cid); return !!(r && r.st.players[this.uid]); }
  async findByCode(code) {
    const hit = Object.entries(this._idx()).find(([, x]) => x.code === String(code).trim().toUpperCase());
    if (!hit) throw new Error('No local campaign with that code (local sandbox only sees this browser).');
    return hit[0];
  }
  async join(cid, player) {
    const rec = this._load(cid); if (!rec) throw new Error('Campaign not found.');
    E.ensureState(rec.st, this.now());
    if (!rec.st.players[this.uid]) {
      if (rec.st.set.locked) throw new Error('The founder has closed this realm to new heroes.');
      E.addPlayer(rec.st, this.uid, player.name, player.color, this.now(), { race: player.race });
    }
    this._save(cid, rec);
    const idx = this._idx(); idx[cid] = { name: rec.st.name, code: rec.st.set.code, t: this.now(), race: player.race }; localStorage.setItem('zp:camps', JSON.stringify(idx));
  }
  subscribe(cid, h) {
    let lastS = '', lastC = '';
    const f = () => {
      const rec = this._load(cid); if (!rec) return;
      const s = JSON.stringify(rec.st); if (s !== lastS) { lastS = s; h.state(rec.st); }
      const c = JSON.stringify(rec.chat); if (c !== lastC) { lastC = c; h.chat && h.chat(rec.chat); }
    };
    this.listeners.add(f); f();
    const iv = setInterval(f, 1500);
    return () => { this.listeners.delete(f); clearInterval(iv); };
  }
  async act(cid, action) {
    const rec = this._load(cid); if (!rec) return { ok: false, error: 'Campaign missing.' };
    const now = this.now();
    const r = E.applyAction(rec.st, this.uid, action, now);
    if (r.ok && !['pos', 'seen', 'lock', 'mode'].includes(action.a)) E.runBots(rec.st, now);
    if (r.ok) this._save(cid, rec);
    return r;
  }
  async forget(cid) { const idx = this._idx(); delete idx[cid]; localStorage.setItem('zp:camps', JSON.stringify(idx)); this.listeners.forEach((f) => f()); }
  async sendChat(cid, text) {
    const rec = this._load(cid); if (!rec) return;
    rec.chat.push({ u: this.uid, n: this.name, x: String(text).slice(0, 280), t: this.now() });
    rec.chat = rec.chat.slice(-60); this._save(cid, rec);
  }
}
