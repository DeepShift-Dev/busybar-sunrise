#!/usr/bin/env python3
"""
Draws the night clock's digits and writes them to src/digits.ts.

    python3 tools/make_digits.py [--sheet <file.png>]

The bar's own largest font is 10 pixels tall and square-cut. The night clock wants something bigger, like the face
of a bedside clock, so the digits are drawn here: each is a few strokes (straight lines and curves) 2 pixels wide,
rendered at 4x4 samples a pixel. A pixel the strokes cover by about a sixth or more is lit fully and the rest stay
dark, so the digits are crisp on the LEDs, with no soft edges (crisp red digits read better on the LEDs than soft
ones, and keep the rounded shapes of a printed clock face rather than segments). Digits are 8 pixels wide and 14 tall, the colon 2 wide; the app colours
them red and sends each as a small picture (an xpmbitmap element).

Glyphs are designed in a box 6 units wide and 12 tall (x to the right, y down), stroke centres on its edges, then
moved 1 pixel in from the cell's edges so the 2-pixel strokes fill it exactly.
"""

import math
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
OUT = APP / "src/digits.ts"

HEIGHT = 14
DIGIT_WIDTH = 8
COLON_WIDTH = 2
STROKE = 2.0
SAMPLES = [(i + 0.5) / 4 for i in range(4)]
LEVELS = ".123"


def crisp(level):
    """A pixel is lit fully if the strokes cover it at all (level 1 or more), or not at all."""
    return "3" if level != "." else "."


def line(x1, y1, x2, y2):
    return [(x1, y1), (x2, y2)]


def arc(cx, cy, rx, ry, a0, a1, steps=40):
    """Points along an ellipse from angle a0 to a1 (degrees, 0 to the right, 90 up)."""
    pts = []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        pts.append((cx + rx * math.cos(a), cy - ry * math.sin(a)))
    return pts


GLYPHS = {
    "0": [arc(3, 3, 3, 3, 0, 180), arc(3, 9, 3, 3, 180, 360), line(0, 3, 0, 9), line(6, 3, 6, 9)],
    "1": [line(3.6, 0, 3.6, 12), line(1.1, 2.5, 3.6, 0)],
    "2": [arc(3, 3.1, 3, 3.1, 165, -32), line(5.55, 4.75, 0, 12), line(0, 12, 6, 12)],
    "3": [arc(3, 3, 2.9, 3, 160, -90), arc(3, 9, 3, 3, 90, -160)],
    "4": [line(4.6, 0, 0, 8.4), line(0, 8.4, 6, 8.4), line(4.6, 0, 4.6, 12)],
    "5": [line(5.7, 0, 0.6, 0), line(0.6, 0, 0.3, 5.5), arc(2.9, 8.6, 3.1, 3.4, 128, -152)],
    "6": [arc(3, 8.8, 3, 3.2, 0, 360), arc(5.3, 8.8, 5.3, 8.6, 180, 96)],
    "7": [line(0, 0, 6, 0), line(6, 0, 1.9, 12)],
    "8": [arc(3, 2.9, 2.7, 2.9, 0, 360), arc(3, 9, 3, 3, 0, 360)],
    "9": [arc(3, 3.2, 3, 3.2, 0, 360), arc(0.7, 3.2, 5.3, 8.6, 0, -84)],
}
# Two round dots that fill 2x2 pixels each, level with the middle of the digits.
COLON_DOTS = [(1.0, 5.0), (1.0, 10.0)]
DOT_RADIUS = 1.3


def segment_distance(px, py, a, b):
    (x1, y1), (x2, y2) = a, b
    dx, dy = x2 - x1, y2 - y1
    length = dx * dx + dy * dy
    t = 0.0 if length == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / length))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def render(strokes, width):
    """Rows of level characters: how much of each pixel the strokes cover, in four steps."""
    segments = [(p[i], p[i + 1]) for p in strokes for i in range(len(p) - 1)]
    rows = []
    for y in range(HEIGHT):
        row = ""
        for x in range(width):
            inside = 0
            for sx in SAMPLES:
                for sy in SAMPLES:
                    # Design units to pixels: the box sits 1 pixel in from the cell's edges.
                    dx, dy = x + sx - 1, y + sy - 1
                    if any(segment_distance(dx, dy, a, b) <= STROKE / 2 for a, b in segments):
                        inside += 1
            row += crisp(LEVELS[round(inside / 16 * 3)])
        rows.append(row)
    return rows


def colon():
    rows = []
    for y in range(HEIGHT):
        row = ""
        for x in range(COLON_WIDTH):
            inside = sum(1 for sx in SAMPLES for sy in SAMPLES
                         if any(math.hypot(x + sx - cx, y + sy - cy) <= DOT_RADIUS for cx, cy in COLON_DOTS))
            row += crisp(LEVELS[round(inside / 16 * 3)])
        rows.append(row)
    return rows


def main():
    glyphs = {d: render(strokes, DIGIT_WIDTH) for d, strokes in GLYPHS.items()}
    glyphs[":"] = colon()
    body = "\n".join(f'  "{k}": [\n' + "".join(f'    "{r}",\n' for r in rows) + "  ]," for k, rows in glyphs.items())
    OUT.write_text(f"""// Written by tools/make_digits.py: do not edit. The night clock's digits, drawn for this app: each row is a
// line of pixels, "." for none and 3 for lit (crisp: no soft edges).

export const DIGIT_HEIGHT = {HEIGHT};

export const GLYPHS: Record<string, readonly string[]> = {{
{body}
}};
""")
    print(f"  {OUT.relative_to(APP)}")
    if "--sheet" in sys.argv:
        from PIL import Image
        scale = 12
        order = "0123456789:"
        width = sum(len(glyphs[c][0]) + 1 for c in order)
        sheet = Image.new("RGB", (width * scale, HEIGHT * scale), (0, 0, 0))
        x0 = 0
        for c in order:
            for y, row in enumerate(glyphs[c]):
                for x, mark in enumerate(row):
                    if mark != ".":
                        k = int(mark) / 3
                        for i in range(scale * scale):
                            sheet.putpixel(((x0 + x) * scale + i % scale, y * scale + i // scale), (round(255 * k), round(36 * k), round(20 * k)))
            x0 += len(glyphs[c][0]) + 1
        sheet.save(sys.argv[sys.argv.index("--sheet") + 1])


if __name__ == "__main__":
    main()
