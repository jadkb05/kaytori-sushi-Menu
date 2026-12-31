"""
Tracés vectoriels de /carte (src/carte/carteArt.ts) : idéogramme du logo officiel, « KAYTÔRI » en capitales Cinzel, ensō.

  python3 scripts/generate-carte-art.py Cinzel[wght].ttf     # fonttools, Pillow, numpy, opencv-python-headless

Cinzel (licence OFL, github.com/google/fonts) ne sert qu'ici : aucun fichier de police de plus sur le téléphone.
"""
import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent


def num(v):
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def glyph(size):
    """Idéogramme blanc du logo (public/kaytori-logo-2026.webp), centré sur 0, `size` de haut."""
    im = np.asarray(Image.open(ROOT / "public/kaytori-logo-2026.webp").convert("RGBA")).astype("float32")
    white = im[..., 0] * (im[..., 3] / 255)
    k = 6
    big = cv2.GaussianBlur(cv2.resize(white, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC), (0, 0), 3)
    contours, _ = cv2.findContours((big > 128).astype("uint8"), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    contours = [c for c in contours if cv2.contourArea(c) > 400]
    points = np.vstack(contours)[:, 0]
    (x0, y0), (x1, y1) = points.min(0), points.max(0)
    scale = size / (y1 - y0)
    path = ""
    for c in contours:
        c = cv2.approxPolyDP(c, 2.2, True)[:, 0]
        path += "M" + "L".join(f"{num((x - (x0 + x1) / 2) * scale)} {num((y - (y0 + y1) / 2) * scale)}" for x, y in c) + "z"
    return path


def word(font_path):
    """Une lettre par tracé, ligne de base y = 0, capitales de 42,6 ; positions relevées sur la maquette (largeur 270)."""
    font = instantiateVariableFont(TTFont(font_path), {"wght": 590})
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    k = 42.6 / font["OS/2"].sCapHeight
    # Bord gauche et bord droit de chaque lettre sur la maquette.
    spots = {"K": (0, 45.5), "A": (45.5, 90.5), "Y": (83, 125), "T": (125, 163), "Ô": (162.5, 212), "R": (215, 257), "I": (256.5, 270)}
    out = []
    for char, (left, right) in spots.items():
        box = glyphs[cmap[ord(char)]]
        from fontTools.pens.boundsPen import BoundsPen
        b = BoundsPen(glyphs)
        box.draw(b)
        sx = (right - left) / (b.bounds[2] - b.bounds[0])
        pen = SVGPathPen(glyphs, ntos=num)
        box.draw(TransformPen(pen, (sx, 0, 0, -k, left - b.bounds[0] * sx, 0)))
        out.append(pen.getCommands())
        print(char, f"largeur × {sx / k:.2f}")
    return out


def enso():
    """Arc au pinceau de rayon 52, ouvert en bas : attaque effilée à gauche, plein sur l'épaule, fin sèche à droite."""
    rng = np.random.default_rng(11)
    start, sweep, n = 138, 238, 64
    at = lambda deg, r: f"{num(r * math.cos(math.radians(deg)))} {num(r * math.sin(math.radians(deg)))}"
    outer, inner = [], []
    for i in range(n + 1):
        t = i / n
        width = 8.6 * min(1, (t / 0.3) ** 0.8) * (1 - max(0, (t - 0.42) / 0.58) ** 0.9) + 0.25 + 0.22 * rng.normal() * (0 < i < n)
        r = 51.5 - 1.6 * t
        outer.append(at(start + sweep * t, r + width * 0.45))
        inner.insert(0, at(start + sweep * t, r - width * 0.55))
    hairs = []
    for r, a, b, w in ((53.4, 0.0, 0.2, 0.8), (50.2, 0.02, 0.24, 0.7), (47.8, 0.05, 0.3, 0.55), (54.4, 0.5, 0.93, 0.7), (52.6, 0.62, 1.03, 1.0), (47.4, 0.52, 0.86, 0.9), (45.6, 0.56, 0.78, 0.6), (49.2, 0.7, 0.97, 0.7)):
        d = f"M{at(start + sweep * a, r)}A{num(r)} {num(r)} 0 {int((b - a) * sweep > 180)} 1 {at(start + sweep * b, r - 0.8)}"
        hairs.append({"d": d, "width": w})
    return {"start": start, "body": "M" + "L".join(outer + inner) + "z", "hairs": hairs}


art = f"""/** Généré par scripts/generate-carte-art.py : ne pas modifier à la main. */
/** Idéogramme du logo officiel, 66 de haut, centré sur (0, 0). */
export const GLYPH = {json.dumps(glyph(66))};
/** « KAYTÔRI », une lettre par tracé ; largeur 270, ligne de base y = 0. */
export const NAME = {json.dumps(word(sys.argv[1]), indent=1)};
/** Ensō de rayon 52, centré sur (0, 0). */
export const ENSO = {json.dumps(enso(), indent=1)};
"""
(ROOT / "src/carte/carteArt.ts").write_text(art)
print(f"carteArt.ts : {len(art) / 1024:.1f} Ko")
