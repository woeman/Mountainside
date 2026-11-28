"""Convert the approved art pack (PNG sources) into the WebP files the build embeds.

Usage: python3 tools/prep_art.py <folder with event/ and portraits/>
Sources are not modified. Outputs go to assets/art/event/ and assets/art/portraits/.
  event.<name>.png  1672x941  -> assets/art/event/<name>.webp   (same size, quality 80)
  portrait.<id>.png 1145x1374 -> assets/art/portraits/<id>.webp      (240x288 chest-up card)
                               -> assets/art/portraits/<id>_face.webp (120x144 tighter head crop for small icons)
"""
import sys, pathlib
from PIL import Image
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'art'
(out / 'event').mkdir(parents=True, exist_ok=True); (out / 'portraits').mkdir(parents=True, exist_ok=True)
for f in sorted((src / 'event').glob('event.*.png')):
    im = Image.open(f).convert('RGB'); name = f.stem.split('.', 1)[1]
    im.save(out / 'event' / f'{name}.webp', 'WEBP', quality=80, method=6)
for f in sorted((src / 'portraits').glob('portrait.*.png')):
    im = Image.open(f).convert('RGB'); name = f.stem.split('.', 1)[1]; W, H = im.size
    # full card: the whole 5:6 frame, which matches the game's portrait frame (width x 1.2)
    im.resize((240, 288), Image.LANCZOS).save(out / 'portraits' / f'{name}.webp', 'WEBP', quality=80, method=6)
    # small icons (under 40 px wide): zoom on the head so the face stays recognisable
    cw = int(W * 0.56); ch = int(cw * 1.2); x0 = (W - cw) // 2; y0 = int(H * 0.03)
    im.crop((x0, y0, x0 + cw, y0 + ch)).resize((120, 144), Image.LANCZOS).save(out / 'portraits' / f'{name}_face.webp', 'WEBP', quality=80, method=6)
for p in sorted(out.glob('*/*.webp')): print(p.relative_to(out), p.stat().st_size)
