"""Turn pictures into matched sets of dots for the background animation.

usage: python make_points.py <vitruvian.jpg> <gray720.png> <ne_50m_land.geojson> <neuron.png> <points.js> [preview_dir]
needs: numpy scipy pillow

Sources (public domain, except the neuron; the first two from Wikimedia Commons):
  Da_Vinci_Vitruve_Luc_Viatour.jpg   Leonardo da Vinci, Vitruvian Man
  Gray720.png                        Gray's Anatomy, median section of the brain
  ne_50m_land.geojson                Natural Earth, land outlines
  neuron-blue.png                    cream neuron on blue. SOURCE AND LICENCE NOT KNOWN YET
The wave is generated here.
"""
import base64, json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

N = 30000
rng = np.random.default_rng(7)


def dither(img, n):
    """Error-diffuse a 0..1 brightness map into about n evenly spaced dots."""
    img = np.clip(img, 0, 1)
    lo, hi = 0.0, 60.0
    for _ in range(40):
        k = (lo + hi) / 2
        lo, hi = (k, hi) if np.minimum(img * k, 0.95).sum() < n else (lo, k)
    a = np.pad(np.minimum(img * k, 0.95), 1).tolist()
    pts = []
    h, w = img.shape
    noise = rng.uniform(0.3, 0.7, (h + 2, w + 2)).tolist()
    for y in range(1, h + 1):
        step = 1 if y % 2 else -1
        for x in (range(1, w + 1) if step == 1 else range(w, 0, -1)):
            v = a[y][x]
            on = v > noise[y][x]
            e = v - (1.0 if on else 0.0)
            if on:
                pts.append((x - 1, y - 1))
            a[y][x + step] += e * 7 / 16
            a[y + 1][x - step] += e * 3 / 16
            a[y + 1][x] += e * 5 / 16
            a[y + 1][x + step] += e * 1 / 16
    p = np.array(pts, float) + rng.uniform(-0.45, 0.45, (len(pts), 2))
    idx = rng.permutation(len(p))
    if len(p) < n:
        idx = np.concatenate([idx, rng.integers(0, len(p), n - len(p))])
    return p[idx[:n]]


def noise2(x, z, seed):
    g = np.random.default_rng(seed).uniform(0, 1, (64, 64))
    return nd.map_coordinates(g, [np.full_like(x, z % 64), np.mod(x, 64)], order=3, mode="grid-wrap")


def wave():
    """A range of pointed, wave-like peaks with glowing crests."""
    W, H, D = 1200, 900, 1600
    out = np.zeros((H, W))
    top = np.full(W, H, int)
    crest = np.full(W, H, float)
    glow = np.zeros(W)
    sx = np.linspace(-1, 1, W)
    # x, depth, height, width, twist
    peaks = [(0.28, 1.5, 0.62, 0.50, 0.4), (-0.62, 2.1, 1.05, 0.62, 1.9), (0.75, 2.5, 0.80, 0.60, 3.0),
             (-1.9, 2.7, 0.85, 0.70, 0.2), (0.35, 3.1, 0.80, 0.70, 5.0), (2.0, 3.2, 1.10, 0.75, 2.2),
             (-0.75, 4.0, 1.75, 0.85, 4.1), (-2.9, 4.4, 1.35, 0.95, 1.0), (1.55, 4.7, 2.15, 0.90, 0.9),
             (2.35, 4.9, 2.10, 0.70, 3.6), (0.45, 5.0, 1.25, 0.80, 2.6), (3.9, 5.2, 1.30, 1.00, 5.2),
             (-4.4, 5.4, 1.15, 1.00, 2.9), (-1.9, 5.6, 1.35, 0.80, 0.6)]
    prev = None
    for i in range(D):
        z = 1.0 + 5.4 * (i / D) ** 1.2
        x = sx * z
        h = np.zeros(W)
        for px, pz, a, w, tw in peaks:
            dx, dz = x - px, z - pz
            ang = np.arctan2(dz, dx)
            r = np.hypot(dx, dz) * (1 + 0.28 * np.cos(3 * ang + tw) + 0.12 * np.cos(7 * ang + 2 * tw))
            h = h + a * np.exp(-np.sqrt(r * r + 0.002) / w)
        h = h * 0.8 + 0.10 * (noise2(x * 2.2, z * 2.2, 3) - 0.5) + 0.05 * (noise2(x * 6, z * 6, 4) - 0.5)
        yi = np.clip((0.34 + (1.2 - h) / z * 0.62) * H, 0, H).astype(int)
        jump = top - yi
        new = (jump > 3) | (prev is None)
        crest = np.where(new, yi, crest)
        glow = np.where(new, 1.0, glow * 0.9995)
        slope = np.gradient(h, x)
        ridge = np.clip(-np.gradient(nd.gaussian_filter1d(slope, 4), x) / 14, 0, 1)
        for c in np.nonzero(jump > 0)[0]:
            ys = np.arange(yi[c], top[c])
            out[ys, c] = 0.055 + 0.10 * np.clip(slope[c] * 0.5, 0, 1) + 0.45 * ridge[c]
            out[ys, c] += 0.95 * np.exp(-(ys - yi[c]) / 7.0) * (jump[c] > 3)
            out[ys, c] += 0.32 * np.exp(-(ys - yi[c]) / 38.0) * (jump[c] > 3)
        top = np.minimum(top, yi)
        prev = h
    out = nd.gaussian_filter(out, 0.8)
    yy = np.linspace(0, 1, H)[:, None]
    out *= np.clip((1.0 - yy) / 0.3, 0, 1)              # dissolve towards the viewer
    sky = np.argwhere(np.arange(H)[:, None] < top)       # a few loose dots in the sky
    sky = sky[rng.permutation(len(sky))[:260]]
    out[sky[:, 0], sky[:, 1]] = 1
    return out, W / 2, H / 2, W / 2                      # x unit = half width


def brain(path):
    im = Image.open(path).convert("RGB").resize((1200, 1052), Image.LANCZOS)
    a = np.asarray(im, float) / 255
    L = a.mean(2)
    paper = nd.binary_opening(L > 0.93, iterations=5)
    lab, _ = nd.label(paper)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    fg = nd.binary_opening(~nd.binary_dilation(bg, iterations=5), iterations=24)
    lab, n = nd.label(fg)
    fg = lab == 1 + np.argmax(nd.sum(fg, lab, range(1, n + 1)))
    fg = nd.binary_fill_holes(fg)
    m = nd.median_filter(L, 9)                           # drops printed labels and hatching
    loc = nd.gaussian_filter(m, 28)
    v = np.clip(0.42 * m + 1.9 * (m - loc) + 0.05, 0, 1) ** 1.35
    rim = fg & ~nd.binary_erosion(fg, iterations=4)
    v = np.where(fg, v + 0.03, 0) + 0.55 * rim
    ys, xs = np.nonzero(fg)
    return v, (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, (ys.max() - ys.min()) / 2


def man(path):
    im = Image.open(path).convert("L")
    s = im.width / 662
    im = im.crop([int(v * s) for v in (24, 30, 628, 712)]).resize((1208, 1364), Image.LANCZOS)
    a = np.asarray(im, float) / 255
    ink = nd.gaussian_filter(a, 14) - nd.gaussian_filter(a, 0.7)
    v = np.clip((ink - 0.035) / 0.2, 0, 1)
    big, n = nd.label(v > 0.05)                           # remove paper grain
    size = nd.sum(v > 0.05, big, range(n + 1))
    v = np.where(size[big] > 75, v, 0) ** 0.9
    m = 8
    v[:m] = v[-m:] = 0
    v[:, :m] = v[:, -m:] = 0
    return v, 604, 682, 682


def europe(path):
    """A grid over the land; many points share each spot, and art.js draws it as one big dot."""
    def project(lon, lat):                                # equal-area, centred on Europe
        a, b, b0 = np.radians(np.asarray(lon) - 11), np.radians(lat), np.radians(52.5)
        k = np.sqrt(2 / np.maximum(1 + np.sin(b0) * np.sin(b) + np.cos(b0) * np.cos(b) * np.cos(a), 1e-6))
        return (k * np.cos(b) * np.sin(a) / 0.33,
                -k * (np.cos(b0) * np.sin(b) - np.sin(b0) * np.cos(b) * np.cos(a)) / 0.33)

    S = 1000
    land = Image.new("L", (2 * S, 2 * S), 0)
    pen = ImageDraw.Draw(land)
    for f in json.load(open(path))["features"]:
        g = f["geometry"]
        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            lon, lat = np.array(poly[0], float)[:, :2].T
            x, y = project(lon, lat)
            pen.polygon([tuple(q) for q in np.stack([(x + 1) * S, (y + 1) * S], 1)], fill=255)
    lon, lat = np.array([(-25, 35.9), (-5.6, 35.9), (-2, 36.3), (0, 37.6), (11.6, 37.7), (11.6, 34.6),
                         (40, 34.6), (40, 20), (-25, 20)], float).T
    x, y = project(lon, lat)                              # leave out North Africa
    pen.polygon([tuple(q) for q in np.stack([(x + 1) * S, (y + 1) * S], 1)], fill=0)
    a = nd.uniform_filter(np.asarray(land, float) / 255, 30)
    step = 0.036
    g = np.arange(-1 + step / 2, 1, step)
    dots = np.array([(x, y) for y in g for x in g
                     if a[int((y + 1) * S), int((x + 1) * S)] > 0.45])
    print(len(dots), "map dots")
    return dots[np.arange(N) % len(dots)]


def neuron(path):
    im = Image.open(path).convert("RGB")
    im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
    a = np.asarray(im, float) / 255
    warm = nd.gaussian_filter(a[..., 0] - a[..., 2], 0.8)  # cream is redder than blue
    paper = np.median(warm)
    v = np.clip((warm - paper - 0.07) / 0.15, 0, 1)
    v[:, :14] = v[:, -14:] = 0                            # scan edges
    lab, n = nd.label(v > 0.15, np.ones((3, 3)))          # remove speckles in the paper
    size = nd.sum(v > 0.15, lab, range(n + 1))
    v = np.where((size[lab] > 45) & (lab > 0), v, 0)
    inside = nd.distance_transform_edt(v > 0.5)
    v = v * (0.10 + 0.90 * np.exp(-inside / 7))           # brighter towards the outline
    h, w = v.shape
    return v, w / 2, h / 2, h / 2


def order(p):
    """Similar order in every set, so dots travel short, flowing paths."""
    o = np.argsort(p[:, 0])
    k = 150
    return p[np.concatenate([c[np.argsort(p[c, 1])] for c in np.array_split(o, k)])]


vit, gray, land, cell, dest = sys.argv[1:6]
sets = []
for name, (img, cx, cy, unit) in (("wave", wave()), ("brain", brain(gray)), ("man", man(vit)), ("europe", (None, 0, 0, 1)), ("neuron", neuron(cell))):
    p = europe(land) if img is None else (dither(img, N) - [cx, cy]) / unit
    sets.append(order(p))
    if len(sys.argv) > 6:
        S = 480
        pic = np.full((2 * S, 2 * S), 42.0)
        q = ((p * 0.66 + 1) * S).astype(int)
        q = q[((q >= 0) & (q < 2 * S)).all(1)]
        pic[q[:, 1], q[:, 0]] = 250
        Image.fromarray(pic.astype("uint8")).save(f"{sys.argv[6]}/{name}.png")
mix = rng.permutation(N)                                 # so a prefix is an even sample
q = np.stack([s[mix] for s in sets])
u = np.clip((q / 1.5 + 1) * 32767.5, 0, 65535).astype("<u2")
open(dest, "w").write("// Generated by tools/make_points.py. Do not edit.\nwindow.BEAM_POINTS={n:%d,range:1.5,data:'%s'};\n"
                      % (N, base64.b64encode(u.tobytes()).decode()))
