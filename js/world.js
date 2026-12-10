// Zeetapee: The Last Key — THE ORIGINAL LANDSCAPE.
//
//   26 original territories. Infinite possibilities within them. One journey from Z to P.
//
// This file is the permanent foundation of the world. The keyboard topology never changes:
//   • three rows of territories, following the original keyboard (QWERTYUIOP / ASDFGHJKL / ZXCVBNM)
//   • every letter is a permanent territory with its own recognisable landscape and identity
//   • rivers, roads, mountains, bridges and natural borders connect neighbouring territories
//   • the space BETWEEN territories is part of the world too — players found new places there
//     (dimensions, floating kingdoms, hidden valleys, underground civilisations, magical forests,
//      enormous structures, secret passages…) which EXPAND the world around the original map and never replace it.
//
// Everything is plain data so the map, the engine, the manual and the PDF all agree.

import { ROWS, KEYS, neighbors, POS } from './data.js';

/* ------------------------------------------------------------------ */
/*  The 26 territories                                                 */
/*  terrain: the permanent biome (spells may reshape it, but the       */
/*           original identity is always shown on the map)             */
/* ------------------------------------------------------------------ */
export const WORLD = {
  // ── top row ──
  Q: { name: 'Elderwood',          terrain: 'forest',   tag: 'Where the world-tree dreams.',               lore: 'The oldest trees on the continent, rooted in a glade that glows after dark. Rangers say the forest remembers every traveller.' },
  W: { name: 'Snowcap Spires',     terrain: 'tundra',   tag: 'Peaks older than memory.',                   lore: 'Glacier-carved summits that catch the first light of the world. Avalanches here are never an accident.' },
  E: { name: 'Frostmere',          terrain: 'tundra',   tag: 'A frozen lake that mirrors the sky.',        lore: 'A vast lake locked in blue ice. Islands drift above it on windless nights.' },
  R: { name: 'Greywatch Crags',    terrain: 'mountain', tag: 'Broken stone, watching eyes.',               lore: 'Wind-cut crags where old watchfires still burn, though no one admits to lighting them.' },
  T: { name: 'Whisperwood',        terrain: 'forest',   tag: 'Every leaf holds a secret.',                 lore: 'A hush of ancient oaks above a quiet river. Hamlets hide in the hollows between them.' },
  Y: { name: 'Amethyst Hollow',    terrain: 'mountain', tag: 'Crystal sings in the dark.',                 lore: 'A mountain split open by veins of violet crystal. Mages travel here to listen.' },
  U: { name: 'Rimefall',           terrain: 'tundra',   tag: 'Wind-scoured heights beneath a pale sun.',   lore: 'A white plateau crowned by the ruined fortress of Frostkeep. The snow keeps what it takes.' },
  I: { name: 'Blackspire',         terrain: 'mountain', tag: 'A fortress that has never forgotten a siege.', lore: 'Black towers above a mountain pass. Every army that came this way left a banner behind.' },
  O: { name: 'Emberpeak',          terrain: 'mountain', tag: 'The mountain that breathes fire.',           lore: 'An active volcano with rivers of living lava and halls of the old dwarven forge-kings beneath.' },
  P: { name: 'The Last Key',       terrain: 'mountain', tag: 'Every road ends at Sunspire.',               lore: 'A golden castle on the last cliff before the sea. The Key rests here — whoever holds it, rules the realm.', goal: true },
  // ── middle row ──
  A: { name: 'Seacliff Reach',     terrain: 'forest',   tag: 'Pines on the edge of the world.',            lore: 'Wind-bent pines above a cold sea. Lighthouse keepers swear the waves whisper names.' },
  S: { name: 'Hearthfields',       terrain: 'meadow',   tag: 'Farmland, lanterns and good bread.',         lore: 'Patchwork fields and a warm little village that will feed any traveller who asks politely.' },
  D: { name: 'Riverwood',          terrain: 'forest',   tag: 'The river runs deep; the trees listen.',     lore: 'A winding river through tall pines. Barges drift by at dusk, lamps swaying.' },
  F: { name: 'Heartlands',         terrain: 'meadow',   tag: 'Open fields beneath an open sky.',           lore: 'Rolling grassland where roads cross. Whoever holds the Heartlands decides who travels.' },
  G: { name: 'Ancient Grove',      terrain: 'meadow',   tag: 'Roots and ruins at the centre of everything.', lore: 'A temple older than the kingdoms, swallowed by green. Every river on the continent begins nearby.' },
  H: { name: 'Mirewater',          terrain: 'swamp',    tag: 'Still water, restless things.',              lore: 'Black pools and drowned trees. Lights move out there that are not lanterns.' },
  J: { name: 'Redrock Chasm',      terrain: 'desert',   tag: 'A wound in the earth, glowing at dusk.',     lore: 'A canyon of red stone split by an old earthquake. Something golden shines at the bottom.' },
  K: { name: 'Sunscar Dunes',      terrain: 'desert',   tag: 'Gold sand and long shadows.',                lore: 'Endless dunes where caravans navigate by the stars and bury their dead in glass.' },
  L: { name: 'Lantern Coast',      terrain: 'meadow',   tag: 'Where the land meets the lamp-lit sea.',     lore: 'Green headlands, a lighthouse and a lagoon that holds the sunset a little too long.' },
  // ── bottom row ──
  Z: { name: 'Wanderer’s Landing', terrain: 'meadow',   tag: 'Every legend begins here.',                  lore: 'A sheltered meadow of standing stones. No blade is drawn on this ground — the journey starts here.', start: true },
  X: { name: 'Dustspire',          terrain: 'mountain', tag: 'Copper cliffs and abandoned mines.',         lore: 'Rust-red mountains hollowed by miners long gone. The tunnels are not empty.' },
  C: { name: 'Sandstone Ruins',    terrain: 'desert',   tag: 'A city the desert is slowly forgetting.',    lore: 'Crumbling arches and wind-polished stairways. Treasure hunters leave early.' },
  V: { name: 'Three Rivers',       terrain: 'forest',   tag: 'Waterfalls, bridges and green shade.',       lore: 'The meeting place of three rivers, spanned by a dozen old bridges. Everything travels through here.' },
  B: { name: 'Greenhold',          terrain: 'forest',   tag: 'A forest thick enough to hide an army.',     lore: 'Dense woods ringed by hills. Locals say the trees move when the moon is down.' },
  N: { name: 'Twilight Badlands',  terrain: 'desert',   tag: 'Violet dusk that never quite ends.',         lore: 'Wind-carved badlands where ruined towers glow faintly purple after sundown.' },
  M: { name: 'Harbor of Lanterns', terrain: 'meadow',   tag: 'Ships, markets and a thousand lamps.',       lore: 'The continent’s great port. Everything has a price here and every price can be argued.' },
};

// natural features that join neighbouring territories (rendered on the map when a territory is selected)
//   'river' | 'road' | 'bridge' | 'pass' (mountain pass) | 'coast' | 'stair'
export const LINK_KIND = {
  QW: 'road', WE: 'pass', ER: 'pass', RT: 'road', TY: 'river', YU: 'pass', UI: 'pass', IO: 'pass', OP: 'pass',
  AS: 'road', SD: 'road', DF: 'bridge', FG: 'road', GH: 'bridge', HJ: 'pass', JK: 'pass', KL: 'road',
  ZX: 'road', XC: 'road', CV: 'bridge', VB: 'river', BN: 'road', NM: 'road',
  QA: 'road', WS: 'road', ED: 'river', RF: 'road', TG: 'river', YH: 'river', UJ: 'pass', IK: 'pass', OL: 'pass',
  AZ: 'road', SX: 'pass', DC: 'bridge', FV: 'road', GB: 'river', HN: 'road', JM: 'road',
};
export const linkKind = (a, b) => LINK_KIND[a + b] || LINK_KIND[b + a] || 'road';

/* ------------------------------------------------------------------ */
/*  Two painted renderings of the SAME landscape                       */
/*  pos = centre of each territory (fractions of the image)            */
/* ------------------------------------------------------------------ */
export const MAPS = {
  continent: {
    id: 'continent', name: 'The Continent', blurb: 'The painted world — rivers, roads and mountains.',
    img: 'maps/continent-1600.webp', hi: 'maps/continent.webp', w: 1600, h: 893, bg: '#1a3f66',
    pos: {},
  },
  celestial: {
    id: 'celestial', name: 'Floating Realms', blurb: 'The same lands, adrift among the clouds.',
    img: 'maps/celestial-1600.webp', hi: 'maps/celestial.webp', w: 1536, h: 1024, bg: '#1a1c55',
    pos: {},
  },
};

/* helper to build [x,y] from the detected table (x first) */
export function _setPos(id, table) { for (const k of Object.keys(table)) MAPS[id].pos[k] = [table[k][0], table[k][1]]; }

// continent map: detected letter centres (x, y as fractions)  ── generated by tools/build_assets.py's letter finder
_setPos('continent', {
  Q: [0.1349, 0.2888], W: [0.2116, 0.2916], E: [0.2962, 0.2959], R: [0.3801, 0.2961], T: [0.4637, 0.2904], Y: [0.5427, 0.2922], U: [0.6255, 0.2941], I: [0.7127, 0.2942], O: [0.8005, 0.2943], P: [0.8846, 0.2919],
  A: [0.1230, 0.4668], S: [0.2199, 0.4686], D: [0.3151, 0.4693], F: [0.4062, 0.4675], G: [0.4965, 0.4698], H: [0.5906, 0.4702], J: [0.6898, 0.4738], K: [0.7901, 0.4654], L: [0.8769, 0.4721],
  Z: [0.1448, 0.6719], X: [0.2594, 0.6752], C: [0.3878, 0.6758], V: [0.5084, 0.6736], B: [0.6230, 0.6770], N: [0.7398, 0.6788], M: [0.8455, 0.6816],
});
// floating-realms map
_setPos('celestial', {
  Q: [0.0909, 0.2999], W: [0.1785, 0.3064], E: [0.2666, 0.3061], R: [0.3574, 0.3087], T: [0.4425, 0.3066], Y: [0.5394, 0.3083], U: [0.6300, 0.3124], I: [0.7292, 0.3121], O: [0.8294, 0.3119], P: [0.9204, 0.3079],
  A: [0.0825, 0.4529], S: [0.1898, 0.4548], D: [0.2927, 0.4565], F: [0.3931, 0.4551], G: [0.4909, 0.4565], H: [0.5929, 0.4603], J: [0.6972, 0.4564], K: [0.7960, 0.4589], L: [0.9053, 0.4630],
  Z: [0.1075, 0.6300], X: [0.2334, 0.6353], C: [0.3732, 0.6364], V: [0.5052, 0.6346], B: [0.6300, 0.6450], N: [0.7595, 0.6267], M: [0.8849, 0.6260],
});

/* ------------------------------------------------------------------ */
/*  The in-between                                                     */
/*  Every pair of neighbouring territories has a "between" slot —      */
/*  the borderland where players may found something new.              */
/* ------------------------------------------------------------------ */
export const betweenId = (a, b) => (a < b ? a + b : b + a);
export function betweenSlots() {
  const out = []; const seen = new Set();
  for (const k of KEYS) for (const [dir, n] of Object.entries(neighbors(k))) {
    if (dir === 'up' || dir === 'left') continue;
    const id = betweenId(k, n); if (seen.has(id)) continue; seen.add(id);
    out.push({ id, a: k, b: n, dir });
  }
  return out;
}
export const BETWEEN = betweenSlots();
export const isBetween = (id) => BETWEEN.some((s) => s.id === id);
export const betweenPair = (id) => { const s = BETWEEN.find((x) => x.id === id); return s ? [s.a, s.b] : null; };

// What can be founded in the in-between (names, not currencies — imagination is the resource)
export const SITE_KINDS = {
  dimension: { n: 'New Dimension',          e: '🌀', d: 'A pocket reality with its own sky, reached by a shimmering door.' },
  floating:  { n: 'Floating Kingdom',       e: '☁️', d: 'Towers and gardens drifting high above the borderland.' },
  valley:    { n: 'Hidden Valley',          e: '🏞️', d: 'A sheltered valley nobody mapped — until now.' },
  deep:      { n: 'Underground Civilisation', e: '🕳️', d: 'Glowing halls and a hidden people far below the roots.' },
  forest:    { n: 'Magical Forest',         e: '🌳', d: 'Living woods that rearrange themselves when you look away.' },
  colossus:  { n: 'Enormous Structure',     e: '🗼', d: 'A tower, wall or monument that can be seen from three territories away.' },
  passage:   { n: 'Secret Passage',         e: '🛤️', d: 'An alternative route linking the two territories. (Only you and your allies know it.)' },
};
export const SITE_CAP = 3;          // sites per borderland slot
export const SITE_AP = 4;           // energy to found one

/* ------------------------------------------------------------------ */
/*  Art registry — everything points at /assets                        */
/* ------------------------------------------------------------------ */
export const territoryArt = (k, ext = 'webp') => `territories/${k.toLowerCase()}.${ext}`;
export const territoryThumb = (k) => `territories/${k.toLowerCase()}-thumb.webp`;
export const heroArt = (race) => `heroes/${race}.webp`;


export const CREATURE_ART = {
  dragon: 'creatures/dragon.webp', giant: 'npc/stone-druid.webp', phoenix: 'vfx/fireball.webp', wolf: 'creatures/wolf.webp',
  treant: 'npc/dryad.webp', troll: 'creatures/troll.webp', golem: 'creatures/golem.webp', griffin: 'creatures/griffin.webp',
  bear: 'creatures/bear.webp', serpent: 'creatures/sea-serpent.webp', mantis: 'creatures/mantis.webp',
};
export const STRUCT_ART = {
  castle: 'props/castle.webp', banner: 'props/last-key.webp', tower: 'props/watchtower.webp', wall: 'props/wall-tower.webp', farm: 'props/cottage.webp',
  sawmill: 'props/log.webp', mine: 'props/rock-arch.webp', shrine: 'props/shrine.webp', market: 'props/tudor-house.webp', barracks: 'props/gatehouse.webp',
  bridge: 'props/stone-bridge.webp', portal: 'vfx/portal.webp', roost: 'props/cliff-rock.webp',
};
export const guideArt = 'npc/archivist.webp';
export const keyArt = 'props/last-key.webp';

/* quick lookups */
export const terrainOf = (k) => WORLD[k].terrain;
export const nameOf = (k) => WORLD[k].name;
export { ROWS, KEYS, POS };
