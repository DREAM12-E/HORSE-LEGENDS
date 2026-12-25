#!/usr/bin/env python3
"""Repeint la planche de Frimas aux couleurs de Christophe (cheval Secret festif).

Sortie : public/sprites/horses/christophe.png (200x200, même cellule que les autres chevaux).
Nécessite Pillow : pip install pillow
"""
# NOTE : le sprite public actuel est la version IA approuvée
# (scripts/art/build-christophe-ia.py). Ce script-ci est l’ancien générateur
# pixel-art ; ne pas l’exécuter sans vouloir revenir à cette version.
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
                nr = min(255, int(r + 16 * warm)); ng = int(g + 4 * warm); nb = max(0, int(b - 20 * warm))
            else:
                # Ombres bleutées de la robe -> gris chaud de même luminance.
                nr = int(min(255, lum + 24 * warm)); ng = int(lum + 6 * warm); nb = int(max(0, lum - 26 * warm))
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

def bulb(x, y, color):
    draw.ellipse([x - 2, y - 2, x + 2, y + 2], fill=color + (255,))
    draw.point((x, y), fill=(255, 255, 255, 255))

def bell(cx, cy):
    draw.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], outline=(90, 52, 10, 255), fill=(244, 186, 62, 255))
    draw.line([(cx - 3, cy + 1), (cx + 3, cy + 1)], fill=(120, 70, 14, 255))
    draw.point((cx, cy + 3), fill=(90, 52, 10, 255))
    draw.point((cx - 1, cy - 2), fill=(255, 240, 190, 255))

# Deux festons le long du bord inférieur de la couverture (creux au milieu de chaque courbe).
k = 0
for anchor_x in (44, 82, 120):
    pass
x = 46
while x <= 122:
    bottom = gear_bottom(x, 90, 126)
    if bottom:
        phase = ((x - 46) % 38) / 38
        sag = int(3.5 * (1 - abs(phase * 2 - 1)))
        bulb(x, bottom - 4 + sag, lights[k % 3]); k += 1
    x += 7
for bx in (64, 102):
    bottom = gear_bottom(bx, 90, 126)
    if bottom:
        bell(bx, bottom + 2)

k = 1
x = 112
while x <= 138:
    bottom = gear_bottom(x, 92, 126)
    if bottom:
        bulb(x, bottom - 3, lights[k % 3]); k += 1
    x += 8

# Étoile dorée au centre de la couverture.
star = [(82, 76), (85, 84), (93, 87), (85, 90), (82, 98), (79, 90), (71, 87), (79, 84)]
draw.polygon(star, fill=(250, 198, 74, 255))
draw.polygon([(82, 80), (84, 86), (88, 87), (84, 88), (82, 92), (80, 88), (76, 87), (80, 86)], fill=(255, 230, 150, 255))

# Petit nœud de houx sur la pièce de poitrail.
draw.ellipse([120, 100, 129, 106], fill=(24, 128, 58, 255))
draw.ellipse([128, 104, 137, 110], fill=(24, 128, 58, 255))
for bx, by in ((126, 105), (130, 108), (127, 109)):
    draw.ellipse([bx - 2, by - 2, bx + 2, by + 2], fill=(232, 32, 48, 255))
    draw.point((bx - 1, by - 1), fill=(255, 170, 170, 255))

# Bonnet de Noël refait : bordure de fourrure épaisse, cône tombant vers l'arrière
# (à gauche, côté croupe) avec le pompon blanc pendant de ce côté.
outline = (52, 12, 24, 255)
cone = [(190, 44), (172, 16), (156, 8), (140, 16), (138, 28), (148, 34), (166, 30), (182, 40)]
draw.polygon([(x - 1, y - 1) for x, y in cone], fill=outline)
draw.polygon(cone, fill=(214, 30, 46, 255))
draw.polygon([(170, 16), (154, 10), (142, 18), (148, 24), (162, 22)], fill=(242, 72, 86, 255))
draw.line([(168, 20), (150, 28)], fill=(160, 18, 34, 255), width=2)
brim = [(190, 44), (154, 24), (142, 36), (182, 54)]
draw.polygon([(x - 1, y - 1) for x, y in brim], fill=outline)
draw.polygon(brim, fill=(252, 250, 245, 255))
draw.polygon([(184, 43), (156, 28), (150, 35), (180, 49)], fill=(255, 255, 255, 255))
draw.line([(180, 47), (152, 33)], fill=(214, 210, 196, 255), width=2)
# Pompon pendant à l'extrémité tombante du cône, côté gauche (dos).
draw.ellipse([137, 24, 152, 41], fill=outline)
draw.ellipse([139, 26, 150, 39], fill=(255, 255, 255, 255))
draw.ellipse([143, 29, 147, 34], fill=(238, 244, 250, 255))

img.save(DST)
print("OK", DST)
