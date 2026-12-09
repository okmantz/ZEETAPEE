// Zeetapee: The Last Key — pure rules engine.
// No DOM, no network. The same code runs in the browser, in Firebase transactions,
// in the local sandbox, and in Node tests. State is plain JSON.

import {
  KEYS, POS, START, GOAL, DIRS, TERRAIN, STRUCTS, UNITS, CREATURES, SPELLS, CONF, AP_COST,
  TRAINABLE, PLAYER_COLORS, PLAYER_EMOJI, neighbors, step, dist,
} from './data.js';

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
const cleanText = (s, n) => String(s || '').replace(/[<>&"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const firstGlyph = (s) => { const a = Array.from(String(s || '').trim()); return a.length ? a.slice(0, 2).join('') : ''; };
const fmtCost = (c) => Object.entries(c).map(([k, v]) => `${v}${({ gold: '🪙', wood: '🪵', stone: '🪨', mana: '✨' })[k]}`).join(' ');

function log(st, uid, k, key, m, now) {
  st.log.push({ i: st.nid++, t: now, u: uid || null, k, key: key || null, m });
  if (st.log.length > 80) st.log.splice(0, st.log.length - 80);
}

/* ---------- definitions lookups (base + custom "forged" things) ---------- */
export function unitDef(st, t) {
  return UNITS[t] || CREATURES[t] || (st.bestiary[t] && st.bestiary[t].type === 'creature' ? st.bestiary[t] : null);
}
export function structDef(st, k) {
  return STRUCTS[k] || (st.bestiary[k] && st.bestiary[k].type === 'structure' ? st.bestiary[k] : null);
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

export function newCampaign({ name, seed, win = 'race', coronationMs = 600000, now = Date.now() }) {
  const st = {
    v: 1, name: cleanText(name, 40) || 'Untitled Realm', seed: seed >>> 0, rs: seed >>> 0, era: 1,
    set: { win, coronationMs }, created: now, players: {}, regions: {}, bestiary: {},
    allies: {}, prop: {}, crown: null, legends: [], log: [], nid: 1,
  };
  const bag = ['meadow', 'meadow', 'meadow', 'meadow', 'meadow', 'forest', 'forest', 'forest', 'forest',
    'mountain', 'mountain', 'mountain', 'swamp', 'swamp', 'desert', 'desert', 'water', 'water'];
  for (const k of KEYS) {
    const t = k === START ? 'meadow' : k === GOAL ? 'mountain' : pick(st, bag);
    st.regions[k] = { t, st: [], mon: [], n: null, dc: null };
  }
  let guard = 0;
  while (!pathExists(st.regions) && guard++ < 50) {
    const w = KEYS.filter((k) => st.regions[k].t === 'water');
    st.regions[pick(st, w)].t = 'meadow';
  }
  seedMonsters(st, 6);
  log(st, null, 'info', null, `🌍 The realm of ${st.name} awakens. Race to ${GOAL}!`, now);
  return st;
}

function seedMonsters(st, n) {
  const types = ['wolf', 'troll', 'giant', 'wolf', 'dragon', 'troll'];
  const cand = KEYS.filter((k) => k !== START && k !== GOAL && dist(START, k) > 2 && st.regions[k].t !== 'water');
  for (let i = 0; i < n && cand.length; i++) {
    const k = cand.splice(Math.floor(rnd(st) * cand.length), 1)[0];
    let type = types[i % types.length];
    if (type === 'dragon' && dist(START, k) < 6) type = 'giant';
    if (st.regions[k].mon.length === 0) st.regions[k].mon.push(newMonster(st, type, null));
  }
}
function newMonster(st, type, by) {
  const d = unitDef(st, type);
  return { id: 'm' + st.nid++, k: type, hp: d.hp, by: by || null };
}

export function addPlayer(st, uid, name, color, now = Date.now(), opts = {}) {
  if (st.players[uid]) return st.players[uid];
  const idx = Object.keys(st.players).length;
  st.players[uid] = {
    id: uid, name: cleanText(name, 16) || 'Wanderer', emoji: PLAYER_EMOJI[idx % PLAYER_EMOJI.length], color: color || PLAYER_COLORS[idx % PLAYER_COLORS.length],
    pos: START, prev: null, res: { gold: 40, wood: 30, stone: 20, mana: 20 },
    army: { hero: 1, soldier: 3 }, up: { atk: 0, hp: 0 }, ap: CONF.START_AP, apT: now, lastAct: now,
    mode: 'quick', amb: null, kills: 0, wins: 0, settled: now, joined: now, bot: !!opts.bot,
  };
  log(st, uid, 'info', START, `🚪 ${st.players[uid].name} enters the realm at ${START}.`, now);
  return st.players[uid];
}

/* ---------- action points ---------- */
export function capOf(p) { return p.mode === 'saga' ? CONF.SAGA_CAP : CONF.QUICK_CAP; }
export function apOf(p, now) {
  const dt = Math.max(0, now - p.apT);
  let gain;
  if (p.mode === 'saga') {
    const fastDt = Math.max(0, Math.min(now, p.lastAct + CONF.SAGA_WINDOW) - p.apT);
    gain = fastDt / CONF.SAGA_MS + (dt - fastDt) / CONF.QUICK_MS;
  } else gain = dt / CONF.QUICK_MS;
  const cap = capOf(p);
  return p.ap >= cap ? p.ap : Math.min(cap, p.ap + gain);
}
export function sagaActive(p, now) { return p.mode === 'saga' && now < p.lastAct + CONF.SAGA_WINDOW; }
function regen(p, now) { p.ap = apOf(p, now); p.apT = now; }
function spend(p, n) {
  if (p.ap + 1e-9 < n) fail(`Not enough action points (need ${n} ⚡, have ${Math.floor(p.ap)}).`);
  p.ap -= n;
}

/* ---------- resources ---------- */
export function canAfford(p, cost) { return Object.entries(cost).every(([k, v]) => (p.res[k] || 0) >= v); }
function pay(p, cost, what) {
  if (!canAfford(p, cost)) fail(`Not enough resources for ${what} (needs ${fmtCost(cost)}).`);
  for (const [k, v] of Object.entries(cost)) p.res[k] = Math.round((p.res[k] - v) * 100) / 100;
}
function scaleCost(cost, f) {
  const o = {}; for (const [k, v] of Object.entries(cost)) o[k] = Math.max(1, Math.ceil(v * f)); return o;
}
function settle(st, p, now) {
  const hours = Math.min(24, Math.max(0, (now - p.settled) / 3600000));
  p.settled = now;
  if (hours <= 0) return;
  for (const r of Object.values(st.regions)) for (const s of r.st) {
    if (s.by !== p.id) continue;
    const d = structDef(st, s.k); if (!d || !d.inc) continue;
    for (const [k, v] of Object.entries(d.inc)) p.res[k] = Math.round((p.res[k] + v * hours) * 100) / 100;
  }
}
export function incomePerHour(st, uid) {
  const out = { gold: 0, wood: 0, stone: 0, mana: 0 };
  for (const r of Object.values(st.regions)) for (const s of r.st) {
    if (s.by !== uid) continue; const d = structDef(st, s.k);
    if (d && d.inc) for (const [k, v] of Object.entries(d.inc)) out[k] += v;
  }
  return out;
}

/* ---------- region helpers ---------- */
export function regionOwner(st, key) {
  const r = st.regions[key];
  const c = r.st.find((s) => s.k === 'castle');
  return (c || r.st[0] || {}).by || null;
}
function hasBridge(r) { return r.st.some((s) => (structDef2(s)).bridge); }
function structDef2(s) { return STRUCTS[s.k] || s.cd || {}; }
function defBonus(st, key, forId) {
  const r = st.regions[key]; let d = (TERRAIN[r.t] || {}).def || 0;
  for (const s of r.st) {
    const sd = structDef(st, s.k);
    if (sd && sd.def && isAlly(st, s.by, forId)) d += sd.def;
  }
  return Math.min(0.7, d);
}
export function armyTotals(st, p) {
  let atk = 0, hp = 0, fly = false;
  for (const [t, n] of Object.entries(p.army)) {
    const u = unitDef(st, t); if (!u || n <= 0) continue;
    atk += n * u.atk * (1 + 0.1 * p.up.atk); hp += n * u.hp * (1 + 0.1 * p.up.hp);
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
const hostileMons = (st, key, p) => st.regions[key].mon.filter((m) => !(m.by && isAlly(st, m.by, p.id)));

/* ---------- combat ---------- */
function fight(st, A, D, fs) {
  let ha = A.hp, hd = D.hp;
  for (let r = 0; r < 6 && ha > 0 && hd > 0; r++) {
    const fa = 0.85 + rnd(st) * 0.3, fd = 0.85 + rnd(st) * 0.3;
    const dmgA = A.atk * 0.35 * fa * (ha / A.hp) * (1 - Math.min(0.7, D.def || 0)) * (r === 0 && fs === 'A' ? 1.6 : 1);
    const dmgD = D.atk * 0.35 * fd * (hd / D.hp) * (1 - Math.min(0.7, A.def || 0)) * (r === 0 && fs === 'D' ? 1.6 : 1);
    if (r === 0 && fs === 'A') { hd -= dmgA; if (hd > 0) ha -= dmgD; }
    else if (r === 0 && fs === 'D') { ha -= dmgD; if (ha > 0) hd -= dmgA; }
    else { hd -= dmgA; ha -= dmgD; }
  }
  const ra = Math.max(0, ha) / A.hp, rd = Math.max(0, hd) / D.hp;
  let aWins;
  if (rd <= 0 && ra > 0) aWins = true; else if (ra <= 0 && rd > 0) aWins = false; else aWins = ra > rd;
  return { ra, rd, aWins };
}
function scaleArmy(st, p, ratio) {
  for (const [t, n] of Object.entries(p.army)) {
    let k = Math.floor(n * ratio + rnd(st));
    if (t === 'hero') k = Math.max(1, k);
    if (k <= 0) delete p.army[t]; else p.army[t] = Math.min(n, k);
  }
}
function respawn(st, p, now) {
  p.pos = START; p.prev = null; p.amb = null; p.army = { hero: 1, soldier: 2 };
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
// Player vs player. A is the striker, D the one struck. loserOnRetreat handled here.
function pvp(st, A, D, key, opts, now) {
  const ta = armyTotals(st, A), td = armyTotals(st, D);
  const r = fight(st, { ...ta, def: opts.defA || 0 }, { ...td, def: opts.defD || 0 }, opts.fs || null);
  scaleArmy(st, A, r.ra); scaleArmy(st, D, r.rd);
  const win = r.aWins ? A : D, lose = r.aWins ? D : A;
  const ratioL = r.aWins ? r.rd : r.ra;
  const loot = lootFrom(lose, win); win.kills++;
  const lt = Object.keys(loot).length ? ` Loot: ${fmtCost(loot)}.` : '';
  log(st, win.id, 'combat', key, `⚔️ ${win.name} defeats ${lose.name} at ${key}!${lt}`, now);
  dropCrownIf(st, lose, now);
  if (ratioL < 0.15) respawn(st, lose, now);
  else if (lose.pos === key) {
    lose.pos = (lose.prev && lose.prev !== key && lose.prev in POS) ? lose.prev : START; lose.amb = null;
    log(st, lose.id, 'move', lose.pos, `🏳️ ${lose.name} retreats to ${lose.pos}.`, now);
  }
  return win;
}
function fightMonsters(st, p, key, mons, opts, now) {
  const A = { ...armyTotals(st, p), def: opts.defA || 0 };
  const D = { ...monsterTotals(st, mons), def: 0 };
  const r = fight(st, A, D, opts.fs || null);
  scaleArmy(st, p, r.ra);
  const names = mons.map((m) => unitDef(st, m.k).e).join('');
  if (r.aWins) {
    let gold = 0, mana = 0;
    for (const m of mons) { const d = unitDef(st, m.k); gold += Math.floor(d.hp * 0.3); mana += Math.floor(d.hp * 0.1); }
    p.res.gold += gold; p.res.mana += mana; p.kills += mons.length;
    st.regions[key].mon = st.regions[key].mon.filter((m) => !mons.includes(m));
    log(st, p.id, 'combat', key, `⚔️ ${p.name} slays ${names} at ${key}! Loot: ${gold}🪙 ${mana}✨.`, now);
    return true;
  }
  for (const m of mons) m.hp = Math.max(1, m.hp * r.rd);
  log(st, p.id, 'combat', key, `🩸 ${names} at ${key} drive ${p.name} back!`, now);
  if (r.ra < 0.12) { dropCrownIf(st, p, now); respawn(st, p, now); }
  return false;
}

/* ---------- movement ---------- */
export function moveCost(st, p, key) {
  const r = st.regions[key]; if (!r) fail(`There is no key ${key}.`);
  const t = TERRAIN[r.t];
  if (r.t === 'water') {
    if (hasBridge(r)) return 1;
    if (armyTotals(st, p).fly) return 2;
    fail(`${key} is flooded! Build a 🌉 bridge, fly (🐉/🔥), or 🌀 blink across.`);
  }
  return t.cost;
}
function enterRegion(st, p, key, now) {
  const from = p.pos;
  if (key !== START) {
    const mons = hostileMons(st, key, p);
    if (mons.length && !fightMonsters(st, p, key, mons, {}, now)) return false;
    for (const q of enemiesAt(st, key, p).filter((x) => x.amb === key)) {
      q.amb = null;
      log(st, q.id, 'ambush', key, `🪤 ${q.name} springs an ambush on ${p.name} at ${key}!`, now);
      const win = pvp(st, q, p, key, { fs: 'A', defA: defBonus(st, key, q.id), defD: 0 }, now);
      if (win !== p) return false;
    }
  }
  p.prev = from; p.pos = key; p.amb = null;
  log(st, p.id, 'move', key, `${dirArrow(from, key)} ${p.name} moves ${from}→${key}.`, now);
  if (key === GOAL && st.set.win === 'race') claimCrown(st, p, now);
  return true;
}
function dirArrow(a, b) { const d = Object.entries(neighbors(a)).find(([, n]) => n === b); return d ? ({ up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️' })[d[0]] : '🌀'; }
function claimCrown(st, p, now) {
  if (st.crown && st.crown.uid !== p.id) return;
  if (st.crown) return;
  st.crown = { uid: p.id, since: now };
  log(st, p.id, 'crown', GOAL, `👑 ${p.name} reaches the Last Key (${GOAL})!` + (st.set.coronationMs ? ' The coronation begins — hold it or fall!' : ''), now);
  if (!st.set.coronationMs) victory(st, p, now);
}
function victory(st, p, now) {
  p.wins++;
  st.legends.push({ era: st.era, uid: p.id, name: p.name, color: p.color, t: now });
  log(st, p.id, 'win', GOAL, `🏆 ${p.name} is crowned victor of Era ${st.era}! A new era dawns — the world remains.`, now);
  st.era++; st.crown = null; st.prop = {};
  for (const q of Object.values(st.players)) {
    q.pos = START; q.prev = null; q.amb = null;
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
  if (now - c.since >= st.set.coronationMs) victory(st, h, now);
}

/* ---------- the main entry point ---------- */
export function applyAction(st, uid, act, now = Date.now()) {
  const snap = JSON.stringify(st);
  try {
    const p = st.players[uid];
    if (!p) fail('You have not joined this realm yet.');
    checkCrown(st, now);
    regen(p, now); settle(st, p, now);
    if (act.a !== 'tick') p.lastAct = now;
    const msg = run(st, p, act, now) || 'Done.';
    checkCrown(st, now);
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

function targetKey(st, p, act, maxDist = 1) {
  const key = String(act.key || p.pos).toUpperCase();
  if (!POS[key]) fail(`There is no key "${act.key}".`);
  if (dist(p.pos, key) > maxDist) fail(maxDist === 1 ? `${key} is too far — you can only reach your own key or a neighbor.` : `${key} is too far (max ${maxDist} keys away).`);
  return key;
}

function run(st, p, act, now) {
  switch (act.a) {
    case 'tick': return 'ok';
    case 'mode': {
      if (!['quick', 'saga'].includes(act.mode)) fail('Unknown mode.');
      p.mode = act.mode; p.lastAct = now;
      return act.mode === 'saga' ? '🏰 Saga mode: big cap, fast regeneration while you play.' : '⚡ Quick mode: relaxed pace, play in short bursts.';
    }
    case 'move': {
      const to = String(act.to || '').toUpperCase();
      if (!POS[to]) fail('Where to?');
      if (!Object.values(neighbors(p.pos)).includes(to)) fail(`${to} is not next to ${p.pos}. Move one key at a time (⬆️⬇️⬅️➡️).`);
      const c = moveCost(st, p, to); spend(p, c);
      return enterRegion(st, p, to, now) ? `Moved to ${to}.` : `The way to ${to} was barred!`;
    }
    case 'portal': {
      const to = String(act.to || '').toUpperCase();
      const here = st.regions[p.pos], there = st.regions[to];
      if (!there) fail('Pick a destination portal.');
      const mine = (r) => r.st.some((s) => (STRUCTS[s.k] || {}).portal && isAlly(st, s.by, p.id));
      if (!mine(here)) fail('You are not standing at one of your portals.');
      if (!mine(there) || to === p.pos) fail('That key has no linked portal.');
      spend(p, AP_COST.portal);
      return enterRegion(st, p, to, now) ? `Stepped through the portal to ${to}.` : 'The portal spat you back!';
    }
    case 'blink': {
      const to = targetKey(st, p, { key: act.to }, 3);
      if (to === p.pos) fail('You are already there.');
      if (st.regions[to].t === 'water' && !hasBridge(st.regions[to]) && !armyTotals(st, p).fly) fail('You cannot blink into open water.');
      spend(p, AP_COST.blink); pay(p, { mana: 40 }, 'blink');
      return enterRegion(st, p, to, now) ? `Blinked to ${to}.` : 'The blink was intercepted!';
    }
    case 'gather': {
      const r = st.regions[p.pos];
      if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here!');
      spend(p, AP_COST.gather);
      const t = TERRAIN[r.t], got = {};
      for (const [k, v] of Object.entries(t.yield)) {
        const bonus = r.st.some((s) => s.by === p.id && ((structDef(st, s.k) || {}).inc || {})[k]) ? 2 : 0;
        const a = v + bonus + Math.floor(rnd(st) * 2); p.res[k] += a; got[k] = a;
      }
      log(st, p.id, 'gather', p.pos, `⛏️ ${p.name} gathers ${fmtCost(got)} at ${p.pos}.`, now);
      return `Gathered ${fmtCost(got)}.`;
    }
    case 'build': return doBuild(st, p, act, now);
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
    case 'spell': return doSpell(st, p, act, now);
    case 'attack': return doAttack(st, p, act, now);
    case 'ambush': {
      if (p.pos === START) fail('The gate is sanctuary — no ambushes at Z.');
      spend(p, AP_COST.ambush); p.amb = p.pos;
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
      log(st, p.id, 'decree', p.pos, `📜 ${p.name} names ${p.pos} “${r.n || p.pos}”.${text ? ' “' + text + '”' : ''}`, now);
      return 'Decree etched into the land.';
    }
    case 'ally': {
      const o = st.players[act.to]; if (!o || o.id === p.id) fail('Choose another player.');
      if (isAlly(st, p.id, o.id)) fail('You are already allies.');
      const rev = `${o.id}|${p.id}`;
      if (st.prop[rev]) { delete st.prop[rev]; st.allies[pairKey(p.id, o.id)] = 1;
        log(st, p.id, 'ally', null, `🤝 ${p.name} and ${o.name} are now allies!`, now); return 'Alliance formed!'; }
      st.prop[`${p.id}|${o.id}`] = 1;
      log(st, p.id, 'ally', null, `🕊️ ${p.name} offers an alliance to ${o.name}.`, now);
      return 'Offer sent.';
    }
    case 'break': {
      const o = st.players[act.with]; if (!o) fail('Unknown player.');
      delete st.allies[pairKey(p.id, o.id)]; delete st.prop[`${p.id}|${o.id}`]; delete st.prop[`${o.id}|${p.id}`];
      log(st, p.id, 'ally', null, `💔 ${p.name} ends their pact with ${o.name}.`, now);
      return 'Alliance ended.';
    }
    case 'gift': {
      const o = st.players[act.to]; if (!o || !isAlly(st, p.id, o.id) || o.id === p.id) fail('You can only gift to allies.');
      const k = act.res, a = Math.floor(act.amt || 0);
      if (!(k in p.res) || a <= 0) fail('Pick a resource and amount.');
      pay(p, { [k]: a }, 'the gift'); o.res[k] += a;
      log(st, p.id, 'ally', null, `🎁 ${p.name} gifts ${a} ${k} to ${o.name}.`, now);
      return 'Gift sent.';
    }
    default: fail(`Unknown action "${act.a}".`);
  }
}

function doBuild(st, p, act, now) {
  const kind = act.kind, d = structDef(st, kind);
  if (!d) fail('Unknown structure.');
  const r = st.regions[p.pos];
  if (hostileMons(st, p.pos, p).length) fail('Monsters lurk here!');
  const own = regionOwner(st, p.pos);
  if (own && !isAlly(st, own, p.id)) fail('Enemy territory! Capture their castle first.');
  if (r.st.length >= CONF.SLOTS) fail(`This key is full (${CONF.SLOTS} slots).`);
  if (d.on && !d.on.includes(r.t)) fail(`${d.n} can only be built on ${d.on.join(' / ')}.`);
  if (r.t === 'water' && !d.bridge) fail('Only bridges can be built on water.');
  if (d.max && r.st.some((s) => s.k === kind)) fail(`Only one ${d.n} per key.`);
  if (d.bridge && r.st.some((s) => (structDef(st, s.k) || {}).bridge)) fail('Already bridged.');
  spend(p, AP_COST.build); pay(p, d.cost, d.n);
  const s = { id: 's' + st.nid++, k: kind, hp: d.hp, by: p.id };
  r.st.push(s);
  log(st, p.id, 'build', p.pos, `${d.e} ${p.name} builds a ${d.n} at ${p.pos}.`, now);
  return `${d.n} built.`;
}

function doSummon(st, p, act, now) {
  const t = act.type, d = unitDef(st, t);
  if (!d || UNITS[t]) fail('Unknown creature.');
  const roost = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'roost');
  const base = d.cost || { mana: 40, gold: 30 };
  const cost = roost ? scaleCost(base, 0.7) : base;
  const key = String(act.key || p.pos).toUpperCase();
  const wild = !!act.wild && key !== p.pos;
  if (!POS[key]) fail('Unknown key.');
  if (wild) {
    const reach = st.regions[p.pos].st.some((s) => s.by === p.id && s.k === 'roost') ? 3 : 2;
    if (dist(p.pos, key) > reach) fail(`Too far to unleash it there (max ${reach} keys).`);
    if (key === START) fail('Z is sanctuary — nothing may be summoned there.');
    spend(p, AP_COST.summon); pay(p, cost, d.n);
    const m = newMonster(st, t, p.id); st.regions[key].mon.push(m);
    log(st, p.id, 'spawn', key, `${d.e} A wild ${d.n} is unleashed at ${key}!`, now);
    // Surprise: it strikes any hostile player already standing there.
    for (const q of enemiesAt(st, key, p)) {
      const A = { ...monsterTotals(st, [m]), def: 0 }, B = { ...armyTotals(st, q), def: defBonus(st, key, q.id) };
      const r = fight(st, A, B, 'A');
      scaleArmy(st, q, r.rd); m.hp = Math.max(1, m.hp * r.ra);
      log(st, q.id, 'combat', key, `🔥 The ${d.n} ambushes ${q.name} at ${key}!`, now);
      if (!r.aWins) { st.regions[key].mon = st.regions[key].mon.filter((x) => x !== m); q.kills++; log(st, q.id, 'combat', key, `⚔️ ${q.name} slays the ${d.n}!`, now); }
      else if (r.rd < 0.12) { dropCrownIf(st, q, now); respawn(st, q, now); }
    }
    return `${d.n} unleashed at ${key}.`;
  }
  spend(p, AP_COST.summon); pay(p, cost, d.n);
  p.army[t] = (p.army[t] || 0) + 1;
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
  if (own && !isAlly(st, own, p.id) && r.st.some((s) => s.k === 'castle')) fail('A castle’s wards resist your magic.');
  spend(p, AP_COST.spell); pay(p, sp.cost, sp.n);
  r.t = sp.to;
  if (sp.to !== 'water') r.st = r.st.filter((s) => !(structDef(st, s.k) || {}).bridge);
  if (sp.to === 'water') for (const s of r.st) { const d = structDef(st, s.k); if (!d.bridge) s.hp = Math.max(1, Math.floor(s.hp * 0.7)); }
  r.st = r.st.filter((s) => { const d = structDef(st, s.k) || {}; return !d.on || d.on.includes(r.t); });
  if (sp.to === 'water') for (const q of Object.values(st.players)) if (q.pos === key && !armyTotals(st, q).fly && !hasBridge(r)) scaleArmy(st, q, 0.8);
  log(st, p.id, 'spell', key, `${sp.e} ${p.name} casts ${sp.n} on ${key}!`, now);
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
    else if (r.st.some((s) => !isAlly(st, s.by, p.id))) tgt = { k: 'struct' };
    else fail(`Nothing to attack at ${key}.`);
  }
  if (tgt.k === 'player') {
    const q = st.players[tgt.id];
    if (!q || q.pos !== key || isAlly(st, p.id, q.id)) fail('That player is not there (or is your ally).');
    spend(p, AP_COST.attack);
    const fs = p.pos === key && p.amb === key ? 'A' : null; if (fs) p.amb = null;
    const win = pvp(st, p, q, key, { fs, defA: 0, defD: defBonus(st, key, q.id) }, now);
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
  const targets = r.st.filter((s) => !isAlly(st, s.by, p.id));
  if (!targets.length) fail('No enemy structures here.');
  spend(p, AP_COST.attack);
  const s = targets.find((x) => x.k === 'castle') || targets[0];
  const dmg = Math.round(armyTotals(st, p).atk * 0.9 * (0.85 + rnd(st) * 0.3));
  s.hp -= dmg;
  const d = structDef(st, s.k), owner = st.players[s.by];
  if (s.hp <= 0) {
    if (s.k === 'castle') { s.by = p.id; s.hp = Math.round(d.hp * 0.4); log(st, p.id, 'combat', key, `🏰 ${p.name} captures the castle at ${key} from ${owner ? owner.name : 'its lord'}!`, now); return 'Castle captured!'; }
    r.st = r.st.filter((x) => x !== s);
    log(st, p.id, 'combat', key, `💥 ${p.name} destroys ${owner ? owner.name + '’s ' : 'a '}${d.n} at ${key}.`, now);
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
    p.army[id] = 1;
    log(st, p.id, 'forge', p.pos, `✨ ${p.name} forges a legend: ${emoji} ${name}!`, now);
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
    r.st.push({ id: 's' + st.nid++, k: id, hp: def.hp, by: p.id });
    log(st, p.id, 'forge', p.pos, `🏗️ ${p.name} raises ${emoji} ${name} at ${p.pos}!`, now);
    return `${name} raised.`;
  }
  fail('Forge a creature or a structure.');
}

/* ---------- text commands (the SMS-friendly language) ---------- */
const EMOJI_CMD = {
  '⬆': { a: 'move', dir: 'up' }, '⬇': { a: 'move', dir: 'down' }, '⬅': { a: 'move', dir: 'left' }, '➡': { a: 'move', dir: 'right' },
  '↑': { a: 'move', dir: 'up' }, '↓': { a: 'move', dir: 'down' }, '←': { a: 'move', dir: 'left' }, '→': { a: 'move', dir: 'right' },
  '⚔': { a: 'attack' }, '⛏': { a: 'gather' }, '🪤': { a: 'ambush' }, '🤝': { a: 'ally' }, '🌀': { a: 'blink' },
  '🐉': { a: 'summon', type: 'dragon' }, '👹': { a: 'summon', type: 'giant' }, '🔥': { a: 'summon', type: 'phoenix' },
  '🐺': { a: 'summon', type: 'wolf' }, '🌳': { a: 'summon', type: 'treant' }, '🧌': { a: 'summon', type: 'troll' },
  '🏰': { a: 'build', kind: 'castle' }, '🗼': { a: 'build', kind: 'tower' }, '🧱': { a: 'build', kind: 'wall' }, '🚜': { a: 'build', kind: 'farm' },
  '🪓': { a: 'build', kind: 'sawmill' }, '⚒': { a: 'build', kind: 'mine' }, '🛕': { a: 'build', kind: 'shrine' }, '🏪': { a: 'build', kind: 'market' },
  '⛺': { a: 'build', kind: 'barracks' }, '🌉': { a: 'build', kind: 'bridge' }, '🚪': { a: 'build', kind: 'portal' }, '🪺': { a: 'build', kind: 'roost' },
  '🌊': { a: 'spell', spell: 'flood' }, '⛰': { a: 'spell', spell: 'mountain' }, '🌲': { a: 'spell', spell: 'forest' }, '🌾': { a: 'spell', spell: 'meadow' },
  '🏜': { a: 'spell', spell: 'desert' }, '🪷': { a: 'spell', spell: 'swamp' },
  '🛡': { a: 'train', type: 'soldier' }, '🏹': { a: 'train', type: 'archer' }, '🐎': { a: 'train', type: 'knight' }, '🧙': { a: 'train', type: 'mage' },
};
const WORD_CMD = {
  up: { a: 'move', dir: 'up' }, north: { a: 'move', dir: 'up' }, down: { a: 'move', dir: 'down' }, south: { a: 'move', dir: 'down' },
  left: { a: 'move', dir: 'left' }, west: { a: 'move', dir: 'left' }, right: { a: 'move', dir: 'right' }, east: { a: 'move', dir: 'right' },
  move: { a: 'move' }, go: { a: 'move' }, walk: { a: 'move' }, attack: { a: 'attack' }, fight: { a: 'attack' }, gather: { a: 'gather' },
  mine: { a: 'gather' }, train: { a: 'train' }, summon: { a: 'summon' }, build: { a: 'build' }, flood: { a: 'spell', spell: 'flood' },
  ambush: { a: 'ambush' }, ally: { a: 'ally' }, blink: { a: 'blink' }, upgrade: { a: 'upgrade' }, quick: { a: 'mode', mode: 'quick' }, saga: { a: 'mode', mode: 'saga' },
  forest: { a: 'spell', spell: 'forest' }, mountain: { a: 'spell', spell: 'mountain' }, meadow: { a: 'spell', spell: 'meadow' }, desert: { a: 'spell', spell: 'desert' }, swamp: { a: 'spell', spell: 'swamp' },
  status: { a: 'status' },
};

export function parseCommand(input, st, uid) {
  const p = st.players[uid];
  let s = String(input || '').replace(/️/g, '').trim();
  if (!s) return { error: 'Try ➡️X to move, ⚔️X to attack, 🐉S to summon…' };
  const cps = Array.from(s);
  let cmd, rest;
  if (EMOJI_CMD[cps[0]]) { cmd = { ...EMOJI_CMD[cps[0]] }; rest = cps.slice(1).join(''); }
  else {
    const m = s.match(/^([a-zA-Z]+)\s*(.*)$/);
    if (!m || !WORD_CMD[m[1].toLowerCase()]) return { error: `I don't know "${cps.slice(0, 12).join('')}". Try ➡️X, ⚔️X, 🐉S, "build castle", "train knight 3".` };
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
    case 'gather': return { act: { a: 'gather' } };
    case 'ambush': return { act: { a: 'ambush' } };
    case 'summon': {
      const type = cmd.type || Object.keys({ ...CREATURES, ...st.bestiary }).find((k) => (unitDef(st, k) || {}).n && (unitDef(st, k).n.toLowerCase() === nameStr || k === nameStr) && !UNITS[k]);
      if (!type) return { error: 'Summon what? 🐉 dragon, 👹 giant, 🔥 phoenix, 🐺 wolf, 🌳 treant, 🧌 troll.' };
      return { act: { a: 'summon', type, key: key || p.pos, wild: !!key && key !== p.pos } };
    }
    case 'build': {
      let kind = cmd.kind || Object.keys(STRUCTS).find((k) => k === nameStr || STRUCTS[k].n.toLowerCase() === nameStr);
      if (!kind) kind = Object.keys(st.bestiary).find((k) => st.bestiary[k].type === 'structure' && st.bestiary[k].n.toLowerCase() === nameStr);
      if (!kind) return { error: 'Build what? castle, tower, wall, farm, sawmill, mine, shrine, market, barracks, bridge, portal, roost.' };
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
  const a = apOf(p, now);
  const army = Object.entries(p.army).map(([t, n]) => `${(unitDef(st, t) || {}).e || '?'}×${n}`).join(' ');
  const r = st.regions[p.pos];
  return [`📍 ${p.pos} (${TERRAIN[r.t].n})  ⚡${Math.floor(a)}/${capOf(p)}`,
    `🪙${Math.floor(p.res.gold)} 🪵${Math.floor(p.res.wood)} 🪨${Math.floor(p.res.stone)} ✨${Math.floor(p.res.mana)}`,
    `Army ${army}  ⚔️${powerOf(st, p)}`].join('\n');
}

/* ---------- a tiny rival AI (used in the local sandbox) ---------- */
export function botPlay(st, id, now, steps = 2) {
  const p = st.players[id]; if (!p) return;
  p.mode = 'saga';
  for (let i = 0; i < steps; i++) {
    const a = apOf(p, now); if (a < 1) return;
    let res;
    const here = enemiesAt(st, p.pos, p).filter(() => p.pos !== START);
    if (here.length && powerOf(st, p) > powerOf(st, here[0]) * 1.1) res = applyAction(st, id, { a: 'attack', key: p.pos, target: { k: 'player', id: here[0].id } }, now);
    else if (p.res.gold >= 30 && p.pos === START && (p.army.soldier || 0) < 12) res = applyAction(st, id, { a: 'train', type: 'knight', n: 1 }, now);
    else if (p.res.gold >= 40 && (p.army.soldier || 0) < 8 && (p.pos === START)) res = applyAction(st, id, { a: 'train', type: 'soldier', n: 3 }, now);
    else if (powerOf(st, p) < 24 && p.res.gold < 30) res = applyAction(st, id, { a: 'gather' }, now);
    else {
      // BFS to the Last Key
      const prev = { [p.pos]: null }; const q = [p.pos];
      while (q.length) { const k = q.shift(); if (k === GOAL) break;
        for (const n of Object.values(neighbors(k))) { if (n in prev) continue; const r = st.regions[n];
          if (r.t === 'water' && !hasBridge(r) && !armyTotals(st, p).fly) continue; prev[n] = k; q.push(n); } }
      let k = GOAL; if (!(k in prev)) { res = applyAction(st, id, { a: 'gather' }, now); }
      else { while (prev[k] !== p.pos && prev[k] !== null) k = prev[k];
        const mons = hostileMons(st, k, p);
        if (mons.length && monsterTotals(st, mons).hp > armyTotals(st, p).hp * 0.8) {
          // sandbox AI cheat: hire mercenaries in the field when blocked
          if (p.res.gold >= 40) { p.res.gold -= 40; p.army.knight = (p.army.knight || 0) + 2; res = { ok: true }; }
          else res = applyAction(st, id, { a: 'gather' }, now);
        }
        else res = applyAction(st, id, { a: 'move', to: k }, now); }
    }
    if (!res || !res.ok) { if (res && /action points/.test(res.error || '')) return; applyAction(st, id, { a: 'gather' }, now); }
  }
}
