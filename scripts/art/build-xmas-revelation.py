"""Prépare les éléments de la révélation XMAS à partir des planches séparées de
l'éleveur : le paysage étoilé (fond) et la planche d'éléments déjà détourée
(guirlandes, cinq sapins, tas de neige). L'alpha de la planche est binarisé en
douceur pour des bords nets, sans halo. Sorties dans public/decor/."""
from PIL import Image, ImageFilter

FOND = "scripts/art/noel-revelation-fond-source.png"
SHEET = "scripts/art/noel-revelation-elements-source.png"
OUT = "public/decor"

fond_src = Image.open(FOND).convert("RGB")
sheet = Image.open(SHEET).convert("RGBA")


def cut(crop, target_w):
    """Binarise l'alpha de la planche (seuil doux), réduit en douceur, referme."""
    img = crop.convert("RGBA")
    data = bytearray(img.tobytes())
    for i in range(0, len(data), 4):
        if data[i + 3] < 110:
            data[i:i + 4] = b"\x00\x00\x00\x00"
        else:
            data[i + 3] = 255
    img = Image.frombytes("RGBA", img.size, bytes(data))
    if target_w:
        img = img.resize((target_w, round(img.height * target_w / img.width)), Image.LANCZOS)
    alpha = img.getchannel("A").point(lambda a: 255 if a >= 128 else 0).filter(ImageFilter.MaxFilter(3))
    img.putalpha(alpha)
    return img


def save(img, name):
    path = f"{OUT}/{name}"
    img.save(path, optimize=True)
    print(path, img.size)


# Fond : recadrage 16:9 au centre du paysage ultrawide, sans distorsion.
fw, fh = fond_src.size
cw = round(fh * 16 / 9)
x0 = (fw - cw) // 2
save(fond_src.crop((x0, 0, x0 + cw, fh)).resize((720, 405), Image.LANCZOS), "noel-revelation-fond.png")
# La rangée de guirlande du haut de la planche.
save(cut(sheet.crop((80, 14, 1252, 188)), 900), "noel-revelation-guirlande.png")
# Les cinq sapins de la planche, de gauche à droite.
save(cut(sheet.crop((8, 300, 330, 828)), 220), "noel-revelation-sapin-1.png")
save(cut(sheet.crop((350, 400, 625, 828)), 190), "noel-revelation-sapin-2.png")
save(cut(sheet.crop((615, 400, 895, 828)), 190), "noel-revelation-sapin-3.png")
save(cut(sheet.crop((885, 500, 1065, 828)), 150), "noel-revelation-sapin-4.png")
save(cut(sheet.crop((1065, 350, 1370, 828)), 220), "noel-revelation-sapin-5.png")
print("OK")
