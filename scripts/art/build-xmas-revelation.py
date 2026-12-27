"""Découpe le fond de révélation XMAS fourni par l'éleveur en éléments animables :
fond ciel lumineux central, guirlande du haut, quatre sapins et bande de neige au
premier plan. Le ciel est retiré par diffusion depuis les bords (les ampoules, le
fil vert, les sapins et la neige restent opaques). Sorties dans public/decor/."""
from collections import deque
from PIL import Image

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
            if sky_like(nr, ng, nb) and max(abs(nr - r), abs(ng - g), abs(nb - b)) <= 26:
                seen[i] = 1
                q.append((nx, ny))
    out = bytearray(w * h * 4)
    for i in range(w * h):
        o = i * 3
        r, g, b = data[o], data[o + 1], data[o + 2]
        lum = (r * 3 + g * 6 + b) // 10
        # Fond retiré, plus les restes de ciel profond coincés entre les éléments.
        alpha = 0 if (seen[i] or (lum < 34 and b >= g - 18)) else 255
        out[i * 4:i * 4 + 4] = bytes((r, g, b, alpha))
    return Image.frombytes("RGBA", (w, h), bytes(out))


def save(img, name, target_w=None):
    if target_w:
        img = img.resize((target_w, round(img.height * target_w / img.width)), Image.NEAREST)
    path = f"{OUT}/{name}"
    img.save(path, optimize=True)
    print(path, img.size)


# Fond : le centre lumineux sans sapins ni guirlande, étiré en 16:9 du low-canvas.
save(im.crop((360, 185, 1312, H)).resize((720, 405), Image.LANCZOS), "noel-revelation-fond.png")
# Guirlande du haut.
save(cut_alpha(im.crop((0, 0, W, 178))), "noel-revelation-guirlande.png", 720)
# Quatre sapins détourés (positions du dessin source).
save(cut_alpha(im.crop((0, 330, 238, 828))), "noel-revelation-sapin-gauche-grand.png", 120)
save(cut_alpha(im.crop((220, 490, 358, 828))), "noel-revelation-sapin-gauche-petit.png", 96)
save(cut_alpha(im.crop((1314, 490, 1452, 828))), "noel-revelation-sapin-droite-petit.png", 96)
save(cut_alpha(im.crop((1434, 330, W, 828))), "noel-revelation-sapin-droite-grand.png", 120)
# Bande de neige au premier plan : opaque sous la ligne de surface.
snow = cut_alpha(im.crop((0, 800, W, H)))
px = snow.load()
sw, sh = snow.size
for y in range(sh):
    for x in range(sw):
        r, g, b, a = px[x, y]
        if a and (r * 3 + g * 6 + b) // 10 < 115:
            px[x, y] = (r, g, b, 0)
save(snow, "noel-revelation-neige.png", 720)
print("OK")
