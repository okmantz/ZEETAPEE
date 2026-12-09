// Zeetapee 3D world — renders the keyboard realm with Three.js (procedural low-poly art).
// Drop-in upgrade path: replace any builder below with a loaded .glb model later.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { KEYS, POS, START, GOAL, neighbors, TERRAIN, STRUCTS, UNITS, CREATURES } from './data.js';

const S = 2.6;           // distance between key centers
const TILE = 2.3;        // key size
const SLOTS = [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]];
const tilePos = (k) => new THREE.Vector3(POS[k].c * S, 0, POS[k].r * S);

/* ---------- caches & tiny helpers ---------- */
const geoC = {}, matC = {}, lblC = {};
const geo = (k, f) => geoC[k] || (geoC[k] = f());
const mat = (color, o = {}) => { const k = color + JSON.stringify(o); return matC[k] || (matC[k] = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0.05, ...o })); };
const glow = (color, o = {}) => mat(color, { emissive: color, emissiveIntensity: 0.9, ...o });
const BOX = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const CYL = (a, b, h, s = 8) => geo(`c${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const CONE = (r, h, s = 7) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
const SPH = (r, w = 8, h = 6) => geo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const ICO = (r, d = 0) => geo(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
const TOR = (r, t) => geo(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 6, 20));
function mesh(g, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
}
function srand(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; }; }

function label(text, { fs = 54, color = '#fff', bg = 'rgba(10,14,30,.62)', pad = 22, scale = 0.011 } = {}) {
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
function flag(color, h = 0.7) {
  const g = new THREE.Group();
  g.add(mesh(CYL(0.025, 0.025, h, 5), mat(0x6b5b4a), 0, h / 2, 0));
  g.add(mesh(BOX(0.34, 0.2, 0.02), mat(new THREE.Color(color).getHex(), { emissive: new THREE.Color(color).getHex(), emissiveIntensity: 0.25 }), 0.18, h - 0.1, 0));
  return g;
}
const stoneM = () => mat(0xc4c7d4), roofM = (c) => mat(new THREE.Color(c).getHex()), woodM = () => mat(0x8a5a35);

function bStruct(k, def, col) {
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
    case 'roost': g.add(mesh(CONE(0.5, 1.0, 6), mat(0x6e6a7c), 0, 0.5, 0)); g.add(mesh(TOR(0.34, 0.1), mat(0x7a5a2a), 0, 1.0, 0)).rotation.x = Math.PI / 2; g.add(mesh(SPH(0.12), glow(0xffb347), 0, 1.05, 0)); break;
    default: g.add(mesh(BOX(0.5, 0.5, 0.5), mat(0xcccccc), 0, 0.25, 0));
  }
  return g;
}

function wingGeo() {
  return geo('wing', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.5, 0.55); s.lineTo(1.2, 0.35); s.lineTo(0.95, 0.1); s.lineTo(1.1, -0.2); s.lineTo(0.6, -0.05); s.lineTo(0.35, -0.3); s.lineTo(0, 0); return new THREE.ShapeGeometry(s); });
}
function wings(color, size = 1) {
  const g = new THREE.Group(); const m = mat(color, { side: THREE.DoubleSide });
  const mk = (sx) => { const p = new THREE.Group(); const w = new THREE.Mesh(wingGeo(), m); w.rotation.x = -Math.PI / 2 + 0.3; w.castShadow = true; p.add(w); p.scale.set(sx * size, size, size); return p; };
  const l = mk(1), r = mk(-1); g.add(l, r); g.userData.wings = [l, r]; return g;
}

function bCreature(k, def, tint) {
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

function bPawn(color, name, emoji) {
  const g = new THREE.Group(); const c = new THREE.Color(color).getHex();
  g.add(mesh(CYL(0.28, 0.34, 0.12, 12), mat(c), 0, 0.06, 0));
  g.add(mesh(CONE(0.24, 0.62, 10), mat(c), 0, 0.43, 0));
  g.add(mesh(SPH(0.17, 10, 8), mat(0xf3d9b8), 0, 0.88, 0));
  g.add(mesh(CONE(0.2, 0.22, 6), mat(c), 0, 1.06, 0));
  const l = label(`${emoji} ${name}`, { fs: 38, scale: 0.0062 }); l.position.y = 1.5; g.add(l);
  return g;
}

/* ---------- terrain decoration ---------- */
function decor(k, terrain, occupied) {
  const g = new THREE.Group(); const R = srand(k + terrain);
  const free = (x, z, r) => !occupied.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < r + 0.55);
  const spot = (n, r, f) => { let c = 0, t = 0; while (c < n && t++ < 60) { const x = (R() - 0.5) * 1.9, z = (R() - 0.5) * 1.9; if (free(x, z, r)) { f(x, z); c++; } } };
  switch (terrain) {
    case 'meadow':
      spot(9, 0.05, (x, z) => g.add(mesh(CONE(0.05, 0.22 + R() * 0.12, 4), mat(0x5fae3d), x, 0.2, z, false)));
      spot(5, 0.05, (x, z) => g.add(mesh(SPH(0.05, 5, 4), mat([0xffd23f, 0xff7b9c, 0xffffff][Math.floor(R() * 3)]), x, 0.2, z, false)));
      break;
    case 'forest':
      spot(7, 0.2, (x, z) => { const s = 0.8 + R() * 0.6; const t = new THREE.Group(); t.add(mesh(CYL(0.05, 0.07, 0.3, 5), woodM(), 0, 0.2, 0)); t.add(mesh(CONE(0.3, 0.55, 6), mat(0x2f7d3e), 0, 0.55, 0)); t.add(mesh(CONE(0.22, 0.45, 6), mat(0x3f9e4a), 0, 0.85, 0)); t.scale.setScalar(s); t.position.set(x, 0.1, z); g.add(t); });
      break;
    case 'mountain':
      for (const [x, z, s] of [[0, 0, 1.0], [-0.55, 0.3, 0.6], [0.5, -0.35, 0.55]]) if (free(x, z, 0.3 * s)) { const m = mesh(CONE(0.7 * s, 1.5 * s, 6), mat(0x8e8e9e), x, 0.8 * s, z); g.add(m); g.add(mesh(CONE(0.28 * s, 0.5 * s, 6), mat(0xffffff), x, 1.35 * s, z)); }
      break;
    case 'swamp':
      g.add(mesh(CYL(0.85, 0.85, 0.03, 12), mat(0x3d5a3a, { transparent: true, opacity: 0.9 }), 0, 0.14, 0, false));
      spot(3, 0.2, (x, z) => { g.add(mesh(CYL(0.03, 0.05, 0.7, 4), mat(0x4a3b2a), x, 0.45, z)); g.add(mesh(CONE(0.03, 0.3, 4), mat(0x4a3b2a), x + 0.12, 0.7, z)); });
      spot(4, 0.05, (x, z) => g.add(mesh(SPH(0.07, 6, 4), glow(0xb388ff, { transparent: true, opacity: 0.8 }), x, 0.25 + R() * 0.3, z, false)).name = 'bob');
      break;
    case 'desert':
      spot(3, 0.3, (x, z) => { const d = mesh(SPH(0.5, 8, 5), mat(0xe9cf88), x, 0.05, z, false); d.scale.set(1, 0.35, 0.8); g.add(d); });
      spot(2, 0.12, (x, z) => { g.add(mesh(CYL(0.06, 0.07, 0.5, 6), mat(0x3f8f4a), x, 0.35, z)); g.add(mesh(CYL(0.04, 0.04, 0.25, 5), mat(0x3f8f4a), x + 0.1, 0.4, z)).rotation.z = 0.4; });
      break;
    case 'water': break;
  }
  return g;
}

/* ================================================================ */
export class World3D {
  constructor(host, { onPick } = {}) {
    this.host = host; this.onPick = onPick || (() => {});
    this.tiles = {}; this.sigs = {}; this.monGroups = {}; this.pawns = {}; this.fxs = []; this.t0 = performance.now();
    this.hl = { sel: null, moves: [], foes: [], me: null };
    const w = host.clientWidth || 360, h = host.clientHeight || 640;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x232a5a, 40, 110);
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 200);
    this.center = new THREE.Vector3(4.5 * S, 0, 1 * S);
    this.camera.position.set(this.center.x, 15, this.center.z + 13);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, minDistance: 5, maxDistance: 34, maxPolarAngle: 1.3, minPolarAngle: 0.15, screenSpacePanning: false });
    this.controls.target.copy(this.center); this.controls.update();
    this._lights(); this._ground(); this._board(); this._particles();
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    const el = this.renderer.domElement; let down = null;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    el.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 500) this._pick(e); down = null; });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  _sky() {
    const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#0d1230'); g.addColorStop(0.5, '#2b2f6b'); g.addColorStop(0.85, '#8a5a9e'); g.addColorStop(1, '#f0a07a');
    x.fillStyle = g; x.fillRect(0, 0, 8, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  _lights() {
    this.scene.add(new THREE.HemisphereLight(0xb9c8ff, 0x3a2a4a, 0.85));
    const d = new THREE.DirectionalLight(0xfff0d0, 2.1); d.position.set(this.center.x + 10, 20, this.center.z + 6); d.target.position.copy(this.center);
    d.castShadow = true; d.shadow.mapSize.set(2048, 2048); const sc = d.shadow.camera; sc.left = -20; sc.right = 20; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 60; d.shadow.bias = -0.0006;
    this.scene.add(d, d.target); this.sun = d;
  }
  _ground() {
    const g = mesh(CYL(34, 34, 0.5, 48), mat(0x1d2352, { roughness: 1 }), this.center.x, -0.8, this.center.z, false); g.receiveShadow = true; this.scene.add(g);
    const ring = mesh(TOR(17, 0.06), glow(0x5b6cff, { transparent: true, opacity: 0.35 }), this.center.x, -0.5, this.center.z, false); ring.rotation.x = Math.PI / 2; this.scene.add(ring);
  }
  _particles() {
    const n = 140, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = this.center.x + (Math.random() - 0.5) * 34; pos[i * 3 + 1] = 0.5 + Math.random() * 6; pos[i * 3 + 2] = this.center.z + (Math.random() - 0.5) * 22; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.fireflies = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe9a8, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false }));
    this.scene.add(this.fireflies);
    const sp = new Float32Array(300 * 3); for (let i = 0; i < 300; i++) { const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 20; sp[i * 3] = Math.cos(a) * r + this.center.x; sp[i * 3 + 1] = 15 + Math.random() * 50; sp[i * 3 + 2] = Math.sin(a) * r + this.center.z; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, sizeAttenuation: true, fog: false })));
  }

  _board() {
    this.tileRoot = new THREE.Group(); this.scene.add(this.tileRoot);
    for (const k of KEYS) {
      const t = new THREE.Group(); t.position.copy(tilePos(k)); t.userData.key = k;
      t.add(mesh(BOX(TILE, 0.7, TILE), mat(0x2b3050), 0, -0.35, 0));
      const top = mesh(BOX(TILE - 0.18, 0.14, TILE - 0.18), mat(0x7fc45a), 0, 0.02, 0); top.name = 'top'; t.add(top);
      const L = label(k, { fs: 80, color: 'rgba(255,255,255,.85)', bg: null, pad: 6, scale: 0.0075 }); L.position.set(-0.78, 0.42, 0.82); L.renderOrder = 5; L.material.depthTest = true; t.add(L);
      const ov = new THREE.Mesh(geo('ov', () => new THREE.PlaneGeometry(TILE - 0.1, TILE - 0.1)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      ov.rotation.x = -Math.PI / 2; ov.position.y = 0.13; ov.name = 'ov'; ov.renderOrder = 3; t.add(ov);
      const dec = new THREE.Group(); dec.name = 'dec'; dec.position.y = 0.09; t.add(dec);
      const st = new THREE.Group(); st.name = 'st'; st.position.y = 0.09; t.add(st);
      const mo = new THREE.Group(); mo.name = 'mo'; mo.position.y = 0.09; t.add(mo);
      this.tileRoot.add(t); this.tiles[k] = t;
      if (k === START) { const r = mesh(TOR(0.9, 0.05), glow(0x6bd4ff), 0, 0.2, 0, false); r.rotation.x = Math.PI / 2; r.name = 'gate'; t.add(r); const r2 = mesh(TOR(0.65, 0.04), glow(0xffffff), 0, 0.22, 0, false); r2.rotation.x = Math.PI / 2; t.add(r2); }
      if (k === GOAL) {
        const beam = mesh(CYL(0.25, 0.7, 14, 12), glow(0xffd96b, { transparent: true, opacity: 0.18, depthWrite: false }), 0, 7, 0, false); t.add(beam); this.beam = beam;
        const key = new THREE.Group(); key.add(mesh(TOR(0.2, 0.06), glow(0xffd23f), 0, 0.2, 0)); key.add(mesh(CYL(0.05, 0.05, 0.7, 6), glow(0xffd23f), 0, -0.2, 0)); key.add(mesh(BOX(0.22, 0.08, 0.06), glow(0xffd23f), 0.12, -0.45, 0)); key.position.y = 3.0; key.name = 'lastkey'; t.add(key);
      }
    }
    // glowing ley lines between neighboring keys
    const lm = glow(0x6b7cff, { transparent: true, opacity: 0.35, emissiveIntensity: 0.6 });
    for (const k of KEYS) { const n = neighbors(k); for (const d of ['right', 'down']) if (n[d]) { const a = tilePos(k), b = tilePos(n[d]); const m = mesh(BOX(d === 'right' ? S - TILE + 0.02 : 0.1, 0.04, d === 'right' ? 0.1 : S - TILE + 0.02), lm, (a.x + b.x) / 2, 0.02, (a.z + b.z) / 2, false); this.scene.add(m); } }
  }

  /* ----- state sync ----- */
  setState(st, myId) {
    this.st = st; this.me = myId;
    const crownHolder = st.crown && st.crown.uid;
    for (const k of KEYS) {
      const r = st.regions[k], t = this.tiles[k];
      const sig = JSON.stringify([r.t, r.st.map((s) => s.k + s.by)]);
      if (this.sigs[k] !== sig) { this.sigs[k] = sig; this._rebuildTile(k, r, st); }
      const msig = JSON.stringify(r.mon.map((m) => m.k + m.id));
      if (this.sigs['m' + k] !== msig) {
        this.sigs['m' + k] = msig; const mo = t.getObjectByName('mo'); mo.clear();
        r.mon.slice(0, 3).forEach((m, i) => {
          const def = CREATURES[m.k] || st.bestiary[m.k]; const c = bCreature(m.k, def && def.custom ? def : null, '#b388ff');
          const n = Math.min(3, r.mon.length); const a = n === 1 ? 0 : (i / n) * Math.PI * 2; const rad = n === 1 ? 0 : 0.55;
          c.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad); c.userData.phase = Math.random() * 6; c.scale.multiplyScalar(n === 1 ? 1 : 0.75); mo.add(c);
          const l = label(`${(def || {}).e || '👾'}`, { fs: 40, scale: 0.007 }); l.position.y = (m.k === 'dragon' ? 2.1 : 2.3) * (n === 1 ? 1 : 0.75); c.add(l);
          if (def && def.custom) c.userData.custom = true;
        });
        if (r.mon.length) this.fx(k, 'spawn');
      }
    }
    this._syncPawns(st, myId, crownHolder);
  }

  _rebuildTile(k, r, st) {
    const t = this.tiles[k], top = t.getObjectByName('top');
    const T = TERRAIN[r.t]; top.material = mat(T.color, r.t === 'water' ? { transparent: true, opacity: 0.78, emissive: 0x1a5a9a, emissiveIntensity: 0.35, roughness: 0.2 } : {});
    top.position.y = r.t === 'water' ? -0.04 : 0.02; top.userData.water = r.t === 'water';
    const dec = t.getObjectByName('dec'); dec.clear();
    const occ = r.st.slice(0, 4).map((_, i) => SLOTS[i]);
    dec.add(decor(k, r.t, occ));
    const sg = t.getObjectByName('st'); sg.clear();
    r.st.slice(0, 4).forEach((s, i) => {
      const def = STRUCTS[s.k] || st.bestiary[s.k]; const owner = st.players[s.by]; const col = owner ? owner.color : '#cccccc';
      const o = bStruct(s.k, def && def.custom ? def : null, col);
      const bridge = s.k === 'bridge';
      o.position.set(bridge ? 0 : SLOTS[i][0], bridge ? -0.02 : 0, bridge ? 0 : SLOTS[i][1]);
      if (s.k === 'castle' && r.st.length === 1) o.position.set(0, 0, 0), o.scale.setScalar(1.25);
      const tg = (s.k === 'castle' && r.st.length === 1) ? 1.25 : 1; o.userData.target = tg; o.userData.build = 0; o.scale.setScalar(0.01);
      sg.add(o);
    });
    if (r.st.length) this.fx(k, 'build');
    if (k === GOAL) { const ml = t.getObjectByName('lastkey'); if (ml) ml.visible = true; }
  }

  _syncPawns(st, myId, crownId) {
    const at = {};
    for (const p of Object.values(st.players)) (at[p.pos] ||= []).push(p);
    for (const id of Object.keys(this.pawns)) if (!st.players[id]) { this.scene.remove(this.pawns[id].g); delete this.pawns[id]; }
    for (const p of Object.values(st.players)) {
      let pw = this.pawns[p.id];
      if (!pw) {
        const g = bPawn(p.color, p.name, p.emoji || '🙂'); const tp = tilePos(p.pos); g.position.set(tp.x, 0.1, tp.z); this.scene.add(g);
        pw = this.pawns[p.id] = { g, pos: p.pos, crown: null, amb: null, comp: null, compSig: '' };
      }
      const group = at[p.pos]; const idx = group.indexOf(p), n = group.length;
      const tp = tilePos(p.pos); const a = (idx / n) * Math.PI * 2 + 0.6; const rad = n === 1 ? 0 : 0.62;
      const tx = tp.x + Math.cos(a) * rad, tz = tp.z + Math.sin(a) * rad + (n === 1 ? 0.0 : 0);
      if (pw.pos !== p.pos) { pw.hop = 1; pw.pos = p.pos; }
      pw.target = new THREE.Vector3(tx, 0.1, tz);
      const isCrown = crownId === p.id;
      if (isCrown && !pw.crown) { pw.crown = mesh(CONE(0.22, 0.28, 5), glow(0xffd23f), 0, 1.3, 0); pw.crown.userData.crown = true; pw.g.add(pw.crown); }
      if (!isCrown && pw.crown) { pw.g.remove(pw.crown); pw.crown = null; }
      const wantAmb = p.id === myId && p.amb === p.pos;
      if (wantAmb && !pw.amb) { pw.amb = mesh(SPH(0.7, 12, 8), glow(0x7b3cff, { transparent: true, opacity: 0.22, depthWrite: false }), 0, 0.5, 0, false); pw.g.add(pw.amb); }
      if (!wantAmb && pw.amb) { pw.g.remove(pw.amb); pw.amb = null; }
      // companions (summoned creatures travel with the hero)
      const comps = Object.entries(p.army).filter(([t, c]) => c > 0 && !UNITS[t]).slice(0, 3);
      const csig = comps.map(([t]) => t).join(',');
      if (pw.compSig !== csig) {
        if (pw.comp) pw.g.remove(pw.comp); pw.compSig = csig; pw.comp = new THREE.Group();
        comps.forEach(([t], i) => { const def = CREATURES[t] || st.bestiary[t]; const c = bCreature(t, def && def.custom ? def : null, p.color); c.scale.multiplyScalar(0.42); c.userData.orbit = (i / Math.max(1, comps.length)) * Math.PI * 2; pw.comp.add(c); });
        pw.g.add(pw.comp);
      }
    }
  }

  /* ----- interaction ----- */
  highlight({ sel = null, moves = [], foes = [] } = {}) { this.hl = { sel, moves, foes }; }
  focus(key, dist) {
    const p = tilePos(key); this._focus = { to: p.clone(), t: 0, from: this.controls.target.clone(), d: dist };
  }
  focusBoard() { this._focus = { to: this.center.clone(), t: 0, from: this.controls.target.clone(), d: 36 }; }
  _pick(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
    const hits = this.ray.intersectObjects(this.tileRoot.children, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.key) o = o.parent; if (o) { this.onPick(o.userData.key); return; } }
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /* ----- effects ----- */
  fx(key, kind) {
    const p = tilePos(key); const col = { combat: 0xff5d3b, spawn: 0xb388ff, build: 0xe9cf88, spell: 0x4cc9f0, win: 0xffd23f, gather: 0x7bd88f, move: 0xffffff, fall: 0x888888 }[kind] || 0xffffff;
    const n = kind === 'win' ? 70 : kind === 'combat' ? 26 : 16;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo('spark', () => new THREE.TetrahedronGeometry(0.08)), new THREE.MeshBasicMaterial({ color: col, transparent: true }));
      m.position.set(p.x, 0.6, p.z); const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * (kind === 'win' ? 5 : 3);
      this.scene.add(m); this.fxs.push({ m, v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 3 + (kind === 'win' ? 4 : 0), Math.sin(a) * s), life: 0, max: 0.8 + Math.random() * 0.6 });
    }
    if (kind === 'spawn' || kind === 'spell' || kind === 'win') {
      const c = mesh(CYL(0.6, 0.6, 12, 14), glow(col, { transparent: true, opacity: 0.5, depthWrite: false }), p.x, 6, p.z, false);
      this.scene.add(c); this.fxs.push({ m: c, pillar: true, life: 0, max: 1.1 });
    }
    if (kind === 'combat') this.shake = 0.5;
  }

  /* ----- main loop ----- */
  _loop(now) {
    this._raf = requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000); this._last = now; const T = (now - this.t0) / 1000;
    if (this._focus) { const f = this._focus; f.t = Math.min(1, f.t + dt * 2.2); const e = 1 - Math.pow(1 - f.t, 3); const prev = this.controls.target.clone(); this.controls.target.lerpVectors(f.from, f.to, e); this.camera.position.add(this.controls.target.clone().sub(prev)); if (f.d) { const dir = this.camera.position.clone().sub(this.controls.target); const cur = dir.length(); dir.setLength(cur + (f.d - cur) * 0.08); this.camera.position.copy(this.controls.target).add(dir); } if (f.t >= 1) this._focus = null; }
    this.controls.update();
    if (this.shake > 0) { this.shake -= dt; this.camera.position.x += (Math.random() - 0.5) * 0.12 * this.shake; this.camera.position.y += (Math.random() - 0.5) * 0.12 * this.shake; }
    // tiles
    for (const k of KEYS) {
      const t = this.tiles[k]; const ov = t.getObjectByName('ov');
      let c = 0, o = 0;
      if (this.hl.moves.includes(k)) { c = 0x4cf0c8; o = 0.28 + 0.14 * Math.sin(T * 4); }
      if (this.hl.foes.includes(k)) { c = 0xff4d4d; o = 0.3 + 0.12 * Math.sin(T * 5); }
      if (this.hl.sel === k) { c = 0xffd23f; o = 0.38 + 0.1 * Math.sin(T * 3); }
      ov.material.color.setHex(c || 0xffffff); ov.material.opacity = o;
      const top = t.getObjectByName('top'); if (top.userData.water) top.position.y = -0.04 + Math.sin(T * 1.6 + POS[k].c) * 0.02;
      const sg = t.getObjectByName('st');
      for (const o2 of sg.children) {
        if (o2.userData.build !== undefined && o2.userData.build < 1) { o2.userData.build = Math.min(1, o2.userData.build + dt * 2.5); const tg = o2.userData.target || 1; const e = 1 - Math.pow(1 - o2.userData.build, 3); o2.scale.setScalar(Math.max(0.01, tg * e)); }
        o2.traverse((c3) => { if (c3.name === 'spin') c3.rotation.y += dt * 1.2; if (c3.name === 'spin2') c3.rotation.z += dt * 1.5; });
      }
      const mo = t.getObjectByName('mo');
      for (const m of mo.children) { const ph = m.userData.phase || 0; m.position.y = Math.sin(T * 1.8 + ph) * 0.05 + (m.userData.wings ? 0.35 + Math.sin(T * 2 + ph) * 0.1 : 0); const ws = m.userData.wings; if (ws) { ws[0].rotation.z = Math.sin(T * 5 + ph) * 0.45; ws[1].rotation.z = -Math.sin(T * 5 + ph) * 0.45; } m.rotation.y = Math.sin(T * 0.6 + ph) * 0.4; }
      const dc = t.getObjectByName('dec'); dc.traverse((c4) => { if (c4.name === 'bob') c4.position.y = 0.3 + Math.sin(T * 2 + c4.position.x * 9) * 0.1; });
      const gate = t.getObjectByName('gate'); if (gate) { gate.rotation.z += dt; gate.position.y = 0.2 + Math.sin(T * 2) * 0.03; }
      const lk = t.getObjectByName('lastkey'); if (lk) { lk.rotation.y += dt * 1.2; lk.position.y = 3.0 + Math.sin(T * 1.5) * 0.15; }
    }
    if (this.beam) this.beam.material.opacity = 0.14 + 0.06 * Math.sin(T * 2);
    // pawns
    for (const [id, pw] of Object.entries(this.pawns)) {
      if (!pw.target) continue;
      pw.g.position.x += (pw.target.x - pw.g.position.x) * Math.min(1, dt * 6); pw.g.position.z += (pw.target.z - pw.g.position.z) * Math.min(1, dt * 6);
      const d = Math.hypot(pw.target.x - pw.g.position.x, pw.target.z - pw.g.position.z);
      pw.g.position.y = 0.1 + Math.min(0.9, d * 0.55) + Math.sin(T * 2 + id.length) * 0.02;
      if (pw.crown) { pw.crown.rotation.y += dt * 2; pw.crown.position.y = 1.3 + Math.sin(T * 3) * 0.05; }
      if (pw.comp) pw.comp.children.forEach((c) => { c.userData.orbit += dt * 0.9; c.position.set(Math.cos(c.userData.orbit) * 0.8, 0.1 + (c.userData.wings ? 0.4 : 0), Math.sin(c.userData.orbit) * 0.8); const ws = c.userData.wings; if (ws) { ws[0].rotation.z = Math.sin(T * 6) * 0.45; ws[1].rotation.z = -Math.sin(T * 6) * 0.45; } c.rotation.y = -c.userData.orbit; });
    }
    // fx
    for (let i = this.fxs.length - 1; i >= 0; i--) {
      const f = this.fxs[i]; f.life += dt; const u = f.life / f.max;
      if (f.pillar) { f.m.material.opacity = 0.5 * (1 - u); f.m.scale.x = f.m.scale.z = 1 + u * 0.8; }
      else { f.v.y -= 9 * dt; f.m.position.addScaledVector(f.v, dt); f.m.material.opacity = 1 - u; f.m.rotation.x += dt * 8; }
      if (u >= 1) { this.scene.remove(f.m); f.m.material.dispose && !f.pillar && f.m.material.dispose(); this.fxs.splice(i, 1); }
    }
    const fp = this.fireflies.geometry.attributes.position; for (let i = 0; i < fp.count; i++) fp.setY(i, fp.getY(i) + Math.sin(T + i) * 0.003); fp.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this._raf); this.ro.disconnect(); this.controls.dispose(); this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
