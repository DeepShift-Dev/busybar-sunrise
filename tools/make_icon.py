#!/usr/bin/env python3
"""
Draws Sunrise's two menu icons: the sun rising over the sea, its rays above.

    python3 tools/make_icon.py [--sheet <file.png> --old-front <png> --old-back <png>]

Writes src/appmeta/icon_front_8x8.png and src/appmeta/icon_back_11x11.png. Needs Pillow. --sheet also writes an 8x
preview with the icons side by side (and the old ones, when given) on black, at 8x and at their real size.

Drawn to BUSY's icon rules. Front: the object itself on a clear background, filled, no outline; two materials (the
sun's gold, the sea's blue), each in three strongly different tones, lit from the top right (light on the top and
right edges, shadow on the bottom and left); the sun is 4 px wide, so a rounded square, and its rays are flat gold.
Back: the same picture in one grey, #888888, with no shading, using the whole 11x11, the diagonal rays drawn as a
staircase of 2 px a row. In both, the rays are straight lines at 90 and 45 degrees, 2 px long, 1 px clear of the
sun.
"""

import sys
from pathlib import Path

from PIL import Image

APP = Path(__file__).resolve().parent.parent
META = APP / "src/appmeta"

CLEAR = (0, 0, 0, 0)
# Three tones of each material: highlight, base, shadow.
FRONT_COLORS = {
    "H": (255, 246, 176, 255),  # sun: pale gold where the light falls
    "Y": (255, 192, 40, 255),   # sun: gold
    "S": (226, 104, 18, 255),   # sun: deep orange in its shade
    "w": (126, 206, 255, 255),  # sea: lit
    "b": (36, 128, 226, 255),   # sea: blue
    "d": (18, 62, 150, 255),    # sea: deep
}

FRONT = (
    "...YY...",
    "Y..YY..Y",
    ".Y....Y.",
    "...YH...",
    "..SYHH..",
    "..SSYH..",
    "bbbwwwww",
    "ddddbbbb",
)

GREY = 0x88
BACK = (
    ".....#.....",
    ".....#.....",
    "##...#...##",
    ".##.....##.",
    "....###....",
    "...#####...",
    "..#######..",
    "..#######..",
    "###########",
    "...........",
    "...#####...",
)


def front():
    im = Image.new("RGBA", (8, 8), CLEAR)
    for y, row in enumerate(FRONT):
        for x, mark in enumerate(row):
            if mark in FRONT_COLORS:
                im.putpixel((x, y), FRONT_COLORS[mark])
    return im


def back():
    im = Image.new("LA", (11, 11), (0, 0))
    for y, row in enumerate(BACK):
        for x, mark in enumerate(row):
            if mark == "#":
                im.putpixel((x, y), (GREY, 255))
    return im


def check(rows, width, height, symmetric):
    assert len(rows) == height and all(len(r) == width for r in rows), "wrong size"
    if symmetric:
        shape = ["".join("#" if c != "." else "." for c in r) for r in rows]
        assert all(r == r[::-1] for r in shape), "not symmetric left to right"


def sheet(path, pairs):
    """Each pair (label, front, back) on black, labelled: front 8x8 and back 11x11 at 8x, then at real size."""
    from PIL import ImageDraw

    scale, pad, top = 8, 16, 24
    width = pad + len(pairs) * (8 * scale + pad + 11 * scale + pad * 2)
    height = top + pad + 11 * scale + pad + 11 + pad
    out = Image.new("RGB", (width, height), (0, 0, 0))
    draw = ImageDraw.Draw(out)
    x = pad
    for label, f, b in pairs:
        draw.text((x, 8), label, fill=(200, 200, 200))
        fb = f.convert("RGBA").resize((8 * scale, 8 * scale), Image.NEAREST)
        bb = b.convert("RGBA").resize((11 * scale, 11 * scale), Image.NEAREST)
        out.paste(fb, (x, top + pad + (11 - 8) * scale // 2), fb)
        out.paste(f.convert("RGBA"), (x, top + pad + 11 * scale + pad), f.convert("RGBA"))
        x2 = x + 8 * scale + pad
        out.paste(bb, (x2, top + pad), bb)
        out.paste(b.convert("RGBA"), (x2, top + pad + 11 * scale + pad), b.convert("RGBA"))
        x = x2 + 11 * scale + pad * 2
    out.save(path)


def main():
    check(FRONT, 8, 8, symmetric=True)
    check(BACK, 11, 11, symmetric=True)
    f, b = front(), back()
    f.save(META / "icon_front_8x8.png")
    b.save(META / "icon_back_11x11.png")
    print("  src/appmeta/icon_front_8x8.png, src/appmeta/icon_back_11x11.png")
    if "--sheet" in sys.argv:
        pairs = []
        if "--old-front" in sys.argv:
            old_front = Image.open(sys.argv[sys.argv.index("--old-front") + 1])
            old_back = Image.open(sys.argv[sys.argv.index("--old-back") + 1])
            pairs.append(("Before", old_front, old_back))
        pairs.append(("After", f, b))
        sheet(sys.argv[sys.argv.index("--sheet") + 1], pairs)


if __name__ == "__main__":
    main()
