"""
Logo de la fiche contact de /carte, depuis le logo officiel. Décor et plateau : scripts/generate-carte-decor.py.

  python3 scripts/generate-carte-images.py     # nécessite Pillow ; puis npm run carte:assets
"""
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
OUT = PUBLIC / "carte"

def main():
    OUT.mkdir(exist_ok=True)
    # Photo du contact : logo officiel sur fond ivoire (le JPEG n'a pas de transparence).
    with Image.open(PUBLIC / "kaytori-logo-2026.webp") as logo:
        logo = logo.convert("RGBA")
        tile = Image.new("RGB", logo.size, "#FCF9F2")
        tile.paste(logo, mask=logo)
        tile.save(OUT / "contact-logo.jpg", "JPEG", quality=82, optimize=True)


if __name__ == "__main__":
    main()
