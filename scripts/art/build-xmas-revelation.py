"""Découpe le fond de révélation XMAS fourni par l'éleveur en éléments animables :
fond ciel lumineux central, guirlande du haut, quatre sapins et bande de neige au
premier plan. Le ciel est retiré par diffusion depuis les bords, à la résolution
finale et en douceur (les contours sombres et les fils fins restent intacts, puis
le masque opaque est dilaté d'un pixel pour refermer les accrocs).
Sorties dans public/decor/."""
from collections import deque
from PIL import Image, ImageFilter

SRC = "scripts/art/noel-revelation-source.png"
OUT = "public/decor"
im = Image.open(SRC).convert("RGB")
W, H = im.size


def sky_like(r, g, b):
    lum = (r * 3 + g * 6 + b) // 10
    return lum < 88 and b >= g - 18 and g >= r - 12


def cut_alpha(crop):
    """Rend transparent le ciel relié aux bords du recadrage."""
    w, h = crop.size
    data = crop.tobytes()
    seen = bytearray(w * h)
    q = deque()

    def idx(x, y):
        return y * w + x

    def try_push(x, y):
        i = idx(x, y)
        if seen[i]:
            return
        o = i * 3
        if sky_like(data[o], data[o + 1], data[o + 2]):
            seen[i] = 1
            q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)
    while q:
        x, y = q.popleft()
        o = idx(x, y) * 3
        r, g, b = data[o], data[o + 1], data[o + 2]
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if not (0 <= nx < w and 0 <= ny < h):
                continue
            i = idx(nx, ny)
            if seen[i]:
                continue
            no = i * 3
            nr, ng, nb = data[no], data[no + 1], data[no + 2]
            if sky_like(nr, ng, nb) and max(abs(nr - r), abs(ng - g), abs(nb - b)) <= 34:
                seen[i] = 1
                q.append((nx, ny))
    out = bytearray(w * h * 4)
    for i in range(w * h):
        o = i * 3
        r, g, b = data[o], data[o + 1], data[o + 2]
        lum = (r * 3 + g * 6 + b) // 10
        deep_sky = lum < 40 and b >= g + 10
        out[i * 4:i * 4 + 4] = bytes((r, g, b, 0 if (seen[i] or deep_sky) else 255))
    img = Image.frombytes("RGBA", (w, h), bytes(out))
    # Dilatation d'un pixel du masque opaque : referme les fils et contours fins
    # que la diffusion aurait pu entamer (aucun trou, bords non déchirés).
    img.putalpha(img.getchannel("A").filter(ImageFilter.MaxFilter(3)))
    return img


def save(img, name):
    path = f"{OUT}/{name}"
    img.save(path, optimize=True)
    print(path, img.size)


def save_cut(crop, name, target_w):
    """Réduit d'abord le recadrage opaque (LANCZOS : les fils fins survivent),
    puis retire le ciel à cette résolution."""
    resized = crop.resize((target_w, round(crop.height * target_w / crop.width)), Image.LANCZOS)
    save(cut_alpha(resized), name)


# Fond : le centre lumineux sans sapins ni guirlande, étiré en 16:9 du low-canvas.
save(im.crop((360, 185, 1312, H)).resize((720, 405), Image.LANCZOS), "noel-revelation-fond.png")
# Guirlande du haut.
save_cut(im.crop((0, 0, W, 178)), "noel-revelation-guirlande.png", 1100)
# Quatre sapins détourés (positions du dessin source).
save_cut(im.crop((0, 330, 238, 828)), "noel-revelation-sapin-gauche-grand.png", 180)
save_cut(im.crop((220, 490, 358, 828)), "noel-revelation-sapin-gauche-petit.png", 144)
save_cut(im.crop((1314, 490, 1452, 828)), "noel-revelation-sapin-droite-petit.png", 144)
save_cut(im.crop((1434, 330, W, 828)), "noel-revelation-sapin-droite-grand.png", 180)
# Bande de neige au premier plan : seule la neige reste opaque (troncs retirés).
snow = cut_alpha(im.crop((0, 800, W, H)).resize((720, round(141 * 720 / W)), Image.LANCZOS))
px = snow.load()
sw, sh = snow.size
for y in range(sh):
    for x in range(sw):
        r, g, b, a = px[x, y]
        if a and (r * 3 + g * 6 + b) // 10 < 115:
            px[x, y] = (r, g, b, 0)
save(snow, "noel-revelation-neige.png")
print("OK")
