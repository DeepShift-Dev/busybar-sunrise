#!/usr/bin/env python3
"""
Makes Sunrise's sounds: every .snd under src/sounds.

    python3 tools/make_sounds.py

It also writes src/clips.ts, the length of each sound for the app.

A .snd file is plain sound samples with no header: 16-bit, little-endian, one channel, 44100 a second (what the
BUSY Bar firmware's own converter writes). Every sound here is computed outright from sine waves; nothing is
recorded or borrowed.

The wake sounds come in four levels each, played in turn as the alarm goes on: each level is a little longer,
fuller and louder than the one before. Nothing is harsh: every note starts softly (no click), dies away like a
struck bell or a bird's call, and stays below the shrill range.

    chimes1..4   soft bell notes rising through a five-note scale
    birds1..4    small bird calls: one bird, then two answering each other
    set          two notes up: the alarm is on
    off          two notes down: the alarm is off
    night        one low, slow bell, quiet for a dark bedroom: wind down is over, lights out
    okay         three bright notes: a child may get up
"""

import math
import random
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"
CLIPS_TS = OUT.parent / "clips.ts"

# A five-note scale, so any notes sound well together.
G4, A4, C5, D5, E5, G5, A5, C6 = 392.0, 440.0, 523.25, 587.33, 659.26, 783.99, 880.0, 1046.5


def bell(hz, seconds, volume, attack=0.012):
    """A soft struck note: a gentle start, a long fade, a quiet overtone that fades faster."""
    count = int(RATE * seconds)
    a = max(1, int(RATE * attack))
    out = []
    for i in range(count):
        t = i / RATE
        env = min(1.0, i / a) * math.exp(-3.2 * t / seconds)
        tail = min(1.0, (count - i) / (RATE * 0.05))
        wave = math.sin(2 * math.pi * hz * t) + 0.22 * math.sin(2 * math.pi * hz * 2 * t) * math.exp(-6 * t) \
            + 0.08 * math.sin(2 * math.pi * hz * 3.01 * t) * math.exp(-9 * t)
        out.append(volume * env * tail * wave / 1.3)
    return out


def chirp(f0, f1, seconds, volume):
    """One bird note: a quick glide in pitch with a rounded rise and fall."""
    count = int(RATE * seconds)
    out, phase = [], 0.0
    for i in range(count):
        k = i / count
        hz = f0 + (f1 - f0) * (k * k * (3 - 2 * k))
        phase += 2 * math.pi * hz / RATE
        env = math.sin(math.pi * k) ** 1.5
        out.append(volume * env * (math.sin(phase) + 0.12 * math.sin(2 * phase)) / 1.12)
    return out


def trill(hz, seconds, volume, rate=22):
    """A warble: a note that wavers quickly, softly."""
    count = int(RATE * seconds)
    out, phase = [], 0.0
    for i in range(count):
        k = i / count
        f = hz * (1 + 0.06 * math.sin(2 * math.pi * rate * i / RATE))
        phase += 2 * math.pi * f / RATE
        env = math.sin(math.pi * k) ** 1.2 * (0.6 + 0.4 * abs(math.sin(math.pi * rate * i / RATE)))
        out.append(volume * env * math.sin(phase))
    return out


def at(parts, length=None):
    """Lays sounds on a timeline: parts are (start in seconds, samples)."""
    end = max(int(RATE * start) + len(samples) for start, samples in parts)
    out = [0.0] * max(end, int(RATE * length) if length else 0)
    for start, samples in parts:
        offset = int(RATE * start)
        for i, value in enumerate(samples):
            out[offset + i] += value
    return out


def chimes(level):
    """Level 1: two quiet notes. Level 4: six notes rising to the top, with a soft chord under the last."""
    notes = [[C5, E5], [A4, C5, E5], [G4, A4, C5, E5, G5], [G4, A4, C5, D5, E5, G5]][level - 1]
    volume = [0.20, 0.28, 0.38, 0.50][level - 1]
    gap = [0.42, 0.36, 0.3, 0.26][level - 1]
    parts = [(i * gap, bell(hz, 1.8, volume)) for i, hz in enumerate(notes)]
    if level >= 3:
        last = (len(notes) - 1) * gap
        parts.append((last, bell(notes[-1] / 2, 2.2, volume * 0.45)))
    if level == 4:
        parts.append(((len(notes) - 1) * gap + 0.02, bell(C6, 1.6, volume * 0.35)))
    # Overlapping notes add up: bring each level to its own loudest point, so the steps between levels are even.
    return peak_at(at(parts), [0.22, 0.34, 0.48, 0.66][level - 1])


def peak_at(samples, peak):
    top = max(abs(v) for v in samples)
    return [v * peak / top for v in samples]


# High, short bird calls carry less sound than bell notes at the same volume: every level is lifted 4.5 dB, so the last
# step is as loud as the chimes' last (about -12 dBFS) and the steps keep their spacing.
BIRDS_LIFT = 10 ** (4.5 / 20)


def birds(level):
    """Level 1: one bird, two calls. Level 4: two birds answering each other, with a warble."""
    rnd = random.Random(level * 7)
    volume = [0.16, 0.22, 0.30, 0.38][level - 1] * BIRDS_LIFT
    parts = []
    t = 0.0
    calls = [2, 4, 6, 8][level - 1]
    for i in range(calls):
        second = level >= 3 and i % 2 == 1
        base = 2050 if second else 2500
        top = base * rnd.uniform(1.18, 1.32)
        v = volume * (0.8 if second else 1.0)
        parts.append((t, chirp(base, top, 0.09, v)))
        parts.append((t + 0.11, chirp(top, base * 0.92, 0.07, v * 0.8)))
        t += 0.32 if not second else 0.42
    if level >= 2:
        parts.append((t + 0.1, trill(2300 if level < 4 else 2600, 0.45 + 0.1 * level, volume * 0.6)))
    return at(parts)


SOUNDS = {
    **{f"chimes{n}": chimes(n) for n in range(1, 5)},
    **{f"birds{n}": birds(n) for n in range(1, 5)},
    "set": at([(0, bell(C5, 0.5, 0.35)), (0.14, bell(G5, 0.7, 0.35))]),
    "off": at([(0, bell(G5, 0.5, 0.3)), (0.14, bell(C5, 0.7, 0.3))]),
    # Played at lights out, in a dark room: soft (about -22 dBFS), well below the daytime cues.
    "night": at([(0, bell(G4 / 2, 2.6, 0.137)), (0.02, bell(D5 / 2, 2.4, 0.077))]),
    "okay": at([(0, bell(C5, 0.8, 0.32)), (0.16, bell(E5, 0.8, 0.32)), (0.32, bell(G5, 1.2, 0.34))]),
}


# The bar plays raw 16-bit sound at 44100 samples a second only (its own converter, scripts/audio.py of the
# firmware, writes nothing else), so the one way to make a sound smaller is to make it shorter. Only what cannot be
# heard goes: the ends below 1 % of the sound's loudest point (-40 dB), with a 10 ms fade where it is cut.
QUIET = 0.01
CUT_FADE = int(RATE * 0.01)


def trimmed(samples):
    peak = max(abs(v) for v in samples)
    start, end = 0, len(samples)
    while start < end and abs(samples[start]) < QUIET * peak:
        start += 1
    while end > start and abs(samples[end - 1]) < QUIET * peak:
        end -= 1
    out = samples[start:end]
    for i in range(min(CUT_FADE, len(out))):
        out[len(out) - 1 - i] *= i / CUT_FADE
    return out


def write_lengths(lengths):
    """src/clips.ts: how long each sound lasts, so the app knows when one has ended (a stop then is refused)."""
    rows = "\n".join(f"  {name}: {ms}," for name, ms in lengths.items())
    CLIPS_TS.write_text(f"""// Written by tools/make_sounds.py: do not edit. How long each of the app's sounds lasts, in ms.

export const CLIP_MS = {{
{rows}
}} as const;

export type Clip = keyof typeof CLIP_MS;
""")
    print(f"  {CLIPS_TS.relative_to(CLIPS_TS.parent.parent)}")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    lengths = {}
    for name, full in SOUNDS.items():
        samples = trimmed(full)
        peak = max(abs(v) for v in samples)
        data = b"".join(struct.pack("<h", int(max(-1.0, min(1.0, value)) * 32767)) for value in samples)
        (OUT / f"{name}.snd").write_bytes(data)
        lengths[name] = round(len(samples) / RATE * 1000)
        print(f"  src/sounds/{name}.snd: {lengths[name]} ms, peak {peak:.2f}, {len(data) // 1024} KiB")
    write_lengths(lengths)


if __name__ == "__main__":
    main()
