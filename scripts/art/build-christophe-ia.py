#!/usr/bin/env python3
"""Génère le sprite de Christophe depuis l'image IA approuvée (version de droite).

Entrée : scripts/art/christophe-ia-source.png (cheval entier sur fond noir)
Sortie : public/sprites/horses/christophe.png (200x200, fond transparent)

Traitement : suppression du fond noir par composantes connexes (les poches
fermées, comme entre les jambes avant, sont aussi supprimées), recadrage sur
la silhouette, réduction pour tenir dans la case des autres chevaux
(179x183, pieds alignés à y=190 comme le sprite d'origine).
Nécessite Pillow : pip install pillow
"""
from collections import deque

from PIL import Image

SRC = "scripts/art/christophe-ia-source.png"
DST = "public/sprites/horses/christophe.png"
TARGET_W, TARGET_H, BOTTOM = 179, 183, 190
DARK = 18  # seuil "fond noir" (canal max <= DARK)
AREA_MIN = 1000  # aire min. (px source) d'une poche de fond fermée à supprimer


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

    # Fond noir : étiquetage des composantes connexes de pixels quasi noirs.
    # Une composante est du fond si elle touche le bord OU si elle est grande :
    # les grandes poches fermées (entre les jambes avant, par exemple) sont
    # ainsi supprimées, tandis que les petites touches sombres internes
    # (pupille, contours) restent opaques.
    dark = bytearray(w * h)
    for i, p in enumerate(data):
        if max(p) <= DARK:
            dark[i] = 1
    bg = bytearray(w * h)
    seen = bytearray(w * h)
    for start in range(w * h):
        if seen[start] or not dark[start]:
            continue
        comp = []
        touches = False
        queue = deque([start])
        seen[start] = 1
        while queue:
            i = queue.popleft()
            comp.append(i)
            x = i % w
            y = i // w
            if x == 0 or y == 0 or x == w - 1 or y == h - 1:
                touches = True
            if x > 0 and dark[i - 1] and not seen[i - 1]:
                seen[i - 1] = 1
                queue.append(i - 1)
            if x < w - 1 and dark[i + 1] and not seen[i + 1]:
                seen[i + 1] = 1
                queue.append(i + 1)
            if y > 0 and dark[i - w] and not seen[i - w]:
                seen[i - w] = 1
                queue.append(i - w)
            if y < h - 1 and dark[i + w] and not seen[i + w]:
                seen[i + w] = 1
                queue.append(i + w)
        if touches or len(comp) >= AREA_MIN:
            for i in comp:
                bg[i] = 1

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
