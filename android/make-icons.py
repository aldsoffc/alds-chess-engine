#!/usr/bin/env python3
"""Generate launcher icons (legacy + adaptive) from a single square logo image.

Usage: python3 android/make-icons.py [path/to/logo.png]
Default source: branding/alds-chess-engine.png
"""
import os
import sys
from PIL import Image, ImageDraw

ANDROID_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(ANDROID_DIR)
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'branding', 'alds-chess-engine.png')
RES = os.path.join(ANDROID_DIR, 'res')

DENSITIES = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}

src = Image.open(SRC).convert('RGB')
if src.size[0] != src.size[1]:
    side = min(src.size)
    left = (src.size[0] - side) // 2
    top = (src.size[1] - side) // 2
    src = src.crop((left, top, left + side, top + side))

for name, scale in DENSITIES.items():
    d = os.path.join(RES, 'mipmap-' + name)
    os.makedirs(d, exist_ok=True)

    # Legacy icon: full poster, rounded corners, 48dp base.
    size = int(round(48 * scale))
    img = src.resize((size, size), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', (size, size), 0)
    radius = int(round(size * 0.22))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    legacy = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    legacy.paste(img, (0, 0), mask)
    legacy.save(os.path.join(d, 'ic_launcher.png'))

    # Adaptive foreground: 108dp layer, poster occupies central 72dp (visible area).
    layer = int(round(108 * scale))
    fg_size = int(round(72 * scale))
    fg = src.resize((fg_size, fg_size), Image.LANCZOS).convert('RGBA')
    canvas = Image.new('RGBA', (layer, layer), (0, 0, 0, 0))
    off = (layer - fg_size) // 2
    canvas.paste(fg, (off, off))
    canvas.save(os.path.join(d, 'ic_launcher_foreground.png'))

print('Icons generated from', SRC)
