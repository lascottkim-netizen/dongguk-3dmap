#!/usr/bin/env python3
"""Repair two isolated no-data artifacts in the shipped Mapzen Terrarium tiles.

This is interpolation across corrupt pixels, not a higher-resolution survey.
Run with --check to verify the committed tiles without changing them.
"""

from argparse import ArgumentParser
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
STRIPE = ROOT / "terrain/15/27943/12691.png"
SPECKS = ROOT / "terrain/14/13972/6346.png"


def elevation(rgb):
    r, g, b = rgb
    return r * 256 + g + b / 256 - 32768


def encode(height):
    value = round((height + 32768) * 256)
    return value // 65536, value // 256 % 256, value % 256


def repair():
    image = Image.open(STRIPE).convert("RGB")
    assert image.size == (256, 256)
    assert all(elevation(image.getpixel((210, y))) < -1000 for y in range(256))
    for y in range(256):
        left = elevation(image.getpixel((209, y)))
        right = elevation(image.getpixel((211, y)))
        assert 0 < left < 500 and 0 < right < 500
        image.putpixel((210, y), encode((left + right) / 2))
    image.save(STRIPE)

    image = Image.open(SPECKS).convert("RGB")
    bad = [(x, y) for y in range(256) for x in range(256)
           if elevation(image.getpixel((x, y))) < -1000]
    assert len(bad) == 17, f"Unexpected artifact count: {len(bad)}"
    for x, y in bad:
        neighbors = [elevation(image.getpixel((xx, yy)))
                     for yy in range(max(0, y - 2), min(256, y + 3))
                     for xx in range(max(0, x - 2), min(256, x + 3))
                     if elevation(image.getpixel((xx, yy))) > 0]
        assert len(neighbors) >= 3
        neighbors.sort()
        image.putpixel((x, y), encode(neighbors[len(neighbors) // 2]))
    image.save(SPECKS)
    return 256 + len(bad)


def check():
    stripe = Image.open(STRIPE).convert("RGB")
    specks = Image.open(SPECKS).convert("RGB")
    assert all(0 < elevation(stripe.getpixel((210, y))) < 500 for y in range(256))
    assert all(elevation(rgb) > -1000 for rgb in specks.getdata())
    return "No severe no-data artifacts in the two repaired tiles"


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    print(check() if args.check else f"Repaired {repair()} corrupt pixels")
