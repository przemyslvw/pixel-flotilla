"""Generate Matrix Falls' art: the glyph font, the window background and the agent figures.

All original pixel art. The glyphs are 5x7 katakana and digits, mirrored, in a 6x8 cell. In the
font they sit on A-Z, a-z and 0-9, so without the font the falls are still columns of code.

Usage: python3 -P tools/gen_matrix.py mods/matrix-falls     (needs Pillow and fontTools)
"""
import math
import random
import string
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image

FAMILY = "Matrix Falls Kana"
CELL_W, CELL_H = 6, 8

# Rows top to bottom, 5 bits each, as read normally; mirrored when drawn.
KANA = """
1f 01 05 06 04 04 08|01 02 04 0c 14 04 04|04 1f 11 01 01 02 04|00 1f 04 04 04 1f 00
02 1f 02 06 0a 12 02|08 1f 09 09 09 11 13|04 1f 04 1f 04 04 04|00 0f 09 11 01 02 0c
08 0f 12 02 02 02 04|00 1f 01 01 01 1f 00|0a 1f 0a 0a 02 04 08|00 18 01 19 01 02 1c
00 1f 01 02 04 0a 11|08 1f 09 0a 08 08 07|11 11 09 01 01 02 0c|00 0f 09 15 03 02 0c
02 1c 04 1f 04 04 08|15 15 15 01 01 02 04|0e 00 1f 04 04 04 08|08 08 08 0c 0a 08 08
04 04 1f 04 04 08 10|00 0e 00 00 00 00 1f|04 1f 02 04 0e 15 04|00 0a 0a 0a 09 11 11
10 10 1f 10 10 10 0f|00 1f 01 01 01 02 0c|04 1f 04 04 15 15 04|00 1f 01 01 0a 04 02
0e 01 0e 01 0e 01 00|00 1f 04 1f 04 04 07|08 1f 09 0a 08 08 08|1f 01 1f 01 01 1f 00
0e 00 1f 01 01 02 04|04 14 14 14 15 15 16|00 1f 11 11 11 1f 00|1f 11 11 01 01 02 0c
0e 11 13 15 19 11 0e|04 0c 04 04 04 04 0e|0e 11 01 02 04 08 1f|1f 02 04 02 01 11 0e
1f 01 02 04 08 08 08|0e 11 11 0e 11 11 0e|0e 11 11 0f 01 02 0c|1f 01 02 04 08 10 1f
00 04 04 00 04 04 00|00 00 1f 00 1f 00 00|00 04 15 0e 15 04 00|00 04 04 1f 04 04 00
"""


def bits(word):
    return [[(int(row, 16) >> i) & 1 for i in range(5)] for row in word.split()]  # bit 0 first: mirrored


GLYPHS = [bits(w) for line in KANA.strip().splitlines() for w in line.split("|")]


def font(path):
    chars = string.ascii_uppercase + string.ascii_lowercase + string.digits
    names, cmap, glyf = [".notdef", "space"], {32: "space"}, {}
    for n in names:
        glyf[n] = TTGlyphPen(None).glyph()
    for i, ch in enumerate(chars):
        pen = TTGlyphPen(None)
        for y, row in enumerate(GLYPHS[i % len(GLYPHS)]):
            x = 0
            while x < 5:  # one rectangle per run of pixels
                if not row[x]:
                    x += 1
                    continue
                end = x
                while end < 5 and row[end]:
                    end += 1
                l, r, t = x * 100 + 50, end * 100 + 50, (7 - y) * 100
                pen.moveTo((l, t))
                for p in ((r, t), (r, t - 100), (l, t - 100)):
                    pen.lineTo(p)
                pen.closePath()
                x = end
        name = f"g{ord(ch)}"
        names.append(name)
        cmap[ord(ch)] = name
        glyf[name] = pen.glyph()
    fb = FontBuilder(CELL_H * 100, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics({n: (CELL_W * 100, 50) for n in names})
    fb.setupHorizontalHeader(ascent=700, descent=-100)
    # Herdr's font loader skips a font without a full and a PostScript name
    fb.setupNameTable({"familyName": FAMILY, "styleName": "Regular", "fullName": FAMILY,
                       "psName": FAMILY.replace(" ", "") + "-Regular"})
    fb.setupOS2(sTypoAscender=700, sTypoDescender=-100, sTypoLineGap=0, usWinAscent=700, usWinDescent=100)
    fb.setupPost(isFixedPitch=1)
    fb.font["head"].created = fb.font["head"].modified = 3849984000  # same bytes on every run
    fb.font.recalcTimestamp = False
    fb.save(path)


# The agent: k hair, h its shine, f face, s its shadow, B glasses, g glint, w shirt, j suit, l lapel,
# t tie, e earpiece.
AGENT = """
......kkkkkk......
....kkkkkkkkkk....
....khhhhkkkkk....
....kffffffffk....
....ffffffffff....
...BBBBBBBBBBBB...
...fBgBBffBgBBf...
....BBBBffBBBB....
....ffffssffff....
....fffffffffe....
.....ffssssff.e...
......ffffff.e....
.....lwffffwl.....
...jjjlwttwljjj...
..jjjjjlttljjjjj..
.jjjjjjlttljjjjjj.
.jjjjjjjttjjjjjjj.
""".strip().splitlines()

# The woman of the crew: a big mass of black curls left and right. The left half; the right mirrors it.
WOMAN = [half + half[::-1] for half in """
.....kkhhkkk
...kkhkkkhkk
..khkkhhkkhk
.kkkhkkkhkkk
.khhkkhkkfff
kkkkhkkhffff
khkkkhkBBBBB
kkhhkkkfBBBf
khkkhkhfffff
.kkhkkkffffs
kkhkkhkkfftt
.khkhkkhkfff
kkhkkhkkkkss
.khkhkkhjjff
..kkhkkjjjlf
..khkkjjjjjl
...kkjjjjjjj
""".split()]
FIGURES = {"agent": AGENT, "woman": WOMAN}

TINTS = {  # light (face), mid (tie, outline)
    "claude": ("#ffc9a3", "#ff8a4c"),
    "codex": ("#c9fff0", "#3fe0c0"),
    "kimi": ("#ffffff", "#5cb8ff"),
    "agy": ("#bcd0ff", "#4d86ff"),
    "other": ("#d2ffb8", "#8fe84a"),
    "blocked": ("#ff8f98", "#ff4d5e"),
    "mono": ("#5df093", "#35f07a"),  # the falls' own green
}


def rgb(h, k=1.0):
    return tuple(round(int(h[i:i + 2], 16) * k) for i in (1, 3, 5))


def figure(art, light, mid, glint):
    w, h = len(art[0]), len(art)
    assert all(len(r) == w for r in art)
    pal = {"k": rgb(mid, .3), "h": rgb(mid, .5), "f": rgb(light), "s": rgb(light, .62), "B": (2, 6, 4),
           "g": rgb(light) if glint else (2, 6, 4), "w": rgb(light, .8), "j": rgb(mid, .3),
           "l": rgb(mid, .55), "t": rgb(mid), "e": rgb(light, .8)}
    img = Image.new("RGBA", (w + 2, h + 1))  # one pixel of outline: left, right and top
    if art is WOMAN:  # black hair: darker than the men's, its curls drawn by the light on them
        pal |= {"k": rgb(mid, .07), "h": rgb(mid, .5), "g": pal["B"], "t": rgb(mid, .3), "f": rgb(light, .75), "s": rgb(light, .5)}
        if glint:
            art = [r.replace("BBBBBBBBBB", "BgBBBBBgBB") for r in art]
            pal["g"] = rgb(light)
    solid = lambda x, y: 0 <= x < w and 0 <= y < h and art[y][x] != "."
    for y in range(-1, h):
        for x in range(-1, w + 1):
            if solid(x, y):
                img.putpixel((x + 1, y + 1), (*pal[art[y][x]], 255))
            elif any(solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                img.putpixel((x + 1, y + 1), (*rgb(mid, .45), 150))
    # The lower part dissolves into the falls: ever more pixels missing, in whole columns like code
    rnd = random.Random(7)
    for x in range(img.width):
        end = img.height - rnd.randrange(0, 4)
        for y in range(img.height):
            r, g, b, a = img.getpixel((x, y))
            k = 0 if y >= end else min(1, (img.height + 2 - y) / 6)
            img.putpixel((x, y), (r, g, b, round(a * k)))
    return img.resize((img.width * 6, img.height * 6), Image.NEAREST)


def background(path):
    """Dim columns of code on a 640x360 grid, with an agent's face showing through at the right."""
    w, h, rnd = 640, 360, random.Random(1999)
    img = Image.new("RGB", (w, h), (3, 10, 6))
    k, ox, oy = 15, 345, 106  # the face: pixels of AGENT this big, from here
    tone = {"f": 1.0, "s": .55, "w": 1.0, "t": .8, "h": .5, "k": .2, "l": .55, "j": .3, "B": 0, "g": .9, "e": 1}
    for cx in range(0, w, CELL_W):
        head, run = rnd.randrange(-20, 45), rnd.randrange(12, 34)
        for cy in range(0, h, CELL_H):
            d = (head - cy // CELL_H) % 46
            v = max(0.0, 1 - d / run) * .5 + .05
            fx, fy = (cx + 3 - ox) // k, (cy + 4 - oy) // k
            if 0 <= fy < len(AGENT) and 0 <= fx < len(AGENT[0]) and AGENT[fy][fx] != ".":
                v = tone[AGENT[fy][fx]] * (.62 + .25 * rnd.random()) + .02
            v *= .55 + .45 * math.sin(math.pi * min(1, (cy + 60) / h))
            c = (180, 255, 200) if d == 0 and v > .3 else (round(20 * v), round(30 + 165 * v), round(12 + 66 * v))
            if v < .06:
                continue
            for y, row in enumerate(rnd.choice(GLYPHS)):
                for x, on in enumerate(row):
                    if on and cx + x < w and cy + y < h:
                        img.putpixel((cx + x, cy + y), c)
    img.resize((w * 4, h * 4), Image.NEAREST).save(path, optimize=True)


def main():
    out = Path(sys.argv[1])
    (out / "art").mkdir(parents=True, exist_ok=True)
    (out / "fonts").mkdir(exist_ok=True)
    font(out / "fonts" / "MatrixFallsKana.ttf")
    background(out / "art" / "bg.png")
    for name, (light, mid) in TINTS.items():
        for who, art in FIGURES.items():
            for n in (0, 1):
                figure(art, light, mid, n).save(out / "art" / f"{who}-{name}-{n}.png", optimize=True)


main()
