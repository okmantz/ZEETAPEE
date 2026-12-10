// Creation engine tests:  node tests/creation.test.mjs
import * as E from './_free.mjs';
import { interpret } from '../js/parser.js';
import { KEYS, START, GOAL, neighbors } from '../js/data.js';
import { routeOpen, blockerAt } from '../js/creation.js';
import { creatureProps } from '../js/procgen.js';
import { ARCH } from '../js/lexicon.js';
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const T0 = 1_700_000_000_000; let now = T0;
function world(seed = 777) {
  const st = E.newCampaign({ name: 'T', seed, coronationMs: 600000, now: T0 });
  E.addPlayer(st, 'a', 'Ann', '#f00', T0); E.addPlayer(st, 'b', 'Bob', '#0f0', T0);
  for (const q of Object.values(st.players)) { q.ap = 60; q.mode = 'saga'; q.pos = 'X'; }
  for (const k of KEYS) st.regions[k].mon = [];
  return st;
}
const say = (st, uid, text) => { now += 1000; const c = E.parseCommand(text, st, uid); if (!c.act) return { ok: false, error: c.error }; return E.applyAction(st, uid, c.act, now); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* 1. synonyms collapse to one intent */
{
  const forms = ['Summon a dragon.', 'Bring a dragon into existence.', 'Create a dragon.', 'I call forth a dragon.', 'Conjure a dragon', 'Raise a dragon'];
  const ids = forms.map((f) => { const r = interpret(f); return r.ok && r.op + ':' + r.head.entry.id + ':' + (r.head.qty || 1); });
  ok(ids.every((x) => x === 'create:dragon:1'), 'five ways to ask for a dragon → one intent ' + JSON.stringify(ids));
}
/* 2. the brief's sentences all parse */
{
  const s = ['Create a massive forest with a river running through it, surrounded by mountains, with an abandoned castle overlooking the valley.', 'Turn the river into lava.', 'Raise an army of skeletons.', 'Open a portal to another dimension.', 'Create a secret passage underneath the enemy’s fortress.', 'summon a massive stone golem that breaks a passage through the mountain'];
  for (const t of s) { const r = interpret(t); ok(r.ok, 'parses: ' + t.slice(0, 50)); }
  const f = interpret(s[0]); ok(f.subjects.length >= 4 && f.head.entry.id === 'forest' && f.head.mods.size === 'huge', 'forest sentence: forest + river + mountains + ruined castle + valley');
  const g = interpret(s[5]); ok(g.head.entry.id === 'golem' && g.head.mods.element === 'earth' && g.purpose && g.purpose.kind === 'carve', 'golem sentence: stone golem with a carve purpose');
}
/* 3. unknown words get a friendly hint */
{ const r = interpret('summon a dragn'); ok(!r.ok && /dragon/.test(r.error), 'typo suggests “dragon”: ' + r.error); }
/* 4. golem breaks a passage through a mountain range */
{
  const st = world(); const a = st.players.a; const key = 'S'; a.pos = 'S';
  let r = say(st, 'b', 'create a mountain range here'); // wrong player at X: reach 1 only
  a.pos = 'S'; r = say(st, 'a', 'create a mountain range');
  ok(r.ok || /Last Key|steps|WIP|step/.test(r.msg || r.error || ''), 'range begins: ' + (r.msg || r.error).split('\n')[0]);
  for (let i = 0; i < 6 && !blockerAt(st, key); i++) { const q = say(st, 'a', 'continue'); if (!q.ok) { console.log(q.error); break; } }
  ok(!!blockerAt(st, key), 'range completed through repeated work');
  ok(routeOpen(st), 'the route Z→P stays open (Fifth Law)');
  st.players.b.pos = 'W';
  const blocked = E.moveCost ? (() => { try { E.moveCost(st, st.players.b, key); return null; } catch (e) { return e.message; } })() : null;
  if (neighbors('W').up === key || Object.values(neighbors('W')).includes(key)) ok(!!blocked, 'walkers cannot enter a mountain range: ' + blocked);
  a.pos = key; const g = say(st, 'a', 'summon a massive stone golem that breaks a passage through the mountain');
  ok(g.ok, 'golem summoned: ' + (g.msg || g.error).split('\n').join(' | '));
  ok(!blockerAt(st, key) || (st.regions[key].fx || []).some((f) => f.f === 'passage'), 'passage now exists at ' + key);
  if (g.ok) { const text = g.msg; ok(/passage/i.test(text), 'story mentions the passage'); }
}
/* 5. dragon vs barrier; disease vs antidote; golems are immune */
{
  const st = world(8); const a = st.players.a, b = st.players.b; a.pos = 'S'; b.pos = 'S';
  const d = say(st, 'a', 'summon a loyal ancient fire dragon named Ignis');
  ok(d.ok, 'dragon: ' + (d.msg || d.error).split('\n')[0]);
  const defs = Object.values(st.bestiary).filter((x) => x.cr);
  ok(defs.length === 1 && defs[0].n === 'Ignis' && defs[0].pr.el === 'fire' && defs[0].sp && defs[0].sp.plan === 'dragon', 'spec stored (not mesh): ' + JSON.stringify(defs[0] && defs[0].sp).length + ' bytes');
  const gl = say(st, 'b', 'summon a golem');
  ok(gl.ok, 'rival golem: ' + (gl.msg || gl.error).split('\n')[0]);
  const dis = say(st, 'a', 'create a disease that infects the golem');
  ok(!dis.ok && /construct|immune|no flesh|nothing here/i.test(dis.error), 'disease cannot hurt a golem: ' + dis.error);
  const bar = say(st, 'a', 'create a barrier at S'); ok(bar.ok || /seal|Last Key|crowded/.test(bar.error || ''), 'barrier: ' + (bar.msg || bar.error).split('\n')[0]);
}
/* 6. disease → antidote */
{
  const st = world(9); const a = st.players.a; a.pos = 'S';
  say(st, 'a', 'summon a wolf'); const wolf = st.regions.S.mon[0] || null;
  if (!wolf) { // obedient creations join the army; put one in the field for the test
    const k = Object.keys(st.bestiary).find((x) => st.bestiary[x].cr); st.regions.S.mon.push({ id: 'mx', k, hp: st.bestiary[k].hp, by: null, rm: 0 });
  }
  const d = say(st, 'b', 'x'); void d; st.players.b.pos = 'S';
  const sick = say(st, 'b', 'create a plague that infects the wolf');
  ok(sick.ok, 'plague: ' + (sick.msg || sick.error).split('\n')[0]);
  const m = st.regions.S.mon[0]; ok(m && m.ail && m.ail.disease, 'wolf is afflicted');
  const cure = say(st, 'a', 'create an antidote');
  ok(cure.ok && !st.regions.S.mon[0].ail, 'antidote cures it: ' + (cure.msg || cure.error).split('\n')[0]);
}
/* 7. flood hits your own farm; consequences are real */
{
  const st = world(10); const a = st.players.a; a.pos = 'S'; a.res = { gold: 500, wood: 500, stone: 500, mana: 500 };
  st.regions.S.t = 'meadow'; const b1 = E.applyAction(st, 'a', { a: 'build', kind: 'farm' }, now += 1000); ok(b1.ok, 'built a farm');
  const hp0 = st.regions.S.st[0].hp; const f = say(st, 'a', 'flood the valley'); ok(f.ok, 'flood: ' + (f.msg || f.error).split('\n').join(' | '));
  ok(st.regions.S.t === 'water' && (!st.regions.S.st.length || st.regions.S.st[0].hp < hp0) && /including your own/.test(f.msg), 'flood drowned the key and the creator’s own farm');
}
/* 8. portal opens two-way passes; secret passage is hidden from rivals */
{
  const st = world(11); const a = st.players.a; a.pos = 'S';
  const p = say(st, 'a', 'open a portal to another dimension'); ok(p.ok, 'portal: ' + (p.msg || p.error).split('\n')[0]);
  ok(st.passes.some((x) => x.open && x.by === 'a'), 'portal recorded as an open pass anyone can use');
  const b = st.players.b; const pa = st.passes.find((x) => x.open); b.pos = pa.a;
  ok(E.routesFrom(st, b, pa.a).some((r) => r.via === 'pass' && r.to === pa.b), 'rival can use the portal');
}
/* 9. determinism, rollback, size */
{
  const s1 = world(21), s2 = world(21); s1.players.a.pos = s2.players.a.pos = 'S';
  const r1 = say(s1, 'a', 'summon a huge frost dragon with four wings'); now -= 1000; const r2 = say(s2, 'a', 'summon a huge frost dragon with four wings');
  ok(r1.ok && same(s1, s2), 'same state + same sentence ⇒ identical world (deterministic)');
  const k = Object.keys(s1.bestiary).find((x) => s1.bestiary[x].cr); ok(s1.bestiary[k].sp.wings === 4 && s1.bestiary[k].pr.el === 'ice' && s1.bestiary[k].pr.size === 'huge', 'adjectives and parts reach the spec');
  const nt = (x) => JSON.stringify({ ...x, tn: 0 }); const before = nt(s1); const bad = say(s1, 'a', 'build a castle on Z'); ok(!bad.ok && nt(s1) === before, 'impossible request changes nothing');
  const z = say(s1, 'a', 'summon a dragon at Z'); ok(!z.ok, 'Z is sanctuary: ' + z.error);
  const big = JSON.stringify(s1).length; ok(big < 600000, 'state size ok ' + big);
  ok(creatureProps(ARCH.dragon, { size: 'enormous' }, 1, 5).hp <= 900, 'stats are capped');
}
/* 10. a hundred random sentences never crash the engine */
{
  const words = ['summon', 'create', 'build', 'a', 'giant', 'ancient', 'ice', 'fire', 'dragon', 'castle', 'forest', 'river', 'mountain', 'portal', 'wolf', 'with', 'and', 'on', 'the', 'that', 'guards', 'passage', 'army', 'of', 'skeletons', 'flood', 'turn', 'into', 'lava', 'befriend', 'collapse', 'at', 'S', 'D', 'flurb'];
  let crashed = 0; const st = world(5); let x = 12345;
  for (let i = 0; i < 150; i++) {
    const n = 2 + (x = (x * 1103515245 + 12345) & 0x7fffffff) % 8; const t = []; for (let j = 0; j < n; j++) t.push(words[(x = (x * 1103515245 + 12345) & 0x7fffffff) % words.length]);
    st.players.a.ap = 60; st.players.a.pos = ['S', 'D', 'F', 'X'][i % 4];
    try { say(st, 'a', t.join(' ')); } catch (e) { crashed++; console.log('CRASH', t.join(' '), e.message); }
  }
  ok(crashed === 0, 'fuzz: 150 random sentences, no crashes'); ok(routeOpen(st), 'fuzz: route to P still open'); ok(JSON.stringify(st).length < 600000, 'fuzz: state stays small');
}
console.log(fails ? `\n${fails} FAILED` : '\nALL CREATION TESTS OK'); process.exit(fails ? 1 : 0);
