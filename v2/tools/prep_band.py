"""Build the *near band*: a sharper ring of surrounding landscape, 10 km wide, between the 10 m game map and
the coarse 90 km region (tools/prep_region.py). Without it the 10 m map met 60 m imagery on a 180 m DEM at
its edge, which read as an abrupt drop into blurry, blocky country. Display only: the simulation never reads it.

Area: the game map's bounding box grown by 10 km on every side (GDA94 / MGA zone 55, EPSG:28355).
Sources (free and open), the same passes as the game map:
  * Colour: Copernicus Sentinel-2 L2A true colour (TCI), tiles 55HFV and 55HFA, 4 March 2024, averaged to 20 m,
    graded with tools/imgrade.py like the game image.
  * Elevation: Copernicus GLO-30 DEM, averaged to 90 m.
  * A small 100 m 'cover' image derived from the colour: red = tree-cover estimate (dark green pixels),
    green = open water (dark, blue-dominant pixels). Used to stand 3D trees in the band and to draw its
    lakes as water. These are image classifications for display, not survey data.
Output: src/data/band.js
Run: python3 tools/prep_band.py
"""
import base64, io
import numpy as np, rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from PIL import Image, ImageEnhance
from scipy.ndimage import gaussian_filter, binary_opening
from imgrade import grade

ME0, MN1, MW, MH = 637380.0, 5980830.0, 584 * 30.0, 729 * 30.0
PAD = 10000.0
E0, N1 = ME0 - PAD, MN1 + PAD
WM, HM = MW + 2 * PAD, MH + 2 * PAD
IMG_RES, DEM_RES, COV_RES = 20.0, 90.0, 100.0
iw, ih = int(WM / IMG_RES), int(HM / IMG_RES)
dw, dh = int(WM / DEM_RES), int(HM / DEM_RES)
cw, ch = int(WM / COV_RES), int(HM / COV_RES)
DEM = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{0}_00_{1}_00_DEM/Copernicus_DSM_COG_10_{0}_00_{1}_00_DEM.tif'
TCI = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/55/H/{0}/2024/3/S2B_55H{0}_20240304_0_L2A/TCI.tif'
env = dict(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')

elev = np.full((dh, dw), np.nan, np.float32)
with rasterio.Env(**env):
    for lat in ['S37']:
        for lon in ['E148']:
            with rasterio.open(DEM.format(lat, lon)) as src:
                tmp = np.full((dh, dw), np.nan, np.float32)
                reproject(rasterio.band(src, 1), tmp, dst_transform=from_origin(E0, N1, DEM_RES, DEM_RES), dst_crs='EPSG:28355', resampling=Resampling.average, dst_nodata=np.nan)
                ok = np.isnan(elev) & ~np.isnan(tmp); elev[ok] = tmp[ok]; print('dem', lat, lon, int(ok.sum()))
print('elev', np.nanmin(elev), np.nanmax(elev), 'missing', int(np.isnan(elev).sum()))
elev = np.nan_to_num(elev, nan=float(np.nanmean(elev)))
u16 = np.clip(elev * 20, 0, 65535).astype('<u2')

img = np.zeros((3, ih, iw), np.uint8)
with rasterio.Env(**env):
    for t in ['FV', 'FA']:
        with rasterio.open(TCI.format(t)) as src:
            f = 2; data = src.read([1, 2, 3], out_shape=(3, src.height // f, src.width // f), resampling=Resampling.average)
            tr = src.transform * src.transform.scale(src.width / data.shape[-1], src.height / data.shape[-2])
            for b in range(3):
                tmp = np.zeros((ih, iw), np.uint8)
                reproject(data[b], tmp, src_transform=tr, src_crs=src.crs, src_nodata=0, dst_transform=from_origin(E0, N1, IMG_RES, IMG_RES), dst_crs='EPSG:28355', resampling=Resampling.average, dst_nodata=0)
                ok = (img[b] == 0) & (tmp > 0); img[b][ok] = tmp[ok]
            print('tci', t)
raw = np.moveaxis(img, 0, -1).astype(np.float32) / 255.0
im = Image.fromarray(np.moveaxis(img, 0, -1), 'RGB')
im = ImageEnhance.Brightness(im).enhance(1.12); im = ImageEnhance.Contrast(im).enhance(1.08); im = grade(im, IMG_RES)
buf = io.BytesIO(); im.save(buf, 'JPEG', quality=78, optimize=True); jb = buf.getvalue(); print('jpeg', len(jb), im.size)

# cover classification on the raw (ungraded) colour, at 100 m
lin = raw ** 2.2; L = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
r, g, b = lin[..., 0], lin[..., 1], lin[..., 2]
med = float(np.median(L)); print('median L', med)
water = L < med * 0.12   # open water in the March image is near-black; the darkest forest is several times brighter
gy_, gx_ = np.gradient(elev, DEM_RES); slp = np.degrees(np.arctan(np.hypot(gx_, gy_)))
flat = np.asarray(Image.fromarray(slp.astype(np.float32)).resize((iw, ih), Image.BILINEAR)) < 2.5   # lakes are flat in the DEM; shaded forest is not
water = binary_opening(water & flat, iterations=2)
tree = np.clip((0.06 - L) / 0.045, 0, 1) * (g >= r * 0.95) * (~water)
tree = gaussian_filter(tree.astype(np.float32), 1.0)
k = int(COV_RES / IMG_RES)
def pool(a): return a[:ch * k, :cw * k].reshape(ch, k, cw, k).mean(axis=(1, 3))
cov = np.zeros((ch, cw, 3), np.uint8); cov[..., 0] = np.clip(pool(tree) * 255, 0, 255); cov[..., 1] = np.clip(pool(water.astype(np.float32)) * 255, 0, 255)
cb = io.BytesIO(); Image.fromarray(cov, 'RGB').save(cb, 'PNG', optimize=True); pb = cb.getvalue(); print('cover png', len(pb), 'tree mean', float(pool(tree).mean()), 'water frac', float(water.mean()))
Image.fromarray(cov, 'RGB').save('tools/band_cover_preview.png')
im.resize((iw // 4, ih // 4)).save('tools/band_preview.jpg', quality=85)
with open('src/data/band.js', 'w') as fh:
    fh.write('// AUTO-GENERATED by tools/prep_band.py. Near band of surrounding landscape for display only. Contains modified Copernicus Sentinel data 2024 and Copernicus GLO-30 DEM data.\n')
    fh.write(f'export const BAND = {{ E0: {E0}, N1: {N1}, w: {WM}, h: {HM}, pad: {PAD}, demW: {dw}, demH: {dh}, demRes: {DEM_RES}, elevScale: "elev_m = u16/20", imgW: {iw}, imgH: {ih}, imgRes: {IMG_RES}, covW: {cw}, covH: {ch}, covRes: {COV_RES}, ')
    fh.write(f'elev: "{base64.b64encode(u16.tobytes()).decode()}", img: "data:image/jpeg;base64,{base64.b64encode(jb).decode()}", cover: "data:image/png;base64,{base64.b64encode(pb).decode()}" }};\n')
print('done')
