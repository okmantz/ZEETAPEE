// Zeetapee: The Last Key — pure rules engine.
// No DOM, no network. The same code runs in the browser, in Firebase transactions,
// in the local sandbox, and in Node tests. State is plain JSON.
//
// THE ONE RULE (applies to every action, so players can try almost anything):
//   1. Is it possible?  (terrain, ownership, what actually exists where you stand)
//   2. Are you in reach? (your key or a neighbour; inside a territory: close enough to touch)
//   3. Can you pay?      (⚡ energy + resources, shown BEFORE you commit via previewAction)
// If any answer is "no", nothing changes and you get a plain-language reason.

import {
  KEYS, POS, START, GOAL, TERRAIN, STRUCTS, UNITS, CREATURES, SPELLS, CONF, AP_COST,
  TRAINABLE, PLAYER_COLORS, PLAYER_EMOJI, RACES, RACE_KEYS, CAVES, VICTORY, QUEST_TEXT,
  neighbors, step, dist, genName, hashStr,
} from './data.js';
import { genLocal, near, rng as seededRng } from './local.js';
import * as CRE from './creation.js';
import { WORLD, SITE_KINDS, SITE_CAP, SITE_AP, betweenPair } from './world.js';

export class GameError extends Error {}
const fail = (m) => { throw new GameError(m); };

/* ---------- utilities ---------- */
export function rnd(st) { // seeded, state-stored RNG so transactions are deterministic
  let s = (st.rs = (st.rs + 0x6D2B79F5) | 0);
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (st, arr) => arr[Math.floor(rnd(st) * arr.length)];
export const clone = (o) => JSON.parse(JSON.stringify(o));
const pairKey = (a, b) => [a, b].sort().join('|');
export const isAlly = (st, a, b) => a === b || !!st.allies[pairKey(a, b)];
/** A castle is the built-in 🏰 or any imagined structure flagged castle (a "fortress", "citadel"…). */
export const isCastle = (st, k) => k === 'castle' || !!(st.bestiary && st.bestiary[k] && st.bestiary[k].castle);
const cleanText = (s, n) => String(s || '').replace(/[<>&"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const firstGlyph = (s) => { const a = Array.from(String(s || '').trim()); return a.length ? a.slice(0, 2).join('') : ''; };
const EMO = { gold: '🪙', wood: '🪵', stone: '🪨', mana: '✨' };
const fmtCost = (c) => Object.entries(c).map(([k, v]) => `${v}${EMO[k]}`).join(' ');
const M = (p) => (RACES[p.race] || {}).m || {};          // race modifiers
const R2 = (n) => Math.round(n * 100) / 100;

export const plain = (m) => String(m == null ? '' : m).replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '').replace(/\s{2,}/g, ' ').replace(/^\s+|\s+$/g, '');
function log(st, uid, k, key, m, now, tg) {
  m = plain(m);
  const e = { i: st.nid++, t: now, u: uid || null, k, key: key || null, m };
  if (tg) e.tg = tg;
  st.log.push(e);
  if (st.log.length > CONF.LOG_MAX) st.log.splice(0, st.log.length - CONF.LOG_MAX);
}
// The Chronicle: the permanent history of the campaign (never trimmed as fast as the live log).
function hist(st, k, m, key, now) {
  m = plain(m);
  st.hist.push({ t: now, k, m, key: key || null, era: st.era });
  if (st.hist.length > CONF.HIST_MAX) st.hist.splice(0, st.hist.length - CONF.HIST_MAX);
}
function gain(p, n) { p.renown = (p.renown || 0) + n; }

/* ---------- definitions lookups (base + custom "forged" things) ---------- */
export function unitDef(st, t) {
  return UNITS[t] || CREATURES[t] || (st.bestiary[t] && st.bestiary[t].type === 'creature' ? st.bestiary[t] : null);
}
export function structDef(st, k) {
  return STRUCTS[k] || (st.bestiary[k] && st.bestiary[k].type === 'structure' ? st.bestiary[k] : null);
}
export function regionName(st, key) {
  const r = st.regions[key]; if (r && r.n) return r.n;
  if (WORLD[key]) return WORLD[key].name;   // the 26 original territories keep their permanent names
  return genName(st.seed, key, r ? r.t : 'meadow');
}

/* ---------- campaign creation ---------- */
export function pathExists(regions) {
  const seen = new Set([START]); const q = [START];
  while (q.length) {
    const k = q.shift();
    if (k === GOAL) return true;
    for (const n of Object.values(neighbors(k))) {
      if (seen.has(n)) continue;
      const r = regions[n];
      if (r.t === 'water' && !r.st.some((s) => s.k === 'bridge')) continue;
      seen.add(n); q.push(n);
    }
  }
  return false;
}

export function newCampaign({ name, seed, win = 'race', coronationMs = 1, goal = null, mode = 'multi', host = null, turnMs = 0, now = Date.now() }) {
  const st = {
    v: 2, name: cleanText(name, 40) || 'Untitled Realm', seed: seed >>> 0, rs: seed >>> 0, era: 1,
    set: { win, coronationMs, turnMs, goal: goal || (VICTORY[win] || {}).def || 0, mode, host, locked: false }, created: now, players: {}, regions: {}, bestiary: {},
    allies: {}, prop: {}, crown: null, legends: [], log: [], hist: [], passes: [], nid: 1, wt: now,
  };
  // THE ORIGINAL LANDSCAPE: every campaign shares the same 26 permanent territories (see js/world.js).
  for (const k of KEYS) st.regions[k] = { t: WORLD[k].terrain, st: [], mon: [], n: null, dc: null, po: [] };
  st.between = {};
  seedMonsters(st, 6);
  seedWorld(st);
  log(st, null, 'info', null, `🌍 The realm of ${st.name} awakens. ${win === 'race' ? `Race to ${GOAL}!` : (VICTORY[win] || {}).d || ''}`, now);
  hist(st, 'info', `The realm of ${st.name} was born.`, null, now);
  return st;
}

function seedMonsters(st, n) {
  const types = ['wolf', 'troll', 'giant', 'wolf', 'dragon', 'troll'];
  const cand = KEYS.filter((k) => k !== START && k !== GOAL && dist(START, k) > 2 && st.regions[k].t !== 'water' && !st.regions[k].st.length);
  for (let i = 0; i < n && cand.length; i++) {
    const k = cand.splice(Math.floor(rnd(st) * cand.length), 1)[0];
    let type = types[i % types.length];
    if (type === 'dragon' && dist(START, k) < 6) type = 'giant';
    if (st.regions[k].mon.length === 0) { const m = newMonster(st, type, null); m.rm = 1; st.regions[k].mon.push(m); } // rm: wanders the world
  }
}
function newMonster(st, type, by) {
  const d = unitDef(st, type);
  return { id: 'm' + st.nid++, k: type, hp: d.hp, by: by || null };
}
function guardsFor(d) { return d >= 6 ? [{ k: 'wolf', hp: 40 }, { k: 'troll', hp: 120 }] : d >= 4 ? [{ k: 'wolf', hp: 40 }, { k: 'wolf', hp: 40 }] : [{ k: 'wolf', hp: 40 }]; }

/* Places of interest + hidden passes. Seeded from the campaign seed with its own RNG,
   so existing campaigns can be upgraded without disturbing their dice. */
function seedWorld(st) {
  const R = seededRng(hashStr('world|' + st.seed));
  const choose = (arr) => arr[Math.floor(R() * arr.length)];
  const taken = new Set([START, GOAL]);
  const cands = (pred) => KEYS.filter((k) => !taken.has(k) && st.regions[k].t !== 'water' && (!pred || pred(k, st.regions[k])));
  const take = (pred) => { let c = cands(pred); if (!c.length) c = cands(); if (!c.length) return null; const k = choose(c); taken.add(k); return k; };
  let id = 1; const add = (k, po) => { if (!k) return; st.regions[k].po = st.regions[k].po || []; st.regions[k].po.push({ id: 'p' + (id++), ...po }); };
  add(take((k, r) => dist(START, k) >= 1 && dist(START, k) <= 3 && (r.t === 'meadow' || r.t === 'forest')), { k: 'village', v: 0 });
  add(take((k) => dist(START, k) >= 3), { k: 'village', v: 1 });
  add(take((k) => dist(START, k) >= 4), { k: 'village', v: 2 });
  for (let i = 0; i < 3; i++) { const k = take((kk) => dist(START, kk) >= 3); if (k) add(k, { k: 'camp', g: guardsFor(dist(START, k)), t: 0 }); }
  for (let i = 0; i < 3; i++) {
    const k = take(); if (!k) break; const t = st.regions[k].t;
    const v = t === 'mountain' ? choose(['mine', 'forge']) : t === 'tundra' ? 'halls' : t === 'forest' ? 'crystal' : choose(['crystal', 'halls']);
    add(k, { k: 'cave', v, d: 0, t: 0 });
  }
  for (let i = 0; i < 2; i++) add(take(), { k: 'ruin', f: null });
  const sk = take((k, r) => (r.t === 'mountain' || r.t === 'tundra') && dist(START, k) >= 4) || take((k) => dist(START, k) >= 4);
  if (sk) {
    add(sk, { k: 'stronghold', v: Math.floor(R() * 3) });
    const r = st.regions[sk];
    r.st.push({ id: 's' + st.nid++, k: 'castle', hp: 150, by: null });
    if (!r.mon.some((m) => !m.by)) r.mon.push(newMonster(st, 'giant', null));
  }
  // hidden passes: one that shortcuts toward the Last Key, one anywhere
  const land = KEYS.filter((k) => st.regions[k].t !== 'water' && k !== START && k !== GOAL);
  const names = ['Smuggler’s Gap', 'The Hollow Way', 'Serpent Stair', 'Dwarf-road', 'Whisper Tunnel'];
  const tryPass = (pred) => {
    for (let n = 0; n < 200; n++) {
      const a = choose(land), b = choose(land);
      if (a !== b && dist(a, b) >= 3 && dist(a, b) <= 6 && (!pred || pred(a, b)) && !st.passes.some((p) => p.a === a || p.b === a || p.a === b || p.b === b)) { st.passes.push({ a, b, k: {}, n: names[st.passes.length % names.length] }); return true; }
    }
    return false;
  };
  tryPass((a, b) => dist(START, a) <= 3 && dist(GOAL, b) <= 3 && dist(START, a) < dist(START, b));
  tryPass();
  st.poSeeded = 1;
}

/** Upgrade older saves (v1 campaigns) in place. Cheap when already current. */
export function ensureState(st, now = Date.now()) {
  if (!st.between) st.between = {};
  initTurns(st, now);
  if (st.v >= 2 && st.poSeeded) return st;
  st.v = 3; st.passes = st.passes || []; st.hist = st.hist || []; st.set = st.set || {};
  if (st.set.goal === undefined) st.set.goal = (VICTORY[st.set.win] || {}).def || 0;
  if (st.set.locked === undefined) st.set.locked = false;
  if (st.set.cr === undefined) st.set.cr = true;
  if (!st.set.mode) st.set.mode = 'multi';
  if (!st.set.host) st.set.host = Object.keys(st.players)[0] || null;
  for (const r of Object.values(st.regions)) r.po = r.po || [];
  if (!st.poSeeded) seedWorld(st);
  for (const p of Object.values(st.players)) { p.race = p.race || 'human'; p.renown = p.renown || 0; p.quest = p.quest || null; p.seen = p.seen || 0; }
  st.wt = st.wt || now;
  return st;
}

export function addPlayer(st, uid, name, color, now = Date.now(), opts = {}) {
  if (st.players[uid]) return st.players[uid];
  const idx = Object.keys(st.players).length;
  const race = RACES[opts.race] ? opts.race : RACE_KEYS[Math.floor(rnd(st) * RACE_KEYS.length)];
  const RC = RACES[race];
  const res = { gold: 40, wood: 30, stone: 20, mana: 20 }; const army = { hero: 1, soldier: 3 };
  for (const [k, v] of Object.entries(RC.start.res || {})) res[k] += v;
  for (const [k, v] of Object.entries(RC.start.army || {})) army[k] = (army[k] || 0) + v;
  st.players[uid] = {
    id: uid, name: cleanText(name, 16) || 'Wanderer', race, emoji: PLAYER_EMOJI[idx % PLAYER_EMOJI.length], color: color || PLAYER_COLORS[idx % PLAYER_COLORS.length],
    pos: START, prev: null, lp: null, res, army, up: { atk: 0, hp: 0 }, ap: CONF.START_AP, apT: now, lastAct: now,
    mode: 'quick', amb: null, kills: 0, wins: 0, settled: now, joined: now, bot: !!opts.bot, renown: 0, quest: null, seen: 0, found: 0,
  };
  if (!st.set.host && !opts.bot) st.set.host = uid;
  log(st, uid, 'info', START, `🚪 ${st.players[uid].name} the ${RC.n} enters the realm at ${START}.`, now);
  hist(st, 'join', `${st.players[uid].name} the ${RC.n} joined the realm.`, START, now);
  st.players[uid].seen = st.nid - 1;
  initTurns(st, now);
  return st.players[uid];
}

/* ---------- action points ("energy") ---------- */
export function capOf(p) { return p.mode === 'saga' ? CONF.SAGA_CAP : CONF.QUICK_CAP; }
export function apOf(p, now) {
  const dt = Math.max(0, now - p.apT);
  let gain2;
  if (p.mode === 'saga') {
    const fastDt = Math.max(0, Math.min(now, p.lastAct + CONF.SAGA_WINDOW) - p.apT);
    gain2 = fastDt / CONF.SAGA_MS + (dt - fastDt) / CONF.QUICK_MS;
  } else gain2 = dt / CONF.QUICK_MS;
  const cap = capOf(p);
  return p.ap >= cap ? p.ap : Math.min(cap, p.ap + gain2);
}
export function sagaActive(p, now) { return p.mode === 'saga' && now < p.lastAct + CONF.SAGA_WINDOW; }
function regen(p, now) { p.ap = apOf(p, now); p.apT = now; }
function spend() { /* The Zeetapee Principle: imagination is the resource. Nothing is paid for. */ }

/* ---------- resources ---------- */
export function canAfford() { return true; }
function pay() { /* free */ }
function scaleCost(cost, f) {
  const o = {}; for (const [k, v] of Object.entries(cost)) o[k] = Math.max(1, Math.ceil(v * f)); return o;
}
function settle(st, p, now) { p.settled = now; }
export function incomePerHour(st, uid) {
  const out = { gold: 0, wood: 0, stone: 0, mana: 0 };
  for (const r of Object.values(st.regions)) for (const s of r.st) {
    if (s.by !== uid) continue; const d = structDef(st, s.k);
    if (d && d.inc) for (const [k, v] of Object.entries(d.inc)) out[k] += v;
  }
  return out;
}
const gatherMult = (p, res) => 1 + (M(p).gatherAll || 0) + ((M(p).gather || {})[res] || 0);

/* ---------- region helpers ---------- */
export function regionOwner(st, key) {
  const r = st.regions[key];
  const c = r.st.find((s) => isCastle(st, s.k) && s.by);
  return (c || r.st.find((s) => s.by) || {}).by || null;
}
export function ownedKeys(st, uid) { return KEYS.filter((k) => regionOwner(st, k) === uid); }
function hasBridge(r) { return r.st.some((s) => (structDef2(s)).bridge); }
function structDef2(s) { return STRUCTS[s.k] || s.cd || {}; }
function defBonus(st, key, forId) {
  const r = st.regions[key]; let d = (TERRAIN[r.t] || {}).def || 0;
  for (const s of r.st) {
    const sd = structDef(st, s.k);
    if (sd && sd.def && s.by && isAlly(st, s.by, forId)) d += sd.def;
  }
  return Math.min(0.7, d);
}
export function armyTotals(st, p) {
  let atk = 0, hp = 0, fly = false; const m = M(p);
  for (const [t, n] of Object.entries(p.army)) {
    const u = unitDef(st, t); if (!u || n <= 0) continue;
    const am = 1 + 0.1 * p.up.atk + (m.atkAll || 0) + ((m.atk || {})[t] || 0), hm = 1 + 0.1 * p.up.hp + (m.hp || 0);
    atk += n * u.atk * am; hp += n * u.hp * hm;
    if (u.fly) fly = true;
  }
  return { atk, hp, fly };
}
export function powerOf(st, p) { const a = armyTotals(st, p); return Math.round(a.atk + a.hp / 4); }
const monsterTotals = (st, mons) => {
  let atk = 0, hp = 0;
  for (const m of mons) { const d = unitDef(st, m.k); atk += d.atk * (m.hp / d.hp); hp += m.hp; }
  return { atk, hp };
};
const enemiesAt = (st, key, p) => Object.values(st.players).filter((q) => q.id !== p.id && q.pos === key && !isAlly(st, p.id, q.id));
const hostileMons = (st, key, p) => st.regions[key].mon.filter((m) => !(m.by && isAlly(st, m.by, p.id)) && !(m.pc && m.pc[p.id]));

/* ---------- hidden passes ---------- */
export function passKnown(st, p, pass) { return !!pass.open || Object.keys(pass.k || {}).some((id) => isAlly(st, id, p.id)); }
/** Every way out of a key: ordinary steps plus any hidden passes this hero (or an ally) has found. */
export function routesFrom(st, p, key) {
  const out = [];
  for (const [dir, to] of Object.entries(neighbors(key))) out.push({ to, via: 'step', dir });
  for (const pa of st.passes || []) {
    if (!passKnown(st, p, pa)) continue;
    if (pa.a === key) out.push({ to: pa.b, via: 'pass', name: pa.n });
    else if (pa.b === key) out.push({ to: pa.a, via: 'pass', name: pa.n });
  }
  return out;
}

/* ---------- combat ---------- */
function fight(st, A, D, fs, fsMul = 1.6) {
  let ha = A.hp, hd = D.hp;
  for (let r = 0; r < 6 && ha > 0 && hd > 0; r++) {
    const fa = 0.85 + rnd(st) * 0.3, fd = 0.85 + rnd(st) * 0.3;
    const dmgA = A.atk * 0.35 * fa * (ha / A.hp) * (1 - Math.min(0.7, D.def || 0)) * (r === 0 && fs === 'A' ? fsMul : 1);
    const dmgD = D.atk * 0.35 * fd * (hd / D.hp) * (1 - Math.min(0.7, A.def || 0)) * (r === 0 && fs === 'D' ? fsMul : 1);
    if (r === 0 && fs === 'A') { hd -= dmgA; if (hd > 0) ha -= dmgD; }
    else if (r === 0 && fs === 'D') { ha -= dmgD; if (ha > 0) hd -= dmgA; }
    else { hd -= dmgA; ha -= dmgD; }
  }
  const ra = Math.max(0, ha) / A.hp, rd = Math.max(0, hd) / D.hp;
  let aWins;
  if (rd <= 0 && ra > 0) aWins = true; else if (ra <= 0 && rd > 0) aWins = false; else aWins = ra > rd;
  return { ra, rd, aWins };
}
const keep = (p, ratio) => ratio + (1 - ratio) * (M(p).retreat || 0);   // some races lose fewer troops
function scaleArmy(st, p, ratio) {
  for (const [t, n] of Object.entries(p.army)) {
    let k = Math.floor(n * ratio + rnd(st));
    if (t === 'hero') k = Math.max(1, k);
    if (k <= 0) delete p.army[t]; else p.army[t] = Math.min(n, k);
  }
}
function respawn(st, p, now) {
  p.pos = START; p.prev = null; p.amb = null; p.lp = null; p.army = { hero: 1, soldier: 2 };
  log(st, p.id, 'fall', START, `💀 ${p.name} falls and awakens at the gate ${START}.`, now);
}
function dropCrownIf(st, p, now) {
  if (st.crown && st.crown.uid === p.id) { st.crown = null; log(st, p.id, 'crown', GOAL, `👑 ${p.name} loses the crown!`, now); }
}
function lootFrom(loser, winner) {
  const got = {};
  for (const k of Object.keys(loser.res)) {
    const t = Math.floor(loser.res[k] * 0.15);
    if (t > 0) { loser.res[k] -= t; winner.res[k] = (winner.res[k] || 0) + t; got[k] = t; }
  }
  return got;
}
// Player vs player. A is the striker, D the one struck.
function pvp(st, A, D, key, opts, now) {
  const ta = armyTotals(st, A), td = armyTotals(st, D);
  const r = fight(st, { ...ta, def: opts.defA || 0 }, { ...td, def: opts.defD || 0 }, opts.fs || null, opts.fsMul || 1.6);
  scaleArmy(st, A, keep(A, r.ra)); scaleArmy(st, D, keep(D, r.rd));
  const win = r.aWins ? A : D, lose = r.aWins ? D : A;
  const ratioL = r.aWins ? r.rd : r.ra;
  const loot = lootFrom(lose, win); win.kills++; gain(win, 3);
  const lt = Object.keys(loot).length ? ` Loot: ${fmtCost(loot)}.` : '';
  log(st, win.id, 'combat', key, `⚔️ ${win.name} defeats ${lose.name} at ${key}!${lt}`, now, lose.id);
  hist(st, 'war', `${win.name} defeated ${lose.name} at ${regionName(st, key)} (${key}).`, key, now);
  dropCrownIf(st, lose, now);
  if (ratioL < 0.15) respawn(st, lose, now);
  else if (lose.pos === key) {
    lose.pos = (lose.prev && lose.prev !== key && lose.prev in POS) ? lose.prev : START; lose.amb = null; lose.lp = null;
    log(st, lose.id, 'move', lose.pos, `🏳️ ${lose.name} retreats to ${lose.pos}.`, now);
  }
  return win;
}
// Hero army vs a list of monsters (region beasts, camp guards, cave dwellers). Returns true on victory.
function fightMonsters(st, p, key, mons, opts, now, cont) {
  const A = { ...armyTotals(st, p), def: opts.defA || 0 };
  const D = { ...monsterTotals(st, mons), def: 0 };
  const r = fight(st, A, D, opts.fs || null);
  scaleArmy(st, p, keep(p, r.ra));
  const names = mons.map((m) => unitDef(st, m.k).e).join('');
  if (r.aWins) {
    let gold = 0, mana = 0, big = 0;
    for (const m of mons) { const d = unitDef(st, m.k); gold += Math.floor(d.hp * 0.3); mana += Math.floor(d.hp * 0.1); if (d.hp >= 140) big++; }
    p.res.gold += gold; p.res.mana += mana; p.kills += mons.length; gain(p, mons.length + big * 3);
    const c = cont || st.regions[key].mon;
    for (const m of mons) { const i = c.indexOf(m); if (i >= 0) c.splice(i, 1); }
    log(st, p.id, 'combat', key, `⚔️ ${p.name} slays ${names} at ${key}! Loot: ${gold}🪙 ${mana}✨.`, now);
    if (big) hist(st, 'war', `${p.name} slew a mighty beast ${names} at ${regionName(st, key)} (${key}).`, key, now);
    progress(st, p, 'slay', { n: mons.length }, now);
    return true;
  }
  for (const m of mons) m.hp = Math.max(1, m.hp * r.rd);
  log(st, p.id, 'combat', key, `🩸 ${names} at ${key} drive ${p.name} back!`, now);
  if (r.ra < 0.12) { dropCrownIf(st, p, now); respawn(st, p, now); }
  return false;
}

/* ---------- quests & renown ---------- */
function genQuest(st, p) {
  const t = pick(st, ['gather', 'gather', 'slay', 'explore', 'build', 'travel']);
  const q = { t, have: 0, need: 1, rw: { gold: 30, renown: 3 } };
  if (t === 'gather') { q.res = pick(st, ['gold', 'wood', 'stone', 'mana']); q.need = 8 + Math.floor(rnd(st) * 8); q.rw = { gold: 25 + q.need * 2, renown: 3 }; }
  else if (t === 'slay') { q.need = 1 + Math.floor(rnd(st) * 2); q.rw = { gold: 40 * q.need, mana: 10, renown: 4 }; }
  else if (t === 'explore') { q.rw = { gold: 30, mana: 20, renown: 5 }; }
  else if (t === 'build') { q.kind = pick(st, ['farm', 'tower', 'market', 'shrine', 'wall', 'barracks']); q.rw = { gold: 35, renown: 3 }; }
  else { const c = KEYS.filter((k) => st.regions[k].t !== 'water' && dist(p.pos, k) >= 2 && dist(p.pos, k) <= 4 && k !== START); q.to = c.length ? pick(st, c) : GOAL; q.rw = { gold: 40, renown: 3 }; q.need = 1; }
  q.txt = QUEST_TEXT[t](q);
  return q;
}
function progress(st, p, type, info, now) {
  const q = p.quest; if (!q || q.t !== type) return;
  if (type === 'gather') { if (info.res === q.res) q.have += info.n; }
  else if (type === 'slay') q.have += info.n;
  else if (type === 'explore') q.have += 1;
  else if (type === 'build') { if (info.kind === q.kind) q.have += 1; }
  else if (type === 'travel') { if (info.to === q.to) q.have = 1; }
  if (q.have >= q.need) {
    for (const [k, v] of Object.entries(q.rw)) { if (k === 'renown') gain(p, v); else p.res[k] = (p.res[k] || 0) + v; }
    p.quest = null;
    const rwTxt = Object.entries(q.rw).filter(([k]) => k !== 'renown').map(([k, v]) => `${v}${EMO[k]}`).join(' ');
    log(st, p.id, 'quest', p.pos, `📜 ${p.name} completes a quest! Reward: ${rwTxt} +${q.rw.renown}⭐`, now);
  }
}

/* ---------- movement ---------- */
export function moveCost(st, p, key) {
  const r = st.regions[key]; if (!r) fail(`There is no key ${key}.`);
  const t = TERRAIN[r.t];
  const blk = CRE.blockedReason(st, key, armyTotals(st, p).fly); if (blk) fail(blk);
  if (CRE.passageAt(st, key)) return 1;
  if (r.t === 'water') {
    if (hasBridge(r)) return 1;
    if (armyTotals(st, p).fly) return 2;
    fail(`${regionName(st, key)} is flooded! Build a 🌉 bridge, fly (🐉/🔥), or 🌀 blink across.`);
  }
  const m = M(p).move || {};
  return Math.max(1, t.cost + (m.all || 0) + (m[r.t] || 0));
}
function enterRegion(st, p, key, now) {
  const from = p.pos;
  if (key !== START) {
    const mons = hostileMons(st, key, p);
    if (mons.length && !fightMonsters(st, p, key, mons, {}, now)) return false;
    for (const q of enemiesAt(st, key, p).filter((x) => x.amb === key)) {
      q.amb = null;
      if (M(p).evade && rnd(st) < M(p).evade) { log(st, p.id, 'info', key, `🍀 ${p.name} slips past ${q.name}'s ambush at ${key}!`, now); continue; }
      log(st, q.id, 'ambush', key, `🪤 ${q.name} springs an ambush on ${p.name} at ${key}!`, now, p.id);
      const win = pvp(st, q, p, key, { fs: 'A', fsMul: M(q).ambush || 1.6, defA: defBonus(st, key, q.id), defD: 0 }, now);
      if (win !== p) return false;
    }
  }
  p.prev = from; p.pos = key; p.amb = null; p.lp = null;
  log(st, p.id, 'move', key, `${dirArrow(from, key)} ${p.name} moves ${from}→${key}.`, now);
  progress(st, p, 'travel', { to: key }, now);
  if (key === GOAL && st.set.win === 'race') claimCrown(st, p, now);
  return true;
}
function dirArrow(a, b) { const d = Object.entries(neighbors(a)).find(([, n]) => n === b); return d ? ({ up: '↑', down: '↓', left: '←', right: '→' })[d[0]] : '🌀'; }
function claimCrown(st, p, now) {
  if (st.crown) return;
  st.crown = { uid: p.id, since: now, rd: (st.tn && st.tn.n) || 1 };
  log(st, p.id, 'crown', GOAL, `👑 ${p.name} reaches the Last Key (${GOAL})!` + (st.set.coronationMs ? ' Hold it until your next turn to be crowned.' : ''), now);
  hist(st, 'crown', `${p.name} reached the Last Key.`, GOAL, now);
  if (!st.set.coronationMs) victory(st, p, now);
}
function victory(st, p, now) {
  p.wins++; gain(p, 10);
  st.legends.push({ era: st.era, uid: p.id, name: p.name, color: p.color, race: p.race, t: now, how: st.set.win });
  log(st, p.id, 'win', GOAL, `🏆 ${p.name} is crowned victor of Era ${st.era}! ${st.set.win === 'race' ? 'A new era dawns — the world remains.' : 'The campaign is won — the realm lives on as a sandbox.'}`, now);
  hist(st, 'win', `${p.name} the ${(RACES[p.race] || {}).n || 'Hero'} won Era ${st.era} (${(VICTORY[st.set.win] || {}).n || st.set.win}).`, GOAL, now);
  if (st.set.win !== 'race') { st.set.was = st.set.win; st.set.win = 'sandbox'; st.era++; return; } // conquest / renown end the campaign; the world keeps going
  st.era++; st.crown = null; st.prop = {};
  for (const q of Object.values(st.players)) {
    q.pos = START; q.prev = null; q.amb = null; q.lp = null;
    for (const k of Object.keys(q.res)) q.res[k] = Math.floor(q.res[k] * 0.6);
    for (const [t, n] of Object.entries(q.army)) { const k = t === 'hero' ? 1 : Math.ceil(n / 2); q.army[t] = k; }
  }
  const have = KEYS.reduce((a, k) => a + st.regions[k].mon.length, 0);
  if (have < 6) seedMonsters(st, 6 - have);
}
function checkCrown(st, now) {
  const c = st.crown; if (!c) return;
  const h = st.players[c.uid];
  if (!h || h.pos !== GOAL) { st.crown = null; return; }
}
function checkWin(st, now) {
  const w = st.set.win;
  if (w === 'conquest') {
    for (const p of Object.values(st.players)) if (ownedKeys(st, p.id).length >= (st.set.goal || 8)) { victory(st, p, now); return; }
  } else if (w === 'wonders') {
    for (const p of Object.values(st.players)) if (CRE.wondersOf(st, p.id) >= (st.set.goal || 8)) { victory(st, p, now); return; }
  } else if (w === 'renown') {
    const top = Object.values(st.players).sort((a, b) => (b.renown || 0) - (a.renown || 0))[0];
    if (top && (top.renown || 0) >= (st.set.goal || 100)) victory(st, top, now);
  }
}

/* ---------- the living world ---------- */
// Every 20 minutes of real time the world takes a "beat": wild beasts roam and raze,
// meteors fall, fires and floods reshape the land. Runs lazily whenever anyone acts, so it
// works with no server, and the results are saved into the campaign for everyone.
const WILD_STRIKE = { dragon: 45, giant: 30, troll: 18, wolf: 6, phoenix: 25, treant: 14 };
function wildCount(st) { return KEYS.reduce((a, k) => a + st.regions[k].mon.filter((m) => m.rm).length, 0); }
function emptyLand(st, pred) { const c = KEYS.filter((k) => k !== START && k !== GOAL && st.regions[k].t !== 'water' && !st.regions[k].st.length && (!pred || pred(k, st.regions[k]))); return c.length ? pick(st, c) : null; }
function wildStrike(st, m, key, now) {
  const d = unitDef(st, m.k); const r = st.regions[key];
  // 1) anyone standing here gets ambushed
  for (const q of Object.values(st.players).filter((x) => x.pos === key && key !== START && !(m.pc && m.pc[x.id]) && !(m.by && isAlly(st, m.by, x.id)))) {
    const r2 = fight(st, { ...monsterTotals(st, [m]), def: 0 }, { ...armyTotals(st, q), def: defBonus(st, key, q.id) }, 'A');
    scaleArmy(st, q, keep(q, r2.rd)); m.hp = Math.max(1, m.hp * r2.ra);
    log(st, null, 'combat', key, `${d.e} A wild ${d.n} attacks ${q.name} at ${key}!`, now, q.id);
    if (!r2.aWins) { r.mon.splice(r.mon.indexOf(m), 1); q.kills++; gain(q, 4); log(st, q.id, 'combat', key, `⚔️ ${q.name} drives off the ${d.n}!`, now); return; }
    if (r2.rd < 0.12) { dropCrownIf(st, q, now); respawn(st, q, now); }
  }
  // 2) it smashes a building
  const targets = r.st.filter((s) => s.by);
  if (!targets.length) return;
  const s = pick(st, targets), sd = structDef(st, s.k) || {}; const owner = st.players[s.by];
  const dmg = Math.round((WILD_STRIKE[m.k] || d.atk * 0.6) * (0.8 + rnd(st) * 0.4) * (1 - Math.min(0.7, (sd.def || 0))));
  s.hp -= dmg;
  if (s.hp <= 0) {
    if (isCastle(st, s.k)) { s.hp = 12; log(st, null, 'raze', key, `${d.e} A ${d.n} nearly levels ${owner ? owner.name + '’s' : 'the'} Castle at ${key}!`, now, s.by); }
    else {
      r.st = r.st.filter((x) => x !== s);
      const msg = `${d.e} A ${d.n} destroys ${owner ? owner.name + '’s ' : 'a '}${sd.n || 'building'} at ${regionName(st, key)} (${key})!`;
      log(st, null, 'raze', key, msg, now, s.by); hist(st, 'raze', msg, key, now);
    }
  } else log(st, null, 'raze', key, `${d.e} A ${d.n} batters ${owner ? owner.name + '’s ' : 'a '}${sd.n || 'building'} at ${key} (${Math.max(0, s.hp)} HP left).`, now, s.by);
}
function worldBeat(st, t) {
  // roaming beasts
  for (const k of KEYS) {
    const r = st.regions[k];
    for (const m of r.mon.slice()) {
      if (!m.rm) continue;
      if (rnd(st) < 0.12) {
        const d = unitDef(st, m.k);
        const opts = Object.values(neighbors(k)).filter((n) => n !== START && (st.regions[n].t !== 'water' || d.fly || hasBridge(st.regions[n])) && !CRE.blockedReason(st, n, !!d.fly));
        if (opts.length) {
          const to = pick(st, opts); r.mon.splice(r.mon.indexOf(m), 1); st.regions[to].mon.push(m);
          log(st, null, 'spawn', to, `${d.e} A wild ${d.n} wanders into ${regionName(st, to)} (${to}).`, t);
          wildStrike(st, m, to, t);
        }
      } else if (r.st.some((s) => s.by) && rnd(st) < 0.25) wildStrike(st, m, k, t);
    }
    if (r.tr && t - r.tr.t > 24 * 3600 * 1000) delete r.tr;
  }
  CRE.creationBeat(CE, st, t);
  // natural events
  if (rnd(st) < 0.2) {
    const roll = rnd(st);
    if (roll < 0.3) { // meteor
      const k = emptyLand(st, (kk, r) => !r.tr); if (k) { st.regions[k].tr = { res: pick(st, ['mana', 'mana', 'gold', 'stone']), n: 20 + Math.floor(rnd(st) * 20), t };
        const m = `☄️ A meteor crashes near ${regionName(st, k)} (${k}) — a rich deposit awaits whoever harvests it first!`; log(st, null, 'event', k, m, t); hist(st, 'event', m, k, t); }
    } else if (roll < 0.45) { // wildfire
      const k = emptyLand(st, (kk, r) => r.t === 'forest'); if (k) { const nm = regionName(st, k); st.regions[k].t = 'meadow'; st.regions[k].n = null;
        const m = `🔥 Wildfire sweeps ${nm} (${k}) — the forest is now open meadow.`; log(st, null, 'event', k, m, t); hist(st, 'event', m, k, t); }
    } else if (roll < 0.6) { // marsh
      const k = emptyLand(st, (kk, r) => r.t === 'meadow' && dist(START, kk) >= 2); if (k) { const nm = regionName(st, k); st.regions[k].t = 'swamp';
        const m = `🌧️ Endless rain turns ${nm} (${k}) into a marsh.`; log(st, null, 'event', k, m, t); hist(st, 'event', m, k, t); }
    } else if (roll < 0.7) { // cold snap
      const k = emptyLand(st, (kk, r) => (r.t === 'meadow' || r.t === 'forest') && dist(START, kk) >= 3); if (k) { const nm = regionName(st, k); st.regions[k].t = 'tundra';
        const m = `❄️ A killing frost grips ${nm} (${k}) — it is tundra now.`; log(st, null, 'event', k, m, t); hist(st, 'event', m, k, t); }
    } else if (wildCount(st) < 3 + Object.keys(st.players).length) { // something awakens
      const k = emptyLand(st, (kk) => dist(START, kk) >= 3);
      if (k) { const type = pick(st, ['wolf', 'troll', 'giant', 'wolf', 'dragon']); const kind = type === 'dragon' && dist(START, k) < 5 ? 'giant' : type;
        const m = newMonster(st, kind, null); m.rm = 1; st.regions[k].mon.push(m);
        const msg = `${unitDef(st, kind).e} A ${unitDef(st, kind).n} awakens at ${regionName(st, k)} (${k})!`; log(st, null, 'spawn', k, msg, t); hist(st, 'event', msg, k, t); }
    }
  }
}
export function advanceWorld(st, now) {
  return; // the world now moves once per round (see endTurn)
  if (!st.wt) { st.wt = now; return; }
  const beats = Math.floor((now - st.wt) / CONF.BEAT_MS);
  if (beats <= 0) return;
  const n = Math.min(CONF.MAX_BEATS, beats);
  const start = st.wt;
  st.wt = now - ((now - start) % CONF.BEAT_MS);
  for (let i = 0; i < n; i++) worldBeat(st, Math.min(now, st.wt - (n - 1 - i) * CONF.BEAT_MS));
}


/* ---------- turns ----------
 * One shared turn order. On your turn you get two slots, in any order:
 *   - MOVE/ACT: walk one step (or portal/blink), fight, or set an ambush.
 *   - CREATE:   imagine anything, build, summon, train, cast, found, decree.
 * Looking around, exploring on foot, diplomacy and chat are always free. Nothing costs anything.
 */
export const MOVE_ACTS = new Set(['move', 'portal', 'blink', 'attack', 'ambush']);
export const MAKE_ACTS = new Set(['build', 'train', 'upgrade', 'summon', 'spell', 'forge', 'decree', 'found']);
export const turnOrder = (st) => Object.keys(st.players);
export function initTurns(st, now) {
  if (st.tn && st.tn.uid && st.players[st.tn.uid]) return;
  st.tn = { n: (st.tn && st.tn.n) || 1, uid: turnOrder(st)[0] || null, mv: 0, cr: 0, t: now };
}
export function isMyTurn(st, uid) { return !st.tn || st.tn.uid === uid; }
function useSlot(st, p, kind) {
  const tn = st.tn; if (!tn) return;
  if (tn.uid !== p.id) { const w = st.players[tn.uid]; fail(`It is ${w ? w.name : 'someone else'}'s turn.`); }
  if (kind === 'act') { if (tn.mv) fail('You have already moved or acted this turn. Create something, or end your turn.'); tn.mv = 1; }
  else { if (tn.cr) fail('You have already created something this turn. Move, or end your turn.'); tn.cr = 1; }
}
function endTurn(st, now, why) {
  const order = turnOrder(st); if (!order.length) return;
  const tn = st.tn; const was = st.players[tn.uid];
  let i = order.indexOf(tn.uid);
  i = (i + 1) % order.length;
  if (i === 0) {
    tn.n++;
    worldBeat(st, now);
    const c = st.crown; // the crown must be held for one full round
    if (c && st.set.coronationMs && c.rd < tn.n && st.players[c.uid] && st.players[c.uid].pos === GOAL) { victory(st, st.players[c.uid], now); }
  }
  tn.uid = order[i]; tn.mv = 0; tn.cr = 0; tn.t = now;
  const nx = st.players[tn.uid];
  if (st.crown && st.crown.uid === tn.uid && st.set.coronationMs && st.crown.rd < tn.n && nx && nx.pos === GOAL) victory(st, nx, now);
  if (was && why) log(st, was.id, 'info', null, `${was.name} ${why}.`, now);
  log(st, null, 'turn', null, `Round ${tn.n}: it is ${nx ? nx.name : '?'}'s turn.`, now);
}
/** Idle humans lose their turn after set.turnMs (0 = never). Runs lazily whenever anyone acts. */
function syncTurns(st, now) {
  initTurns(st, now);
  const lim = st.set.turnMs || 0; if (!lim) return;
  for (let g = 0; g < 12; g++) {
    const cur = st.players[st.tn.uid];
    if (!cur || cur.bot || now - st.tn.t < lim) return;
    endTurn(st, st.tn.t + lim, 'lets the hourglass run out');
  }
}

/* ---------- the main entry point ---------- */
export function applyAction(st, uid, act, now = Date.now()) {
  ensureState(st, now);
  const snap = JSON.stringify(st);
  try {
    const p = st.players[uid];
    if (!p) fail('You have not joined this realm yet.');
    syncTurns(st, now);
    if (!['tick', 'pos', 'seen'].includes(act.a)) p.lastAct = now;
    if ((MOVE_ACTS.has(act.a) || MAKE_ACTS.has(act.a) || act.a === 'imagine') && st.tn.uid !== p.id) fail(`It is ${(st.players[st.tn.uid] || {}).name || 'someone else'}'s turn.`);
    if (MOVE_ACTS.has(act.a)) useSlot(st, p, 'act');
    else if (MAKE_ACTS.has(act.a)) useSlot(st, p, 'make');
    const msg = run(st, p, act, now) || 'Done.';
    checkWin(st, now);
    if (st.tn.uid === p.id && st.tn.mv && st.tn.cr && act.a !== 'endturn') endTurn(st, now, null);
    return { ok: true, msg };
  } catch (e) {
    if (e instanceof GameError) {
      const old = JSON.parse(snap); // roll back any partial change
      for (const k of Object.keys(st)) delete st[k];
      Object.assign(st, old);
      return { ok: false, error: e.message };
    }
    throw e;
  }
}

/** "Can I do this, and what will it cost?" — runs the real rules on a throw-away copy. */
export function previewAction(st, uid, act, now = Date.now()) {
  const c = clone(st); if (!c.players[uid]) return { ok: false, error: 'Not in this realm.' };
  ensureState(c, now);
  const r = applyAction(c, uid, act, now);
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, ap: 0, cost: {}, msg: r.msg };
}

/* ---------- the in-between: found something new in the borderlands between two original territories ---------- */
function doFound(st, p, act, now) {
  const id = String(act.between || '').toUpperCase().replace(/[^A-Z]/g, '');
  const pair = betweenPair(id) || betweenPair(id.split('').reverse().join(''));
  if (!pair) fail('Choose a borderland between two neighbouring territories.');
  const kind = SITE_KINDS[act.kind]; if (!kind) fail('What do you want to found?');
  if (!pair.some((k) => dist(p.pos, k) <= 1)) fail(`Too far — stand in, or next to, ${pair[0]} or ${pair[1]} first.`);
  const sid = pair[0] + pair[1];
  const slot = (st.between[sid] = st.between[sid] || []);
  if (slot.length >= SITE_CAP) fail('This borderland is already full of wonders — try another.');
  spend(p, SITE_AP);
  const name = cleanText(act.name, 24) || kind.n;
  const text = cleanText(act.text, 80);
  const site = { id: 's' + st.nid++, k: act.kind, n: name, e: kind.e, by: p.id, t: now, d: text || null };
  slot.push(site);
  if (act.kind === 'passage') st.passes.push({ a: pair[0], b: pair[1], k: { [p.id]: 1 }, n: name, sp: 'secret', site: site.id });
  const msg = `${kind.e} ${p.name} founds ${name} between ${regionName(st, pair[0])} and ${regionName(st, pair[1])}.`;
  log(st, p.id, 'found', pair[0], msg, now);
  hist(st, 'found', msg, pair[0], now);
  return `${kind.e} ${name} now exists between ${pair[0]} and ${pair[1]} — the original map is untouched; the world just grew.`;
}

function targetKey(st, p, act, maxDist = 1) {
  const key = String(act.key || p.pos).toUpperCase();
  if (!POS[key]) fail(`There is no key "${act.key}".`);
  if (dist(p.pos, key) > maxDist) fail(maxDist === 1 ? `${key} is too far — you can only reach your own key or a neighbor.` : `${key} is too far (max ${maxDist} keys away).`);
  return key;
}
// Inside a territory you must be standing near what you touch. (Text play sends no position, so it is skipped.)
function reach(p, act, target, max, what) {
  if (act.at && Array.isArray(act.at)) { if (!near(act.at, target, max)) fail(`Walk closer to ${what || 'it'} first.`); p.lp = [Math.round(act.at[0] * 10) / 10, Math.round(act.at[1] * 10) / 10]; }
}
const poiAt = (st, key, kind, id) => (st.regions[key].po || []).find((x) => x.k === kind && (!id || x.id === id));
const hrs = (ms) => ms >= 3600000 ? `${Math.ceil(ms / 3600000)} h` : `${Math.max(1, Math.ceil(ms / 60000))} min`;

/** Helpers handed to the creation engine (injected so creation.js never imports engine.js). */
const CE = {
  fail, log, hist, gain, spend, slot: useSlot, rnd, pick, regionName, unitDef, structDef, isAlly, regionOwner, armyTotals,
  fightMonsters, wildStrike, hasBridge, isCastleKey: isCastle, hostileHere: (st, key, p) => hostileMons(st, key, p),
};

function run(st, p, act, now) {
  switch (act.a) {
    case 'tick': return 'ok';
    case 'seen': p.seen = st.nid - 1; return 'ok';
    case 'pos': if (Array.isArray(act.at)) p.lp = [Math.round(+act.at[0] * 10) / 10, Math.round(+act.at[1] * 10) / 10]; return 'ok';
    case 'mode': return 'ok';
    case 'endturn': {
      if (st.tn.uid !== p.id) fail(`It is ${(st.players[st.tn.uid] || {}).name || 'someone else'}'s turn.`);
      endTurn(st, now, 'ends their turn'); return 'Turn ended.';
    }
    case 'turnlen': {
      if (st.set.host !== p.id) fail('Only the realm’s founder can change the turn timer.');
      st.set.turnMs = Math.max(0, Math.min(7 * 86400000, Math.floor(+act.ms || 0))); return 'Turn timer updated.';
    }
    case 'lock': {
      if (st.set.host !== p.id) fail('Only the realm’s founder can do that.');
      st.set.locked = !!act.on; return st.set.locked ? '🔒 Realm closed to new heroes.' : '🔓 Realm open to new heroes.';
    }
    case 'move': {
      const to = String(act.to || '').toUpperCase();
      if (!POS[to]) fail('Where to?');
      const routes = routesFrom(st, p, p.pos).filter((x) => x.to === to);
      if (!routes.length) fail(`${to} is not connected to ${p.pos}. Move one key at a time (⬆️⬇️⬅️➡️), or find a hidden passage.`);
      const stepRoute = routes.find((x) => x.via === 'step');
      let c = moveCost(st, p, to); if (!stepRoute) c = Math.max(c, AP_COST.pass);
      spend(p, c);
      return enterRegion(st, p, to, now) ? `Moved to ${regionName(st, to)}.` : `The way to ${to} was barred!`;
    }
    case 'portal': {
      const to = String(act.to || '').toUpperCase();
      const here = st.regions[p.pos], there = st.regions[to];
      if (!there) fail('Pick a destination portal.');
      const mine = (r) => r.st.some((s) => (STRUCTS[s.k] || {}).portal && s.by && isAlly(st, s.by, p.id));
      if (!mine(here)) fail('You are not standing at one of your portals.');
      if (!mine(there) || to === p.pos) fail('That key has no linked portal.');
      spend(p, AP_COST.portal);
      return enterRegion(st, p, to, now) ? `Stepped through the portal to ${to}.` : 'The portal spat you back!';
    }
    case 'blink': {
      const to = targetKey(st, p, { key: act.to }, 3);
      if (to === p.pos) fail('You are already there.');
      if (st.regions[to].t === 'water' && !hasBridge(st.regions[to]) && !armyTotals(st, p).fly) fail('You cannot blink into open water.');
      
      return enterRegion(st, p, to, now) ? `Blinked to ${to}.` : 'The blink was intercepted!';
    }
    case 'gather': { // quick forage anywhere (the SMS-friendly version of harvesting)
      const r = st.regions[p.pos];
      if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here!');
      spend(p, AP_COST.gather);
      const t = TERRAIN[r.t], got = {};
      for (const [k, v] of Object.entries(t.yield)) {
        const bonus = r.st.some((s) => s.by === p.id && ((structDef(st, s.k) || {}).inc || {})[k]) ? 2 : 0;
        const a = Math.max(1, Math.round((v + bonus + Math.floor(rnd(st) * 2)) * gatherMult(p, k))); p.res[k] += a; got[k] = a;
        progress(st, p, 'gather', { res: k, n: a }, now);
      }
      log(st, p.id, 'gather', p.pos, `⛏️ ${p.name} gathers ${fmtCost(got)} at ${p.pos}.`, now);
      return `Gathered ${fmtCost(got)}.`;
    }
    case 'build': return doBuild(st, p, act, now);
    case 'harvest': return doHarvest(st, p, act, now);
    case 'search': return doSearch(st, p, act, now);
    case 'investigate': return doInvestigate(st, p, act, now);
    case 'delve': return doDelve(st, p, act, now);
    case 'raid': return doRaid(st, p, act, now);
    case 'trade': return doTrade(st, p, act, now);
    case 'quest': {
      if (act.op === 'abandon') { if (!p.quest) fail('You have no quest.'); p.quest = null; return 'Quest abandoned.'; }
      const v = poiAt(st, p.pos, 'village', act.poi); if (!v) fail('Quests are given by villagers — find a village.');
      reach(p, act, { x: 0, z: 0 }, 99);
      if (p.quest) fail('Finish or abandon your current quest first.');
      p.quest = genQuest(st, p);
      log(st, p.id, 'quest', p.pos, `📜 ${p.name} takes a quest in ${regionName(st, p.pos)}.`, now);
      return `Quest accepted: ${p.quest.txt}`;
    }
    case 'train': {
      const t = act.type; if (!TRAINABLE.includes(t)) fail('You cannot train that.');
      const n = Math.max(1, Math.min(20, Math.floor(act.n || 1)));
      const r = st.regions[p.pos];
      const home = p.pos === START || r.st.some((s) => s.by === p.id);
      if (!home) fail('Troops muster at the gate (Z) or in a key where you have a structure.');
      let disc = r.st.some((s) => s.by === p.id && s.k === 'barracks') ? 0.75 : 1;
      const cost = {}; for (const [k, v] of Object.entries(UNITS[t].cost)) cost[k] = Math.max(1, Math.ceil(v * n * disc));
      spend(p, AP_COST.train); pay(p, cost, `${n} ${UNITS[t].n}`);
      p.army[t] = (p.army[t] || 0) + n;
      log(st, p.id, 'train', p.pos, `${UNITS[t].e} ${p.name} trains ${n} ${UNITS[t].n}${n > 1 ? 's' : ''} at ${p.pos}.`, now);
      return `Trained ${n} ${UNITS[t].n}.`;
    }
    case 'upgrade': {
      const s = act.stat; if (!['atk', 'hp'].includes(s)) fail('Upgrade atk or hp.');
      const n = p.up[s]; if (n >= 10) fail('Maximum level reached.');
      spend(p, AP_COST.upgrade); pay(p, { gold: 40 * (n + 1), mana: 8 * n }, 'upgrade');
      p.up[s]++;
      log(st, p.id, 'upgrade', null, `📈 ${p.name} hones their army's ${s === 'atk' ? 'strength' : 'toughness'} (Lv ${p.up[s]}).`, now);
      return `Army ${s === 'atk' ? 'strength' : 'toughness'} is now Lv ${p.up[s]}.`;
    }
    case 'summon': return doSummon(st, p, act, now);
    case 'imagine': return CRE.doImagine(CE, st, p, act, now);
    case 'spell': return doSpell(st, p, act, now);
    case 'attack': return doAttack(st, p, act, now);
    case 'ambush': {
      if (p.pos === START) fail('The gate is sanctuary — no ambushes at Z.');
      spend(p, M(p).ambushFree ? 0 : AP_COST.ambush); p.amb = p.pos;
      log(st, p.id, 'info', p.pos, `🌫️ ${p.name} grows quiet at ${p.pos}…`, now);
      return `Ambush set at ${p.pos}. The first enemy to enter is struck first.`;
    }
    case 'forge': return doForge(st, p, act, now);
    case 'decree': {
      const r = st.regions[p.pos];
      const own = regionOwner(st, p.pos);
      if (own && !isAlly(st, own, p.id)) fail('This land belongs to another ruler.');
      spend(p, AP_COST.decree);
      const name = cleanText(act.name, 24), text = cleanText(act.text, 80);
      if (name) r.n = name; if (text) r.dc = text;
      log(st, p.id, 'decree', p.pos, `📜 ${p.name} names ${p.pos} “${regionName(st, p.pos)}”.${text ? ' “' + text + '”' : ''}`, now);
      hist(st, 'decree', `${p.name} named ${p.pos} “${regionName(st, p.pos)}”.`, p.pos, now);
      return 'Decree etched into the land.';
    }
    case 'found': return doFound(st, p, act, now);
    case 'ally': {
      const o = st.players[act.to]; if (!o || o.id === p.id) fail('Choose another player.');
      if (isAlly(st, p.id, o.id)) fail('You are already allies.');
      const rev = `${o.id}|${p.id}`;
      if (st.prop[rev]) { delete st.prop[rev]; st.allies[pairKey(p.id, o.id)] = 1; gain(p, 2); gain(o, 2);
        log(st, p.id, 'ally', null, `🤝 ${p.name} and ${o.name} are now allies!`, now, o.id); hist(st, 'ally', `${p.name} and ${o.name} formed an alliance.`, null, now); return 'Alliance formed!'; }
      st.prop[`${p.id}|${o.id}`] = 1;
      log(st, p.id, 'ally', null, `🕊️ ${p.name} offers an alliance to ${o.name}.`, now, o.id);
      return 'Offer sent.';
    }
    case 'break': {
      const o = st.players[act.with]; if (!o) fail('Unknown player.');
      const was = isAlly(st, p.id, o.id);
      delete st.allies[pairKey(p.id, o.id)]; delete st.prop[`${p.id}|${o.id}`]; delete st.prop[`${o.id}|${p.id}`];
      log(st, p.id, 'ally', null, `💔 ${p.name} ends their pact with ${o.name}.`, now, o.id);
      if (was) hist(st, 'ally', `${p.name} broke the pact with ${o.name}.`, null, now);
      return 'Alliance ended.';
    }
    case 'gift': {
      const o = st.players[act.to]; if (!o || !isAlly(st, p.id, o.id) || o.id === p.id) fail('You can only gift to allies.');
      fail('There is nothing to give but your word: propose an alliance instead.');
      const k = act.res, a = Math.floor(act.amt || 0);
      if (!(k in p.res) || a <= 0) fail('Pick a resource and amount.');
      pay(p, { [k]: a }, 'the gift'); o.res[k] += a;
      log(st, p.id, 'ally', null, `🎁 ${p.name} gifts ${a} ${k} to ${o.name}.`, now, o.id);
      return 'Gift sent.';
    }
    default: fail(`Unknown action "${act.a}".`);
  }
}

/* ---------- inside a territory (Layer 2) ---------- */
function doHarvest(st, p, act, now) {
  const r = st.regions[p.pos]; const L = genLocal(st, p.pos);
  const n = L.nodes.find((x) => x.id === act.node); if (!n) fail('There is nothing like that here.');
  if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here — deal with them first!');
  const own = regionOwner(st, p.pos);
  if (own && !isAlly(st, own, p.id)) fail('This land belongs to another ruler. Take their banner down first.');
  reach(p, act, n, 4.6, 'that');
  r.dep = r.dep || {};
  for (const [id, t] of Object.entries(r.dep)) if (now - t >= CONF.REGROW_MS) delete r.dep[id];
  if (r.dep[n.id]) fail(`Already harvested — it regrows in ${hrs(CONF.REGROW_MS - (now - r.dep[n.id]))}.`);
  spend(p, AP_COST.harvest);
  if (n.k === 'treasure') {
    const got = n.n; p.res[n.res] += got; delete r.tr; gain(p, 3);
    log(st, p.id, 'gather', p.pos, `☄️ ${p.name} claims the meteor treasure at ${regionName(st, p.pos)}: +${got}${EMO[n.res]}!`, now);
    hist(st, 'event', `${p.name} claimed a meteor deposit at ${regionName(st, p.pos)}.`, p.pos, now);
    progress(st, p, 'gather', { res: n.res, n: got }, now);
    return `Meteor treasure! +${got}${EMO[n.res]}`;
  }
  const got = Math.max(1, Math.round((n.n + Math.floor(rnd(st) * 3)) * gatherMult(p, n.res)));
  p.res[n.res] += got; r.dep[n.id] = now;
  progress(st, p, 'gather', { res: n.res, n: got }, now);
  const verb = { tree: 'chops', log: 'saws', ore: 'mines', crystal: 'cuts crystal', crop: 'forages', shroom: 'picks', seam: 'pans', ice: 'chips', pearl: 'dives for' }[n.k] || 'gathers';
  log(st, p.id, 'gather', p.pos, `⛏️ ${p.name} ${verb} ${got}${EMO[n.res]} at ${p.pos}.`, now);
  return `+${got}${EMO[n.res]}`;
}

function doSearch(st, p, act, now) {
  const L = genLocal(st, p.pos);
  const hid = L.pois.filter((x) => x.k === 'pass' && !passKnown(st, p, x.pass));
  if (!hid.length) fail('You search carefully… but find no hidden passage here.');
  if (act.at && !hid.some((x) => near(act.at, x, 5.5))) fail('Nothing suspicious nearby. Look for cracked rock or odd shimmers and walk closer.');
  const t = hid.find((x) => !act.at || near(act.at, x, 5.5)) || hid[0];
  reach(p, act, t, 5.5, 'the strange rock');
  spend(p, AP_COST.search);
  const chance = Math.min(0.9, 0.35 + (M(p).discover || 0));
  if (rnd(st) < chance) {
    const pa = t.pass; const real = st.passes[pa.i]; real.k[p.id] = now;
    const other = real.a === p.pos ? real.b : real.a;
    gain(p, 8); p.found = (p.found || 0) + 1;
    const msg = `🕳️ ${p.name} discovers a hidden passage at ${regionName(st, p.pos)} leading to ${regionName(st, other)} (${other})!`;
    log(st, p.id, 'discover', p.pos, msg, now); hist(st, 'discover', msg, p.pos, now);
    progress(st, p, 'explore', {}, now);
    return `Hidden passage found! It leads to ${regionName(st, other)} (${other}).`;
  }
  return 'You find nothing — yet. Search again.';
}

function doInvestigate(st, p, act, now) {
  const po = poiAt(st, p.pos, 'ruin', act.poi); if (!po) fail('There is no ancient ruin here.');
  const L = genLocal(st, p.pos); const lp = L.pois.find((x) => x.id === po.id);
  if (lp) reach(p, act, lp, 6, 'the ruin');
  if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here!');
  if (po.f) fail(po.f === p.id ? 'You already plundered this ruin.' : `${(st.players[po.f] || {}).name || 'Someone'} got here first — only dust remains.`);
  spend(p, AP_COST.investigate);
  const roll = rnd(st); const got = {};
  got.gold = 20 + Math.floor(rnd(st) * 25); got.mana = 10 + Math.floor(rnd(st) * 15); if (roll > 0.5) got.stone = 10 + Math.floor(rnd(st) * 10);
  for (const [k, v] of Object.entries(got)) p.res[k] += v;
  let relic = '';
  if (rnd(st) < 0.35 + (M(p).discover || 0) * 0.5) { const s = pick(st, ['atk', 'hp']); if (p.up[s] < 10) { p.up[s]++; relic = ` A relic empowers your army’s ${s === 'atk' ? 'strength' : 'toughness'}!`; } }
  po.f = p.id; gain(p, 6); p.found = (p.found || 0) + 1;
  const msg = `🗿 ${p.name} uncovers the secrets of ${regionName(st, p.pos)}'s ruins!`;
  log(st, p.id, 'discover', p.pos, msg, now); hist(st, 'discover', msg, p.pos, now);
  progress(st, p, 'explore', {}, now);
  return `Ruins explored: ${fmtCost(got)}.${relic}`;
}

function doDelve(st, p, act, now) {
  const po = poiAt(st, p.pos, 'cave', act.poi); if (!po) fail('There is no cave here.');
  const L = genLocal(st, p.pos); const lp = L.pois.find((x) => x.id === po.id);
  if (lp) reach(p, act, lp, 6, 'the cave mouth');
  if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here!');
  if (po.t && now - po.t >= CONF.CAVE_RESET_MS) po.d = 0;
  if ((po.d || 0) >= 3) fail(`This cave is picked clean — new treasures gather in ${hrs(CONF.CAVE_RESET_MS - (now - po.t))}.`);
  spend(p, AP_COST.delve);
  const depth = (po.d || 0) + 1, info = CAVES[po.v] || CAVES.crystal;
  const mons = [{ k: depth === 1 ? 'wolf' : 'troll', hp: depth === 1 ? 40 : depth === 2 ? 90 : 120 }];
  if (depth === 3) mons.push({ k: 'wolf', hp: 40 });
  po.d = depth; po.t = now;
  const A = armyTotals(st, p); const r = fight(st, { ...A, def: 0 }, { ...monsterTotals(st, mons), def: 0 }, null);
  scaleArmy(st, p, keep(p, r.ra));
  if (!r.aWins) {
    log(st, p.id, 'combat', p.pos, `🩸 ${p.name} is driven out of the ${info.n} by its guardians.`, now);
    if (r.ra < 0.12) { dropCrownIf(st, p, now); respawn(st, p, now); }
    return 'The depths bite back — you retreat, bloodied. Train more troops and try again.';
  }
  const main = info.loot, amt = Math.round((12 + depth * 9 + Math.floor(rnd(st) * 8)) * (po.v === 'forge' && p.race === 'dwarf' ? 1.3 : 1));
  const got = { [main]: amt }; const second = main === 'gold' ? 'mana' : 'gold'; got[second] = 6 + depth * 4;
  for (const [k, v] of Object.entries(got)) p.res[k] += v;
  gain(p, 2); p.kills += mons.length;
  log(st, p.id, 'discover', p.pos, `${info.e} ${p.name} delves into the ${info.n} (depth ${depth}) and returns with ${fmtCost(got)}.`, now);
  if (depth === 3) hist(st, 'discover', `${p.name} reached the heart of the ${info.n} at ${regionName(st, p.pos)}.`, p.pos, now);
  progress(st, p, 'explore', {}, now); progress(st, p, 'slay', { n: mons.length }, now);
  return `Depth ${depth}/3 cleared: ${fmtCost(got)}.`;
}

function doRaid(st, p, act, now) {
  const po = poiAt(st, p.pos, 'camp', act.poi); if (!po) fail('There is no enemy camp here.');
  const L = genLocal(st, p.pos); const lp = L.pois.find((x) => x.id === po.id);
  if (lp) reach(p, act, lp, 7, 'the camp');
  if (!po.g.length && po.t && now - po.t >= CONF.CAMP_RESET_MS) po.g = guardsFor(dist(START, p.pos));
  if (!po.g.length) fail(`The camp lies empty — raiders return in ${hrs(CONF.CAMP_RESET_MS - (now - po.t))}.`);
  spend(p, AP_COST.raid);
  const won = fightMonsters(st, p, p.pos, po.g.slice(), {}, now, po.g);
  if (!won) return 'The raiders hold their camp. Come back stronger.';
  po.t = now; const loot = { gold: 25 + Math.floor(rnd(st) * 25), wood: 6 + Math.floor(rnd(st) * 8) };
  for (const [k, v] of Object.entries(loot)) p.res[k] += v;
  hist(st, 'war', `${p.name} broke the raider camp at ${regionName(st, p.pos)}.`, p.pos, now);
  return `Camp raided! Extra loot: ${fmtCost(loot)}.`;
}

function doTrade(st, p, act, now) {
  fail('Nothing is bought or sold here: imagination is the only currency.');
  const v = poiAt(st, p.pos, 'village'); if (!v) fail('Trading happens in villages.');
  const give = act.give, get = act.get, n = Math.floor(act.n || 0);
  if (!(give in p.res) || !(get in p.res) || give === get) fail('Pick two different resources.');
  if (n < 5) fail('Trade at least 5 at a time.');
  const mk = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'market') ? 0.15 : 0;
  const rate = Math.min(0.95, 0.6 + mk + (M(p).trade || 0));
  pay(p, { [give]: n }, 'the trade'); spend(p, AP_COST.trade);
  const got = Math.floor(n * rate); p.res[get] += got;
  log(st, p.id, 'trade', p.pos, `🤝 ${p.name} trades ${n}${EMO[give]} for ${got}${EMO[get]} in ${regionName(st, p.pos)}.`, now);
  return `Traded ${n}${EMO[give]} → ${got}${EMO[get]}.`;
}

function doBuild(st, p, act, now) {
  const kind = act.kind, d = structDef(st, kind);
  if (!d) fail('Unknown structure.');
  const r = st.regions[p.pos];
  if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here!');
  const own = regionOwner(st, p.pos);
  if (own && !isAlly(st, own, p.id)) fail('Enemy territory! Capture their castle (or tear down their banner) first.');
  if (r.st.length >= CONF.SLOTS) fail(`This key is full (${CONF.SLOTS} slots).`);
  if (d.on && !d.on.includes(r.t)) fail(`${d.n} can only be built on ${d.on.join(' / ')}.`);
  if (r.t === 'water' && !d.bridge) fail('Only bridges can be built on water.');
  if (p.pos === START && kind === 'banner') fail('The gate is sanctuary — it cannot be claimed.');
  if (d.max && r.st.some((s) => s.k === kind)) fail(`Only one ${d.n} per key.`);
  if (d.bridge && r.st.some((s) => (structDef(st, s.k) || {}).bridge)) fail('Already bridged.');
  const m = M(p); let f = m.build || 1; if (kind === 'barracks' && m.barracksDisc) f *= m.barracksDisc;
  const cost = f === 1 ? d.cost : scaleCost(d.cost, f);
  spend(p, d.ap || AP_COST.build); pay(p, cost, d.n);
  const hp = Math.round(d.hp * (1 + (m.structHp || 0)));
  const s = { id: 's' + st.nid++, k: kind, hp, by: p.id };
  r.st.push(s);
  if (act.slot !== undefined && Number.isInteger(act.slot)) s.slot = act.slot;
  log(st, p.id, 'build', p.pos, `${d.e} ${p.name} ${kind === 'banner' ? 'claims' : 'builds a ' + d.n + ' at'} ${kind === 'banner' ? regionName(st, p.pos) + ' (' + p.pos + ')' : p.pos}.`, now);
  if (['castle', 'banner'].includes(kind)) hist(st, 'build', `${p.name} ${kind === 'castle' ? 'raised a castle at' : 'claimed'} ${regionName(st, p.pos)} (${p.pos}).`, p.pos, now);
  gain(p, kind === 'castle' ? 3 : 1);
  progress(st, p, 'build', { kind }, now);
  return kind === 'banner' ? 'Land claimed!' : `${d.n} built.`;
}

function doSummon(st, p, act, now) {
  const t = act.type, d = unitDef(st, t);
  if (!d || UNITS[t]) fail('Unknown creature.');
  if (d.cr) fail('Imagined creatures are not summoned from a list — describe one: “summon a stone golem that guards the pass”.');
  const roost = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'roost');
  const base = d.cost || { mana: 40, gold: 30 };
  let f = roost ? 0.7 : 1; const sm = (M(p).summon || {})[t]; if (sm) f *= sm;
  const cost = f === 1 ? base : scaleCost(base, f);
  const key = String(act.key || p.pos).toUpperCase();
  const wild = !!act.wild && key !== p.pos;
  if (!POS[key]) fail('Unknown key.');
  if (wild) {
    const rch = roost ? 3 : 2;
    if (dist(p.pos, key) > rch) fail(`Too far to unleash it there (max ${rch} keys).`);
    if (key === START) fail('Z is sanctuary — nothing may be summoned there.');
    spend(p, AP_COST.summon); pay(p, cost, d.n);
    const m = newMonster(st, t, p.id); st.regions[key].mon.push(m);
    log(st, p.id, 'spawn', key, `${d.e} A wild ${d.n} is unleashed at ${key}!`, now);
    for (const q of enemiesAt(st, key, p)) {
      const A = { ...monsterTotals(st, [m]), def: 0 }, B = { ...armyTotals(st, q), def: defBonus(st, key, q.id) };
      const r = fight(st, A, B, 'A');
      scaleArmy(st, q, keep(q, r.rd)); m.hp = Math.max(1, m.hp * r.ra);
      log(st, q.id, 'combat', key, `🔥 The ${d.n} ambushes ${q.name} at ${key}!`, now, q.id);
      if (!r.aWins) { st.regions[key].mon = st.regions[key].mon.filter((x) => x !== m); q.kills++; log(st, q.id, 'combat', key, `⚔️ ${q.name} slays the ${d.n}!`, now); }
      else if (r.rd < 0.12) { dropCrownIf(st, q, now); respawn(st, q, now); }
    }
    return `${d.n} unleashed at ${key}.`;
  }
  spend(p, AP_COST.summon); pay(p, cost, d.n);
  p.army[t] = (p.army[t] || 0) + 1; gain(p, 1);
  log(st, p.id, 'spawn', p.pos, `${d.e} ${p.name} summons a ${d.n} to their banner at ${p.pos}!`, now);
  return `${d.n} joins your army.`;
}

function doSpell(st, p, act, now) {
  const sp = SPELLS[act.spell]; if (!sp) fail('Unknown spell.');
  const key = targetKey(st, p, act, 2);
  if (key === START || key === GOAL) fail(`${key} is sacred ground — it cannot be reshaped.`);
  const r = st.regions[key];
  if (r.t === sp.to) fail(`${key} is already ${TERRAIN[sp.to].n.toLowerCase()}.`);
  const own = regionOwner(st, key);
  if (own && !isAlly(st, own, p.id) && r.st.some((s) => isCastle(st, s.k))) fail('A castle’s wards resist your magic.');
  const cost = M(p).spell ? scaleCost(sp.cost, M(p).spell) : sp.cost;
  spend(p, AP_COST.spell); pay(p, cost, sp.n);
  const was = r.t; const nm = regionName(st, key);
  r.t = sp.to; if (r.n === null || r.n === undefined) r.n = null;
  if (sp.to !== 'water') r.st = r.st.filter((s) => !(structDef(st, s.k) || {}).bridge);
  if (sp.to === 'water') for (const s of r.st) { const d = structDef(st, s.k); if (!d.bridge) s.hp = Math.max(1, Math.floor(s.hp * 0.7)); }
  r.st = r.st.filter((s) => { const d = structDef(st, s.k) || {}; return !d.on || d.on.includes(r.t); });
  if (sp.to === 'water') for (const q of Object.values(st.players)) if (q.pos === key && !armyTotals(st, q).fly && !hasBridge(r)) scaleArmy(st, q, 0.8);
  log(st, p.id, 'spell', key, `${sp.e} ${p.name} casts ${sp.n} on ${nm} (${key})!`, now);
  hist(st, 'spell', `${p.name} cast ${sp.n} — ${nm} (${key}) changed from ${TERRAIN[was].n.toLowerCase()} to ${TERRAIN[sp.to].n.toLowerCase()}.`, key, now);
  gain(p, 1);
  return `${sp.n} cast on ${key}.`;
}

function doAttack(st, p, act, now) {
  const key = targetKey(st, p, act, 1);
  if (key === START) fail('The gate (Z) is sanctuary — no fighting there.');
  const r = st.regions[key];
  let tgt = act.target;
  if (!tgt) {
    const q = enemiesAt(st, key, p)[0];
    if (q) tgt = { k: 'player', id: q.id };
    else if (hostileMons(st, key, p).length) tgt = { k: 'mon' };
    else if (r.st.some((s) => !s.by || !isAlly(st, s.by, p.id))) tgt = { k: 'struct' };
    else fail(`Nothing to attack at ${key}.`);
  }
  if (tgt.k === 'player') {
    const q = st.players[tgt.id];
    if (!q || q.pos !== key || isAlly(st, p.id, q.id)) fail('That player is not there (or is your ally).');
    spend(p, AP_COST.attack);
    const fs = p.pos === key && p.amb === key ? 'A' : null; if (fs) p.amb = null;
    const win = pvp(st, p, q, key, { fs, fsMul: M(p).ambush || 1.6, defA: 0, defD: defBonus(st, key, q.id) }, now);
    if (win === p && key === GOAL && p.pos === GOAL && st.set.win === 'race') claimCrown(st, p, now);
    return win === p ? `You defeated ${q.name}!` : `${q.name} held the line.`;
  }
  if (tgt.k === 'mon') {
    const mons = hostileMons(st, key, p); if (!mons.length) fail('No monsters there.');
    spend(p, AP_COST.attack);
    return fightMonsters(st, p, key, mons, {}, now) ? 'Monsters slain!' : 'The monsters drove you back.';
  }
  // siege
  const foes = enemiesAt(st, key, p);
  if (foes.length) fail(`${foes[0].name} defends this key — attack them first.`);
  const targets = r.st.filter((s) => !s.by || !isAlly(st, s.by, p.id));
  if (!targets.length) fail('No enemy structures here.');
  spend(p, AP_COST.attack);
  const s = targets.find((x) => isCastle(st, x.k)) || targets[0];
  const dmg = Math.round(armyTotals(st, p).atk * 0.9 * (0.85 + rnd(st) * 0.3));
  s.hp -= dmg;
  const d = structDef(st, s.k), owner = st.players[s.by];
  if (s.hp <= 0) {
    if (isCastle(st, s.k)) {
      s.by = p.id; s.hp = Math.round(d.hp * 0.4); gain(p, 6);
      const m = `🏰 ${p.name} captures the castle at ${regionName(st, key)} (${key}) from ${owner ? owner.name : 'its ancient guardians'}!`;
      log(st, p.id, 'combat', key, m, now, owner && owner.id); hist(st, 'war', m, key, now); return 'Castle captured!';
    }
    r.st = r.st.filter((x) => x !== s);
    log(st, p.id, 'combat', key, `💥 ${p.name} destroys ${owner ? owner.name + '’s ' : 'a '}${d.n} at ${key}.`, now, owner && owner.id);
    return `${d.n} destroyed.`;
  }
  log(st, p.id, 'combat', key, `🪓 ${p.name} batters the ${d.n} at ${key} (${s.hp} HP left).`, now);
  return `${d.n} damaged (${s.hp} HP left).`;
}

function doForge(st, p, act, now) {
  const name = cleanText(act.name, 18);
  if (name.length < 2) fail('Give your creation a name (2+ letters).');
  const emoji = firstGlyph(act.emoji) || '✨';
  if (act.kind === 'creature') {
    const pa = Math.max(1, Math.min(15, Math.floor(act.atk || 1))), ph = Math.max(1, Math.min(15, Math.floor(act.hp || 1)));
    const fly = !!act.fly, pts = pa + ph + (fly ? 4 : 0);
    if (pts > 28) fail('Too powerful! Spread at most 28 points.');
    const cost = { mana: pts * 5, gold: pts * 4 };
    spend(p, AP_COST.forge); pay(p, cost, name);
    const id = 'u' + st.nid++;
    st.bestiary[id] = { type: 'creature', n: name, e: emoji, atk: pa * 3, hp: ph * 10, fly, cost, by: p.id, color: p.color, custom: true };
    p.army[id] = 1; gain(p, 2);
    log(st, p.id, 'forge', p.pos, `✨ ${p.name} forges a legend: ${emoji} ${name}!`, now);
    hist(st, 'forge', `${p.name} forged a legend: ${emoji} ${name}.`, p.pos, now);
    return `${name} was born!`;
  }
  if (act.kind === 'structure') {
    const role = act.role, pts = Math.max(1, Math.min(12, Math.floor(act.pts || 1)));
    if (!['defense', 'gold', 'wood', 'stone', 'mana'].includes(role)) fail('Pick a role.');
    const r = st.regions[p.pos];
    const own = regionOwner(st, p.pos);
    if (own && !isAlly(st, own, p.id)) fail('Enemy territory!');
    if (r.st.length >= CONF.SLOTS) fail('This key is full.');
    if (r.t === 'water') fail('Not on open water.');
    const cost = { gold: pts * 8, stone: pts * 6, mana: pts * 4 };
    spend(p, AP_COST.forge); pay(p, cost, name);
    const id = 'c' + st.nid++;
    const def = { type: 'structure', n: name, e: emoji, cost, hp: 60 + pts * 15, custom: true, color: p.color };
    if (role === 'defense') def.def = Math.min(0.6, pts * 0.05); else def.inc = { [role]: Math.round(pts * 1.2 * 10) / 10 };
    st.bestiary[id] = def;
    r.st.push({ id: 's' + st.nid++, k: id, hp: def.hp, by: p.id }); gain(p, 2);
    log(st, p.id, 'forge', p.pos, `🏗️ ${p.name} raises ${emoji} ${name} at ${p.pos}!`, now);
    hist(st, 'forge', `${p.name} raised ${emoji} ${name} at ${regionName(st, p.pos)}.`, p.pos, now);
    return `${name} raised.`;
  }
  fail('Forge a creature or a structure.');
}

/* ---------- "while you were away" ---------- */
export function digestFor(st, uid) {
  const p = st.players[uid]; if (!p) return [];
  return st.log.filter((l) => l.i > (p.seen || 0) && l.u !== uid && (l.tg === uid || ['win', 'crown', 'event'].includes(l.k) || (l.k === 'raze' && l.tg === uid))).slice(-12);
}

/* ---------- text commands (the SMS-friendly language) ---------- */
const EMOJI_CMD = {
  '⬆': { a: 'move', dir: 'up' }, '⬇': { a: 'move', dir: 'down' }, '⬅': { a: 'move', dir: 'left' }, '➡': { a: 'move', dir: 'right' },
  '↑': { a: 'move', dir: 'up' }, '↓': { a: 'move', dir: 'down' }, '←': { a: 'move', dir: 'left' }, '→': { a: 'move', dir: 'right' },
  '⚔': { a: 'attack' }, '⛏': { a: 'gather' }, '🪤': { a: 'ambush' }, '🤝': { a: 'ally' }, '🌀': { a: 'blink' }, '🚩': { a: 'build', kind: 'banner' },
  '🐉': { a: 'summon', type: 'dragon' }, '👹': { a: 'summon', type: 'giant' }, '🔥': { a: 'summon', type: 'phoenix' },
  '🐺': { a: 'summon', type: 'wolf' }, '🌳': { a: 'summon', type: 'treant' }, '🧌': { a: 'summon', type: 'troll' },
  '🏰': { a: 'build', kind: 'castle' }, '🗼': { a: 'build', kind: 'tower' }, '🧱': { a: 'build', kind: 'wall' }, '🚜': { a: 'build', kind: 'farm' },
  '🪓': { a: 'build', kind: 'sawmill' }, '⚒': { a: 'build', kind: 'mine' }, '🛕': { a: 'build', kind: 'shrine' }, '🏪': { a: 'build', kind: 'market' },
  '⛺': { a: 'build', kind: 'barracks' }, '🌉': { a: 'build', kind: 'bridge' }, '🚪': { a: 'build', kind: 'portal' }, '🪺': { a: 'build', kind: 'roost' },
  '🌊': { a: 'spell', spell: 'flood' }, '⛰': { a: 'spell', spell: 'mountain' }, '🌲': { a: 'spell', spell: 'forest' }, '🌾': { a: 'spell', spell: 'meadow' },
  '🏜': { a: 'spell', spell: 'desert' }, '🪷': { a: 'spell', spell: 'swamp' }, '❄': { a: 'spell', spell: 'frost' },
  '🛡': { a: 'train', type: 'soldier' }, '🏹': { a: 'train', type: 'archer' }, '🐎': { a: 'train', type: 'knight' }, '🧙': { a: 'train', type: 'mage' },
  '🕳': { a: 'delve' }, '🗿': { a: 'investigate' }, '🔍': { a: 'search' },
};
const WORD_CMD = {
  end: { a: 'endturn' }, pass: { a: 'endturn' }, done: { a: 'endturn' }, endturn: { a: 'endturn' },
  up: { a: 'move', dir: 'up' }, north: { a: 'move', dir: 'up' }, down: { a: 'move', dir: 'down' }, south: { a: 'move', dir: 'down' },
  left: { a: 'move', dir: 'left' }, west: { a: 'move', dir: 'left' }, right: { a: 'move', dir: 'right' }, east: { a: 'move', dir: 'right' },
  move: { a: 'move' }, go: { a: 'move' }, walk: { a: 'move' }, attack: { a: 'attack' }, fight: { a: 'attack' }, gather: { a: 'gather' },
  mine: { a: 'gather' }, chop: { a: 'gather' }, harvest: { a: 'gather' }, train: { a: 'train' }, summon: { a: 'summon' }, build: { a: 'build' }, claim: { a: 'build', kind: 'banner' }, flood: { a: 'spell', spell: 'flood' },
  ambush: { a: 'ambush' }, ally: { a: 'ally' }, blink: { a: 'blink' }, upgrade: { a: 'upgrade' }, quick: { a: 'mode', mode: 'quick' }, saga: { a: 'mode', mode: 'saga' },
  forest: { a: 'spell', spell: 'forest' }, mountain: { a: 'spell', spell: 'mountain' }, meadow: { a: 'spell', spell: 'meadow' }, desert: { a: 'spell', spell: 'desert' }, swamp: { a: 'spell', spell: 'swamp' }, frost: { a: 'spell', spell: 'frost' }, winter: { a: 'spell', spell: 'frost' },
  delve: { a: 'delve' }, explore: { a: 'investigate' }, investigate: { a: 'investigate' }, search: { a: 'search' }, raid: { a: 'raid' }, trade: { a: 'trade' }, quest: { a: 'quest', op: 'accept' },
  status: { a: 'status' },
};
const RES_WORD = { gold: 'gold', coin: 'gold', coins: 'gold', wood: 'wood', stone: 'stone', rock: 'stone', mana: 'mana', magic: 'mana' };

export function parseCommand(input, st, uid) {
  const p = st.players[uid];
  let s = String(input || '').replace(/️/g, '').trim();
  if (!s) return { error: 'Try ➡️X to move, ⚔️X to attack, 🐉S to summon…' };
  const cps = Array.from(s);
  let cmd, rest;
  if (EMOJI_CMD[cps[0]]) { cmd = { ...EMOJI_CMD[cps[0]] }; rest = cps.slice(1).join(''); }
  else {
    const m = s.match(/^([a-zA-Z]+)\s*(.*)$/);
    if (st.set.cr !== false && (!m || !WORD_CMD[m[1].toLowerCase()] || ['summon', 'flood', 'forest', 'mountain', 'meadow', 'desert', 'swamp', 'frost'].includes(m[1].toLowerCase()) && /\s/.test(s) )) return { act: { a: 'imagine', text: s } };
    if (!m || !WORD_CMD[m[1].toLowerCase()]) return { error: `I don't know "${cps.slice(0, 12).join('')}". Try ➡️X, ⚔️X, 🐉S, 🚩, "build castle", "train knight 3", "delve", "trade 10 wood gold".` };
    cmd = { ...WORD_CMD[m[1].toLowerCase()] }; rest = m[2];
  }
  let key = null, n = null; const names = [];
  for (const t of rest.replace(/@/g, ' ').split(/\s+/).filter(Boolean)) {
    if (/^[a-zA-Z]$/.test(t) && !key) key = t.toUpperCase();
    else if (/^\d+$/.test(t)) n = parseInt(t, 10);
    else {
      const m = t.match(/^([a-zA-Z])(\d+)$/); // e.g. "x3"
      if (m && !key) { key = m[1].toUpperCase(); n = parseInt(m[2], 10); } else names.push(t.toLowerCase());
    }
  }
  const nameStr = names.join(' ');
  const findPlayer = () => Object.values(st.players).find((q) => q.id !== uid && (q.name.toLowerCase() === nameStr || q.name.toLowerCase().startsWith(nameStr))) || null;
  switch (cmd.a) {
    case 'move': {
      let dir = cmd.dir || names.find((w) => WORD_CMD[w] && WORD_CMD[w].dir) && WORD_CMD[names.find((w) => WORD_CMD[w] && WORD_CMD[w].dir)].dir;
      const to = key || (dir && step(p.pos, dir));
      if (!to) return { error: `Nothing ${dir || ''} of ${p.pos}.` };
      return { act: { a: 'move', to } };
    }
    case 'attack': {
      const act = { a: 'attack', key: key || p.pos };
      const q = nameStr ? findPlayer() : null; if (q) act.target = { k: 'player', id: q.id };
      return { act };
    }
    case 'endturn': return { act: { a: 'endturn' } };
    case 'gather': return { act: { a: 'gather' } };
    case 'ambush': return { act: { a: 'ambush' } };
    case 'delve': case 'investigate': case 'search': case 'raid': return { act: { a: cmd.a } };
    case 'quest': return { act: { a: 'quest', op: nameStr.startsWith('ab') ? 'abandon' : 'accept' } };
    case 'trade': {
      const rs = names.map((w) => RES_WORD[w]).filter(Boolean);
      if (rs.length < 2) return { error: 'Trade what for what? e.g. "trade 10 wood gold".' };
      return { act: { a: 'trade', give: rs[0], get: rs[1], n: n || 10 } };
    }
    case 'summon': {
      const type = cmd.type || Object.keys({ ...CREATURES, ...st.bestiary }).find((k) => (unitDef(st, k) || {}).n && (unitDef(st, k).n.toLowerCase() === nameStr || k === nameStr) && !UNITS[k]);
      if (!type) return { error: 'Summon what? 🐉 dragon, 👹 giant, 🔥 phoenix, 🐺 wolf, 🌳 treant, 🧌 troll.' };
      return { act: { a: 'summon', type, key: key || p.pos, wild: !!key && key !== p.pos } };
    }
    case 'build': {
      let kind = cmd.kind || Object.keys(STRUCTS).find((k) => k === nameStr || STRUCTS[k].n.toLowerCase() === nameStr);
      if (!kind) kind = Object.keys(st.bestiary).find((k) => st.bestiary[k].type === 'structure' && st.bestiary[k].n.toLowerCase() === nameStr);
      if (!kind && st.set.cr !== false) return { act: { a: 'imagine', text: s } };
      if (!kind) return { error: 'Build what? castle, banner, tower, wall, farm, sawmill, mine, shrine, market, barracks, bridge, portal, roost.' };
      if (key && key !== p.pos) return { error: 'You can only build on the key where you stand.' };
      return { act: { a: 'build', kind } };
    }
    case 'spell': return { act: { a: 'spell', spell: cmd.spell, key: key || p.pos } };
    case 'train': {
      const type = cmd.type || TRAINABLE.find((k) => k === nameStr || UNITS[k].n.toLowerCase() === nameStr);
      if (!type) return { error: 'Train what? soldier, archer, knight, mage (🛡️🏹🐎🧙).' };
      return { act: { a: 'train', type, n: n || 1 } };
    }
    case 'ally': {
      const q = findPlayer(); if (!q) return { error: 'Ally with whom? Type 🤝 and a player name.' };
      return { act: { a: 'ally', to: q.id } };
    }
    case 'blink':
      if (!key) return { error: 'Blink where? e.g. 🌀 D' };
      return { act: { a: 'blink', to: key } };
    case 'upgrade': return { act: { a: 'upgrade', stat: nameStr.startsWith('h') || nameStr.startsWith('t') ? 'hp' : 'atk' } };
    case 'mode': return { act: { a: 'mode', mode: cmd.mode } };
    case 'status': return { status: true };
    default: return { error: 'Unknown command.' };
  }
}

/* ---------- text rendering (for SMS play + sharing) ---------- */
export function statusText(st, uid, now = Date.now()) {
  const p = st.players[uid]; if (!p) return '';
  const RC = RACES[p.race] || {};
  const army = Object.entries(p.army).map(([t, n]) => `${(unitDef(st, t) || {}).n || '?'} x${n}`).join(', ');
  const r = st.regions[p.pos]; const tn = st.tn || {};
  const mine = tn.uid === uid; const cur = st.players[tn.uid];
  return [`${p.name} the ${RC.n || 'Hero'}  renown ${p.renown || 0}`, `At ${p.pos} ${regionName(st, p.pos)} (${TERRAIN[r.t].n})`,
    mine ? `Your turn (round ${tn.n}): move ${tn.mv ? 'used' : 'ready'}, create ${tn.cr ? 'used' : 'ready'}` : `Round ${tn.n}: ${cur ? cur.name : '?'} is playing`,
    `Army ${army}  power ${powerOf(st, p)}`].join('\n');
}

/* ---------- AI rivals (sandbox & solo play) ---------- */
const BOT_FOES = ['stone golem', 'wolf pack', 'fire wyvern', 'ice troll', 'giant spider', 'bog hydra', 'storm giant', 'shadow wraith'];
function humansAhead(st, p) {
  return Object.values(st.players).filter((q) => !q.bot && q.id !== p.id).sort((a, b) => dist(a.pos, GOAL) - dist(b.pos, GOAL));
}
/** One full AI turn: muster troops, maybe hinder the leading human with a creation, then step toward the Last Key. */
export function botTurn(st, id, now) {
  initTurns(st, now); const p = st.players[id]; if (!p || st.tn.uid !== id) return;
  const go = (a) => { try { return applyAction(st, id, a, now); } catch (e) { return { ok: false }; } };
  // create slot
  const foes = humansAhead(st, p);
  if (p.pos === START && (p.army.soldier || 0) < 8) go({ a: 'train', type: 'knight', n: 3 });
  else if (foes.length && rnd(st) < 0.45) {
    const f = foes[0];
    const prev = [f.pos, ...Object.values(neighbors(f.pos))].filter((k) => k !== START && k !== GOAL && st.regions[k].t !== 'water');
    const k = prev.length ? prev[Math.floor(rnd(st) * prev.length)] : null;
    if (k) { const r = go({ a: 'imagine', text: `summon a ${pick(st, BOT_FOES)} on ${k}` }); if (!r.ok && (st.tn.uid === id) && !st.tn.cr) go({ a: 'train', type: 'soldier', n: 2 }); }
  } else if (p.pos === START || st.regions[p.pos].st.some((s) => s.by === id)) go({ a: 'train', type: 'soldier', n: 2 });
  // move slot
  if (st.tn.uid === id && !st.tn.mv) {
    const here = enemiesAt(st, p.pos, p).filter(() => p.pos !== START);
    if (here.length && powerOf(st, p) > powerOf(st, here[0]) * 1.1) go({ a: 'attack', key: p.pos, target: { k: 'player', id: here[0].id } });
    else {
      const prev = { [p.pos]: null }; const q = [p.pos];
      while (q.length) { const k = q.shift(); if (k === GOAL) break;
        for (const n of Object.values(neighbors(k))) { if (n in prev) continue; const r = st.regions[n];
          if (r.t === 'water' && !hasBridge(r) && !armyTotals(st, p).fly) continue; prev[n] = k; q.push(n); } }
      if (GOAL in prev) {
        let k = GOAL; while (prev[k] !== p.pos && prev[k] !== null) k = prev[k];
        const mons = hostileMons(st, k, p);
        if (mons.length && monsterTotals(st, mons).hp > armyTotals(st, p).hp * 0.8) { p.army.knight = (p.army.knight || 0) + 2; }
        else go({ a: 'move', to: k });
      }
    }
  }
  if (st.tn.uid === id) go({ a: 'endturn' });
}
export function botPlay(st, id, now) { botTurn(st, id, now); }
/** Play every consecutive AI turn until a human is up (or the realm has no humans). Called by the store after a human acts. */
export function runBots(st, now) {
  initTurns(st, now);
  const humans = Object.values(st.players).some((p) => !p.bot);
  for (let g = 0; g < 64; g++) {
    const cur = st.players[st.tn.uid]; if (!cur || !cur.bot) return;
    if (!humans && g > 24) return;
    botTurn(st, cur.id, now);
  }
}
