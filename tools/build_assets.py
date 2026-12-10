#!/usr/bin/env python3
"""
Zeetapee asset pipeline.

Usage:  python3 tools/build_assets.py <folder-with-the-original-Assets> [<repo-root>]

Takes the original 108 art files (large PNG/JPEG, hash-named) and produces the optimized,
semantically named WebP set the game loads from /assets, plus assets/manifest.json.
It also builds the *uniform* hero avatars (cut out, framed and cropped identically).
Nothing here is needed at runtime - re-run it only if you replace the source art.
"""
import json, os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cutlib import cutout, cutout2, checker_to_alpha, trim

SRC = sys.argv[1]
ROOT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets')
files = sorted(os.listdir(SRC))
by_prefix = {}
for f in files:
    by_prefix[f[:10]] = f


def src(prefix):
    return Image.open(os.path.join(SRC, by_prefix[prefix]))


def save(im, rel, q=84, **kw):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6, **kw)
    return rel


def fit(im, maxw=None, maxh=None):
    im = im.copy()
    w, h = im.size
    s = min((maxw or 1e9) / w, (maxh or 1e9) / h, 1.0)
    if s < 1:
        im = im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    return im


# prefix, category, name, mode, description
A = [
    ('-aFj7FRI-v', 'scenes', 'valley-village', 'scene', 'Lantern-lit village in a mountain valley'),
    ('21WF37puZU', 'npc', 'orc-warrior', 'cut', 'Orc warrior'),
    ('2w7s23Pf60', 'scenes', 'haunted-swamp', 'scene', 'Haunted teal swamp'),
    ('3MUiEIHzB6', 'textures', 'dirt', 'tex', 'Tileable dirt'),
    ('3crvqs9DaV', 'props', 'crystal-tree', 'cut', 'Teal blossom tree'),
    ('6JVnIBh-Lv', 'props', 'stone-bridge', 'cut', 'Stone arch bridge'),
    ('6XJscXmL66', 'props', 'pitcher-plants', 'cut', 'Carnivorous plants'),
    ('6_Og6q6Hph', 'props', 'crystal-cluster', 'cut', 'Purple and teal crystals'),
    ('74d_Uud_w8', 'creatures', 'dragon', 'cut', 'Bronze dragon'),
    ('7_5NlC4PNY', 'scenes', 'snow-peaks', 'scene', 'Snow-capped mountain valley'),
    ('7_U0Wud0zB', 'props', 'berry-bush', 'cut', 'Berry bush'),
    ('8Lr9pM3L9c', 'vfx', 'arcane-ring', 'cut', 'Gold and blue arcane ring'),
    ('8bB1Qy_ipl', 'scenes', 'cliff-city', 'scene', 'Sunlit city of spires on a cliff'),
    ('9dCtBY5vXa', 'textures', 'rock', 'tex', 'Tileable grey rock'),
    ('9zm_jrDyP2', 'props', 'castle', 'cut', 'Large stone castle'),
    ('A3FpmGmmd0', 'npc', 'tiefling-warlord', 'cut', 'Horned warlord'),
    ('ADF0areVl3', 'vfx', 'fireball', 'checker', 'Fireball'),
    ('AUzJ7JV6u-', 'vfx', 'void-tendrils', 'checker', 'Purple void tendrils'),
    ('AXlw7w0W9c', 'npc', 'fairy-moth', 'cut', 'Butterfly-winged fairy'),
    ('AfCDFDZ9R1', 'npc', 'shadow-walker', 'cut', 'Shadow wanderer'),
    ('BS1NZ4kHbg', 'creatures', 'spirit-steed', 'cut', 'Flame-maned spirit steed'),
    ('C1fGPgQqkf', 'props', 'knight-helm', 'cut', 'Knight helm'),
    ('CnQmsn3FKC', 'textures', 'planks', 'tex', 'Tileable wood planks'),
    ('CrWxwKDolK', 'props', 'village-set', 'cut', 'Village buildings sheet'),
    ('DQRm1IndCl', 'props', 'gatehouse', 'cut', 'Castle gatehouse'),
    ('EbTLJxwzp2', 'scenes', 'floating-islands', 'scene', 'Floating snowy islands'),
    ('Er5KKyPOED', 'props', 'rock-arch', 'cut', 'Rock arch / cave mouth'),
    ('Fq_fkeymLS', 'props', 'sword', 'cut', 'Ornate sword'),
    ('I3P00X4t1L', 'creatures', 'troll', 'cut', 'Troll'),
    ('KdO2NXCNew', 'vfx', 'portal', 'cut', 'Galaxy portal'),
    ('L79sMQRsPF', 'props', 'shrine', 'cut', 'Golden shrine statue'),
    ('LwaHiW9tUY', 'props', 'cottage', 'cut', 'Thatched cottage'),
    ('MAP 1.png', 'maps', 'continent', 'map', 'The original landscape - painted continent'),
    ('Map 2.png', 'maps', 'celestial', 'map', 'The original landscape - floating realms'),
    ('NSYgaC-90Y', 'props', 'temple', 'cut', 'Classical temple'),
    ('O8Dm7d_zON', 'props', 'glow-flowers', 'cut', 'Glowing blue flowers'),
    ('O9foSamYpP', 'npc', 'dragonborn-knight', 'cut', 'Dragonborn knight'),
    ('PExtEh14TI', 'props', 'dead-roots', 'cut', 'Tangled roots'),
    ('PnvIHbKTAr', 'props', 'log', 'cut', 'Fallen log'),
    ('Q-917KH8KL', 'npc', 'dwarf-smith', 'cut', 'Dwarf'),
    ('QNAJVxpZhG', 'npc', 'mermaid', 'cut', 'Mermaid'),
    ('RAtS2ZQJak', 'scenes', 'crystal-cavern', 'scene', 'Glowing crystal cavern'),
    ('Rugfos7Hof', 'textures', 'cobble', 'tex', 'Tileable cobblestone'),
    ('S2tyWmcdEW', 'items', 'item-sheet', 'sheet', 'Crystals, swords, potions, chests, shields'),
    ('T5kFvB97gI', 'npc', 'archivist', 'cut', 'Wizard-gnome archivist (guide)'),
    ('VIXbWvhHTM', 'npc', 'wayfarer', 'cut', 'Human wayfarer'),
    ('VYPhQKUy2s', 'creatures', 'griffin', 'cut', 'Griffin'),
    ('W1NZG4X9uK', 'scenes', 'sunken-ruins', 'scene', 'Underwater teal ruins'),
    ('World 2.jp', 'scenes', 'green-valley', 'scene', 'Bright mountain valley'),
    ('World.jpeg', 'scenes', 'autumn-crags', 'scene', 'Rugged autumn valley'),
    ('XfCn8n0ewe', 'scenes', 'undersea-city', 'scene', 'Underwater crystal city'),
    ('YGc5qyb8Ad', 'props', 'potion', 'cut', 'Green potion'),
    ('Z9JX1yKCRp', 'props', 'grass-mound', 'cut', 'Grassy mound'),
    ('Zup_NwydY0', 'npc', 'elf-mage', 'cut', 'Elven lady'),
    ('_FvPOXQsXV', 'props', 'last-key', 'cut', 'The Last Key'),
    ('_JIdQdQlqL', 'props', 'tudor-house', 'cut', 'Timber-frame house'),
    ('_trjnPIfzg', 'vfx', 'ice-burst', 'checker', 'Ice burst'),
    ('aOv2r9Lgox', 'creatures', 'mantis', 'cut', 'Giant mantis'),
    ('an71oYsnE7', 'props', 'pillar', 'cut', 'Ruined pillar'),
    ('aqnz5_EllK', 'npc', 'elf-ranger', 'cut', 'Elven ranger'),
    ('bFcgHYgNTv', 'vfx', 'light-beam', 'checker', 'Green light beam'),
    ('c17Xg7xVHy', 'scenes', 'cloud-valley', 'scene', 'Cloudy forest valley'),
    ('dbx7Jhs4j-', 'scenes', 'storm-coast', 'scene', 'Dark ruins on a stormy sea'),
    ('eLZCgKxKmR', 'creatures', 'sea-serpent', 'cut', 'Sea serpent'),
    ('ePVC2ZFEoz', 'scenes', 'ancient-grove', 'scene', 'Ancient grove with ruins'),
    ('eWRhAlxZfE', 'props', 'bow', 'cut', 'Longbow'),
    ('ew4mR9YT-U', 'scenes', 'alpine-village', 'scene', 'Alpine village with a river'),
    ('fzp2Y5dhNL', 'props', 'wall-tower', 'cut', 'Wall and tower'),
    ('g8M4V0bbJG', 'props', 'ruined-arches', 'cut', 'Ruined arches'),
    ('gG0_s2atnb', 'textures', 'ice', 'tex', 'Tileable ice'),
    ('gId4eHHYnD', 'vfx', 'rune-circle', 'glow', 'Blue rune circle'),
    ('gKX8a1go1m', 'props', 'dock', 'cut', 'Wooden dock'),
    ('gtBVWxsCOE', 'creatures', 'wolf', 'cut', 'Dire wolf'),
    ('hnWxCvnFGM', 'scenes', 'canal-city', 'scene', 'Colourful harbour city'),
    ('iZKZIPtLXA', 'props', 'watchtower', 'cut', 'Stone watchtower'),
    ('jPca2d612n', 'npc', 'water-spirit', 'cutsoft', 'Water spirit'),
    ('jbrXwNMZLw', 'textures', 'sand', 'tex', 'Tileable sand'),
    ('jfRsnOY2AG', 'scenes', 'canyon-city', 'scene', 'Sandstone city in a canyon'),
    ('jvCcz0IIde', 'scenes', 'red-canyon', 'scene', 'Red canyon temple'),
    ('lSiXcDkxyp', 'scenes', 'lagoon', 'scene', 'Tropical lagoon'),
    ('lp6Jbs9y3x', 'npc', 'dryad', 'cut', 'Dryad'),
    ('lspUfrvbPz', 'scenes', 'floating-ruins', 'scene', 'Floating black rocks over a ruined city'),
    ('mZh1BUnEmS', 'npc', 'stone-druid', 'cut', 'Bearded stone druid'),
    ('nKV-yvIS-L', 'textures', 'grass', 'tex', 'Tileable grass'),
    ('nk2K1pHqa7', 'props', 'reeds', 'cut', 'Reeds'),
    ('oOYHaWaQ8d', 'npc', 'goblin-shaman', 'cut', 'Goblin shaman'),
    ('pvghUrYSqb', 'scenes', 'golden-city', 'scene', 'Golden city with bridges'),
    ('qVNtsgMIGp', 'npc', 'angel', 'cutsoft', 'Angel'),
    ('rCthEOm1Pe', 'textures', 'metal', 'tex', 'Tileable riveted metal'),
    ('r_v8E-gYBg', 'npc', 'ice-spirit', 'cutsoft', 'Ice spirit'),
    ('s7FmXh5szP', 'creatures', 'bear', 'cut', 'Cave bear'),
    ('sB2Nl4_rjO', 'props', 'plate-armor', 'cut', 'Plate armour'),
    ('sCMJbThpqQ', 'scenes', 'violet-ruins', 'scene', 'Violet magical ruins'),
    ('sk9i31KF7H', 'textures', 'lava', 'tex', 'Tileable lava'),
    ('tbr3Zlw6wx', 'textures', 'snow', 'tex', 'Tileable snow'),
    ('tec6XFsegm', 'npc', 'halfling-scout', 'cut', 'Halfling'),
    ('uSz7bUDQPp', 'npc', 'captain', 'cut', 'Human captain'),
    ('vBlSO2H7Sh', 'props', 'mushrooms', 'cut', 'Glowing mushrooms'),
    ('vo21rZZg8a', 'props', 'crystal-staff', 'cut', 'Crystal staff'),
    ('wCNPBbxOHx', 'scenes', 'desert-canyon', 'scene', 'Desert canyon with travellers'),
    ('wKLQy5MCJi', 'props', 'vines', 'cut', 'Hanging vines'),
    ('wNM8KX41qd', 'npc', 'drow-blade', 'cut', 'Drow'),
    ('wp4REEJQ4T', 'props', 'cliff-rock', 'cut', 'Cliff rock'),
    ('xKhVj1RfGm', 'creatures', 'golem', 'cut', 'Stone golem'),
    ('yTRGfK8qkf', 'props', 'mossy-rocks', 'cut', 'Mossy rocks'),
    ('z2tvdN59si', 'npc', 'fairy', 'cutsoft', 'Pastel fairy'),
    ('zHMvsSlJRd', 'props', 'boulders', 'cut', 'Boulders'),
    ('zM0PiM0pBn', 'vfx', 'lightning', 'checker', 'Lightning bolt'),
]
assert len(A) == 108, len(A)

manifest = {}
CACHE = os.environ.get('ZP_CACHE', '/tmp/zp_cut')
os.makedirs(CACHE, exist_ok=True)
HERO_SRC = {'elf-mage','wayfarer','dwarf-smith','tiefling-warlord','dragonborn-knight','halfling-scout','drow-blade','orc-warrior'}


def note(prefix, cat, name, rel, w, h, desc):
    manifest[by_prefix[prefix]] = {'file': rel, 'category': cat, 'name': name, 'size': [w, h], 'about': desc}


CUT = {}   # name -> RGBA (full res, trimmed) kept for hero building
for prefix, cat, name, mode, desc in A:
    im = src(prefix)
    rel = f'{cat}/{name}.webp'
    if mode == 'scene':
        o = fit(im.convert('RGB'), 1600, 1600)
        save(o, rel, 80)
    elif mode == 'map':
        if name == 'continent':
            o = im.convert('RGB')
            save(o, rel, 86)
            save(fit(o, 1600), f'maps/{name}-1600.webp', 84)
        else:
            o = im.convert('RGB')
            save(o, rel, 88)
            save(fit(o, 1600), f'maps/{name}-1600.webp', 84)
    elif mode == 'tex':
        o = fit(im.convert('RGB'), 512, 512)
        save(o, rel, 80)
    elif mode == 'sheet':
        o = fit(im.convert('RGB'), 2048)
        save(o, rel, 82)
    elif mode == 'glow':   # dark background art meant to be composited with mix-blend-mode: screen
        o = fit(im.convert('RGB'), 768)
        save(o, rel, 82)
    elif mode == 'checker':
        c = trim(checker_to_alpha(im), 0.03)
        o = fit(c, 768)
        save(o, rel, 85)
    else:  # cut / cutsoft
        big = im.convert('RGB')
        big.thumbnail((1408, 1408))
        cp = os.path.join(CACHE, name + '.png')
        if os.path.exists(cp):
            c = Image.open(cp).convert('RGBA')
        else:
            hero = name in HERO_SRC
            if mode == 'cut':
                c, fg = cutout2(big, T1=11.0, T2=9.0, lw=0.30, holefrac=0.0004 if hero else 0.004)
            else:
                c, fg = cutout2(big, T1=6.0, T2=5.0, lw=0.5, holefrac=0.004)
            c.save(cp)
        CUT[name] = c
        o = fit(trim(c, 0.02), 720)
        save(o, rel, 86)
    note(prefix, cat, name, rel, *o.size, desc)
    print('ok', rel, o.size)

# ------------------------------------------------------------------ hero portraits
# One portrait per race. Every portrait is cut out, then framed with the SAME rules so the
# set looks like one family:   bust = 512x512, head-and-shoulders, same head height, same backdrop treatment.
#                              full = 600x900 transparent, same figure height, feet on the same line.
HEROES = {
    #  race        source cutout   backdrop colour
    'elf':        ('elf-mage',          (123, 216, 143)),
    'human':      ('wayfarer',          (111, 168, 255)),
    'dwarf':      ('dwarf-smith',       (224, 161, 90)),
    'tiefling':   ('tiefling-warlord',  (255, 106, 92)),
    'dragonborn': ('dragonborn-knight', (230, 195, 74)),
    'halfling':   ('halfling-scout',    (185, 217, 108)),
    'drow':       ('drow-blade',        (154, 140, 255)),
    'orc':        ('orc-warrior',       (139, 195, 74)),
}


def figure_box(c):
    a = np.array(c.split()[-1])
    ys, xs = np.where(a > 40)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def backdrop(size, col, seed):
    w, h = size
    rng = np.random.RandomState(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w * 0.5, h * 0.42
    r = np.sqrt(((xx - cx) / w) ** 2 + ((yy - cy) / h) ** 2)
    glow = np.clip(1 - r * 1.55, 0, 1) ** 1.6
    base = np.array([10, 12, 30], np.float32)
    colv = np.array(col, np.float32)
    img = base[None, None, :] * (1 - glow[..., None]) + (colv * 0.55 + base * 0.45)[None, None, :] * glow[..., None]
    vig = np.clip(1.08 - r * 0.9, 0.35, 1)[..., None]
    img = img * vig
    # soft floor light
    floor = np.clip((yy - h * 0.78) / (h * 0.22), 0, 1)[..., None]
    img = img + floor * colv[None, None, :] * 0.10
    noise = rng.normal(0, 2.2, (h, w, 1)).astype(np.float32)
    return Image.fromarray(np.clip(img + noise, 0, 255).astype(np.uint8), 'RGB')


def shadow_of(c, blur=14, op=0.55, off=(0, 8)):
    a = c.split()[-1].point(lambda v: int(v * op))
    sh = Image.new('RGBA', c.size, (0, 0, 0, 0))
    sh.putalpha(a)
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    return sh


BUST = 512
BUST_K = {'elf': 0.34, 'human': 0.38, 'drow': 0.35, 'dwarf': 0.50, 'tiefling': 0.47, 'dragonborn': 0.46, 'halfling': 0.47, 'orc': 0.45}


def drop_plinth(c):
    """Heroes stand on little stone plinths: delete everything wider than the figure in the bottom 9 %."""
    x0, y0, x1, y1 = figure_box(c)
    H = y1 - y0
    a = np.array(c.split()[-1]).copy()
    ref = a[int(y0 + H * 0.70):int(y0 + H * 0.88)] > 40
    cols = np.where(ref.any(0))[0]
    lo, hi = cols.min(), cols.max()
    pad = int((hi - lo) * 0.10)
    cut_y = int(y0 + H * 0.91)
    a[cut_y:, :max(0, lo - pad)] = 0
    a[cut_y:, hi + pad:] = 0
    # soft fade of the very bottom so the boots melt into the floor glow
    fade_from = int(y0 + H * 0.965)
    for y in range(fade_from, min(a.shape[0], y1 + 2)):
        t = 1 - (y - fade_from) / max(1, (y1 - fade_from))
        a[y] = (a[y] * max(0.0, t)).astype(np.uint8)
    out = c.copy()
    out.putalpha(Image.fromarray(a))
    return out
for race, (cutname, col) in HEROES.items():
    c = CUT[cutname]
    c = drop_plinth(c)
    x0, y0, x1, y1 = figure_box(c)
    H = y1 - y0
    # --- bust: crop head & shoulders using a fixed proportion of figure height
    # head centre x = centroid of the top 12 % of the figure
    a = np.array(c.split()[-1]).astype(np.float32)
    top = a[y0:y0 + int(H * 0.12)]
    ys, xs = np.where(top > 60)
    hx = xs.mean() if len(xs) else (x0 + x1) / 2
    side = int(H * BUST_K.get(race, 0.46))
    left = int(hx - side / 2)
    topy = int(y0 - H * 0.04)
    pad = side
    canvas = Image.new('RGBA', (c.width + 2 * pad, c.height + 2 * pad), (0, 0, 0, 0))
    canvas.paste(c, (pad, pad))
    crop = canvas.crop((left + pad, topy + pad, left + pad + side, topy + pad + side)).resize((BUST, BUST), Image.LANCZOS)
    bg = backdrop((BUST, BUST), col, hash(race) & 0xffff)
    bg = bg.convert('RGBA')
    bg.alpha_composite(shadow_of(crop, 10, 0.5, (0, 0)))
    bg.alpha_composite(crop)
    # thin inner vignette at the bottom so the cut-off at the chest is soft and intentional
    fade = Image.new('RGBA', (BUST, BUST), (0, 0, 0, 0))
    d = ImageDraw.Draw(fade)
    for i in range(110):
        d.line([(0, BUST - 110 + i), (BUST, BUST - 110 + i)], fill=(8, 10, 26, int(210 * (i / 110) ** 1.8)))
    bg.alpha_composite(fade)
    save(bg.convert('RGB'), f'heroes/{race}.webp', 88)
    # --- full body, transparent, uniform height and baseline
    FW, FH = 600, 900
    tgt_h = int(FH * 0.90)
    s = tgt_h / H
    fig = c.crop((x0, y0, x1, y1))
    fig = fig.resize((max(1, int(fig.width * s)), tgt_h), Image.LANCZOS)
    if fig.width > FW * 0.96:
        s2 = FW * 0.96 / fig.width
        fig = fig.resize((int(fig.width * s2), int(fig.height * s2)), Image.LANCZOS)
    full = Image.new('RGBA', (FW, FH), (0, 0, 0, 0))
    full.alpha_composite(shadow_of(fig, 10, 0.45), ((FW - fig.width) // 2, FH - fig.height - int(FH * 0.04) + 6))
    full.alpha_composite(fig, ((FW - fig.width) // 2, FH - fig.height - int(FH * 0.04)))
    save(full, f'heroes/{race}-full.webp', 88)
    manifest[f'heroes/{race}'] = {'file': f'heroes/{race}.webp', 'category': 'heroes', 'name': race, 'about': f'{race} bust portrait 512x512 (uniform crop)'}
    print('hero', race)

# ------------------------------------------------------------------ territory scene cards + map thumbnails
TER = {
    # key: scene file (relative to assets/)   -- must match js/world.js
    'Q': 'scenes/cloud-valley', 'W': 'scenes/snow-peaks', 'E': 'scenes/floating-islands', 'R': 'scenes/autumn-crags',
    'T': 'places/village-forest', 'Y': 'scenes/crystal-cavern', 'U': 'places/frostkeep', 'I': 'places/winter-citadel',
    'O': 'places/forge-hall', 'P': 'places/sunspire',
    'A': 'scenes/storm-coast', 'S': 'scenes/valley-village', 'D': 'places/village-night', 'F': 'scenes/green-valley',
    'G': 'scenes/ancient-grove', 'H': 'scenes/haunted-swamp', 'J': 'scenes/red-canyon', 'K': 'scenes/desert-canyon',
    'L': 'scenes/lagoon',
    'Z': 'places/village-hill', 'X': 'places/old-mine', 'C': 'scenes/canyon-city', 'V': 'scenes/alpine-village',
    'B': None, 'N': 'scenes/violet-ruins', 'M': 'scenes/canal-city',
}
LP = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'letterpos.json')))
cont = Image.open(os.path.join(SRC, by_prefix['MAP 1.png'])).convert('RGB')
W, H = cont.size
os.makedirs(os.path.join(OUT, 'territories'), exist_ok=True)
for k, rel in TER.items():
    x, y = LP['m1'][k]
    # thumbnail = square crop of the continent map around the territory
    side = int(W * 0.115)
    cx, cy = int(x * W), int(y * H)
    th = cont.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)).resize((320, 320), Image.LANCZOS)
    save(th, f'territories/{k.lower()}-thumb.webp', 82)
    if rel is None:   # no dedicated painting: use a wide crop of the continent map itself
        bw, bh = int(W * 0.2), int(W * 0.2 * 0.56)
        ban = cont.crop((cx - bw // 2, cy - bh // 2, cx + bw // 2, cy + bh // 2)).resize((1280, 717), Image.LANCZOS)
        save(ban, f'territories/{k.lower()}.webp', 84)
    else:
        p = os.path.join(OUT, rel + '.webp') if os.path.exists(os.path.join(OUT, rel + '.webp')) else os.path.join(OUT, rel + '.jpg')
        im = Image.open(p).convert('RGB')
        save(fit(im, 1200), f'territories/{k.lower()}.webp', 82)
print('territories done')

json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print('manifest', len(manifest))
