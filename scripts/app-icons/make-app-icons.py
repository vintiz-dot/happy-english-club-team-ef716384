"""Makes the app's home-screen and taskbar icons from the HEC logo (public/images/hec_logo.png).

Run: python3 scripts/app-icons/make-app-icons.py   (needs Pillow, numpy, scipy)

The logo's circling tagline is unreadable below ~200 px, so the icons keep only its large shapes: the open book,
the letters H E C and the swoosh (every yellow blob over 1,000 px in the source). They are filled with a gold
gradient on the app's ink navy.

  public/icons/icon-<n>.png           "any": rounded navy tile, transparent corners (Windows taskbar, Start, Chrome)
  public/icons/icon-maskable-<n>.png  "maskable": full-bleed navy, mark inside the 80% safe circle (Android)
  public/apple-touch-icon.png         180 px, opaque, full-bleed (iPhone/iPad "Add to Home Screen"; iOS rounds it)
  public/icons/favicon-<n>.png (16, 24, 32), public/favicon.ico  browser tab, small taskbar
Small sizes (<= 64 px) are drawn with a bigger mark (<= 48 px: no book) and a smaller corner so the letters stay readable.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "public", "images", "hec_logo.png")
OUT = os.path.join(ROOT, "public", "icons")
NAVY_TOP = (27, 42, 74)      # a touch lighter at the top
NAVY_BOTTOM = (11, 19, 36)   # hsl(220 49% 8%), the dark-mode paper
GOLD = [(0.0, (250, 228, 160)), (0.45, (222, 180, 92)), (1.0, (164, 118, 38))]
SS = 4  # supersampling


def mark_mask(with_book=True):
    a = np.array(Image.open(SRC).convert("RGBA")).astype(float)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    yellow = (r > 150) & (g > 150) & (b < 120) & (al > 100)
    lab, n = ndimage.label(yellow)
    sizes = ndimage.sum(yellow, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    big = [i + 1 for i, s in enumerate(sizes) if s > 1000]
    if not with_book:  # the two book pages are the big blobs above the letters
        top = min(objs[i - 1][0].start for i in big)
        big = [i for i in big if objs[i - 1][0].start > top + 60]
    keep = np.isin(lab, big)
    # soft edge from the yellow strength so the upscaled outline is smooth, not stair-stepped
    strength = np.clip((np.minimum(r, g) - b - 40) / 120.0, 0, 1)
    grown = ndimage.binary_dilation(keep, iterations=2)
    m = (strength * grown * 255).astype(np.uint8)
    img = Image.fromarray(m, "L")
    return img.crop(img.getbbox())


MASK = mark_mask()
MASK_SMALL = mark_mask(with_book=False)  # <= 48 px: the book turns into a blob, so H E C and the swoosh only


def vgrad(w, h, stops):
    t = np.linspace(0, 1, h)[:, None]
    out = np.zeros((h, w, 3))
    for c in range(3):
        xs = [s[0] for s in stops]
        ys = [s[1][c] for s in stops]
        out[..., c] = np.interp(t, xs, ys)
    return Image.fromarray(out.astype(np.uint8), "RGB")


def render(size, kind):
    S = size * SS
    small = size <= 64
    src = MASK_SMALL if size <= 48 else MASK
    bg = vgrad(S, S, [(0, NAVY_TOP), (1, NAVY_BOTTOM)]).convert("RGBA")
    # how wide the mark is, as a share of the tile
    if kind == "maskable":
        frac = 0.62           # diagonal fits the 80% safe circle
    elif kind == "apple":
        frac = 0.70
    else:
        frac = 0.86 if size <= 48 else (0.80 if small else 0.70)
    mw = int(S * frac)
    mh = int(src.height * mw / src.width)
    m = src.resize((mw, mh), Image.LANCZOS)
    if size <= 32:  # thicken the thin serifs a little so they survive the shrink
        m = m.filter(ImageFilter.MaxFilter(3))
    gold = vgrad(mw, mh, GOLD).convert("RGBA")
    gold.putalpha(m)
    # soft shadow under the mark (large sizes only)
    x, y = (S - mw) // 2, (S - mh) // 2 + int(S * 0.01)
    if not small:
        sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        shadow = Image.new("RGBA", (mw, mh), (0, 0, 0, 150))
        shadow.putalpha(m.point(lambda v: v * 0.55))
        sh.alpha_composite(shadow, (x, y + int(S * 0.012)))
        sh = sh.filter(ImageFilter.GaussianBlur(S * 0.012))
        bg.alpha_composite(sh)
    bg.alpha_composite(gold, (x, y))
    if kind == "any":
        # rounded tile with a thin gold rim; corners transparent
        radius = int(S * (0.16 if small else 0.22))
        inset = 0 if small else int(S * 0.04)
        shape = Image.new("L", (S, S), 0)
        ImageDraw.Draw(shape).rounded_rectangle([inset, inset, S - 1 - inset, S - 1 - inset], radius, fill=255)
        tile = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        tile.paste(bg, (0, 0), shape)
        if not small:
            rim = Image.new("RGBA", (S, S), (0, 0, 0, 0))
            ImageDraw.Draw(rim).rounded_rectangle([inset, inset, S - 1 - inset, S - 1 - inset], radius,
                                                  outline=(214, 172, 84, 170), width=max(SS, int(S * 0.008)))
            tile.alpha_composite(rim)
        bg = tile
    out = bg.resize((size, size), Image.LANCZOS)
    if small:
        out = out.filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=0))
    if kind in ("apple", "maskable"):
        out = out.convert("RGB")
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    for n in (48, 72, 96, 128, 144, 192, 256, 384, 512):
        render(n, "any").save(os.path.join(OUT, f"icon-{n}.png"), optimize=True)
    for n in (192, 512):
        render(n, "maskable").save(os.path.join(OUT, f"icon-maskable-{n}.png"), optimize=True)
    render(180, "apple").save(os.path.join(ROOT, "public", "apple-touch-icon.png"), optimize=True)
    favs = {n: render(n, "any") for n in (16, 24, 32, 48)}
    for n in (16, 24, 32):
        favs[n].save(os.path.join(OUT, f"favicon-{n}.png"), optimize=True)
    favs[48].save(os.path.join(ROOT, "public", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)],
                  append_images=[favs[16], favs[32]])


if __name__ == "__main__":
    main()
