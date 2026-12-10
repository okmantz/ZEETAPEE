// Zeetapee 3D world — renders the keyboard realm with Three.js (procedural low-poly art).
// Drop-in upgrade path: replace any builder below with a loaded .glb model later.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { KEYS, POS, START, GOAL, neighbors, TERRAIN, STRUCTS, UNITS, CREATURES, RACES } from './data.js';
import { geo, mat, glow, BOX, CYL, CONE, SPH, ICO, TOR, mesh, srand, label, flag, stoneM, roofM, woodM, bStruct, bCreature, bHero } from './models.js';
import { passKnown, isCastle } from './engine.js';
import { bFx, bPortal, bRiver, animateFx } from './synth3d.js';

const S = 2.6;           // distance between key centers
const TILE = 2.3;        // key size
const SLOTS = [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]];
const tilePos = (k) => new THREE.Vector3(POS[k].c * S, 0, POS[k].r * S);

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
    case 'tundra':
      spot(5, 0.2, (x, z) => { const c = mesh(CONE(0.16 + R() * 0.12, 0.35 + R() * 0.3, 5), mat(0xcfe6ff, { roughness: 0.3 }), x, 0.2, z); g.add(c); });
      spot(3, 0.25, (x, z) => { const t = new THREE.Group(); t.add(mesh(CONE(0.22, 0.5, 6), mat(0x2f5f58), 0, 0.4, 0)); t.add(mesh(CONE(0.15, 0.3, 6), mat(0xffffff), 0, 0.68, 0)); t.position.set(x, 0.05, z); g.add(t); });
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
      const L = label(k, { fs: 56, color: 'rgba(255,255,255,.95)', bg: 'rgba(10,14,30,.55)', pad: 10, scale: 0.0052 }); L.position.set(-0.86, 0.3, 0.86); L.renderOrder = 5; L.material.depthTest = true; t.add(L);
      const ov = new THREE.Mesh(geo('ov', () => new THREE.PlaneGeometry(TILE - 0.1, TILE - 0.1)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      ov.rotation.x = -Math.PI / 2; ov.position.y = 0.13; ov.name = 'ov'; ov.renderOrder = 3; t.add(ov);
      const fr = new THREE.Group(); fr.name = 'frame'; fr.position.y = 0.1; t.add(fr);
      const poi = new THREE.Group(); poi.name = 'poi'; poi.position.y = 0.1; t.add(poi);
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
    this.passGroup = new THREE.Group(); this.scene.add(this.passGroup);
  }

  /* ----- state sync ----- */
  setState(st, myId) {
    this.st = st; this.me = myId;
    const crownHolder = st.crown && st.crown.uid;
    for (const k of KEYS) {
      const r = st.regions[k], t = this.tiles[k];
      const sig = JSON.stringify([r.t, r.fx ? r.fx.map((f) => f.id + f.hp) : 0, r.env ? JSON.stringify(r.env).length + (r.env.river ? r.env.river.liq : '') : 0, r.wip ? r.wip.map((w) => w.id + w.done) : 0, r.st.map((s) => s.k + s.by), (r.po || []).map((x) => x.k + (x.f || '') + ((x.g || []).length) + (x.d || 0))]);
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
    this._syncPasses(st, myId);
    this._syncPawns(st, myId, crownHolder);
  }

  _syncPasses(st, myId) {
    const me = st.players[myId]; const sig = JSON.stringify((st.passes || []).map((p) => me && passKnown(st, me, p) ? p.a + p.b + (p.open ? 'o' : '') : ''));
    if (this._psig === sig) return; this._psig = sig; this.passGroup.clear();
    for (const p of st.passes || []) {
      if (!me || !passKnown(st, me, p)) continue;
      const a = tilePos(p.a), b = tilePos(p.b); const mid = a.clone().lerp(b, 0.5); mid.y = 2.2 + a.distanceTo(b) * 0.25;
      const curve = new THREE.QuadraticBezierCurve3(a.clone().setY(0.4), mid, b.clone().setY(0.4));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.05, 6, false), glow(p.open ? 0xff9bf0 : p.hid ? 0x7fffd4 : 0xb08cff, { transparent: true, opacity: p.hid ? 0.45 : 0.8 }));
      this.passGroup.add(tube);
      if (p.open) for (const e of [a, b]) { const po = bPortal(p.sp); po.position.copy(e).setY(0.05); po.scale.setScalar(0.6); this.passGroup.add(po); }
    }
  }

  _rebuildTile(k, r, st) {
    const t = this.tiles[k], top = t.getObjectByName('top');
    const T = TERRAIN[r.t]; top.material = mat(T.color, r.t === 'water' ? { transparent: true, opacity: 0.78, emissive: 0x1a5a9a, emissiveIntensity: 0.35, roughness: 0.2 } : {});
    top.position.y = r.t === 'water' ? -0.04 : 0.02; top.userData.water = r.t === 'water';
    const dec = t.getObjectByName('dec'); dec.clear();
    const occ = r.st.slice(0, 4).map((_, i) => SLOTS[i]);
    dec.add(decor(k, r.t, occ));
    // imagined terrain features: ranges, barriers, chasms, passages, storms, rivers of water or lava, unfinished builds
    for (const f of (r.fx || [])) { if (f.hp <= 0) continue; const o = bFx(f); o.scale.setScalar(0.7); dec.add(o); }
    if (r.env && r.env.river) { const o = bRiver(r.env.river.liq, k); o.position.set(0, 0.02, 0.1); dec.add(o); }
    for (const w of (r.wip || [])) { const sc = mesh(BOX(0.9, 0.06, 0.9), mat(0xc4c7d4, { transparent: true, opacity: 0.35 }), 0, 0.5 * (w.done / w.need) + 0.05, 0, false); sc.scale.y = 1 + 8 * (w.done / w.need); dec.add(sc); const l = label(`🏗️ ${w.done}/${w.need}`, { fs: 44, scale: 0.007 }); l.position.y = 1.4; dec.add(l); }
    const sg = t.getObjectByName('st'); sg.clear();
    r.st.slice(0, 4).forEach((s, i) => {
      const def = STRUCTS[s.k] || st.bestiary[s.k]; const owner = st.players[s.by]; const col = owner ? owner.color : '#cccccc';
      const o = bStruct(s.k, def && def.custom ? def : null, col);
      const bridge = s.k === 'bridge' || !!(def && def.bridge);
      o.position.set(bridge ? 0 : SLOTS[i][0], bridge ? -0.02 : 0, bridge ? 0 : SLOTS[i][1]);
      if (isCastle(st, s.k) && r.st.length === 1) o.position.set(0, 0, 0), o.scale.setScalar(1.25);
      const tg = (isCastle(st, s.k) && r.st.length === 1) ? 1.25 : 1; o.userData.target = tg; o.userData.build = 0; o.scale.setScalar(0.01);
      sg.add(o);
    });
    const poi = t.getObjectByName('poi'); poi.clear();
    const ICON = { village: '🏘️', camp: '⛺', cave: '🕳️', ruin: '🗿', stronghold: '🏯' };
    (r.po || []).slice(0, 3).forEach((x, i) => {
      if (x.k === 'camp' && !(x.g || []).length) return;
      if (x.k === 'stronghold' && r.st.some((q) => q.k === 'castle')) return;
      const l = label(ICON[x.k] || '❔', { fs: 64, scale: 0.0075, bg: 'rgba(10,14,30,.5)' }); l.position.set(0.62 - i * 0.42, 0.28, 0.82); poi.add(l);
    });
    const fr = t.getObjectByName('frame'); fr.clear();
    const own = r.st.find((s) => isCastle(st, s.k) && s.by) || r.st.find((s) => s.by);
    if (own && st.players[own.by]) {
      const c = new THREE.Color(st.players[own.by].color).getHex(); const fm = glow(c, { emissiveIntensity: 0.55 });
      const e = TILE - 0.1; for (const [w, d, x, z] of [[e, 0.07, 0, e / 2], [e, 0.07, 0, -e / 2], [0.07, e, e / 2, 0], [0.07, e, -e / 2, 0]]) fr.add(mesh(BOX(w, 0.08, d), fm, x, 0.02, z, false));
    }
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
        const g = bHero(p.race, p.color, { name: p.name, emoji: (RACES[p.race] || {}).e || p.emoji }); g.scale.setScalar(0.5); const tp = tilePos(p.pos); g.position.set(tp.x, 0.1, tp.z); this.scene.add(g);
        pw = this.pawns[p.id] = { g, pos: p.pos, crown: null, amb: null, comp: null, compSig: '' };
      }
      const group = at[p.pos]; const idx = group.indexOf(p), n = group.length;
      const tp = tilePos(p.pos); const a = (idx / n) * Math.PI * 2 + 0.6; const rad = n === 1 ? 0 : 0.62;
      const tx = tp.x + Math.cos(a) * rad, tz = tp.z + Math.sin(a) * rad + (n === 1 ? 0.0 : 0);
      if (pw.pos !== p.pos) { pw.hop = 1; pw.pos = p.pos; }
      pw.target = new THREE.Vector3(tx, 0.1, tz);
      const isCrown = crownId === p.id;
      if (isCrown && !pw.crown) { pw.crown = mesh(CONE(0.22, 0.28, 5), glow(0xffd23f), 0, 2.3, 0); pw.crown.userData.crown = true; pw.g.add(pw.crown); }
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
  pause() { this.paused = true; }
  resume() { this.paused = false; this._last = performance.now(); this.resize(); }
  _loop(now) {
    this._raf = requestAnimationFrame((t) => this._loop(t));
    if (this.paused) return;
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000); this._last = now; const T = (now - this.t0) / 1000;
    if (this._focus) { const f = this._focus; f.t = Math.min(1, f.t + dt * 2.2); const e = 1 - Math.pow(1 - f.t, 3); const prev = this.controls.target.clone(); this.controls.target.lerpVectors(f.from, f.to, e); this.camera.position.add(this.controls.target.clone().sub(prev)); if (f.d) { const dir = this.camera.position.clone().sub(this.controls.target); const cur = dir.length(); dir.setLength(cur + (f.d - cur) * 0.08); this.camera.position.copy(this.controls.target).add(dir); } if (f.t >= 1) this._focus = null; }
    this.controls.update(); if (this.passGroup) animateFx(this.passGroup, T);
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
      const dc = t.getObjectByName('dec'); if (dc && dc.children.length > 1) animateFx(dc, T);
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
      const lb = pw.g.userData.limbs; if (lb) { const w = d > 0.05 ? Math.sin(T * 12) * 0.7 : 0; lb.legL.rotation.x = w; lb.legR.rotation.x = -w; lb.armL.rotation.x = -w * 0.8; lb.armR.rotation.x = w * 0.8; if (d > 0.05) pw.g.rotation.y = Math.atan2(pw.target.x - pw.g.position.x, pw.target.z - pw.g.position.z); }
      if (pw.crown) { pw.crown.rotation.y += dt * 2; pw.crown.position.y = 2.3 + Math.sin(T * 3) * 0.05; }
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
