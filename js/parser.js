// Zeetapee: The Last Key — the creation parser.
// Turns a player's sentence into a structured INTENT. It does not need to understand English:
// it chunks the sentence with the lexicon (synonyms, adjectives, numbers, places, purposes) and
// ignores words it does not need. "Summon a dragon", "Bring a dragon into existence" and
// "I call forth a dragon" all become the same intent. Pure JS, no network, no AI.

import { MODS, COLORS, NUMS, GROUPS, PHRASES, VERB_LIST, PURPOSE, PARTS, nounEntry, suggest, EMOJI_WORD, DUAL, FEAT } from './lexicon.js';

const DIRW = { north: 'up', up: 'up', south: 'down', down: 'down', west: 'left', left: 'left', east: 'right', right: 'right' };
const DET = new Set(['the', 'a', 'an', 'this', 'these', 'those', 'my', 'our', 'your', 'its', 'their', 'some', 'any', 'another', 'every', 'key', 'square', 'tile', 'territory', 'region', 'realm', 'land', 'area', 'place', 'spot', 'location']);
const PREPS = new Set(['at', 'on', 'in', 'into', 'inside', 'within', 'near', 'by', 'beside', 'toward', 'towards', 'across', 'beyond', 'behind', 'under', 'underneath', 'beneath', 'below', 'through', 'over', 'from', 'around', 'between', 'along', 'upon', 'onto', 'above', 'against', 'to', 'of', 'for', 'about']);
const REL = new Set(['that', 'which', 'who', 'whose', 'where']);
const STOP = new Set([...PREPS, ...REL, 'with', 'having', 'featuring', 'including', 'containing', 'and', 'plus', 'then', 'so', 'also', 'surrounded', 'surrounding', 'ringed', 'encircled', 'overlooking', 'crowning', 'atop', 'but', 'while', 'when', 'because', 'once', 'after']);
const MODAL = new Set(['will', 'would', 'can', 'could', 'shall', 'should', 'must', 'may', 'might', 'always', 'then', 'also', 'is', 'are', 'be', 'being', 'keeps', 'just', 'only', 'to', 'and', 'still', 'forever', 'whenever']);
const IMPL = { flood: 'flood', freeze: 'tundra', burn: 'fire', ignite: 'fire', light: 'fire' };
const SPECIAL = {
  creator: 'creator', owner: 'creator', maker: 'creator', summoner: 'creator', builder: 'creator', conjurer: 'creator', founder: 'creator', master: 'creator',
  me: 'me', us: 'me', myself: 'me', travelers: 'any', travellers: 'any', intruders: 'any', enemies: 'any', invaders: 'any', strangers: 'any', anyone: 'any', everyone: 'any', players: 'any', people: 'any', adventurers: 'any', heroes: 'any', trespassers: 'any', visitors: 'any', foes: 'any',
};
const PART_FORMS = {}; for (const k of Object.keys(PARTS)) { PART_FORMS[k] = k; PART_FORMS[k + 's'] = k; }
const stripVS = (s) => s.replace(/️/g, '');
const EMO = Object.entries(EMOJI_WORD).map(([e, w]) => [stripVS(e), w]).sort((a, b) => b[0].length - a[0].length);

export function normalize(raw) {
  let s = stripVS(String(raw || '').normalize('NFC'));
  for (const [e, w] of EMO) if (s.includes(e)) s = s.split(e).join(` ${w} `);
  s = s.toLowerCase().replace(/[’'`´]/g, '').replace(/[^a-z0-9,;.!?\- ]/g, ' ').replace(/(\d)-(\d)/g, '$1 $2').replace(/-/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
function preamble(s) {
  let prev;
  do {
    prev = s;
    s = s.replace(/^(?:please|kindly|ok|okay|hey|now|then|so|well|um|uh|oh|and|but|just|go ahead and|ill|lets|let us|can you|could you|would you|will you|i wish|i want|i would like|id like|i d like)\s+(?:to\s+)?/, '');
    s = s.replace(/^(?:i|we)\s+(?:would |will |shall |wanna |gonna |am going to |am gonna |want to |wish to |need to |choose to |decide to |like to |love to |can |could |might |must |now |then |hereby |just )+/, '');
    s = s.replace(/^(?:i|we)\s+(?=[a-z])/, '');
  } while (s !== prev);
  s = s.replace(/^bring (.+?) into existence\b/, 'create $1').replace(/^bring (.+?) forth\b/, 'create $1').replace(/^bring (.+?) to life\b/, 'create $1');
  return s;
}

function phraseAt(t, j) {
  for (const ph of PHRASES) { const n = ph.split(' ').length; if (t.slice(j, j + n).join(' ') === ph) return { text: ph, len: n }; }
  return null;
}
function verbAt(t, j) {
  if (!t[j]) return null;
  for (const [ph, op, verb] of VERB_LIST) { const n = ph.split(' ').length; if (t.slice(j, j + n).join(' ') === ph) return { ph, op, verb, len: n }; }
  return null;
}
function purposeKind(w) {
  if (!w) return null;
  for (const c of [w, w.slice(0, -1), w.slice(0, -2), w.slice(0, -3), w.slice(0, -3) + 'e', w.slice(0, -4), w.slice(0, -2) + 'e']) if (c && c.length > 1 && PURPOSE[c]) return PURPOSE[c];
  return null;
}

const isNounish = (t, k) => { const w = t[k]; if (!w) return false; return !!nounEntry(w) || !!phraseAt(t, k) || !!MODS[w] || COLORS[w] != null || NUMS[w] !== undefined || GROUPS[w] !== undefined; };

/** Read one noun phrase: [determiner] [number|group] [adjectives…] NOUN */
function readNP(T, o = {}) {
  const t = T.toks; let j = T.i; const sub = { entry: null, word: null, mods: {}, qty: null, parts: {}, unk: null, special: null, part: null, player: null };
  let grp = null;
  while (j < t.length) {
    const w = t[j];
    if (w === ',' || w === ';') break;
    if (o.stopAtPrep !== false && STOP.has(w) && !(w === 'that' && isNounish(t, j + 1) && !sub.entry) && w !== 'of') { if (sub.entry || sub.unk || sub.mods.size || Object.keys(sub.mods).length) break; if (!['the'].includes(w)) break; }
    if (w === 'of') { if (grp || sub.qty) { j++; continue; } break; }
    if (['the', 'a', 'an', 'this', 'these', 'those', 'my', 'our', 'your', 'its', 'their', 'some', 'any', 'another', 'every', 'that'].includes(w)) { if (w === 'a' || w === 'an') sub.qty = sub.qty || 1; j++; continue; }
    if (/^\d+$/.test(w)) { sub.qty = Math.min(1000, parseInt(w, 10)); j++; continue; }
    if (NUMS[w] !== undefined && !nounEntry(w)) { sub.qty = NUMS[w]; j++; continue; }
    if (GROUPS[w] !== undefined && !sub.entry) { grp = GROUPS[w]; j++; continue; }
    if (o.players) { const pl = o.players.find((q) => q.n === w); if (pl) { sub.player = pl.id; sub.word = w; j++; break; } }
    if (SPECIAL[w] && !sub.entry) { sub.special = SPECIAL[w]; sub.word = w; j++; break; }
    if (PART_FORMS[w] && (o.preferPart || !nounEntry(w))) { sub.part = PARTS[PART_FORMS[w]]; j++; break; }
    const ph = phraseAt(t, j); if (ph) { sub.entry = nounEntry(ph.text); sub.word = ph.text; j += ph.len; break; }
    const nE = nounEntry(w), mE = MODS[w], col = COLORS[w];
    if (nE && !(mE && DUAL.has(w) && isNounish(t, j + 1))) { sub.entry = nE; sub.word = w; j++; break; }
    if (mE) { const [k, v] = mE; if (k === 'state') { sub.mods[v] = true; sub.mods.state = sub.mods.state || v; } else if (k === 'element' && sub.mods.element) { /* keep first */ } else sub.mods[k] = v; j++; continue; }
    if (col != null) { sub.mods.color = col; j++; continue; }
    if (['named', 'called'].includes(w)) { j++; continue; }
    if (!DET.has(w) && !MODAL.has(w) && !/(ing|ed)$/.test(w)) sub.unk = sub.unk || w;
    j++;
    if (sub.unk && !sub.entry && j < t.length && (STOP.has(t[j]) || t[j] === ',')) break;
  }
  if (grp && (sub.qty == null || sub.qty === 1)) sub.qty = grp;
  T.i = j; return sub;
}

function readPlace(T, place) {
  const t = T.toks; const prep = t[T.i++]; let sawKey = false;
  while (DET.has(t[T.i])) { if (['key', 'square', 'tile'].includes(t[T.i])) sawKey = true; T.i++; if (sawKey) break; }
  const w = t[T.i];
  if (w && /^[a-z]$/.test(w) && (sawKey || (w !== 'a' && w !== 'i'))) { place.key = w.toUpperCase(); T.i++; return; }
  if (DIRW[w]) { place.dir = DIRW[w]; T.i++; return; }
  if (['ahead', 'forward', 'onward', 'onwards', 'route', 'way'].includes(w)) { place.ahead = true; T.i++; if (t[T.i] === 'of') T.i++; return; }
  if (['here', 'there', 'nearby', 'close', 'myself'].includes(w)) { place.here = true; T.i++; return; }
  const ref = readNP(T); if (ref.entry || ref.unk) { place.ref = ref; place.rel = prep; }
}

function readPurpose(T) {
  const t = T.toks; if (REL.has(t[T.i]) || t[T.i] === 'so') T.i++;
  while (MODAL.has(t[T.i]) || t[T.i] === 'that' || t[T.i] === 'to') T.i++;
  const two = `${t[T.i]} ${t[T.i + 1]}`; let kind = PURPOSE[two.replace(' ', '-')] || null, verb = t[T.i];
  if (two === 'cut off') { kind = 'block'; T.i += 2; } else { kind = purposeKind(t[T.i]); T.i++; }
  if (!kind) return { kind: null, verb, obj: null, target: null, special: null };
  const out = { kind, verb, obj: null, target: null, special: null };
  let n = 0;
  while (T.i < t.length && n++ < 6) {
    const w = t[T.i];
    if (w === ',' || w === ';') { T.i++; continue; }
    if (w === 'and' || w === 'then') { if (verbAt(t, T.i + 1) || purposeKind(t[T.i + 1])) break; T.i++; continue; }
    if (['through', 'into', 'across', 'under', 'underneath', 'beneath', 'over', 'in', 'on', 'at', 'from', 'against', 'around', 'of', 'near', 'beside', 'toward', 'towards', 'to'].includes(w)) { T.i++; continue; }
    const sub = readNP(T); if (!sub.entry && !sub.unk && !sub.special) { T.i++; continue; }
    if (sub.special) { out.special = sub.special; continue; }
    const isObj = sub.entry && sub.entry.id === 'passage' && out.kind === 'carve';
    if (isObj && !out.obj) out.obj = sub; else if (!out.target) out.target = sub; else if (!out.obj) out.obj = sub;
  }
  return out;
}

/** The whole parse. `st`/`p` are optional — with them, player names and nearby things resolve. */
export function interpret(text, st, p) {
  const raw = String(text || '').trim().slice(0, 280);
  if (!raw) return { ok: false, error: 'Describe what you imagine — “summon a stone golem that guards the mountain pass”.' };
  const out = { ok: true, op: 'create', verb: null, text: raw, subjects: [], head: null, purpose: null, target: null, into: null, place: {}, name: null, catalyst: null, rest: '', notes: [] };
  let work = raw;
  // "named Grumbel" keeps its capitals
  const nm = work.match(/\b(?:named|called|dubbed)\s+(?:the\s+)?([A-Za-z][A-Za-z'’ -]{1,22}?)(?=\s+(?:that|which|who|and|to|with|at|on|in|from|so)\b|[,.;!?]|$)/i);
  if (nm) { out.name = nm[1].trim(); work = work.replace(nm[0], ' '); }
  const cat = work.match(/\b(?:using|powered by|fueled by|fuelled by|infused with|channeling|channelling)\s+(?:a |the |my |some )?(?:rare |glowing |pure )?(crystals?|mana|gold|wood|stone)\b/i);
  if (cat) { out.catalyst = /crystal|mana/i.test(cat[1]) ? 'mana' : cat[1].toLowerCase(); work = work.replace(cat[0], ' '); }
  let s = preamble(normalize(work));
  // only the first sentence acts; the rest is handed back politely
  const sent = s.split(/[.!?]+\s+/); if (sent.length > 1 && sent[0].length > 2) { s = sent[0]; out.rest = sent.slice(1).join('. ').trim(); }
  s = s.replace(/[.!?]+$/, '').replace(/,/g, ' , ').replace(/;/g, ' , ').replace(/\s+/g, ' ').trim();
  const toks = s.split(' ').filter(Boolean);
  if (!toks.length) return { ok: false, error: 'Describe what you imagine — “summon a stone golem that guards the mountain pass”.' };
  const T = { toks, i: 0 };
  const players = st ? Object.values(st.players || {}).map((q) => ({ id: q.id, n: normalize(q.name).split(' ')[0] })).filter((q) => q.n) : [];

  // 1. the verb
  while (toks[T.i] === 'to' || toks[T.i] === 'the') T.i++;
  let v = verbAt(toks, T.i);
  if (v) { T.i += v.len; out.op = v.op; out.verb = v.verb; out.verbWord = v.ph; }
  else if (!(isNounish(toks, T.i) || DIRW[toks[T.i]])) {
    const sg = suggest(toks[T.i]);
    return { ok: false, error: `I don't know the word “${toks[T.i]}” yet.${sg.length ? ` Did you mean ${sg.map((x) => `“${x}”`).join(' or ')}?` : ' Try “summon…”, “build…”, “create…”, “befriend…”, “collapse…”.'}` };
  }
  // verbs that carry their own noun: "flood the valley", "burn the forest"
  let impl = null;
  if (out.op === 'create' && IMPL[out.verbWord]) impl = FEAT[IMPL[out.verbWord]];
  // "make the river lava" is a transformation, "make a dragon" is a creation
  if (out.verbWord === 'make' && (toks[T.i] === 'the' || toks[T.i] === 'my')) {
    const save = T.i; const a = readNP({ toks, i: T.i }); const T2 = { toks, i: T.i }; readNP(T2); while (['into', 'to', 'be', 'a', 'an'].includes(toks[T2.i])) T2.i++;
    const b = readNP(T2); if (a.entry && b.entry && a.entry !== b.entry && !(b.entry.cat === 'feature' && b.entry.mode === 'strike')) { out.op = 'transform'; out.verb = 'transform'; T.i = save; }
  }

  // 2. the body
  if (out.op === 'engage' || out.op === 'destroy' || out.op === 'transform') {
    let n = 0;
    while (T.i < toks.length && n++ < 12) {
      const w = toks[T.i];
      if (w === ',' || w === ';') { T.i++; continue; }
      if (['with', 'to', 'at', 'on', 'about', 'for', 'from', 'the', 'of', 'in', 'upon', 'over', 'toward', 'towards', 'down', 'up', 'away', 'off', 'out', 'through'].includes(w) && !(out.op === 'transform' && ['into'].includes(w))) { T.i++; continue; }
      if (w === 'into') { T.i++; const b = readNP(T, { players }); out.into = b; continue; }
      if (w === 'and' || w === 'then') { if (verbAt(toks, T.i + 1)) { out.rest = toks.slice(T.i + 1).join(' '); break; } T.i++; continue; }
      if (REL.has(w)) break;
      const sub = readNP(T, { players });
      if (!sub.entry && !sub.unk && !sub.special && !sub.player && !sub.part) { T.i++; continue; }
      if (!out.target) out.target = sub; else if (out.op === 'transform' && !out.into) out.into = sub; else if (sub.special === 'creator' || out.target.special === 'creator') { if (!out.target.of) out.target.of = sub; }
    }
    // "turn the forest to desert", "make the river lava"
    if (out.op === 'transform' && !out.into) { const rest = toks.slice(T.i); void rest; }
    if (out.op === 'transform' && out.target && !out.into) return { ok: false, error: 'Turn it into what? e.g. “turn the river into lava”.' };
    out.head = null; return out;
  }

  // create: head noun phrase + components + place + purpose
  if (impl) out.subjects.push({ entry: impl, word: impl.id, mods: {}, qty: 1, parts: {}, rel: 'head' });
  let role = impl ? 'also' : 'head', n = 0;
  while (T.i < toks.length && n++ < 40) {
    const w = toks[T.i];
    if (w === ',' || w === ';') { T.i++; continue; }
    if (['attempt', 'attempting', 'try', 'trying', 'proceed', 'begin', 'hopefully', 'maybe', 'perhaps'].includes(w)) { T.i++; continue; }
    if (w === 'and' || w === 'plus' || w === 'then' || w === 'also') { if (out.subjects.length && verbAt(toks, T.i + 1) && !isNounish(toks, T.i + 1)) { out.rest = toks.slice(T.i + 1).join(' '); break; } T.i++; continue; }
    if (out.subjects.length && verbAt(toks, T.i) && !isNounish(toks, T.i) && !REL.has(w)) { out.rest = toks.slice(T.i).join(' '); break; }
    if (['route', 'journey', 'road'].includes(w)) { out.place.ahead = true; T.i++; continue; }
    if (REL.has(w) || (w === 'so' && toks[T.i + 1] === 'that') || (w === 'to' && purposeKind(toks[T.i + 1]))) { out.purpose = readPurpose(T); break; }
    if (w === 'surrounded' || w === 'ringed' || w === 'encircled') { T.i += toks[T.i + 1] === 'by' ? 2 : 1; role = 'surround'; continue; }
    if (w === 'surrounding') { T.i++; role = 'surround'; continue; }
    if (['overlooking', 'crowning', 'atop'].includes(w)) { T.i++; role = 'overlook'; continue; }
    if (w === 'on' && toks[T.i + 1] === 'top' && toks[T.i + 2] === 'of') { T.i += 3; role = 'overlook'; continue; }
    if (['with', 'having', 'featuring', 'including', 'containing'].includes(w)) { T.i++; role = 'with'; continue; }
    if (w === 'next' && toks[T.i + 1] === 'to') { toks.splice(T.i, 2, 'beside'); continue; }
    if (PREPS.has(w) && w !== 'of') { if (w === 'to' && !DIRW[toks[T.i + 1]] && !(DET.has(toks[T.i + 1]) && DIRW[toks[T.i + 2]]) && !/^[a-z]$/.test(toks[T.i + 1] || '') && !DET.has(toks[T.i + 1])) { T.i++; continue; } readPlace(T, out.place); continue; }
    if (w === 'of') { T.i++; continue; }
    const head = out.subjects[0];
    const sub = readNP(T, { preferPart: role === 'with' && head && head.entry && head.entry.cat !== 'feature' });
    if (sub.part && head) { head.parts[sub.part] = sub.qty != null && sub.part !== 'moat' ? sub.qty : 1; continue; }
    if (!sub.entry && !sub.unk) { T.i++; continue; }
    if (!sub.entry) { if (!out.subjects.length) out.unknown = sub.unk; continue; }
    if (sub.entry.cat === 'feature' && sub.entry.mode === 'strike' && !out.subjects.length) { /* fine */ }
    sub.rel = role; out.subjects.push(sub);
    if (role === 'head') role = 'also';
  }
  if (impl && out.subjects.length > 1 && !out.place.ref && !out.place.key) { const r = out.subjects.splice(1, 1)[0]; out.place.ref = r; out.place.rel = 'at'; }
  out.head = out.subjects[0] || null;
  if (!out.head) {
    const bad = out.unknown || (toks.find((w) => !DET.has(w) && !STOP.has(w) && !verbAt([w], 0)) || toks[0]);
    const sg = suggest(bad);
    return { ok: false, error: `I don't know “${bad}” yet.${sg.length ? ` Did you mean ${sg.map((x) => `“${x}”`).join(' or ')}?` : ' Try a creature (dragon, golem, wolf…), a building (castle, tower, bridge…) or a landscape (mountain range, forest, river…).'}` };
  }
  // modifiers written after the noun: "a dragon, ancient and angry"
  return out;
}

export const DIR_WORDS = DIRW;
