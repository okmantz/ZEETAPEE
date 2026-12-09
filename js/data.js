// Zeetapee: The Last Key — static game data (shared by engine, UI and 3D world)

export const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export const KEYS = ROWS.join('').split('');
export const POS = {};
ROWS.forEach((row, r) => [...row].forEach((ch, c) => { POS[ch] = { r, c }; }));
export const START = 'Z';
export const GOAL = 'P';

export const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
export const DIR_EMOJI = { up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️' };

export function keyAt(r, c) { const row = ROWS[r]; return (row && row[c]) || null; }
export function step(k, dir) { const p = POS[k], d = DIRS[dir]; return keyAt(p.r + d[0], p.c + d[1]); }
export function neighbors(k) {
  const out = {};
  for (const dir of Object.keys(DIRS)) { const n = step(k, dir); if (n) out[dir] = n; }
  return out;
}
export function dist(a, b) { return Math.abs(POS[a].r - POS[b].r) + Math.abs(POS[a].c - POS[b].c); }
export function dirBetween(a, b) {
  for (const [d, n] of Object.entries(neighbors(a))) if (n === b) return d;
  return null;
}

export const RES = {
  gold: { e: '🪙', n: 'Gold' },
  wood: { e: '🪵', n: 'Wood' },
  stone: { e: '🪨', n: 'Stone' },
  mana: { e: '✨', n: 'Mana' },
};

export const TERRAIN = {
  meadow: { n: 'Meadow', e: '🌾', cost: 1, def: 0, yield: { gold: 3 }, color: 0x7fc45a },
  forest: { n: 'Forest', e: '🌲', cost: 2, def: 0.08, yield: { wood: 4 }, color: 0x3f8f4a },
  mountain: { n: 'Mountain', e: '⛰️', cost: 3, def: 0.15, yield: { stone: 4 }, color: 0x9a9aa8 },
  swamp: { n: 'Swamp', e: '🪷', cost: 2, def: 0.05, yield: { mana: 3 }, color: 0x6a7f52 },
  desert: { n: 'Desert', e: '🏜️', cost: 2, def: 0, yield: { gold: 2, mana: 1 }, color: 0xe0c27a },
  water: { n: 'Water', e: '🌊', cost: 99, def: 0, yield: { mana: 2 }, color: 0x3a8fd8 },
};

export const STRUCTS = {
  castle:   { n: 'Castle',     e: '🏰', cost: { gold: 50, stone: 40, wood: 20 }, hp: 220, def: 0.5,  inc: { gold: 2 }, max: 1, d: 'Strong defense, a little gold. Capturing it takes the land.' },
  tower:    { n: 'Watchtower', e: '🗼', cost: { stone: 25, wood: 10 },           hp: 90,  def: 0.25, d: 'Raises defense for you and allies here.' },
  wall:     { n: 'Wall',       e: '🧱', cost: { stone: 15 },                      hp: 70,  def: 0.15, d: 'Cheap defense.' },
  farm:     { n: 'Farm',       e: '🚜', cost: { wood: 10, gold: 5 },              hp: 40,  inc: { gold: 4 }, on: ['meadow', 'desert'], d: '+4 🪙 per hour.' },
  sawmill:  { n: 'Sawmill',    e: '🪓', cost: { wood: 5, gold: 10 },              hp: 40,  inc: { wood: 4 }, on: ['forest'], d: '+4 🪵 per hour.' },
  mine:     { n: 'Mine',       e: '⚒️', cost: { wood: 15, gold: 10 },             hp: 50,  inc: { stone: 4 }, on: ['mountain'], d: '+4 🪨 per hour.' },
  shrine:   { n: 'Shrine',     e: '🛕', cost: { stone: 20, gold: 10 },            hp: 60,  inc: { mana: 3 }, d: '+3 ✨ per hour.' },
  market:   { n: 'Market',     e: '🏪', cost: { wood: 20, stone: 10 },            hp: 50,  inc: { gold: 3 }, d: '+3 🪙 per hour.' },
  barracks: { n: 'Barracks',   e: '⛺', cost: { wood: 25, stone: 15, gold: 10 },  hp: 80,  disc: 0.25, d: 'Troops trained here cost 25% less.' },
  bridge:   { n: 'Bridge',     e: '🌉', cost: { wood: 30 },                       hp: 50,  on: ['water'], bridge: true, d: 'Lets anyone walk across water.' },
  portal:   { n: 'Portal',     e: '🚪', cost: { stone: 30, mana: 30 },            hp: 60,  portal: true, max: 1, d: 'Link two portals to travel between them for 1 AP.' },
  roost:    { n: 'Dragon Roost', e: '🪺', cost: { stone: 30, gold: 20, mana: 10 }, hp: 90, on: ['mountain'], summonDisc: 0.3, d: 'Summons cost 30% less here.' },
};

export const UNITS = {
  hero:    { n: 'Hero',    e: '🦸', atk: 6,  hp: 30, cost: null },
  soldier: { n: 'Soldier', e: '🛡️', atk: 4,  hp: 10, cost: { gold: 10 } },
  archer:  { n: 'Archer',  e: '🏹', atk: 6,  hp: 6,  cost: { gold: 12, wood: 4 } },
  knight:  { n: 'Knight',  e: '🐎', atk: 8,  hp: 16, cost: { gold: 25, stone: 5 } },
  mage:    { n: 'Mage',    e: '🧙', atk: 10, hp: 8,  cost: { gold: 20, mana: 10 } },
};
export const TRAINABLE = ['soldier', 'archer', 'knight', 'mage'];

export const CREATURES = {
  dragon:  { n: 'Dragon',  e: '🐉', atk: 45, hp: 140, fly: true, cost: { mana: 60, gold: 40 } },
  giant:   { n: 'Giant',   e: '👹', atk: 30, hp: 200, cost: { mana: 50, stone: 30 } },
  phoenix: { n: 'Phoenix', e: '🔥', atk: 30, hp: 80,  fly: true, cost: { mana: 50, gold: 20 } },
  wolf:    { n: 'Wolf Pack', e: '🐺', atk: 14, hp: 40, cost: { mana: 15, gold: 25 } },
  treant:  { n: 'Treant',  e: '🌳', atk: 20, hp: 150, cost: { mana: 40, wood: 30 } },
  troll:   { n: 'Troll',   e: '🧌', atk: 18, hp: 120, cost: { mana: 35, gold: 25 } },
};
export const SUMMONABLE = ['dragon', 'giant', 'phoenix', 'wolf', 'treant', 'troll'];

export const SPELLS = {
  flood:    { n: 'Flood',          e: '🌊', to: 'water',    cost: { mana: 25 }, d: 'Drown the land. Blocks the path unless bridged or flown.' },
  mountain: { n: 'Raise Mountain', e: '⛰️', to: 'mountain', cost: { mana: 25 }, d: 'Heave a mountain from the earth.' },
  forest:   { n: 'Grow Forest',    e: '🌲', to: 'forest',   cost: { mana: 15 }, d: 'Wake an ancient forest.' },
  meadow:   { n: 'Bless Meadow',   e: '🌾', to: 'meadow',   cost: { mana: 15 }, d: 'Flatten and green the land.' },
  desert:   { n: 'Scorch Desert',  e: '🏜️', to: 'desert',   cost: { mana: 20 }, d: 'Bake the land to sand.' },
  swamp:    { n: 'Sink Swamp',     e: '🪷', to: 'swamp',    cost: { mana: 20 }, d: 'Turn the land to bog.' },
};

export const PLAYER_COLORS = ['#ff5d73', '#4cc9f0', '#ffd23f', '#7bd88f', '#b388ff', '#ff9f43', '#f783ac', '#9be7ff'];
export const PLAYER_EMOJI = ['🦊', '🐻', '🦉', '🐸', '🦄', '🐙', '🦁', '🐺'];

export const CONF = {
  QUICK_MS: 6 * 60 * 1000,   // 1 AP / 6 min in Quick mode (10 / hour)
  SAGA_MS: 20 * 1000,        // 1 AP / 20 s while a Saga session is active
  SAGA_WINDOW: 15 * 60 * 1000, // session stays "active" 15 min after your last action
  QUICK_CAP: 15,
  SAGA_CAP: 120,
  START_AP: 15,
  SLOTS: 4,
};

export const CORONATIONS = [
  { ms: 0, label: 'Classic — instant win on arrival' },
  { ms: 10 * 60 * 1000, label: '10 minutes (quick games)' },
  { ms: 60 * 60 * 1000, label: '1 hour' },
  { ms: 24 * 60 * 60 * 1000, label: '1 day (long campaigns)' },
];

export const AP_COST = {
  gather: 1, build: 3, spell: 2, train: 1, summon: 3, attack: 2, ambush: 1,
  forge: 4, decree: 1, blink: 3, portal: 1, upgrade: 2,
};
