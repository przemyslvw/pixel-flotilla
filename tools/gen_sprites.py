"""Generate pixel sprites for the pixel-flotilla mod (Power of Ten palette).

Every sprite is drawn on a small grid and upscaled x3 (nearest neighbour).
Ships face right; a mirrored "-l" copy faces left.

Usage: python3 -I tools/gen_sprites.py mods/pixel-flotilla/art
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image

S = 3  # pixel scale

PAL = {
    ".": None,
    "C": (0xEE, 0xE1, 0xB4, 255),  # cream
    "G": (0xDC, 0xB8, 0x60, 255),  # gold
    "P": (0x6B, 0x49, 0x58, 255),  # plum
    "D": (0x4E, 0x34, 0x40, 255),  # dark plum
    "R": (0xD9, 0x7A, 0x6C, 255),  # alert red
    "W": (0xFF, 0xF6, 0xDC, 255),  # hot white
}

SHIPS = {
    # Claude: heavy cruiser
    "claude": """
....CCCC..........
...CPPPPCC........
.CCCCCCCCCCCC.....
CGGGGGGGGCCCCCCC..
CCCCCCCCCCCCCCPPC.
CGGGGGGGGCCCCCCC..
.CCCCCCCCCCCC.....
...CPPPPCC........
....CCCC..........
""",
    # Kimi: interceptor dart
    "kimi": """
CC..............
CCCC............
.CGGCCCCC.......
.CCCCCCCCCCCPPC.
.CGGCCCCC.......
CCCC............
CC..............
""",
    # agy (Antigravity): saucer
    "agy": """
......CCCC......
....CCPPPPCC....
....CPPPPPPC....
.CCCCCCCCCCCCCC.
CGCCGCCGCCGCCGCC
.CCCCCCCCCCCCCC.
""",
    # anything else: shuttle
    "other": """
CCCCC.......
CPPCCCCCC...
CCCCCCCCCPC.
CPPCCCCCC...
CCCCC.......
""",
}

# Engine flames, two frames each, drawn left of the hull (rows match the hull's middle).
FLAMES = {
    "claude": ("""
.GG
GWC
.GG
""", """
..G
GGW
..G
"""),
    "kimi": ("""
.GG
GWW
.GG
""", """
..G
.GW
..G
"""),
    "other": ("""
.G
GW
.G
""", """
..
GG
..
"""),
}

# The saucer hovers: an antigravity glow under it instead of a flame.
AGY_GLOW = ("""
..G..G..G..G..
.G..G..G..G...
""", """
.G..G..G..G...
..G..G..G..G..
""")

BADGES = {
    "alert": """
.RRRRR.
RRRWRRR
RRRWRRR
RRRWRRR
RRRRRRR
RRRWRRR
.RRRRR.
""",
    "done": """
.GGGGG.
GGWWWGG
GGGGWGG
GGGWWGG
GGGWGGG
GGGGGGG
.GGWGG.
""",
}


def grid(text):
    rows = [r for r in text.strip("\n").split("\n")]
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w, len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if PAL.get(ch):
                img.putpixel((x, y), PAL[ch])
    return img


def save(img, path, mirror=False):
    big = img.resize((img.width * S, img.height * S), Image.NEAREST)
    big.save(path, optimize=True)
    if mirror:
        big.transpose(Image.FLIP_LEFT_RIGHT).save(str(path).replace(".png", "-l.png"), optimize=True)
    return big.size


def station():
    w, h = 34, 30
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    cx, cy = 17, 15
    for y in range(h):
        for x in range(w):
            d = math.hypot(x - cx, y - cy)
            if 9.5 <= d <= 12:
                px[x, y] = PAL["C"] if (x + y) % 7 else PAL["G"]
            elif d < 5:
                px[x, y] = PAL["C"] if d < 3.2 else PAL["P"]
    for x in range(w):  # spokes and solar arms
        for y in (14, 15, 16):
            if px[x, y][3] == 0 and (abs(x - cx) < 12 or y == 15):
                px[x, y] = PAL["P"] if abs(x - cx) < 12 else PAL["G"]
    for y in range(3, 27):
        if px[cx, y][3] == 0:
            px[cx, y] = PAL["P"]
    for x in (0, 1, 32, 33):  # panel tips
        for y in (13, 17):
            px[x, y] = PAL["G"]
    return img


def asteroid(seed, r):
    rnd = random.Random(seed)
    n = 9
    radii = [r * (0.7 + 0.3 * rnd.random()) for _ in range(n)]
    size = 2 * r + 2
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    c = r + 1
    for y in range(size):
        for x in range(size):
            a = math.atan2(y - c, x - c) % (2 * math.pi)
            i = a / (2 * math.pi) * n
            k = int(i) % n
            f = i - int(i)
            rr = radii[k] * (1 - f) + radii[(k + 1) % n] * f
            d = math.hypot(x - c, y - c)
            if d <= rr:
                lit = (x - c) + (y - c) < -rr * 0.6
                img.putpixel((x, y), PAL["C"] if lit and d > rr - 1.5 else PAL["P"])
    for _ in range(max(1, r // 3)):  # craters
        x, y = c + rnd.randint(-r // 2, r // 2), c + rnd.randint(-r // 2, r // 2)
        if img.getpixel((x, y))[3]:
            img.putpixel((x, y), PAL["D"])
    return img


def band_bg(w=900, h=36):
    """The strip behind the flotilla: deep plum, dithered toward the bottom, stars."""
    deep, dark = (0x2F, 0x1F, 0x28, 255), (0x3A, 0x26, 0x31, 255)
    bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
    img = Image.new("RGBA", (w, h), deep)
    for y in range(h):
        t = y / h
        for x in range(w):
            if t * 16 > bayer[y % 4][x % 4] + 0.5:
                img.putpixel((x, y), dark)
    rnd = random.Random(7)
    for _ in range(200):
        x, y = rnd.randrange(w), rnd.randrange(h)
        img.putpixel((x, y), PAL["C"] if rnd.random() < 0.6 else PAL["G"])
    return img


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, art in SHIPS.items():
        sizes[name] = save(grid(art), out / f"ship-{name}.png", mirror=True)
    for name, frames in FLAMES.items():
        for i, art in enumerate(frames):
            sizes[f"flame-{name}-{i}"] = save(grid(art), out / f"flame-{name}-{i}.png", mirror=True)
    for i, art in enumerate(AGY_GLOW):
        sizes[f"glow-agy-{i}"] = save(grid(art), out / f"glow-agy-{i}.png")
    for name, art in BADGES.items():
        sizes[f"badge-{name}"] = save(grid(art), out / f"badge-{name}.png")
    sizes["station"] = save(station(), out / "station.png")
    for i, (seed, r) in enumerate(((3, 9), (5, 6), (11, 4), (17, 7), (23, 3))):
        sizes[f"rock-{i}"] = save(asteroid(seed, r), out / f"rock-{i}.png")
    sizes["band"] = save(band_bg(), out / "band.png")
    for k, v in sorted(sizes.items()):
        print(f"{k}: {v[0]}x{v[1]}")


if __name__ == "__main__":
    main()
