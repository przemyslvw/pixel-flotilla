#!/usr/bin/env python3
"""Bake the home planet's land mask: tools/earth-land.png, 360x180 equirectangular (a pixel per
degree, x from 180W, y from 90N), grey = share of the pixel that is land (antialiased coasts).

Source: Natural Earth 1:110m land polygons, public domain (naturalearthdata.com):
  curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson
  python3 tools/gen_earth_map.py ne_110m_land.geojson

The mask is committed, so tools/gen_sprites.py needs neither the network nor this script."""

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

W, H, OVER = 360, 180, 4  # a pixel per degree, drawn 4x larger and scaled down for soft coasts


def main(src):
    data = json.loads(Path(src).read_text())
    big = Image.new("L", (W * OVER, H * OVER), 0)
    draw = ImageDraw.Draw(big)

    def ring(coords):
        return [((lon + 180) * OVER, (90 - lat) * OVER) for lon, lat in coords]

    for feat in data["features"]:
        geom = feat["geometry"]
        polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        for poly in polys:
            draw.polygon(ring(poly[0]), fill=255)
            for hole in poly[1:]:
                draw.polygon(ring(hole), fill=0)
    out = Path(__file__).with_name("earth-land.png")
    big.resize((W, H), Image.BOX).save(out, optimize=True)
    print(out, out.stat().st_size, "bytes")


if __name__ == "__main__":
    main(sys.argv[1])
