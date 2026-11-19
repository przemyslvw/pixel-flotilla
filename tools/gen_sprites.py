"""Generate pixel sprites for the pixel-flotilla mod (Power of Ten palette).

Every sprite is drawn on a small grid and upscaled x3 (nearest neighbour).
Ships face right; a mirrored "-l" copy faces left.
Tilted ships (nose up "u<deg>" / down "d<deg>") are rotated with RotSprite (Scale2x three
times, rotate, sample back) on a canvas padded by TILT_PAD pixels on every side, hull centred.
Their flames are rendered on the same canvas, so the mod lays both over the hull box alike.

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
    # anything else: shuttle
    "other": """
CCCCC.......
CPPCCCCCC...
CCCCCCCCCPC.
CPPCCCCCC...
CCCCC.......
""",
    # The names above are the first hulls (any agent can fly any of them); the ones below
    # are named after their shape. At most 20 columns: main.js EDGE keeps a 60 px hull inside.
    # frigate: twin booms joined by a spine
    "frigate": """
CCCCC..............
CGGCCCCCCCCC.......
.CCCCCCCCCCCCC.....
....CC......CCCPC..
CCCCCCCCCCCCCCCCCC.
....CC......CCCPC..
.CCCCCCCCCCCCC.....
CGGCCCCCCCCC.......
CCCCC..............
""",
    # hauler: a freighter with cargo pods above and below its spine
    "hauler": """
.GGGGGGGGGG........
.GCCGCCGCCG.CC.....
CCCCCCCCCCCCCCCC...
CCCCCCCCCCCCCCPPC..
CCCCCCCCCCCCCCCCCC.
.GCCGCCGCCG.CC.....
.GGGGGGGGGG........
""",
    # manta: a crescent wing, its tips swept forward
    "manta": """
.......CC........
.....CCGC........
...CCCCCC........
.CCCCCCCCCC......
CCCCCCCCCCCCPPCC.
.CCCCCCCCCC......
...CCCCCC........
.....CCGC........
.......CC........
""",
    # scout: a round pod with a probe
    "scout": """
..CCCCC.....
.CCCCPPCC...
CGCCCCPPCCC.
.CCCCCCCC...
..CCCCC.....
""",
    # lancer: a long thin hull with a spear nose
    "lancer": """
CCC.................
CGCCC...............
.CCCCCCCCCCCCPC.....
.CGGGGGGCCCCCCCCCCC.
.CCCCCCCCCCCCPC.....
CGCCC...............
CCC.................
""",
}

# Hull colors per agent: the body (C) and its stripes (G) are recolored, windows stay plum.
# Taken from the logos (LobeHub color SVGs): Kimi is a white "K" (dark mode) with a #027AFF dot,
# Antigravity a #3186FF arch fading into Google green, yellow and red at the top.
# The body may be a function (x, y, w, h) -> color for a gradient; stripes may be a list of
# colors, cycled over the G pixels. An optional third color replaces
# the plum windows, bridge and dome (P).
# The mod picks the color from the agent's app (main.js TINT), the hull shape stays random.
TINTS = {
    "claude": ((0xD9, 0x77, 0x57, 255), (0xF2, 0xB0, 0x8E, 255)),  # Claude orange
    "codex": ((0x74, 0xAA, 0x9C, 255), (0xB4, 0xD8, 0xCB, 255)),  # OpenAI green
    "kimi": ((0xF2, 0xF2, 0xF2, 255), (0x14, 0x14, 0x14, 255),
             (0x02, 0x7A, 0xFF, 255)),  # Kimi: white, black stripes like the "K", blue windows like the dot
    "agy": (lambda x, y, w, h: agy_body(x, y, w, h), (0x74, 0x9B, 0xFF, 255)),  # Antigravity
    "other": (PAL["C"], PAL["G"]),  # cream, the theme's own
}

def agy_body(x, y, w, h):
    """The Antigravity arch as a hull: blue below, the top fading from green (tail) through
    yellow to red (nose), like the logo's gradient; the lowest row a lighter blue."""
    blue, light = (0x31, 0x86, 0xFF, 255), (0x74, 0x9B, 0xFF, 255)
    if y >= h - 1:
        return light
    if y > (h - 1) * 0.4:
        return blue
    u = (x + 0.5) / w
    return (0x00, 0xB9, 0x5C, 255) if u < 0.4 else (0xFF, 0xE4, 0x32, 255) if u < 0.65 else (0xFC, 0x41, 0x3D, 255)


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
GGGGGGG
GGGGGWG
GGGGWWG
GGWGWGG
GGWWGGG
.GGGGG.
""",
}


def grid(text, tint=None):
    stripes = tint[1] if tint and isinstance(tint[1], list) else None
    pal = dict(PAL, C=tint[0], G=stripes[0] if stripes else tint[1]) if tint else PAL
    if tint and len(tint) > 2:
        pal["P"] = tint[2]
    k = 0
    rows = [r for r in text.strip("\n").split("\n")]
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w, len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == "G" and stripes:
                img.putpixel((x, y), stripes[k % len(stripes)])
                k += 1
            elif ch == "C" and callable(pal["C"]):
                img.putpixel((x, y), pal["C"](x, y, w, len(rows)))
            elif pal.get(ch):
                img.putpixel((x, y), pal[ch])
    return img


TILTS = (10, 20, 30)  # degrees, both ways; 0 is the plain sprite
TILT_PAD = 6  # grid pixels around the hull, so a 30 degree turn of the longest hull fits
FLAME_OF = {"claude": "claude", "kimi": "kimi", "other": "other", "frigate": "claude",
            "hauler": "claude", "manta": "kimi", "scout": "other", "lancer": "kimi"}  # main.js HULLS


def scale2x(img):
    w, h = img.size
    src = img.load()
    out = Image.new("RGBA", (w * 2, h * 2))
    dst = out.load()
    px = lambda x, y: src[min(max(x, 0), w - 1), min(max(y, 0), h - 1)]
    for y in range(h):
        for x in range(w):
            p = src[x, y]
            a, b, c, d = px(x, y - 1), px(x + 1, y), px(x - 1, y), px(x, y + 1)
            dst[2 * x, 2 * y] = a if c == a and c != d and a != b else p
            dst[2 * x + 1, 2 * y] = b if a == b and a != c and b != d else p
            dst[2 * x, 2 * y + 1] = c if d == c and d != b and c != a else p
            dst[2 * x + 1, 2 * y + 1] = d if b == d and b != a and d != c else p
    return out


def rotsprite(img, deg):
    """Rotate pixel art counterclockwise (nose up for a right-facing ship) without breaking lines."""
    big = scale2x(scale2x(scale2x(img))).rotate(deg, resample=Image.NEAREST)
    small = Image.new("RGBA", img.size)
    sp, bp = small.load(), big.load()
    for y in range(img.height):
        for x in range(img.width):
            sp[x, y] = bp[x * 8 + 4, y * 8 + 4]
    return small


def padded(img, at=(0, 0), size=None):
    """img on a transparent canvas the size of the padded hull, at `at` from the hull's top left."""
    w, h = size or img.size
    out = Image.new("RGBA", (w + 2 * TILT_PAD, h + 2 * TILT_PAD))
    out.alpha_composite(img, (TILT_PAD + at[0], TILT_PAD + at[1]))
    return out


def tilt_name(deg):
    return f"u{deg}" if deg > 0 else f"d{-deg}"


def save(img, path, mirror=False):
    big = img.resize((img.width * S, img.height * S), Image.NEAREST)
    big.save(path, optimize=True)
    if mirror:
        big.transpose(Image.FLIP_LEFT_RIGHT).save(str(path).replace(".png", "-l.png"), optimize=True)
    return big.size


EARTH = {
    "sea": (0x8C, 0x9B, 0xC4, 255),  # theme ANSI blue
    "sea_night": (0x4F, 0x55, 0x7A, 255),
    "land": (0xA9, 0xB5, 0x6E, 255),  # theme ANSI green
    "land_night": (0x5E, 0x63, 0x42, 255),
    "air": (0xA8, 0xB6, 0xDC, 255),  # theme bright blue, atmosphere rim
}


def _noise(seed, cell):
    """Smooth value noise on a coarse grid, bilinear between cells; returns f(x, y) -> 0..1."""
    rnd = random.Random(seed)
    table = {}

    def at(i, j):
        if (i, j) not in table:
            table[(i, j)] = rnd.random()
        return table[(i, j)]

    def f(x, y):
        gx, gy = x / cell, y / cell
        i, j = math.floor(gx), math.floor(gy)
        fx, fy = gx - i, gy - j
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        top = at(i, j) * (1 - fx) + at(i + 1, j) * fx
        bot = at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx
        return top * (1 - fy) + bot * fy

    return f


def station():
    """The home planet: a big Earth lit from the upper right, its centre placed just past the
    strip's left edge so only a slice of it shows."""
    r = 40
    w = h = 2 * r + 2
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    cx = cy = w / 2
    lx, ly = 0.5, -0.87
    big, fine = _noise(1304, 14), _noise(1309, 5)
    clouds = _noise(112, 7)
    bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
    for y in range(h):
        for x in range(w):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            d = math.hypot(dx, dy)
            if d > r:
                # thin atmosphere on the lit limb
                if d <= r + 1 and (dx * lx + dy * ly) / d > 0.15:
                    px[x, y] = EARTH["air"]
                continue
            s = (dx * lx + dy * ly) / r  # -1..1, positive = lit
            day = s > 0.05 or (s > -0.2 and (s + 0.2) * 16 / 0.25 > bayer[y % 4][x % 4] + 0.5)
            # sphere-ish texture lookup: squash toward the limb so continents wrap around
            k = 1 / max(0.35, math.sqrt(max(0.0, 1 - (d / r) ** 2)))
            u, v = cx + dx * k * 0.8, cy + dy * k * 0.8
            land = big(u, v) * 0.75 + fine(u, v) * 0.25 > 0.6
            lat = abs(dy) / r
            if lat > 0.86 or clouds(u * 0.6, v * 1.8) > 0.78:
                px[x, y] = PAL["C"] if day else EARTH["sea_night"]
            elif land:
                px[x, y] = EARTH["land"] if day else EARTH["land_night"]
            else:
                px[x, y] = EARTH["sea"] if day else EARTH["sea_night"]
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
    for tint, colors in TINTS.items():
        (out / "ships" / tint).mkdir(parents=True, exist_ok=True)
        for name, art in SHIPS.items():
            sizes[name] = save(grid(art, colors), out / "ships" / tint / f"ship-{name}.png", mirror=True)
    # Tilted hulls and, per hull, their flames placed as main.js does (tail overlap 1, centred).
    (out / "tilt").mkdir(parents=True, exist_ok=True)
    for name, art in SHIPS.items():
        hull = grid(art)
        for tint, colors in TINTS.items():
            base = padded(grid(art, colors))
            for deg in TILTS:
                for d in (deg, -deg):
                    save(rotsprite(base, d), out / "ships" / tint / f"ship-{name}-{tilt_name(d)}.png", mirror=True)
        for i, fart in enumerate(FLAMES[FLAME_OF[name]]):
            flame = grid(fart)
            at = (-flame.width + 1, (hull.height - flame.height) // 2)
            base = padded(flame, at, hull.size)
            for deg in TILTS:
                for d in (deg, -deg):
                    save(rotsprite(base, d), out / "tilt" / f"flame-{name}-{i}-{tilt_name(d)}.png", mirror=True)
    for name, frames in FLAMES.items():
        for i, art in enumerate(frames):
            sizes[f"flame-{name}-{i}"] = save(grid(art), out / f"flame-{name}-{i}.png", mirror=True)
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
