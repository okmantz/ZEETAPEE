// Zeetapee: The Last Key — the Creation Lexicon.
// Pure data + tiny helpers (no DOM, no three.js, no AI). This is the "entity database + synonym
// dictionary" the text parser reads. Grow the game's vocabulary by adding lines here:
//   • a new creature  → add a C(...) row to ARCH
//   • a new building  → add an S(...) row to STRUCT
//   • a new landscape / effect → add an F(...) row to FEAT
//   • a new adjective → add a word to MODS
// Nothing else needs to change — the parser, possibility engine and 3D builders pick it up.

/* ---------------------------------------------------------------- */
/*  Elements: colours + a tiny "what beats what" web                  */
/* ---------------------------------------------------------------- */
export const ELEMENTS = {
  fire:      { n: 'Fire',      e: '🔥', col: [0xb8321a, 0xff8a1e, 0xffd23f], beats: ['ice', 'nature', 'bone', 'metal'] },
  ice:       { n: 'Ice',       e: '❄️', col: [0x8cc8e8, 0xe6f6ff, 0x5ac8ff], beats: ['air', 'nature', 'water'] },
  lightning: { n: 'Lightning', e: '⚡', col: [0x3a3f7a, 0xffe66b, 0xbfe6ff], beats: ['water', 'metal', 'air'] },
  poison:    { n: 'Poison',    e: '☠️', col: [0x4a7a2a, 0xa6e22e, 0x7bd88f], beats: ['nature', 'air'] },
  earth:     { n: 'Stone',     e: '⛰️', col: [0x7a6a58, 0xa08a70, 0xd9c49a], beats: ['lightning', 'fire'] },
  crystal:   { n: 'Crystal',   e: '💎', col: [0x6ad8ff, 0xbfa8ff, 0xffffff], beats: ['shadow'] },
  shadow:    { n: 'Shadow',    e: '🌑', col: [0x1b1630, 0x5a3a8a, 0xb08cff], beats: ['nature', 'air'] },
  light:     { n: 'Radiance',  e: '✨', col: [0xf2e6b0, 0xffffff, 0xffd23f], beats: ['shadow', 'bone', 'poison'] },
  water:     { n: 'Water',     e: '💧', col: [0x2f86d0, 0x8fd3ff, 0xffffff], beats: ['fire', 'earth'] },
  nature:    { n: 'Nature',    e: '🌿', col: [0x3f8f45, 0x7bd88f, 0xe9cf88], beats: ['water', 'earth'] },
  metal:     { n: 'Iron',      e: '⚙️', col: [0x9aa3b5, 0xd0d4de, 0x5a6070], beats: ['ice', 'nature', 'crystal'] },
  bone:      { n: 'Bone',      e: '💀', col: [0xe8dfc8, 0xb8b098, 0x7fffd4], beats: ['nature', 'poison'] },
  air:       { n: 'Wind',      e: '🌪️', col: [0xbfd8ee, 0xffffff, 0x9fe6ff], beats: ['earth', 'poison'] },
};
export const ELEMENT_KEYS = Object.keys(ELEMENTS);

/* ---------------------------------------------------------------- */
/*  Sizes                                                             */
/* ---------------------------------------------------------------- */
export const SIZES = {
  tiny:     { n: 'Tiny',      m: 0.4 },
  small:    { n: 'Small',     m: 0.7 },
  medium:   { n: 'Medium',    m: 1 },
  large:    { n: 'Large',     m: 1.35 },
  huge:     { n: 'Huge',      m: 1.8 },
  enormous: { n: 'Enormous',  m: 2.4 },
};
export const SIZE_ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'enormous'];

/* ---------------------------------------------------------------- */
/*  Adjectives. word → [kind, value]                                  */
/* ---------------------------------------------------------------- */
export const MODS = {};
const M = (kind, value, words) => words.split(' ').forEach((w) => { MODS[w] = [kind, value]; });
M('size', 'tiny', 'tiny miniature little minuscule teeny');       M('size', 'small', 'small short compact modest humble petite');
M('size', 'large', 'large big tall sizable broad');                M('size', 'huge', 'huge massive towering immense vast hulking mighty-sized');
M('size', 'enormous', 'enormous gigantic colossal gargantuan titanic monstrous mammoth epic');
M('age', 'ancient', 'ancient elder old primordial eternal timeless aged venerable'); M('age', 'young', 'young baby hatchling newborn juvenile infant cub');
M('power', 1.3, 'mighty powerful legendary fearsome strong fierce-looking terrifying formidable'); M('power', 0.7, 'weak frail feeble sickly puny');
M('disp', 'hostile', 'hostile aggressive angry furious savage vicious wild feral rampaging fierce evil malevolent murderous cruel bloodthirsty menacing');
M('disp', 'friendly', 'friendly kind gentle peaceful docile benevolent gentle-hearted calm harmless playful');
M('ctl', 'bound', 'loyal obedient tame faithful devoted bound servile subservient dutiful trusty');
M('ctl', 'wild', 'untamed uncontrollable unruly');
M('state', 'ruin', 'abandoned ruined crumbling derelict broken decrepit dilapidated forgotten collapsed overgrown');
M('state', 'magic', 'enchanted magical magic arcane mystical mystic mythical sorcerous');
M('state', 'cursed', 'cursed haunted accursed unholy damned hexed');
M('state', 'hidden', 'hidden secret secretly concealed underground subterranean buried');
M('state', 'fly', 'floating flying airborne soaring levitating');
M('state', 'armor', 'armored armoured plated fortified reinforced');
M('state', 'glow', 'glowing shining shimmering luminous radiant-looking sparkling');
M('state', 'dense', 'dense thick lush overgrown-looking');
M('state', 'sparse', 'sparse thin barren scattered');
M('state', 'dark', 'gloomy dim eerie spooky');
M('wings', 2, 'winged'); M('wings', 0, 'wingless');
M('material', 'wood', 'wooden timber log'); M('material', 'stone', 'granite marble sandstone cobblestone brick bricks masonry');
M('material', 'iron', 'iron steel metal metallic bronze brass clockwork'); M('material', 'crystal', 'crystal crystalline glass gem diamond');
M('material', 'ice', 'icy frozen frost frosty'); M('material', 'bone', 'bone bony skeletal'); M('material', 'gold', 'golden gilded');
M('material', 'obsidian', 'obsidian basalt volcanic');
MODS.giant = ['size', 'huge']; MODS.storm = ['element', 'lightning'];
// element words (also usable as nouns for the DUAL set below)
const EL_WORDS = {
  fire: 'fire flame flaming fiery burning blazing inferno molten magma lava ember ashen infernal scorched', ice: 'ice icy frost frosty frozen snow snowy glacial cold arctic wintry chilling',
  lightning: 'lightning thunder electric shock static thunderous crackling', poison: 'poison poisonous venom venomous toxic noxious acid acidic corrosive plague-ridden',
  earth: 'stone rock rocky earth earthen granite boulder clay', crystal: 'crystal crystalline gem diamond prismatic', shadow: 'shadow shadowy dark darkness night void shade umbral gloom black-hearted',
  light: 'holy light radiant celestial divine sacred blessed angelic solar sun sunlit', water: 'water aquatic sea oceanic tidal watery', nature: 'nature natural verdant mossy leafy thorny',
  metal: 'iron steel metal metallic bronze mechanical clockwork brass', bone: 'bone bony skeletal undead necrotic grave', air: 'wind windy air airy sky gale cloud',
};
export const EL_OF = {};
for (const [el, ws] of Object.entries(EL_WORDS)) ws.split(' ').forEach((w) => { EL_OF[w] = el; MODS[w] = MODS[w] || ['element', el]; });
// words that are an element AND a material AND (sometimes) a noun — the parser decides from context
M('element', 'fire', 'fire flame flaming fiery burning blazing inferno molten magma lava ember infernal'); M('element', 'ice', 'ice icy frost frosty snow snowy glacial cold arctic');
M('element', 'earth', 'stone rock rocky earth earthen granite boulder clay'); M('element', 'crystal', 'crystal crystalline gem diamond');
M('element', 'metal', 'iron steel metal metallic bronze mechanical clockwork brass'); M('element', 'bone', 'bone bony skeletal undead necrotic'); M('element', 'light', 'holy light radiant celestial divine sacred blessed angelic');
// colours → hex (used by the palette generator as a hue hint)
export const COLORS = {
  red: 0xc0392b, crimson: 0xa01830, scarlet: 0xd0301e, orange: 0xe8741a, yellow: 0xe8c42a, golden: 0xe0b030, gold: 0xe0b030, green: 0x3f9e4a, emerald: 0x1fa86a,
  blue: 0x2f6fd0, azure: 0x3f9ae8, cyan: 0x2fc8d8, teal: 0x1f9a9a, purple: 0x7a3fc0, violet: 0x8a52e0, pink: 0xe86fa8, magenta: 0xc83fa0, brown: 0x7a5230,
  black: 0x1c1c26, white: 0xf2f2f6, silver: 0xb8bfcc, gray: 0x8a8a98, grey: 0x8a8a98, ivory: 0xece4d0, rose: 0xd8607a, amber: 0xe0922a, jade: 0x3fb08a,
};
// dual-use words: an adjective when a noun follows, a noun when they stand alone
export const DUAL = new Set(['giant', 'fire', 'ice', 'storm', 'stone', 'crystal', 'shadow', 'lava', 'water', 'wind', 'light', 'gold', 'bone', 'glass', 'snow', 'sea', 'iron', 'wood']);

export const NUMS = {
  a: 1, an: 1, one: 1, single: 1, two: 2, pair: 2, couple: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12,
  twenty: 20, thirty: 30, fifty: 50, hundred: 100, thousand: 1000, several: 5, few: 3, many: 8, countless: 30, numerous: 10, some: 3,
};
export const GROUPS = { army: 12, horde: 20, swarm: 15, pack: 5, herd: 6, flock: 6, legion: 25, troop: 8, band: 6, host: 15, company: 6, squad: 5, battalion: 20, regiment: 20, gang: 5 };

/* ---------------------------------------------------------------- */
/*  CREATURES                                                         */
/*  C(id, synonyms, emoji, body-plan, attack, health, overrides)      */
/*  will = how likely it is to slip its creator's control (0 – 1)     */
/*  grp  = typical group size when you ask for several                */
/* ---------------------------------------------------------------- */
const C = (id, words, e, plan, atk, hp, o = {}) => ({ cat: 'creature', id, words: words.split(' '), e, plan, atk, hp, sz: 1, el: null, mob: 'ground', int: 'low', will: 0.4, disp: 'hostile', beh: 'roam', ab: [], weak: [], den: [], kind: 'living', grp: 0, tier: 1, ...o });
export const ARCH = {};
[
  C('dragon', 'dragon drake wyrm wyvern', '🐉', 'dragon', 45, 140, { el: '*', mob: 'fly', int: 'high', will: 0.7, tier: 3, ab: ['Flight', 'Breath weapon'], weak: ['Its opposing element'], den: ['mountain', 'tundra'] }),
  C('golem', 'golem colossus construct juggernaut guardian', '🗿', 'construct', 30, 200, { sz: 1.3, el: 'earth', will: 0.1, disp: 'neutral', beh: 'guard', kind: 'construct', tier: 2, ab: ['Unyielding', 'Tunnels through stone'], weak: ['Water erodes it', 'Lightning shatters it'] }),
  C('giant', 'giant ogre titan cyclops', '👹', 'biped', 30, 200, { sz: 1.5, el: 'earth', will: 0.4, tier: 2, ab: ['Boulder throw', 'Crushing blows', 'Smashes through stone'], weak: ['Slow to turn'] }),
  C('troll', 'troll', '🧌', 'biped', 18, 120, { el: 'earth', will: 0.35, ab: ['Regeneration'], weak: ['Fire', 'Sunlight'] }),
  C('wolf', 'wolf wolves hound', '🐺', 'quad', 14, 40, { grp: 3, will: 0.2, beh: 'hunt', ab: ['Pack tactics'], weak: ['Fire'] }),
  C('bear', 'bear', '🐻', 'quad', 20, 90, { will: 0.3, ab: ['Mauling'] }),
  C('spider', 'spider tarantula arachnid', '🕷️', 'spider', 16, 60, { el: 'poison', will: 0.35, ab: ['Venom', 'Webs'], weak: ['Fire'] }),
  C('serpent', 'serpent snake viper cobra python', '🐍', 'serpent', 22, 90, { mob: 'swim', will: 0.45, ab: ['Constrict'], weak: ['Cold'] }),
  C('hydra', 'hydra', '🐲', 'hydra', 35, 180, { el: 'poison', mob: 'swim', int: 'mid', will: 0.8, tier: 3, ab: ['Many heads', 'Regrows heads'], weak: ['Fire seals its necks'] }),
  C('kraken', 'kraken octopus leviathan', '🐙', 'hydra', 40, 160, { el: 'water', mob: 'swim', int: 'mid', will: 0.7, tier: 3, ab: ['Crushing tentacles'], weak: ['Lightning'] }),
  C('phoenix', 'phoenix firebird', '🔥', 'bird', 30, 80, { el: 'fire', mob: 'fly', int: 'mid', will: 0.3, disp: 'neutral', ab: ['Rebirth', 'Flight'], weak: ['Water'], sz: 1.2 }),
  C('bird', 'bird crow raven owl hawk eagle falcon roc vulture bat', '🦅', 'bird', 8, 25, { mob: 'fly', will: 0.05, disp: 'neutral', beh: 'patrol', ab: ['Flight', 'Keen eyes'] }),
  C('griffin', 'griffin gryphon hippogriff', '🦅', 'griffin', 24, 90, { mob: 'fly', int: 'mid', will: 0.3, disp: 'neutral', ab: ['Flight', 'Dive attack'] }),
  C('unicorn', 'unicorn pegasus', '🦄', 'quad', 18, 70, { el: 'light', int: 'mid', will: 0.1, disp: 'friendly', ab: ['Healing aura'], weak: ['Shadow'] }),
  C('skeleton', 'skeleton skeletons', '💀', 'biped', 5, 12, { kind: 'undead', el: 'bone', grp: 8, will: 0.15, int: 'none', ab: ['Undying'], weak: ['Holy light', 'Blunt force'] }),
  C('zombie', 'zombie ghoul', '🧟', 'biped', 7, 22, { kind: 'undead', el: 'bone', grp: 6, will: 0.2, int: 'none', ab: ['Relentless'], weak: ['Fire'] }),
  C('ghost', 'ghost spirit wraith phantom specter banshee', '👻', 'spirit', 14, 50, { kind: 'undead', el: 'shadow', mob: 'fly', int: 'mid', will: 0.5, ab: ['Incorporeal', 'Fear'], weak: ['Holy light'] }),
  C('demon', 'demon devil imp fiend', '😈', 'biped', 35, 110, { el: 'fire', mob: 'fly', int: 'high', will: 0.8, tier: 3, ab: ['Hellfire', 'Flight'], weak: ['Holy light'], wings: 2, horns: 2 }),
  C('angel', 'angel seraph', '👼', 'biped', 28, 100, { el: 'light', mob: 'fly', int: 'high', will: 0.3, disp: 'friendly', beh: 'guard', ab: ['Flight', 'Smite'], weak: ['Shadow'], wings: 2 }),
  C('elemental', 'elemental', '🌀', 'spirit', 26, 90, { el: '*', kind: 'elemental', will: 0.5, ab: ['Elemental body'] }),
  C('treant', 'treant ent', '🌳', 'tree', 20, 150, { el: 'nature', will: 0.25, beh: 'guard', disp: 'neutral', ab: ['Rooted strength'], weak: ['Fire'], den: ['forest'] }),
  C('slime', 'slime ooze jelly blob', '🟢', 'blob', 8, 60, { el: 'poison', int: 'none', will: 0.1, ab: ['Splits when struck'], weak: ['Fire'] }),
  C('knight', 'knight soldier warrior paladin archer swordsman', '🛡️', 'biped', 8, 20, { grp: 4, will: 0.05, disp: 'neutral', beh: 'guard', int: 'mid', ab: ['Disciplined'] }),
  C('wizard', 'wizard mage sorcerer witch warlock', '🧙', 'biped', 14, 30, { el: '*', int: 'high', will: 0.3, disp: 'neutral', beh: 'guard', ab: ['Spellcasting'] }),
  C('animal', 'horse deer fox rabbit cat dog cow sheep goat pig boar stag', '🐎', 'quad', 3, 18, { will: 0.05, disp: 'friendly', ab: ['Swift'] }),
].forEach((a) => { ARCH[a.id] = a; });

/* ---------------------------------------------------------------- */
/*  STRUCTURES  S(id, synonyms, emoji, plan, hp, defence, overrides)  */
/*  sc = how many Actions it normally takes to raise                  */
/* ---------------------------------------------------------------- */
const S = (id, words, e, plan, hp, def, o = {}) => ({ cat: 'structure', id, words: words.split(' '), e, plan, hp, def, sc: 1, castle: false, ...o });
export const STRUCT = {};
[
  S('castle', 'castle fortress keep citadel stronghold palace fort', '🏰', 'castle', 220, 0.5, { sc: 3, castle: true }),
  S('tower', 'tower watchtower spire turret beacon lighthouse', '🗼', 'tower', 90, 0.25),
  S('wall', 'wall rampart barricade palisade fence bulwark', '🧱', 'wall', 70, 0.15),
  S('house', 'house cottage cabin hut home shack lodge farmhouse hovel tent', '🏠', 'house', 40, 0.02),
  S('hall', 'hall tavern inn market mill windmill barn library academy workshop forge smithy farm stable', '🏛️', 'hall', 60, 0.05),
  S('village', 'village town hamlet settlement city', '🏘️', 'village', 120, 0.1, { sc: 3 }),
  S('temple', 'temple shrine church cathedral monastery sanctuary chapel altar', '🛕', 'temple', 80, 0.1, { sc: 2 }),
  S('bridge', 'bridge causeway', '🌉', 'bridge', 50, 0, { bridge: true }),
  S('gate', 'gate gatehouse archway', '🚪', 'gate', 80, 0.2),
  S('statue', 'statue monument obelisk pillar totem idol monolith', '🗽', 'statue', 100, 0.1),
  S('dungeon', 'dungeon crypt tomb catacomb vault lair cave', '🕳️', 'dungeon', 100, 0.1, { sc: 2 }),
].forEach((a) => { STRUCT[a.id] = a; });

/* ---------------------------------------------------------------- */
/*  FEATURES & PHENOMENA  F(id, synonyms, emoji, mode, scale, extras) */
/*  mode: terrain (changes the key's land) · env (reshapes the        */
/*  explorable land) · fx (a persistent effect with hit-points) ·     */
/*  ail (a disease/curse that infects things) · remedy · pass ·       */
/*  quake (instant)                                                    */
/* ---------------------------------------------------------------- */
const F = (id, words, e, mode, sc, o = {}) => ({ cat: 'feature', id, words: words.split(' '), e, mode, sc, ...o });
export const FEAT = {};
[
  F('range', 'range sierra massif mountain_range mountain_ridge ridge', '🏔️', 'terrain', 4, { terrain: 'mountain', blocks: true, hp: 160, note: 'A wall of rock — only a passage, a flier, or brute force gets through.' }),
  F('mountain', 'mountain mountains peak peaks hill hills', '⛰️', 'terrain', 2, { terrain: 'mountain' }),
  F('forest', 'forest woods woodland grove jungle wilderness orchard', '🌲', 'terrain', 2, { terrain: 'forest' }),
  F('meadow', 'meadow plains grassland field fields prairie pasture', '🌾', 'terrain', 1, { terrain: 'meadow' }),
  F('desert', 'desert dunes wasteland badlands', '🏜️', 'terrain', 2, { terrain: 'desert' }),
  F('swamp', 'swamp marsh bog fen mire wetland', '🪷', 'terrain', 2, { terrain: 'swamp' }),
  F('tundra', 'tundra glacier icefield snowfield permafrost', '❄️', 'terrain', 2, { terrain: 'tundra' }),
  F('lake', 'lake pond sea ocean lagoon', '🌊', 'terrain', 2, { terrain: 'water' }),
  F('flood', 'flood deluge tsunami', '🌊', 'terrain', 2, { terrain: 'water', flood: true }),
  F('river', 'river stream creek brook', '🏞️', 'env', 1, { env: 'river', liq: 'water' }),
  F('lava', 'lava magma_river volcano', '🌋', 'env', 2, { env: 'river', liq: 'lava', burns: true }),
  F('valley', 'valley basin dale glen', '🏞️', 'env', 1, { env: 'valley' }),
  F('tree', 'tree trees', '🌳', 'env', 1, { env: 'trees' }),
  F('fog', 'fog mist haze', '🌫️', 'env', 1, { env: 'mood', mood: 'mist' }),
  F('chasm', 'chasm canyon ravine gorge crevasse abyss pit', '🕳️', 'fx', 2, { blocks: true, hp: 90, bridgeable: true, note: 'A drop no one can walk across — bridge it or fly.' }),
  F('barrier', 'barrier ward forcefield force_field dome shield seal', '🔮', 'fx', 2, { blocks: true, hp: 110, trap: true, magic: true, note: 'Nothing passes while it holds — even fliers. It can be battered down.' }),
  F('passage', 'tunnel passage passageway path pass corridor trail', '🛤️', 'fx', 2, { opens: true, hp: 70, note: 'A way through rock, forest or ruin: steps cost 1.' }),
  F('portal', 'portal gateway wormhole stargate rift', '🌀', 'pass', 2, { open: true }),
  F('storm', 'storm thunderstorm blizzard tempest hurricane tornado cyclone sandstorm', '⛈️', 'fx', 1, { dur: 4, hp: 40, dmg: 0.05, slows: true, note: 'Batters everything beneath it, then blows over.' }),
  F('fire', 'fire flames inferno blaze wildfire', '🔥', 'fx', 1, { dur: 4, hp: 30, dmg: 0.08, burns: true, note: 'Spreads through forests, scorches buildings, then burns out.' }),
  F('quake', 'earthquake quake tremor landslide avalanche rockslide', '🌐', 'quake', 3, { note: 'Cracks buildings and collapses tunnels, walls and bridges.' }),
  F('disease', 'disease plague sickness illness infection virus pestilence blight rot', '🦠', 'ail', 1, { ail: 'disease', pot: 0.5 }),
  F('curse', 'curse hex jinx malediction', '🪬', 'ail', 2, { ail: 'curse', pot: 0.7 }),
  F('fireball', 'fireball firebolt fire_bolt flame_burst', '☄️', 'strike', 1, { el: 'fire', dmg: 38 }),
  F('bolt', 'bolt lightning_bolt thunderbolt', '⚡', 'strike', 1, { el: 'lightning', dmg: 36 }),
  F('icicle', 'icicle ice_spear frost_bolt', '🧊', 'strike', 1, { el: 'ice', dmg: 34 }),
  F('meteor', 'meteor comet asteroid', '☄️', 'strike', 2, { el: 'fire', dmg: 80 }),
  F('cure', 'antidote cure remedy medicine vaccine elixir panacea balm', '💊', 'remedy', 1, { pot: 0.8 }),
].forEach((a) => { FEAT[a.id] = a; });

/* body parts that "with …" can attach to a head noun ("a dragon with four wings") */
export const PARTS = { wing: 'wings', horn: 'horns', head: 'heads', eye: 'eyes', leg: 'legs', arm: 'arms', tail: 'tails', spike: 'spikes', tower: 'towers', moat: 'moat', turret: 'towers', spire: 'towers' };

/* ---------------------------------------------------------------- */
/*  VERBS                                                             */
/* ---------------------------------------------------------------- */
const V = (op, verb, phrases) => phrases.split(',').map((s) => s.trim()).filter(Boolean).map((p) => [p, op, verb]);
export const VERB_LIST = [
  ...V('create', null, 'bring into existence,bring forth,call forth,call upon,conjure up,let there be,set up,put up,summon,conjure,create,construct,raise,erect,build,forge,make,spawn,manifest,grow,plant,establish,found,open,invoke,generate,craft,form,sculpt,dig,carve,cast,unleash,release,produce,weave,brew,concoct,throw,spread,start,ignite,flood,freeze,burn,unearth,rise,call,give birth to,imagine,dream up,design,compose,lay down,cultivate,whip up,shape'),
  ...V('destroy', null, 'tear down,knock down,blow up,cave in,take down,destroy,collapse,demolish,smash,raze,obliterate,annihilate,topple,shatter,wreck,ruin,remove,erase,delete,level,crumble,bring down,wipe out,undo'),
  ...V('transform', null, 'turn into,transform,convert,change,morph,transmute,turn,alter,reshape'),
  ...V('engage', 'befriend', 'make friends with,talk to,speak with,speak to,communicate with,commune with,reason with,win over,befriend,tame,charm,pacify,calm,appease,persuade,greet,approach,comfort,pet'),
  ...V('engage', 'negotiate', 'make a deal with,strike a deal with,negotiate with,negotiate,bargain with,bargain,parley with,parley,treat with,seek terms with,offer terms to'),
  ...V('engage', 'fight', 'attack,fight,kill,slay,strike,battle,duel,assault,defeat,slaughter,challenge,charge,engage,hunt down,take on'),
  ...V('engage', 'inspect', 'look at,look into,inspect,examine,study,scan,analyze,analyse,appraise,scout,read,observe,identify,learn about'),
  ...V('engage', 'cure', 'cure,heal,treat,purify,cleanse,dispel,lift,remedy,nurse,restore,mend,repair,rebuild,fix'),
  ...V('engage', 'banish', 'drive away,drive off,send away,banish,exorcise,repel,expel,evict,scare off,shoo'),
  ...V('engage', 'recruit', 'recruit,command,order,enlist,conscript,rally,follow me,join me,come with me,tell'),
  ...V('engage', 'dismiss', 'dismiss,station,leave,stay here,stand guard,stay'),
  ...V('engage', 'continue', 'help build,help raise,keep building,work on,continue,resume,finish,complete,contribute to,contribute,assist,add to,help'),
  ...V('engage', 'disrupt', 'disrupt,sabotage,interrupt,hinder,undermine,thwart,obstruct,foil,hamper,stall'),
].sort((a, b) => b[0].split(' ').length - a[0].split(' ').length);

/* what a creature does "that …" (purpose clauses) — keyed by verb stem */
export const PURPOSE = {};
const P = (kind, words) => words.split(' ').forEach((w) => { PURPOSE[w] = kind; });
P('guard', 'guard protect defend watch shield garrison hold stand keep man safeguard patrol-keep ward'); P('patrol', 'patrol roam wander prowl circle soar haunt fly stalk-the-skies');
P('hunt', 'hunt chase pursue stalk track attack kill slay destroy raze burn devour ravage terrorize terrorise punish crush hurt harass kill');
P('carve', 'break smash dig tunnel carve bore burrow blast cut clear plow bulldoze shatter cleave drill hew open split');
P('block', 'block bar obstruct seal close plug cork cut-off cut');
P('follow', 'follow serve obey accompany escort help assist aid join');
P('infect', 'infect sicken rot corrupt spread poison');
P('trap', 'trap imprison contain confine cage');
P('burn', 'burn scorch ignite incinerate melt');

export const FILLER = new Set('the a an of and then with to in on at it its that which who whom whose this these those my our your their some any please just now so also really very quite can could would should will shall lets let us me i we you into onto up down out over under through from by as is are be being been do does did have has had there here'.split(' '));
export const EMOJI_WORD = {
  '🐉': 'dragon', '🐲': 'hydra', '🗿': 'golem', '👹': 'giant', '🧌': 'troll', '🐺': 'wolf', '🐻': 'bear', '🕷️': 'spider', '🐍': 'serpent', '🐙': 'kraken', '🔥': 'fire', '🦅': 'griffin', '🦄': 'unicorn',
  '💀': 'skeleton', '🧟': 'zombie', '👻': 'ghost', '😈': 'demon', '👼': 'angel', '🌳': 'treant', '🛡️': 'knight', '🧙': 'wizard', '🏰': 'castle', '🗼': 'tower', '🧱': 'wall', '🏠': 'house', '🏘️': 'village',
  '🛕': 'temple', '🌉': 'bridge', '🚪': 'gate', '🌲': 'forest', '⛰️': 'mountain', '🏔️': 'mountain range', '🌊': 'lake', '🏜️': 'desert', '🌋': 'volcano', '🌀': 'portal', '⛈️': 'storm', '🦠': 'disease', '💊': 'cure', '🔮': 'barrier',
};

/* ---------------------------------------------------------------- */
/*  Noun index: every synonym (and sensible plural) → its entry       */
/* ---------------------------------------------------------------- */
const NOUN = new Map(); export const PHRASES = []; // multi-word nouns, longest first
function plurals(w) {
  const out = [w, w + 's', w + 'es'];
  if (/y$/.test(w)) out.push(w.slice(0, -1) + 'ies');
  if (/f$/.test(w)) out.push(w.slice(0, -1) + 'ves'); if (/fe$/.test(w)) out.push(w.slice(0, -2) + 'ves');
  if (/man$/.test(w)) out.push(w.slice(0, -3) + 'men');
  return out;
}
for (const table of [ARCH, STRUCT, FEAT]) for (const ent of Object.values(table)) for (const raw of ent.words) {
  const w = raw.replace(/_/g, ' ');
  for (const form of plurals(w)) { if (!NOUN.has(form)) NOUN.set(form, ent); if (form.includes(' ') && !PHRASES.includes(form)) PHRASES.push(form); }
}
PHRASES.sort((a, b) => b.split(' ').length - a.split(' ').length);
export const nounEntry = (w) => NOUN.get(w) || null;
export const allNouns = () => [...NOUN.keys()];

/** Levenshtein distance ≤ 2 → "did you mean …?" for words the lexicon doesn't know yet. */
export function suggest(word, n = 3) {
  const lim = word.length <= 4 ? 1 : 2; const out = [];
  const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  for (const w of NOUN.keys()) { if (Math.abs(w.length - word.length) > lim) continue; const d = dist(word, w); if (d <= lim) out.push([d, w]); }
  return [...new Set(out.sort((a, b) => a[0] - b[0]).map((x) => x[1]))].slice(0, n);
}
