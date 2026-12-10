// Zeetapee: painted figures in the 3D world.
// Every hero is the full-body painting of the race the player chose (assets/npc/*), stood upright in the scene
// as a camera-facing figure on a glowing player-coloured token. The same builder serves the world map and the explorer.
import * as THREE from 'three';
import { plain } from './icons.js';

const base = () => new URL('assets/', document.baseURI).href;
export const AVATAR_ART = {
  orc: 'npc/orc-warrior.webp', dwarf: 'npc/dwarf-smith.webp', elf: 'npc/elf-ranger.webp', drow: 'npc/drow-blade.webp',
  dragonborn: 'npc/dragonborn-knight.webp', tiefling: 'npc/tiefling-warlord.webp', halfling: 'npc/halfling-scout.webp', human: 'npc/captain.webp',
};
export const VILLAGER_ART = ['npc/wayfarer.webp', 'npc/archivist.webp', 'npc/dwarf-smith.webp', 'npc/elf-mage.webp', 'npc/halfling-scout.webp'];

const texCache = new Map(); const loader = new THREE.TextureLoader();
export function loadTex(file, onLoad) {
  let e = texCache.get(file);
  if (!e) {
    e = { tex: null, cbs: [] };
    e.tex = loader.load(base() + file, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; e.ready = true; e.cbs.forEach((f) => f(t)); e.cbs = []; });
    texCache.set(file, e);
  }
  if (onLoad) { if (e.ready) onLoad(e.tex); else e.cbs.push(onLoad); }
  return e.tex;
}
export function repeatTex(file, rx, ry) {
  const t = loader.load(base() + file); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
let blob = null;
function blobTex() {
  if (blob) return blob; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  blob = new THREE.CanvasTexture(c); return blob;
}
let glowT = null;
function glowTex() {
  if (glowT) return glowT; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.4, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glowT = new THREE.CanvasTexture(c); return glowT;
}
export { glowTex, blobTex };

/** A standing painted figure. Anchor is at its feet. */
export function figure(file, height, { alpha = 0.2 } = {}) {
  const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: alpha, depthWrite: true, color: 0xffffff });
  const s = new THREE.Sprite(mat); s.center.set(0.5, 0.02); s.userData.h = height; s.userData.aspect = 0.6;
  s.scale.set(height * 0.6, height, 1);
  loadTex(file, (t) => { mat.map = t; mat.needsUpdate = true; const a = t.image.width / t.image.height; s.userData.aspect = a; s.scale.set(height * a * (s.userData.flip || 1), height, 1); });
  return s;
}

const tagCache = new Map();
/** A crisp name plaque as a sprite (screen-constant size when `fixed`). */
export function tag(text, { color = '#ecc979', sub = '', you = false, fixed = false, k = 0.011 } = {}) {
  text = plain(text); sub = plain(sub);
  const key = [text, color, sub, you].join('|'); let e = tagCache.get(key);
  if (!e) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); const fs = 44, sfs = 26, pad = 30, dot = 14;
    x.font = `700 ${fs}px Cinzel, Georgia, serif`; const w1 = x.measureText(text).width; x.font = `600 ${sfs}px Inter, system-ui, sans-serif`; const w2 = sub ? x.measureText(sub).width : 0;
    const w = Math.ceil(Math.max(w1 + dot * 2 + 16, w2) + pad * 2), h = sub ? fs + sfs + 34 : fs + 28; c.width = w; c.height = h;
    x.fillStyle = you ? 'rgba(40,28,6,.92)' : 'rgba(12,10,28,.84)'; x.strokeStyle = you ? '#ffd86a' : color; x.lineWidth = you ? 5 : 3;
    x.beginPath(); x.roundRect(3, 3, w - 6, h - 6, 22); x.fill(); x.stroke();
    x.fillStyle = color; x.beginPath(); x.arc(pad + dot / 2, (sub ? fs / 2 + 18 : h / 2), dot / 2 + 2, 0, 6.3); x.fill();
    x.textBaseline = 'middle'; x.fillStyle = '#f6efe0'; x.font = `700 ${fs}px Cinzel, Georgia, serif`; x.fillText(text, pad + dot + 12, sub ? fs / 2 + 18 : h / 2 + 2);
    if (sub) { x.fillStyle = you ? '#ffd86a' : '#b9b3d6'; x.font = `600 ${sfs}px Inter, system-ui, sans-serif`; x.fillText(sub, pad + dot + 12, fs + sfs / 2 + 20); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; e = { t, w, h }; tagCache.set(key, e);
  }
  const m = new THREE.SpriteMaterial({ map: e.t, transparent: true, depthTest: false, sizeAttenuation: !fixed });
  const sp = new THREE.Sprite(m); sp.renderOrder = 40; sp.center.set(0.5, 0);
  const kk = fixed ? 0.00026 : k; sp.scale.set(e.w * kk, e.h * kk, 1); sp.userData.aspect = e.w / e.h; return sp;
}

/**
 * A player avatar: painted figure + token ring + (optional) light beacon + name plaque.
 * opts: { me, size, name, showTag, beacon, fixedTag }
 */
export function makeAvatar(race, color, opts = {}) {
  const size = opts.size || 2.4; const g = new THREE.Group(); const c = new THREE.Color(color || '#ffffff');
  const file = AVATAR_ART[race] || AVATAR_ART.human;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(size * 0.42, 24), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; g.add(shadow);
  const ringCol = opts.me ? new THREE.Color('#ffd86a') : c;
  const ring = new THREE.Mesh(new THREE.RingGeometry(size * 0.30, size * 0.38, 48), new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(size * 0.40, size * 0.44, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })); ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.055; g.add(ring2);
  const fig = figure(file, size); g.add(fig);
  let beam = null;
  if (opts.beacon) {
    const bh = opts.beacon === true ? size * 5 : opts.beacon;
    beam = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.08, size * 0.22, bh, 16, 1, true), new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: opts.me ? 0.2 : 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = size * 1.25 + bh / 2; g.add(beam);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: ringCol, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(size * 1.7, size * 1.7, 1); halo.position.y = size * 0.5; g.add(halo); g.userData.halo = halo;
  }
  let tg = null;
  if (opts.name && opts.showTag !== false) {
    tg = tag(opts.me ? opts.name : opts.name, { color: color || '#ecc979', sub: opts.sub || (opts.me ? 'YOU' : ''), you: !!opts.me, fixed: !!opts.fixedTag, k: size * 0.0017 });
    tg.position.y = size + 0.15; g.add(tg);
  }
  const u = g.userData; u.fig = fig; u.ring = ring; u.ring2 = ring2; u.beam = beam; u.tag = tg; u.size = size; u.flip = 1; u.me = !!opts.me;
  u.update = (T, moving = false, dirX = 0) => {
    const w = Math.sin(T * 11);
    fig.position.y = moving ? Math.abs(w) * size * 0.05 : Math.sin(T * 1.8) * size * 0.008;
    fig.material.rotation = moving ? w * 0.045 : 0;
    if (dirX > 0.12) u.flip = 1; else if (dirX < -0.12) u.flip = -1;
    fig.scale.x = Math.abs(fig.scale.x) * u.flip; 
    const pulse = 1 + Math.sin(T * 3.2) * (u.me ? 0.1 : 0.04); ring2.scale.setScalar(pulse); ring.material.opacity = u.me ? 0.7 + Math.sin(T * 3.2) * 0.25 : 0.95;
    if (beam) beam.material.opacity = (u.me ? 0.2 : 0.13) + Math.sin(T * 2.4) * 0.04;
  };
  return g;
}
/** A painted non-player figure (villager, guide…). */
export function makeFigure(file, size = 2.2) {
  const g = new THREE.Group(); const sh = new THREE.Mesh(new THREE.CircleGeometry(size * 0.36, 20), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; g.add(sh);
  const f = figure(file, size); g.add(f); g.userData.fig = f; g.userData.update = (T, _m, _d) => { f.position.y = Math.sin(T * 1.6 + g.position.x) * size * 0.01; };
  return g;
}
