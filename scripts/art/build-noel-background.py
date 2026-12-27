#!/usr/bin/env python3
"""Génère le décor du Village de Sucre d'Orge (monde de Noël).

Source : `noel-village-source.png` (paysage hivernal festif sous les aurores,
fourni par l'éleveur), recadrée au centre en 16:9 puis réduite au format commun
des décors du jeu.
Sortie : public/backgrounds/noel.png (480x270).
Nécessite Pillow : pip install pillow
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "scripts/art/noel-village-source.png"
OUT = ROOT / "public/backgrounds/noel.png"


def main():
    img = Image.open(SRC).convert("RGB")
    # Recadrage central en 16:9 (l'image source est plus large, ratio 2:1).
    w, h = img.size
    target_w = min(w, round(h * 16 / 9))
    x0 = (w - target_w) // 2
    img = img.crop((x0, 0, x0 + target_w, h))
    img = img.resize((480, 270), Image.LANCZOS)
    img.save(OUT, optimize=True)
    print("OK", OUT, img.size)


if __name__ == "__main__":
    main()
