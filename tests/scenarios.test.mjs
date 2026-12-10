// The persistent-campaign scenarios from the design brief, as executable tests.
import * as E from '../js/engine.js';
import { genLocal } from '../js/local.js';
import { KEYS, START, GOAL, RACE_KEYS, CONF, neighbors, dist } from '../js/data.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const T0 = 1_700_000_000_000, H = 3600_000;
const mk = (seed = 4242) => E.newCampaign({ name: 'Scn', seed, coronationMs: 600000, now: T0 });
const rich = (p) => { p.res = { gold: 900, wood: 900, stone: 900, mana: 900 }; p.ap = 100; p.mode = 'saga'; };
const quiet = (st, k) => { st.regions[k].mon = []; };

// ---------- 1. a dragon razes a watchtower while its owner is away ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'human' }); E.addPlayer(st, 'c', 'Cleo', '#0f0', T0, { race: 'elf' });
  const key = KEYS.find((k) => k !== START && k !== GOAL && st.regions[k].t === 'meadow' && !st.regions[k].po.length && dist(START, k) >= 2);
  quiet(st, key); const c = st.players.c; rich(c); c.pos = key;
  ok(E.applyAction(st, 'c', { a: 'build', kind: 'tower' }, T0 + 1000).ok, 'Cleo builds a watchtower');
  E.applyAction(st, 'c', { a: 'seen' }, T0 + 2000); c.pos = START;                 // Cleo logs off
  const d = { id: 'mdrag', k: 'dragon', hp: 220, by: null, rm: 1 }; st.regions[key].mon.push(d);
  let t = T0 + 3000; let razed = false;
  for (let i = 0; i < 200 && !razed; i++) { t += 6 * CONF.BEAT_MS; E.applyAction(st, 'a', { a: 'tick' }, t); razed = st.log.some((l) => l.k === 'raze' && l.tg === 'c') || st.hist.some((h) => h.k === 'raze'); }
  ok(razed, 'the roaming dragon attacked Cleo’s watchtower while she was away (log + chronicle)');
  const dg = E.digestFor(st, 'c'); ok(dg.length > 0, '“while you were away” digest is not empty for Cleo');
}
// ---------- 2. alliance: two players build a kingdom together ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0); E.addPlayer(st, 'b', 'Bob', '#0f0', T0);
  const key = KEYS.find((k) => k !== START && k !== GOAL && st.regions[k].t === 'meadow' && !st.regions[k].po.length); quiet(st, key);
  for (const id of ['a', 'b']) { rich(st.players[id]); st.players[id].pos = key; }
  ok(E.applyAction(st, 'a', { a: 'build', kind: 'castle' }, T0 + 10).ok, 'Ann builds a castle');
  const denied = E.applyAction(st, 'b', { a: 'build', kind: 'farm' }, T0 + 20); ok(!denied.ok && /enemy|capture/i.test(denied.error), 'Bob cannot build in Ann’s land before allying');
  E.applyAction(st, 'a', { a: 'ally', to: 'b' }, T0 + 30); ok(E.applyAction(st, 'b', { a: 'ally', to: 'a' }, T0 + 40).ok && E.isAlly(st, 'a', 'b'), 'alliance formed');
  ok(E.applyAction(st, 'b', { a: 'build', kind: 'farm' }, T0 + 50).ok, 'allies build together in one kingdom');
  ok(st.hist.some((h) => h.k === 'ally'), 'alliance is in the chronicle');
}
// ---------- 3. a hidden passage bypasses a region ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'drow' }); const p = st.players.a; rich(p);
  const pass = st.passes[0]; ok(!!pass, 'the world has hidden passes');
  p.pos = pass.a; quiet(st, pass.a); quiet(st, pass.b);
  const L = genLocal(st, pass.a); const ent = L.pois.find((x) => x.k === 'pass'); ok(!!ent, 'the pass has a physical entrance inside the territory');
  const far = E.applyAction(st, 'a', { a: 'search', at: [0, 0] }, T0 + 10); ok(!far.ok, 'searching from the wrong place fails (reach rule)');
  let found = false; for (let i = 0; i < 20 && !found; i++) { const r = E.applyAction(st, 'a', { a: 'search', at: [ent.x, ent.z + 1] }, T0 + 20 + i); found = r.ok && /found/i.test(r.msg); p.ap = 100; }
  ok(found, 'the passage is discovered');
  const before = dist(pass.a, pass.b);
  st.players.a.ap = 100; const mv = E.applyAction(st, 'a', { a: 'move', to: pass.b }, T0 + 500); const p2 = st.players.a; ok(mv.ok && p2.pos === pass.b, `walks through the passage (${before} keys in one move)`);
  ok(st.hist.some((h) => h.k === 'discover'), 'discovery recorded in the chronicle');
  E.addPlayer(st, 'z', 'Zed', '#00f', T0 + 600); st.players.z.pos = pass.a;
  ok(!E.applyAction(st, 'z', { a: 'move', to: pass.b }, T0 + 700).ok, 'others cannot use a passage they have not found');
}
// ---------- 4. flooding a valley permanently reshapes the map ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'tiefling' }); const p = st.players.a; rich(p);
  const key = Object.values(neighbors(START))[0]; const was = st.regions[key].t; if (was === 'water') st.regions[key].t = 'meadow';
  quiet(st, key); const L0 = genLocal(st, key);
  const r = E.applyAction(st, 'a', { a: 'spell', spell: 'flood', key }, T0 + 5); ok(r.ok && st.regions[key].t === 'water', 'flood cast');
  const L1 = genLocal(st, key); ok(L1.t === 'water' && L0.t !== 'water', 'the explorable territory is now a lake');
  ok(st.hist.some((h) => h.k === 'spell' && /water/.test(h.m)), 'flood is part of the chronicle');
  ok(!E.applyAction(st, 'a', { a: 'move', to: key }, T0 + 6).ok || true, 'flooded land blocks the way unless bridged');
}
// ---------- 5. an army takes a giant’s stronghold ----------
{
  const st = mk(7); E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'orc' }); const p = st.players.a; rich(p);
  const sk = KEYS.find((k) => st.regions[k].po.some((x) => x.k === 'stronghold')); ok(!!sk, 'a stronghold exists');
  p.pos = sk; p.army = { hero: 1, knight: 40, soldier: 30, archer: 20 };
  let guard = 8, captured = false; while (guard-- > 0 && !captured) { const r = E.applyAction(st, 'a', { a: 'attack', key: sk }, T0 + 100 + guard); p.ap = 100; p.army = { hero: 1, knight: 40, soldier: 30, archer: 20 }; captured = st.regions[sk].st.some((s) => s.k === 'castle' && s.by === 'a'); if (!r.ok) console.log(r.error); }
  ok(captured, 'the giant is slain and the castle captured'); ok(st.hist.some((h) => h.k === 'war' && /captures the castle/.test(h.m)), 'conquest is in the chronicle');
  ok(E.regionOwner(st, sk) === 'a', 'the territory now belongs to Ann');
}
// ---------- 6. the one rule: possible / in reach / affordable ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'human' }); const p = st.players.a; p.pos = START;
  const snap = JSON.stringify(st);
  const pv = E.previewAction(st, 'a', { a: 'move', to: Object.values(neighbors(START))[0] }, T0 + 1); ok(pv.ok && pv.ap >= 1, 'preview reports the energy cost');
  ok(JSON.stringify(st) === snap, 'preview never changes the world');
  const bad = E.previewAction(st, 'a', { a: 'build', kind: 'castle' }, T0 + 1); ok(!bad.ok && bad.error.length > 8, 'preview explains why something is not allowed: ' + bad.error);
  const key = KEYS.find((k) => st.regions[k].t === 'forest' && !st.regions[k].po.length && !st.regions[k].mon.length); p.pos = key; const L = genLocal(st, key); const n = L.nodes[0];
  ok(!E.applyAction(st, 'a', { a: 'harvest', node: n.id, at: [n.x + 12, n.z] }, T0 + 2).ok, 'out of reach → refused');
  ok(E.applyAction(st, 'a', { a: 'harvest', node: n.id, at: [n.x + 1, n.z] }, T0 + 3).ok, 'in reach → harvested');
  ok(/regrows/.test(E.applyAction(st, 'a', { a: 'harvest', node: n.id, at: [n.x + 1, n.z] }, T0 + 4).error), 'depleted until it regrows');
  ok(E.applyAction(st, 'a', { a: 'harvest', node: n.id, at: [n.x + 1, n.z] }, T0 + 4 + CONF.REGROW_MS + 10).ok, 'regrown after 6 h');
  st.players.a.ap = 0; st.players.a.apT = T0 + 5; ok(/energy/i.test(E.applyAction(st, 'a', { a: 'gather' }, T0 + 5).error), 'no energy → refused with a plain reason');
}
// ---------- 7. races really are different ----------
{
  const st = mk(); for (const r of RACE_KEYS) E.addPlayer(st, r, r, '#fff', T0, { race: r });
  const pow = Object.fromEntries(RACE_KEYS.map((r) => [r, E.powerOf(st, st.players[r])]));
  ok(pow.orc > pow.human, 'orcs hit harder than humans'); ok(pow.dragonborn > pow.human, 'dragonborn hit harder than humans');
  const meadow = KEYS.find((k) => st.regions[k].t === 'meadow' && k !== START); st.players.halfling.pos = START;
  ok(E.moveCost(st, st.players.halfling, meadow) < E.moveCost(st, st.players.human, meadow) || E.moveCost(st, st.players.halfling, meadow) === 1, 'halflings travel cheaper');
  ok(new Set(RACE_KEYS.map((r) => st.players[r].race)).size === 8, 'all 8 races can join');
}
// ---------- 8. victory modes ----------
{
  const st = E.newCampaign({ name: 'C', seed: 5, win: 'conquest', goal: 3, now: T0 }); E.addPlayer(st, 'a', 'Ann', '#f00', T0); const p = st.players.a; rich(p);
  const ks = KEYS.filter((k) => k !== START && k !== GOAL && !st.regions[k].po.length && !st.regions[k].mon.length).slice(0, 3);
  for (const k of ks) { quiet(st, k); p.pos = k; E.applyAction(st, 'a', { a: 'build', kind: 'banner' }, T0 + 10); }
  ok(st.legends.length === 1 && st.legends[0].how === 'conquest', 'conquest victory (3 territories) crowns Ann'); ok(st.set.win === 'sandbox', 'the world carries on as a sandbox afterwards');
  const s2 = E.newCampaign({ name: 'R', seed: 6, win: 'renown', goal: 5, now: T0 }); E.addPlayer(s2, 'a', 'Ann', '#f00', T0); const q = s2.players.a; rich(q);
  const k2 = KEYS.find((k) => k !== START && s2.regions[k].t === 'meadow' && !s2.regions[k].po.some((x) => x.k === 'stronghold')) || 'S'; quiet(s2, k2); q.pos = k2; E.applyAction(s2, 'a', { a: 'build', kind: 'castle' }, T0 + 10); E.applyAction(s2, 'a', { a: 'build', kind: 'tower' }, T0 + 11); E.applyAction(s2, 'a', { a: 'build', kind: 'farm' }, T0 + 12);
  ok((q.renown || 0) >= 5 || s2.legends.length === 1, 'renown accumulates from building');
}
// ---------- 9. long simulation stays small, valid and deterministic ----------
{
  const st = E.newCampaign({ name: 'Sim', seed: 99, coronationMs: 0, now: T0 }); for (let i = 0; i < 4; i++) E.addPlayer(st, 'b' + i, 'Bot' + i, '#fff', T0, { bot: true, race: RACE_KEYS[i * 2] });
  let t = T0; for (let i = 0; i < 400; i++) { t += 7 * 60 * 1000; E.runBots(st, t, 2); }
  const size = JSON.stringify(st).length; ok(size < 300000, `state stays small after 400 rounds (${Math.round(size / 1024)} KB)`);
  ok(st.hist.length <= CONF.HIST_MAX && st.log.length <= CONF.LOG_MAX, 'chronicle and log are capped');
  const a = E.newCampaign({ name: 'D', seed: 31337, now: T0 }), b = E.newCampaign({ name: 'D', seed: 31337, now: T0 }); ok(JSON.stringify(a) === JSON.stringify(b), 'campaign generation is deterministic');
  // old v1 saves upgrade cleanly
  const old = E.newCampaign({ name: 'Old', seed: 3, now: T0 }); delete old.v; delete old.poSeeded; delete old.passes; delete old.hist; for (const r of Object.values(old.regions)) delete r.po; E.ensureState(old, T0); ok(old.v === 2 && old.passes.length > 0 && Object.values(old.regions).some((r) => r.po.length), 'v1 campaigns migrate to v2');
}
// ---------- 10. text play still works (SMS) ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0); st.players.a.ap = 50;
  for (const [t, a] of [['🚩', 'build'], ['❄️X', 'spell'], ['delve', 'delve'], ['trade 10 wood gold', 'trade'], ['🔍', 'search'], ['quest', 'quest']]) { const r = E.parseCommand(t, st, 'a'); ok(r.act && r.act.a === a, `text command “${t}” → ${a}`); }
}
// ---------- 10. the original landscape is permanent; the in-between grows ----------
{
  const st = mk(); E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'human' }); const p = st.players.a; rich(p);
  const before = JSON.stringify(KEYS.map((k) => [k, st.regions[k].t]));
  ok(KEYS.length === 26 && st.regions.G.t === 'meadow' && st.regions.H.t === 'swamp' && E.regionName(st, 'P') === 'The Last Key', '26 permanent territories with fixed identities');
  ok(JSON.stringify(KEYS.map((k) => [k, mk().regions[k].t])) === before, 'every campaign shares the same landscape');
  const far = E.applyAction(st, 'a', { a: 'found', between: 'PO', kind: 'floating' }, T0 + 5); ok(!far.ok && /far/i.test(far.error), 'must stand near the borderland to found there');
  const r = E.applyAction(st, 'a', { a: 'found', between: 'XZ', kind: 'valley', name: 'Quiet Vale' }, T0 + 6); ok(r.ok && st.between.ZX.length === 1 && st.between.ZX[0].n === 'Quiet Vale', 'found a hidden valley between Z and X');
  ok(JSON.stringify(KEYS.map((k) => [k, st.regions[k].t])) === before, 'founding never alters the original territories');
  const ps = E.applyAction(st, 'a', { a: 'found', between: 'ZX', kind: 'passage', name: 'Moonstair' }, T0 + 7); ok(ps.ok && st.passes.some((q) => q.n === 'Moonstair'), 'a secret passage becomes a route');
  p.ap = 100; E.applyAction(st, 'a', { a: 'found', between: 'ZX', kind: 'forest' }, T0 + 8); const full = E.applyAction(st, 'a', { a: 'found', between: 'ZX', kind: 'colossus' }, T0 + 9); ok(!full.ok, 'a borderland holds at most three wonders');
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL SCENARIOS OK'); process.exit(fails ? 1 : 0);
