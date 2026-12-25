#!/usr/bin/env python3
"""Repeint la planche de Sylvaëlle en renne de Noël « Reindeer » (classe XMAS).

Sortie : public/sprites/horses/reindeer.png (200x200, même cellule que les autres chevaux).
Nécessite Pillow : pip install pillow
"""
# NOTE : le sprite public actuel est la version IA approuvée
# (scripts/art/build-reindeer-ia.py). Ce script-ci est l’ancien générateur
# pixel-art ; ne pas l’exécuter sans vouloir revenir à cette version.
from PIL import Image, ImageDraw

SRC = "public/sprites/horses/sylvaelle.png"
DST = "public/sprites/horses/reindeer.png"

img = Image.open(SRC).convert("RGBA")
w, h = img.size
px = img.load()

def ramp(lum, lo, hi, a, b):
    t = max(0.0, min(1.0, (lum - a) / max(1.0, b - a)))
    return tuple(int(lo[i] + (hi[i] - lo[i]) * t) for i in range(3))

def is_gold(r, g, b):
    return r > 160 and g > 108 and b < 120 and r > b + 45

def clamp01(v):
    return max(0.0, min(1.0, v))

def mane_weight(x, y):
    """Poids de la crinière crème : tresses le long de la crête + queue, bords fondus."""
    weight = 0.0
    # Tresses : bande diagonale le long de la crête, bord avant qui suit l'encolure,
    # bas qui se rétrécit vers la gorge. Fondu aux quatre bords.
    xr = 158 - max(0, y - 55) * 0.55          # bord droit (avant) de la tresse
    xl = xr - 34                              # bord gauche (arrière) de la tresse
    yb = 118 - max(0, x - 115) * 0.65         # bas de la tresse
    weight = max(weight, clamp01((xr - x) / 14) * clamp01((x - xl) / 14) * clamp01((yb - y) / 14) * clamp01((y - 4) / 10))
    # Queue : fondu sur le bord droit (contre la croupe) et en haut (naissance).
    if x < 48 and y > 72:
        weight = max(weight, clamp01((48 - x) / 10) * clamp01((y - 70) / 12))
    return weight

for y in range(h):
    for x in range(w):
        r, g, b, a = px[x, y]
        if a < 10:
            continue
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        gold = is_gold(r, g, b)
        is_horn = gold and x > 160 and y < 50

        if gold and not is_horn and y < 175:
            # Décorations dorées de la licorne -> guirlande rouge de Noël (croupe + collier).
            px[x, y] = ramp(lum, (122, 16, 32), (232, 48, 60), 80, 200) + (a,)
            continue
        if gold and y > 175:
            # Sabots dorés -> brun foncé.
            px[x, y] = ramp(lum, (70, 44, 26), (116, 82, 50), 90, 190) + (a,)
            continue
        if is_horn:
            # Corne de licorne -> bois (le dessin des merrains est ajouté ensuite).
            px[x, y] = ramp(lum, (110, 76, 44), (168, 128, 82), 120, 220) + (a,)
            continue
        if lum <= 95:
            # Ombres/outlines/œil : conservés tels quels.
            continue

        # Robe brune de renne (rampe unique, aucun patch).
        body = ramp(lum, (92, 56, 30), (182, 126, 76), 115, 250)
        wm = mane_weight(x, y)
        if wm <= 0:
            px[x, y] = body + (a,)
            continue
        # Crinière crème (feuilles de houx conservées en vert profond).
        mane = (34, 112, 62) if (g > r + 12 and g > b + 8) else ramp(lum, (168, 142, 106), (234, 216, 184), 120, 250)
        px[x, y] = tuple(int(body[i] + (mane[i] - body[i]) * wm) for i in range(3)) + (a,)

draw = ImageDraw.Draw(img, "RGBA")

# Bois : deux merrains ramifiés au-dessus de la tête.
def antler(points, width=4):
    draw.line(points, fill=(58, 36, 18, 255), width=width + 2, joint="curve")
    draw.line(points, fill=(138, 100, 58, 255), width=width, joint="curve")

# Merrain proche (gauche) : beam relevé vers l'arrière-gauche + andouillers.
antler([(162, 36), (157, 25), (149, 16), (140, 11)], 3)
antler([(156, 25), (148, 19), (145, 11)], 2)
antler([(149, 16), (144, 7)], 2)
antler([(140, 11), (133, 14)], 2)
# Merrain éloigné (droit) : beam vers la droite + andouillers.
antler([(174, 33), (181, 21), (191, 14)], 3)
antler([(181, 21), (176, 11)], 2)
antler([(191, 14), (189, 5)], 2)
# Pointes claires.
for tx, ty in [(140, 11), (133, 14), (145, 11), (191, 14), (189, 5)]:
    draw.ellipse([tx - 1, ty - 1, tx + 1, ty + 1], fill=(210, 176, 120, 255))

# Nez écarlate lumineux au bout du museau.
draw.ellipse([179, 66, 191, 80], fill=(96, 12, 18, 255))
draw.ellipse([181, 68, 189, 78], fill=(226, 34, 44, 255))
draw.ellipse([184, 70, 187, 74], fill=(255, 150, 140, 255))

# Grelot doré pendant au collier du poitrail.
cx, cy = 143, 124
draw.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], outline=(90, 52, 10, 255), fill=(244, 186, 62, 255))
draw.line([(cx - 4, cy + 1), (cx + 4, cy + 1)], fill=(120, 70, 14, 255))
draw.point((cx, cy + 4), fill=(90, 52, 10, 255))
draw.point((cx - 2, cy - 2), fill=(255, 240, 190, 255))

# Petites lumières de Noël : guirlande de croupe, collier et bois.
lights = [(52, 224, 124), (255, 72, 72), (255, 208, 82)]
k = 0
for lx, ly in [(46, 95), (56, 88), (66, 94), (76, 89), (130, 100), (138, 109), (146, 117)]:
    c = lights[k % 3]; k += 1
    draw.ellipse([lx - 2, ly - 2, lx + 2, ly + 2], fill=c + (255,))
    draw.point((lx, ly), fill=(255, 255, 255, 255))
for lx, ly in [(140, 11), (191, 14)]:
    draw.ellipse([lx - 2, ly - 2, lx + 2, ly + 2], fill=(255, 72, 72, 255))
    draw.point((lx, ly), fill=(255, 255, 255, 255))

img.save(DST)
print("OK", DST)
