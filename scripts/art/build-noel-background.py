#!/usr/bin/env python3
"""Génère le décor du Village de Sucre d'Orge (monde de Noël).

Sortie : public/backgrounds/noel.png (480x270, comme les 9 autres décors).
Scène dessinée pixel par pixel : nuit étoilée et aurore, lune, montagnes
enneigées, village de pain d'épice aux fenêtres chaudes, cannes de sucre
d'orge, sucettes, sapins enneigés, guirlande lumineuse et sol de neige
étincelant où se déroulent les combats. Aucune IA : formes simples PIL.
Nécessite Pillow : pip install pillow
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

W, H = 480, 270
OUT = Path(__file__).resolve().parents[2] / "public/backgrounds/noel.png"
R = random.Random(1225)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def main():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img, "RGBA")

    # Ciel nocturne dégradé
    top, mid, low = (16, 10, 48), (52, 28, 96), (118, 62, 120)
    for y in range(190):
        t = y / 189
        d.line([(0, y), (W, y)], fill=lerp(top, mid, t) if t < 0.6 else lerp(mid, low, (t - 0.6) / 0.4))

    # Aurores boréales
    aur = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aur)
    for k, (yy, col, th) in enumerate([(36, (84, 255, 190), 14), (56, (255, 120, 200), 10), (72, (120, 200, 255), 8)]):
        pts = [(x, yy + 10 * math.sin(x / 60 + k * 1.7)) for x in range(0, W, 8)]
        ad.line(pts, fill=col + (70,), width=th)
    aur = aur.resize((120, 68), Image.BILINEAR).resize((W, H), Image.NEAREST)
    img.paste(Image.alpha_composite(img.convert("RGBA"), aur).convert("RGB"), (0, 0))
    d = ImageDraw.Draw(img, "RGBA")

    # Étoiles
    for _ in range(130):
        x, y = R.randrange(W), R.randrange(140)
        c = R.choice([(255, 255, 255), (180, 230, 255), (255, 230, 160), (255, 180, 220)])
        s = R.choice([1, 1, 1, 2])
        d.rectangle([x, y, x + s - 1, y + s - 1], fill=c)
        if s == 2:
            d.line([(x - 2, y), (x + 3, y)], fill=c + (160,))
            d.line([(x, y - 2), (x, y + 3)], fill=c + (160,))

    # Lune
    d.ellipse([398, 14, 434, 50], fill=(255, 238, 196))
    d.ellipse([406, 12, 436, 48], fill=(118, 62, 120))
    d.ellipse([400, 16, 432, 48], fill=(255, 238, 196))

    # Montagnes enneigées
    d.polygon([(0, 168), (70, 104), (140, 168)], fill=(86, 92, 168))
    d.polygon([(110, 172), (200, 96), (292, 172)], fill=(98, 104, 182))
    d.polygon([(260, 170), (340, 110), (420, 170)], fill=(86, 92, 168))
    d.polygon([(380, 172), (450, 118), (480, 150), (480, 172)], fill=(98, 104, 182))
    for cx, cy in [(70, 104), (200, 96), (340, 110)]:
        d.polygon([(cx - 16, cy + 16), (cx, cy), (cx + 16, cy + 16), (cx + 6, cy + 10), (cx, cy + 16), (cx - 6, cy + 10)], fill=(245, 250, 255))

    # Collines de neige
    d.polygon([(0, 176), (120, 158), (260, 174), (380, 160), (480, 176), (480, 270), (0, 270)], fill=(204, 224, 248))
    d.polygon([(0, 196), (160, 184), (320, 198), (480, 188), (480, 270), (0, 270)], fill=(232, 242, 255))

    def house(x, y, w, h, roof):
        d.rectangle([x, y, x + w, y + h], fill=(122, 74, 44))
        d.rectangle([x, y, x + w, y + 6], fill=(150, 96, 58))
        d.polygon([(x - 5, y), (x + w // 2, y - roof), (x + w + 5, y)], fill=(196, 38, 52))
        d.polygon([(x - 5, y), (x + w // 2, y - roof), (x + w + 5, y), (x + w - 2, y - 3), (x + w // 2, y - roof + 7), (x + 2, y - 3)], fill=(250, 252, 255))
        for wx, wy in [(x + 6, y + 10), (x + w - 14, y + 10), (x + 6, y + h - 16), (x + w - 14, y + h - 16)]:
            d.rectangle([wx, wy, wx + 7, wy + 8], fill=(255, 196, 84))
            d.line([(wx + 3, wy), (wx + 3, wy + 8)], fill=(122, 74, 44), width=1)
        d.rectangle([x + w // 2 - 5, y + h - 16, x + w // 2 + 5, y + h], fill=(84, 44, 24))
        d.rectangle([x + w - 16, y - roof + 2, x + w - 8, y - 4], fill=(122, 74, 44))

    house(18, 150, 52, 40, 20)
    house(96, 142, 60, 48, 24)
    house(286, 146, 58, 44, 22)
    house(384, 152, 54, 38, 19)

    def pine(x, y, s):
        d.rectangle([x - 2 * s, y - 8 * s, x + 2 * s, y], fill=(92, 58, 32))
        for i in range(3):
            wdt = (16 - i * 3) * s
            yy = y - 8 * s - i * 11 * s
            d.polygon([(x - wdt, yy), (x + wdt, yy), (x, yy - 14 * s)], fill=(28, 94, 62))
            d.polygon([(x - wdt // 2, yy - 9 * s), (x, yy - 14 * s), (x + wdt // 5, yy - 9 * s)], fill=(240, 248, 255))
        for _ in range(7):
            ox = x + R.randrange(-11 * s, 12 * s)
            oy = y - R.randrange(4 * s, 34 * s)
            d.ellipse([ox, oy, ox + 2, oy + 2], fill=(255, 210, 90))

    pine(82, 198, 1)
    pine(236, 202, 1)
    pine(362, 200, 1)
    pine(452, 204, 1)

    def candy_cane(x, ybase, hgt):
        # bâton rayé rouge et blanc, crochet vers la droite
        seg = 7
        n = hgt // seg
        for i in range(n):
            col = (232, 36, 54) if i % 2 == 0 else (252, 252, 255)
            d.rectangle([x - 3, ybase - (i + 1) * seg, x + 3, ybase - i * seg], fill=col)
        top = ybase - n * seg
        d.arc([x - 4, top - 12, x + 14, top + 6], start=270, end=90, fill=(232, 36, 54), width=7)
        d.arc([x - 4, top - 12, x + 14, top + 6], start=180, end=250, fill=(252, 252, 255), width=7)
        d.arc([x + 2, top - 8, x + 14, top + 4], start=300, end=60, fill=(252, 252, 255), width=3)
        d.rectangle([x - 5, ybase - 3, x + 5, ybase], fill=(170, 190, 220))

    candy_cane(56, 232, 74)
    candy_cane(176, 226, 58)
    candy_cane(322, 230, 68)
    candy_cane(440, 228, 56)

    def lollipop(x, y, r, cols):
        d.rectangle([x - 2, y, x + 2, y + 44], fill=(250, 250, 250))
        d.ellipse([x - r, y - r, x + r, y + r], fill=cols[0])
        for k in range(3, 0, -1):
            rr = r * k // 4
            d.ellipse([x - rr, y - rr, x + rr, y + rr], outline=cols[k % len(cols)], width=3)
        d.ellipse([x - r, y - r, x + r, y + r], outline=(255, 255, 255), width=1)

    lollipop(126, 176, 17, [(244, 80, 120), (255, 255, 255)])
    lollipop(258, 172, 20, [(255, 190, 80), (255, 255, 255)])
    lollipop(404, 178, 15, [(110, 220, 255), (255, 255, 255)])

    # Guirlande entre le village et les cannes
    for gx0, gx1, gy in [(58, 174, 148), (178, 320, 142), (324, 438, 150)]:
        pts = []
        for i in range(25):
            t = i / 24
            pts.append((gx0 + (gx1 - gx0) * t, gy + 16 * math.sin(math.pi * t)))
        d.line(pts, fill=(24, 84, 48), width=2)
        for i, (px, py) in enumerate(pts):
            if i % 2 == 0:
                c = [(255, 70, 80), (255, 205, 80), (110, 255, 180), (255, 150, 70), (170, 150, 255)][i % 5]
                d.ellipse([px - 2, py, px + 2, py + 4], fill=c)

    # Sol de combat : neige étincelante, ombres douces et bonbons perdus
    for _ in range(90):
        x, y = R.randrange(W), R.randrange(200, 268)
        d.rectangle([x, y, x + 1, y + 1], fill=R.choice([(255, 255, 255), (190, 225, 255), (255, 230, 170)]))
    for x, y in [(70, 240), (190, 252), (300, 242), (415, 254), (130, 226), (360, 224)]:
        d.ellipse([x - 22, y, x + 22, y + 6], fill=(196, 214, 240))
    for x, y in [(104, 248), (248, 258), (392, 246), (36, 258), (462, 262)]:
        d.ellipse([x - 4, y - 3, x + 4, y + 3], fill=(232, 36, 54))
        d.ellipse([x - 4, y - 3, x + 4, y + 1], fill=(252, 252, 255))

    img.save(OUT)
    print("OK", OUT, img.size)


if __name__ == "__main__":
    main()
