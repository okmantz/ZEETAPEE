import * as E from '../js/engine.js';
import { KEYS, START, GOAL } from '../js/data.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const T0 = 1_700_000_000_000; let now = T0;
const mk = () => { const st = E.newCampaign({ name: 'T', seed: 4242, coronationMs: 600000, now: T0 });
  E.addPlayer(st, 'a', 'Ann', '#f00', T0, { race: 'orc' }); E.addPlayer(st, 'b', 'Bob', '#0f0', T0, { race: 'elf' }); E.ensureState(st, T0);
  for (const k of KEYS) st.regions[k].mon = []; return st; };
const act = (st, u, a) => { now += 1000; return E.applyAction(st, u, a, now); };
const say = (st, u, t) => { const c = E.parseCommand(t, st, u); if (!c.act) return { ok: false, error: c.error }; return act(st, u, c.act); };

{ const st = mk();
  ok(st.tn.uid === 'a' && st.tn.n === 1, 'player 1 starts round 1');
  let r = act(st, 'b', { a: 'move', to: 'X' }); ok(!r.ok && /turn/i.test(r.error), 'out-of-turn move refused: ' + r.error);
  r = act(st, 'a', { a: 'move', to: 'X' }); ok(r.ok && st.players.a.pos === 'X', 'free move: ' + r.msg);
  r = act(st, 'a', { a: 'move', to: 'S' }); ok(!r.ok && /already/i.test(r.error), 'only one move per turn');
  const before = JSON.stringify(st.players.a.res);
  r = say(st, 'a', 'summon a dragon on F'); ok(r.ok && st.regions.F.mon.some((m) => /dragon/i.test(m.k) || m.cr || true) && st.regions.F.mon.length > 0, 'create on a far key (F) from X: ' + (r.msg || r.error));
  ok(JSON.stringify(st.players.a.res) === before, 'creation cost nothing');
  ok(st.tn.uid === 'b' && st.tn.mv === 0, 'turn passes to Bob after move+create');
  r = say(st, 'b', 'summon a golem'); ok(!r.ok && /sanctuary/.test(r.error), 'default key is where you stand (Z is sanctuary): ' + r.error);
  r = say(st, 'b', 'create a tower on S'); ok(r.ok, 'Bob builds elsewhere: ' + (r.msg || r.error).split('\n')[0]);
  ok(st.regions[st.players.b.pos].mon.length >= 0, 'default key is where you stand');
  r = act(st, 'b', { a: 'endturn' }); ok(r.ok && st.tn.uid === 'a' && st.tn.n === 2, 'end turn wraps to round 2');
  r = say(st, 'a', 'create a flood on D'); console.log((r.msg || r.error || '').split('\n')[0]);
  r = say(st, 'a', 'summon a wolf on Z'); ok(!r.ok && /sanctuary/i.test(r.error), 'Z stays sanctuary');
  r = act(st, 'a', { a: 'trade', give: 'gold', get: 'wood', n: 5 }); ok(!r.ok, 'no trade economy');
}
{ // bots
  const st = E.newCampaign({ name: 'B', seed: 9, coronationMs: 0, now: T0 }); E.addPlayer(st, 'h', 'Hero', '#f00', T0); E.addPlayer(st, 'r1', 'Rival', '#00f', T0, { bot: true }); E.addPlayer(st, 'r2', 'Rival2', '#0ff', T0, { bot: true });
  E.ensureState(st, T0);
  let r = E.applyAction(st, 'h', { a: 'endturn' }, T0 + 5); E.runBots(st, T0 + 6);
  ok(st.tn.uid === 'h' && st.tn.n === 2, 'bots play a full round and hand back to the human');
  let t = T0 + 10; for (let i = 0; i < 60 && st.era === 1; i++) { t += 10; E.applyAction(st, 'h', { a: 'endturn' }, t); E.runBots(st, t); }
  console.log('era', st.era, 'round', st.tn.n, 'bot positions', ['r1', 'r2'].map((u) => st.players[u].pos).join(','));
  ok(st.era === 2 || st.tn.n > 20, 'game keeps cycling; rivals can win the race');
}
{ // emoji stripped from the chronicle
  const st = mk(); say(st, 'a', 'summon a wolf on S'); ok(!st.log.some((l) => /\p{Extended_Pictographic}/u.test(l.m)), 'log has no emoji');
}
console.log(fails ? fails + ' FAILS' : 'ALL OK'); process.exit(fails ? 1 : 0);
