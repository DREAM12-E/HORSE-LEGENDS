#!/usr/bin/env python3
"""Génère le sprite de Christophe depuis l'image IA approuvée (version de droite).

Entrée : scripts/art/christophe-ia-source.png (cheval entier sur fond noir)
Sortie : public/sprites/horses/christophe.png (200x200, fond transparent)

Traitement : suppression du fond noir par flood-fill depuis les bords,
recadrage sur la silhouette, réduction pour tenir dans la case des autres
chevaux (179x183, pieds alignés à y=190 comme le sprite d'origine).
Nécessite Pillow : pip install pillow
"""
from collections import deque

from PIL import Image

SRC = "scripts/art/christophe-ia-source.png"
DST = "public/sprites/horses/christophe.png"
TARGET_W, TARGET_H, BOTTOM = 179, 183, 190
DARK = 18  # seuil "fond noir" (canal max <= DARK)


def main():
    im = Image.open(SRC).convert("RGB")
    # Borne approximative de la silhouette (pixels lumineux), petite marge.
    mask = im.convert("L").point(lambda v: 255 if v > DARK else 0)
    bbox = mask.getbbox()
    x0 = max(0, bbox[0] - 6)
    y0 = max(0, bbox[1] - 6)
    x1 = min(im.size[0], bbox[2] + 6)
    y1 = min(im.size[1], bbox[3] + 6)
    crop = im.crop((x0, y0, x1, y1))
    w, h = crop.size
    data = list(crop.getdata())

    # Flood-fill du fond noir depuis les bords (les pixels sombres internes
    # au cheval — contours, œil — sont protégés car non atteints).
    bg = bytearray(w * h)
    queue = deque()

    def seed(i):
        if not bg[i] and max(data[i]) <= DARK:
            bg[i] = 1
            queue.append(i)

    for x in range(w):
        seed(x)
        seed((h - 1) * w + x)
    for y in range(h):
        seed(y * w)
        seed(y * w + w - 1)
    while queue:
        i = queue.popleft()
        x = i % w
        if x > 0:
            seed(i - 1)
        if x < w - 1:
            seed(i + 1)
        if i >= w:
            seed(i - w)
        if i < (h - 1) * w:
            seed(i + w)

    alpha = Image.frombytes("L", (w, h), bytes(0 if b else 255 for b in bg))
    rgba = crop.convert("RGBA")
    rgba.putalpha(alpha)
    rgba = rgba.crop(rgba.getchannel("A").getbbox())

    scale = min(TARGET_W / rgba.size[0], TARGET_H / rgba.size[1])
    nw = max(1, round(rgba.size[0] * scale))
    nh = max(1, round(rgba.size[1] * scale))
    small = rgba.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
    canvas.alpha_composite(small, ((200 - nw) // 2, BOTTOM - nh))
    canvas.save(DST)
    print("OK", DST, canvas.size, "bbox", canvas.getchannel("A").getbbox())


if __name__ == "__main__":
    main()
