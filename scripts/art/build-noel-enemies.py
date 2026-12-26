#!/usr/bin/env python3
"""Génère les sprites des ennemis de Noël depuis les images approuvées.

Entrées : scripts/art/*-source.png (les 11 images fournies par l'utilisateur,
fond noir)
Sorties : public/sprites/enemies/<cle>.png (fond transparent)

Traitement identique à Christophe/Reindeer : suppression du fond noir par
composantes connexes (les poches fermées sont aussi supprimées, les petites
touches sombres internes restent opaques), recadrage, réduction dans la case
des autres ennemis (200x200) ou des boss (285x285, donc plus grands).
Le dessin n'est jamais régénéré ni retouché : seule la taille change.
Nécessite Pillow : pip install pillow
"""
from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/sprites/enemies"
DARK = 18        # seuil "fond noir" (canal max <= DARK)
AREA_MIN = 1000  # aire min. (px source) d'une poche de fond fermée

# cle du sprite -> (fichier source, taille de case)
SPRITES = {
    "husky-noel": ("husky-noel-source.png", 200),
    "loup-arctique-noel": ("loup-arctique-noel-source.png", 200),
    "hibou-noel": ("hibou-noel-source.png", 200),
    "phoque-noel": ("phoque-noel-source.png", 200),
    "ours-polaire-noel": ("ours-polaire-source.png", 200),
    "cerf-noel": ("cerf-noel-source.png", 200),
    "rouge-gorge-geant": ("rouge-gorge-geant-source.png", 200),
    "ours-polaire-givre": ("ours-polaire-givre-boss-source.png", 285),
    "wendigo-noel": ("wendigo-noel-boss-source.png", 285),
    "essaim-rouges-gorges": ("essaim-rouges-gorges-source.png", 285),
    "mammouth-noel": ("mammouth-noel-source.png", 285),
}


def cutout(src: Path) -> Image.Image:
    rgba_src = Image.open(src).convert("RGBA")
    im = rgba_src.convert("RGB")
    # Certaines images fournies ont déjà un canal alpha : l'animal y est
    # presque opaque (>= 192) mais un halo lumineux semi-transparent
    # (alpha 1-63) entoure la silhouette. Seuil à 128 : le halo est retiré.
    src_alpha = rgba_src.getchannel("A")
    mask = src_alpha.point(lambda v: 255 if v >= 128 else 0)
    bbox = mask.getbbox() or im.convert("L").point(lambda v: 255 if v > DARK else 0).getbbox()
    x0 = max(0, bbox[0] - 6)
    y0 = max(0, bbox[1] - 6)
    x1 = min(im.size[0], bbox[2] + 6)
    y1 = min(im.size[1], bbox[3] + 6)
    crop = im.crop((x0, y0, x1, y1))
    crop_alpha = src_alpha.crop((x0, y0, x1, y1))
    w, h = crop.size
    data = list(crop.getdata())
    alpha_data = list(crop_alpha.getdata())

    dark = bytearray(w * h)
    for i, p in enumerate(data):
        if max(p) <= DARK:
            dark[i] = 1
    bg = bytearray(0 if a >= 128 else 1 for a in alpha_data)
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
    return rgba.crop(rgba.getchannel("A").getbbox())


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for key, (name, cell) in SPRITES.items():
        src = ROOT / "scripts/art" / name
        rgba = cutout(src)
        margin = 6 if cell == 200 else 8
        bottom = cell - (8 if cell == 200 else 10)
        scale = min((cell - margin * 2) / rgba.size[0], (cell - margin * 2 - 14) / rgba.size[1])
        nw = max(1, round(rgba.size[0] * scale))
        nh = max(1, round(rgba.size[1] * scale))
        small = rgba.resize((nw, nh), Image.LANCZOS)
        canvas = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
        canvas.alpha_composite(small, ((cell - nw) // 2, bottom - nh))
        dst = OUT / f"{key}.png"
        canvas.save(dst)
        print("OK", dst.relative_to(ROOT), canvas.size, "bbox", canvas.getchannel("A").getbbox())


if __name__ == "__main__":
    main()
