"""Display colour grade shared by prep_imagery.py and prep_region.py.

Raw Sentinel-2 true colour is dark, and at the scale of the game the mix of dark eucalypt forest and
bright, sunburnt March pasture reads as a patchwork. This grade evens out the large-scale brightness
(a 'local tone' step: patches are pulled part of the way towards the regional average brightness, while
fine detail such as roads, houses and tree texture is kept), softens the orange of the cured grass,
nudges the palette towards olive and lifts the shadows. It changes appearance only, never the data the
simulation uses. Recorded in docs/DATA_SOURCES.md.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)

def _blur(a, radius):
    return gaussian_filter(a.astype(np.float32), radius, mode='nearest')

def grade(im, px_m, flatten=0.45, sat=0.82, tint=(0.965, 1.035, 0.93), lift=0.86):
    a = np.asarray(im.convert('RGB'), np.float32) / 255.0
    lin = a ** 2.2
    L = (lin * LUMA).sum(-1)
    land = (L > 0.004).astype(np.float32)               # the lake is near-black: keep it out of the averages
    r = 400.0 / px_m                                    # ~400 m neighbourhood
    blur = _blur(L * land, r) / np.maximum(_blur(land, r), 1e-3)
    mean = float((L * land).sum() / max(land.sum(), 1))
    tgt = blur * (1 - flatten) + mean * flatten
    ratio = np.clip(tgt / np.maximum(blur, 1e-4), 0.65, 1.6)
    ratio = 1 + (ratio - 1) * land                       # water untouched
    o = lin * ratio[..., None]
    L2 = (o * LUMA).sum(-1, keepdims=True)
    o = L2 + (o - L2) * sat
    o = o * np.array(tint, np.float32)
    s = np.clip(o, 0, 1) ** (1 / 2.2)
    s = s ** lift
    return Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
