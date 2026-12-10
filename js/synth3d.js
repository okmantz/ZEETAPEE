// Zeetapee: The Last Key — procedural 3D builders for imagined things.
// A creation is stored as a tiny JSON "spec" (procgen.js); these functions turn a spec into a
// Three.js Group deterministically — same spec, same model, on every player's screen.
// No generative AI, no image APIs, no downloads: only boxes, cones, spheres and a seeded RNG.
// models.js delegates here whenever a definition carries `sp`.

import * as THREE from 'three';
import { geo, mat, glow, BOX, CYL, CONE, SPH, ICO, TOR, mesh, srand, label } from './models.js';

const rnd = (sp) => srand(String(sp.seed) + sp.k + sp.plan);
const M = (c, o) => mat(c, o);
const G = (c, o) => glow(c, { transparent: true, opacity: 0.9, ...o });

function wingPair(col, size, n) {
  const mk = (sx, shade) => { const g = new THREE.Group(); const w = new THREE.Mesh(geo('wing', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(1.2, 0.5); s.lineTo(1.5, -0.1); s.lineTo(1.1, -0.15); s.lineTo(1.25, -0.6); s.lineTo(0.7, -0.35); s.lineTo(0.5, -0.7); s.lineTo(0, -0.3); return new THREE.ShapeGeometry(s); }), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, flatShading: true, roughness: 0.8 })); w.rotation.x = -Math.PI / 2 + 0.3; w.castShadow = true; g.add(w); g.scale.set(sx * size, size, size); g.position.y = 0; void shade; return g; };
  return [mk(1), mk(-1)];
}

/* ------------------------------------------------------------------ */
/*  Creatures                                                           */
/* ------------------------------------------------------------------ */
const body = (sp) => ({ main: sp.c[0], acc: sp.c[1], glow: sp.c[2], eye: sp.eye });

export function bCreatureSpec(sp, def) {
  const g = new THREE.Group(); const R = rnd(sp); const c = body(sp); const s = sp.s || 1;
  const skin = M(c.main), acc = M(c.acc), gl = glow(c.glow, { emissiveIntensity: 0.4 + sp.glow });
  const eyeM = glow(c.eye || 0xff3b3b);
  const wings = (y, z, size) => {
    if (!sp.wings) return;
    const pair = wingPair(sp.mat === 'feather' ? c.acc : c.main, size, sp.wings);
    pair.forEach((w) => { w.position.set(0, y, z); g.add(w); }); g.userData.wings = pair;
    for (let i = 2; i < sp.wings; i++) { const w = wingPair(c.acc, size * 0.7, 2)[i % 2]; w.position.set(0, y - 0.15 * (i - 1), z - 0.25 * (i - 1)); w.rotation.y = (i % 2 ? 1 : -1) * 0.2; g.add(w); }
  };
  const horns = (x0, y, z, len) => { for (let i = 0; i < sp.horns; i++) { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2); const h = mesh(CONE(0.045 * len, 0.32 * len, 5), M(0xf0e6c8), side * (0.08 + k * 0.07) + x0, y + k * 0.05, z - k * 0.07); h.rotation.x = -0.6; h.rotation.z = side * -0.35; g.add(h); } };
  const spikes = (n, y, z0, dz, h = 0.14) => { for (let i = 0; i < n; i++) g.add(mesh(CONE(0.05, h, 4), acc, 0, y - Math.abs(i - n / 2) * 0.01, z0 - i * dz)); };
  switch (sp.plan) {
    case 'dragon': {
      const b = mesh(SPH(0.5, 8, 6), skin, 0, 0.75, 0); b.scale.set(0.7, 0.55, 1.2); g.add(b);
      g.add(mesh(SPH(0.4, 8, 6), acc, 0, 0.62, 0.05)).scale.set(0.6, 0.4, 1.0);
      const neck = mesh(CYL(0.12, 0.18, 0.7, 6), skin, 0, 1.15, 0.55); neck.rotation.x = 0.5; g.add(neck);
      for (let h = 0; h < sp.heads; h++) { const off = (h - (sp.heads - 1) / 2) * 0.28; const head = mesh(CONE(0.17, 0.5, 5), skin, off, 1.5, 0.85); head.rotation.x = Math.PI / 2 + 0.2; g.add(head); for (const x of [-0.08, 0.08]) g.add(mesh(SPH(0.05), eyeM, off + x, 1.55, 0.82)); }
      horns(0, 1.7, 0.7, 1);
      const tail = mesh(CONE(0.2, 1.1, 6), skin, 0, 0.7, -0.95); tail.rotation.x = -Math.PI / 2 - 0.15; g.add(tail);
      spikes(5 + sp.spikes * 2, 1.0, 0.5, 0.3);
      for (const x of [-0.3, 0.3]) g.add(mesh(CYL(0.09, 0.07, 0.4, 5), skin, x, 0.3, 0.3)), g.add(mesh(CYL(0.09, 0.07, 0.4, 5), skin, x, 0.3, -0.3));
      wings(0.95, 0.1, 1.0);
      if (sp.glow > 0.5) { const e = mesh(CONE(0.1, 0.45, 5), G(c.glow), 0, 1.38, 1.2); e.rotation.x = Math.PI / 2; g.add(e); }
      g.scale.setScalar(0.95); break;
    }
    case 'biped': case 'construct': {
      const stone = sp.mat === 'stone' || sp.mat === 'metal' || sp.mat === 'ice' || sp.mat === 'crystal';
      const bm = stone ? M(c.main, { roughness: 1 }) : skin;
      for (const x of [-0.25, 0.25]) g.add(mesh(BOX(0.3, 0.8, 0.32), acc, x, 0.4, 0));
      g.add(mesh(BOX(0.85, 0.9, 0.5), bm, 0, 1.2, 0));
      g.add(mesh(BOX(0.9, 0.3, 0.55), acc, 0, 0.85, 0));
      for (const x of [-0.6, 0.6]) g.add(mesh(BOX(0.25, 0.8, 0.28), bm, x, 1.1, 0.05));
      for (let i = 2; i < (sp.arms || 2); i++) g.add(mesh(BOX(0.2, 0.6, 0.22), bm, i % 2 ? 0.55 : -0.55, 1.35, 0.25)).rotation.x = -0.6;
      g.add(mesh(stone ? BOX(0.42, 0.4, 0.4) : SPH(0.28), bm, 0, 1.9, 0.05));
      for (const x of [-0.1, 0.1]) g.add(mesh(SPH(0.05), glow(stone ? c.glow : 0xffe28a), x, 1.95, 0.3));
      if (stone) for (let i = 0; i < 5; i++) g.add(mesh(ICO(0.1 + R() * 0.08, 0), acc, (R() - 0.5) * 0.8, 1.0 + R() * 0.7, 0.27)); // rubble plates
      if (sp.glow > 0.4) g.add(mesh(SPH(0.14), G(c.glow), 0, 1.25, 0.28)).name = 'spin';
      horns(0, 2.1, 0.0, 1.2); wings(1.3, -0.3, 0.8);
      g.scale.setScalar(0.7); break;
    }
    case 'quad': {
      const n = sp.n || 1;
      for (let i = 0; i < n; i++) {
        const w = new THREE.Group();
        w.add(mesh(BOX(0.32, 0.28, 0.7), skin, 0, 0.36, 0)); w.add(mesh(BOX(0.22, 0.22, 0.28), skin, 0, 0.5, 0.44));
        for (const x of [-0.07, 0.07]) { w.add(mesh(CONE(0.05, 0.14, 4), skin, x, 0.66, 0.42)); w.add(mesh(SPH(0.03), eyeM, x, 0.54, 0.56)); }
        for (const [x, z] of [[-0.1, 0.22], [0.1, 0.22], [-0.1, -0.22], [0.1, -0.22]]) w.add(mesh(CYL(0.045, 0.04, 0.3, 5), acc, x, 0.15, z));
        const t = mesh(CONE(0.07, 0.4, 5), acc, 0, 0.45, -0.5); t.rotation.x = -1.1; w.add(t);
        if (sp.horns) { const h = mesh(CONE(0.03, 0.34, 5), M(0xf8f4e0), 0, 0.82, 0.5); h.rotation.x = 0.35; w.add(h); }
        if (n > 1) w.position.set(Math.cos(i * 2.4) * 0.5, 0, Math.sin(i * 2.4) * 0.5); g.add(w);
      }
      if (sp.wings) wings(0.55, 0, 0.6); g.scale.setScalar(0.9 * Math.min(1.4, s)); break;
    }
    case 'serpent': {
      const segs = 9; for (let i = 0; i < segs; i++) { const r = 0.2 - i * 0.012; g.add(mesh(SPH(r, 7, 5), i % 2 ? acc : skin, Math.sin(i * 0.9) * 0.35, 0.22 + (i === segs - 1 ? 0.2 : 0) , -0.6 + i * 0.22)); }
      g.add(mesh(CONE(0.17, 0.45, 5), skin, Math.sin(8 * 0.9) * 0.35, 0.42, 1.55)).rotation.x = Math.PI / 2;
      for (const x of [-0.07, 0.07]) g.add(mesh(SPH(0.04), eyeM, Math.sin(8 * 0.9) * 0.35 + x, 0.5, 1.4));
      horns(Math.sin(8 * 0.9) * 0.35, 0.55, 1.4, 0.8); wings(0.6, 0.4, 0.8); g.scale.setScalar(0.85); break;
    }
    case 'hydra': {
      const b = mesh(SPH(0.55, 8, 6), skin, 0, 0.6, 0); b.scale.set(0.9, 0.6, 1.2); g.add(b);
      for (let h = 0; h < sp.heads; h++) { const a = (h / sp.heads - 0.5) * 2.4; const nk = mesh(CYL(0.08, 0.12, 0.9, 6), skin, Math.sin(a) * 0.5, 1.0, 0.3 + Math.cos(a) * 0.2); nk.rotation.z = -a * 0.5; nk.rotation.x = 0.3; g.add(nk); g.add(mesh(CONE(0.12, 0.34, 5), acc, Math.sin(a) * 0.85, 1.45, 0.5 + Math.cos(a) * 0.2)).rotation.x = Math.PI / 2; g.add(mesh(SPH(0.04), eyeM, Math.sin(a) * 0.85 + 0.05, 1.5, 0.62)); }
      for (const [x, z] of [[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]]) g.add(mesh(CYL(0.1, 0.08, 0.4, 5), skin, x, 0.2, z));
      g.scale.setScalar(0.9); break;
    }
    case 'spider': {
      g.add(mesh(SPH(0.32, 8, 6), skin, 0, 0.5, 0)); g.add(mesh(SPH(0.4, 8, 6), acc, 0, 0.55, -0.4));
      for (let i = 0; i < 8; i++) { const side = i < 4 ? -1 : 1, k = i % 4; const l = mesh(CYL(0.025, 0.02, 0.8, 4), acc, side * 0.45, 0.4, -0.2 + k * 0.18); l.rotation.z = side * 1.0; g.add(l); }
      for (let i = 0; i < 4; i++) g.add(mesh(SPH(0.04), eyeM, -0.09 + i * 0.06, 0.62, 0.28));
      g.scale.setScalar(0.85); break;
    }
    case 'bird': case 'griffin': {
      const gr = sp.plan === 'griffin';
      g.add(mesh(SPH(0.32, 8, 6), skin, 0, 0.7, 0)).scale.set(0.8, 0.8, 1.3);
      g.add(mesh(SPH(0.17, 7, 5), gr ? acc : skin, 0, 1.05, 0.35)); g.add(mesh(CONE(0.07, 0.2, 5), M(0xf2b04a), 0, 1.03, 0.58)).rotation.x = Math.PI / 2;
      for (const x of [-0.06, 0.06]) g.add(mesh(SPH(0.025), eyeM, x, 1.1, 0.5));
      const t = mesh(CONE(0.12, 0.6, 5), acc, 0, 0.6, -0.55); t.rotation.x = -Math.PI / 2 - 0.2; g.add(t);
      for (const x of [-0.1, 0.1]) g.add(mesh(CYL(0.025, 0.02, 0.35, 4), M(0xf2b04a), x, 0.35, 0.05));
      if (gr) for (const x of [-0.12, 0.12]) g.add(mesh(CYL(0.04, 0.03, 0.4, 4), skin, x, 0.3, -0.25));
      if (sp.glow > 0.5) for (let i = 0; i < 3; i++) { const f = mesh(CONE(0.08, 0.7, 5), G(c.glow), (i - 1) * 0.18, 0.62, -0.7 - i * 0.05); f.rotation.x = -Math.PI / 2; g.add(f); }
      wings(0.85, 0, 1.0 + (gr ? 0.2 : 0)); g.scale.setScalar(0.95); break;
    }
    case 'tree': {
      g.add(mesh(CYL(0.35, 0.5, 1.4, 7), M(0x6b4426), 0, 0.7, 0));
      for (const [x, y, z, r] of [[0, 1.7, 0, 0.7], [-0.5, 1.4, 0.1, 0.45], [0.5, 1.45, -0.1, 0.45]]) g.add(mesh(ICO(r, 1), M(c.main), x, y, z));
      for (const x of [-0.12, 0.12]) g.add(mesh(SPH(0.06), eyeM, x, 1.1, 0.4));
      for (const x of [-0.55, 0.55]) { const a = mesh(CYL(0.08, 0.12, 0.9, 5), M(0x6b4426), x, 0.9, 0); a.rotation.z = x > 0 ? -0.7 : 0.7; g.add(a); }
      g.scale.setScalar(0.8); break;
    }
    case 'blob': {
      const b = mesh(ICO(0.45, 1), M(c.main, { transparent: true, opacity: 0.8, roughness: 0.3 }), 0, 0.4, 0); b.scale.set(1.1, 0.8, 1.1); g.add(b); g.add(mesh(SPH(0.14), G(c.glow), 0, 0.4, 0)).name = 'spin';
      for (const x of [-0.12, 0.12]) g.add(mesh(SPH(0.05), glow(0xffffff), x, 0.55, 0.35)); break;
    }
    case 'spirit': {
      const sm = M(c.main, { transparent: true, opacity: 0.6, emissive: c.glow, emissiveIntensity: 0.5 });
      g.add(mesh(CONE(0.4, 1.3, 7), sm, 0, 0.7, 0)); g.add(mesh(SPH(0.24, 8, 6), sm, 0, 1.45, 0));
      for (const x of [-0.08, 0.08]) g.add(mesh(SPH(0.04), glow(0xffffff), x, 1.5, 0.2));
      wings(1.0, 0, 0.9); g.scale.setScalar(0.85); break;
    }
    default: { // elemental / anything else: a floating gem of its element
      g.add(mesh(ICO(0.4, 1), M(c.main, { emissive: c.glow, emissiveIntensity: 0.4 }), 0, 0.7, 0)).name = 'spin';
      for (let i = 0; i < 4; i++) g.add(mesh(ICO(0.12, 0), G(c.glow), Math.cos(i * 1.6) * 0.6, 0.7 + (i % 2) * 0.3, Math.sin(i * 1.6) * 0.6));
    }
  }
  const sc = Math.max(0.5, Math.min(1.9, s)); g.scale.multiplyScalar(sc);
  if (sp.armor) for (const x of [-0.2, 0.2]) g.add(mesh(BOX(0.1, 0.1, 0.1), M(0xb0b8c8), x, 1.0, 0.3));
  if (def) { const l = label(def.e || '✨', { fs: 56, bg: null, scale: 0.008 }); l.position.y = 2.1 * sc / Math.max(1, sc * 0.7); g.add(l); }
  return g;
}

/* ------------------------------------------------------------------ */
/*  Structures                                                          */
/* ------------------------------------------------------------------ */
export function bStructSpec(sp, def) {
  const g = new THREE.Group(); const R = rnd(sp); const [wall, roof, trim] = sp.c; const w = sp.w || 1; const s = sp.s || 1;
  const W = M(wall, { roughness: 1 }), RF = M(roof), TR = glow(trim, { emissiveIntensity: 0.15 + sp.glow * 0.8 });
  const ruin = sp.ruin || 0; const keep = (h) => h * (1 - ruin * 0.35 * R());
  const tower = (x, z, h, r) => { g.add(mesh(CYL(r, r * 1.1, keep(h), 8), W, x, keep(h) / 2, z)); if (!ruin || R() > ruin) g.add(mesh(CONE(r * 1.35, h * 0.35, 8), RF, x, keep(h) + h * 0.17, z)); };
  switch (sp.plan) {
    case 'castle': {
      const bw = 1.1 * w;
      g.add(mesh(BOX(bw * 1.6, keep(0.9), bw * 1.3), W, 0, keep(0.9) / 2, 0));
      for (let t = 0; t < sp.tiers - 1; t++) g.add(mesh(BOX(bw * (1.1 - t * 0.3), keep(0.7), bw * (0.9 - t * 0.2)), W, 0, 0.9 + t * 0.7 + keep(0.7) / 2, 0));
      const n = Math.max(2, sp.towers || 4);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.PI / 4; tower(Math.cos(a) * bw * 0.95, Math.sin(a) * bw * 0.8, 1.5 + (i % 2) * 0.3, 0.22); }
      g.add(mesh(BOX(0.28, 0.5, 0.06), M(0x4a2f1a), 0, 0.25, bw * 0.66));
      if (!ruin) { const f = mesh(BOX(0.3, 0.18, 0.02), glow(trim, { emissiveIntensity: 0.3 }), 0.15, 0.9 + (sp.tiers - 1) * 0.7 + 0.5, 0); g.add(f); g.add(mesh(CYL(0.012, 0.012, 0.6, 4), M(0x3a2a1a), 0, 0.9 + (sp.tiers - 1) * 0.7 + 0.35, 0)); }
      if (sp.moat) { const m = mesh(TOR(bw * 1.45, 0.12), M(0x3a8fd8, { transparent: true, opacity: 0.75 }), 0, 0.04, 0); m.rotation.x = Math.PI / 2; m.scale.set(1.15, 1, 1); g.add(m); }
      break;
    }
    case 'tower': { const h = 0.8 + sp.tiers * 0.55; for (let t = 0; t < sp.tiers; t++) g.add(mesh(CYL(0.3 - t * 0.04, 0.34 - t * 0.04, keep(0.7), 8), W, 0, 0.35 + t * 0.7, 0)); g.add(mesh(CONE(0.4, 0.5, 8), RF, 0, h + 0.2, 0)); g.add(mesh(SPH(0.09), TR, 0, h + 0.55, 0)).name = 'spin'; break; }
    case 'wall': { for (let i = 0; i < 5; i++) { g.add(mesh(BOX(0.4, keep(0.55), 0.25), W, -0.8 + i * 0.4, keep(0.55) / 2, 0)); if (i % 2 === 0) g.add(mesh(BOX(0.2, 0.12, 0.25), W, -0.8 + i * 0.4, keep(0.55) + 0.06, 0)); } break; }
    case 'house': { g.add(mesh(BOX(0.8 * w, 0.5, 0.7), W, 0, 0.25, 0)); const r = mesh(CONE(0.7 * w, 0.45, 4), RF, 0, 0.72, 0); r.rotation.y = Math.PI / 4; g.add(r); g.add(mesh(BOX(0.16, 0.28, 0.04), M(0x4a2f1a), 0, 0.14, 0.36)); g.add(mesh(BOX(0.12, 0.12, 0.04), TR, 0.25, 0.32, 0.36)); break; }
    case 'hall': { g.add(mesh(BOX(1.3 * w, 0.6, 0.8), W, 0, 0.3, 0)); const r = mesh(CONE(1.0 * w, 0.55, 4), RF, 0, 0.88, 0); r.rotation.y = Math.PI / 4; r.scale.set(1.2, 1, 0.8); g.add(r); g.add(mesh(BOX(0.22, 0.34, 0.04), M(0x4a2f1a), 0, 0.17, 0.41)); for (const x of [-0.4, 0.4]) g.add(mesh(BOX(0.14, 0.14, 0.04), TR, x, 0.35, 0.41)); break; }
    case 'village': { const n = 5; for (let i = 0; i < n; i++) { const a = i * 1.3 + R(), d = 0.35 + R() * 0.45; const h = new THREE.Group(); h.add(mesh(BOX(0.34, 0.24, 0.3), W, 0, 0.12, 0)); const r = mesh(CONE(0.28, 0.24, 4), RF, 0, 0.35, 0); r.rotation.y = Math.PI / 4; h.add(r); h.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); h.rotation.y = a; g.add(h); } break; }
    case 'temple': { g.add(mesh(BOX(1.3, 0.12, 1.0), W, 0, 0.06, 0)); for (let i = 0; i < 6; i++) g.add(mesh(CYL(0.07, 0.08, 0.7, 8), W, -0.55 + (i % 3) * 0.55, 0.47, i < 3 ? -0.35 : 0.35)); g.add(mesh(BOX(1.4, 0.1, 1.1), W, 0, 0.87, 0)); const r = mesh(CONE(0.95, 0.4, 4), RF, 0, 1.12, 0); r.rotation.y = Math.PI / 4; r.scale.set(1.1, 1, 0.85); g.add(r); g.add(mesh(ICO(0.12, 0), TR, 0, 0.5, 0)).name = 'spin'; break; }
    case 'bridge': { for (let i = 0; i < 6; i++) g.add(mesh(BOX(0.2, 0.06, 0.62), M(0x8a5a35), -0.5 + i * 0.2, 0.2 + Math.sin(i / 5 * Math.PI) * 0.12, 0)); for (const z of [-0.3, 0.3]) g.add(mesh(BOX(1.2, 0.04, 0.04), M(0x5a3a1f), 0, 0.42, z)); break; }
    case 'gate': { for (const x of [-0.55, 0.55]) g.add(mesh(BOX(0.28, 1.2, 0.3), W, x, 0.6, 0)); g.add(mesh(BOX(1.4, 0.28, 0.3), W, 0, 1.25, 0)); g.add(mesh(BOX(0.8, 0.9, 0.04), glow(trim, { transparent: true, opacity: 0.35, emissiveIntensity: 0.6 }), 0, 0.55, 0)); break; }
    case 'statue': { g.add(mesh(BOX(0.6, 0.3, 0.6), W, 0, 0.15, 0)); g.add(mesh(BOX(0.28, 0.7, 0.2), W, 0, 0.65, 0)); g.add(mesh(SPH(0.15), W, 0, 1.15, 0)); g.add(mesh(CONE(0.05, 0.6, 4), TR, 0.2, 1.1, 0)).rotation.z = -0.6; break; }
    case 'dungeon': { g.add(mesh(ICO(0.9, 0), M(0x5a5a66, { roughness: 1 }), 0, 0.2, 0)).scale.set(1.2, 0.5, 1.0); g.add(mesh(BOX(0.4, 0.5, 0.2), M(0x120f1a), 0, 0.28, 0.45)); g.add(mesh(SPH(0.07), TR, 0, 0.7, 0.4)).name = 'spin'; break; }
    default: g.add(mesh(BOX(0.7, 0.6, 0.7), W, 0, 0.3, 0));
  }
  g.scale.multiplyScalar(Math.max(0.6, Math.min(1.8, s)));
  if (def) { const l = label(def.e || '🏗️', { fs: 56, bg: null, scale: 0.008 }); l.position.y = 2.6; g.add(l); }
  return g;
}

/* ------------------------------------------------------------------ */
/*  Effects & terrain features (the “fx” layer)                         */
/* ------------------------------------------------------------------ */
export function bFx(f) {
  const g = new THREE.Group(); const sp = f.sp || { c: [0x888888, 0xaaaaaa, 0xffffff], s: 1, n: 4, seed: 1 }; const R = srand(String(sp.seed) + f.f);
  const [c0, c1, c2] = sp.c; const s = sp.s || 1;
  switch (f.f) {
    case 'range': { const n = 5 + Math.round(sp.n); for (let i = 0; i < n; i++) { const h = (1.6 + R() * 1.8) * s; const x = -1.7 + (i / (n - 1)) * 3.4; const z = (R() - 0.5) * 0.9; g.add(mesh(CONE(0.6 + R() * 0.35, h, 6), M(i % 2 ? 0x8a8a98 : 0x9a9aa8, { roughness: 1 }), x, h / 2, z)); if (h > 2.1) g.add(mesh(CONE(0.28, h * 0.3, 6), M(0xf2f6ff), x, h * 0.86, z)); } break; }
    case 'chasm': { const m = mesh(BOX(3.2, 0.05, 0.9), M(0x07060b), 0, 0.02, 0, false); g.add(m); for (let i = 0; i < 8; i++) g.add(mesh(BOX(0.25, 0.14, 0.12), M(0x3a2f2a), -1.5 + i * 0.43, 0.08, i % 2 ? 0.5 : -0.5)); break; }
    case 'barrier': { const d = mesh(SPH(2.4, 20, 12, 0), G(c1, { transparent: true, opacity: 0.18, emissiveIntensity: 0.7 }), 0, 0, 0, false); d.scale.set(1, 0.6, 1); g.add(d); const r = mesh(TOR(2.35, 0.04), G(c2, { opacity: 0.8 }), 0, 0.05, 0, false); r.rotation.x = Math.PI / 2; g.add(r).name = 'spin'; break; }
    case 'passage': { g.add(mesh(CYL(0.55, 0.6, 0.05, 10), M(0x2a2420), 0, 0.03, 0, false)); g.add(mesh(BOX(0.9, 0.9, 0.08), M(0x07060b), 0, 0.45, 0.4, false)); for (const x of [-0.5, 0.5]) g.add(mesh(BOX(0.14, 1.0, 0.14), M(0x6a5a48), x, 0.5, 0.4)); g.add(mesh(BOX(1.2, 0.14, 0.16), M(0x6a5a48), 0, 1.0, 0.4)); break; }
    case 'storm': { for (let i = 0; i < 4; i++) g.add(mesh(ICO(0.7, 1), M(0x4a4f66, { transparent: true, opacity: 0.85 }), (R() - 0.5) * 2, 2.6 + R() * 0.3, (R() - 0.5) * 2, false)).scale.set(1.4, 0.6, 1.1); for (let i = 0; i < 3; i++) g.add(mesh(BOX(0.04, 2.0, 0.04), G(0xffe66b), (R() - 0.5) * 1.8, 1.4, (R() - 0.5) * 1.8, false)).name = 'flicker'; break; }
    case 'fire': { for (let i = 0; i < 6; i++) { const h = 0.6 + R() * 0.8; g.add(mesh(CONE(0.22, h, 5), G(i % 2 ? 0xff8a1e : 0xffd23f, { opacity: 0.85 }), (R() - 0.5) * 1.8, h / 2, (R() - 0.5) * 1.8, false)).name = 'flicker'; } break; }
    case 'disease': case 'curse': { for (let i = 0; i < 6; i++) g.add(mesh(SPH(0.14 + R() * 0.1), G(f.f === 'disease' ? 0x9be22e : 0x8a4fd8, { opacity: 0.5 }), (R() - 0.5) * 1.8, 0.4 + R() * 0.9, (R() - 0.5) * 1.8, false)).name = 'flicker'; break; }
    default: g.add(mesh(ICO(0.3, 0), G(c2), 0, 0.6, 0)).name = 'spin';
  }
  g.userData.fx = f.f; return g;
}

/** A portal is a ring with a shimmering disc — drawn at each end of a pass. */
export function bPortal(sp) {
  const g = new THREE.Group(); const c = (sp && sp.c) || [0x5a3a8a, 0xb08cff, 0xffffff];
  const ring = mesh(TOR(0.8, 0.08), glow(c[1]), 0, 1.0, 0); g.add(ring);
  const disc = mesh(CYL(0.78, 0.78, 0.02, 24), glow(c[0], { transparent: true, opacity: 0.55 }), 0, 1.0, 0, false); disc.rotation.x = Math.PI / 2; g.add(disc);
  for (let i = 0; i < 6; i++) g.add(mesh(SPH(0.05), glow(c[2]), Math.cos(i) * 0.9, 1.0 + Math.sin(i) * 0.9, 0, false));
  ring.name = 'spin'; return g;
}

/** Tick shared animations: anything named 'spin' turns, 'flicker' pulses. */
export function animateFx(root, T) {
  root.traverse((o) => {
    if (o.name === 'spin') o.rotation.y = T * 0.9;
    else if (o.name === 'flicker') { const k = 0.85 + 0.25 * Math.sin(T * 7 + o.position.x * 3); o.scale.y = k; }
  });
}

/** A river or lava ribbon across a key's ground (drawn from the env overlay). */
export function bRiver(liq, seed, len = 3.2) {
  const g = new THREE.Group(); const lava = liq === 'lava'; const R = srand('r' + seed);
  const col = lava ? 0xff5a1a : 0x3a8fd8; const mt = lava ? glow(0xff5a1a, { emissiveIntensity: 0.8 }) : M(col, { transparent: true, opacity: 0.8, roughness: 0.2 });
  const n = 9; let z = 0; for (let i = 0; i < n; i++) { z += (R() - 0.5) * 0.4; const m = mesh(BOX(len / n + 0.05, 0.04, 0.5 + R() * 0.15), mt, -len / 2 + (i + 0.5) * (len / n), 0.03, z, false); g.add(m); }
  if (lava) g.add(mesh(SPH(0.1), glow(0xffd23f), 0, 0.2, 0, false)).name = 'flicker';
  return g;
}
export { THREE };
