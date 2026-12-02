#!/usr/bin/env python3
"""
Draws Sunrise's animations: every .anim under src/animations, and src/art.ts, which tells the app how they are cut.

    python3 tools/make_art.py [--sheets <folder>] [--no-pack]

The dawn is a light, not a picture: the whole front display glows. Light comes from a sun just below the middle of
the bottom edge: a small deep red glow that spreads out and up until it fills the display, warming through orange,
amber and gold to warm white by the alarm time, while the app raises the bar's own brightness alongside it. Soft
ripples of light flow out from the sun every four seconds and faint rays fan slowly across, so the light can be
seen pouring in; they calm as it comes to full.

    dawn.anim   in        eight seconds out of black into the first stage
                s0..s23   24 stages of the dawn, each a 4-second loop of the spreading light
                t0..t22   8-second cross-fades from each stage to the next
                rise      the last 16 seconds: the light comes to full, and a swell of light passes up the display
                up        16 seconds in which the light settles to a clear morning white
                day       the morning light, a 4-second loop
                preview   the whole dawn in half a minute, for the demo
    dusk.anim   in, s0..s11, t0..t10   "Wind down": the same light in reverse, drawing back into the bottom
                                       edge as a dim deep red, its ripples flowing inward
    moon.anim   night     a child's night: a moon and twinkling stars, an 8-second loop
    stars.anim  n1..n12   a row of 1 to 12 stars: "one star for every hour still to sleep"

Every loop and cross-fade is a whole number of motion cycles long and every frame's motion depends only on its
number within the cycle, so the sections follow each other without a seam when the app chains them with
`await_previous_end` (src/scene.ts).

Needs Python 3 with Pillow, and the BUSY Bar firmware's own encoder (scripts/seq2anim.py of
github.com/busy-app/busybar-firmware): set BUSY_FIRMWARE_SCRIPTS to that repository's scripts folder. Deterministic: the same code always draws the same frames. --sheets writes contact
sheets to look at without a bar; --no-pack skips the encoder.
"""

import math
import os
import sys
import types
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
APP = HERE.parent
ENCODER = os.environ.get("BUSY_FIRMWARE_SCRIPTS", "")
OUT = APP / "src/animations"
ART_TS = APP / "src/art.ts"

FPS = 25
W, H = 72, 16

# ---------------------------------------------------------------- timing, in frames (25 a second)

LOOP = 100          # one motion cycle (4 s): every loop is one cycle long, every play-once section a whole number of them
TRANS = 200         # cross-fade between stages
FADE_IN = 200       # out of black into the first stage
DAWN_STAGES = 24
DUSK_STAGES = 12
RISE = 400          # the last 16 s of the dawn: it ends at the alarm time
UP = 400            # the 16 s after it: the light settles to morning white
DAY = 100
PREVIEW_DAWN = 550  # the preview: 22 s of dawn, then 6 s of morning
PREVIEW_UP = 150
# The light's motion is slow (about 3 pixels a second) and soft, so it is drawn at 6.25 pictures a second: each is
# shown for HELD frames, and the encoder stores a repeated frame in a few bytes. A step of the motion then changes a
# pixel by under 2 %, too little to see as a step.
HELD = 4
# Frames of its last picture that a play-once section ends with, so it is still playing when the app names the
# next section (a section that has played to its end does not take a new one).
PAD = 25
MOON = 200

# Where the time sits over the light (bottom left, small font): the app picks a readable colour for the words from
# the light behind them at each stage.
TEXT_AREA = (1, 11, 30, 16)

# ---------------------------------------------------------------- colour helpers


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def smooth(a, b, v):
    t = clamp((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def add(a, b, k=1.0):
    return (a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k)


def keyed(keys, v):
    """A colour from keyframes [(v, colour), ...], straight lines between them."""
    if v <= keys[0][0]:
        return keys[0][1]
    for (a, ca), (b, cb) in zip(keys, keys[1:]):
        if v <= b:
            return mix(ca, cb, (v - a) / (b - a))
    return keys[-1][1]


def picture(rows):
    """Rows of (r, g, b) floats as an image."""
    im = Image.new("RGBA", (W, H))
    px = im.load()
    for y, row in enumerate(rows):
        for x, (r, g, b) in enumerate(row):
            px[x, y] = (round(clamp(r, 0, 255)), round(clamp(g, 0, 255)), round(clamp(b, 0, 255)), 255)
    return im


# ---------------------------------------------------------------- the light
#
# u is how far the dawn has come: 0 at its start, 1 at the alarm time, up to MORNING_U for the full morning light.

# The light's colour, following the colours of a sunrise: deep red, red-orange, orange, amber, gold, warm white.
GLOW = [(0.00, (124, 10, 2)), (0.15, (150, 20, 3)), (0.30, (205, 48, 6)), (0.45, (240, 94, 16)),
        (0.60, (255, 138, 40)), (0.75, (255, 176, 78)), (0.90, (255, 210, 138)), (1.00, (255, 228, 182)),
        (1.15, (255, 240, 214))]
MORNING_U = 1.15


def strength(u):
    """How much of its full brightness the drawn light has. The bar's own brightness does most of the rising."""
    return 0.58 + 0.42 * smooth(0, 1, u)


# The light comes from a sun just below the middle of the bottom edge and spreads out into the display as a dome,
# wider than it is tall, the way dawn light spreads along the horizon before it climbs.
ORIGIN = (W / 2, H + 0.5)
FLATTEN = 1.8           # how much taller than wide the dome's reach is measured: it spreads sideways first
FILL_BY = 0.62          # the dawn position by which the light has filled the whole display
RIPPLE_PX = 12          # ripples of light flowing out from the sun: their spacing, and one every RIPPLE_EVERY frames
RIPPLE_EVERY = LOOP
RAYS = 9                # faint rays fanning out from below the edge, sweeping one ray's width per LOOP


def radius(u):
    """How far the light has spread from the sun, in (flattened) pixels: a small glow, then the whole display."""
    return 7 + 43 * smooth(0, FILL_BY, u)


def glow(u, t, fade=1.0, swell=0.0, inward=False):
    """
    One frame of the light at dawn position u and motion frame t. `swell` (0 to 1) is a band of light passing up the
    display at the alarm time; `inward` makes the ripples flow back towards the sun (Wind down).
    """
    rows = []
    reach = radius(u)
    level = strength(min(u, 1)) * fade
    soft = 0.35 * reach + 4
    flow = -1 if inward else 1
    # The motion calms as the light comes to full: it has arrived.
    ripple_depth = 0.12 - 0.05 * smooth(0.7, 1.0, u)
    for y in range(H):
        band = 0.0
        if swell > 0:
            centre_row = (H + 3) * (1 - swell) - 2
            band = 0.2 * math.exp(-(((y + 0.5) - centre_row) / 2.5) ** 2)
        row = []
        for x in range(W):
            dx, dy = x + 0.5 - ORIGIN[0], ORIGIN[1] - (y + 0.5)
            d = math.hypot(dx, dy * FLATTEN)
            lit = smooth(0, 1, (reach - d) / soft + 0.5)
            if lit <= 0:
                row.append((0, 0, 0))
                continue
            near = clamp(1 - d / max(reach, 1))
            # Ripples: rings of light moving out from the sun (in, for Wind down), strongest towards the edge.
            phase = d / RIPPLE_PX - flow * t / RIPPLE_EVERY
            ripple = 1 + ripple_depth * (0.5 + 0.5 * math.cos(2 * math.pi * phase)) * (0.5 + 0.5 * (1 - near))
            angle = math.atan2(dy, dx)
            rays = 1 + 0.045 * math.cos(RAYS * angle - flow * 2 * math.pi * t / LOOP) * (1 - near * 0.6)
            core = 1 + 0.35 * near * near
            colour = keyed(GLOW, u + 0.12 * near - 0.04)
            k = level * lit * ripple * rays * core * (1 + band)
            row.append((colour[0] * k, colour[1] * k, colour[2] * k))
        rows.append(row)
    return picture(rows)


DUSK_FROM = 0.95       # Wind down starts from the dawn's light at this position: warm white, not the full morning


def dusk_glow(s, t, fade=1.0):
    """Wind down at s (0 to 1): the light in reverse, drawing back into the bottom edge as a dim deep red ember."""
    u = DUSK_FROM * (1 - s)
    dim = 1 - 0.5 * smooth(0.7, 1.0, s)
    return glow(u, t, fade * dim, inward=True)


# ---------------------------------------------------------------- sections


def held(make, count):
    """`count` frames, each picture drawn once and shown for HELD frames: make(t) with t a multiple of HELD."""
    frames = []
    for t in range(0, count, HELD):
        picture_t = make(t)
        frames.extend([picture_t] * min(HELD, count - t))
    return frames


# Where the stages sit along the dawn. Evenly spaced stages waste several on the dim start, where the light barely
# changes, and leave big steps in the middle, where it changes fastest. So the light's change is measured (in
# perceived lightness, pixel by pixel) along the whole dawn and the stages are placed so each step changes it about
# equally, with EVEN_SHARE of the spacing kept even so the small first glow still grows in gentle steps. 24 stages
# placed this way step less at their largest than 36 evenly spaced ones did.
EVEN_SHARE = 0.4
MEASURE_STEPS = 200


def perceived(im):
    """Each pixel's perceived lightness, 0 to 100 (CIE L*)."""
    out = []
    data = im.convert("RGB").tobytes()
    for i in range(0, len(data), 3):
        r, g, b = data[i], data[i + 1], data[i + 2]
        lum = 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2
        out.append(116 * lum ** (1 / 3) - 16 if lum > 0.008856 else 903.3 * lum)
    return out


def stage_positions(count):
    """Dawn positions (u from 0 towards 1) for `count` stages, each step changing the light about equally."""
    us = [i / MEASURE_STEPS for i in range(MEASURE_STEPS + 1)]
    looks = [perceived(glow(u, 0)) for u in us]
    change = [0.0]
    for before, after in zip(looks, looks[1:]):
        change.append(change[-1] + sum(abs(a - b) for a, b in zip(after, before)) / len(after))
    cost = [(1 - EVEN_SHARE) * c + EVEN_SHARE * change[-1] * u for c, u in zip(change, us)]
    return [us[next(i for i, c in enumerate(cost) if c >= cost[-1] * k / count - 1e-9)] for k in range(count)]


def stages(light_at, positions):
    """Fade-in, stage loops and cross-fades through the given positions, as (name, frames)."""
    out = [("in", held(lambda t: light_at(positions[0], t, smooth(0, 1, t / (FADE_IN - 1))), FADE_IN))]
    for k, a in enumerate(positions):
        print(f"    stage {k}", flush=True)
        out.append((f"s{k}", held(lambda t: light_at(a, t), LOOP)))
        if k + 1 < len(positions):
            b = positions[k + 1]
            out.append((f"t{k}", held(lambda t: light_at(a + (b - a) * smooth(0, 1, t / (TRANS - 1)), t), TRANS)))
    return out


def dawn(positions):
    out = stages(lambda u, t, fade=1.0: glow(u, t, fade), positions)
    u_last = positions[-1]
    swell_from = RISE - 100
    def rise_at(t):
        u = u_last + (1 - u_last) * smooth(0, 1, t / (RISE - 1))
        return glow(u, t, swell=clamp((t - swell_from) / 100) if t >= swell_from else 0.0)

    out.append(("rise", held(rise_at, RISE)))
    out.append(("up", held(lambda t: glow(1 + (MORNING_U - 1) * smooth(0, 1, t / (UP - 1)), t), UP)))
    out.append(("day", held(lambda t: glow(MORNING_U, t), DAY)))
    preview = held(lambda t: glow(t / (PREVIEW_DAWN - 1), t), PREVIEW_DAWN)
    preview += held(lambda t: glow(1 + (MORNING_U - 1) * t / (PREVIEW_UP - 1), PREVIEW_DAWN + t, swell=clamp(t / 60)), PREVIEW_UP)
    out.append(("preview", preview))
    return out


def dusk(positions):
    """Wind down passes through the dawn's measured positions backwards, from warm white to the first glow."""
    picked = [positions[round(i * (len(positions) - 1) / (DUSK_STAGES - 1))] for i in range(DUSK_STAGES)]
    dusk_positions = [1 - min(u, DUSK_FROM) / DUSK_FROM for u in reversed(picked)]
    return stages(lambda s, t, fade=1.0: dusk_glow(s, t, fade), dusk_positions)


# ---------------------------------------------------------------- a child's night: a moon on the left and stars

SUPER = [(i + 0.5) / 4 for i in range(4)]


def disc(cx, cy, r, x, y):
    """How much of pixel (x, y) a disc covers, 0 to 1."""
    if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > (r + 1) ** 2:
        return 0.0
    return sum(1 for a in SUPER for b in SUPER if (x + a - cx) ** 2 + (y + b - cy) ** 2 <= r * r) / 16


# (x, y, brightness, twinkle period in frames, phase)
MOON_STARS = [(30, 3, 0.9, 100, 0.1), (38, 8, 0.6, 50, 0.4), (47, 2, 0.8, 100, 0.7), (55, 6, 0.7, 50, 0.2),
              (63, 3, 0.9, 100, 0.55), (69, 9, 0.6, 50, 0.85), (24, 11, 0.5, 100, 0.3), (51, 12, 0.55, 100, 0.65),
              (5, 13, 0.45, 50, 0.9), (60, 13, 0.5, 100, 0.05)]
SPARKLE = (47, 2)


def twinkle(star, t):
    _x, _y, base, period, phase = star
    return base * (0.72 + 0.28 * math.sin(2 * math.pi * (t / period + phase)))


def moon_frame(t):
    rows = [[(1, 1, 5) if y < 8 else (2, 2, 8) for x in range(W)] for y in range(H)]
    cx, cy, r = 12.0, 8.0, 5.6
    for y in range(H):
        for x in range(W):
            # A soft glow round the moon that fades to nothing, then the crescent: a disc less a disc.
            halo = math.exp(-(((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / 60))
            if halo < 0.01:
                continue
            c = add(rows[y][x], (40, 34, 14), halo * 0.5)
            lit = disc(cx, cy, r, x, y) * (1 - disc(cx + 2.6, cy - 1.4, r * 0.9, x, y))
            rows[y][x] = mix(c, (255, 232, 160), clamp(lit))
    for star in MOON_STARS:
        x, y = star[0], star[1]
        rows[y][x] = mix(rows[y][x], (220, 226, 255), twinkle(star, t))
    # Once a loop, the brightest star sparkles: a small cross that grows and goes.
    k = t - 120
    if 0 <= k < 30:
        size = [0.3, 0.6, 1.0, 1.0, 0.6, 0.3][k // 5]
        sx, sy = SPARKLE
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            rows[sy + dy][sx + dx] = mix(rows[sy + dy][sx + dx], (200, 210, 255), size * 0.7)
    return picture(rows)


STAR_SHAPE = ["..#..", ".###.", "#####", ".###.", ".#.#."]


def star_row(n):
    im = Image.new("RGBA", (W, 5), (0, 0, 0, 0))
    left = (W - (n * 6 - 1)) // 2
    for i in range(n):
        for dy, row in enumerate(STAR_SHAPE):
            for dx, mark in enumerate(row):
                if mark == "#":
                    im.putpixel((left + i * 6 + dx, dy), (255, 206, 72, 255))
    return im


# ---------------------------------------------------------------- packing


def encoder():
    """The firmware's converter, handed pictures instead of files. Its command line part wants colorlog, which the converter does not use."""
    if ENCODER == "":
        raise SystemExit("Set BUSY_FIRMWARE_SCRIPTS to the scripts folder of github.com/busy-app/busybar-firmware (or use --no-pack).")
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, ENCODER)
    try:
        import seq2anim
    except ImportError as e:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({e}). Set BUSY_FIRMWARE_SCRIPTS.")

    class Direct:
        @staticmethod
        def open(image):
            return image

    seq2anim.Image = Direct
    return seq2anim.BSBAnimConverter()


# The play-once sections that end with PAD frames of their last picture. The fade-in and the cross-fades have none:
# the next loop must follow them at once, or the motion would stall. The app names it halfway through.
PADDED = {"rise", "up", "preview"}


def lay_out(parts):
    """Puts sections one after another; the PADDED ones get PAD frames of their last picture after them."""
    frames, sections = [], []
    for name, part in parts:
        start = len(frames)
        frames.extend(part)
        if name in PADDED:
            frames.extend([part[-1]] * PAD)
        sections.append((name, start, len(frames) - 1))
    return frames, sections


def save_anim(convert, name, frames, sections, opaque=True):
    """Packs frames; opaque pictures as 3-byte colour (a quarter smaller), see-through ones with their alpha."""
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.anim"
    mode = "rgb888" if opaque else "argb8888"
    meta = {"fps": FPS, "color_mode": mode, "sections": [{"name": n, "start": a, "end": b} for n, a, b in sections]}
    with open(path, "wb") as out:
        convert._do_convert(meta, frames, out)
    print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size / 1024:.0f} KiB")


def save_strip(folder, name, frames, every=1, scale=6):
    """Every `every`-th frame, one under another, enlarged, with a gap."""
    shown = frames[::every]
    sheet = Image.new("RGBA", (W * scale, len(shown) * (H + 1) * scale), (60, 60, 60, 255))
    for i, im in enumerate(shown):
        sheet.paste(im.resize((W * scale, H * scale), Image.NEAREST), (0, i * (H + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def behind_text(im):
    """The average colour of the light where the time sits, for the app to pick readable words."""
    x0, y0, x1, y1 = TEXT_AREA
    px = im.load()
    cells = [px[x, y][:3] for y in range(y0, y1) for x in range(x0, x1)]
    return [round(sum(c[i] for c in cells) / len(cells)) for i in range(3)]


def write_art_ts(dawn_parts, dusk_parts):
    named = dict(dawn_parts)
    dusk_named = dict(dusk_parts)
    dawn_bg = [behind_text(named[f"s{k}"][0]) for k in range(DAWN_STAGES)]
    dusk_bg = [behind_text(dusk_named[f"s{k}"][0]) for k in range(DUSK_STAGES)]
    ART_TS.write_text(f"""// Written by tools/make_art.py: do not edit. How the animations are cut up, in frames (25 a second).
// rise, up and preview are followed in the file by PAD frames of their last picture; the lengths here leave them out.

export const PAD = {PAD};
export const LOOP = {LOOP};
export const TRANS = {TRANS};
export const FADE_IN = {FADE_IN};
export const DAWN_STAGES = {DAWN_STAGES};
export const DUSK_STAGES = {DUSK_STAGES};
export const RISE = {len(named['rise'])};
export const UP = {len(named['up'])};
export const DAY = {len(named['day'])};
export const PREVIEW = {len(named['preview'])};
/** The preview's frame where the light reaches the alarm's full warm white. */
export const PREVIEW_SUN = {PREVIEW_DAWN};
export const MOON = {MOON};
export const MOST_STARS = 12;

type Rgb = readonly [number, number, number];
/** The light behind the time (bottom left) at each stage of the dawn and of Wind down, and in the morning. */
export const DAWN_BEHIND_TEXT: readonly Rgb[] = {dawn_bg};
export const DUSK_BEHIND_TEXT: readonly Rgb[] = {dusk_bg};
export const MORNING_BEHIND_TEXT: Rgb = {behind_text(named['day'][0])};
""")
    print(f"  {ART_TS.relative_to(APP)}")


def main():
    args = sys.argv[1:]
    sheets = Path(args[args.index("--sheets") + 1]) if "--sheets" in args else None
    convert = None if "--no-pack" in args else encoder()
    print("measuring the dawn")
    positions = stage_positions(DAWN_STAGES)
    print("dawn")
    dawn_parts = dawn(positions)
    print("dusk")
    dusk_parts = dusk(positions)
    moon = [moon_frame(t) for t in range(MOON)]
    stars = [(f"n{n}", [star_row(n)]) for n in range(1, 13)]
    write_art_ts(dawn_parts, dusk_parts)
    if sheets:
        named = dict(dawn_parts)
        dawn_strip = [named[f"s{k}"][0] for k in range(DAWN_STAGES)] + named["rise"][::80] + [named["day"][0]]
        save_strip(sheets, "dawn_stages", dawn_strip)
        save_strip(sheets, "dusk_stages", [dict(dusk_parts)[f"s{k}"][0] for k in range(DUSK_STAGES)])
        save_strip(sheets, "preview", named["preview"], 25)
        save_strip(sheets, "motion", named["s8"], 10)
        save_strip(sheets, "moon", moon, 40)
    if convert is None:
        return
    for name, parts in (("dawn", dawn_parts), ("dusk", dusk_parts)):
        frames, sections = lay_out(parts)
        save_anim(convert, name, frames, sections)
    save_anim(convert, "moon", moon, [("night", 0, MOON - 1)])
    star_frames, star_sections = lay_out(stars)
    save_anim(convert, "stars", star_frames, star_sections, opaque=False)


if __name__ == "__main__":
    main()
