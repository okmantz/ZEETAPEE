// Zeetapee: The Last Key — the "inside of a territory" generator (Layer 2).
// Pure JS, no DOM, no three.js. The engine uses it to validate what exists where;
// the 3D explorer uses it to build the terrain. Same campaign seed + same key = same land,
// so nothing bulky is stored: only what players CHANGE is saved in the campaign state.

import { hashStr } from './data.js';

export const HALF = 22;              // the territory spans -22 … +22 on x and z
export const WALK = HALF - 1.4;      // heroes can walk inside this square
export const WATER_Y = -0.45;        // anything lower than this is water
export const PLOTS = [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]];
export const GATES = { up: [0, -(HALF - 2)], down: [0, HALF - 2], left: [-(HALF - 2), 0], right: [HALF - 2, 0] };
// Where you appear after walking in the given direction (e.g. moving "up" you arrive at the south edge)
export const ENTRY = { up: [0, HALF - 3.2], down: [0, -(HALF - 3.2)], left: [HALF - 3.2, 0], right: [-(HALF - 3.2), 0] };

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function vnoise(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a, b) => { let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + seed) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const sx = xf * xf * (3 - 2 * xf), sz = zf * zf * (3 - 2 * zf);
  const a = h(xi, zi), b = h(xi + 1, zi), c = h(xi, zi + 1), d = h(xi + 1, zi + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const AMP = { meadow: 1.0, forest: 1.5, mountain: 3.4, swamp: 0.5, desert: 1.7, tundra: 1.4, water: 0.3 };
const NODE_SPEC = {
  meadow:   [['crop', 'gold', 4, 7], ['tree', 'wood', 3, 3]],
  forest:   [['tree', 'wood', 5, 9], ['crop', 'gold', 3, 2]],
  mountain: [['ore', 'stone', 5, 7], ['crystal', 'mana', 4, 2]],
  swamp:    [['shroom', 'mana', 4, 6], ['log', 'wood', 3, 3]],
  desert:   [['seam', 'gold', 5, 5], ['ore', 'stone', 4, 2]],
  tundra:   [['ice', 'mana', 3, 4], ['ore', 'stone', 4, 4], ['tree', 'wood', 4, 2]],
  water:    [['pearl', 'mana', 5, 5]],
};
const POI_SIZE = { village: 4.4, camp: 3.2, cave: 2.6, ruin: 2.4, stronghold: 5.2, pass: 1.8 };

const cache = new Map();
export function genLocal(st, key) {
  const r = st.regions[key]; const passes = (st.passes || []).map((p, i) => ({ ...p, i })).filter((p) => p.a === key || p.b === key);
  const sig = `${st.seed}|${key}|${r.t}|${(r.po || []).map((p) => p.id).join(',')}|${passes.map((p) => p.i).join(',')}|${r.tr ? 'T' : ''}`;
  const hit = cache.get(sig); if (hit) return hit;
  const L = build(st, key, r, passes);
  if (cache.size > 40) cache.clear();
  cache.set(sig, L); return L;
}

function build(st, key, r, passes) {
  const t = r.t, seed = hashStr(`${st.seed}|${key}|${t}`) | 0, R = rng(seed ^ 0x9e3779b9);
  const amp = AMP[t] || 1;
  const river = (t === 'water' || t === 'mountain' || t === 'desert') ? null : (R() < 0.7 ? { rv: R() < 0.5 ? 0 : 1, off: (R() < 0.5 ? -1 : 1) * (12.5 + R() * 3), a: 1.2 + R() * 1.4, f: 0.14 + R() * 0.08, ph: R() * 6.28, w: 1.9, fords: [(R() - 0.5) * 4, (R() < 0.5 ? -1 : 1) * (9 + R() * 6)] } : null);
  const riverDist = (x, z) => { if (!river) return 99; const u = river.rv ? z : x, v = river.rv ? x : z; return Math.abs(v - (river.off + river.a * Math.sin(u * river.f + river.ph))); };
  const isFord = (x, z) => { if (!river) return false; const u = river.rv ? z : x; return river.fords.some((f) => Math.abs(u - f) < 2.1); };

  function H(x, z) {
    const n = vnoise(seed, x * 0.09, z * 0.09) * 0.62 + vnoise(seed + 7, x * 0.2, z * 0.2) * 0.28 + vnoise(seed + 13, x * 0.5, z * 0.5) * 0.1;
    let h = (n - 0.5) * 2 * amp;
    if (t === 'mountain') h += 2.2 * Math.pow(1 - Math.abs(2 * vnoise(seed + 3, x * 0.11, z * 0.11) - 1), 2);
    if (t === 'desert') h += Math.sin(x * 0.55 + z * 0.28) * 0.35;
    if (t === 'tundra') h += Math.sin(x * 0.9) * Math.cos(z * 0.9) * 0.12;
    const rad = Math.hypot(x, z);
    h *= sstep(5.2, 11, rad);                       // flat ground in the middle for building
    if (t === 'water') {
      const gx = Math.min(Math.abs(x), Math.abs(z));  // island in the middle + a causeway to each gate
      const walk = rad < 9 ? 1 : (gx < 1.5 ? 1 : 0);
      const land = Math.max(sstep(11, 8, rad), gx < 2.2 ? sstep(2.2, 1.0, gx) : 0);
      h = h * 0.3 * walk + (-1.2 + 1.45 * land);
    }
    if (river) {
      const d = riverDist(x, z); const ford = isFord(x, z);
      const carve = sstep(river.w + 1.5, river.w - 0.4, d);
      if (carve > 0) h = h + (( ford ? -0.1 : -1.25) - h) * carve * (ford ? 0.6 : 1);
    }
    const e = Math.max(Math.abs(x), Math.abs(z)) - (HALF - 2.4);   // rim that boxes the territory in …
    if (e > 0) { const g = Math.min(Math.abs(x), Math.abs(z)); h += (e * e * 0.55 + e * 1.1) * (1 - 0.9 * (1 - sstep(1.5, 4.5, g))); } // … except at the four gates
    return h;
  }
  const water = (x, z) => H(x, z) < WATER_Y;

  const taken = [[0, 0, 0.1]];
  PLOTS.forEach(([x, z]) => taken.push([x, z, 1.7]));
  Object.values(GATES).forEach(([x, z]) => taken.push([x, z, 3.2]));
  const free = (x, z, rr) => !taken.some(([a, b, c]) => Math.hypot(a - x, b - z) < rr + c) && !water(x, z) && Math.max(Math.abs(x), Math.abs(z)) < HALF - 3;
  const corridor = (x, z) => (Math.abs(x) < 1.8 || Math.abs(z) < 1.8);

  // places of interest (from the campaign state)
  const pois = []; const angs = [];
  const want = [...(r.po || []).map((po) => ({ po, id: po.id, k: po.k })), ...passes.map((p) => ({ pass: p, id: 'pass' + p.i, k: 'pass' }))];
  for (const w of want) {
    const size = POI_SIZE[w.k] || 2.5; let placed = null;
    for (let a = 0; a < 80 && !placed; a++) {
      let ang = R() * 6.2832, rad = (w.k === 'village' ? 12 : w.k === 'stronghold' ? 13.5 : w.k === 'pass' ? 16.5 : w.k === 'cave' ? 15 : 13) + R() * 2.5;
      if (w.k === 'stronghold') { ang = -1.5708 + (R() - 0.5) * 0.9; }
      const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
      if (a < 60 && angs.some((q) => Math.abs(Math.atan2(Math.sin(ang - q), Math.cos(ang - q))) < 0.7)) continue;
      if (free(x, z, size) && !corridor(x, z)) { placed = { x, z, ang }; }
    }
    if (!placed) { const ang = R() * 6.2832; placed = { x: Math.cos(ang) * 14, z: Math.sin(ang) * 14, ang }; }
    angs.push(placed.ang); taken.push([placed.x, placed.z, size]);
    pois.push({ id: w.id, k: w.k, x: placed.x, z: placed.z, size, po: w.po || null, pass: w.pass || null, y: H(placed.x, placed.z) });
  }

  // harvestable nodes
  const nodes = []; let ni = 0;
  for (const [kind, res, amount, count] of (NODE_SPEC[t] || [])) {
    for (let i = 0; i < count; i++) {
      for (let a = 0; a < 60; a++) {
        const ang = R() * 6.2832, rad = 8 + R() * 11.5; const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
        if (t === 'water') { const x2 = Math.cos(ang) * (4 + R() * 4.5), z2 = Math.sin(ang) * (4 + R() * 4.5); if (!free(x2, z2, 0.8) || H(x2, z2) < WATER_Y + 0.15) continue; nodes.push({ id: 'n' + (ni++), k: kind, res, n: amount, x: x2, z: z2, r: 0.7, y: H(x2, z2) }); taken.push([x2, z2, 0.8]); break; }
        if (!free(x, z, 0.9) || corridor(x, z)) continue;
        nodes.push({ id: 'n' + (ni++), k: kind, res, n: amount, x, z, r: 0.7, y: H(x, z) }); taken.push([x, z, 0.9]); break;
      }
    }
  }
  if (r.tr) { const hh = hashStr(`${st.seed}|tr|${key}`); nodes.push({ id: 'tr', k: 'treasure', res: r.tr.res, n: r.tr.n, x: ((hh % 100) / 100 - 0.5) * 10, z: -7 - ((hh >>> 8) % 40) / 10, r: 0.8, y: 0 }); }

  const obstacles = [...nodes.map((n) => [n.x, n.z, n.r * 0.85]), ...pois.map((p) => [p.x, p.z, p.size * 0.55])];
  return { key, t, seed, river, H, water, nodes, pois, plots: PLOTS, gates: GATES, obstacles, waterY: WATER_Y, free };
}

/** Where should a hero stand when entering this territory from the given movement direction? */
export function entryPoint(dir) { return (ENTRY[dir] || [0, 6.5]).slice(); }
export const near = (a, b, r) => !!a && Math.hypot(a[0] - b.x, a[1] - b.z) <= r;
