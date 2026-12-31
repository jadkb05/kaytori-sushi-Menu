"""
Décor de /carte (M07) : sakura, bambous, lanterne et plateau, détourés en WebP transparents.

  python3 scripts/generate-carte-decor.py FOND.png     # Pillow, numpy, opencv-python-headless

FOND.png : fond « Emerald Zen Sakura with Gold Accents » (1536 × 1024) fourni pour le projet, sans texte ni logo.
Plateau : photo Kaytôri public/banner/menu-sushis.jpg, détourée de son arrière-plan. Lanterne : dessinée ici.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
OUT = PUBLIC / "carte"


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, rgb, alpha, width, quality=80):
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 1) * 255]).astype("uint8"), "RGBA")
    # Réduction en alpha prémultiplié : aucun liseré sur les bords.
    a = np.asarray(im).astype("float32")
    a[..., :3] *= a[..., 3:] / 255
    h = round(im.height * width / im.width)
    r = cv2.resize(a, (width, h), interpolation=cv2.INTER_AREA if width < im.width else cv2.INTER_CUBIC)
    r[..., :3] = np.where(r[..., 3:] > 0.5, r[..., :3] * 255 / np.maximum(r[..., 3:], 0.5), 0)
    out = OUT / f"{name}.webp"
    Image.fromarray(np.clip(r, 0, 255).astype("uint8"), "RGBA").save(out, "WEBP", quality=quality, alpha_quality=85, method=6)
    print(f"{out.name} : {width} × {h}, {out.stat().st_size / 1024:.0f} Ko")


def matte(src, box, lo, hi, polygon=None):
    """Détourage par le rouge : presque nul dans le fond émeraude, présent dans les fleurs, le bois et les feuilles éclairées."""
    x0, y0, x1, y1 = box
    c = src[y0:y1, x0:x1].astype("float32")
    a = smooth(c[..., 0], lo, hi)
    if polygon:
        m = np.zeros(a.shape, "uint8")
        cv2.fillPoly(m, [np.array(polygon) - [x0, y0]], 255)
        a *= cv2.GaussianBlur(m, (0, 0), 3) / 255
    bg = np.array([2, 32, 22], "float32")
    rgb = (c - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 0.15)
    return rgb, a


def leaves(size, origin, base, tips, twig=None):
    """Masque d'un bouquet de feuilles : un fuseau par feuille (pointe, demi-largeur), sans les cannes ni les feuilles voisines."""
    m = np.zeros((size[1], size[0]), "uint8")
    for tx, ty, half in tips:
        a, b = np.array(base, "float32"), np.array([tx, ty], "float32")
        d = b - a
        n = np.array([-d[1], d[0]]) / np.hypot(*d)
        t = np.linspace(-0.06, 1.05, 24)[:, None]
        r = half * np.clip(np.sin(np.pi * np.clip(t * 0.86 + 0.1, 0, 1)) + 0.12, 0.2, 1)
        bend = a + d * t
        cv2.fillPoly(m, [np.round(np.vstack([bend + n * r, (bend - n * r)[::-1]]) - origin).astype("int32")], 255)
    if twig:
        cv2.polylines(m, [np.array(twig) - origin], False, 255, 7)
    return cv2.GaussianBlur(m, (0, 0), 1.2) / 255


def lantern(k=8):
    """Lanterne chōchin en papier, 72 × 176 : corps, cerclage de bambou, coiffes de bois, cordon et pompon."""
    W, H = 80 * k, 250 * k
    y, x = np.mgrid[0:H, 0:W].astype("float32") / k
    x -= 40
    rgb, a = np.zeros((H, W, 3), "float32"), np.zeros((H, W), "float32")

    def over(color, alpha):
        nonlocal rgb, a
        alpha = np.clip(alpha, 0, 1)
        rgb = rgb * (1 - alpha[..., None]) + color * alpha[..., None]
        a = a + alpha - a * alpha

    def mix(stops, t):
        xs = [s[0] for s in stops]
        return np.dstack([np.interp(t, xs, [s[1][i] for s in stops]) for i in range(3)])

    rng = np.random.default_rng(3)
    grain = cv2.GaussianBlur(rng.normal(size=(H, W)).astype("float32"), (0, 0), sigmaX=2.2 * k, sigmaY=0.35 * k)
    grain /= grain.std()
    edge = 1.0 / k
    # Cordon et pompon.
    cord = smooth(-np.abs(x + 0.25 * np.sin(y / 9)), -0.95, -0.55) * (y < 50)
    over(np.array([58, 30, 14]) + 26 * np.sin(y * 2.6 + x * 3)[..., None], cord)
    low = smooth(-np.abs(x), -0.75, -0.4) * (y > 172) * (y < 196)
    over(np.array([74, 38, 18]), low)
    spread = 2.6 + 1.5 * smooth(y, 198, 236)
    tassel = smooth(spread - np.abs(x), 0, 0.5) * smooth(y, 195, 197) * smooth(-y - 1.6 * np.sin(x * 5), -243, -239)
    over(np.array([70, 32, 17]) * (0.72 + 0.3 * np.sin(x * 7) + 0.25 * (1 - np.abs(x) / 4))[..., None], tassel)
    over(np.array([150, 88, 36]) * (1 - 0.1 * np.abs(x))[..., None], smooth(3 - np.hypot(x, (y - 196) / 1.1), 0, 0.5))

    # Corps : flancs droits, épaules rondes.
    top, bottom, half = 60.0, 164.0, 36.0
    t = (y - (top + bottom) / 2) / ((bottom - top) / 2)
    w = half * np.clip(1 - np.abs(np.clip(t * 0.965, -1, 1)) ** 3.6, 0, 1) ** 0.5
    inside = smooth(w - np.abs(x), -edge * 0.5, edge) * (np.abs(t) < 1)
    u = np.clip(x / np.maximum(w, 1), -1, 1)
    phi = np.arcsin(u)
    core = np.exp(-((x / 25) ** 2 + ((y - 117) / 36) ** 2))
    light = 0.42 + 0.78 * core - 0.20 * np.abs(u) ** 5 - 0.16 * smooth(np.abs(t), 0.62, 1) + 0.012 * grain
    ribs = 12
    ry = (y - top - 2.2 * np.cos(phi) * t) / (bottom - top) * ribs
    f = np.abs(ry - np.round(ry)) * (bottom - top) / ribs
    # Chaque pli du papier attrape la lumière au-dessus de son cercle.
    light += 0.045 * np.cos((ry % 1) * 2 * np.pi - 0.8)
    paper = mix([(0, (120, 52, 10)), (0.2, (196, 104, 24)), (0.42, (244, 164, 44)), (0.62, (255, 206, 88)), (0.86, (255, 238, 150)), (1.12, (255, 252, 222))], light)
    over(paper, inside)
    hoop = smooth(-f, -0.85, -0.3) * (0.34 + 0.3 * np.abs(u) ** 3)
    over(np.array([176, 92, 22]), hoop * inside)
    for angle in (-1.32, -0.5, 0.3, 1.12):
        d = np.abs(phi - angle) * np.cos(angle) * w
        over(np.array([112, 48, 12]), smooth(-d, -1.05, -0.5) * inside * 0.86)
    # Coiffes : cylindres de bois sombre, arête éclairée par la lanterne.
    for cy, lit in ((54.5, 1), (168.5, -1)):
        hw, hh = 19.5, 6.6
        curve = 1.5 * np.sqrt(np.clip(1 - (x / hw) ** 2, 0, 1))
        d = np.minimum(hw - np.abs(x), hh - np.abs(y - cy - curve + 0.8))
        shade = 0.55 + 0.5 * np.cos(np.clip((x + 5) / hw, -1.5, 1.5)) + 0.05 * np.sin(x * 2.3)
        glow = smooth(lit * (y - cy), 1, 7.5)
        over(np.array([66, 34, 18]) * shade[..., None] + np.array([70, 34, 8]) * glow[..., None], smooth(d, -0.2, 0.5))
        rim = smooth(-np.abs(np.abs(y - cy - curve + 0.8) - hh + 0.7), -0.7, -0.2) * (np.abs(x) < hw - 0.4)
        over(np.array([140, 84, 42]), rim * 0.5)
    return rgb, a


def platter():
    """Plateau : rouleaux et ardoise conservés, salle et table effacées (GrabCut guidé par un contour)."""
    im = cv2.imread(str(PUBLIC / "banner/menu-sushis.jpg"))
    H, W = im.shape[:2]
    rolls = np.array([
        (62, 560), (66, 480), (92, 335), (98, 285), (150, 210), (180, 170), (222, 100), (243, 48), (270, 28), (318, 42), (352, 34), (358, 48),
        (330, 92), (372, 94), (402, 128), (420, 150), (398, 180), (416, 180), (445, 222), (462, 206), (505, 178), (516, 122), (558, 100), (566, 68), (610, 60), (650, 84), (678, 104),
        (655, 122), (664, 152), (690, 164), (682, 200), (714, 160), (740, 118), (738, 76), (775, 78), (830, 94), (865, 112), (858, 148), (838, 160), (864, 186), (868, 146), (902, 146),
        (904, 112), (950, 94), (1014, 112), (1010, 140), (1000, 150), (1026, 192), (1050, 172), (1076, 148), (1078, 132), (1122, 118), (1172, 132), (1168, 158), (1160, 172), (1176, 152), (1204, 152), (1240, 160), (1280, 182),
        (1280, 470), (60, 580)], "int32")
    slate = np.array([(0, 470), (70, 455), (500, 452), (900, 440), (1280, 432), (1280, 604), (1060, 645), (0, 645)], "int32")
    shape = np.zeros((H, W), "uint8")
    cv2.fillPoly(shape, [rolls], 255)
    near = cv2.dilate(shape, np.ones((15, 15), "uint8"))
    core = cv2.erode(shape, np.ones((41, 41), "uint8"))
    mask = np.full((H, W), cv2.GC_BGD, "uint8")
    mask[near > 0] = cv2.GC_PR_BGD
    mask[shape > 0] = cv2.GC_PR_FGD
    mask[core > 0] = cv2.GC_FGD
    mask[430:, :][near[430:, :] > 0] = cv2.GC_FGD
    cv2.grabCut(im, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    fg = ((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype("uint8")
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
    fg = np.isin(lab, [i for i in range(1, n) if stats[i, 4] > 500]).astype("uint8")
    holes, lab, stats, _ = cv2.connectedComponentsWithStats(1 - fg)
    for i in range(1, holes):
        if stats[i, 4] < 400:
            fg[lab == i] = 1
    a = cv2.GaussianBlur(cv2.erode(fg, np.ones((3, 3), "uint8")).astype("float32"), (0, 0), 1.3)
    s = np.zeros((H, W), "uint8")
    cv2.fillPoly(s, [slate], 255)
    a = np.maximum(a, cv2.GaussianBlur(s, (0, 0), 2.2) / 255)
    return cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype("float32"), a


def garnish():
    """Wasabi et gingembre de l'affiche Ikura Box (photo Kaytôri)."""
    im = cv2.imread(str(PUBLIC / "new-year-box/ikura-box.jpeg"))[540:672, 880:1096]
    shape = np.zeros(im.shape[:2], "uint8")
    # Boule de wasabi, puis gingembre seul, sans son rouleau de concombre.
    cv2.ellipse(shape, (50, 57), (42, 44), 0, 0, 360, 255, -1)
    cv2.fillPoly(shape, [np.array([(81, 60), (89, 44), (110, 28), (130, 17), (140, 9), (157, 19), (188, 40), (203, 67), (200, 95), (184, 110), (166, 119), (140, 120), (116, 110), (97, 96), (84, 76)])], 255)
    mask = np.where(cv2.dilate(shape, np.ones((9, 9), "uint8")) > 0, cv2.GC_PR_BGD, cv2.GC_BGD).astype("uint8")
    mask[shape > 0] = cv2.GC_PR_FGD
    mask[cv2.erode(shape, np.ones((15, 15), "uint8")) > 0] = cv2.GC_FGD
    cv2.grabCut(im, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    a = (((mask == 1) | (mask == 3)) & (shape > 0)).astype("float32")
    a = cv2.GaussianBlur(cv2.erode(a, np.ones((2, 2), "uint8")), (0, 0), 0.8)
    return cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype("float32"), a


def main():
    src = np.asarray(Image.open(sys.argv[1]).convert("RGB"))
    # Rameau du bas et fleurs du coin : le rameau du haut, qui file vers la gauche, est laissé de côté.
    branch = [(1232, 0), (1240, 18), (1288, 18), (1285, 30), (1268, 42), (1268, 66), (1292, 66), (1284, 86), (1258, 100), (1258, 150), (1244, 165), (1244, 220), (1536, 220), (1536, 0)]
    save("sakura", *matte(src, (1244, 0, 1536, 220), 36, 84, branch), 400, 74)
    for name, box, base, tips, twig in (
        ("bambou", (0, 70, 316, 296), (151, 124), [(8, 222, 15), (36, 256, 19), (155, 290, 16), (268, 270, 19), (312, 154, 13), (196, 84, 11), (18, 116, 7)], None),
        ("bambou-2", (60, 268, 426, 484), (226, 316), [(307, 480, 17), (406, 426, 18), (424, 335, 14), (334, 281, 11), (195, 428, 16), (158, 380, 11), (128, 352, 14)], [(62, 396), (120, 356), (180, 322), (226, 316)]),
    ):
        rgb, a = matte(src, box, 5, 30)
        a = a * leaves((box[2] - box[0], box[3] - box[1]), box[:2], base, tips, twig)
        # Vert plus sombre et plus sourd que l'original, comme sur la maquette.
        save(name, (rgb * 0.8 + rgb.mean(axis=2, keepdims=True) * 0.2) * [0.98, 1.0, 0.86], a, box[2] - box[0], 80)
    save("lanterne", *lantern(), 216, 86)
    rgb, a = platter()
    side, sa = garnish()
    k, x, y = 1.2, 940, 414
    size = (round(side.shape[1] * k), round(side.shape[0] * k))
    side, sa = cv2.resize(side, size, interpolation=cv2.INTER_CUBIC), cv2.resize(sa, size, interpolation=cv2.INTER_LINEAR)
    # Ombre portée au sol, puis l'accompagnement, réchauffé à la lumière de la photo.
    ground = np.zeros(a.shape, "float32")
    cv2.ellipse(ground, (x + 58, y + 114), (56, 12), 0, 0, 360, 0.8, -1)
    cv2.ellipse(ground, (x + 172, y + 138), (82, 14), -4, 0, 360, 0.85, -1)
    rgb *= 1 - cv2.GaussianBlur(ground, (0, 0), 8)[..., None]
    zone = (slice(y, y + size[1]), slice(x, x + size[0]))
    rgb[zone] = rgb[zone] * (1 - sa[..., None]) + side * [0.97, 0.9, 0.8] * sa[..., None]
    a[zone] = np.maximum(a[zone], sa)
    for w in (480, 800, 1180):
        save(f"plateau-{w}", rgb, a, w, 76)


if __name__ == "__main__":
    main()
