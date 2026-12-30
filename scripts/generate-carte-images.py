"""
Photos WebP de /carte et logo de la fiche contact, depuis les originaux du dépôt (jamais modifiés ni agrandis).

  python3 scripts/generate-carte-images.py     # nécessite Pillow ; puis npm run carte:assets
"""
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
OUT = PUBLIC / "carte"

# nom : (original, cadrage gauche-haut-droite-bas en pixels, largeurs, qualité)
CROPS = {
    "hero": ("accueil/hero-sushi.png", (140, 0, 1604, 941), (480, 800, 1040, 1290), 78),
    "lieu": ("accueil/salle-kaytori.jpg", (60, 0, 844, 490), (260, 400, 640), 76),
    # Sushis seuls : ni prix ni texte de l'affiche.
    "box": ("formules/kyoto-box.jpeg", (190, 500, 800, 1008), (112, 224, 336), 80),
}


def main():
    OUT.mkdir(exist_ok=True)
    for name, (src, box, widths, quality) in CROPS.items():
        with Image.open(PUBLIC / src) as im:
            crop = im.convert("RGB").crop(box)
        for w in widths:
            assert w <= crop.width, f"{name} : {w} px demandés, {crop.width} disponibles"
            out = OUT / f"{name}-{w}.webp"
            crop.resize((w, round(crop.height * w / crop.width)), Image.LANCZOS).save(out, "WEBP", quality=quality, method=6)
            print(f"{out.relative_to(PUBLIC)} : {out.stat().st_size // 1024} Ko")
    # Photo du contact : logo officiel sur fond ivoire (le JPEG n'a pas de transparence).
    with Image.open(PUBLIC / "kaytori-logo-2026.webp") as logo:
        logo = logo.convert("RGBA")
        tile = Image.new("RGB", logo.size, "#FCF9F2")
        tile.paste(logo, mask=logo)
        tile.save(OUT / "contact-logo.jpg", "JPEG", quality=82, optimize=True)


if __name__ == "__main__":
    main()
