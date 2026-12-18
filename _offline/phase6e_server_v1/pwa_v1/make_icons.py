"""Fase 12: make the app icons from the snow logo (owner_v1/logo-sneeuw.png).

Run once: py -3.13 pwa_v1/make_icons.py  (needs Pillow). Output: pwa_v1/icons/*.png.
Youri's choice (2026-12-18, option C): snow field with the logo in fjord blue, and the website's
'piste' at the bottom: a fjord-mist stripe above a fjord slope, rising to the right. The logo sits
inside the maskable safe zone (80% circle), so one design works for 'any' and 'maskable'.
"""
import pathlib
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
LOGO = HERE.parent / 'owner_v1' / 'logo-sneeuw.png'
FJORD, NEVEL, SNEEUW = (0x30, 0x56, 0x6A, 255), (0xC9, 0xDA, 0xE1, 255), (0xF7, 0xF8, 0xF6, 255)


def fjord_logo():
    """The white snow logo, recoloured to fjord blue (alpha kept)."""
    logo = Image.open(LOGO).convert('RGBA')
    tint = Image.new('RGBA', logo.size, FJORD)
    tint.putalpha(logo.getchannel('A'))
    return tint


def icon(size, logo_share):
    big = size * 4  # draw large, then downsample for smooth edges
    img = Image.new('RGBA', (big, big), SNEEUW)
    d = ImageDraw.Draw(img)
    d.polygon([(0, big * 0.735), (big, big * 0.615), (big, big * 0.69), (0, big * 0.81)], fill=NEVEL)
    d.polygon([(0, big * 0.83), (big, big * 0.71), (big, big), (0, big)], fill=FJORD)
    logo = fjord_logo()
    w = int(big * logo_share)
    h = round(logo.height * w / logo.width)
    logo = logo.resize((w, h), Image.LANCZOS)
    img.alpha_composite(logo, ((big - w) // 2, int(big * 0.40 - h / 2)))
    return img.resize((size, size), Image.LANCZOS).convert('RGB')


def main():
    out = HERE / 'icons'
    out.mkdir(exist_ok=True)
    for size in (180, 192, 512):
        icon(size, 0.70).save(out / f'icon-{size}.png', optimize=True)
    icon(512, 0.60).save(out / 'icon-512-maskable.png', optimize=True)
    icon(32, 0.86).save(out / 'favicon-32.png', optimize=True)


if __name__ == '__main__':
    main()
