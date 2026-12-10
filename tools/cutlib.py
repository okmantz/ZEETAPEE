"""Background removal + helpers used by build_assets.py (pure numpy/opencv/scipy/Pillow)."""
import numpy as np, cv2
from scipy import ndimage as ndi
from PIL import Image


def _design(h, w):
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    x = xs / w - 0.5
    y = ys / h - 0.5
    return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1)


def cutout(im, T=11.0, lw=0.35, border=0.03, minfrac=0.0015, holefrac=0.004, feather=1.2, shrink=1, keep_rel=0.06):
    """Remove a smooth studio background by fitting a quadratic colour field to the frame."""
    rgb = np.array(im.convert('RGB'))
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    D = _design(h, w)
    bw = max(3, int(min(h, w) * border))
    ring = np.zeros((h, w), bool)
    ring[:bw] = 1; ring[-bw:] = 1; ring[:, :bw] = 1; ring[:, -bw:] = 1
    use = ring.copy()
    fit = np.zeros_like(lab)
    wts = np.array([lw ** 2, 1, 1], np.float32)
    for _ in range(4):
        A = D[use]
        for c in range(3):
            coef, *_ = np.linalg.lstsq(A, lab[..., c][use], rcond=None)
            fit[..., c] = D @ coef
        d = np.sqrt(((lab - fit) ** 2 * wts).sum(-1))
        use = ring & (d < T * 0.7)
        if use.sum() < 200:
            break
    d = np.sqrt(((lab - fit) ** 2 * wts).sum(-1))
    fg = d > T
    fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
    lab_c, n = ndi.label(fg)
    if n:
        sizes = ndi.sum(fg, lab_c, range(1, n + 1))
        big = sizes.max()
        keep = np.zeros(n + 1, bool)
        keep[1:] = (sizes >= minfrac * h * w) & (sizes >= keep_rel * big)
        fg = keep[lab_c]
    inv = ~fg
    lab_i, n = ndi.label(inv)
    if n:
        sizes = ndi.sum(inv, lab_i, range(1, n + 1))
        touch = set(np.unique(np.concatenate([lab_i[0], lab_i[-1], lab_i[:, 0], lab_i[:, -1]])))
        for i in range(1, n + 1):
            if i not in touch and sizes[i - 1] < holefrac * h * w:
                fg[lab_i == i] = True
    m = fg.astype(np.float32)
    if shrink:
        m = cv2.erode(m, np.ones((3, 3), np.uint8), iterations=shrink)
    m = cv2.GaussianBlur(m, (0, 0), feather)
    a = np.clip((m - 0.35) / 0.45, 0, 1)
    out = np.dstack([rgb, (a * 255).astype(np.uint8)])
    return Image.fromarray(out, 'RGBA'), fg


def cutout2(im, T1=11.0, T2=8.5, lw=0.30, **kw):
    """Two-pass cut-out: pass 1 fits a smooth field; pass 2 re-estimates the background locally
    (normalised convolution around the subject) so floor reflections and horizon lines vanish."""
    c1, fg1 = cutout(im, T=T1, **kw)
    rgb = np.array(im.convert('RGB'))
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    s = 0.25
    sm = cv2.resize(lab, (max(8, int(w * s)), max(8, int(h * s))), interpolation=cv2.INTER_AREA)
    k = max(3, int(min(sm.shape[:2]) * 0.05)) | 1
    fgs = cv2.resize(fg1.astype(np.uint8), (sm.shape[1], sm.shape[0]), interpolation=cv2.INTER_NEAREST)
    fgs = cv2.dilate(fgs, np.ones((k, k), np.uint8))
    m = (1 - fgs).astype(np.float32)
    est = np.zeros_like(sm)
    filled = np.zeros(sm.shape[:2], np.float32)
    for sig in (3, 6, 12, 24, 48):
        num = cv2.GaussianBlur(sm * m[..., None], (0, 0), sig)
        den = cv2.GaussianBlur(m, (0, 0), sig)
        ok = (den > 0.05) & (filled == 0)
        est[ok] = (num[ok] / den[ok][:, None])
        filled[ok] = 1
        if filled.all():
            break
    est = cv2.resize(est, (w, h), interpolation=cv2.INTER_CUBIC)
    wts = np.array([lw ** 2, 1, 1], np.float32)
    d = np.sqrt(((lab - est) ** 2 * wts).sum(-1))
    fg = (d > T2) & cv2.dilate(fg1.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
    fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
    lab_c, n = ndi.label(fg)
    if n:
        sizes = ndi.sum(fg, lab_c, range(1, n + 1))
        keep = np.zeros(n + 1, bool)
        keep[1:] = (sizes >= 0.0015 * h * w) & (sizes >= 0.06 * sizes.max())
        fg = keep[lab_c]
    inv = ~fg
    lab_i, n = ndi.label(inv)
    if n:
        sizes = ndi.sum(inv, lab_i, range(1, n + 1))
        touch = set(np.unique(np.concatenate([lab_i[0], lab_i[-1], lab_i[:, 0], lab_i[:, -1]])))
        hf = kw.get('holefrac', 0.004)
        for i in range(1, n + 1):
            if i not in touch and sizes[i - 1] < hf * h * w:
                fg[lab_i == i] = True
    mm = cv2.erode(fg.astype(np.float32), np.ones((3, 3), np.uint8), iterations=1)
    mm = cv2.GaussianBlur(mm, (0, 0), 1.1)
    a = np.clip((mm - 0.35) / 0.45, 0, 1)
    return Image.fromarray(np.dstack([rgb, (a * 255).astype(np.uint8)]), 'RGBA'), fg


def checker_to_alpha(im, tol=14, gain=70.0):
    """Assets with a *baked-in* transparency checkerboard: turn the two checker greys into alpha."""
    rgb = np.array(im.convert('RGB')).astype(np.float32)
    h, w = rgb.shape[:2]
    c = rgb[:96, :96].reshape(-1, 3)
    q = (c // 8 * 8).astype(np.int32)
    vals, counts = np.unique(q, axis=0, return_counts=True)
    order = np.argsort(-counts)
    greys = []
    for i in order:
        v = vals[i]
        if abs(int(v[0]) - int(v[1])) < 10 and abs(int(v[1]) - int(v[2])) < 10:
            if not any(abs(int(v[0]) - g) < 24 for g in greys):
                greys.append(int(v[0]) + 4)
        if len(greys) == 2:
            break
    if len(greys) < 2:
        greys = greys + [greys[0]]
    dist = np.min([np.abs(rgb - g).max(-1) for g in greys], axis=0)
    a = np.clip((dist - tol * 0.5) / gain, 0, 1)
    a = cv2.GaussianBlur(a, (0, 0), 0.8)
    bm = np.mean(greys)
    with np.errstate(divide='ignore', invalid='ignore'):
        f = np.where(a[..., None] > 0.02, (rgb - (1 - a[..., None]) * bm) / np.maximum(a[..., None], 0.02), 0)
    f = np.clip(f, 0, 255)
    return Image.fromarray(np.dstack([f.astype(np.uint8), (a * 255).astype(np.uint8)]), 'RGBA')


def trim(im, pad=0.02, thresh=8):
    a = np.array(im.split()[-1])
    ys, xs = np.where(a > thresh)
    if not len(ys):
        return im
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    p = int(max(x1 - x0, y1 - y0) * pad)
    return im.crop((max(0, x0 - p), max(0, y0 - p), min(im.width, x1 + p), min(im.height, y1 + p)))
