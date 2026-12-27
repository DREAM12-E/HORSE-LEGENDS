#!/usr/bin/env python3
"""Génère le décor du Village de Sucre d'Orge (monde de Noël).

Source : `noel-village-source.png` (village de Noël sous les aurores boréales,
fourni par l'éleveur), réduite au format commun des décors du jeu.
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
    img = img.resize((480, 270), Image.LANCZOS)
    img.save(OUT, optimize=True)
    print("OK", OUT, img.size)


if __name__ == "__main__":
    main()
