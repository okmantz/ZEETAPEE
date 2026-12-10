// Zeetapee shared 3D model kit — procedural low-poly art used by the map AND the explorer.
// Swap any builder for a loaded .glb later; nothing else needs to change.
import * as THREE from 'three';
import { plain } from './icons.js';
import { bCreatureSpec, bStructSpec } from './synth3d.js'; // imagined things (circular on purpose: only used at call time)

/* ---------- caches & tiny helpers ---------- */
const geoC = {}, matC = {}, lblC = {};
export const geo = (k, f) => geoC[k] || (geoC[k] = f());
export const mat = (color, o = {}) => { const k = color + JSON.stringify(o); return matC[k] || (matC[k] = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0.05, ...o })); };
export const glow = (color, o = {}) => mat(color, { emissive: color, emissiveIntensity: 0.9, ...o });
export const BOX = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const CYL = (a, b, h, s = 8) => geo(`c${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
export const CONE = (r, h, s = 7) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
export const SPH = (r, w = 8, h = 6) => geo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
export const ICO = (r, d = 0) => geo(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
export const TOR = (r, t) => geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 6, 20));
export function mesh(g, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
}
export function srand(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; }; }

export function label(text, { fs = 54, color = '#fff', bg = 'rgba(10,14,30,.62)', pad = 22, scale = 0.011 } = {}) {
  text = plain(text);
  const key = text + color + fs + bg;
  if (!lblC[key]) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const font = `700 ${fs}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    x.font = font; const w = Math.ceil(x.measureText(text).width) + pad * 2, h = fs + pad;
    c.width = w; c.height = h; x.font = font; x.textBaseline = 'middle';
    if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, h, h / 2); x.fill(); }
    x.fillStyle = color; x.fillText(text, pad, h / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    lblC[key] = { t, w, h };
  }
  const { t, w, h } = lblC[key];
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  sp.scale.set(w * scale, h * scale, 1); sp.renderOrder = 20; return sp;
}

/* ---------- procedural models ---------- */
export function flag(color, h = 0.7) {
  const g = new THREE.Group();
  g.add(mesh(CYL(0.025, 0.025, h, 5), mat(0x6b5b4a), 0, h / 2, 0));
  g.add(mesh(BOX(0.34, 0.2, 0.02), mat(new THREE.Color(color).getHex(), { emissive: new THREE.Color(color).getHex(), emissiveIntensity: 0.25 }), 0.18, h - 0.1, 0));
  return g;
}
export const stoneM = () => mat(0xc4c7d4), roofM = (c) => mat(new THREE.Color(c).getHex()), woodM = () => mat(0x8a5a35);

export function bStruct(k, def, col) {
  if (def && def.sp) return bStructSpec(def.sp, def);
  const g = new THREE.Group();
  if (def && def.custom) {
    g.add(mesh(CYL(0.4, 0.5, 0.2, 8), mat(0x3a3f5c), 0, 0.1, 0));
    g.add(mesh(ICO(0.34, 0), glow(new THREE.Color(def.color || col).getHex(), { transparent: true, opacity: 0.85 }), 0, 0.75, 0)).name = 'spin';
    const l = label(def.e || '✨', { fs: 64, bg: null, scale: 0.008 }); l.position.y = 1.35; g.add(l);
    return g;
  }
  switch (k) {
    case 'castle': {
      g.add(mesh(BOX(1.1, 0.5, 1.1), stoneM(), 0, 0.25, 0));
      for (const [x, z] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { g.add(mesh(CYL(0.17, 0.2, 0.9, 7), stoneM(), x, 0.45, z)); g.add(mesh(CONE(0.24, 0.35, 7), roofM(col), x, 1.1, z)); }
      g.add(mesh(BOX(0.5, 0.6, 0.5), stoneM(), 0, 0.8, 0)); g.add(mesh(CONE(0.42, 0.45, 4), roofM(col), 0, 1.35, 0));
      g.add(mesh(BOX(0.22, 0.3, 0.05), mat(0x3b2a1a), 0, 0.15, 0.56)); const f = flag(col, 0.55); f.position.set(0, 1.55, 0); g.add(f); break;
    }
    case 'tower': g.add(mesh(CYL(0.28, 0.36, 1.2, 8), stoneM(), 0, 0.6, 0)); g.add(mesh(CYL(0.4, 0.3, 0.2, 8), stoneM(), 0, 1.25, 0)); g.add(mesh(CONE(0.42, 0.5, 8), roofM(col), 0, 1.6, 0)); break;
    case 'wall': for (let i = -2; i <= 2; i++) g.add(mesh(BOX(0.22, 0.55, 0.24), stoneM(), i * 0.24, 0.28, 0)); g.add(mesh(BOX(1.2, 0.38, 0.22), stoneM(), 0, 0.19, 0)); break;
    case 'farm': { g.add(mesh(BOX(1.1, 0.05, 0.9), mat(0x9a6b3a), 0, 0.03, 0.1, false)); for (let i = 0; i < 4; i++) g.add(mesh(BOX(1.0, 0.08, 0.1), mat(0xe8c547), 0, 0.09, -0.15 + i * 0.22, false)); g.add(mesh(BOX(0.4, 0.3, 0.35), mat(0xb5453a), -0.3, 0.2, -0.45)); g.add(mesh(CONE(0.34, 0.22, 4), woodM(), -0.3, 0.46, -0.45)); break; }
    case 'sawmill': g.add(mesh(BOX(0.7, 0.35, 0.5), woodM(), 0, 0.18, 0)); g.add(mesh(BOX(0.8, 0.08, 0.6), roofM(col), 0, 0.42, 0)); for (let i = 0; i < 3; i++) g.add(mesh(CYL(0.08, 0.08, 0.5, 6), mat(0xa57045), 0.45, 0.1 + (i % 2) * 0.16, -0.2 + i * 0.2)).rotation.z = Math.PI / 2; break;
    case 'mine': g.add(mesh(BOX(0.8, 0.6, 0.5), mat(0x7a7a88), 0, 0.3, 0)); g.add(mesh(BOX(0.36, 0.42, 0.06), mat(0x14121a), 0, 0.22, 0.27)); g.add(mesh(BOX(0.5, 0.1, 0.12), woodM(), 0, 0.5, 0.29)); g.add(mesh(ICO(0.12), glow(0x6be4ff), 0.5, 0.12, 0.3)); break;
    case 'shrine': for (const x of [-0.3, 0.3]) g.add(mesh(CYL(0.08, 0.1, 0.8, 6), mat(0xe9e3ff), x, 0.4, 0)); g.add(mesh(BOX(0.9, 0.1, 0.35), mat(0xe9e3ff), 0, 0.85, 0)); g.add(mesh(ICO(0.17, 1), glow(0xb388ff), 0, 0.55, 0)).name = 'spin'; break;
    case 'market': for (const [x, c] of [[-0.3, 0xe85d75], [0.3, 0x4cc9f0]]) { g.add(mesh(BOX(0.45, 0.3, 0.4), woodM(), x, 0.15, 0)); g.add(mesh(BOX(0.55, 0.06, 0.5), mat(c), x, 0.7, 0)); for (const dx of [-0.22, 0.22]) g.add(mesh(CYL(0.025, 0.025, 0.5, 4), woodM(), x + dx, 0.45, 0.2)); } break;
    case 'barracks': g.add(mesh(BOX(1.1, 0.4, 0.55), woodM(), 0, 0.2, 0)); g.add(mesh(CONE(0.7, 0.4, 4), roofM(col), 0, 0.6, 0)).rotation.y = Math.PI / 4; { const f = flag(col, 0.9); f.position.set(0.5, 0, 0.3); g.add(f); } break;
    case 'bridge': for (let i = -4; i <= 4; i++) g.add(mesh(BOX(0.22, 0.06, 1.0), woodM(), i * 0.24, 0.0, 0, false)); for (const z of [-0.5, 0.5]) g.add(mesh(BOX(2.0, 0.08, 0.06), mat(0x6b4426), 0, 0.12, z)); break;
    case 'portal': g.add(mesh(TOR(0.5, 0.09), glow(0x9b6bff), 0, 0.65, 0)).name = 'spin2'; g.add(mesh(CYL(0.42, 0.45, 0.1, 10), stoneM(), 0, 0.05, 0)); g.add(mesh(CYL(0.4, 0.4, 0.02, 16), glow(0x7b3cff, { transparent: true, opacity: 0.55 }), 0, 0.65, 0)).rotation.x = Math.PI / 2; break;
    case 'banner': g.add(mesh(CYL(0.3, 0.38, 0.14, 8), stoneM(), 0, 0.07, 0)); g.add(mesh(CYL(0.035, 0.035, 1.5, 6), woodM(), 0, 0.85, 0)); { const f = flag(col, 1.3); f.position.set(0, 0.1, 0); f.scale.setScalar(1.15); g.add(f); } break;
    case 'roost': g.add(mesh(CONE(0.5, 1.0, 6), mat(0x6e6a7c), 0, 0.5, 0)); g.add(mesh(TOR(0.34, 0.1), mat(0x7a5a2a), 0, 1.0, 0)).rotation.x = Math.PI / 2; g.add(mesh(SPH(0.12), glow(0xffb347), 0, 1.05, 0)); break;
    default: g.add(mesh(BOX(0.5, 0.5, 0.5), mat(0xcccccc), 0, 0.25, 0));
  }
  return g;
}

export function wingGeo() {
  return geo('wing', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.5, 0.55); s.lineTo(1.2, 0.35); s.lineTo(0.95, 0.1); s.lineTo(1.1, -0.2); s.lineTo(0.6, -0.05); s.lineTo(0.35, -0.3); s.lineTo(0, 0); return new THREE.ShapeGeometry(s); });
}
export function wings(color, size = 1) {
  const g = new THREE.Group(); const m = mat(color, { side: THREE.DoubleSide });
  const mk = (sx) => { const p = new THREE.Group(); const w = new THREE.Mesh(wingGeo(), m); w.rotation.x = -Math.PI / 2 + 0.3; w.castShadow = true; p.add(w); p.scale.set(sx * size, size, size); return p; };
  const l = mk(1), r = mk(-1); g.add(l, r); g.userData.wings = [l, r]; return g;
}

export function bCreature(k, def, tint) {
  if (def && def.sp) return bCreatureSpec(def.sp, def);
  const g = new THREE.Group();
  const fly = (def && def.fly) || k === 'dragon' || k === 'phoenix';
  if (def && def.custom) {
    const c = new THREE.Color(def.color || tint || '#b388ff').getHex();
    g.add(mesh(ICO(0.38, 1), mat(c), 0, 0.5, 0)); g.add(mesh(SPH(0.07), glow(0xffffff), 0.14, 0.62, 0.3)); g.add(mesh(SPH(0.07), glow(0xffffff), -0.14, 0.62, 0.3));
    if (fly) { const w = wings(c, 0.7); w.position.y = 0.6; g.add(w); g.userData.wings = w.userData.wings; }
    const l = label(def.e || '✨', { fs: 60, bg: null, scale: 0.008 }); l.position.y = 1.35; g.add(l); return g;
  }
  switch (k) {
    case 'dragon': case 'phoenix': {
      const phx = k === 'phoenix';
      const body = phx ? 0xff7a1a : 0x2f9e74, belly = phx ? 0xffc14a : 0xd9e86b;
      const b = mesh(SPH(0.5, 8, 6), mat(body), 0, 0.75, 0); b.scale.set(0.7, 0.55, 1.2); g.add(b);
      g.add(mesh(SPH(0.4, 8, 6), mat(belly), 0, 0.62, 0.05)).scale.set(0.6, 0.4, 1.0);
      const neck = mesh(CYL(0.12, 0.18, 0.7, 6), mat(body), 0, 1.15, 0.55); neck.rotation.x = 0.5; g.add(neck);
      const head = mesh(CONE(0.17, 0.5, 5), mat(body), 0, 1.5, 0.85); head.rotation.x = Math.PI / 2 + 0.2; g.add(head);
      for (const x of [-0.08, 0.08]) { g.add(mesh(SPH(0.05), glow(phx ? 0xffffaa : 0xff3b3b), x, 1.55, 0.82)); g.add(mesh(CONE(0.04, 0.25, 4), mat(0xf5ecd0), x * 1.8, 1.7, 0.7)).rotation.x = -0.5; }
      const tail = mesh(CONE(0.2, 1.1, 6), mat(body), 0, 0.7, -0.95); tail.rotation.x = -Math.PI / 2 - 0.15; g.add(tail);
      if (phx) for (let i = 0; i < 3; i++) { const f = mesh(CONE(0.1, 0.8, 5), glow(0xffd23f), (i - 1) * 0.2, 0.7 + i * 0.05, -1.3); f.rotation.x = -Math.PI / 2; g.add(f); }
      else for (let i = 0; i < 5; i++) g.add(mesh(CONE(0.07, 0.2, 4), mat(0xb8412e), 0, 1.0 - i * 0.02, 0.5 - i * 0.3));
      const w = wings(phx ? 0xff9a3a : 0x1f7a5a, 1.0); w.position.set(0, 0.95, 0.1); g.add(w); g.userData.wings = w.userData.wings;
      if (!phx) for (const x of [-0.3, 0.3]) g.add(mesh(CYL(0.09, 0.07, 0.4, 5), mat(body), x, 0.3, 0.3));
      g.scale.setScalar(0.95); break;
    }
    case 'giant': case 'troll': {
      const skin = k === 'giant' ? 0xb98768 : 0x5e8c4a, cloth = k === 'giant' ? 0x6b4e9e : 0x4a3b2a;
      for (const x of [-0.25, 0.25]) g.add(mesh(BOX(0.3, 0.8, 0.32), mat(cloth), x, 0.4, 0));
      g.add(mesh(BOX(0.85, 0.9, 0.5), mat(skin), 0, 1.2, 0));
      g.add(mesh(BOX(0.9, 0.3, 0.55), mat(cloth), 0, 0.85, 0));
      for (const x of [-0.6, 0.6]) g.add(mesh(BOX(0.25, 0.8, 0.28), mat(skin), x, 1.1, 0.05));
      g.add(mesh(SPH(0.28), mat(skin), 0, 1.9, 0.05));
      for (const x of [-0.1, 0.1]) g.add(mesh(SPH(0.05), glow(0xffe28a), x, 1.95, 0.3));
      const club = mesh(CYL(0.12, 0.2, 1.1, 6), mat(0x6b4426), 0.75, 1.0, 0.35); club.rotation.z = -0.4; g.add(club);
      g.scale.setScalar(k === 'troll' ? 0.72 : 0.78); break;
    }
    case 'wolf': for (let i = 0; i < 3; i++) { const w = new THREE.Group(); w.add(mesh(BOX(0.28, 0.24, 0.6), mat(0x8e8e9a), 0, 0.3, 0)); w.add(mesh(BOX(0.2, 0.2, 0.26), mat(0x8e8e9a), 0, 0.38, 0.38)); for (const x of [-0.07, 0.07]) { w.add(mesh(CONE(0.05, 0.12, 4), mat(0x6c6c78), x, 0.54, 0.34)); w.add(mesh(SPH(0.03), glow(0xff6b6b), x, 0.42, 0.5)); } w.add(mesh(CONE(0.07, 0.4, 4), mat(0x8e8e9a), 0, 0.34, -0.45)).rotation.x = -2; w.position.set((i - 1) * 0.55, 0, (i % 2) * 0.3 - 0.15); w.rotation.y = (i - 1) * 0.5; g.add(w); } break;
    case 'treant': g.scale.setScalar(0.8); g.add(mesh(CYL(0.35, 0.5, 1.4, 7), mat(0x6b4426), 0, 0.7, 0)); for (const [x, y, z, r] of [[0, 1.7, 0, 0.7], [-0.5, 1.4, 0.1, 0.45], [0.5, 1.45, -0.1, 0.45]]) g.add(mesh(ICO(r, 1), mat(0x3f9e4a), x, y, z)); for (const x of [-0.13, 0.13]) g.add(mesh(SPH(0.06), glow(0xffe28a), x, 1.0, 0.34)); for (const x of [-0.6, 0.6]) { const a = mesh(CYL(0.08, 0.12, 0.9, 5), mat(0x6b4426), x, 0.9, 0.1); a.rotation.z = x > 0 ? -0.7 : 0.7; g.add(a); } break;
    default: g.add(mesh(ICO(0.4, 1), mat(0xaaaaaa), 0, 0.5, 0));
  }
  return g;
}

export function bPawn(color, name, emoji) {
  const g = new THREE.Group(); const c = new THREE.Color(color).getHex();
  g.add(mesh(CYL(0.28, 0.34, 0.12, 12), mat(c), 0, 0.06, 0));
  g.add(mesh(CONE(0.24, 0.62, 10), mat(c), 0, 0.43, 0));
  g.add(mesh(SPH(0.17, 10, 8), mat(0xf3d9b8), 0, 0.88, 0));
  g.add(mesh(CONE(0.2, 0.22, 6), mat(c), 0, 1.06, 0));
  const l = label(`${emoji} ${name}`, { fs: 38, scale: 0.0062 }); l.position.y = 1.5; g.add(l);
  return g;
}


/* ---------- heroes: one low-poly model per race ---------- */
const HERO = {
  elf:        { s: 1.02, w: 0.9,  skin: 0xf0d6b8, hair: 0xd9deef, cloth: 0x2f7d58, boots: 0x4a3a28, trim: 0xe9d27a },
  human:      { s: 1.0,  w: 1.0,  skin: 0xe6c2a0, hair: 0x4a3320, cloth: 0xaab2c4, boots: 0x3b3b48, trim: 0x2f5fc4 },
  dwarf:      { s: 0.82, w: 1.32, skin: 0xe0a888, hair: 0xc2571a, cloth: 0x8a6a3a, boots: 0x3a2a1a, trim: 0xd8b04a },
  tiefling:   { s: 1.0,  w: 0.95, skin: 0xc23a3a, hair: 0x1a1018, cloth: 0x8a1f2c, boots: 0x2a1a1a, trim: 0xffc24a },
  dragonborn: { s: 1.1,  w: 1.2,  skin: 0x4f8f56, hair: 0x4f8f56, cloth: 0xb8bfcc, boots: 0x4a4038, trim: 0xe6c34a },
  halfling:   { s: 0.66, w: 1.0,  skin: 0xe8c09a, hair: 0x6a4228, cloth: 0x6f8a3a, boots: 0x5a3a22, trim: 0xb9d96c },
  drow:       { s: 1.0,  w: 0.9,  skin: 0x6c7496, hair: 0xf2f2ff, cloth: 0x1b1b2a, boots: 0x121218, trim: 0xb08cff },
  orc:        { s: 1.18, w: 1.38, skin: 0x5d913c, hair: 0x1a1a12, cloth: 0x4a3b2a, boots: 0x2a2018, trim: 0xa8a8b4 },
};
export function bHero(race, color, opts = {}) {
  const sp = HERO[race] || HERO.human; const acc = new THREE.Color(color || '#ffffff').getHex();
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g); g.scale.setScalar(sp.s);
  const M2 = (c, o) => mat(c, o);
  const add = (geom, c, x, y, z, p = g, o) => { const m = mesh(geom, o ? o : M2(c), x, y, z); p.add(m); return m; };
  const W = sp.w;
  const limb = (name, x, y, len, w, c, boot) => { const p = new THREE.Group(); p.name = name; p.position.set(x, y, 0); add(BOX(w, len, w), c, 0, -len / 2, 0, p); if (boot) add(BOX(w * 1.15, 0.12, w * 1.5), boot, 0, -len + 0.04, w * 0.25, p); g.add(p); return p; };
  const legL = limb('legL', -0.15 * W, 0.58, 0.58, 0.22, sp.cloth === 0xaab2c4 ? 0x7d8598 : sp.cloth, sp.boots), legR = limb('legR', 0.15 * W, 0.58, 0.58, 0.22, sp.cloth === 0xaab2c4 ? 0x7d8598 : sp.cloth, sp.boots);
  add(BOX(0.5 * W, 0.62, 0.3 * (W > 1.2 ? 1.1 : 1)), sp.cloth, 0, 0.9, 0);                       // torso
  add(BOX(0.52 * W, 0.1, 0.32), acc, 0, 0.64, 0, g, glow(acc, { emissiveIntensity: 0.18 }));          // belt in the player's colour
  const armL = limb('armL', -0.34 * W, 1.16, 0.5, 0.17, sp.skin, null), armR = limb('armR', 0.34 * W, 1.16, 0.5, 0.17, sp.skin, null);
  add(BOX(0.24 * W, 0.2, 0.26), sp.cloth, -0.34 * W, 1.18, 0); add(BOX(0.24 * W, 0.2, 0.26), sp.cloth, 0.34 * W, 1.18, 0);  // shoulders
  const hs = race === 'halfling' ? 1.25 : 1;
  const head = new THREE.Group(); head.position.set(0, 1.42, 0); g.add(head); head.scale.setScalar(hs);
  add(SPH(0.21, 10, 8), sp.skin, 0, 0, 0, head);
  for (const x of [-0.08, 0.08]) add(SPH(0.032, 5, 4), 0, x, 0.02, 0.19, head, glow(race === 'drow' ? 0xff3030 : race === 'tiefling' ? 0xffe060 : 0x111111, { emissiveIntensity: race === 'drow' || race === 'tiefling' ? 1.4 : 0 }));
  const ears = () => { for (const x of [-1, 1]) { const e = add(CONE(0.05, 0.26, 4), sp.skin, x * 0.23, 0.04, -0.02, head); e.rotation.z = -x * 1.25; } };
  const hairBox = (w, h, d, y, z) => add(BOX(w, h, d), sp.hair, 0, y, z, head);
  switch (race) {
    case 'elf': ears(); hairBox(0.42, 0.14, 0.4, 0.14, -0.02); hairBox(0.34, 0.65, 0.1, -0.2, -0.2);
      add(BOX(0.5, 0.78, 0.05), 0x2a6a4a, 0, 0.82, -0.2);
      { const bow = add(TOR(0.42, 0.025), 0x8a5a35, 0.2, 0.98, -0.26); bow.rotation.y = Math.PI / 2; bow.scale.set(1, 1.5, 1); }
      add(CYL(0.06, 0.06, 0.5, 6), 0x6b4426, -0.2, 1.0, -0.26).rotation.z = 0.3; break;
    case 'human': hairBox(0.42, 0.12, 0.4, 0.14, -0.02);
      add(BOX(0.56, 0.9, 0.05), 0x2a56b8, 0, 0.78, -0.2);                                              // blue cape
      { const sh = add(CYL(0.26, 0.26, 0.05, 10), 0xcfd5e2, -0.5 * W, 0.92, 0.06); sh.rotation.x = Math.PI / 2; sh.rotation.z = Math.PI / 2; add(CONE(0.1, 0.18, 5), 0xd9b64a, -0.54 * W, 0.92, 0.07); }
      add(BOX(0.07, 0.8, 0.07), 0xd0d4de, 0.46 * W, 0.45, 0.04); break;
    case 'dwarf': add(BOX(0.34, 0.4, 0.16), sp.hair, 0, -0.26, 0.17, head); add(CONE(0.17, 0.3, 5), sp.hair, 0, -0.55, 0.16, head).rotation.x = Math.PI;
      add(SPH(0.24, 8, 6, 0), 0x8a6a3a, 0, 0.1, 0, head, M2(0x8a6a3a)).scale.set(1, 0.7, 1);
      { const ax = add(CYL(0.03, 0.03, 0.9, 5), 0x6b4426, 0.5 * W, 0.7, 0.1); ax.rotation.x = 0.3; add(BOX(0.34, 0.26, 0.05), 0xb8bcc8, 0.5 * W, 1.12, 0.22); } break;
    case 'tiefling': for (const x of [-1, 1]) { const h = add(CONE(0.06, 0.4, 5), 0x1a1018, x * 0.13, 0.28, 0, head); h.rotation.z = -x * 0.55; h.rotation.x = -0.15; }
      hairBox(0.4, 0.14, 0.4, 0.12, -0.03); ears();
      for (let i = 0; i < 4; i++) add(CYL(0.035 - i * 0.004, 0.04 - i * 0.004, 0.22, 5), 0xc23a3a, 0, 0.5 - i * 0.02, -0.22 - i * 0.18).rotation.x = 1.0 + i * 0.1;
      add(CONE(0.05, 0.14, 4), 0x1a1018, 0, 0.45, -0.95).rotation.x = -Math.PI / 2;
      add(SPH(0.14, 8, 6), 0, -0.5 * W, 0.78, 0.2, g, glow(0xffb02a, { emissiveIntensity: 1.6 })).name = 'orb'; break;
    case 'dragonborn': add(BOX(0.2, 0.15, 0.24), sp.skin, 0, -0.04, 0.22, head); for (const x of [-1, 1]) add(CONE(0.045, 0.22, 4), 0xe6c34a, x * 0.12, 0.22, -0.08, head).rotation.x = -0.5;
      for (let i = 0; i < 3; i++) add(CONE(0.045, 0.12, 4), 0x2e6a3a, 0, 0.14 - i * 0.14, -0.2, head).rotation.x = -1.2;
      for (let i = 0; i < 4; i++) add(CYL(0.12 - i * 0.025, 0.14 - i * 0.025, 0.28, 6), 0x4f8f56, 0, 0.45 - i * 0.03, -0.22 - i * 0.22).rotation.x = Math.PI / 2 - 0.1;
      add(BOX(0.6 * W, 0.12, 0.34), 0xe6c34a, 0, 1.22, 0); break;
    case 'halfling': for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; add(SPH(0.09, 5, 4), sp.hair, Math.cos(a) * 0.15, 0.14 + (i % 2) * 0.03, Math.sin(a) * 0.15, head); }
      add(SPH(0.15, 6, 5), sp.hair, 0, 0.22, 0, head); ears();
      add(BOX(0.52, 0.7, 0.05), 0x3f6f2a, 0, 0.8, -0.2); add(BOX(0.3, 0.3, 0.18), 0x7a5230, 0, 0.9, -0.3);
      add(BOX(0.05, 0.4, 0.04), 0xcfd5e2, 0.5 * W, 0.5, 0.1); break;
    case 'drow': ears(); hairBox(0.4, 0.12, 0.4, 0.14, -0.02); hairBox(0.36, 0.95, 0.08, -0.38, -0.2);
      add(BOX(0.56, 0.95, 0.05), 0x15151f, 0, 0.74, -0.2); add(BOX(0.58, 0.07, 0.07), sp.trim, 0, 1.2, -0.2, g, glow(sp.trim, { emissiveIntensity: 0.7 }));
      { const sw = add(BOX(0.07, 1.1, 0.04), 0xaab0c8, 0.2 * W, 1.05, -0.28); sw.rotation.z = -0.55; add(BOX(0.4, 0.06, 0.06), 0x15151f, 0.2 * W, 1.0, -0.28).rotation.z = -0.55; }
      add(BOX(0.52 * W, 0.62, 0.32), 0x1b1b2a, 0, 0.9, 0); for (const x of [-1, 1]) add(CONE(0.1, 0.22, 4), 0x2a2a3a, x * 0.34 * W, 1.34, 0); break;
    case 'orc': for (const x of [-1, 1]) add(CONE(0.03, 0.12, 4), 0xf2ecd2, x * 0.08, -0.1, 0.17, head);
      add(SPH(0.235, 8, 6), 0x3a3a44, 0, 0.1, -0.01, head).scale.set(1, 0.65, 1);
      for (const x of [-1, 1]) { const h = add(CONE(0.05, 0.32, 5), 0xe0d09a, x * 0.22, 0.16, 0, head); h.rotation.z = -x * 1.1; }
      for (const x of [-1, 1]) add(CONE(0.12, 0.26, 5), 0x6a6a78, x * 0.38 * W, 1.34, 0); add(SPH(0.09, 6, 5), 0xe0d09a, 0, 0.66, 0.2); break;
    default: break;
  }
  g.userData.limbs = { legL, legR, armL, armR };
  root.userData.limbs = g.userData.limbs; root.userData.scale = sp.s;
  if (opts.name !== undefined) { const l = label(`${opts.emoji || ''} ${opts.name}`.trim(), { fs: 38, scale: 0.0062 }); l.position.y = 1.95 * sp.s + 0.25; root.add(l); root.userData.label = l; }
  return root;
}
