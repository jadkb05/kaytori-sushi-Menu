"""
Versions WebP allégées des images hors /media/ : affiches des box (/formules), plats et photos de l'accueil,
bannière de /menu. Les fichiers d'origine ne sont jamais modifiés, ni agrandis.

  python3 scripts/generate-page-images.py     # nécessite Pillow

À relancer après le remplacement d'une de ces images.
"""
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
QUALITY = 82

# Même liste de largeurs que FORMULE_IMAGE_WIDTHS (src/menu/FormulesGrid.tsx).
POSTER_WIDTHS = (224, 288, 360, 540, 750, 960)


def write(src: Path, out: Path, width: int):
    with Image.open(src) as im:
        im = im.convert("RGB")
        if width > im.width:
            raise SystemExit(f"{src.name} : {width} px demandés, {im.width} px disponibles")
        im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(out, "WEBP", quality=QUALITY, method=6)
    print(f"{out.relative_to(PUBLIC)} : {out.stat().st_size // 1024} Ko")


def main():
    for src in sorted((PUBLIC / "formules").glob("*-box.jpeg")):
        for w in POSTER_WIDTHS:
            write(src, src.with_name(f"{src.stem}-{w}.webp"), w)
    for src in sorted((PUBLIC / "accueil/plats").glob("*.jpg")):
        with Image.open(src) as im:
            native = im.width
        # 480 et 880 px existent déjà (fournies avec la page d'accueil).
        for w in (w for w in (360, 660, 1080) if w < native):
            write(src, src.with_name(f"{src.stem}-{w}.webp"), w)
    accueil, banner = PUBLIC / "accueil", PUBLIC / "banner"
    write(accueil / "hero-mobile-salle.jpg", accueil / "hero-mobile-salle-750.webp", 750)
    write(accueil / "salle-fresque.webp", accueil / "salle-fresque-320.webp", 320)
    for w in (640, 828):
        write(banner / "menu-sushis.jpg", banner / f"menu-sushis-{w}.webp", w)


if __name__ == "__main__":
    main()
