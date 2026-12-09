# Contact sheets of the candidate photos, so a person can pick by eye; and,
# in final mode, converts each download to a small JPEG (max 320 px).
import json, os, sys, glob
from PIL import Image, ImageDraw, ImageFont, ImageOps

import html

def credits_page():
    """public/deck-photos/credits.html from credits.json: the attribution the licences ask for."""
    c = json.load(open("public/deck-photos/credits.json"))
    e = lambda x: html.escape(str(x), quote=True)
    rows = "".join(
        f'<tr><td>{e(w)}</td><td><img src="{e(v["photo"])}" alt="" width="64" height="64" loading="lazy"></td>'
        f'<td><a href="{e(v["page"])}">{e(v["file"])}</a></td><td>{e(v["author"])}</td>'
        + (f'<td><a href="{e(v["licenseUrl"])}">{e(v["license"])}</a></td></tr>\n' if v.get("licenseUrl") else f'<td>{e(v["license"])}</td></tr>\n')
        for w, v in sorted(c.items()))
    head = open("public/deck-photos/credits.html").read().split("<tbody>")[0]
    open("public/deck-photos/credits.html", "w").write(head + "<tbody>\n" + rows + "</tbody></table></body></html>\n")

mode = sys.argv[1]
if mode == "credits":
    credits_page()
    sys.exit(0)
if mode == "final":
    for src in glob.glob("public/deck-photos/*.src"):
        im = Image.open(src); im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA"); bg = Image.new("RGB", im.size, "white"); bg.paste(im, mask=im.split()[-1]); im = bg
        im = im.convert("RGB"); im.thumbnail((320, 320))
        im.save(src[:-4] + ".jpg", quality=78, optimize=True, progressive=True)
        os.remove(src)
    credits_page()
    sys.exit(0)

m = json.load(open("/tmp/cand/manifest.json"))
out = os.environ.get("REVIEW_DIR", "/tmp/ph/review"); os.makedirs(out, exist_ok=True)
font = ImageFont.load_default(size=15)
tiles = []
for w in sorted(m):
    if not m[w]: tiles.append((w, None, "NO FREE PHOTO"))
    for c in m[w]: tiles.append((w, c["local"], f'{c["n"]} {c["mime"].split("/")[-1]}'))
T, COLS, ROWS = 220, 6, 5
for s in range(0, len(tiles), COLS * ROWS):
    sheet = Image.new("RGB", (COLS * T, ROWS * (T + 40)), "white"); d = ImageDraw.Draw(sheet)
    for i, (w, f, lab) in enumerate(tiles[s:s + COLS * ROWS]):
        x, y = (i % COLS) * T, (i // COLS) * (T + 40)
        if f:
            try:
                im = Image.open(f); im = ImageOps.exif_transpose(im).convert("RGB"); im.thumbnail((T - 8, T - 8))
                sheet.paste(im, (x + 4 + (T - 8 - im.width) // 2, y + 4 + (T - 8 - im.height) // 2))
            except Exception as e: lab += " ERR"
        d.text((x + 4, y + T), w[:26], fill="black", font=font)
        d.text((x + 4, y + T + 18), lab, fill="#c00", font=font)
    sheet.save(f"{out}/sheet-{s // (COLS * ROWS) + 1:02d}.jpg", quality=70)
json.dump({w: [{k: c[k] for k in ("n", "file", "license", "author")} for c in m[w]] for w in m},
          open(f"{out}/candidates.json", "w"), indent=1, sort_keys=True)
