"""Generate the gallery poster (preview.png) for Pixel Flotilla.

Built only from real assets: the window background (mods/pixel-flotilla/art/bg.png)
and a real demo-mode screenshot of the window (screenshot.png, 1920 px wide, fleet
strip at y 1018-1126). The strip is cut out and upscaled x3 with nearest neighbour.

Usage: python3 -I tools/gen_preview.py screenshot.png preview.png
"""
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

shot_path, out = sys.argv[1:3]
repo = Path(__file__).resolve().parent.parent
W, H = 2560, 1600
CREAM = (0xEE, 0xE1, 0xB4)
GOLD = (0xDC, 0xB8, 0x60)
PLUM_DEEP = (0x3A, 0x26, 0x31)
SHADOW = (0x24, 0x17, 0x1E)
RED = (0xD9, 0x7A, 0x6C)



def font_file(pattern):
    """Path of an installed font (fontconfig), e.g. Noto Sans Mono ExtraBold."""
    return subprocess.run(["fc-match", "-f", "%{file}", pattern], capture_output=True, text=True, check=True).stdout


FONT = font_file("Noto Sans Mono:style=ExtraBold")
FONT_R = font_file("Noto Sans Mono:style=SemiBold")


def pixel_text(text, size, scale, color, font=FONT, shadow=None):
    """Render text without antialiasing at a small size, then scale up with
    nearest neighbour, so it reads as pixel type next to the sprites."""
    f = ImageFont.truetype(font, size)
    l, t, r, b = f.getbbox(text)
    im = Image.new("RGBA", (r - l + 2, b - t + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.fontmode = "1"
    if shadow:
        d.text((1 - l, 1 - t), text, font=f, fill=shadow)
    d.text((-l, -t), text, font=f, fill=color)
    return im.resize((im.width * scale, im.height * scale), Image.NEAREST)


canvas = Image.new("RGB", (W, H), PLUM_DEEP)
bg = Image.open(f"{repo}/mods/pixel-flotilla/art/bg.png").convert("RGB")
canvas.paste(bg, (0, 0))

shot = Image.open(shot_path).convert("RGB")

# Hero: the real fleet strip from the screenshot, 3x, nearest neighbour.
BAND_TOP, BAND_H = 1018, 108
strip = shot.crop((0, BAND_TOP, 854, BAND_TOP + BAND_H))
strip = strip.resize((strip.width * 3, strip.height * 3), Image.NEAREST).crop((0, 0, W, BAND_H * 3))
sy = H - strip.height
d = ImageDraw.Draw(canvas)
d.rectangle((0, sy - 12, W, sy - 1), fill=SHADOW)
d.rectangle((0, sy - 6, W, sy - 1), fill=GOLD)
canvas.paste(strip, (0, sy))

# Inset: the whole real window, so it is clearly a Herdr layout.
iw = 1100
inset = shot.resize((iw, round(shot.height * iw / shot.width)), Image.LANCZOS)
ix, iy = W - iw - 110, 110
d.rectangle((ix + 18, iy + 18, ix + iw + 18 + 6, iy + inset.height + 18 + 6), fill=SHADOW)
d.rectangle((ix - 6, iy - 6, ix + iw + 5, iy + inset.height + 5), fill=CREAM)
canvas.paste(inset, (ix, iy))

# Headline and one line of what it does.
x0 = 120
y = 470
for line in ("YOUR CODING", "AGENTS, AS A", "PIXEL FLEET."):
    t = pixel_text(line, 22, 6, CREAM, shadow=SHADOW)
    canvas.paste(t, (x0, y), t)
    y += t.height + 18
y += 30
for line, col in (("Ships fly while agents work,", CREAM), ("flash red when one needs you,", RED), ("and dock home when done.", GOLD)):
    t = pixel_text(line, 14, 3, col, font=FONT_R, shadow=SHADOW)
    canvas.paste(t, (x0 + 4, y), t)
    y += t.height + 10

tag = pixel_text("PIXEL FLOTILLA  /  a Herdr layout", 12, 3, GOLD, font=FONT_R, shadow=SHADOW)
canvas.paste(tag, (x0 + 4, 110), tag)

canvas.save(out, optimize=True)
