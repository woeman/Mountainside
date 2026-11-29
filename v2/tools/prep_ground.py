#!/usr/bin/env python3
"""Procedural, seamlessly tiling close-up ground textures for the terrain shader.

The satellite image is 10 m per pixel, so at medium and close zoom it smears: one image pixel covers several
metres of screen. The terrain shader keeps the satellite colour as the large-scale truth and multiplies in these
detail textures near the camera, so grass reads as blades, bare ground as grit and pebbles, granite as speckled
rock and the forest floor as leaf litter. Height maps let the shader blend materials by height (crisp, natural
edges instead of one colour fading into the next) and add fine bump shading.

Will's three textures (assets/ground: alpine grass, pasture/lawn, eucalypt forest floor) are used for the
tussock, pasture, lawn and leaf-litter tiles: made seamless by a half-offset cross-fade, resized, and given a
height map from their fine luminance detail. Soil/grit and granite are procedural (below).

Output: src/data/ground.js with a 3 x 2 atlas (OUT px tiles) of colour and height, both JPEG, plus each tile's
mean colour so the shader can use the textures as a ratio around 1 (the satellite colour is kept on average).
Tiles: 0 pasture grass, 1 snow-grass tussock, 2 soil and granite grit, 3 granite, 4 eucalypt leaf litter,
5 mown lawn. Everything is generated from fixed seeds; nothing is photographed.
Run: python3 tools/prep_ground.py
"""
import base64, io, json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 512      # procedural generation size
OUT = 768    # atlas tile size
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def fnoise(rng, n, beta, lo=1, hi=None):
    """Periodic (tileable) fractal noise via FFT: amplitude ~ f^-beta between frequencies lo..hi, normalised 0..1."""
    fx = np.fft.fftfreq(n) * n
    f = np.sqrt(fx[None, :] ** 2 + fx[:, None] ** 2)
    hi = hi or n / 2
    amp = np.where((f >= lo) & (f <= hi), 1.0 / np.maximum(f, 1) ** beta, 0)
    ph = rng.uniform(0, 2 * np.pi, (n, n))
    z = np.real(np.fft.ifft2(amp * np.exp(1j * ph)))
    z -= z.min(); z /= max(z.max(), 1e-9)
    return z


def wrap_draw(draw_fn, n, x, y, pad):
    """Call draw_fn at (x, y) and at its wrapped copies so strokes that cross an edge continue on the other side."""
    for dx in (-n, 0, n):
        for dy in (-n, 0, n):
            if -pad <= x + dx <= n + pad and -pad <= y + dy <= n + pad:
                draw_fn(x + dx, y + dy)


def blades(rng, col, hgt, count, length, width, palette, clump=None, lean=None, hval=(150, 255)):
    """Grass blades seen from above and at an angle: thin tapered strokes, tips lighter, roots darker."""
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    for _ in range(count):
        x, y = rng.uniform(0, N), rng.uniform(0, N)
        if clump is not None and rng.random() > clump[int(y) % N, int(x) % N]:
            continue
        L = rng.uniform(*length)
        a = rng.uniform(0, 2 * np.pi) if lean is None else lean + rng.normal(0, 0.6)
        c = palette[rng.integers(len(palette))]
        k = rng.uniform(0.75, 1.2)
        segs = 4
        pts = [(x + math.cos(a + 0.15 * s * rng.normal()) * L * s / segs, y + math.sin(a) * L * s / segs) for s in range(segs + 1)]
        for s in range(segs):
            t = s / segs
            cc = tuple(int(min(255, v * k * (0.7 + 0.5 * t))) for v in c)
            hv = int(hval[0] + (hval[1] - hval[0]) * t)
            w = max(1, int(round(width * (1 - 0.6 * t))))
            (x0, y0), (x1, y1) = pts[s], pts[s + 1]
            def d(ox, oy, x0=x0, y0=y0, x1=x1, y1=y1, cc=cc, hv=hv, w=w):
                dc.line([(ox, oy), (ox + x1 - x0, oy + y1 - y0)], fill=cc, width=w)
                dh.line([(ox, oy), (ox + x1 - x0, oy + y1 - y0)], fill=hv, width=w)
            wrap_draw(d, N, x0, y0, L + 4)


def blobs(rng, col, hgt, count, rad, palette, hval, shape='ellipse', mask=None):
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    for _ in range(count):
        x, y = rng.uniform(0, N), rng.uniform(0, N)
        if mask is not None and rng.random() > mask[int(y) % N, int(x) % N]:
            continue
        r = rng.uniform(*rad); e = rng.uniform(0.6, 1.0); c = palette[rng.integers(len(palette))]
        k = rng.uniform(0.8, 1.15); cc = tuple(int(min(255, v * k)) for v in c)
        hv = int(rng.uniform(*hval))
        def d(ox, oy):
            box = [ox - r, oy - r * e, ox + r, oy + r * e]
            if shape == 'leaf':
                a = rng.uniform(0, np.pi); L = r * 2.2
                p = [(ox + math.cos(a) * L, oy + math.sin(a) * L), (ox + math.cos(a + 1.57) * r * 0.45, oy + math.sin(a + 1.57) * r * 0.45),
                     (ox - math.cos(a) * L, oy - math.sin(a) * L), (ox - math.cos(a + 1.57) * r * 0.45, oy - math.sin(a + 1.57) * r * 0.45)]
                dc.polygon(p, fill=cc); dh.polygon(p, fill=hv)
            else:
                dc.ellipse(box, fill=cc); dh.ellipse(box, fill=hv)
                if r > 3:  # a highlight on the upper-left of stones
                    hl = tuple(int(min(255, v * 1.1)) for v in cc)
                    dc.ellipse([ox - r * 0.6, oy - r * e * 0.7, ox + r * 0.1, oy], fill=hl)
        wrap_draw(d, N, x, y, r * 2.5)


def to_img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def base(rng, cols, noise_beta=1.6):
    """A mottled base colour from two to three colours mixed by tileable noise."""
    z = fnoise(rng, N, noise_beta, 2, 120)
    z2 = fnoise(rng, N, 1.2, 8, 256)
    c0, c1 = np.array(cols[0], float), np.array(cols[1], float)
    img = c0[None, None] * (1 - z[..., None]) + c1[None, None] * z[..., None]
    img *= (0.85 + 0.3 * z2)[..., None]
    h = 60 + 60 * z
    return to_img(img).convert('RGB'), to_img(h).convert('L')


def soft(img, r):
    return img.filter(ImageFilter.GaussianBlur(r))


def pasture(seed):
    rng = np.random.default_rng(seed)
    col, hgt = base(rng, [(62, 70, 38), (92, 92, 48)])
    clump = fnoise(rng, N, 1.4, 3, 64); clump = 0.35 + 0.65 * clump
    pal = [(96, 112, 52), (118, 126, 58), (140, 138, 70), (84, 98, 44), (160, 150, 88), (122, 116, 62), (176, 166, 104)]
    blades(rng, col, hgt, 9000, (6, 16), 2, pal[:4] + pal[5:6], clump=clump, hval=(90, 200))
    blades(rng, col, hgt, 7000, (8, 22), 2, pal, clump=clump, hval=(130, 255))
    blades(rng, col, hgt, 2600, (10, 26), 1, pal[2:], hval=(170, 255))  # dry seed heads and straw
    # small bare patches and clover
    blobs(rng, col, hgt, 160, (2, 5), [(78, 66, 46), (92, 80, 56)], (20, 60))
    return col, hgt


def tussock(seed):
    rng = np.random.default_rng(seed)
    col, hgt = base(rng, [(70, 62, 40), (104, 94, 60)])
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    pal = [(150, 140, 92), (172, 160, 108), (130, 124, 76), (188, 176, 124), (118, 116, 70), (110, 118, 64)]
    # snow-grass tussocks: dense rosettes of fine pale blades radiating from a dark centre
    for _ in range(170):
        cx, cy = rng.uniform(0, N), rng.uniform(0, N); R = rng.uniform(12, 30)
        for _ in range(int(R * 9)):
            a = rng.uniform(0, 2 * np.pi); L = R * rng.uniform(0.5, 1.15); c = pal[rng.integers(len(pal))]; k = rng.uniform(0.8, 1.15)
            cc = tuple(int(min(255, v * k)) for v in c); hv = int(150 + 100 * L / (R * 1.15))
            def d(ox, oy, a=a, L=L, cc=cc, hv=hv):
                ex, ey = ox + math.cos(a) * L, oy + math.sin(a) * L * 0.8
                dc.line([(ox, oy), (ex, ey)], fill=cc, width=1); dh.line([(ox, oy), (ex, ey)], fill=hv, width=1)
            wrap_draw(d, N, cx, cy, R * 1.3)
        def core(ox, oy, R=R):
            dc.ellipse([ox - R * 0.22, oy - R * 0.18, ox + R * 0.22, oy + R * 0.18], fill=(58, 54, 34)); dh.ellipse([ox - R * 0.22, oy - R * 0.18, ox + R * 0.22, oy + R * 0.18], fill=110)
        wrap_draw(core, N, cx, cy, R)
    blades(rng, col, hgt, 5000, (5, 12), 1, pal, hval=(80, 170))
    blobs(rng, col, hgt, 220, (1.5, 4), [(120, 112, 100), (98, 92, 84)], (60, 130))  # granite grit between
    return col, hgt


def soil(seed):
    rng = np.random.default_rng(seed)
    col, hgt = base(rng, [(104, 88, 66), (140, 124, 98)], 1.8)
    pal = [(150, 140, 126), (118, 108, 96), (170, 160, 146), (92, 80, 66), (132, 116, 90), (186, 176, 160)]
    blobs(rng, col, hgt, 5000, (1, 2.5), pal, (90, 170))   # grit
    blobs(rng, col, hgt, 700, (2.5, 6), pal, (140, 230))    # gravel
    blobs(rng, col, hgt, 90, (6, 13), pal[:3] + pal[5:], (200, 255))  # pebbles and stones
    blades(rng, col, hgt, 900, (4, 10), 1, [(108, 110, 62), (132, 126, 76)], clump=fnoise(rng, N, 1.4, 3, 40), hval=(110, 180))  # sparse weeds
    return col, hgt


def granite(seed):
    rng = np.random.default_rng(seed)
    z = fnoise(rng, N, 1.9, 2, 200); z2 = fnoise(rng, N, 0.6, 30, 256)
    g = 98 + 70 * z + 34 * (z2 - 0.5)
    img = np.stack([g * 1.0, g * 0.985, g * 0.95], -1)
    # feldspar and biotite speckle
    sp = rng.random((N, N)); img[sp > 0.93] *= 1.35; img[sp < 0.06] *= 0.45
    col = to_img(img).convert('RGB'); hgt = to_img(70 + 150 * z + 30 * z2).convert('L')
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    # joints and cracks
    for _ in range(26):
        x, y = rng.uniform(0, N), rng.uniform(0, N); a = rng.uniform(0, np.pi); pts = [(x, y)]
        for _ in range(rng.integers(6, 16)):
            a += rng.normal(0, 0.35); x += math.cos(a) * 9; y += math.sin(a) * 9; pts.append((x, y))
        for dx in (-N, 0, N):
            for dy in (-N, 0, N):
                p = [(px + dx, py + dy) for px, py in pts]; dc.line(p, fill=(52, 50, 48), width=2); dh.line(p, fill=20, width=3)
    # lichen: pale grey-green and orange crusts
    blobs(rng, col, hgt, 420, (1.5, 5), [(140, 144, 124), (156, 158, 140), (150, 130, 100), (118, 124, 104)], (150, 200), mask=fnoise(rng, N, 1.5, 2, 40))
    return col, hgt


def litter(seed):
    rng = np.random.default_rng(seed)
    col, hgt = base(rng, [(52, 40, 28), (84, 66, 44)], 1.5)
    pal = [(120, 92, 58), (146, 112, 70), (98, 76, 50), (170, 136, 92), (110, 96, 66), (88, 86, 54), (136, 120, 84)]
    blobs(rng, col, hgt, 5200, (2.5, 5.5), pal, (120, 220), shape='leaf')       # fallen gum leaves
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    for _ in range(70):  # twigs and strips of bark
        x, y = rng.uniform(0, N), rng.uniform(0, N); a = rng.uniform(0, 2 * np.pi); L = rng.uniform(15, 60); w = int(rng.integers(2, 5))
        c = [(156, 140, 118), (92, 72, 52), (188, 172, 150)][rng.integers(3)]
        def d(ox, oy, a=a, L=L, w=w, c=c):
            p = [(ox, oy), (ox + math.cos(a) * L, oy + math.sin(a) * L)]; dc.line(p, fill=c, width=w); dh.line(p, fill=240, width=w)
        wrap_draw(d, N, x, y, 64)
    blades(rng, col, hgt, 1800, (5, 12), 1, [(90, 102, 50), (108, 114, 60)], clump=fnoise(rng, N, 1.4, 3, 40), hval=(100, 180))
    return col, hgt


def lawn(seed):
    rng = np.random.default_rng(seed)
    col, hgt = base(rng, [(58, 82, 36), (84, 106, 46)], 1.3)
    pal = [(86, 118, 46), (100, 130, 52), (74, 104, 40), (118, 140, 64), (92, 112, 50)]
    blades(rng, col, hgt, 26000, (3, 7), 1, pal, hval=(120, 220))
    # mowing stripes, very gentle
    a = np.asarray(col).astype(float); yy = np.arange(N)[:, None]
    a *= (1 + 0.06 * np.sign(np.sin(yy / N * 2 * np.pi * 4)))[..., None] * np.ones((1, N, 1))
    return to_img(a).convert('RGB'), hgt


def seamless(img):
    """Half-offset cross-fade: the tile's edges are replaced by its own (continuous) middle, so it repeats cleanly."""
    a = np.asarray(img).astype(float); n = a.shape[0]
    b = np.roll(np.roll(a, n // 2, 0), n // 2, 1)
    t = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n * 0.18); t = np.clip(t, 0, 1); t = t * t * (3 - 2 * t)
    m = np.minimum(t[:, None], t[None, :])[..., None]
    return to_img(a * m + b * (1 - m)).convert('RGB')


def photo(name, sat=1.0):
    img = Image.open(os.path.join(ROOT, 'assets', 'ground', name)).convert('RGB')
    img = seamless(img).resize((OUT, OUT), Image.LANCZOS)
    a = np.asarray(img).astype(float)
    if sat != 1.0:
        g = a.mean(-1, keepdims=True); a = g + (a - g) * sat
    col = to_img(a).convert('RGB')
    lum = np.asarray(col.convert('L')).astype(float)
    hp = lum - np.asarray(soft(col.convert('L'), 6)).astype(float)
    h = np.clip(128 + hp * 2.2 + (lum - lum.mean()) * 0.6, 0, 255)
    return col, to_img(h).convert('L')


def main():
    up = lambda ch: (ch[0].resize((OUT, OUT), Image.BICUBIC), ch[1].resize((OUT, OUT), Image.BICUBIC))
    lawn_c, lawn_h = photo('ground_02_irrigated_pasture_lawn.jpg')
    # pasture: Will's lawn texture, a little drier and less saturated, with the procedural straw over it
    pc, ph = photo('ground_02_irrigated_pasture_lawn.jpg', 0.8); pc = pc.transpose(Image.ROTATE_90); ph = ph.transpose(Image.ROTATE_90)
    mc, mh = up(pasture(1)); pc = Image.blend(pc, mc, 0.35); ph = Image.blend(ph, mh, 0.35)
    gens = [(pc, ph), photo('ground_01_summer_alpine_grass.jpg'), photo('ground_06_cleared_earth_gravel.jpg'), photo('ground_04_weathered_granite_scree.jpg'),
            photo('ground_03_eucalyptus_forest_floor.jpg'), (lawn_c, lawn_h), photo('ground_05_granite_lakeshore.jpg')]
    COLS = 4; atlas = Image.new('RGB', (OUT * COLS, OUT * 2)); hatlas = Image.new('L', (OUT * COLS, OUT * 2)); means = []
    for k, (c, h) in enumerate(gens):
        hh = np.asarray(h).astype(float); lo, hi = np.percentile(hh, 2), np.percentile(hh, 98); h = to_img((hh - lo) / max(hi - lo, 1) * 255).convert('L')  # full 0..1 range: crisp height blending
        a = np.asarray(c).astype(float)
        # flatten the lowest frequencies so a tile never shows as a repeating light/dark patch
        lowf = np.asarray(soft(c, OUT / 4)).astype(float); a = a / np.maximum(lowf, 1) * lowf.reshape(-1, 3).mean(0)
        c = to_img(a).convert('RGB')
        atlas.paste(c, ((k % COLS) * OUT, (k // COLS) * OUT)); hatlas.paste(h, ((k % COLS) * OUT, (k // COLS) * OUT))
        means.append([round(float(v), 4) for v in ((np.asarray(c).reshape(-1, 3) / 255.0) ** 2.2).mean(0)])  # linear
    def b64(img, q):
        bio = io.BytesIO(); img.save(bio, 'JPEG', quality=q, optimize=True, progressive=True); return bio.getvalue()
    cj, hj = b64(atlas, 80), b64(hatlas.resize((OUT * COLS // 2, OUT)), 70)  # height at half resolution
    atlas.resize((1024, 512)).save(os.path.join(ROOT, 'tools', 'ground_preview.jpg'), quality=85)
    out = os.path.join(ROOT, 'src', 'data', 'ground.js')
    with open(out, 'w') as f:
        f.write('// AUTO-GENERATED by tools/prep_ground.py: tiling ground textures (Will\'s three plus two procedural).\n')
        f.write('// Atlas 4 x 2 tiles: 0 pasture, 1 alpine tussock grass, 2 cleared earth and gravel, 3 granite scree, 4 eucalypt leaf litter, 5 lawn, 6 granite lake shore.\n')
        f.write('export const GROUND = ' + json.dumps({'tile': OUT, 'cols': COLS, 'rows': 2, 'layers': len(gens), 'means': means}) + ';\n')
        f.write('export const GROUND_COL = "data:image/jpeg;base64,' + base64.b64encode(cj).decode() + '";\n')
        f.write('export const GROUND_HGT = "data:image/jpeg;base64,' + base64.b64encode(hj).decode() + '";\n')
    print('ground.js', len(cj) // 1024, 'kB colour', len(hj) // 1024, 'kB height', means)


if __name__ == '__main__':
    main()
