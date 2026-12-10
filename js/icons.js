/* Zeetapee icon set: one consistent line-icon family in place of emoji.
 * - icon(name) returns inline SVG markup.
 * - installIcons() makes every innerHTML assignment swap known emoji for icons and drop the rest,
 *   so the whole interface (including data tables written with emoji) renders as quiet gold line-art.
 */
const P = {
  sword: 'M20 4 9 15M16 4h4v4M7 13l4 4M8 16l-4 4',
  magic: 'M12 3c.8 4.5 2.5 6.2 7 7-4.5.8-6.2 2.5-7 7-.8-4.5-2.5-6.2-7-7 4.5-.8 6.2-2.5 7-7zM19 16v4M17 18h4',
  build: 'M14 4l6 6-3 3-6-6zM12 8 4 16l3 3 8-8',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  cave: 'M3 20c0-9 3-14 9-14s9 5 9 14M8 20c0-4 1.5-6 4-6s4 2 4 6',
  flame: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-9z',
  castle: 'M4 20V7l2 1.5V7h2v1.5L10 7v1.5h4V7l2 1.5V7h2v1.5L20 7v13zM10 20v-4a2 2 0 0 1 4 0v4',
  tree: 'M12 3 6 12h3l-3 5h12l-3-5h3zM12 17v4',
  golem: 'M9 3h6v5H9zM6 8h12v7H6zM9 15v6M15 15v6M3 9v5M21 9v5',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
  portal: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11.2a.8.8 0 1 0 0 1.6',
  wing: 'M3 8c4-1 7 0 9 3 2-3 5-4 9-3-1 5-4 8-9 9-5-1-8-4-9-9zM12 11v9',
  scroll: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 0 2 2H9a2 2 0 0 1-2-2zM7 4a2 2 0 0 0-2 2v1h2M11 9h5M11 13h5',
  gem: 'M6 4h12l3 5-9 11L3 9zM3 9h18M9 4l-1 5 4 11M15 4l1 5-4 11',
  hat: 'M12 3l6 14H6zM3 17h18M10 11h4',
  wave: 'M3 9c3-3 6 3 9 0s6-3 9 0M3 15c3-3 6 3 9 0s6-3 9 0',
  tent: 'M3 20 12 5l9 15zM12 20v-6M9 20l3-6 3 6',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  bridge: 'M3 15h18M5 15v-3a7 7 0 0 1 14 0v3M8 15v3M12 15v3M16 15v3',
  pick: 'M4 10c2-4 14-4 16 0M12 7v14',
  house: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  trap: 'M3 17h18M5 17l2-9M12 17V6M19 17l-2-9',
  door: 'M6 21V4h12v17M3 21h18M14 12v.1',
  rock: 'M4 17l3-8 6-3 6 5 1 6zM7 9l4 4 8-2',
  mountain: 'M2 20 9 7l4 6 3-4 6 11z',
  flag: 'M6 21V4M6 5h12l-3 4 3 4H6',
  log: 'M4 8a2.5 4 0 1 0 0 8 2.5 4 0 1 0 0-8M4 8h14a2.5 4 0 0 1 0 8H4',
  snow: 'M12 3v18M4 7.5l16 9M4 16.5l16-9',
  skull: 'M5 11a7 7 0 0 1 14 0v4h-3v4H8v-4H5zM9.5 12v.1M14.5 12v.1',
  paw: 'M7 10.5a1.6 2.2 0 1 0 .01 0M12 7.5a1.6 2.2 0 1 0 .01 0M17 10.5a1.6 2.2 0 1 0 .01 0M12 13c-3 0-5 3-5 5 0 2 2 2 5 1 3 1 5 1 5-1 0-2-2-5-5-5z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  check: 'M4 12l5 5L20 6',
  cross: 'M5 5l14 14M19 5 5 19',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 .01 0',
  search: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM16 16l5 5',
  people: 'M9 8a3.5 3.5 0 1 0 .01 0M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3 3 0 0 1 0 6M18 14c3 .5 4 3 4 6',
  pin: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 7.5a2.5 2.5 0 1 0 .01 0',
  keyboard: 'M2 6h20v12H2zM6 10h.1M10 10h.1M14 10h.1M18 10h.1M7 14h10',
  refresh: 'M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4',
  heart: 'M12 20S3 14 3 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9 2.5C21 14 12 20 12 20z',
  chat: 'M4 5h16v11H9l-5 4z',
  bow: 'M6 3c8 3 8 15 0 18M6 3v18M6 12h14M17 9l3 3-3 3',
  knight: 'M7 21V12l3-3-2-4 4 1 3 2 3 3-2 3-3-1v8',
  temple: 'M3 9l9-5 9 5zM5 9v9M9 9v9M15 9v9M19 9v9M3 20h18',
  tower: 'M8 21V6h8v15M6 6h12M8 3v3M12 3v3M16 3v3M11 21v-4h2v4',
  gear: 'M12 9a3 3 0 1 0 .01 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7-2.5',
  warn: 'M12 3 2 21h20zM12 10v5M12 18v.1',
  help: 'M12 3a9 9 0 1 0 .01 0M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17v.1',
  wheat: 'M12 21V8M12 8c-3-1-4-3-4-5 3 1 4 3 4 5zM12 8c3-1 4-3 4-5-3 1-4 3-4 5zM12 14c-3-1-4-3-4-5M12 14c3-1 4-3 4-5',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8',
  compass: 'M12 3a9 9 0 1 0 .01 0M15.5 8.5l-2 5-5 2 2-5z',
  fog: 'M4 9h12M7 13h13M4 17h10',
  bolt: 'M13 2 5 14h6l-1 8 8-12h-6z',
  dune: 'M2 18c4-6 7-6 10-2 3-4 6-4 10 2M2 21h20',
  volcano: 'M3 21 9 9h6l6 12zM10 9c0-2 1-3 2-4 1 1 2 2 2 4M9 4l-1-1M15 4l1-1',
  snake: 'M6 20c-2-3 0-5 3-5s5-1 5-4-3-4-5-3 -1-4 3-4 7 2 7 6',
  hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-5-2-6-5l-1-4a1.5 1.5 0 0 1 3-.5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  mark: 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z',
  lotus: 'M12 20c-4 0-7-3-8-7 3 0 5 1 6 3-1-4 0-8 2-11 2 3 3 7 2 11 1-2 3-3 6-3-1 4-4 7-8 7z',
  boat: 'M3 15h18l-3 5H6zM12 15V4l6 8h-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  send: 'M4 12 20 4l-6 16-3-7z',
  hourglass: 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9',
};
const GROUPS = {
  sword: '⚔🗡💥🔪', magic: '✨🔮🌟💫🎲🎁🪄', build: '🏗⚒⚙🔨🛠', link: '🤝🕊💞', cave: '🕳', flame: '🔥☄💢🩸🌅', volcano: '🌋',
  castle: '🏰🏯🏛', tree: '🌲🌳🌿🍀🌴🌱🍄', golem: '🗿🗽🤖', shield: '🛡', portal: '🌀', wing: '🐉🐲🦖🦅🦉🪽🐦🦇🪺', scroll: '📜📖📋📤📝✍',
  gem: '🪙💎', hat: '🧙🧝🧞🧛🎓', wave: '🌊💧🌧⛈☔🦑🐙🦪🪷', tent: '⛺🏕', star: '⭐🎖', bridge: '🌉🛤', pick: '⛏🪓', house: '🏘🏠🏡🛖🏪🏞',
  crown: '👑', trap: '🪤', door: '🚪', rock: '🪨🧱', mountain: '⛰🏔', flag: '🚩🏁🏳', log: '🪵', snow: '❄🧊☁', skull: '💀☠👻🧟😈👾👹🧌🤡',
  paw: '🐺🐻🕷🐍🦊🐸🦁🦄🦂🐎🐗🦌🐀', map: '🗺🌍🌐', check: '✔✅', cross: '❌🚫✕✖', eye: '👁🔎', search: '🔍', people: '👥👤🙋🦸🧑🧔🗣',
  pin: '📍⌖', keyboard: '⌨', refresh: '🔄', heart: '❤💊', chat: '💬', bow: '🏹', knight: '🐴', temple: '🛕', tower: '🗼', gear: '⚙',
  lock: '🔒🔐', unlock: '🔓', warn: '⚠', help: '❓❔', wheat: '🌾🚜', trophy: '🏆', compass: '🧭', fog: '🌫', dune: '🏜', snake: '🐍', hand: '✋', mark: '✦◈', lotus: '🪷',
  boat: '⛵🚢',
};
const MAP = new Map();
for (const [n, s] of Object.entries(GROUPS)) for (const ch of Array.from(s)) MAP.set(ch, n);

export const hasIcon = (n) => !!P[n];
export function icon(name, cls = '') {
  const d = P[name] || P.mark;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
}
const RX = /(?:\p{Extended_Pictographic}|[✕✖✦✨⭐⬆⬇⬅➡➔⚡])(?:️|‍\p{Extended_Pictographic}️?)*/gu;
const KEYCAP = /[0-9#*]️?⃣/g;
/** Replace emoji in a string of HTML text nodes with icons (tags/attributes untouched). */
export function iconify(html) {
  if (!html || typeof html !== 'string') return html;
  if (!/[^\x00- ]/.test(html)) return html;
  return html.replace(/(<[^>]*>)|([^<]+)/g, (m, tag, text) => {
    if (tag) return tag;
    return text.replace(KEYCAP, '').replace(RX, (e) => {
      const c = e.replace(/️/g, '').replace(/‍.*/u, '');
      const first = Array.from(c)[0];
      const n = MAP.get(first);
      if ('⚡⬆⬇⬅➡'.includes(first)) return '';
      return n ? icon(n) : '';
    });
  });
}
/** Plain-text version (no icons) for toasts, canvas labels and the feed. */
export const plain = (m) => String(m == null ? '' : m).replace(KEYCAP, '').replace(RX, '').replace(/️/g, '').replace(/[ \t]{2,}/g, ' ').replace(/^\s+|\s+$/g, '');

let installed = false;
export function installIcons() {
  if (installed || typeof Element === 'undefined') return; installed = true;
  const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) { d.set.call(this, iconify(v)); } });
  const t = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  Object.defineProperty(Node.prototype, 'textContent', { configurable: true, get: t.get, set(v) { t.set.call(this, typeof v === 'string' ? plain(v) : v); } });
}
