#!/usr/bin/env python3
"""Génère le décor du Village de Sucre d'Orge (monde de Noël).

Source : `noel-village-source.png` (village de Noël sous les aurores polaires,
fourni par l'éleveur), réduite à 480 de large en gardant son ratio : son premier
plan descend plus bas que les 270 lignes des autres décors (480x403 au lieu de
480x270), ce qui couvre le bas des écrans sans aucun étirement.
Sortie : public/backgrounds/noel.png.
Nécessite Pillow : pip install pillow
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "scripts/art/noel-village-source.png"
OUT = ROOT / "public/backgrounds/noel.png"


def main():
    img = Image.open(SRC).convert("RGB")
    h = round(480 * img.height / img.width)
    img = img.resize((480, h), Image.LANCZOS)
    img.save(OUT, optimize=True)
    print("OK", OUT, img.size)


if __name__ == "__main__":
    main()
