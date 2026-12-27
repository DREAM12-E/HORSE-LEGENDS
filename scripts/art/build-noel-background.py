#!/usr/bin/env python3
"""Génère le décor du Village de Sucre d'Orge (monde de Noël).

Source : `noel-village-source.png` (village de Noël sous les aurores boréales,
fourni par l'éleveur), réduite en 960x540 : le double de la taille des autres
décors (480x270) pour rester net à l'écran au lieu d'être flou et pixelisé.
Le moteur affiche les décors à leur résolution native. Palette limitée à 256
couleurs : même rendu pixel art, fichier trois fois plus léger.
Sortie : public/backgrounds/noel.png (960x540).
Nécessite Pillow : pip install pillow
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "scripts/art/noel-village-source.png"
OUT = ROOT / "public/backgrounds/noel.png"


def main():
    img = Image.open(SRC).convert("RGB")
    img = img.resize((960, 540), Image.LANCZOS)
    img = img.quantize(colors=256, method=Image.MEDIANCUT)
    img.save(OUT, optimize=True)
    print("OK", OUT, img.size)


if __name__ == "__main__":
    main()
