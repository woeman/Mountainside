"""Preprocess genuine public geodata for High Stakes: Jindabyne.
Inputs (downloaded separately, see DATA_SOURCES.md):
  cop_S37_E148.tif   Copernicus GLO-30 DEM tile (EPSG:4326, ~30 m)
  worldcover.tif     ESA WorldCover 2021 v200 tile S39E147 (10 m)
  ov_*.json          Overture Maps 2026-11-18.0 extracts (roads, buildings, water, places)
Output: src/data/geo.js  (resampled to a 30 m grid in GDA94 / MGA zone 55, EPSG:28355)
"""
import sys, json, heapq, base64, math
import numpy as np, rasterio
from rasterio.windows import from_bounds
from pyproj import Transformer
from scipy.ndimage import map_coordinates, distance_transform_edt, label, uniform_filter, binary_dilation
from shapely import wkt as WKT
from shapely.geometry import Point

D = sys.argv[1]; OUT = sys.argv[2]
CELL = 30.0
LON0, LON1, LAT0, LAT1 = 148.53, 148.73, -36.505, -36.305
fwd = Transformer.from_crs('EPSG:4326', 'EPSG:28355', always_xy=True)
inv = Transformer.from_crs('EPSG:28355', 'EPSG:4326', always_xy=True)
cx = [fwd.transform(x, y) for x, y in [(LON0, LAT0), (LON1, LAT0), (LON0, LAT1), (LON1, LAT1)]]
E0 = math.ceil(max(cx[0][0], cx[2][0]) / CELL) * CELL; E1 = math.floor(min(cx[1][0], cx[3][0]) / CELL) * CELL
N0 = math.ceil(max(cx[0][1], cx[1][1]) / CELL) * CELL; N1 = math.floor(min(cx[2][1], cx[3][1]) / CELL) * CELL
W = int((E1 - E0) / CELL); H = int((N1 - N0) / CELL)
print('grid', W, H, 'E0', E0, 'N1', N1)
# cell centres: row 0 = north
ee = E0 + (np.arange(W) + .5) * CELL; nn = N1 - (np.arange(H) + .5) * CELL
EE, NN = np.meshgrid(ee, nn)
LON, LAT = inv.transform(EE, NN)

def sample(path, order, band=1):
    with rasterio.open(path) as ds:
        win = from_bounds(LON.min() - .01, LAT.min() - .01, LON.max() + .01, LAT.max() + .01, ds.transform)
        win = win.round_offsets().round_lengths()
        a = ds.read(band, window=win)
        t = ds.window_transform(win)
        col = (LON - t.c) / t.a - .5; row = (LAT - t.f) / t.e - .5
        if order == 0:
            return a[np.clip(np.round(row).astype(int), 0, a.shape[0] - 1), np.clip(np.round(col).astype(int), 0, a.shape[1] - 1)]
        return map_coordinates(a.astype(np.float64), [row, col], order=1, mode='nearest')

elev = sample(D + '/cop_S37_E148.tif', 1)
print('elev', elev.min(), elev.max())
# landcover: mode of 3x3 10 m pixels approximated by sampling 9 offsets
lc_votes = {}
with rasterio.open(D + '/worldcover.tif') as ds:
    win = from_bounds(LON.min() - .01, LAT.min() - .01, LON.max() + .01, LAT.max() + .01, ds.transform).round_offsets().round_lengths()
    a = ds.read(1, window=win); t = ds.window_transform(win)
stack = []
for dx in (-10, 0, 10):
    for dy in (-10, 0, 10):
        lo, la = inv.transform(EE + dx, NN + dy)
        col = np.clip(((lo - t.c) / t.a).astype(int), 0, a.shape[1] - 1); row = np.clip(((la - t.f) / t.e).astype(int), 0, a.shape[0] - 1)
        stack.append(a[row, col])
stack = np.stack(stack)
classes = np.array([10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100])
counts = np.stack([(stack == c).sum(0) for c in classes])
lc = classes[counts.argmax(0)].astype(np.uint8)
# tree fraction (0-9) for fuel continuity
treef = (stack == 10).sum(0).astype(np.uint8)

# ---- lake: DEM water surface (TanDEM-X edits water to a flat level) ----
vals, cnt = np.unique(np.round(elev * 2) / 2, return_counts=True)
LAKE = float(vals[cnt.argmax()])
flat = np.abs(elev - LAKE) < 0.35
lab, n = label(flat)
sizes = np.bincount(lab.ravel()); sizes[0] = 0
lake = lab == sizes.argmax()
# add Overture lake/reservoir polygons
try:
    from shapely.prepared import prep
    water = json.load(open(D + '/ov_water.json'))
    polys = [WKT.loads(w['wkt']) for w in water if w['wkt'].startswith(('POLYGON', 'MULTIPOLYGON'))]
    big = [p for p in polys if p.area > 1e-4]
    print('water polys', len(polys), 'big', len(big), [ (w['name'], w['class']) for w in water if w['wkt'].startswith(('POLYGON','MULTIPOLYGON')) and WKT.loads(w['wkt']).area>1e-4])
except Exception as e:
    print('no overture water', e); big = []
lake_ov = np.zeros_like(lake)
if big:
    from shapely import contains_xy
    for p in big:
        lake_ov |= contains_xy(p, LON, LAT)
water_mask = lake | (lake_ov & (elev < LAKE + 3))
print('lake level', LAKE, 'lake cells', lake.sum(), 'with ov', water_mask.sum())

# ---- hydrology: priority-flood fill, D8 flow accumulation, HAND ----
Hh, Ww = elev.shape
z = elev.copy(); z[water_mask] = LAKE
filled = np.full_like(z, np.inf); seen = np.zeros(z.shape, bool); pq = []
for r in range(Hh):
    for c in (0, Ww - 1):
        heapq.heappush(pq, (z[r, c], r, c)); seen[r, c] = True
for c in range(Ww):
    for r in (0, Hh - 1):
        if not seen[r, c]: heapq.heappush(pq, (z[r, c], r, c)); seen[r, c] = True
recv = np.full(z.shape, -1, np.int64)
NB = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
order = []
while pq:
    h, r, c = heapq.heappop(pq); filled[r, c] = h; order.append(r * Ww + c)
    for dr, dc in NB:
        rr, cc = r + dr, c + dc
        if 0 <= rr < Hh and 0 <= cc < Ww and not seen[rr, cc]:
            seen[rr, cc] = True; recv[rr, cc] = r * Ww + c
            heapq.heappush(pq, (max(z[rr, cc], h + 1e-4), rr, cc))
# flow accumulation along reverse flood order (receivers processed later)
acc = np.ones(Hh * Ww); rv = recv.ravel()
for i in reversed(order):
    j = rv[i]
    if j >= 0: acc[j] += acc[i]
acc = acc.reshape(z.shape)
stream = (acc * CELL * CELL > 1.5e6) | water_mask   # >1.5 km2 catchment
# HAND: descend receivers to the first stream cell
hand = np.zeros(Hh * Ww); fz = filled.ravel(); st = stream.ravel(); base = np.zeros(Hh * Ww)
for i in order:  # receivers come earlier in order
    if st[i]: base[i] = fz[i]
    else:
        j = rv[i]; base[i] = base[j] if j >= 0 else fz[i]
hand = np.clip(elev.ravel() - base, 0, None).reshape(z.shape)
# catchment area of the drainage line each cell drains to (for flood stage)
sacc = np.zeros(Hh * Ww); accr = acc.ravel()
for i in order:
    if st[i]: sacc[i] = accr[i]
    else:
        j = rv[i]; sacc[i] = sacc[j] if j >= 0 else accr[i]
sacc = sacc.reshape(z.shape); sacc[water_mask] = 0
hand[water_mask] = 0
print('stream cells', stream.sum())

# ---- roads ----
segs = json.load(open(D + '/ov_segments.json'))
keep = {'primary': 1, 'secondary': 2, 'tertiary': 3, 'residential': 4, 'unclassified': 4, 'living_street': 4, 'service': 5, 'track': 6}
roads = []; roadmask = np.zeros(z.shape, bool)
def to_grid(lon, lat):
    e, n = fwd.transform(lon, lat); return ((e - E0) / CELL, (N1 - n) / CELL)
for s in segs:
    k = keep.get(s['class'])
    if not k: continue
    g = WKT.loads(s['wkt'])
    if g.geom_type != 'LineString': continue
    g = g.simplify(0.00004)
    pts = [to_grid(x, y) for x, y in g.coords]
    if not any(0 <= px < Ww and 0 <= py < Hh for px, py in pts): continue
    roads.append({'k': k, 'n': s['name'] or '', 'p': [round(v, 2) for xy in pts for v in xy]})
    if k <= 5:
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            L = max(1, int(math.hypot(x1 - x0, y1 - y0) * 2))
            for t_ in np.linspace(0, 1, L + 1):
                px, py = int(x0 + (x1 - x0) * t_), int(y0 + (y1 - y0) * t_)
                if 0 <= px < Ww and 0 <= py < Hh and (k <= 4): roadmask[py, px] = True
droad = distance_transform_edt(~roadmask) * CELL
print('roads', len(roads))

# ---- lake views: is the lake visible along 16 bearings within 5 km? ----
view = np.zeros(z.shape)
eye = elev + 6.0
for b in range(16):
    th = b / 16 * 2 * math.pi; dx, dy = math.sin(th), -math.cos(th)
    maxang = np.full(z.shape, -np.inf); seen_l = np.zeros(z.shape, bool)
    for step in range(1, 120):
        d = step * 45.0
        sx = np.clip(np.arange(Ww)[None, :] + dx * d / CELL, 0, Ww - 1).astype(int)
        sy = np.clip(np.arange(Hh)[:, None] + dy * d / CELL, 0, Hh - 1).astype(int)
        e2 = elev[sy, sx]; ang = (e2 - eye) / d
        vis = ang > maxang
        seen_l |= vis & water_mask[sy, sx]
        maxang = np.maximum(maxang, ang)
    view += seen_l
view[water_mask] = 0
tpi = elev - uniform_filter(elev, 21)   # ridge/valley index over ~630 m
print('view max', view.max())

# ---- buildings ----
bl = json.load(open(D + '/ov_buildings.json'))
blds = []
for b in bl:
    g = WKT.loads(b['wkt'])
    c = g.centroid; gx, gy = to_grid(c.x, c.y)
    if not (0 <= gx < Ww and 0 <= gy < Hh): continue
    # approximate footprint dims in metres via minimum rotated rectangle
    mrr = g.minimum_rotated_rectangle
    xs = [to_grid(x, y) for x, y in mrr.exterior.coords][:4]
    import itertools
    l1 = math.hypot(xs[1][0] - xs[0][0], xs[1][1] - xs[0][1]) * CELL; l2 = math.hypot(xs[2][0] - xs[1][0], xs[2][1] - xs[1][1]) * CELL
    ang = math.atan2(xs[1][1] - xs[0][1], xs[1][0] - xs[0][0])
    if l1 * l2 < 12: continue
    blds.append([round(gx, 2), round(gy, 2), round(min(l1, 80), 1), round(min(l2, 80), 1), round(ang, 2), b['class'] or '', b['height'] or 0])
print('buildings', len(blds))

# ---- places ----
places = []
for p in json.load(open(D + '/ov_division.json')):
    g = WKT.loads(p['wkt']); gx, gy = to_grid(g.x, g.y)
    if 0 <= gx < Ww and 0 <= gy < Hh: places.append({'n': p['name'], 'c': p['class'] or 'locality', 'x': round(gx, 1), 'y': round(gy, 1)})
# river names from Overture lines
rivers = []
for w in json.load(open(D + '/ov_water.json')):
    if w['wkt'].startswith('LINESTRING') and w['class'] in ('river', 'stream', 'canal', 'drain'):
        g = WKT.loads(w['wkt']).simplify(0.0001)
        pts = [to_grid(x, y) for x, y in g.coords]
        rivers.append({'n': w['name'] or '', 'c': w['class'], 'p': [round(v, 1) for xy in pts for v in xy]})

def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
E_ = np.clip((elev - 700) * 50, 0, 65535).astype(np.uint16)
meta = {'W': Ww, 'H': Hh, 'cell': CELL, 'E0': E0, 'N1': N1, 'crs': 'EPSG:28355 (GDA94 / MGA zone 55)', 'lakeLevel': LAKE,
        'elevScale': 'elev_m = 700 + u16/50', 'bbox_wgs84': [LON0, LAT0, LON1, LAT1]}
js = ['// AUTO-GENERATED by tools/prep_terrain.py. Genuine public data, see DATA_SOURCES.md.',
      'export const META=' + json.dumps(meta) + ';',
      'export const ELEV_B64="' + b64(E_) + '";',
      'export const LC_B64="' + b64(lc) + '";',
      'export const TREEF_B64="' + b64(treef) + '";',
      'export const WATER_B64="' + b64(water_mask.astype(np.uint8)) + '";',
      'export const HAND_B64="' + b64(np.clip(hand * 4, 0, 255).astype(np.uint8)) + '";',
      'export const ACC_B64="' + b64(np.clip(np.log2(acc) * 12, 0, 255).astype(np.uint8)) + '";',
      'export const SACC_B64="' + b64(np.clip(np.log2(np.maximum(sacc, 1)) * 12, 0, 255).astype(np.uint8)) + '";',
      'export const DROAD_B64="' + b64(np.clip(droad / 20, 0, 255).astype(np.uint8)) + '";',
      'export const VIEW_B64="' + b64(view.astype(np.uint8)) + '";',
      'export const TPI_B64="' + b64(np.clip(tpi * 2 + 128, 0, 255).astype(np.uint8)) + '";',
      'export const ROADS=' + json.dumps(roads, separators=(',', ':')) + ';',
      'export const BUILDINGS=' + json.dumps(blds, separators=(',', ':')) + ';',
      'export const PLACES=' + json.dumps(places) + ';',
      'export const RIVERS=' + json.dumps(rivers, separators=(',', ':')) + ';']
open(OUT, 'w').write('\n'.join(js))
from PIL import Image
im = np.zeros((Hh, Ww, 3)); n = (elev - elev.min()) / (elev.max() - elev.min())
im[:] = (n * 180 + 40)[..., None]
im[lc == 10] *= [0.6, 0.9, 0.6]; im[water_mask] = [40, 90, 170]; im[roadmask] = [230, 200, 80]
for b in blds: im[int(b[1]), int(b[0])] = [255, 40, 40]
im[stream & ~water_mask] = [90, 160, 255]
Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(OUT.replace('.js', '_preview.png'))
print('done', OUT)
