// Zeetapee: The Last Key — static game data (shared by engine, UI and 3D worlds).
// Tune the whole game from here: costs, stats, terrains, races, spells, rates (CONF).

export const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export const KEYS = ROWS.join('').split('');
export const POS = {};
ROWS.forEach((row, r) => [...row].forEach((ch, c) => { POS[ch] = { r, c }; }));
export const START = 'Z';
export const GOAL = 'P';

export const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
export const DIR_EMOJI = { up: '⬆️', down: '⬇️', left: '⬅️', right: '➡️' };
export const DIR_WORD = { up: 'North', down: 'South', left: 'West', right: 'East' };
export const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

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
  meadow:   { n: 'Meadow',   e: '🌾', cost: 1,  def: 0,    yield: { gold: 3 },           color: 0x7fc45a },
  forest:   { n: 'Forest',   e: '🌲', cost: 2,  def: 0.08, yield: { wood: 4 },           color: 0x3f8f4a },
  mountain: { n: 'Mountain', e: '⛰️', cost: 3,  def: 0.15, yield: { stone: 4 },          color: 0x9a9aa8 },
  swamp:    { n: 'Swamp',    e: '🪷', cost: 2,  def: 0.05, yield: { mana: 3 },           color: 0x6a7f52 },
  desert:   { n: 'Desert',   e: '🏜️', cost: 2,  def: 0,    yield: { gold: 2, mana: 1 },  color: 0xe0c27a },
  tundra:   { n: 'Tundra',   e: '❄️', cost: 2,  def: 0.1,  yield: { stone: 2, mana: 2 }, color: 0xdbe7f3 },
  water:    { n: 'Water',    e: '🌊', cost: 99, def: 0,    yield: { mana: 2 },           color: 0x3a8fd8 },
};

export const STRUCTS = {
  castle:   { n: 'Castle',     e: '🏰', cost: { gold: 50, stone: 40, wood: 20 }, hp: 220, def: 0.5,  inc: { gold: 2 }, max: 1, d: 'Strong defense, a little gold. Capturing it takes the land.' },
  banner:   { n: 'Claim Banner', e: '🚩', cost: { gold: 20 },                    hp: 60,  def: 0.05, max: 1, ap: 2, d: 'Claim this land as yours. Rivals must tear it down to build here.' },
  tower:    { n: 'Watchtower', e: '🗼', cost: { stone: 25, wood: 10 },           hp: 90,  def: 0.25, d: 'Raises defense for you and allies here.' },
  wall:     { n: 'Wall',       e: '🧱', cost: { stone: 15 },                      hp: 70,  def: 0.15, d: 'Cheap defense.' },
  farm:     { n: 'Farm',       e: '🚜', cost: { wood: 10, gold: 5 },              hp: 40,  inc: { gold: 4 }, on: ['meadow', 'desert'], d: '+4 🪙 per hour.' },
  sawmill:  { n: 'Sawmill',    e: '🪓', cost: { wood: 5, gold: 10 },              hp: 40,  inc: { wood: 4 }, on: ['forest'], d: '+4 🪵 per hour.' },
  mine:     { n: 'Mine',       e: '⚒️', cost: { wood: 15, gold: 10 },             hp: 50,  inc: { stone: 4 }, on: ['mountain', 'tundra'], d: '+4 🪨 per hour.' },
  shrine:   { n: 'Shrine',     e: '🛕', cost: { stone: 20, gold: 10 },            hp: 60,  inc: { mana: 3 }, d: '+3 ✨ per hour.' },
  market:   { n: 'Market',     e: '🏪', cost: { wood: 20, stone: 10 },            hp: 50,  inc: { gold: 3 }, d: '+3 🪙 per hour. Better trade rates nearby.' },
  barracks: { n: 'Barracks',   e: '⛺', cost: { wood: 25, stone: 15, gold: 10 },  hp: 80,  disc: 0.25, d: 'Troops trained here cost 25% less.' },
  bridge:   { n: 'Bridge',     e: '🌉', cost: { wood: 30 },                       hp: 50,  on: ['water'], bridge: true, d: 'Lets anyone walk across water.' },
  portal:   { n: 'Portal',     e: '🚪', cost: { stone: 30, mana: 30 },            hp: 60,  portal: true, max: 1, d: 'Link two portals to travel between them for 1 energy.' },
  roost:    { n: 'Dragon Roost', e: '🪺', cost: { stone: 30, gold: 20, mana: 10 }, hp: 90, on: ['mountain', 'tundra'], summonDisc: 0.3, d: 'Summons cost 30% less here.' },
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
  frost:    { n: 'Call Winter',    e: '❄️', to: 'tundra',   cost: { mana: 20 }, d: 'Freeze the land into tundra.' },
};

/* ---------------------------------------------------------------- */
/*  RACES — each hero race changes the numbers the engine uses.       */
/*  m = modifiers. atk/hp are +% (0.2 = +20%). move deltas are        */
/*  added to the step cost (never below 1). build/spell/summon are    */
/*  cost multipliers. Everything is optional.                         */
/* ---------------------------------------------------------------- */
export const RACES = {
  elf: {
    n: 'Elf', e: '🧝', img: 'heroes/elf.webp', color: '#7bd88f', short: 'Graceful, wise, and connected to magic.',
    d: 'Graceful, magical, exceptional archers. Long lifespans and strong connections to nature.',
    role: 'Archer · Nature scout',
    perks: ['🏹 Archers hit 30% harder', '🌲 Forests cost 1 less to cross', '🔍 Keen eyes: +25% to find secrets', '🪵 +25% wood harvested'],
    m: { atk: { archer: 0.3 }, move: { forest: -1 }, discover: 0.25, gather: { wood: 0.25 } },
    start: { res: { wood: 10, mana: 10 }, army: { archer: 2 } },
  },
  human: {
    n: 'Human', e: '🧑', img: 'heroes/human.webp', color: '#6fa8ff', short: 'Adaptable, resilient, and ambitious.',
    d: 'Adaptable warriors, diplomats, builders, and explorers.',
    role: 'Builder · Diplomat',
    perks: ['🏗️ Buildings cost 10% less', '🪙 +10% of everything you gather', '🤝 Best trade rates', '⚔️ +5% army strength'],
    m: { build: 0.9, gatherAll: 0.1, trade: 0.15, atkAll: 0.05 },
    start: { res: { gold: 20 }, army: { soldier: 1 } },
  },
  dwarf: {
    n: 'Dwarf', e: '🧔', img: 'heroes/dwarf.webp', color: '#e0a15a', short: 'Stout, skilled, and unbreakable.',
    d: 'Master craftsmen, miners, engineers, and heavily armored warriors.',
    role: 'Miner · Engineer · Tank',
    perks: ['⛰️ Mountains cost 1 less to cross', '🪨 +50% stone mined', '🛡️ Army +15% health', '🧱 Your buildings have +30% health'],
    m: { move: { mountain: -1, tundra: -1 }, gather: { stone: 0.5 }, hp: 0.15, structHp: 0.3 },
    start: { res: { stone: 20 }, army: { soldier: 1 } },
  },
  tiefling: {
    n: 'Tiefling', e: '😈', img: 'heroes/tiefling.webp', color: '#ff6a5c', short: 'Cursed, clever, and fearless.',
    d: 'Horned descendants of ancient magical bloodlines. Powerful spellcasters with mysterious origins.',
    role: 'Spellcaster',
    perks: ['🔮 Spells cost 25% less mana', '🧙 Mages hit 30% harder', '✨ Start with +30 mana', '🌋 Shrines make extra mana'],
    m: { spell: 0.75, atk: { mage: 0.3 }, gather: { mana: 0.3 } },
    start: { res: { mana: 30 }, army: { mage: 1 } },
  },
  dragonborn: {
    n: 'Dragonborn', e: '🐲', img: 'heroes/dragonborn.webp', color: '#e6c34a', short: 'Powerful, proud, and draconic.',
    d: 'Ancient dragon-blooded warriors with elemental abilities.',
    role: 'Elemental warrior',
    perks: ['🔥 +12% army strength (draconic breath)', '🐉 Dragons & phoenixes cost 40% less', '⚔️ Knights hit 20% harder', '🛡️ Army +5% health'],
    m: { atkAll: 0.12, summon: { dragon: 0.6, phoenix: 0.6 }, atk: { knight: 0.2 }, hp: 0.05 },
    start: { res: { gold: 10, mana: 10 }, army: { knight: 1 } },
  },
  halfling: {
    n: 'Halfling', e: '🍀', img: 'heroes/halfling.webp', color: '#b9d96c', short: 'Quick, lucky, and resourceful.',
    d: 'Small, resourceful adventurers with exceptional luck and stealth.',
    role: 'Scout · Forager',
    perks: ['👣 Every step costs 1 less energy', '🍀 +15% of everything you gather', '🔍 +15% to find secrets', '🪤 Enemy ambushes against you often fail'],
    m: { move: { all: -1 }, gatherAll: 0.15, discover: 0.15, evade: 0.5 },
    start: { res: { gold: 10, wood: 8, stone: 6, mana: 6 }, army: {} },
  },
  drow: {
    n: 'Drow', e: '🕷️', img: 'heroes/drow.webp', color: '#9a8cff', short: 'Underground kingdoms, shadow magic, stealth.',
    d: 'Underground kingdoms, shadow magic, stealth.',
    role: 'Shadow assassin',
    perks: ['🪤 Ambushes are free and hit twice as hard', '🕳️ +35% to find secrets and hidden passes', '🌑 Swamps & tundra cost 1 less', '🧙 Mages hit 10% harder'],
    m: { ambush: 2.0, ambushFree: true, discover: 0.35, move: { swamp: -1, tundra: -1 }, atk: { mage: 0.1 } },
    start: { res: { mana: 15 }, army: { archer: 1, mage: 1 } },
  },
  orc: {
    n: 'Orc', e: '👹', img: 'heroes/orc.webp', color: '#8bc34a', short: 'Powerful warriors, tribal kingdoms, resilience.',
    d: 'Powerful warriors, tribal kingdoms, resilience.',
    role: 'Brute warlord',
    perks: ['🛡️ Soldiers & knights hit 30% harder', '❤️ Army +20% health', '🩸 Lose 25% fewer troops in defeat', '⛺ Barracks cost half'],
    m: { atk: { soldier: 0.3, knight: 0.3 }, hp: 0.2, retreat: 0.25, barracksDisc: 0.5 },
    start: { res: {}, army: { soldier: 3 } },
  },
};
export const RACE_KEYS = ['elf', 'human', 'dwarf', 'tiefling', 'dragonborn', 'halfling', 'drow', 'orc'];

/* ---------------------------------------------------------------- */
/*  Places of interest (art = your screenshots in assets/places/)     */
/* ---------------------------------------------------------------- */
export const ART = {
  village_night: 'village-night.jpg', village_forest: 'village-forest.jpg', village_hill: 'village-hill.jpg',
  frostkeep: 'frostkeep.jpg', citadel: 'winter-citadel.jpg', sunspire: 'sunspire.jpg',
  crystal_halls: 'crystal-halls.jpg', crystal_cave: 'crystal-cave.jpg', old_mine: 'old-mine.jpg', forge_hall: 'forge-hall.jpg',
};
export const CAVES = {
  crystal: { n: 'Crystal Cavern', e: '💎', art: 'crystal_cave', col: 0x4aa8ff, loot: 'mana', d: 'Glittering crystals hum with raw magic.' },
  mine:    { n: 'Abandoned Mine', e: '⛏️', art: 'old_mine', col: 0xffa940, loot: 'stone', d: 'Rotting timbers, rusted rails — and untouched ore.' },
  forge:   { n: 'Dwarven Forge-Hall', e: '🔥', art: 'forge_hall', col: 0xff5a2a, loot: 'gold', d: 'A lava-lit hall of the old dwarven kings.' },
  halls:   { n: 'Crystal Halls', e: '🏛️', art: 'crystal_halls', col: 0x6ad8ff, loot: 'mana', d: 'Silent vaulted corridors lined with blue crystal.' },
};
export const VILLAGES = [
  { n: 'Hearthstone Village', art: 'village_night', e: '🏘️' },
  { n: 'Riverwood Hamlet', art: 'village_forest', e: '🛖' },
  { n: 'Millbrook', art: 'village_hill', e: '🏡' },
];
export const STRONGHOLDS = [
  { n: 'Frostkeep', art: 'frostkeep', e: '🏯', d: 'A crumbling fortress on a snowbound crag.' },
  { n: 'Winter Citadel', art: 'citadel', e: '🏰', d: 'Black towers behind a snowy portcullis.' },
  { n: 'Sunspire Keep', art: 'sunspire', e: '🏰', d: 'A golden-lit castle in the high mountains.' },
];
export const POI_KIND = {
  village: { n: 'Village', e: '🏘️' },
  camp: { n: 'Raider Camp', e: '⛺' },
  cave: { n: 'Cave', e: '🕳️' },
  ruin: { n: 'Ancient Ruin', e: '🗿' },
  stronghold: { n: 'Stronghold', e: '🏰' },
};
export function poiInfo(po) {
  if (!po) return null;
  if (po.k === 'village') { const v = VILLAGES[po.v % VILLAGES.length]; return { n: po.n || v.n, e: v.e, art: ART[v.art], d: 'Friendly folk — quests, trading and news.' }; }
  if (po.k === 'cave') { const c = CAVES[po.v] || CAVES.crystal; return { n: po.n || c.n, e: c.e, art: ART[c.art], d: c.d, col: c.col }; }
  if (po.k === 'stronghold') { const s = STRONGHOLDS[po.v % STRONGHOLDS.length]; return { n: po.n || s.n, e: s.e, art: ART[s.art], d: s.d }; }
  if (po.k === 'ruin') return { n: po.n || 'Ancient Ruin', e: '🗿', art: ART.crystal_halls, d: 'Weathered pillars and glowing runes. Something is buried here.' };
  if (po.k === 'camp') return { n: po.n || 'Raider Camp', e: '⛺', art: null, d: 'Tents, a smoking fire and armed guards.' };
  return { n: po.k, e: '❔', art: null, d: '' };
}
export const TERRAIN_ART = { mountain: 'frostkeep', tundra: 'citadel' };

/* Region names — generated from the campaign seed, so every realm is different */
const ADJ = ['Mist', 'Raven', 'Ember', 'Silver', 'Hollow', 'Thorn', 'Gloom', 'Golden', 'Storm', 'Frost', 'Whisper', 'Iron', 'Moon', 'Dawn', 'Ash', 'Crimson', 'Wyrm', 'Elder', 'Sun', 'Shadow'];
const NOUN = {
  meadow: ['Meadow', 'Vale', 'Fields', 'Downs'], forest: ['Forest', 'Wood', 'Hollow', 'Grove'], mountain: ['Peaks', 'Crags', 'Heights', 'Spires'],
  swamp: ['Fen', 'Mire', 'Bog', 'Marsh'], desert: ['Dunes', 'Wastes', 'Sands', 'Flats'], tundra: ['Tundra', 'Icefield', 'Steppe', 'Glacier'], water: ['Lake', 'Sound', 'Mere', 'Deep'],
};
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function genName(seed, key, terrain) {
  const h = hashStr(`${seed}|${key}|${terrain}`); const ns = NOUN[terrain] || NOUN.meadow;
  return `${ADJ[h % ADJ.length]} ${ns[(h >>> 8) % ns.length]}`;
}

export const PLAYER_COLORS = ['#ff5d73', '#4cc9f0', '#ffd23f', '#7bd88f', '#b388ff', '#ff9f43', '#f783ac', '#9be7ff'];
export const PLAYER_EMOJI = ['🦊', '🐻', '🦉', '🐸', '🦄', '🐙', '🦁', '🐺'];
export const BOT_NAMES = ['Rival Warlock', 'Ashen Queen', 'Grim Baron', 'The Pale King'];

export const CONF = {
  QUICK_MS: 6 * 60 * 1000,   // 1 energy / 6 min in Quick mode (10 / hour)
  SAGA_MS: 20 * 1000,        // 1 energy / 20 s while a Saga session is active
  SAGA_WINDOW: 15 * 60 * 1000, // session stays "active" 15 min after your last action
  QUICK_CAP: 15,
  SAGA_CAP: 120,
  START_AP: 15,
  SLOTS: 4,
  BEAT_MS: 20 * 60 * 1000,     // the living world "ticks" every 20 minutes
  MAX_BEATS: 12,               // catch-up cap per action
  REGROW_MS: 6 * 3600 * 1000,  // harvested nodes regrow after 6 h
  CAVE_RESET_MS: 24 * 3600 * 1000,
  CAMP_RESET_MS: 12 * 3600 * 1000,
  LOG_MAX: 200,
  HIST_MAX: 250,
};

export const CORONATIONS = [
  { ms: 0, label: 'Classic — instant win on arrival' },
  { ms: 10 * 60 * 1000, label: '10 minutes (quick games)' },
  { ms: 60 * 60 * 1000, label: '1 hour' },
  { ms: 24 * 60 * 60 * 1000, label: '1 day (long campaigns)' },
];

export const VICTORY = {
  race:     { n: 'Race to P',    e: '🏁', d: 'Be first to the Last Key (P) and hold it.' },
  conquest: { n: 'Conquest',     e: '🏰', d: 'Rule a number of territories at once.', goals: [6, 8, 10, 12], def: 8, unit: 'territories' },
  renown:   { n: 'Legend',       e: '⭐', d: 'Earn renown by exploring, fighting and building.', goals: [50, 100, 200], def: 100, unit: 'renown' },
  wonders:  { n: 'Wonders',      e: '🌟', d: 'Imagine the most lasting creations — dragons, fortresses, portals — and keep them standing.', goals: [5, 8, 12], def: 8, unit: 'creations' },
  sandbox:  { n: 'Sandbox',      e: '🌍', d: 'No ending — just build, explore and create.' },
};

/* One consistent rule for every action: it must be physically possible, you must be in reach,
   and you pay energy (AP) + resources. These are the energy prices. */
export const AP_COST = {
  gather: 1, build: 3, spell: 2, train: 1, summon: 3, attack: 2, ambush: 1,
  forge: 4, decree: 1, blink: 3, portal: 1, upgrade: 2,
  harvest: 1, search: 1, investigate: 2, delve: 3, raid: 2, trade: 1, pass: 2,
};

export const QUEST_TEXT = {
  gather: (q) => `Bring me ${q.need} ${q.res}. The village is running low.`,
  slay: (q) => `Beasts are stalking our fields. Slay ${q.need} of them.`,
  explore: () => 'Strange lights in the old places. Investigate a ruin or delve into a cave.',
  build: (q) => `We need a ${q.kind}. Build one anywhere you rule.`,
  travel: (q) => `Scout the land at key ${q.to} and report back.`,
};
