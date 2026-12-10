# Zeetapee: The Last Key

> Infinite paths. Only one victor.

A multiplayer fantasy realm built on a keyboard map. Race from **Z** to **P**, build castles, reshape mountains and seas,
summon dragons, forge your own legends, form (and break) alliances — in 5-minute bursts or weekend-long sagas, all inside
the **same campaign**. It also plays entirely over text messages (see `manual.html`).

Pure static site: **no build step**. Three.js is vendored in `vendor/`, multiplayer runs on Firebase (free tier).

---

## 1 · Put it on GitHub Pages (2 minutes)

1. Unzip and copy **everything** into the root of your `okmantz/ZEETAPEE` repo (the `index.html` must sit at the root; keep the hidden `.nojekyll` file).
2. Commit and push to `main`.
3. Repo → **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`** → Save.
4. Your game is live at `https://okmantz.github.io/ZEETAPEE/` in a minute or so.

Right now it runs in **Local Sandbox** mode: single browser, a rival AI warlock, and opening the page in a second tab gives you a second player — perfect for testing. To play with friends online, do step 2.

## 2 · Turn on online multiplayer (Firebase, ~5 minutes)

1. Go to <https://console.firebase.google.com> → **Add project** (name it e.g. `zeetapee`; Analytics off is fine). Use a *new* project, separate from your T58 ones.
2. **Build → Authentication → Get started → Sign-in method** → enable **Anonymous** (required — players get an instant account). Optionally enable **Google** so players can "save their account" across devices.
3. **Build → Realtime Database → Create database** → pick a region → start in **locked mode**.
4. In Realtime Database → **Rules** tab → paste the contents of `database.rules.json` → **Publish**.
5. **Project settings (gear) → General → Your apps → Web (`</>`)** → register an app → copy the `firebaseConfig` values into `js/firebase-config.js` (make sure `databaseURL` is included — it's shown in the Realtime Database page if the config omits it).
6. **Authentication → Settings → Authorized domains** → add `okmantz.github.io`.
7. Commit the edited `js/firebase-config.js`. (Web config keys are public identifiers, not secrets — the **Rules** are what protect your data.)

Reload the site: the badge on the home screen flips from "Local sandbox" to **● Online realms**.

### How friends join
Create a campaign → ☰ menu → **Copy invite link** (or share the 5-letter code). They tap the link or press **Join by Code**, pick a hero name, and they're in. Anyone can run many campaigns at once — the lobby lists all of yours.

---

## How it works

| Piece | File | Notes |
|---|---|---|
| Rules engine (pure JS, no DOM) | `js/engine.js` | Movement, combat, building, summoning, forging, alliances, coronation, text-command parser, sandbox AI. Runs in the browser **and** in Firebase transactions, so every action is applied atomically. |
| Game data / balance | `js/data.js` | **Tune the game here**: costs, stats, terrains, spells, AP rates (`CONF`). |
| Storage / multiplayer | `js/store.js` | `FirebaseStore` (real-time) and `LocalStore` (sandbox) share one interface. |
| **The original landscape** | `js/world.js` | The permanent foundation: the 26 territories (names, terrain, lore, links), the two painted maps and each letter's position on them, the in-between (borderland) slots and what can be founded there, and the art registry. **Edit lore/names here; never the topology.** |
| Painted world map | `js/worldmap.js` | Layer 1: pan/pinch-zoom painted map with territory medallions, structures, beasts, hero avatars, routes, hidden passes, borderland gems. DOM + CSS, no WebGL. |
| Settings | `js/settings.js` | Settings page (`#/settings`): manual, text-play guide, PDF downloads, map style, borderlands, calm mode, larger text, account. |
| Explorable territory | `js/explore3d.js`, `js/local.js` | Layer 2: deterministic walkable terrain per key (villages, caves, camps, ruins, harvest nodes). Only *changes* are stored in the campaign. |
| **Creation engine** | `js/lexicon.js`, `js/parser.js`, `js/procgen.js`, `js/creation.js` | **Imagination is the resource.** Free text → synonym-aware parser → possibility engine → procedural *specs* (JSON, a few hundred bytes) → real shared-world entities. Pure JS, **no generative AI, no image APIs, no credits.** Add vocabulary by adding one row in `lexicon.js`. |
| Procedural 3D | `js/synth3d.js` | Turns a creation spec into Three.js geometry deterministically (dragons with N wings/horns, golems, castles with towers/moat, ranges, barriers, portals, lava rivers). |
| Models | `js/models.js` | Shared procedural models incl. 8 race heroes (`bHero`). |
| Hero select | `js/hero.js` | “Choose Your Hero” screen. Portraits in `assets/heroes/` (uniform 512×512 busts). |
| UI | `js/app.js`, `css/style.css`, `css/premium.css` | Lobby, HUD, action sheets, forge, chat, text console. Mobile-first. |
| Manual & text guide | `manual.html`, `text-guide.html`, `css/doc.css` | Player-facing rules and the SMS emoji language (print-ready). PDFs in `downloads/` are regenerated with `python3 tools/make_pdfs.py`. |
| Tests | `tests/*.mjs` | `node tests/engine.test.mjs && node tests/scenarios.test.mjs && node tests/creation.test.mjs` |

**Quick vs Saga** share one action-point pool per hero: Quick trickles 1 ⚡ / 6 min (cap 15); Saga regenerates 1 ⚡ / 20 s while you are actively playing (cap 120). Flip the toggle any time — same hero, same world. Passive income from your buildings accrues for up to 24 h.

**Eras**: in *Race* campaigns the first player to reach P and hold it through the coronation timer wins the era; everyone resets to Z (keeping 60% wealth, half army) and the **world persists** — so a campaign can run for weeks. *Sandbox* campaigns never end.

---

## ✨ The Creation Engine (“Imagine”)

Type what you imagine — *“summon a massive stone golem that breaks a passage through the mountain”*, *“create a forest with a river and an abandoned castle overlooking the valley”*, *“turn the river into lava”*, *“raise an army of skeletons”*, *“open a portal to another dimension”*, *“create a secret passage underneath the enemy’s fortress”* — in the ✨ **Imagine** sheet or the text console (or over SMS). Different phrasings (“summon / create / bring into existence / I call forth a dragon”) become one intent.

**The Zeetapee Principle: imagination is the resource.** There is no creation currency. Instead:

| Limit | What it means |
|---|---|
| **Actions** | Every creation costs ⚡ energy — the natural rate limit. |
| **Scale** | A tree, wolf, fireball or cottage is 1 action; a castle 3 and a mountain range 4 are *multi-step builds* (“continue”), during which anyone may **disrupt** them. |
| **Consequences** | Creatures have *wills*. A dragon may serve, wander off, or turn on you. A flood hits your own farm. A portal can let something through. Constructs are immune to disease. |

**The Five Laws of Creation**: 1) Everything created has properties (size, element, mobility, intelligence, will, abilities, weaknesses). 2) Everything can be answered — befriend, negotiate, fight, bypass, collapse, banish, counter-summon. 3) Bigger means more steps, never more currency. 4) Creations have consequences, including for their creator. 5) The world must stay playable — Z and P are sacred and a route from Z to P may never be sealed.

Engagement commands: `befriend / negotiate with / fight / banish / recruit / dismiss / inspect <thing>`, `collapse the passage`, `attack the barrier`, `continue`, `disrupt the castle`. Host switch: `st.set.cr = false` turns creation off for a realm. Victory type **🌟 Wonders** (keep the most creations standing) is available alongside Race / Conquest / Legend.

## The world & the art pipeline

**The foundational rule:** *26 original territories. Infinite possibilities within them. One journey from Z to P.* The keyboard topology (three staggered rows, every letter a permanent territory) never changes. Players grow the world **in the space between** territories (`found` action → `state.between`), never over it.

* `assets/` holds the optimised art library (WebP): `maps/`, `heroes/`, `territories/` (one banner + thumb per letter), `scenes/`, `npc/`, `creatures/`, `props/`, `vfx/`, `textures/`, `items/`. `assets/manifest.json` maps every original upload filename to its new path, category and size.
* `tools/build_assets.py` rebuilds all of it from the original asset zip (`python3 tools/build_assets.py <unzipped Assets dir> .` — needs Pillow, OpenCV, SciPy). `tools/cutlib.py` has the background-removal helpers; `tools/letterpos.json` holds the letter coordinates for the two map paintings.
* To swap a map painting: replace the file in `assets/maps/` and update that map's coordinates in `js/world.js`.
* Sounds/music: create an `Audio` in `app.js` inside `onState()` where log events are processed (`combat`, `spawn`, `build`, `win`).

## Known limits (honest notes)

* **Client-authoritative**: rules run in each player's browser and are committed through Firebase transactions. A technically skilled cheater could write an invalid state with dev tools, and hidden info (ambushes) is visible in raw data. Fine for friends; for public/competitive play, move `applyAction` into a Firebase **Cloud Function** (the engine is plain JS and drops straight in) and tighten the rules so only the function can write `state`.
* Each campaign stores its whole state as one JSON string (< 600 KB cap in the rules) — plenty for dozens of players and hundreds of structures.
* Anonymous accounts live in the browser; clearing site data loses the hero unless the player used **Save account (Google)**.
* The 3D view uses WebGL; any phone from the last ~6 years is fine.

* Other players’ positions inside a territory are last-known, not live-streamed.
* The dragonborn and halfling hero art are upscaled crops; swap in better images at the same filenames.

## Roadmap ideas
Push notifications ("Ana ambushed you at S!"), spectator mode, guild castles, seasonal world events, AI-generated lore for forged legends, shared 3D sculpting of terrain heights, sound design.
