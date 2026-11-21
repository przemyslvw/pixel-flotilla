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
    # xwing: wings swept out from the rear, long cannons along the wingtips, a long nose
    "xwing": """
...CCCCCCCCG........
...CGGC.............
....CCCC............
....CCCCC...........
GGCCCCCCCCCCCCCCPPC.
....CCCCC...........
....CCCC............
...CGGC.............
...CCCCCCCCG........
""",
    # tie: a round cockpit between two dark hexagonal solar panels
    "tie": """
..DDDDDDDDDD....
.DGGGGGGGGGGD...
..DDDDDDDDDD....
......CCC.......
.....GCCCPPC....
......CCC.......
..DDDDDDDDDD....
.DGGGGGGGGGGD...
..DDDDDDDDDD....
""",
    # falcon: a round freighter, forward mandibles and an offset cockpit
    "falcon": """
.....CCCCCC.........
...CCCCCCCCCC.......
..CCCCCCCCCCCCPCC...
..CCCCCCCCCC...CCC..
GGCCGGGGGCCC........
..DDCCCCCCCC...CCC..
..DDDDCCCCCCCCCC....
...DDCCCCCCCC.......
.....CCCCCC.........
""",
    # destroyer: a true wedge, the command tower aft
    "destroyer": """
CCCC................
CGGCCCCC............
CCCCCCCCCCCC........
CCCCCDDCCCCCCCCCC...
GCCCDPPDCCCCCCCCCCC.
CCCCCDDCCCCCCCCCC...
CCCCCCCCCCCC........
CGGCCCCC............
CCCC................
""",
    # ywing: two long engine nacelles aft, struts to a slim fuselage forward
    "ywing": """
GCCCCCCCCC..........
GCGGCCCCCC..........
......CC............
......CCCCCCCCC.....
.....CCCCCCCCCCCPPC.
......CCCCCCCCC.....
......CC............
GCGGCCCCCC..........
GCCCCCCCCC..........
""",
    # awing: a flat wedge between two engine pods, cannons on the pods
    "awing": """
CCCC.G..............
CCCCCCCC............
..CGGCCCCCC.........
..CCCCCCCCCCCPPCC...
..CGGCCCCCC.........
CCCCCCCC............
CCCC.G..............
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
            "hauler": "claude", "manta": "kimi", "scout": "other", "lancer": "kimi",
            "xwing": "kimi", "tie": "kimi", "falcon": "claude", "destroyer": "claude",
            "ywing": "claude", "awing": "kimi"}  # main.js HULLS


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
    # day: highlight, base, shade per material; the base tones are the theme's ANSI blue and green
    "sea": [(0xA4, 0xB3, 0xD8, 255), (0x8C, 0x9B, 0xC4, 255), (0x72, 0x7F, 0xAE, 255)],
    "shallow": [(0xB4, 0xC6, 0xD6, 255), (0x9C, 0xB0, 0xC8, 255), (0x80, 0x92, 0xB2, 255)],
    "land": [(0xBC, 0xC6, 0x80, 255), (0xA9, 0xB5, 0x6E, 255), (0x86, 0x91, 0x58, 255)],
    "forest": [(0x96, 0xA4, 0x60, 255), (0x80, 0x8F, 0x52, 255), (0x66, 0x72, 0x45, 255)],
    "sand": [(0xE0, 0xC8, 0x8A, 255), (0xCC, 0xB0, 0x74, 255), (0xA8, 0x8E, 0x60, 255)],
    "ice": [(0xFF, 0xF6, 0xDC, 255), (0xEE, 0xE1, 0xB4, 255), (0xC4, 0xBC, 0xA8, 255)],
    "cloud": [(0xFF, 0xF6, 0xDC, 255), (0xEE, 0xE1, 0xB4, 255), (0xC8, 0xBF, 0xA6, 255)],
    # night: one tone per material, plus the dusk band between night and day
    "night": {"sea": (0x3A, 0x3E, 0x5E, 255), "shallow": (0x40, 0x48, 0x64, 255),
              "land": (0x4C, 0x50, 0x38, 255), "forest": (0x42, 0x47, 0x32, 255),
              "sand": (0x5A, 0x50, 0x3E, 255), "ice": (0x5A, 0x58, 0x6E, 255),
              "cloud": (0x52, 0x50, 0x68, 255)},
    "dusk": (0x7A, 0x62, 0x80, 255),  # a plum glow along the terminator
    "air": [(0xC4, 0xD0, 0xEE, 255), (0xA8, 0xB6, 0xDC, 255)],  # atmosphere: inner and outer rim
}


def _noise3(seed, cell):
    """Smooth value noise in 3D, trilinear between lattice points; returns f(x, y, z) -> 0..1.
    Lattice values come from a hash, not a sequence, so any lookup order gives the same field:
    every frame of the turning planet samples the same surface."""

    def at(i, j, k):
        h = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (seed * 2654435761)
        h = (h ^ (h >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((h ^ (h >> 16)) & 0xFFFF) / 0xFFFF

    def f(x, y, z):
        gx, gy, gz = x / cell, y / cell, z / cell
        i, j, k = math.floor(gx), math.floor(gy), math.floor(gz)
        fx, fy, fz = gx - i, gy - j, gz - k
        fx, fy, fz = (t * t * (3 - 2 * t) for t in (fx, fy, fz))
        out = 0.0
        for di, wx in ((0, 1 - fx), (1, fx)):
            for dj, wy in ((0, 1 - fy), (1, fy)):
                for dk, wz in ((0, 1 - fz), (1, fz)):
                    out += at(i + di, j + dj, k + dk) * wx * wy * wz
        return out

    return f


PLANET_FRAMES = 48  # one turn a day, a frame every 30 minutes; time.js FRAMES must match
CITY = (0xF2, 0xC8, 0x6A, 255)  # warm city lights on the night side


# The real Earth: land from tools/earth-land.png (Natural Earth, tools/gen_earth_map.py), biomes
# from rough regions as ellipses (lat, lon, half height, half width in degrees), noise on the edges.
LAND_MAP = Path(__file__).with_name("earth-land.png")
DESERTS = [(23, 10, 9, 26), (25, 45, 8, 13), (30, 62, 5, 10), (27, 71, 3, 4), (41, 95, 5, 22),
           (-25, 133, 7, 14), (-24, 19, 5, 6), (31, -111, 5, 6), (-24, -69, 6, 2)]
FORESTS = [(-5, -62, 10, 14), (0, 22, 6, 10), (2, 112, 12, 16), (-5, 140, 4, 8), (60, 100, 8, 60),
           (58, 30, 6, 25), (55, -105, 8, 30), (38, -82, 7, 10), (25, 108, 6, 10), (-20, -45, 6, 6)]
GREENLAND = (72, -41, 13, 22)
CITIES = [  # big metros (lat, lon), lit on the night side
    (35.7, 139.7), (34.7, 135.5), (37.6, 127.0), (39.9, 116.4), (31.2, 121.5), (23.1, 113.3),
    (29.6, 106.5), (30.7, 104.1), (30.6, 114.3), (34.3, 108.9), (25.0, 121.5), (14.6, 121.0),
    (13.8, 100.5), (-6.2, 106.8), (-7.3, 112.7), (1.4, 103.8), (10.8, 106.7), (21.0, 105.8),
    (23.8, 90.4), (22.6, 88.4), (28.6, 77.2), (19.1, 72.9), (13.0, 77.6), (17.4, 78.5),
    (24.9, 67.0), (31.5, 74.3), (35.7, 51.4), (41.0, 29.0), (39.9, 32.9), (55.8, 37.6),
    (59.9, 30.3), (51.5, -0.1), (48.9, 2.4), (40.4, -3.7), (41.9, 12.5), (45.5, 9.2),
    (52.5, 13.4), (52.2, 21.0), (50.1, 19.9), (50.5, 30.5), (48.2, 16.4), (50.9, 4.4),
    (53.5, 10.0), (44.4, 26.1), (30.0, 31.2), (6.5, 3.4), (-4.3, 15.3), (-26.2, 28.0),
    (-1.3, 36.8), (9.0, 38.7), (24.7, 46.7), (25.2, 55.3), (33.3, 44.4), (40.7, -74.0),
    (34.1, -118.2), (41.9, -87.6), (29.8, -95.4), (43.7, -79.4), (19.4, -99.1), (25.8, -80.2),
    (37.8, -122.4), (47.6, -122.3), (33.7, -84.4), (38.9, -77.0), (32.8, -96.8), (45.5, -73.6),
    (-23.6, -46.6), (-22.9, -43.2), (-34.6, -58.4), (-12.1, -77.0), (4.7, -74.1), (-33.5, -70.7),
    (10.5, -66.9), (-33.9, 151.2), (-37.8, 145.0), (-31.9, 115.9), (-27.5, 153.0), (-36.9, 174.8),
]
# Where the map's longitude 0 sits: frame k shows the Earth at UTC k/PLANET_FRAMES of a day, with the
# noon meridian (180 - 360 * day) under the sun, which is SUN_LON degrees right of the disc's centre.
SUN_LON = 51  # atan2(SUN x, SUN z)
LON0 = 180 - SUN_LON


def _surface():
    """The home planet's surface as a function of a point on the unit sphere (x right, y down,
    z toward the viewer before turning) -> (material, cloud), plus its city lights as unit
    vectors. Materials: sea, shallow (near a coast), land, forest, sand, ice."""
    from PIL import ImageFilter

    land = Image.open(LAND_MAP).convert("L")
    near = land.filter(ImageFilter.GaussianBlur(2.5))  # coasts' shallow water
    lw, lh = land.size
    lpx, npx = land.load(), near.load()
    fine, edge, cl, wisp = _noise3(1309, 5), _noise3(77, 3), _noise3(112, 7), _noise3(518, 3)
    r = 40

    def bilinear(px, lat, lon):
        fx, fy = (lon + 180) % 360 * lw / 360 - 0.5, (90 - lat) * lh / 180 - 0.5
        i, j = math.floor(fx), math.floor(fy)
        tx, ty = fx - i, fy - j
        out = 0.0
        for di, wx in ((0, 1 - tx), (1, tx)):
            for dj, wy in ((0, 1 - ty), (1, ty)):
                out += px[(i + di) % lw, min(max(j + dj, 0), lh - 1)] * wx * wy
        return out / 255

    def inside(regions, lat, lon, wobble):
        for la, lo, hla, hlo in regions:
            dlon = (lon - lo + 180) % 360 - 180
            if (dlon / hlo) ** 2 + ((lat - la) / hla) ** 2 < 1 + wobble:
                return True
        return False

    def at(p):
        x, y, z = (c * r for c in p)
        lat = math.degrees(math.asin(max(-1.0, min(1.0, -p[1]))))
        lon = (math.degrees(math.atan2(p[0], p[2])) + LON0 + 180) % 360 - 180
        wob = (edge(x, y, z) - 0.5) * 0.9 + (fine(x * 2, y * 2, z * 2) - 0.5) * 0.5  # ragged region edges
        ground = bilinear(lpx, lat, lon) + (fine(x, y, z) - 0.5) * 0.25
        if ground > 0.5:
            if lat < -60 or lat > 80 or inside([GREENLAND], lat, lon, wob):
                mat = "ice"
            elif inside(DESERTS, lat, lon, wob):
                mat = "sand"
            elif inside(FORESTS, lat, lon, wob):
                mat = "forest"
            else:
                mat = "land"
        elif lat > 79 + wob * 6 or lat < -68 + wob * 4:
            mat = "ice"  # sea ice
        else:
            mat = "shallow" if bilinear(npx, lat, lon) > 0.22 else "sea"
        c = cl(x * 0.7, y * 1.8, z * 0.7) * 0.8 + wisp(x, y * 1.5, z) * 0.2  # streaky bands, ragged edges
        return mat, c > 0.72

    cities = []
    for la, lo in CITIES:
        lat, lon = math.radians(la), math.radians(lo - LON0)
        cities.append((math.cos(lat) * math.sin(lon), -math.sin(lat), math.cos(lat) * math.cos(lon)))
    return at, cities


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
SUN = (0.52, -0.74, 0.42)  # toward the sun: upper right, a little toward the viewer


def station(turn=0.0, surface=None):
    """The home planet: a big Earth lit from the upper right, its centre placed just past the
    strip's left edge so only a slice of it shows. `turn` (0..1) is how far it has spun: the
    surface moves left to right under a fixed sun, and city lights show on the night side.
    Lit by a 3D sun: each material in three tones (highlight, base, shade) with a narrow
    dither between them, a plum dusk band along the terminator, clouds casting a shadow
    down-left, a two-pixel atmosphere on the lit limb."""
    at, cities = surface or _surface()
    r = 40
    w = h = 2 * r + 2
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    cx = cy = w / 2
    n = math.sqrt(sum(c * c for c in SUN))
    lx, ly, lz = (c / n for c in SUN)
    a = 2 * math.pi * turn
    ca, sa = math.cos(a), math.sin(a)

    def sample(x, y):
        """(material, cloud, light) at pixel (x, y), or None off the disc."""
        dx, dy = x + 0.5 - cx, y + 0.5 - cy
        nx, ny = dx / r, dy / r
        q = 1 - nx * nx - ny * ny
        if q < 0:
            return None
        nz = math.sqrt(q)
        # the surface point under this pixel: turned back by `a` around the vertical axis
        p = (nx * ca - nz * sa, ny, nx * sa + nz * ca)
        mat, cloud = at(p)
        return mat, cloud, nx * lx + ny * ly + nz * lz

    grid = {(x, y): sample(x, y) for y in range(h) for x in range(w)}
    night = set()
    for y in range(h):
        for x in range(w):
            s = grid[(x, y)]
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            if s is None:
                d = math.hypot(dx, dy)
                lit = (dx * lx + dy * ly) / d
                if d <= r + 1.2 and lit > 0.05:
                    px[x, y] = EARTH["air"][1]
                elif d <= r + 2.2 and lit > 0.45 and (x + y) % 2 == 0:
                    px[x, y] = EARTH["air"][1]
                continue
            mat, cloud, light = s
            t = (BAYER[y % 4][x % 4] + 0.5) / 16 - 0.5  # -0.5..0.5, for narrow dithered edges
            lv = light + t * 0.08
            if cloud:
                mat = "cloud"
            elif lv > 0.12:
                # a cloud's shadow: the pixel up-right of here (toward the sun) is cloud
                up = grid.get((x + 1, y - 1)) or grid.get((x, y - 1))
                if up and up[1] and mat not in ("ice",):
                    lv = 0.1
            if lv > 0.78:
                px[x, y] = EARTH[mat][0]
            elif lv > 0.28:
                px[x, y] = EARTH[mat][1]
            elif lv > 0.05:
                px[x, y] = EARTH[mat][2]
            elif lv > 0.01:
                px[x, y] = EARTH["dusk"] if mat in ("sea", "shallow", "cloud", "ice") else EARTH["night"][mat]
            else:
                px[x, y] = EARTH["night"][mat]
                if mat in ("land", "forest", "sand"):
                    night.add((x, y))
            # a bright inner rim where the limb faces the sun
            if math.hypot(dx, dy) > r - 1.1 and light > 0.3:
                px[x, y] = EARTH["air"][0]
    # City lights: each city turned forward by `a`, on the near side and over dark land.
    for p in cities:
        nx, nz = p[0] * ca + p[2] * sa, -p[0] * sa + p[2] * ca
        if nz < 0.25:
            continue
        x, y = int(cx + nx * r), int(cy + p[1] * r)
        if (x, y) in night:
            px[x, y] = CITY
    return img


def moon(phase):
    """A small moon in one of 8 phases (0 new, 2 first quarter, 4 full, 6 last quarter), lit as
    seen from the northern hemisphere: waxing on the right, waning on the left. The dark side
    stays a faint disc, so a new moon is almost invisible against the sky. A dark outline keeps
    it apart from the cream clouds when it passes in front of the home planet."""
    r = 3.5
    n = 7
    img = Image.new("RGBA", (n + 2, n + 2), (0, 0, 0, 0))
    k = math.cos(2 * math.pi * phase / 8)
    lit_c, crater, dark = PAL["C"], (0xC9, 0xBC, 0x94, 255), PAL["P"]
    for y in range(n):
        for x in range(n):
            dx, dy = x + 0.5 - r, y + 0.5 - r
            if math.hypot(dx, dy) > r:
                continue
            half = math.sqrt(max(0.0, r * r - dy * dy))
            bias = 0.6 if k > 0.1 else 0.0  # a crescent two pixels wide, not one
            lit = dx > k * half - bias if phase <= 4 else dx < -k * half + bias
            if phase == 0:
                lit = False
            img.putpixel((x + 1, y + 1), (crater if (x, y) in ((2, 2), (4, 4), (3, 5)) else lit_c) if lit else dark)
    disc = img.copy()
    for y in range(n + 2):
        for x in range(n + 2):
            if disc.getpixel((x, y))[3]:
                continue
            near = any(0 <= x + i < n + 2 and 0 <= y + j < n + 2 and disc.getpixel((x + i, y + j))[3]
                       for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if near:
                img.putpixel((x, y), PAL["D"])
    return img


FAR = {
    "lit": (0x7A, 0x5A, 0x69, 255),  # smoke, as the comet's: dim against the plum sky
    "shade": (0x5A, 0x40, 0x4E, 255),
    "ring": (0x8C, 0x74, 0x58, 255),  # a muted gold
    "ring_shade": (0x6A, 0x56, 0x46, 255),
}


def far_planet():
    """A small, dim ringed planet far behind the fleet, lit from the upper right like the home
    planet. The ring's back half goes behind the body, its front half over it."""
    r, ra, rb, tilt = 4, 7.5, 2.4, -0.22
    w, h = 17, 11
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cx, cy = w / 2, h / 2
    lx, ly = 0.6, -0.8
    ct, st = math.cos(tilt), math.sin(tilt)
    bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

    def ring_at(dx, dy):
        u, v = dx * ct + dy * st, -dx * st + dy * ct  # into the ring's own axes
        e = (u / ra) ** 2 + (v / rb) ** 2
        return 0.62 <= e <= 1.0, v

    for y in range(h):
        for x in range(w):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            on_ring, v = ring_at(dx, dy)
            body = math.hypot(dx, dy) <= r
            if on_ring and (v > 0 or not body):  # front half, or the back half beside the body
                img.putpixel((x, y), FAR["ring"] if dx > -2 else FAR["ring_shade"])
            elif body:
                s = (dx * lx + dy * ly) / r
                lit = s > 0.1 or (s > -0.35 and (s + 0.35) * 16 / 0.45 > bayer[y % 4][x % 4] + 0.5)
                img.putpixel((x, y), FAR["lit"] if lit else FAR["shade"])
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
    (out / "station").mkdir(parents=True, exist_ok=True)
    surface = _surface()
    for i in range(PLANET_FRAMES):
        sizes["station"] = save(station(i / PLANET_FRAMES, surface), out / "station" / f"station-{i:02d}.png")
    (out / "moon").mkdir(parents=True, exist_ok=True)
    for i in range(8):
        sizes["moon"] = save(moon(i), out / "moon" / f"moon-{i}.png")
    sizes["far-planet"] = save(far_planet(), out / "far-planet.png")
    for i, (seed, r) in enumerate(((3, 9), (5, 6), (11, 4), (17, 7), (23, 3))):
        sizes[f"rock-{i}"] = save(asteroid(seed, r), out / f"rock-{i}.png")
    sizes["band"] = save(band_bg(), out / "band.png")
    for k, v in sorted(sizes.items()):
        print(f"{k}: {v[0]}x{v[1]}")


if __name__ == "__main__":
    main()
