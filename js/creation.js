// Zeetapee: The Last Key — the Creation Engine.
// "Imagination is the resource." A player types a sentence; this module parses it (parser.js),
// judges whether it is possible (the possibility engine), builds compact procedural SPECS
// (procgen.js — never meshes, never images), writes them into the shared world as real
// entities, and reacts: creatures have wills, floods hit your own buildings, portals let enemies in.
//
// Pure rules code: no DOM, no three.js, no network, no AI. It runs in the browser, inside
// Firebase transactions and in Node tests. The engine hands in its helpers as `E` (so there is
// no import cycle):  E = { fail, log, hist, gain, spend, rnd, pick, regionName, unitDef,
//   structDef, isAlly, regionOwner, armyTotals, fightMonsters, wildStrike, hasBridge }.
//
// The three limits (there are no creation prices — no gold, no wood, no mana):
//   ACTIONS      every creation costs energy (AP).
//   SCALE        bigger things take more steps: a castle needs several "work" actions, a mountain
//                range more; each step can be interrupted by anyone who disagrees.
//   CONSEQUENCES creations have WILLS. A dragon may refuse you. A flood drowns your own farm.

import { KEYS, POS, START, GOAL, TERRAIN, CONF, neighbors, dist, step } from './data.js';
import { ELEMENTS, SIZES, SIZE_ORDER, ARCH, STRUCT, FEAT, PURPOSE } from './lexicon.js';
import { interpret, normalize } from './parser.js';
import { hash32, creatureProps, creatureSpec, structureSpec, featureSpec, nameFor } from './procgen.js';

export const CR = { MAX_DEFS: 120, WIP_MS: 6 * 3600 * 1000, FX_MAX: 3, BLOCK_BEATS: 12, TEXT_MAX: 280 };
const R2 = (n) => Math.round(n * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ------------------------------------------------------------------ */
/*  Mastery: progression unlocks possibilities, not permission          */
/* ------------------------------------------------------------------ */
export const masteryOf = (p) => Math.floor(Math.sqrt(p.ms || 0));
const MASTERY_TITLES = ['Dreamer', 'Conjurer', 'Shaper', 'Weaver', 'Architect', 'World-Maker'];
export const masteryTitle = (p) => MASTERY_TITLES[Math.min(MASTERY_TITLES.length - 1, masteryOf(p))];

/* ------------------------------------------------------------------ */
/*  Reading the world                                                   */
/* ------------------------------------------------------------------ */
export const fxAt = (st, key) => (st.regions[key].fx || []);
const live = (f) => f.hp > 0;
export const blockerAt = (st, key) => fxAt(st, key).find((f) => live(f) && FEAT[f.f] && FEAT[f.f].blocks) || null;
export const passageAt = (st, key) => fxAt(st, key).find((f) => live(f) && f.f === 'passage') || null;

/** Can a hero with/without wings walk into `key`?  Returns null (yes) or a reason. */
export function blockedReason(st, key, fly) {
  if (passageAt(st, key)) return null;
  const b = blockerAt(st, key); if (!b) return null;
  const d = FEAT[b.f];
  if (d.id === 'barrier') return `A ${b.n} seals ${key} — nothing passes while it holds. Batter it down (⚔️ “attack the barrier”) or find another way.`;
  if (d.id === 'chasm') return fly ? null : `A ${b.n} splits ${key}. Fly, build a 🌉 bridge, or imagine a way across.`;
  return fly ? null : `A ${b.n} walls off ${key}. Find a passage (or have a golem carve one), fly over it, or break through (⚔️ “attack the range”).`;
}

/** The Fifth Law: the realm must always have a road from Z to P (steps, passes, flyers aside). */
export function routeOpen(st) {
  const seen = new Set([START]); const q = [START];
  while (q.length) {
    const k = q.shift(); if (k === GOAL) return true;
    const adj = Object.values(neighbors(k));
    for (const pa of st.passes || []) { if (pa.a === k) adj.push(pa.b); else if (pa.b === k) adj.push(pa.a); }
    for (const n of adj) {
      if (seen.has(n)) continue;
      const b = blockerAt(st, n); if (b && !passageAt(st, n) && n !== GOAL) continue;
      seen.add(n); q.push(n);
    }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/*  Possibility engine                                                  */
/* ------------------------------------------------------------------ */
const sizeIdx = (s) => SIZE_ORDER.indexOf(s || 'medium');
export function scaleOf(sub) {
  const e = sub.entry; let sc = e.sc || 1;
  if (e.cat === 'creature') { sc = 1 + (sizeIdx(sub.mods.size) >= 4 ? 1 : 0) + ((sub.qty || 1) >= 10 ? 1 : 0) + (e.tier >= 3 && !sub.mods.size ? 0 : 0); }
  else if (e.mode === 'strike') sc = e.sc || 1;
  else sc += (sizeIdx(sub.mods.size) >= 4 ? 1 : 0) - (sizeIdx(sub.mods.size) <= 1 && sub.mods.size ? 1 : 0);
  return clamp(sc, 1, 6);
}

function placeKey(E, st, p, place, subj) {
  let key = p.pos;
  if (place.key) key = place.key;
  else if (place.dir) { key = step(p.pos, place.dir); if (!key) E.fail('There is nothing beyond the edge of the keyboard in that direction.'); }
  else if (place.ahead) {
    const opts = Object.values(neighbors(p.pos)); opts.sort((a, b) => dist(a, GOAL) - dist(b, GOAL)); key = opts[0] || p.pos;
  } else if (place.ref && place.ref.entry && place.ref.entry.cat === 'structure' && place.rel !== 'on') {
    const found = KEYS.filter((k) => dist(p.pos, k) <= 2 && st.regions[k].st.some((s) => matchStruct(st, s, place.ref.entry))).sort((a, b) => dist(p.pos, a) - dist(p.pos, b));
    if (!found.length) E.fail(`I can’t see any ${place.ref.word || 'such place'} within reach (2 keys) of ${p.pos}.`);
    key = found[0];
  }
  return key;
}
function matchStruct(st, s, entry) { const d = st.bestiary[s.k]; return s.k === entry.id || (d && d.ar === entry.id) || (d && d.plan === entry.plan); }

const reachOf = (e) => (e.cat === 'feature' && ['strike', 'ail', 'quake', 'remedy', 'fx'].includes(e.mode) && e.id !== 'passage' && e.id !== 'barrier' && e.id !== 'chasm') ? 2 : 1;

/** Judge ONE subject. Returns { key, sc, notes } or throws a friendly GameError. */
export function evaluate(E, st, p, sub, key, intent) {
  const e = sub.entry; const r = st.regions[key]; const notes = [];
  if (!r) E.fail(`There is no key ${key}.`);
  if (dist(p.pos, key) > reachOf(e)) E.fail(`${key} is too far to imagine into (you can reach ${reachOf(e)} key${reachOf(e) > 1 ? 's' : ''} from ${p.pos}).`);
  const own = E.regionOwner(st, key); const foreign = own && !E.isAlly(st, own, p.id);
  const sacred = key === START || key === GOAL;
  const mon = r.mon || [];
  if (e.cat === 'creature') {
    if (key === START) E.fail('Z is sanctuary — nothing may be summoned into the gate.');
    if (r.t === 'water' && !['fly', 'swim'].includes(e.mob) && !sub.mods.fly) E.fail(`A ${e.id} can’t stand on open water — summon it on land, or give it wings (“a flying ${e.id}”).`);
    if (st.set.cr !== false && Object.keys(st.bestiary).filter((k) => st.bestiary[k].cr).length >= CR.MAX_DEFS + 20) E.fail('The realm is overcrowded with imagination — let some of it fade first.');
    if (foreign && r.st.some((s) => E.isCastleKey(st, s.k))) notes.push('A castle’s wards will make the creature uneasy.');
  } else if (e.cat === 'structure') {
    if (sacred) E.fail(`${key} is sacred — nothing may be built there.`);
    if (foreign) E.fail('That land is claimed by someone else. Capture their castle (or tear down their banner) first — or ask them to ally.');
    if (r.st.length >= CONF.SLOTS) E.fail(`${key} is full (${CONF.SLOTS} slots).`);
    if (r.t === 'water' && e.plan !== 'bridge') E.fail('Only a bridge can be built on open water.');
    if (e.plan === 'bridge' && r.t !== 'water' && !(blockerAt(st, key) && FEAT[blockerAt(st, key).f].bridgeable)) E.fail('A bridge needs water (or a chasm) to cross.');
    if (e.castle && r.st.some((s) => E.isCastleKey(st, s.k))) E.fail('There is already a castle here.');
    if (E.hostileHere && E.hostileHere(st, key, p).length) E.fail('Monsters lurk here — deal with them first.');
  } else if (e.cat === 'feature') {
    if (e.mode === 'terrain' || e.mode === 'env') {
      if (sacred) E.fail(`${key} is sacred ground — it cannot be reshaped.`);
      if (foreign && r.st.some((s) => E.isCastleKey(st, s.k))) E.fail('A castle’s wards resist your magic.');
    }
    if (e.mode === 'terrain') {
      if (r.t === e.terrain && !e.flood) E.fail(`${key} is already ${TERRAIN[e.terrain].n.toLowerCase()}.`);
      if (e.terrain === 'water' && !e.flood && r.st.length) E.fail('Something is built here — a lake would swallow it. Say “flood” if you mean to.');
      if (e.id === 'range' && (key === START || key === GOAL)) E.fail('The Gate and the Last Key can never be walled in.');
      if (e.id === 'range' && foreign) E.fail('You cannot raise a mountain range across someone else’s land.');
    }
    if (e.mode === 'fx' && e.blocks) {
      if (sacred) E.fail(`${key} is sacred — it can never be blocked.`);
      if (foreign) E.fail('You cannot wall in someone else’s land. (Raise it on neutral ground, or ally first.)');
      if (fxAt(st, key).some((f) => live(f) && FEAT[f.f] && FEAT[f.f].blocks)) E.fail('Something already blocks this key.');
    }
    if (e.mode === 'fx' && e.id === 'passage') {
      if (!sacred && !fxAt(st, key).length && !(r.t === 'mountain' || r.t === 'forest')) notes.push('There is little to carve through here — it becomes a simple trail.');
    }
    if (e.mode === 'fx' && !e.blocks && e.dur && key === START) E.fail('Z is sanctuary — no storms or fires there.');
    if (e.mode === 'ail') {
      const tgt = findCreatureTargets(st, key, intent);
      if (!tgt.length) E.fail(`There is nothing here for the ${e.id} to take hold of — it needs living creatures at ${key}.`);
      const hit = tgt.filter((m) => !immune(st, m, e.ail));
      if (!hit.length) { const d = E.unitDef(st, tgt[0].k) || {}; E.fail(`The ${d.n} is ${d.pr && d.pr.kind === 'construct' ? 'a construct — it has no flesh to sicken' : d.pr && d.pr.kind === 'undead' ? 'already dead' : 'immune'}. Try a ${e.ail === 'disease' ? '🪬 curse, or a fire/lightning strike' : 'strike'} instead.`); }
    }
    if (e.mode === 'remedy') { if (!KEYS.some((k) => dist(p.pos, k) <= 2 && sick(st, k))) E.fail('Nothing nearby is sick or cursed — an antidote has nothing to cure.'); }
    if (e.mode === 'pass' && key === GOAL) E.fail('The Last Key cannot be opened onto.');
    if (e.mode === 'quake' && (foreign && r.st.some((s) => E.isCastleKey(st, s.k)))) E.fail('A castle’s wards hold the ground firm.');
  }
  return { key, sc: scaleOf(sub), notes };
}
const immune = (st, m, ail) => { const d = st.bestiary[m.k] || {}; const kind = d.pr && d.pr.kind; return kind === 'construct' || kind === 'undead' || (ail === 'curse' && d.pr && d.pr.el === 'light') || !!(m.ail && m.ail[ail]); };
const sick = (st, k) => (st.regions[k].mon || []).some((m) => m.ail && Object.keys(m.ail).length) || fxAt(st, k).some((f) => ['disease', 'curse'].includes(f.f));
function findCreatureTargets(st, key, intent) {
  const want = intent && intent.purpose && intent.purpose.target && intent.purpose.target.entry;
  return (st.regions[key].mon || []).filter((m) => { const d = st.bestiary[m.k]; return !want || m.k === want.id || (d && d.ar === want.id); });
}

/* ------------------------------------------------------------------ */
/*  Realization: spec → world entity                                    */
/* ------------------------------------------------------------------ */
const seedOf = (st, text, i = 0) => hash32(`${st.seed}|${st.nid}|${normalize(text)}|${i}`);
function dispOf(arch, mods) {
  if (mods.disp) return mods.disp;
  return arch.disp;
}
/** The will roll. Returns 'obey' | 'free' | 'rebel' + a line of story. */
function willRoll(E, st, p, def, mods, key) {
  const pr = def.pr; const lvl = masteryOf(p);
  const sizeF = 0.06 * Math.max(0, sizeIdx(pr.size) - 2) + (pr.n > 1 ? 0.04 * Math.min(5, pr.n / 3) : 0);
  let risk = pr.will * 0.8 + sizeF + (pr.int === 'none' ? -0.25 : pr.int === 'high' ? 0.08 : 0) - 0.04 * lvl;
  const ctl = mods.ctl;
  if (ctl === 'bound') risk -= 0.45; else if (ctl === 'free') risk += 0.3; else if (ctl === 'wild') risk += 0.25;
  if (pr.kind === 'construct' || pr.kind === 'undead') risk -= 0.12;
  if (pr.disp === 'friendly' || mods.disp === 'friendly') risk -= 0.25;
  if (mods.disp === 'hostile') risk += 0.2;
  risk = clamp(risk, 0.02, 0.9);
  const roll = E.rnd(st);
  if (roll >= risk) return { out: 'obey', risk };
  if (roll < risk * 0.45 && pr.will >= 0.3 && mods.disp !== 'friendly') return { out: 'rebel', risk };
  return { out: 'free', risk };
}

function makeCreature(E, st, p, sub, key, intent, text, now, sub_i) {
  const arch = sub.entry; const seed = seedOf(st, text, sub_i);
  const mods = { ...sub.mods }; const explicitEl = !!mods.element;
  const qty = clamp(sub.qty || 1, 1, 30);
  const pr = creatureProps(arch, mods, qty, seed);
  pr.disp = dispOf(arch, mods); pr.beh = arch.beh;
  const spec = creatureSpec(arch, mods, pr, seed, sub.parts || {});
  const name = nameFor({ word: sub.word, def: arch, mods, userName: sub_i === 0 ? intent.name : null, qty, explicitEl });
  const id = 'u' + st.nid++;
  const el = pr.element ? ELEMENTS[pr.element] : null;
  const def = {
    type: 'creature', n: name, e: arch.e, atk: pr.atk, hp: pr.hp, fly: pr.mob === 'fly', cost: {}, by: p.id, color: p.color, custom: true, cr: 1, ar: arch.id,
    sp: spec, pr: { size: pr.size, el: pr.element, mob: pr.mob, int: pr.int, will: pr.will, kind: pr.kind, disp: pr.disp, ab: pr.abilities.slice(0, 6), weak: pr.weaknesses.slice(0, 4), den: pr.den, n: pr.n, beh: arch.beh, grp: arch.grp }, t: now,
  };
  if (el) def.e = arch.e;
  st.bestiary[id] = def;
  return { id, def, pr, mods };
}

function realizeCreature(E, st, p, sub, key, intent, text, now, i, out) {
  const c = makeCreature(E, st, p, sub, key, intent, text, now, i);
  const { def, id, mods } = c; const r = st.regions[key]; const nm = def.n; const pu = intent.purpose && PURPOSE_OK(intent.purpose);
  const w = willRoll(E, st, p, def, mods, key);
  let line = '';
  const place = (by, extra) => { const m = { id: 'm' + st.nid++, k: id, hp: def.hp, by, ...extra }; if (pu) m.pu = pu.kind; if (by === null) { m.rm = pu && ['guard', 'block', 'trap'].includes(pu.kind) ? 0 : 1; m.cr = p.id; if (w.out === 'free') { m.pc = { [p.id]: 1 }; } } r.mon.push(m); return m; };
  const isGuard = pu && ['guard', 'patrol', 'block', 'trap', 'carve'].includes(pu.kind);
  if (w.out === 'obey') {
    if (isGuard) { place(p.id); line = `${def.e} ${nm} rises at ${key} and takes up its post${pu.kind === 'guard' ? ' as your guardian' : ''}.`; }
    else if (key !== p.pos) { place(p.id); line = `${def.e} ${nm} appears at ${key}, loyal to you.`; }
    else { p.army[id] = (p.army[id] || 0) + 1; line = `${def.e} ${nm} joins your banner.`; }
  } else if (w.out === 'free') {
    place(null);
    line = `${def.e} ${nm} appears at ${key} — and it is its own creature. It does not follow you, but it does not bear you ill will either.`;
  } else {
    const m = place(null);
    line = `${def.e} ${nm} tears free of your will at ${key} — it turns on its maker!`;
    if (key === p.pos || p.pos === key) { try { E.wildStrike(st, m, key, now); } catch (e) { if (!(e && e.name === 'GameError') && !(e && e.constructor && e.constructor.name === 'GameError')) throw e; } }
    st.notify = null;
  }
  out.lines.push(line); out.made.push({ kind: 'creature', id, key, will: w.out });
  if (pu && pu.kind === 'carve') carve(E, st, p, key, pu, def, now, out);
  if (E.hist && (def.hp >= 140 || w.out === 'rebel')) E.hist(st, 'create', `${p.name} imagined ${def.e} ${nm} at ${E.regionName(st, key)} (${key})${w.out === 'rebel' ? ' — and lost control of it' : ''}.`, key, now);
  return w.out;
}
const PURPOSE_OK = (pu) => (pu && pu.kind ? pu : null);

/** "…a golem that breaks a passage through the mountain": the creature's job becomes real. */
function carve(E, st, p, key, pu, def, now, out) {
  const r = st.regions[key]; r.fx = r.fx || [];
  const range = fxAt(st, key).find((f) => f.f === 'range' && live(f));
  if (range) { range.hp = 0; out.lines.push(`🪨 The ${def.n} shatters the range at ${key}.`); }
  if (!passageAt(st, key) && key !== START && key !== GOAL) {
    const fd = FEAT.passage; const seed = hash32(`${st.seed}|${key}|carve|${st.nid}`);
    r.fx.push({ id: 'x' + st.nid++, f: 'passage', n: 'Carved Passage', hp: fd.hp + 30, by: p.id, t: now, sp: featureSpec(fd, { size: 'large' }, seed) });
    out.lines.push(`🛤️ A passage opens through ${TERRAIN[r.t].n.toLowerCase()} at ${key}. Steps there now cost 1.`);
    out.made.push({ kind: 'fx', id: 'passage', key });
  }
  fxClean(r);
}
const fxClean = (r) => { r.fx = (r.fx || []).filter((f) => f.hp > 0 || f.keep); };

function realizeStructure(E, st, p, sub, key, intent, text, now, i, out) {
  const e = sub.entry; const seed = seedOf(st, text, i); const r = st.regions[key];
  const mods = { ...sub.mods };
  const spec = structureSpec(e, mods, seed, sub.parts || {});
  const nm = nameFor({ word: sub.word, def: e, mods, userName: i === 0 ? intent.name : null, qty: 1, explicitEl: false });
  const id = 'c' + st.nid++;
  const sizeM = SIZES[mods.size || 'medium'].m;
  const hp = Math.round(e.hp * clamp(sizeM, 0.6, 2) * (mods.ruin ? 0.5 : 1) * (1 + 0.1 * Math.min(4, (spec.towers || 0))));
  const def = { type: 'structure', n: nm, e: e.e, cost: {}, hp, def: R2(Math.min(0.6, e.def * (1 + (mods.armor ? 0.2 : 0)))), custom: true, cr: 1, ar: e.id, plan: e.plan, color: p.color, sp: spec, t: now };
  if (e.castle) def.castle = true;
  if (e.plan === 'bridge') def.bridge = true;
  if (e.plan === 'hall') def.inc = { gold: 1 };
  if (e.plan === 'temple') def.inc = { mana: 1 };
  if (e.plan === 'village') def.inc = { gold: 1, wood: 1 };
  st.bestiary[id] = def;
  const ent = { id: 's' + st.nid++, k: id, hp, by: p.id };
  if (def.bridge) ent.cd = { bridge: true };
  if (e.plan === 'bridge' && blockerAt(st, key)) { const b = blockerAt(st, key); b.hp = 0; out.lines.push(`🌉 The bridge spans the ${b.n}.`); fxClean(r); }
  r.st.push(ent);
  out.lines.push(`${e.e} ${nm} rises at ${E.regionName(st, key)} (${key}).`);
  out.made.push({ kind: 'structure', id, key });
  if (e.castle || ['tower', 'hall', 'temple'].includes(e.plan)) E.hist(st, 'build', `${p.name} imagined ${e.e} ${nm} at ${E.regionName(st, key)} (${key}).`, key, now);
}

function newFx(E, st, p, fd, mods, key, now, i, text) {
  const r = st.regions[key]; r.fx = r.fx || [];
  if (r.fx.filter(live).length >= CR.FX_MAX + 2) E.fail(`${key} is crowded with magic already.`);
  const seed = seedOf(st, text, i);
  const name = nameFor({ word: fd.id, def: fd, mods, userName: null, qty: 1, explicitEl: false });
  const f = { id: 'x' + st.nid++, f: fd.id, n: name, hp: fd.hp || 30, by: p.id, t: now, sp: featureSpec(fd, mods, seed) };
  if (fd.dur) f.b = fd.dur;
  r.fx.push(f); return f;
}

function realizeFeature(E, st, p, sub, key, intent, text, now, i, out, act) {
  const e = sub.entry; const r = st.regions[key]; const mods = { ...sub.mods }; const nm = E.regionName(st, key);
  const seed = seedOf(st, text, i);
  switch (e.mode) {
    case 'terrain': {
      const was = r.t; r.t = e.terrain; r.n = null;
      if (e.terrain !== 'water') r.st = r.st.filter((s) => !(E.structDef(st, s.k) || {}).bridge);
      if (e.terrain === 'water') {
        let n = 0; for (const s of r.st) { const d = E.structDef(st, s.k) || {}; if (d.bridge) continue; s.hp = Math.max(1, Math.floor(s.hp * 0.4)); n++; }
        if (n) out.lines.push(`🌊 The water batters ${n} building${n > 1 ? 's' : ''} at ${key}${r.st.some((s) => s.by === p.id) ? ' — including your own' : ''}.`);
        for (const q of Object.values(st.players)) if (q.pos === key && !E.armyTotals(st, q).fly && !E.hasBridge(r)) for (const t of Object.keys(q.army)) if (t !== 'hero') q.army[t] = Math.max(0, Math.floor(q.army[t] * 0.8));
      }
      r.st = r.st.filter((s) => { const d = E.structDef(st, s.k) || {}; return !d.on || d.on.includes(r.t); });
      if (e.id === 'range') { r.fx = r.fx || []; r.fx.push({ id: 'x' + st.nid++, f: 'range', n: nameFor({ word: 'range', def: e, mods, userName: intent.name, qty: 1, explicitEl: false }), hp: e.hp, by: p.id, t: now, sp: featureSpec(e, mods, seed) }); }
      else if (mods.state === 'magic' && e.id === 'forest' && E.rnd(st) < 0.5 && !r.mon.length) { const arch = ARCH.unicorn; const m = makeCreature(E, st, p, { entry: arch, mods: {}, qty: 1, word: 'unicorn', parts: {} }, key, { name: null }, `${text}|fae`, now, 9); r.mon.push({ id: 'm' + st.nid++, k: m.id, hp: m.def.hp, by: null, rm: 0, cr: p.id, pc: { [p.id]: 1 } }); out.lines.push(`✨ The magic of the new forest draws a ${m.def.n} out of the dark.`); }
      r.env = r.env || {}; if (mods.color != null) r.env.tint = mods.color;
      out.lines.push(`${e.e} ${nm} (${key}) changes from ${TERRAIN[was].n.toLowerCase()} to ${TERRAIN[e.terrain].n.toLowerCase()}${mods.size ? ` on a ${mods.size} scale` : ''}.`);
      out.made.push({ kind: 'terrain', id: e.id, key });
      E.hist(st, 'create', `${p.name} reshaped ${nm} (${key}) into ${TERRAIN[e.terrain].n.toLowerCase()}.`, key, now);
      break;
    }
    case 'env': {
      r.env = r.env || {};
      const sp = featureSpec(e, mods, seed);
      if (e.env === 'river') r.env.river = { liq: e.liq || 'water', sp };
      else if (e.env === 'valley') r.env.valley = { sp };
      else if (e.env === 'trees') r.env.trees = Math.min(40, (r.env.trees || 0) + 8);
      else if (e.env === 'mood') r.env.mood = e.mood;
      if (e.burns) for (const s of r.st) s.hp = Math.max(1, Math.floor(s.hp * 0.85));
      out.lines.push(`${e.e} ${cap(e.id === 'lava' ? 'a lava flow' : 'a ' + e.id)} now shapes ${nm} (${key}).`);
      out.made.push({ kind: 'env', id: e.id, key });
      break;
    }
    case 'fx': {
      if (e.id === 'passage' && (act.keyTo || (intent.place && intent.place.ref && intent.place.ref.entry && intent.place.ref.entry.cat === 'structure'))) {
        const to = act.keyTo; if (!to || to === key) { out.lines.push('(The passage needs a second end.)'); break; }
        const hidden = !!mods.hidden || (intent.place.ref && intent.place.ref.unk === 'enemys');
        const pa = { a: key, b: to, n: nameFor({ word: 'passage', def: e, mods, userName: intent.name, qty: 1, explicitEl: false }), k: { [p.id]: now }, hid: hidden ? 1 : 0, by: p.id, cr: 1 };
        st.passes.push(pa);
        out.lines.push(`🛤️ ${hidden ? 'A secret ' : 'A '}passage runs from ${key} to ${to}.${hidden ? ' Only you (and your allies) know it exists.' : ''}`);
        out.made.push({ kind: 'pass', id: 'passage', key, to }); break;
      }
      const f = newFx(E, st, p, e, mods, key, now, i, text);
      if (e.id === 'passage') { const rg = fxAt(st, key).find((x) => x.f === 'range' && live(x)); if (rg) { rg.hp = 0; out.lines.push(`🪨 The range at ${key} crumbles to let it through.`); } fxClean(r); }
      if (e.dur && e.burns) for (const s of r.st) s.hp = Math.max(1, s.hp - Math.round(8 * (s.hp > 60 ? 2 : 1)));
      out.lines.push(`${e.e} ${f.n} takes hold at ${nm} (${key}). ${e.note || ''}`.trim());
      out.made.push({ kind: 'fx', id: e.id, key });
      if (e.blocks && !routeOpen(st)) { f.hp = 0; r.fx = r.fx.filter((x) => x !== f); E.fail(`That would seal the realm off from the Last Key. The Fifth Law: a way must always remain — leave a gap or imagine a passage first.`); }
      break;
    }
    case 'pass': { // portals: two ends, and a risk that something comes through
      const far = KEYS.filter((k) => k !== key && k !== GOAL && k !== START && dist(k, key) >= 3 && st.regions[k].t !== 'water').sort((a, b) => (hash32(`${st.seed}|${text}|${a}`) % 97) - (hash32(`${st.seed}|${text}|${b}`) % 97));
      if (!far.length) E.fail('There is nowhere far enough for a portal to open onto.');
      const to = act.keyTo && act.keyTo !== key && dist(key, act.keyTo) >= 2 && act.keyTo !== START && act.keyTo !== GOAL ? act.keyTo : far[0];
      const pa = { a: key, b: to, n: 'Rift Portal', k: { [p.id]: now }, open: 1, by: p.id, cr: 1, sp: featureSpec(e, mods, seed) };
      st.passes.push(pa);
      out.lines.push(`🌀 A portal tears open: ${key} ⇄ ${to}. Anyone may step through — friend or foe.`);
      out.made.push({ kind: 'pass', id: 'portal', key, to });
      if (E.rnd(st) < 0.4) {
        const arch = ARCH[E.pick(st, ['demon', 'elemental', 'ghost', 'spider'])];
        const cm = makeCreature(E, st, p, { entry: arch, mods: {}, qty: 1, word: arch.id, parts: {} }, to, { name: null }, `${text}|rift`, now, 8);
        st.regions[to].mon.push({ id: 'm' + st.nid++, k: cm.id, hp: cm.def.hp, by: null, rm: 1, cr: null });
        out.lines.push(`⚠️ Something stirs on the far side: a ${cm.def.n} slips out at ${to}.`);
      }
      E.hist(st, 'create', `${p.name} opened a portal between ${key} and ${to}.`, key, now);
      break;
    }
    case 'quake': {
      let n = 0;
      for (const s of r.st) { const d = E.structDef(st, s.k) || {}; if (d.bridge || (s.k && d.plan === 'wall')) { s.hp = Math.floor(s.hp * 0.2); } else s.hp = Math.max(1, Math.floor(s.hp * 0.65)); n++; }
      for (const f of fxAt(st, key)) if (['passage', 'range', 'barrier'].includes(f.f)) f.hp = Math.floor(f.hp * 0.4);
      r.st = r.st.filter((s) => s.hp > 3); fxClean(r);
      out.lines.push(`🌐 The ground heaves at ${nm} (${key}) — ${n ? `${n} structure${n > 1 ? 's' : ''} crack` : 'nothing stands to fall'}.`);
      out.made.push({ kind: 'quake', id: 'quake', key }); break;
    }
    case 'strike': {
      const dmg = Math.round(e.dmg * (SIZES[mods.size || 'medium'].m) * (1 + 0.08 * masteryOf(p)));
      let hits = 0;
      const targets = r.mon.filter((m) => !(m.by && E.isAlly(st, m.by, p.id)));
      for (const m of targets) {
        const d = st.bestiary[m.k] || E.unitDef(st, m.k) || {}; const pr = d.pr || {};
        let k = 1; if (pr.el && ELEMENTS[e.el] && ELEMENTS[e.el].beats.includes(pr.el)) k = 1.6; else if (pr.el && ELEMENTS[pr.el] && ELEMENTS[pr.el].beats.includes(e.el)) k = 0.5; if (pr.el === e.el) k = 0.2;
        m.hp -= Math.round(dmg * k); hits++;
        out.lines.push(`${e.e} ${d.n || 'It'} takes ${Math.round(dmg * k)} damage${k > 1 ? ' — a weakness!' : k < 1 ? ' — it resists.' : '.'}`);
        if (m.hp <= 0) { r.mon.splice(r.mon.indexOf(m), 1); p.kills++; E.gain(p, 3); out.lines.push(`💀 ${d.n || 'It'} falls.`); }
      }
      const f = fxAt(st, key).find((x) => live(x) && FEAT[x.f] && FEAT[x.f].blocks);
      if (f) { f.hp -= dmg; out.lines.push(`${e.e} The ${f.n} ${f.hp <= 0 ? 'breaks apart!' : `cracks (${f.hp} left).`}`); fxClean(r); }
      if (!hits && !f) out.lines.push(`${e.e} The ${e.id} burns out over empty ground at ${key}.`);
      out.made.push({ kind: 'strike', id: e.id, key }); break;
    }
    case 'ail': {
      const tgt = findCreatureTargets(st, key, intent).filter((m) => !immune(st, m, e.ail)); let n = 0;
      for (const m of tgt) { m.ail = m.ail || {}; m.ail[e.ail] = { pot: e.pot, by: p.id, t: now }; n++; }
      const f = newFx(E, st, p, e, mods, key, now, i, text); f.b = 6;
      out.lines.push(`${e.e} The ${e.id} takes hold of ${n} creature${n > 1 ? 's' : ''} at ${key}. It weakens them each turn and spreads — unless someone brews an antidote.`);
      out.made.push({ kind: 'ail', id: e.id, key }); break;
    }
    case 'remedy': {
      let n = 0;
      for (const k of KEYS.filter((k2) => dist(p.pos, k2) <= 2)) {
        for (const m of st.regions[k].mon) if (m.ail && Object.keys(m.ail).length) { delete m.ail; const d = st.bestiary[m.k] || {}; m.hp = Math.min(d.hp || m.hp + 20, m.hp + 20); n++; }
        const rr = st.regions[k]; if (rr.fx) { const before = rr.fx.length; rr.fx = rr.fx.filter((f) => !['disease', 'curse'].includes(f.f)); n += before - rr.fx.length; }
      }
      out.lines.push(`💊 The remedy spreads — ${n} afflicted thing${n === 1 ? ' is' : 's are'} cleansed.`);
      out.made.push({ kind: 'remedy', id: e.id, key }); break;
    }
    default: E.fail('That kind of imagination is not wired up yet.');
  }
}

/* ------------------------------------------------------------------ */
/*  Work-in-progress (scale ⇒ steps; anyone can disrupt)                */
/* ------------------------------------------------------------------ */
function startWip(E, st, p, sub, key, need, text, now, intent, act) {
  const r = st.regions[key]; r.wip = r.wip || [];
  const label = nameFor({ word: sub.word, def: sub.entry, mods: sub.mods, userName: intent.name, qty: 1, explicitEl: false });
  const w = { id: 'w' + st.nid++, by: p.id, key, need, done: 1, sub: { w: sub.word, id: sub.entry.id, m: sub.mods, q: sub.qty, pt: sub.parts }, n: label, t: now, last: now, text: String(text).slice(0, 140), kt: act.keyTo || null, who: { [p.id]: 1 } };
  r.wip.push(w); return w;
}
const wipEntry = (w) => { const id = w.sub.id; return ARCH[id] || STRUCT[id] || FEAT[id]; };
function finishWip(E, st, w, now, out, p) {
  const r = st.regions[w.key]; r.wip = r.wip.filter((x) => x !== w);
  const sub = { entry: wipEntry(w), word: w.sub.w, mods: w.sub.m || {}, qty: w.sub.q, parts: w.sub.pt || {} };
  const owner = st.players[w.by] || p;
  const intent = { name: null, place: {}, purpose: null };
  const saved = Object.keys(w.who || {}).length;
  if (sub.entry.cat === 'structure') realizeStructure(E, st, owner, sub, w.key, intent, w.text, now, 0, out);
  else if (sub.entry.cat === 'feature') realizeFeature(E, st, owner, sub, w.key, intent, w.text, now, 0, out, { keyTo: w.kt });
  else realizeCreature(E, st, owner, sub, w.key, intent, w.text, now, 0, out);
  if (saved > 1) out.lines.push(`🤝 ${saved} hands shaped it together.`);
  E.gain(owner, sub.entry.sc || 2);
}
function sweepWip(E, st, now) {
  for (const k of KEYS) {
    const r = st.regions[k]; if (!r.wip || !r.wip.length) continue;
    r.wip = r.wip.filter((w) => {
      if (now - w.last > CR.WIP_MS) { E.log(st, w.by, 'info', k, `🌫️ The unfinished ${w.n} at ${k} fades — nobody tended the dream.`, now); return false; }
      return true;
    });
    if (!r.wip.length) delete r.wip;
  }
}

/* ------------------------------------------------------------------ */
/*  The main action: imagine                                            */
/* ------------------------------------------------------------------ */
export function doImagine(E, st, p, act, now) {
  if (st.set.cr === false) E.fail('The host has switched creative imagination off in this realm.');
  const text = String(act.text || '').slice(0, CR.TEXT_MAX);
  const intent = interpret(text, st, p);
  if (!intent.ok) E.fail(intent.error);
  if (intent.op !== 'create') return doEngage(E, st, p, act, intent, now);
  // pre-flight everything (nothing is spent until every part is judged possible)
  const subs = intent.subjects.filter((s) => s.entry).slice(0, 5);
  if (!subs.length) E.fail('Describe what you imagine — “summon a stone golem that guards the mountain pass”.');
  const head = subs[0];
  const key = placeKey(E, st, p, intent.place, head);
  let keyTo = null;
  if (head.entry.id === 'passage' && intent.place.ref && intent.place.ref.entry && intent.place.ref.entry.cat === 'structure') { keyTo = key; }
  if (keyTo) act = { ...act, keyTo };
  const baseKey = keyTo ? p.pos : key;
  // continuing an unfinished build at this key?
  const here = (st.regions[baseKey].wip || []).find((w) => w.sub.id === head.entry.id && (w.by === p.id || E.isAlly(st, w.by, p.id)));
  if (here && ['castle', 'structure', 'feature'].some((c) => head.entry.cat === c || true) && scaleOf(head) >= 3) return doContinue(E, st, p, here, now);
  const plan = [];
  let total = 0;
  subs.forEach((s, i) => {
    const e = s.entry; const k = (i === 0 || s.rel === 'head') ? baseKey : (s.rel === 'surround' || s.rel === 'overlook' || s.rel === 'with' || s.rel === 'also') ? baseKey : baseKey;
    // components that are pure scenery of the head ("with a river", "surrounded by mountains") are woven in
    if (i > 0 && e.cat === 'creature' && s.rel !== 'head' && s.rel !== 'also') return;
    const ev = evaluate(E, st, p, s, k, intent);
    plan.push({ s, ev, i });
    total += ev.sc;
  });
  if (!plan.length) E.fail('Nothing there I can bring into the world.');
  // the cost: AP only — scaled, capped per action; big things go through work-in-progress steps instead
  const wipSubs = plan.filter((q) => q.ev.sc >= 3 && q.s.entry.cat !== 'creature' && q.s.entry.mode !== 'strike' && q.s.entry.mode !== 'quake' && q.s.entry.mode !== 'ail');
  const instant = plan.filter((q) => !wipSubs.includes(q));
  let ap = 0; for (const q of instant) ap += q.s.entry.mode === 'strike' ? 1 : Math.max(1, q.ev.sc); ap += wipSubs.length * 2;
  ap = clamp(ap, 1, 6);
  // sacred "kingdom" scale: refuse the unreasonable in one breath
  if (plan.length >= 5 && total > 10) E.fail('That is a whole kingdom — imagine it in pieces over several actions (the world needs time to hold it).');
  E.spend(p, ap);
  const out = { lines: [], made: [], ap };
  for (const q of instant) {
    const sub = q.s; const kk = q.ev.key;
    if (sub.entry.cat === 'creature') realizeCreature(E, st, p, sub, kk, intent, text, now, q.i, out);
    else if (sub.entry.cat === 'structure') realizeStructure(E, st, p, sub, kk, intent, text, now, q.i, out);
    else realizeFeature(E, st, p, sub, kk, intent, text, now, q.i, out, act);
    for (const n of q.ev.notes) out.lines.push(`ℹ️ ${n}`);
  }
  for (const q of wipSubs) {
    const need = q.ev.sc; const w = startWip(E, st, p, q.s, q.ev.key, need, text, now, intent, act);
    out.lines.push(`🏗️ You begin ${w.n} at ${q.ev.key} — step 1 of ${need}. Say “continue” here to keep building; anyone may try to disrupt it before it is done.`);
    E.log(st, p.id, 'create', q.ev.key, `🏗️ ${p.name} begins to imagine ${w.n} at ${q.ev.key}…`, now);
  }
  if (intent.rest) out.lines.push(`➡️ (I handled the first part. Send “${intent.rest.slice(0, 60)}” as its own command next.)`);
  const pts = Math.max(1, total); p.ms = (p.ms || 0) + pts; p.cr = (p.cr || 0) + plan.length;
  const before = Math.floor(Math.sqrt((p.ms || 0) - pts)); if (masteryOf(p) > before) out.lines.push(`🌟 Mastery: you are now a ${masteryTitle(p)}. Your creations grow more loyal.`);
  E.gain(p, Math.min(4, plan.length));
  for (const m of out.lines.filter((l) => l.startsWith('⚠') || l.startsWith('🌀') || l.startsWith('🛤'))) E.log(st, p.id, 'create', key, m, now);
  E.log(st, p.id, 'create', key, `✨ ${p.name} imagines: “${text.slice(0, 80)}”.`, now);
  gc(st);
  return out.lines.join('\n');
}

function doContinue(E, st, p, w, now) {
  if (now - w.last > CR.WIP_MS) { w.last = now; }
  E.spend(p, 1); w.done++; w.last = now; w.who[p.id] = 1;
  const out = { lines: [], made: [] };
  if (w.done >= w.need) { finishWip(E, st, w, now, out, p); return out.lines.join('\n'); }
  return `🏗️ ${w.n} at ${w.key}: step ${w.done} of ${w.need}.`;
}

/* ------------------------------------------------------------------ */
/*  Engagement: befriend, fight, bypass, collapse, negotiate…           */
/* ------------------------------------------------------------------ */
function visibleKeys(st, p, r = 2) { return KEYS.filter((k) => dist(p.pos, k) <= r); }
const nameHit = (s, w) => w && s && s.toLowerCase().includes(String(w).toLowerCase());

/** Find what the player is talking about: creatures, structures, effects, WIPs, passes within reach. */
export function resolveTarget(E, st, p, sub) {
  if (!sub) return null;
  const found = []; const w = sub.word || sub.unk; const e = sub.entry;
  if (sub.special === 'creator' || (sub.of && sub.special === 'creator')) {
    const of = sub.of; let ids = [];
    for (const k of visibleKeys(st, p, 3)) for (const m of st.regions[k].mon) { const d = st.bestiary[m.k]; if (d && d.cr && d.by !== p.id) { if (!of || !of.entry || d.ar === of.entry.id) ids.push(d.by); } }
    const uid = ids[0]; return uid ? { type: 'player', id: uid, key: p.pos } : null;
  }
  if (sub.player) return { type: 'player', id: sub.player, key: p.pos };
  for (const k of visibleKeys(st, p, 2)) {
    const r = st.regions[k];
    for (const m of r.mon) { const d = st.bestiary[m.k] || E.unitDef(st, m.k); if (!d) continue; if ((e && (d.ar === e.id || m.k === e.id || (e.cat === 'creature' && d.n.toLowerCase().includes(e.id)))) || (!e && nameHit(d.n, w))) found.push({ type: 'mon', m, d, key: k, r }); }
    for (const s of r.st) { const d = st.bestiary[s.k] || E.structDef(st, s.k); if (!d) continue; if ((e && (d.ar === e.id || s.k === e.id || (e.plan && d.plan === e.plan) || (e.castle && d.castle))) || (!e && nameHit(d.n, w))) found.push({ type: 'st', s, d, key: k, r }); }
    for (const f of (r.fx || [])) if (live(f) && ((e && f.f === e.id) || (!e && nameHit(f.n, w)))) found.push({ type: 'fx', f, key: k, r });
    for (const wp of (r.wip || [])) if ((e && wp.sub.id === e.id) || (!e && nameHit(wp.n, w))) found.push({ type: 'wip', w: wp, key: k, r });
    if (e && e.mode === 'env' || (e && e.id === 'river') || (e && e.mode === 'terrain')) { if (r.env && r.env[e.env]) found.push({ type: 'env', env: e.env, key: k, r }); if (e.terrain && r.t === e.terrain) found.push({ type: 'terrain', key: k, r, e }); }
  }
  for (const pa of st.passes) { const nameOk = (e && e.id === 'passage') || (e && e.id === 'portal' && pa.open) || (!e && nameHit(pa.n, w)); if (nameOk && (pa.a === p.pos || pa.b === p.pos || dist(p.pos, pa.a) <= 2 || dist(p.pos, pa.b) <= 2) && (pa.cr || pa.open)) found.push({ type: 'pass', pa, key: pa.a }); }
  found.sort((a, b) => dist(p.pos, a.key) - dist(p.pos, b.key));
  return found[0] || null;
}

function charm(E, st, p, d, m, base) {
  const pr = d.pr || {}; const will = pr.will || 0.3;
  let c = base - will * 0.35 + 0.04 * masteryOf(p);
  c += { friendly: 0.35, neutral: 0.15, hostile: -0.05 }[pr.disp || 'neutral'] || 0;
  if (pr.int === 'none') return 0;
  return clamp(c, 0.05, 0.95);
}

function doEngage(E, st, p, act, intent, now) {
  const verb = intent.verb; const op = intent.op; const t = intent.target;
  if (op === 'transform') return doTransform(E, st, p, intent, now);
  if (verb === 'continue') {
    const w = (st.regions[p.pos].wip || []).find((x) => x.by === p.id || E.isAlly(st, x.by, p.id)) || (st.regions[p.pos].wip || [])[0];
    if (!w) E.fail('Nothing is being built here. Imagine something big first — a castle, a mountain range.');
    if (w.by !== p.id && !E.isAlly(st, w.by, p.id)) E.fail('That dream belongs to someone you are not allied with — you can only disrupt it.');
    return doContinue(E, st, p, w, now);
  }
  const tg = resolveTarget(E, st, p, t);
  if (!tg) {
    const nm = t && (t.word || t.unk) || 'that';
    E.fail(`I can’t find any “${nm}” within reach (2 keys of ${p.pos}).`);
  }
  const key = tg.key;
  if (verb === 'inspect') return inspect(E, st, tg);
  if (verb === 'disrupt' || (tg.type === 'wip' && ['fight', 'collapse', 'destroy', 'banish'].includes(verb || 'destroy'))) {
    if (tg.type !== 'wip') E.fail('Nothing unfinished to disrupt there.');
    if (tg.w.by === p.id) E.fail('It is your own dream — just stop tending it and it will fade.');
    E.spend(p, 1);
    const hit = 1 + (E.armyTotals(st, p).atk > 50 ? 1 : 0); tg.w.done -= hit; tg.w.last = now;
    E.log(st, p.id, 'combat', key, `💢 ${p.name} disrupts ${tg.w.n} at ${key}!`, now, tg.w.by);
    if (tg.w.done <= 0) { tg.r.wip = tg.r.wip.filter((x) => x !== tg.w); return `You unravel ${tg.w.n} entirely.`; }
    return `You set ${tg.w.n} back to step ${tg.w.done} of ${tg.w.need}.`;
  }
  if (tg.type === 'mon') return engageCreature(E, st, p, tg, verb || 'fight', now);
  if (tg.type === 'player') {
    if (['negotiate', 'befriend', 'recruit'].includes(verb)) { E.spend(p, 1); E.log(st, p.id, 'info', p.pos, `🕊️ ${p.name} sends word to ${st.players[tg.id].name}: let us talk about what you made.`, now, tg.id); return `Your message reaches ${st.players[tg.id].name}. They can recall or release their creation at any time — or ally with you (🤝).`; }
    E.fail('You can’t do that to a person with words alone — attack them the usual way.');
  }
  // structures, effects, passes, terrain: collapse / destroy / fight
  const mine = (tg.type === 'st' && tg.s.by === p.id) || (tg.type === 'fx' && tg.f.by === p.id) || (tg.type === 'pass' && tg.pa.by === p.id);
  if (verb === 'dismiss' && !mine) E.fail('You can only dismiss what you made. (Try fighting it, or negotiate with its creator.)');
  const atkPow = E.armyTotals(st, p).atk;
  if (tg.type === 'pass') {
    if (!mine && !tg.pa.open && E.rnd(st) > 0.6) E.fail('The passage is sealed to you — you do not know the way.');
    E.spend(p, 2); st.passes.splice(st.passes.indexOf(tg.pa), 1);
    E.log(st, p.id, 'combat', key, `💥 ${p.name} collapses the ${tg.pa.n} between ${tg.pa.a} and ${tg.pa.b}.`, now, tg.pa.by);
    E.hist(st, 'create', `${p.name} collapsed the ${tg.pa.n} between ${tg.pa.a} and ${tg.pa.b}.`, key, now);
    return `The ${tg.pa.n} collapses. The way is gone.`;
  }
  if (tg.type === 'fx') {
    E.spend(p, 2); const dmg = mine && ['dismiss', 'banish', 'destroy', 'collapse'].includes(verb || '') ? 999 : Math.max(10, Math.round(atkPow * 0.7));
    tg.f.hp -= dmg; if (tg.f.hp <= 0) { tg.r.fx = tg.r.fx.filter((x) => x !== tg.f); E.log(st, p.id, 'combat', key, `💥 ${p.name} breaks the ${tg.f.n} at ${key}!`, now, tg.f.by); return `The ${tg.f.n} is gone.`; }
    return `You batter the ${tg.f.n} (${tg.f.hp} HP left).`;
  }
  if (tg.type === 'st') {
    const own = E.regionOwner(st, key);
    if (own && !E.isAlly(st, own, p.id) && !mine) E.fail('That is a rival’s stronghold — use the regular ⚔️ attack on their key.');
    E.spend(p, 2); const dmg = mine ? 9999 : Math.max(10, Math.round(atkPow * 0.8)); tg.s.hp -= dmg;
    if (tg.s.hp <= 0) { tg.r.st = tg.r.st.filter((x) => x !== tg.s); E.log(st, p.id, 'combat', key, `💥 ${p.name} brings down ${tg.d.n} at ${key}.`, now, tg.s.by); return `${tg.d.n} collapses.`; }
    return `${tg.d.n} is damaged (${tg.s.hp} HP left).`;
  }
  if (tg.type === 'env') { E.spend(p, 1); if (tg.r.env) delete tg.r.env[tg.env]; return `The ${tg.env} vanishes from ${key}.`; }
  E.fail('You can’t do that to that.');
}

function engageCreature(E, st, p, tg, verb, now) {
  const { m, d, key, r } = tg; const nm = d.n; const pr = d.pr || {}; const mine = m.by === p.id;
  const owned = m.by && !E.isAlly(st, m.by, p.id);
  switch (verb) {
    case 'befriend': {
      if (mine) E.fail(`${nm} is already yours.`);
      if (owned) E.fail(`${nm} is bound to ${st.players[m.by].name}. Negotiate with its creator instead.`);
      if (pr.int === 'none') E.fail(`${nm} is mindless — it can’t be befriended. Fight it, bypass it, or banish it.`);
      if (dist(p.pos, key) > 1) E.fail(`Walk to ${key} first — a friend has to be close.`);
      E.spend(p, 1);
      const c = charm(E, st, p, d, m, 0.55);
      if (E.rnd(st) < c) { m.by = p.id; m.rm = 0; m.pc = undefined; E.gain(p, 2); E.log(st, p.id, 'combat', key, `💞 ${nm} befriends ${p.name} at ${key}.`, now); return `${d.e} ${nm} accepts you. It is yours.`; }
      return `${d.e} ${nm} is unmoved (${Math.round(c * 100)}% chance). Try again, or negotiate.`;
    }
    case 'negotiate': {
      if (mine) E.fail('It already follows you.');
      if (pr.int === 'none') E.fail(`${nm} can’t understand you.`);
      E.spend(p, 1);
      const c = charm(E, st, p, d, m, 0.7);
      if (E.rnd(st) < c) { m.pc = m.pc || {}; m.pc[p.id] = 1; E.log(st, p.id, 'info', key, `🕊️ ${p.name} strikes a bargain with ${nm} at ${key}.`, now); return `${d.e} ${nm} lets you pass in peace.`; }
      return `${d.e} ${nm} refuses your terms (${Math.round(c * 100)}% chance).`;
    }
    case 'fight': {
      if (mine) E.fail('You can’t fight your own creature — say “dismiss” instead.');
      if (dist(p.pos, key) > 0) E.fail(`Walk to ${key} first.`);
      E.spend(p, 2);
      const ok = E.fightMonsters(st, p, key, [m], {}, now);
      return ok ? `${nm} is slain.` : `${nm} drove you back!`;
    }
    case 'recruit': {
      if (!mine) E.fail('Only your own creations can be recruited.');
      E.spend(p, 1); r.mon.splice(r.mon.indexOf(m), 1); p.army[m.k] = (p.army[m.k] || 0) + 1; return `${nm} joins your army.`;
    }
    case 'dismiss': case 'banish': case 'destroy': {
      if (mine || (d.by === p.id)) { E.spend(p, 1); r.mon.splice(r.mon.indexOf(m), 1); return `${nm} fades from the world.`; }
      if (verb === 'dismiss') E.fail('You can only dismiss what you made.');
      E.spend(p, 2);
      const c = clamp(0.5 + 0.05 * masteryOf(p) - (pr.will || 0.3) * 0.5 - (d.hp > 200 ? 0.2 : 0), 0.05, 0.9);
      if (E.rnd(st) < c) { r.mon.splice(r.mon.indexOf(m), 1); E.log(st, p.id, 'combat', key, `✨ ${p.name} banishes ${nm} from ${key}.`, now, d.by); return `${nm} is banished.`; }
      return `${nm} resists your banishing (${Math.round(c * 100)}% chance).`;
    }
    case 'cure': { E.spend(p, 1); if (m.ail) { delete m.ail; return `${nm} is cured.`; } return `${nm} is not afflicted.`; }
    default: E.fail(`You can’t “${verb}” a ${nm}. Try befriend, negotiate, fight or banish.`);
  }
}

function doTransform(E, st, p, intent, now) {
  const t = resolveTarget(E, st, p, intent.target); const into = intent.into && intent.into.entry;
  if (!into) E.fail('Turn it into what? e.g. “turn the river into lava”.');
  if (!t) E.fail(`I can’t find any “${(intent.target && (intent.target.word || intent.target.unk)) || 'that'}” within reach.`);
  const r = t.r; const key = t.key;
  if (key === START || key === GOAL) E.fail('Sacred ground cannot be transformed.');
  if (t.type === 'env' && t.env === 'river' && into.liq) {
    if (r.env.river.liq === into.liq) E.fail(`It already is ${into.liq}.`);
    E.spend(p, into.sc || 2); r.env.river.liq = into.liq; r.env.river.sp = { ...r.env.river.sp, liq: into.liq };
    if (into.burns) for (const s of r.st) s.hp = Math.max(1, Math.floor(s.hp * 0.7));
    E.log(st, p.id, 'create', key, `🌋 ${p.name} turns the river at ${key} into ${into.id}.`, now);
    E.hist(st, 'create', `${p.name} turned the river at ${E.regionName(st, key)} (${key}) into ${into.id}.`, key, now);
    p.ms = (p.ms || 0) + 2; return `The river at ${key} now runs with ${into.id}.${into.burns ? ' Buildings nearby scorch.' : ''}`;
  }
  if (into.mode === 'terrain' && (t.type === 'terrain' || t.type === 'env')) {
    if (r.t === into.terrain) E.fail(`${key} already is ${into.terrain}.`);
    E.spend(p, into.sc || 2); const was = r.t; r.t = into.terrain; r.n = null;
    r.st = r.st.filter((s) => { const d = E.structDef(st, s.k) || {}; return !d.on || d.on.includes(r.t); });
    p.ms = (p.ms || 0) + 2; return `${key} changes from ${was} to ${into.terrain}.`;
  }
  E.fail('I can’t turn that into that — try a river into lava, or a forest into a desert.');
}

function inspect(E, st, tg) {
  if (tg.type === 'mon') {
    const { d, m } = tg; const pr = d.pr || {}; const by = m.by ? (st.players[m.by] || {}).name : null; const cr = d.by ? (st.players[d.by] || {}).name : null;
    return [`${d.e} ${d.n} — ${pr.size || 'medium'}${pr.el ? ', ' + ELEMENTS[pr.el].n : ''}, ${pr.mob === 'fly' ? 'flies' : pr.mob === 'swim' ? 'swims' : 'walks'}.`,
      `Intelligence: ${pr.int || '—'} · Will: ${pr.will >= 0.6 ? 'fierce' : pr.will >= 0.3 ? 'independent' : 'docile'} · Attitude: ${pr.disp || 'neutral'}.`,
      `${Math.round(m.hp)}/${d.hp} HP · ATK ${d.atk}${m.ail ? ' · AFFLICTED: ' + Object.keys(m.ail).join(', ') : ''}.`,
      pr.ab && pr.ab.length ? `Abilities: ${pr.ab.join(', ')}.` : '', pr.weak && pr.weak.length ? `Weaknesses: ${pr.weak.join(', ')}.` : '',
      `Control: ${by ? 'serves ' + by : m.pc ? 'at peace with some' : 'wild'}${cr ? ' · made by ' + cr : ''}.`].filter(Boolean).join('\n');
  }
  if (tg.type === 'st') return `${tg.d.e} ${tg.d.n} — ${tg.s.hp}/${tg.d.hp} HP${tg.d.def ? ` · defense ${Math.round(tg.d.def * 100)}%` : ''}.`;
  if (tg.type === 'fx') return `${(FEAT[tg.f.f] || {}).e || '✨'} ${tg.f.n} — ${tg.f.hp} HP. ${(FEAT[tg.f.f] || {}).note || ''}`;
  if (tg.type === 'wip') return `🏗️ ${tg.w.n} — step ${tg.w.done} of ${tg.w.need}.`;
  if (tg.type === 'pass') return `🛤️ ${tg.pa.n}: ${tg.pa.a} ⇄ ${tg.pa.b}.`;
  return 'You study it carefully.';
}

/* ------------------------------------------------------------------ */
/*  World reactions — the living world answers (runs every beat)        */
/* ------------------------------------------------------------------ */
export function creationBeat(E, st, t) {
  sweepWip(E, st, t);
  for (const k of KEYS) {
    const r = st.regions[k];
    // timed effects
    if (r.fx && r.fx.length) {
      for (const f of r.fx.slice()) {
        const fd = FEAT[f.f] || {};
        if (f.b != null) {
          f.b--;
          if (fd.dmg) for (const s of r.st) { s.hp -= Math.round((E.structDef(st, s.k) || {}).hp * fd.dmg * (fd.burns ? 1 : 0.6)); if (s.hp <= 0) { r.st = r.st.filter((x) => x !== s); E.log(st, null, 'raze', k, `${fd.e} The ${f.n} destroys a building at ${k}.`, t); } }
          if (fd.id === 'fire' && r.t === 'forest' && f.b <= 0) { r.t = 'meadow'; r.n = null; E.log(st, null, 'event', k, `🔥 The fire leaves ${E.regionName(st, k)} (${k}) bare meadow.`, t); }
          if (fd.id === 'storm') for (const m of r.mon) m.hp -= 3;
          if (f.f === 'disease' || f.f === 'curse') { for (const m of r.mon) { if (!m.ail && !immune(st, m, fd.ail || 'disease') && E.rnd(st) < 0.35) { m.ail = { [fd.ail]: { pot: fd.pot, by: f.by, t } }; } } }
          if (f.b <= 0) f.hp = 0;
        }
        if (f.hp > 0 && fd.blocks && f.t && t - f.t > CR.BLOCK_BEATS * 3600000 * 30 && false) f.hp = 0;
      }
      r.fx = r.fx.filter((f) => f.hp > 0); if (!r.fx.length) delete r.fx;
    }
    // afflicted creatures sicken, spread it, and may die
    for (const m of r.mon.slice()) {
      if (m.ail) {
        const d = st.bestiary[m.k] || E.unitDef(st, m.k) || {};
        m.hp -= Math.max(2, Math.round((d.hp || 40) * 0.08 * Object.values(m.ail).reduce((a, x) => a + (x.pot || 0.5), 0)));
        for (const o of r.mon) if (o !== m && !o.ail && !immune(st, o, 'disease') && E.rnd(st) < 0.25) o.ail = { ...m.ail };
        if (m.hp <= 0) { r.mon.splice(r.mon.indexOf(m), 1); E.log(st, null, 'event', k, `🦠 ${d.n || 'A creature'} dies of sickness at ${k}.`, t); }
      }
      // free & rebellious creations leave their maker's land alone only if at peace; guardians stay put
    }
  }
}

/** "Wonders" victory: how many of your imagined creations still stand in the world. */
export function wondersOf(st, uid) {
  const mine = new Set(Object.keys(st.bestiary).filter((k) => st.bestiary[k].cr && st.bestiary[k].by === uid));
  let n = 0;
  for (const r of Object.values(st.regions)) {
    for (const m of r.mon) if (mine.has(m.k)) n++;
    for (const x of r.st) if (mine.has(x.k) && x.hp > 0) n++;
    for (const f of (r.fx || [])) if (f.by === uid && f.hp > 0 && FEAT[f.f] && FEAT[f.f].blocks) n++;
  }
  for (const q of Object.values(st.players)) if (q.id === uid) for (const [k, c] of Object.entries(q.army)) if (mine.has(k)) n += c;
  n += (st.passes || []).filter((pa) => pa.by === uid).length;
  return n;
}

/** Keep the world's size honest: forget creation definitions nothing refers to any more. */
export function gc(st) {
  const defs = Object.keys(st.bestiary).filter((k) => st.bestiary[k].cr); if (defs.length <= CR.MAX_DEFS) return 0;
  const used = new Set();
  for (const r of Object.values(st.regions)) { for (const m of r.mon) used.add(m.k); for (const s of r.st) used.add(s.k); }
  for (const q of Object.values(st.players)) for (const k of Object.keys(q.army)) used.add(k);
  const unused = defs.filter((k) => !used.has(k)).sort((a, b) => (st.bestiary[a].t || 0) - (st.bestiary[b].t || 0));
  let n = 0; for (const k of unused) { if (defs.length - n <= CR.MAX_DEFS) break; delete st.bestiary[k]; n++; }
  return n;
}

/** Plain-English summary for the UI / chronicle. */
export function describeDef(def) {
  const pr = def.pr || {};
  return `${def.e} ${def.n}${pr.el ? ' · ' + ELEMENTS[pr.el].n : ''}${pr.size ? ' · ' + pr.size : ''}`;
}
export { interpret };
