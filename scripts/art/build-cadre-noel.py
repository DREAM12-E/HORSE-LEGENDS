#!/usr/bin/env python3
"""Cadre de Noël pixel-art (image de l'éleveur) -> carte des chevaux XMAS du livre de collection.
Le cadre est réduit à 640 px de large en gardant son centre transparent :
c'est le fond CSS rouge marron (XMAS_CARD_BG dans horse-parts.tsx) qui remplit l'intérieur,
derrière le sprite du cheval.
Résultat : public/decor/cadre-noel.png"""
from PIL import Image

SRC = "scripts/art/cadre-noel-source.png"
OUT = "public/decor/cadre-noel.png"

frame = Image.open(SRC).convert("RGBA")
canvas = frame.resize((640, round(frame.height * 640 / frame.width)), Image.LANCZOS)
canvas.save(OUT)
print(f"cadre écrit : {OUT} ({canvas.width}x{canvas.height})")
