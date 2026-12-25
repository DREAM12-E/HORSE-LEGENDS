#!/usr/bin/env python3
"""Repeint la planche de Frimas aux couleurs de Christophe (cheval Secret festif).

Sortie : public/sprites/horses/christophe.png (200x200, même cellule que les autres chevaux).
Nécessite Pillow : pip install pillow
"""
from PIL import Image, ImageDraw

SRC = "public/sprites/horses/frimas.png"
DST = "public/sprites/horses/christophe.png"

orig = Image.open(SRC).convert("RGBA")
img = orig.copy()
w, h = img.size
px = img.load()
opx = orig.load()

def ramp(lum, lo, hi, a, b):
    t = max(0.0, min(1.0, (lum - a) / max(1.0, b - a)))
    return tuple(int(lo[i] + (hi[i] - lo[i]) * t) for i in range(3))

def is_gear(x, y):
    r, g, b, a = opx[x, y]
    return a > 10 and b > r + 18 and r < 145

def in_blanket(x, y):
    # Couverture principale + pièce de poitrail (zones relevées sur la planche).
    # À droite, la crinière recouvre le haut du poitrail : la limite suit sa bordure.
    if x <= 104:
        return 36 <= x <= 104 and 66 <= y <= 124
    return x <= 140 and 80 + (x - 104) * 0.55 <= y <= 126

for y in range(h):
    for x in range(w):
        r, g, b, a = px[x, y]
        if a < 10:
            continue
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        blanket = in_blanket(x, y) and b > r + 20 and r < 165
        strap = 74 <= x <= 94 and 122 <= y <= 152 and b > r + 8 and r < 180

        if blanket:
            nr, ng, nb = ramp(lum, (122, 16, 32), (238, 44, 62), 55, 170)
            if 112 <= y <= 118 and x >= 54:  # liseré doré près du bord inférieur
                nr, ng, nb = ramp(lum, (166, 104, 18), (250, 196, 74), 90, 180)
            px[x, y] = (nr, ng, nb, a)
            continue
        if strap:
            nr, ng, nb = ramp(lum, (74, 40, 24), (148, 98, 56), 55, 160)
            px[x, y] = (nr, ng, nb, a)
            continue
        if b > r + 6 and r > 148 and (x < 52 or x > 98):
            # Crinière / queue glacées -> blanc pur, reflets bleutés sur les ombres.
            if lum < 175:
                nr, ng, nb = ramp(lum, (176, 208, 232), (228, 242, 252), 90, 175)
            else:
                t = 0.7
                nr, ng, nb = (int(r + (250 - r) * t), int(g + (253 - g) * t), int(b + (255 - b) * t))
            px[x, y] = (nr, ng, nb, a)
            continue
        if x > 156 and y > 84 and b > r + 8 and r > 165:
            # Glaçons sous le chanfrein -> éclats de givre blanc.
            px[x, y] = (246, 252, 255, a)
            continue
        sat = max(r, g, b) - min(r, g, b)
        if r > 200 and g > 182 and b > 148 and b < r - 12:
            # Bordure de fourrure claire -> blanc cassé lumineux.
            px[x, y] = tuple(int(c + (v - c) * 0.35) for c, v in zip((r, g, b), (255, 250, 240))) + (a,)
        elif sat < 75 and lum > 80:
            # Robe -> crème chaude, plus dorée vers le bas (jambes) et le museau.
            warm = 0.4
            if y > 132:
                warm += (y - 132) / 68 * 0.6
            if x > 152:
                warm += 0.3
            warm = min(1.0, warm)
            if sat < 42:
                nr = min(255, int(r + 10 * warm)); ng = int(g + 3 * warm); nb = max(0, int(b - 13 * warm))
            else:
                # Ombres bleutées de la robe -> gris chaud de même luminance.
                nr = int(min(255, lum + 16 * warm)); ng = int(lum + 4 * warm); nb = int(max(0, lum - 18 * warm))
            px[x, y] = (nr, ng, nb, a)

draw = ImageDraw.Draw(img, "RGBA")

def gear_bottom(x, y_min, y_max):
    """Dernier pixel de tissu (bleu d'origine) dans la colonne, pour caler la guirlande."""
    found = None
    for y in range(y_min, y_max + 1):
        if is_gear(x, y):
            found = y
    return found

lights = [(52, 224, 124), (255, 72, 72), (255, 208, 82)]
k = 0
x = 48
while x <= 124:
    bottom = gear_bottom(x, 90, 126)
    if bottom:
        y = bottom - 3
        c = lights[k % 3]; k += 1
        draw.ellipse([x - 2, y - 2, x + 2, y + 2], fill=c + (255,))
        draw.point((x, y), fill=(255, 255, 255, 255))
    x += 9

k = 1
x = 112
while x <= 138:
    bottom = gear_bottom(x, 92, 126)
    if bottom:
        y = bottom - 3
        c = lights[k % 3]; k += 1
        draw.ellipse([x - 2, y - 2, x + 2, y + 2], fill=c + (255,))
        draw.point((x, y), fill=(255, 255, 255, 255))
    x += 8

# Petit nœud de houx sur la pièce de poitrail.
draw.ellipse([121, 101, 128, 107], fill=(28, 140, 66, 255))
draw.ellipse([127, 104, 134, 110], fill=(28, 140, 66, 255))
draw.ellipse([126, 104, 130, 109], fill=(232, 32, 48, 255))

# Bonnet de Noël : bordure blanche, cône rouge tombant vers la droite, pompon.
outline = (52, 12, 24, 255)
cone = [(144, 44), (160, 14), (180, 6), (192, 12), (186, 24), (172, 30), (154, 40)]
draw.polygon([(x - 1, y - 1) for x, y in cone], fill=outline)
draw.polygon(cone, fill=(214, 30, 46, 255))
draw.polygon([(160, 14), (180, 6), (192, 12), (184, 16), (168, 20)], fill=(238, 64, 78, 255))
brim = [(140, 42), (178, 24), (188, 34), (150, 54)]
draw.polygon([(x - 1, y - 1) for x, y in brim], fill=outline)
draw.polygon(brim, fill=(250, 248, 244, 255))
draw.polygon([(146, 42), (176, 28), (180, 34), (152, 49)], fill=(255, 255, 255, 255))
draw.ellipse([182, 10, 196, 24], fill=outline)
draw.ellipse([184, 12, 194, 22], fill=(255, 255, 255, 255))
draw.ellipse([187, 15, 191, 19], fill=(240, 246, 252, 255))

img.save(DST)
print("OK", DST)
