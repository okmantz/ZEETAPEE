// Zeetapee: The Last Key — procedural generation of creation SPECS.
// Pure JS, no DOM, no three.js, deterministic from a seed (so every player's browser builds the
// same dragon from the same few numbers). A "spec" is a small JSON recipe — body plan, palette,
// horns, wings, materials… — that js/synth3d.js turns into a 3D model. We never store meshes or
// images in the campaign, only the recipe. No generative AI, no image APIs, no credits.

import { ELEMENTS, SIZES, SIZE_ORDER, COLORS } from './lexicon.js';
import { rng } from './local.js';

export const hash32 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R1 = (n) => Math.round(n * 10) / 10;
export const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
const rgb = (n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const pack = (r, g, b) => (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255);
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return pack(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };
export const shade = (c, f) => { const x = rgb(c); return f >= 1 ? mix(c, 0xffffff, f - 1) : pack(x[0] * f, x[1] * f, x[2] * f); };

/** Three harmonious colours: [body, accent, glow]. Element sets the mood, a colour word bends it. */
export function palette(rand, element, color) {
  const base = (ELEMENTS[element] || { col: [0x6f7a8a, 0xb8c0d0, 0xe9cf88] }).col.slice();
  let [a, b, c] = base;
  if (color != null) { a = mix(a, color, 0.8); b = mix(b, color, 0.45); }
  const j = 0.88 + rand() * 0.24;                    // every dragon is a little different
  return [shade(a, j), shade(b, 0.92 + rand() * 0.16), c];
}

export const sizeStep = (id, d) => SIZE_ORDER[clamp(SIZE_ORDER.indexOf(id) + d, 0, SIZE_ORDER.length - 1)];
const EL_RANDOM = ['fire', 'ice', 'lightning', 'poison', 'shadow'];
const EL_RANDOM_ELEMENTAL = ['fire', 'ice', 'lightning', 'earth', 'water', 'air'];

const MATERIAL_OF_ELEMENT = { fire: 'obsidian', ice: 'ice', earth: 'stone', crystal: 'crystal', metal: 'iron', bone: 'bone', light: 'marble', shadow: 'obsidian', nature: 'wood', water: 'stone', lightning: 'iron', air: 'marble', poison: 'stone' };

/** The property sheet every creature gets — this is the "what is it, really?" the game plays with. */
export function creatureProps(arch, mods, qty, seed) {
  const rand = rng(seed ^ 0x51ed);
  let size = mods.size || 'medium';
  if (arch.sz >= 1.3 && !mods.size) size = 'large';
  if (mods.age === 'young') size = sizeStep(size, -1);
  const sm = SIZES[size].m;
  let element = mods.element || arch.el || null;
  if (element === '*') element = (arch.id === 'elemental' ? EL_RANDOM_ELEMENTAL : EL_RANDOM)[Math.floor(rand() * (arch.id === 'elemental' ? 6 : 5))];
  const pw = (mods.power || 1) * (mods.age === 'ancient' ? 1.25 : mods.age === 'young' ? 0.7 : 1) * (mods.emp ? 1.3 : 1);
  const n = clamp(qty || 1, 1, 30), grp = Math.pow(n, 0.85);
  let atk = arch.atk * Math.pow(sm, 0.85) * pw * grp;
  let hp = arch.hp * sm * pw * grp;
  atk = clamp(Math.round(atk), 1, 160); hp = clamp(Math.round(hp), 4, 900);
  const mob = mods.fly ? 'fly' : arch.mob;
  const abilities = [...arch.ab];
  if (element) abilities.push({ fire: 'Burns what it touches', ice: 'Freezes the ground', lightning: 'Chain lightning', poison: 'Poisonous touch', earth: 'Stone hide', crystal: 'Reflective hide', shadow: 'Strikes from darkness', light: 'Radiant aura', water: 'Tidal surge', nature: 'Regrows', metal: 'Iron hide', bone: 'Feels no pain', air: 'Rides the wind' }[element]);
  if (mods.armor) abilities.push('Armoured');
  if (mods.age === 'ancient') abilities.push('Ancient cunning');
  if (n > 1) abilities.push(`Group of ${n}`);
  const weak = [...arch.weak.filter((w) => w !== 'Its opposing element')];
  if (element) { const beatenBy = Object.entries(ELEMENTS).filter(([, v]) => v.beats.includes(element)).map(([k]) => ELEMENTS[k].n); if (beatenBy.length) weak.push(`${beatenBy.slice(0, 2).join(' or ')}`); }
  return {
    size, sizeN: SIZES[size].n, element, elementN: element ? ELEMENTS[element].n : 'None', mob, mobN: { ground: 'Walks', fly: 'Flies', swim: 'Swims' }[mob],
    int: arch.int, intN: { none: 'Mindless', low: 'Low', mid: 'Moderate', high: 'High' }[arch.int], atk, hp, kind: arch.kind, will: R1(arch.will + (mods.age === 'ancient' ? 0.1 : 0)),
    abilities: [...new Set(abilities.filter(Boolean))], weaknesses: [...new Set(weak.filter(Boolean))], den: arch.den, n,
  };
}

export function creatureSpec(arch, mods, props, seed, parts = {}) {
  const rand = rng(seed ^ 0xc0ffee);
  const color = mods.color != null ? mods.color : null;
  const pal = palette(rand, props.element, color);
  const plan = arch.plan;
  const defWings = { dragon: 2, bird: 2, griffin: 2, demon: 2, angel: 2, phoenix: 2 }[plan] || 0;
  let wings = parts.wings != null ? parts.wings : mods.wings != null ? mods.wings : arch.wings != null ? arch.wings : (props.mob === 'fly' && !defWings && plan !== 'spirit' ? 2 : defWings);
  if (mods.wings === 0 || parts.wings === 0) wings = 0;
  const mat = arch.kind === 'construct' ? (props.element === 'metal' ? 'metal' : props.element === 'crystal' ? 'crystal' : props.element === 'ice' ? 'ice' : 'stone')
    : arch.kind === 'undead' ? (plan === 'spirit' ? 'spirit' : 'bone') : plan === 'blob' ? 'slime' : plan === 'tree' ? 'wood' : plan === 'spirit' ? 'spirit'
    : ['dragon', 'serpent', 'hydra'].includes(plan) ? 'scale' : ['bird', 'griffin'].includes(plan) ? 'feather' : plan === 'spider' ? 'chitin' : plan === 'quad' ? 'fur' : 'skin';
  const glow = ['fire', 'lightning', 'light', 'crystal', 'shadow'].includes(props.element) ? 0.7 : 0.15;
  return {
    v: 1, k: 'c', plan, s: R1(SIZES[props.size].m * (arch.sz > 1 && !mods.size ? arch.sz : 1)), c: pal, mat, wings: clamp(wings, 0, 6),
    horns: clamp(parts.horns != null ? parts.horns : arch.horns != null ? arch.horns : plan === 'dragon' ? 2 + Math.floor(rand() * 3) * 2 : plan === 'demon' ? 2 : plan === 'hydra' ? 0 : plan === 'quad' && arch.id === 'unicorn' ? 1 : plan === 'biped' && arch.id === 'giant' ? 0 : 0, 0, 8),
    heads: clamp(parts.heads != null ? parts.heads : plan === 'hydra' ? (arch.id === 'kraken' ? 8 : 3 + Math.floor(rand() * 3)) : 1, 1, 9),
    legs: parts.legs != null ? parts.legs : plan === 'spider' ? 8 : plan === 'quad' || plan === 'griffin' ? 4 : plan === 'dragon' ? 4 : 2,
    tail: ['dragon', 'quad', 'serpent', 'griffin', 'hydra'].includes(plan) ? 1 : 0,
    spikes: clamp(parts.spikes != null ? parts.spikes : (['ice', 'earth', 'crystal', 'bone', 'metal'].includes(props.element) ? 1 : 0) + (plan === 'dragon' ? 1 : 0), 0, 3),
    glow: R1(glow + (mods.emp ? 0.3 : 0)), eye: props.element === 'fire' ? 0xffd23f : props.element === 'poison' ? 0xa6e22e : props.element === 'lightning' ? 0xbfe6ff : 0xff3b3b,
    n: Math.min(props.n, 6), armor: mods.armor ? 1 : 0, ruin: 0, seed,
  };
}

const MAT_PAL = {
  stone: [0xc4c7d4, 0x8a3a30, 0xffd23f], wood: [0x9a6a3a, 0x6b3a2a, 0xe0b04a], brick: [0xb8654a, 0x5a3a2a, 0xffd23f], ice: [0xcfeaff, 0x8cc8e8, 0xffffff], crystal: [0x9fd8ff, 0xbfa8ff, 0xffffff],
  bone: [0xe8dfc8, 0xb8b098, 0x7fffd4], obsidian: [0x3a3550, 0x2a2540, 0xff6a3a], gold: [0xe8c45a, 0xb8902a, 0xffffff], iron: [0x8a93a5, 0x5a6070, 0xffd23f], marble: [0xf0ece0, 0xc8d4e8, 0xffd23f],
};
export function structureSpec(def, mods, seed, parts = {}) {
  const rand = rng(seed ^ 0xbadc0de);
  let material = mods.material || (mods.element && MATERIAL_OF_ELEMENT[mods.element]) || (def.plan === 'house' || def.plan === 'bridge' ? 'wood' : def.plan === 'dungeon' ? 'stone' : 'stone');
  if (material === 'stone' && ['village'].includes(def.plan)) material = 'wood';
  const pal = (MAT_PAL[material] || MAT_PAL.stone).slice();
  if (mods.color != null) { pal[1] = mix(pal[1], mods.color, 0.8); pal[2] = mods.color; if (['wood', 'brick'].includes(material) === false) pal[0] = mix(pal[0], mods.color, 0.25); }
  const sm = SIZES[mods.size || 'medium'].m;
  return {
    v: 1, k: 's', plan: def.plan, s: R1(clamp(sm, 0.5, 2.2)), c: pal.map((c, i) => shade(c, i === 0 ? 0.94 + rand() * 0.12 : 1)), mat: material,
    towers: clamp(parts.towers != null ? parts.towers : def.plan === 'castle' ? 4 : def.plan === 'temple' ? 2 : def.plan === 'village' ? 5 : 0, 0, 8),
    tiers: clamp((def.plan === 'castle' ? 2 : def.plan === 'tower' ? 3 : 1) + (sm >= 1.8 ? 1 : 0) - (sm <= 0.7 ? 1 : 0), 1, 5),
    w: R1(0.85 + rand() * 0.3), moat: parts.moat ? 1 : 0, ruin: mods.ruin ? 0.7 : 0, glow: R1(mods.magic || mods.emp ? 0.8 : mods.cursed ? 0.5 : 0.05), flag: 1, seed,
  };
}

export function featureSpec(def, mods, seed) {
  const rand = rng(seed ^ 0xfeed);
  const el = mods.element || (def.id === 'lava' || def.id === 'fire' ? 'fire' : def.id === 'storm' ? 'lightning' : def.id === 'disease' ? 'poison' : def.id === 'curse' ? 'shadow' : def.id === 'cure' ? 'light' : def.id === 'barrier' ? 'crystal' : def.id === 'portal' ? 'shadow' : null);
  const pal = palette(rand, el, mods.color != null ? mods.color : null);
  return { v: 1, k: 'f', plan: def.id, s: R1(SIZES[mods.size || 'medium'].m), c: pal, n: Math.round(3 + rand() * 3 + (SIZES[mods.size || 'medium'].m - 1) * 3), liq: def.liq || null, magic: mods.magic ? 1 : 0, seed };
}

/* ---------------------------------------------------------------- */
/*  Names                                                             */
/* ---------------------------------------------------------------- */
const title = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
export function nameFor({ word, def, mods, userName, qty, explicitEl }) {
  if (userName) return title(userName).slice(0, 28);
  const parts = [];
  if (mods.age === 'ancient') parts.push('Ancient'); else if (mods.age === 'young') parts.push('Young');
  if (mods.ruin) parts.push('Ruined'); else if (mods.cursed) parts.push('Cursed'); else if (mods.magic) parts.push('Enchanted');
  if (mods.size === 'enormous') parts.push('Colossal'); else if (mods.size === 'huge') parts.push('Great'); else if (mods.size === 'tiny') parts.push('Tiny'); else if (mods.size === 'small') parts.push('Little');
  if (explicitEl && mods.element) parts.push(ELEMENTS[mods.element].n); else if (mods.material && def.cat === 'structure') parts.push(title(mods.material));
  let base = def.id === 'range' ? 'Mountain Range' : title(def.cat === 'creature' && def.words.length > 1 && !def.words.includes(word) ? def.id : (def.words.includes(word) ? word : def.id));
  if (qty > 1 && def.cat === 'creature') base = qty >= 8 ? `${title(def.id)} Horde` : `${title(def.id)} Pack`;
  return [...new Set([...parts, base])].join(' ').slice(0, 28);
}
