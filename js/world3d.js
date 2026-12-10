// Zeetapee — THE WORLD MAP, in 3D (layer 1).
//
// The painted continent is laid over real relief and lit like a tabletop diorama. Pinch / wheel to zoom, drag to pan,
// two fingers (or right-drag) to rotate and tilt. Every territory is a glowing marker with its own plaque; every
// hero is the painted figure of the race its player chose, standing under a light beam in the player's colour.
// The public API is the one the app already uses: setState / highlight / focus / fx / pause / resume / destroy / setFrontier / setStyle.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { KEYS, START, GOAL, neighbors, STRUCTS, CREATURES, RACES, TERRAIN } from './data.js';
import { WORLD, MAPS, BETWEEN, linkKind, CREATURE_ART, STRUCT_ART } from './world.js';
import { passKnown, isCastle } from './engine.js';
import { makeAvatar, figure, tag, loadTex, glowTex, blobTex } from './avatars.js';
import { bStruct, bCreature } from './models.js';
import { bFx, animateFx } from './synth3d.js';
import { icon, plain } from './icons.js';

const assetUrl = (f) => new URL('assets/' + f, document.baseURI).href;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WORLD_W = 200;
const FX_COLOR = { combat: 0xff5d3b, spawn: 0xb388ff, build: 0xffd88a, spell: 0x4cc9f0, win: 0xffd23f, gather: 0x7bd88f, move: 0xffffff, fall: 0x999999, found: 0x7ff7e0 };
const LINK_COL = { road: 0xe9cf88, river: 0x6ec8ff, pass: 0xb9b2c8, bridge: 0xd8b070 };
const POI_ART = { village: 'props/village-set.webp', camp: 'props/wall-tower.webp', cave: 'props/rock-arch.webp', ruin: 'props/ruined-arches.webp', stronghold: 'props/castle.webp' };
const BIG = new Set(['dragon', 'giant', 'golem', 'troll', 'hydra', 'kraken']);

export class World3D {
  constructor(host, { onPick, onBetween, style } = {}) {
    this.host = host; this.onPick = onPick || (() => {}); this.onBetween = onBetween || (() => {});
    this.styleId = MAPS[style] ? style : 'continent'; this.map = MAPS[this.styleId];
    this.hl = { sel: null, moves: [], foes: [] }; this.frontier = false; this.paused = false; this.st = null; this.me = null;
    this.nodes = {}; this.sig = {}; this.pawns = {}; this.fxs = []; this.t0 = performance.now(); this.tilt3d = true;
    const w = host.clientWidth || 360, h = host.clientHeight || 640;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.NoToneMapping;
    host.classList.add('w3'); host.appendChild(this.renderer.domElement); const el = this.renderer.domElement; el.style.touchAction = 'none';
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x0b1a34); this.scene.fog = new THREE.Fog(0x0b1a34, 140, 420);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 900);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.5); this.sun.position.set(-60, 90, 50); this.scene.add(this.sun);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.controls = new OrbitControls(this.camera, el);
    const C = this.controls; C.enableDamping = true; C.dampingFactor = 0.09; C.screenSpacePanning = false; C.minDistance = 16; C.maxDistance = 210;
    C.minPolarAngle = 0.12; C.maxPolarAngle = 1.32; C.rotateSpeed = 0.7; C.zoomSpeed = 1.05; C.panSpeed = 1.1;
    C.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    C.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this._build(); this._bindTools(); this._bindTap();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.resize();
    this._home();
    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  /* ---------------------------------------------------------------- scene */
  get MW() { return WORLD_W; } get MH() { return WORLD_W * this.map.h / this.map.w; }
  wpos(k) { const [fx, fy] = this.map.pos[k]; const x = (fx - 0.5) * this.MW, z = (fy - 0.5) * this.MH; return new THREE.Vector3(x, this.heightAt(x, z), z); }
  heightAt(x, z) {
    if (!this.hgrid) return 0; const { nx, nz, data } = this.hgrid; const u = (x / this.MW + 0.5) * nx, v = (z / this.MH + 0.5) * nz;
    const i = clamp(Math.floor(u), 0, nx - 1), j = clamp(Math.floor(v), 0, nz - 1), fu = clamp(u - i, 0, 1), fv = clamp(v - j, 0, 1);
    const a = data[j * (nx + 1) + i], b = data[j * (nx + 1) + i + 1], c = data[(j + 1) * (nx + 1) + i], d = data[(j + 1) * (nx + 1) + i + 1];
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
  }
  _build() {
    this.host.insertAdjacentHTML('beforeend', `<div class="w3-tools" role="toolbar" aria-label="Map controls">
      <button data-t="in" aria-label="Zoom in">${icon('plus')}</button><button data-t="out" aria-label="Zoom out">${icon('minus')}</button>
      <button data-t="tilt" aria-label="Toggle 3D tilt" class="tilt on"><b>3D</b></button>
      <button data-t="rot" aria-label="Rotate view">${icon('refresh')}</button>
      <button data-t="me" aria-label="Find my hero" class="gold">${icon('pin')}</button>
      <button data-t="frontier" aria-label="Show borderlands" class="fr-btn">${icon('mark')}</button>
      <button data-t="style" aria-label="Switch map style">${icon('map')}</button></div>
      <div class="w3-load" hidden>Painting the world…</div>`);
    this.tools = this.host.querySelector('.w3-tools');
    this._terrain();
  }
  _terrain() {
    if (this.groundGroup) { this.root.remove(this.groundGroup); this.groundGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const g = this.groundGroup = new THREE.Group(); this.root.add(g);
    const MW = this.MW, MH = this.MH; const nx = 220, nz = Math.round(220 * MH / MW);
    const img = new Image(); img.crossOrigin = 'anonymous'; const style = this.styleId;
    const geom = new THREE.PlaneGeometry(MW, MH, nx, nz); geom.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.Mesh(geom, mat); g.add(mesh); this.ground = mesh;
    // a wide sea beyond the painting so tilting never shows the void
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshBasicMaterial({ color: 0x16304f })); sea.rotation.x = -Math.PI / 2; sea.position.y = -1.75; g.add(sea);
    this.hgrid = { nx, nz, data: new Float32Array((nx + 1) * (nz + 1)) };
    img.onload = () => {
      if (this.styleId !== style) return;
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.needsUpdate = true; mat.map = tex; mat.needsUpdate = true;
      // relief from the painting: land rises where it is busy, bright or snowy; water is flat
      const c = document.createElement('canvas'); c.width = nx + 1; c.height = nz + 1; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
      const px = x.getImageData(0, 0, c.width, c.height).data; const W = nx + 1, H = nz + 1; const lum = new Float32Array(W * H), water = new Float32Array(W * H), snow = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const r = px[i * 4] / 255, gg = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255; lum[i] = 0.3 * r + 0.59 * gg + 0.11 * b;
        water[i] = clamp((b - r - 0.04) * 6 + (b > gg + 0.02 ? 0.25 : 0), 0, 1) * (lum[i] < 0.62 ? 1 : 0.3);
        snow[i] = clamp((Math.min(r, gg, b) - 0.72) * 8, 0, 1);
      }
      const sd = new Float32Array(W * H);
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { let m = 0, m2 = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const v = lum[(j + a) * W + i + b]; m += v; m2 += v * v; } m /= 25; sd[j * W + i] = Math.sqrt(Math.max(0, m2 / 25 - m * m)); }
      let h = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) { const land = 1 - water[i]; h[i] = land * (1.1 + clamp(sd[i] * 52, 0, 7) + snow[i] * 3.2 + (lum[i] - 0.45) * 2.0) + (1 - land) * -1.6; }
      for (let pass = 0; pass < 3; pass++) { const n = new Float32Array(h); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; n[k] = (h[k] * 4 + h[k - 1] + h[k + 1] + h[k - W] + h[k + W]) / 8; } h = n; }
      this.hgrid.data = h;
      const pa = geom.attributes.position; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) pa.setY(j * W + i, h[j * W + i]);
      geom.computeVertexNormals(); pa.needsUpdate = true;
      this._place(); // markers sit on the relief
      if (this.st) this._refreshAll();
    };
    img.src = assetUrl(this.map.img);
  }

  /* ---------------------------------------------------------------- territories */
  _place() {
    if (this.gNodes) this.root.remove(this.gNodes);
    this.gNodes = new THREE.Group(); this.root.add(this.gNodes); this.nodes = {}; this.sig = {};
    for (const k of KEYS) {
      const p = this.wpos(k); const grp = new THREE.Group(); grp.position.copy(p); this.gNodes.add(grp);
      const W = WORLD[k];
      const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.9, 56), new THREE.MeshBasicMaterial({ color: 0xecc979, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.35; grp.add(ring);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffe6a8, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.3; grp.add(glow);
      const chip = tag(k, { color: k === GOAL ? '#ffd86a' : k === START ? '#7be0c3' : '#ecc979', fixed: true }); chip.position.y = 7.2; grp.add(chip);
      const label = tag(`${k}  ${W.name}`, { color: k === GOAL ? '#ffd86a' : k === START ? '#7be0c3' : '#ecc979', fixed: true }); label.position.y = 7.2; label.visible = false; grp.add(label);
      const hi = new THREE.Mesh(new THREE.RingGeometry(5.4, 5.95, 56), new THREE.MeshBasicMaterial({ color: 0x6fe3a8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); hi.rotation.x = -Math.PI / 2; hi.position.y = 0.45; grp.add(hi);
      const items = new THREE.Group(); grp.add(items);
      const n = { k, grp, ring, glow, chip, label, hi, items, banner: null, pos: p };
      if (k === GOAL) { const key = figure('props/last-key.webp', 8.4); key.position.set(0, 0, 0); grp.add(key); n.landmark = key;
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.6, 46, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd86a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 23; grp.add(beam); n.beam = beam; }
      if (k === START) { const gate = figure('props/gatehouse.webp', 7.2); gate.position.set(0, 0, -1.2); grp.add(gate); n.landmark = gate; }
      this.nodes[k] = n;
    }
    this._links(); this._betweenGems();
  }
  _links() {
    if (this.gLinks) this.root.remove(this.gLinks); this.gLinks = new THREE.Group(); this.root.add(this.gLinks);
    const seen = new Set();
    for (const a of KEYS) for (const b of Object.values(neighbors(a))) {
      const id = a < b ? a + b : b + a; if (seen.has(id)) continue; seen.add(id);
      const pa = this.nodes[a].pos, pb = this.nodes[b].pos; const kind = linkKind(a, b); const pts = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24; const x = pa.x + (pb.x - pa.x) * t, z = pa.z + (pb.z - pa.z) * t; pts.push(new THREE.Vector3(x, this.heightAt(x, z) + 0.45, z)); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.2, 5, false), new THREE.MeshBasicMaterial({ color: LINK_COL[kind] || 0xe9cf88, transparent: true, opacity: kind === 'pass' ? 0.22 : 0.3, depthWrite: false })); tube.visible = kind !== 'river';
      tube.userData.ends = [a, b]; this.gLinks.add(tube);
    }
    this.gRoute = new THREE.Group(); this.root.add(this.gRoute);
    this.gPass = new THREE.Group(); this.root.add(this.gPass);
  }
  _betweenGems() {
    if (this.gBt) this.root.remove(this.gBt); this.gBt = new THREE.Group(); this.root.add(this.gBt); this.btEls = {};
    for (const s of BETWEEN) {
      const a = this.nodes[s.a].pos, b = this.nodes[s.b].pos; const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; const y = this.heightAt(x, z);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), new THREE.MeshBasicMaterial({ color: 0x7ff7e0, transparent: true, opacity: 0.9 })); gem.position.set(x, y + 4.6, z); gem.userData.b = s.id; gem.visible = false;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x7ff7e0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(7, 7, 1); gem.add(halo);
      this.gBt.add(gem); this.btEls[s.id] = gem;
    }
  }

  /* ---------------------------------------------------------------- state → scene */
  setState(st, myId) { this.st = st; this.me = myId; if (!this.nodes[START]) return; this._refreshAll(); }
  _refreshAll() {
    const st = this.st; if (!st) return;
    for (const k of KEYS) this._syncNode(k, st);
    this._syncBetween(st); this._syncPasses(st); this._syncPawns(st);
    this.highlight(this.hl);
  }
  _ownerOf(st, k) { const r = st.regions[k]; const s = r.st.find((q) => isCastle(st, q.k) && q.by) || r.st.find((q) => q.by); return s && st.players[s.by] ? st.players[s.by] : null; }
  _syncNode(k, st) {
    const r = st.regions[k]; const n = this.nodes[k]; if (!n) return; const own = this._ownerOf(st, k);
    const sig = JSON.stringify([r.t, r.st.map((s) => s.k + s.by + (s.hp < 1 ? 0 : 1)), r.mon.map((m) => m.k + (m.by || '')), own && own.color, (r.po || []).map((x) => x.k + ((x.g || []).length)), (r.fx || []).map((f) => f.id + (f.hp > 0 ? 1 : 0)), r.env ? 1 : 0, (r.wip || []).length]);
    if (this.sig[k] === sig) return; this.sig[k] = sig;
    n.ring.material.color.set(own ? own.color : 0xecc979); n.ring.material.opacity = own ? 0.95 : 0.55; n.owner = own;
    const it = n.items; it.clear();
    const slots = []; const R = 3.1;
    // structures — painted props where we have them, procedural models for imagined ones
    r.st.slice(0, 4).forEach((s, i) => {
      const def = st.bestiary[s.k] && st.bestiary[s.k].custom ? st.bestiary[s.k] : STRUCTS[s.k] || st.bestiary[s.k]; const o = st.players[s.by]; const big = isCastle(st, s.k);
      const a = Math.PI * (1.15 + i * 0.5) ; const x = big ? 0 : Math.cos(a) * R, z = big ? -0.2 : Math.sin(a) * R * 0.6 - 0.6;
      let obj; const art = STRUCT_ART[s.k] && !(def && def.custom) ? STRUCT_ART[s.k] : null;
      if (art) { obj = figure(art, big ? 9.2 : (s.k === 'banner' ? 5.2 : 4.6)); }
      else { obj = bStruct(s.k, def && def.custom ? def : null, o ? o.color : '#c8c8d0'); obj.scale.setScalar(big ? 2.4 : 1.7); }
      obj.position.set(x, 0, z); it.add(obj);
      if (o) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6), new THREE.MeshBasicMaterial({ color: 0xf1e7c8 })); pole.position.set(x + (big ? 3.4 : 1.4), 1.6, z); it.add(pole); const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshBasicMaterial({ color: o.color, side: THREE.DoubleSide })); fl.position.set(x + (big ? 4.1 : 2.1), 2.8, z); it.add(fl); fl.userData.flag = true; }
      slots.push(s);
    });
    if ((r.wip || []).length) { const w = figure('props/pillar.webp', 3.6); w.position.set(-3.8, 0, 2.2); it.add(w); }
    // beasts
    r.mon.slice(0, 3).forEach((m, i) => {
      const def = CREATURES[m.k] || st.bestiary[m.k]; const art = CREATURE_ART[m.k]; const mine = m.by && st.players[m.by]; const big = BIG.has(m.k) || (def && def.sz > 1.2);
      const a = 0.15 + i * 0.9; const x = Math.cos(a) * (R + 1.3), z = Math.sin(a) * 2.6 + 2.4;
      let obj; if (art && !(def && def.custom)) obj = figure(art, big ? 6.2 : 3.6); else { obj = bCreature(m.k, def && def.custom ? def : null, mine ? mine.color : '#b388ff'); obj.scale.setScalar(def && def.custom ? 1.9 : 1.6); }
      obj.position.set(x, big && m.k === 'dragon' ? 1.6 : 0, z); obj.userData.mon = true; it.add(obj);
      const ringC = mine ? mine.color : '#ff5d5d'; const rg = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 28), new THREE.MeshBasicMaterial({ color: ringC, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); rg.rotation.x = -Math.PI / 2; rg.position.set(x, 0.12, z); it.add(rg);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(1.7, 18), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(x, 0.1, z); it.add(sh);
    });
    // places of interest
    (r.po || []).filter((x) => POI_ART[x.k] && !(x.k === 'camp' && !(x.g || []).length) && !(x.k === 'stronghold')).slice(0, 2).forEach((x, i) => {
      const f = figure(POI_ART[x.k], x.k === 'village' ? 4.8 : 3.8); f.position.set(-4.4 + i * 1.6, 0, -2.6 - i * 1.2); f.material.opacity = 0.95; it.add(f);
    });
    // imagined features (ranges, barriers, rivers…)
    (r.fx || []).filter((f) => f.hp > 0).slice(0, 2).forEach((f, i) => { try { const o = bFx(f); o.position.set(3.6 + i * 2, 0, -3 + i * 2.2); o.scale.setScalar(1.6); it.add(o); } catch { /* skip */ } });
    n.hot = r.mon.some((m) => !m.by);
  }
  _syncBetween(st) {
    for (const s of BETWEEN) { const g = this.btEls[s.id]; if (!g) continue; const sites = (st.between && st.between[s.id]) || []; g.userData.has = sites.length > 0; g.visible = this.frontier || sites.length > 0; }
  }
  _syncPasses(st) {
    const me = st.players[this.me]; this.gPass.clear(); if (!me) return;
    for (const p of st.passes || []) {
      if (!passKnown(st, me, p)) continue; const a = this.nodes[p.a].pos, b = this.nodes[p.b].pos; const mid = a.clone().lerp(b, 0.5); mid.y += a.distanceTo(b) * 0.38;
      const curve = new THREE.QuadraticBezierCurve3(a.clone().setY(a.y + 2), mid, b.clone().setY(b.y + 2));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.24, 5, false), new THREE.MeshBasicMaterial({ color: p.open ? 0xd7b8ff : 0xb08cff, transparent: true, opacity: 0.8, depthWrite: false })); this.gPass.add(tube);
    }
  }
  _syncPawns(st) {
    const at = {}; for (const p of Object.values(st.players)) (at[p.pos] ||= []).push(p);
    for (const id of Object.keys(this.pawns)) if (!st.players[id]) { this.root.remove(this.pawns[id].g); delete this.pawns[id]; }
    const crown = st.crown && st.crown.uid; const turn = st.tn && st.tn.uid;
    for (const p of Object.values(st.players)) {
      const me = p.id === this.me; const sig = [p.race, p.color, p.name, me, crown === p.id, turn === p.id].join('|'); let pw = this.pawns[p.id];
      if (!pw || pw.sig !== sig) {
        if (pw) this.root.remove(pw.g);
        const sub = me ? (turn === p.id ? 'YOU · YOUR TURN' : 'YOU') : (turn === p.id ? 'PLAYING NOW' : (crown === p.id ? 'HOLDS THE KEY' : ''));
        const g = makeAvatar(p.race, p.color, { me, size: me ? 6.6 : 5.6, name: p.name, sub, beacon: true, fixedTag: true });
        this.root.add(g); pw = this.pawns[p.id] = { g, sig, from: null, to: null, t: 1, pos: null };
      }
      const grp = at[p.pos]; const i = grp.indexOf(p), n = grp.length; const base = this.nodes[p.pos].pos;
      const ox = (i - (n - 1) / 2) * 5.4, oz = 7.6 - Math.abs(i - (n - 1) / 2) * 0.6;
      const target = new THREE.Vector3(base.x + ox, this.heightAt(base.x + ox, base.z + oz), base.z + oz);
      if (!pw.pos) { pw.g.position.copy(target); } else if (pw.pos !== p.pos) { pw.from = pw.g.position.clone(); pw.to = target; pw.t = 0; } else if (pw.t >= 1) pw.g.position.copy(target);
      pw.to = pw.to && pw.pos !== p.pos ? pw.to : target; pw.pos = p.pos; pw.target = target;
    }
  }

  /* ---------------------------------------------------------------- interaction state */
  highlight({ sel = null, moves = [], foes = [] } = {}) {
    this.hl = { sel, moves, foes }; if (!this.gRoute) return;
    for (const k of KEYS) {
      const n = this.nodes[k]; if (!n) continue; const m = moves.includes(k), f = foes.includes(k), s = k === sel;
      n.hi.material.color.set(s ? 0xffd86a : f ? 0xff6b7f : 0x6fe3a8); n.hi.userData.on = s || m || f; n.hi.userData.sel = s;
      if (!n.hi.userData.on) n.hi.material.opacity = 0;
    }
    // bright routes from my hero to where I could go
    this.gRoute.clear(); const me = this.st && this.st.players[this.me];
    if (me && this.nodes[me.pos]) {
      const a = this.nodes[me.pos].pos; const targets = [...moves]; if (sel && sel !== me.pos && !targets.includes(sel)) targets.push(sel);
      for (const k of targets) { const b = this.nodes[k].pos; const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; pts.push(new THREE.Vector3(x, this.heightAt(x, z) + 0.9 + Math.sin(t * Math.PI) * 1.2, z)); }
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, k === sel ? 0.3 : 0.2, 6, false), new THREE.MeshBasicMaterial({ color: k === sel ? 0xffd86a : 0x6fe3a8, transparent: true, opacity: 0.85, depthWrite: false })); this.gRoute.add(tube); }
    }
  }
  fx(key, kind) {
    const n = this.nodes[key]; if (!n) return; const c = FX_COLOR[kind] || 0xffffff;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.5, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); ring.rotation.x = -Math.PI / 2; ring.position.copy(n.pos); ring.position.y += 0.7; this.root.add(ring);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })); flash.position.copy(n.pos); flash.position.y += 3; flash.scale.set(2, 2, 1); this.root.add(flash);
    this.fxs.push({ ring, flash, life: 0, max: kind === 'win' ? 1.8 : 1.1 });
  }

  /* ---------------------------------------------------------------- camera */
  _home() { const p = this.nodes[START] ? this.nodes[START].pos : new THREE.Vector3(-70, 0, 20); this.controls.target.set(p.x + 24, 0, p.z - 6); this._setCam(80, 0.9, 0.0); }
  _setCam(dist, polar, azim) {
    const t = this.controls.target; const s = new THREE.Spherical(dist, polar, azim); const v = new THREE.Vector3().setFromSpherical(s); this.camera.position.copy(t).add(v); this.camera.lookAt(t); this.controls.update();
  }
  focus(key, zoom, instant) {
    const n = this.nodes[key]; if (!n) { this._pendingFocus = key; return; }
    const c = this.controls; const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target));
    const dist = typeof zoom === 'number' && zoom > 0 ? clamp(zoom * 3.2, 24, 180) : clamp(s.radius, 30, 90);
    const to = n.pos.clone(); to.z += 2.5;
    this._fly = instant ? null : { from: c.target.clone(), to, d0: s.radius, d1: dist, t: 0 };
    if (instant) { c.target.copy(to); this._setCam(dist, s.phi, s.theta); }
  }
  centerKey() { let best = null, bd = 1e9; for (const k of KEYS) { const n = this.nodes[k]; if (!n) continue; const d = Math.hypot(n.pos.x - this.controls.target.x, n.pos.z - this.controls.target.z); if (d < bd) { bd = d; best = k; } } return best; }
  zoomBy(f) { const c = this.controls; const off = this.camera.position.clone().sub(c.target); const r = clamp(off.length() / f, c.minDistance, c.maxDistance); off.setLength(r); this.camera.position.copy(c.target).add(off); c.update(); }
  setTilt(on) {
    this.tilt3d = on; const c = this.controls; const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target));
    this._tiltTo = { from: s.phi, to: on ? 0.95 : 0.1, t: 0 }; const b = this.tools.querySelector('.tilt'); if (b) b.classList.toggle('on', on);
  }
  _bindTools() {
    this.tools.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t;
      if (t === 'in') this.zoomBy(1.4); else if (t === 'out') this.zoomBy(1 / 1.4);
      else if (t === 'tilt') this.setTilt(!this.tilt3d);
      else if (t === 'rot') { const c = this.controls; const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target)); this._rotTo = { from: s.theta, to: s.theta + Math.PI / 2, t: 0 }; }
      else if (t === 'me') { const p = this.st && this.st.players[this.me]; if (p) this.focus(p.pos, 18); }
      else if (t === 'frontier') this.setFrontier(!this.frontier);
      else if (t === 'style') this.setStyle(this.styleId === 'continent' ? 'celestial' : 'continent');
    });
    for (const ev of ['pointerdown', 'touchstart']) this.tools.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }
  setFrontier(on) {
    this.frontier = !!on; const b = this.tools.querySelector('.fr-btn'); if (b) b.classList.toggle('on', this.frontier);
    if (this.st) this._syncBetween(this.st); if (this.onFrontier) this.onFrontier(this.frontier);
  }
  setStyle(id, silent) {
    if (!MAPS[id] || id === this.styleId) return; const cur = this.centerKey(); this.styleId = id; this.map = MAPS[id];
    try { localStorage.setItem('zp:map', id); } catch { /* ignore */ }
    this.hgrid = null; this._terrain(); this._pendingFocus = cur || START; if (!silent && this.onStyle) this.onStyle(id);
  }

  /* ---------------------------------------------------------------- tapping */
  _bindTap() {
    const el = this.renderer.domElement; let d = null;
    el.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, t: performance.now(), n: 1 }; });
    el.addEventListener('pointermove', (e) => { if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.moved = true; });
    el.addEventListener('pointerup', (e) => { if (d && !d.moved && performance.now() - d.t < 500) this._tap(e); d = null; });
    el.addEventListener('pointercancel', () => { d = null; });
  }
  _tap(e) {
    const r = this.renderer.domElement.getBoundingClientRect(); this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); this.ray.setFromCamera(this.ptr, this.camera);
    // gems first (they float above the land), then heroes' territories, then the nearest territory to the touched ground
    const gems = Object.values(this.btEls || {}).filter((g) => g.visible); const gh = this.ray.intersectObjects(gems, false)[0]; if (gh) { this.onBetween(gh.object.userData.b); return; }
    for (const [id, pw] of Object.entries(this.pawns)) { const h = this.ray.intersectObject(pw.g.userData.fig, false)[0]; if (h && pw.pos) { this.onPick(pw.pos); return; } }
    for (const k of KEYS) { const n = this.nodes[k]; if (!n) continue; const h = this.ray.intersectObjects(n.items.children.filter((o) => o.isSprite || o.isGroup), true)[0]; if (h) { this.onPick(k); return; } }
    const hit = this.ray.intersectObject(this.ground, false)[0]; if (!hit) return;
    let best = null, bd = 1e9; for (const k of KEYS) { const n = this.nodes[k]; if (!n) continue; const dd = Math.hypot(n.pos.x - hit.point.x, n.pos.z - hit.point.z); if (dd < bd) { bd = dd; best = k; } }
    if (best && bd < 12) this.onPick(best);
  }

  /* ---------------------------------------------------------------- loop */
  resize() { const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  pause() { this.paused = true; } resume() { this.paused = false; this._last = performance.now(); this.resize(); }
  _loop(now) {
    this._raf = requestAnimationFrame((t) => this._loop(t));
    if (this.paused) return; const dt = Math.min(0.05, (now - (this._last || now)) / 1000); this._last = now; const T = (now - this.t0) / 1000;
    if (this._pendingFocus && this.nodes[this._pendingFocus]) { const k = this._pendingFocus; this._pendingFocus = null; this.focus(k, 20, true); }
    const c = this.controls;
    if (this._fly) { const f = this._fly; f.t = Math.min(1, f.t + dt * 1.7); const e = 1 - Math.pow(1 - f.t, 3); c.target.lerpVectors(f.from, f.to, e); const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target)); s.radius = f.d0 + (f.d1 - f.d0) * e; this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(s)); if (f.t >= 1) this._fly = null; }
    if (this._tiltTo) { const f = this._tiltTo; f.t = Math.min(1, f.t + dt * 2.2); const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target)); s.phi = f.from + (f.to - f.from) * (1 - Math.pow(1 - f.t, 3)); this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(s)); if (f.t >= 1) this._tiltTo = null; }
    if (this._rotTo) { const f = this._rotTo; f.t = Math.min(1, f.t + dt * 2.2); const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target)); s.theta = f.from + (f.to - f.from) * (1 - Math.pow(1 - f.t, 3)); this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(s)); if (f.t >= 1) this._rotTo = null; }
    // keep the camera over the continent
    const hw = this.MW / 2 + 10, hh = this.MH / 2 + 10; c.target.x = clamp(c.target.x, -hw, hw); c.target.z = clamp(c.target.z, -hh, hh); c.target.y = this.heightAt(c.target.x, c.target.z) * 0.5;
    c.update();
    const dist = this.camera.position.distanceTo(c.target); const showNames = dist < 92;
    const near = (n) => this.camera.position.distanceTo(n.pos);
    for (const k of KEYS) {
      const n = this.nodes[k]; if (!n) continue;
      const near2 = near(n) < 130; n.label.visible = showNames && near2; n.chip.visible = !n.label.visible;
      n.ring.rotation.z += dt * 0.15; const hi = n.hi; if (hi.userData.on) { const p = 0.5 + 0.5 * Math.sin(T * 4 + n.pos.x); hi.material.opacity = (hi.userData.sel ? 0.95 : 0.55) * (0.5 + p * 0.5); hi.scale.setScalar(1 + p * 0.08); }
      if (n.hot) n.glow.material.color.set(0xff8a7a), n.glow.material.opacity = 0.2 + Math.sin(T * 3) * 0.06; else n.glow.material.opacity = 0.16;
      if (n.beam) n.beam.material.opacity = 0.16 + Math.sin(T * 2) * 0.05;
      for (const o of n.items.children) { if (o.userData.flag) o.rotation.y = Math.sin(T * 3 + n.pos.x) * 0.35; if (o.userData.mon) o.position.y += Math.sin(T * 2 + o.position.x) * 0.004; if (o.userData.update) o.userData.update(T); animateFx(o, T); }
    }
    for (const g of Object.values(this.btEls || {})) if (g.visible) { g.rotation.y += dt * 1.5; g.position.y += Math.sin(T * 2 + g.position.x) * 0.01; }
    for (const pw of Object.values(this.pawns)) {
      if (pw.t < 1 && pw.from && pw.to) { pw.t = Math.min(1, pw.t + dt * 0.7); const e = pw.t < 0.5 ? 2 * pw.t * pw.t : 1 - Math.pow(-2 * pw.t + 2, 2) / 2; pw.g.position.lerpVectors(pw.from, pw.to, e); pw.g.position.y += Math.sin(pw.t * Math.PI) * 4; if (pw.t >= 1) pw.g.position.copy(pw.target); }
      const dx = pw.to ? pw.to.x - (pw.from ? pw.from.x : pw.to.x) : 0; pw.g.userData.update(T, pw.t < 1, dx);
    }
    for (let i = this.fxs.length - 1; i >= 0; i--) { const f = this.fxs[i]; f.life += dt; const u = f.life / f.max; f.ring.scale.setScalar(1 + u * 7); f.ring.material.opacity = (1 - u) * 0.9; f.flash.scale.setScalar(2 + u * 9); f.flash.material.opacity = 1 - u; if (u >= 1) { this.root.remove(f.ring, f.flash); f.ring.geometry.dispose(); this.fxs.splice(i, 1); } }
    this.renderer.render(this.scene, this.camera);
  }
  destroy() {
    cancelAnimationFrame(this._raf); this.ro.disconnect(); this.controls.dispose(); this.renderer.dispose(); this.host.classList.remove('w3'); this.host.innerHTML = '';
  }
}
export { World3D as WorldMap };
