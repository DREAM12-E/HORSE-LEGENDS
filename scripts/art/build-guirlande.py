#!/usr/bin/env python3
"""Guirlande pixel-art de Noël (image de l'éleveur) -> deux couches pour le jeu :
- guirlande-fil.png      : fil vert, douilles et halo lumineux (fond transparent)
- guirlande-ampoules.png : les ampoules seules (leur teinte tourne en CSS)
Le halo blanc d'origine est conservé en alpha faible, il reste discret sur les ciels clairs.
"""
from PIL import Image, ImageFilter

SRC = "/tmp/arena-coding-uploads/Guirlande lumineuse pixel art de Noël.png"
OUT_FIL = "public/decor/guirlande-fil.png"
OUT_AMP = "public/decor/guirlande-ampoules.png"

img = Image.open(SRC).convert("RGBA")
w, h = img.size
px = img.load()

# Recadrage sur la guirlande réelle (l'image source garde un bruit d'alpha très faible partout).
rows = [y for y in range(h) if sum(1 for x in range(0, w, 2) if px[x, y][3] > 60 and max(px[x, y][:3]) > 60) > 20]
y1 = min(h, max(rows) + 9)
band = img.crop((0, 0, w, y1))
bw, bh = band.size
bp = band.load()

# Masque des ampoules : couleurs saturées et lumineuses (le fil vert sombre est exclu).
core = Image.new("L", (bw, bh), 0)
cp = core.load()
for y in range(bh):
    for x in range(bw):
        r, g, b, a = bp[x, y]
        mx, mn = max(r, g, b), min(r, g, b)
        if a > 80 and mx - mn > 85 and mx > 115:
            cp[x, y] = 255
# Dilatation : inclut les reflets blancs et les liserés des ampoules.
mask = core.filter(ImageFilter.MaxFilter(11))

fil = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
amp = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
fp, ap, mp = fil.load(), amp.load(), mask.load()
for y in range(bh):
    for x in range(bw):
        r, g, b, a = bp[x, y]
        if a < 8:
            continue
        is_wire = g >= r and g >= b and max(r, g, b) < 135
        if mp[x, y] and not is_wire and a > 40:
            ap[x, y] = (r, g, b, 255)
        else:
            # Halo blanc transparent derrière la guirlande : retiré (seuls le fil et les douilles restent).
            sat = max(r, g, b) - min(r, g, b)
            keep = min(1.0, max(0.0, (sat - 10) / 40))
            if keep > 0:
                fp[x, y] = (r, g, b, round(a * keep))

fil.save(OUT_FIL)
amp.save(OUT_AMP)
print(f"bande guirlande : {bw}x{bh}")
print("couches écrites :", OUT_FIL, OUT_AMP)
