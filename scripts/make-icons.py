"""
Genera le icone di Letture in assets/images: una L stilizzata, con l'asta verticale che è
un libro in piedi e quella orizzontale che è lo scaffale, su terracotta.

    python scripts/make-icons.py      (serve Pillow: pip install pillow)
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'images')
BG = '#B4573A'          # terracotta (anche backgroundColor dell'icona adattiva in app.config.ts)
CREAM = '#F3EDE2'
GOLD = '#C9A45C'
WOOD = '#3A2A22'
WOOD_DARK = '#2A1E18'

# Geometria in percento del lato dell'icona intera; sta dentro l'area sicura dell'icona adattiva.
BOOK = (29, 20, 48, 68)      # x0, y0, x1, y1 del libro
SHELF = (26, 67, 76, 77)     # x0, y0, x1, y1 dello scaffale
BANDS = ((26, 28), (60, 62))  # fasce sul dorso
LABEL = (33.5, 37, 43.5, 50)  # etichetta sul dorso


def draw_l(size: int, mono: bool = False, inset: float = 0.0) -> Image.Image:
    """La L su fondo trasparente. inset riduce il disegno verso il centro (frazione del lato)."""
    k = 4  # disegna a 4x e riduce, per bordi morbidi
    S = size * k
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    scale = 1 - 2 * inset
    off = inset * 100

    def R(x0, y0, x1, y1):
        return [((off + v * scale) * S / 100) for v in (x0, y0, x1, y1)]

    u = S / 100 * scale
    white = (255, 255, 255, 255)
    clear = (0, 0, 0, 0)
    d.rounded_rectangle(R(*BOOK[:3], BOOK[3] + 1), radius=1.6 * u, fill=white if mono else CREAM)
    for y0, y1 in BANDS:
        d.rectangle(R(BOOK[0], y0, BOOK[2], y1), fill=clear if mono else BG)
    d.rounded_rectangle(R(*LABEL), radius=0.8 * u, fill=clear if mono else GOLD)
    d.rounded_rectangle(R(*SHELF), radius=1.0 * u, fill=white if mono else WOOD)
    if not mono:
        d.rectangle(R(SHELF[0], SHELF[3] - 2, SHELF[2], SHELF[3] - 0.6), fill=WOOD_DARK)
    return im.resize((size, size), Image.LANCZOS)


def on_background(size: int, radius: float | None = None) -> Image.Image:
    """Icona piena: terracotta (con angoli arrotondati se radius) e la L sopra."""
    k = 4
    bg = Image.new('RGBA', (size * k, size * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(bg)
    if radius is None:
        d.rectangle([0, 0, size * k, size * k], fill=BG)
    else:
        d.rounded_rectangle([0, 0, size * k - 1, size * k - 1], radius=radius * size * k, fill=BG)
    bg = bg.resize((size, size), Image.LANCZOS)
    bg.alpha_composite(draw_l(size))
    return bg


def main():
    on_background(1024).save(os.path.join(ROOT, 'icon.png'))
    draw_l(512).save(os.path.join(ROOT, 'android-icon-foreground.png'))
    draw_l(432, mono=True).save(os.path.join(ROOT, 'android-icon-monochrome.png'))
    # Splash: l'icona con gli angoli arrotondati, leggibile sia sul fondo chiaro sia su quello scuro.
    on_background(256, radius=0.22).save(os.path.join(ROOT, 'splash-icon.png'))
    print('icone aggiornate in', os.path.normpath(ROOT))


if __name__ == '__main__':
    main()
