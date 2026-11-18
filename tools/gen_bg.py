"""Generate the Pixel Flotilla background: two-tone pixel space scene.

Original art in the palette of the game Power of Ten (plum + cream + gold).
Drawn on a 640x360 grid, upscaled x4 with nearest neighbour (2560x1440).

Usage: python3 -I tools/gen_bg.py mods/pixel-flotilla/art/bg.png [--preview <preview.png>]
"""
import math
import random
import sys

from PIL import Image

W, H, SCALE = 640, 360, 4

PLUM = (0x6B, 0x49, 0x58)
PLUM_DARK = (0x4E, 0x34, 0x40)
PLUM_DEEP = (0x3A, 0x26, 0x31)
CREAM = (0xEE, 0xE1, 0xB4)
GOLD = (0xDC, 0xB8, 0x60)

BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]


def dither(x, y, t):
    """True when a pixel with blend factor t (0..1) takes the second color."""
    return t * 16 > BAYER4[y % 4][x % 4] + 0.5


def draw(img):
    px = img.load()
    rnd = random.Random(10)

    # Sky: plum, darkening toward the bottom-left with ordered dither (two steps).
    for y in range(H):
        for x in range(W):
            d = math.hypot((x - W * 0.78) / W, (y - H * 0.15) / H)
            t = min(1.0, max(0.0, (d - 0.35) / 0.55))
            if t < 0.5:
                px[x, y] = PLUM_DARK if dither(x, y, t * 2) else PLUM
            else:
                px[x, y] = PLUM_DEEP if dither(x, y, (t - 0.5) * 2) else PLUM_DARK

    # Stars: single pixels plus a few four-point sparkles.
    for _ in range(260):
        x, y = rnd.randrange(W), rnd.randrange(H)
        px[x, y] = CREAM if rnd.random() < 0.7 else GOLD
    for _ in range(14):
        x, y = rnd.randrange(4, W - 4), rnd.randrange(4, H - 4)
        c = CREAM if rnd.random() < 0.6 else GOLD
        for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
            px[x + dx, y + dy] = c

    # Big planet, bottom right, lit from the upper left; split terminator with dither band.
    cx, cy, r = 540, 300, 118
    lx, ly = -0.62, -0.78
    for y in range(max(0, cy - r), min(H, cy + r + 1)):
        for x in range(max(0, cx - r), min(W, cx + r + 1)):
            dx, dy = x - cx, y - cy
            if dx * dx + dy * dy > r * r:
                continue
            s = (dx * lx + dy * ly) / r  # -1..1, positive = lit
            if s > 0.18:
                px[x, y] = CREAM
            elif s > -0.02:
                px[x, y] = CREAM if dither(x, y, (s + 0.02) / 0.2) else PLUM_DARK
            else:
                px[x, y] = PLUM_DARK
    # Planet ring: thin ellipse in gold, hidden behind the planet's upper half.
    for i in range(1400):
        a = 2 * math.pi * i / 1400
        x = int(cx + math.cos(a) * r * 1.55)
        y = int(cy + math.sin(a) * r * 0.32 - math.cos(a) * 18)
        behind = math.sin(a) < 0 and (x - cx) ** 2 + (y - cy) ** 2 < r * r
        if 0 <= x < W and 0 <= y < H and not behind:
            px[x, y] = GOLD

    # Moon, upper middle.
    mx, my, mr = 400, 92, 13
    for y in range(my - mr, my + mr + 1):
        for x in range(mx - mr, mx + mr + 1):
            dx, dy = x - mx, y - my
            if dx * dx + dy * dy <= mr * mr:
                lit = (dx + 5) ** 2 + (dy + 4) ** 2 > (mr - 1) ** 2
                px[x, y] = PLUM_DARK if lit else CREAM

    # Comet: diagonal tapering trail ending in a bright head, upper left.
    x0, y0, x1, y1 = 40, 40, 210, 104
    steps = 400
    for i in range(steps):
        t = i / steps
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        width = 0 if t < 0.35 else (1 if t < 0.8 else 2)
        for w in range(-width, width + 1):
            xi, yi = int(x), int(y + w)
            if t < 0.35 and not dither(xi, yi, t / 0.35):
                continue
            px[xi, yi] = GOLD if t < 0.6 else CREAM
    for dx in range(-3, 4):
        for dy in range(-3, 4):
            if dx * dx + dy * dy <= 9:
                px[x1 + dx, y1 + dy] = CREAM


def main():
    out = sys.argv[1]
    img = Image.new("RGB", (W, H), PLUM)
    draw(img)
    img.resize((W * SCALE, H * SCALE), Image.NEAREST).save(out, optimize=True)
    if "--preview" in sys.argv:
        img.resize((W * 2, H * 2), Image.NEAREST).save(sys.argv[sys.argv.index("--preview") + 1])


if __name__ == "__main__":
    main()
