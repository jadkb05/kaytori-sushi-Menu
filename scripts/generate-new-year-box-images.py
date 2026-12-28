"""
Images de /new-year-box, à partir des affiches du restaurant (public/new-year-box/*-box.jpeg, jamais modifiées) :
versions WebP allégées de chaque affiche entière et des deux bannières (banniere-*.png).

  python3 scripts/generate-new-year-box-images.py     # nécessite Pillow

À relancer après l'ajout ou le remplacement d'une affiche.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

FOLDER = Path(__file__).resolve().parent.parent / "public/new-year-box"
QUALITY = 82

# Même liste de largeurs que FORMULE_IMAGE_WIDTHS (src/menu/FormulesGrid.tsx).
POSTER_WIDTHS = (224, 288, 360, 540, 750, 960)

# Bannières fournies par le client (téléphone ; tablette et ordinateur) : images entières, seulement redimensionnées.
BANNER_WIDTHS = {"banniere-rubans": (640, 828, 1290), "banniere-large": (1280, 1600, 2172)}


def write_poster(src: Path):
    with Image.open(src) as im:
        im = im.convert("RGB")
    for w in POSTER_WIDTHS:
        if w > im.width:
            raise SystemExit(f"{src.name} : {w} px demandés, {im.width} px disponibles")
        out = src.with_name(f"{src.stem}-{w}.webp")
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(out, "WEBP", quality=QUALITY, method=6)


def write_banner(name: str):
    with Image.open(FOLDER / f"{name}.png") as im:
        im = im.convert("RGB")
    for w in BANNER_WIDTHS[name]:
        out = FOLDER / f"{name}-{w}.webp"
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(out, "WEBP", quality=QUALITY, method=6)
        print(out.name, f"{out.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    with ProcessPoolExecutor(max_workers=4) as pool:
        list(pool.map(write_banner, BANNER_WIDTHS))
        list(pool.map(write_poster, sorted(FOLDER.glob("*-box.jpeg"))))
