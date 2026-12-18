"""Fase 12: make the fjord app icons from the snow logo (owner_v1/logo-sneeuw.png).

Run once: py -3.13 pwa_v1/make_icons.py  (needs Pillow). Output: pwa_v1/icons/*.png.
Fjord square, a darker 'piste' slope at the bottom (like the app header), logo centred
inside the maskable safe zone (80% circle), so one design works for 'any' and 'maskable'.
"""
import pathlib
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
LOGO = HERE.parent / 'owner_v1' / 'logo-sneeuw.png'
FJORD, DIEP, NEVEL = (0x30, 0x56, 0x6A, 255), (0x23, 0x41, 0x4F, 255), (0xC9, 0xDA, 0xE1, 255)


def icon(size, logo_share):
    big = size * 4  # draw large, then downsample for smooth edges
    img = Image.new('RGBA', (big, big), FJORD)
    d = ImageDraw.Draw(img)
    d.polygon([(0, big * 0.80), (big, big * 0.66), (big, big), (0, big)], fill=DIEP)
    d.polygon([(0, big * 0.80), (big, big * 0.66), (big, big * 0.685), (0, big * 0.825)], fill=NEVEL)
    logo = Image.open(LOGO).convert('RGBA')
    w = int(big * logo_share)
    h = round(logo.height * w / logo.width)
    logo = logo.resize((w, h), Image.LANCZOS)
    img.alpha_composite(logo, ((big - w) // 2, int(big * 0.42 - h / 2)))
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
