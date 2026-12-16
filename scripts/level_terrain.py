"""Rebuild from the repaired Mapzen tiles in git. Run from repository root."""
import io
import json
import subprocess
from pathlib import Path

import contourpy
import numpy as np
from PIL import Image

BASE = 'b2e1744ff30d658dafb667c8b87767d27eacffbb'
areas = json.loads(Path('data/level-areas.json').read_text())
targets = {}


def project(points, n):
    lon, lat = np.array(points).T
    return np.column_stack(((lon + 180) / 360, (1 - np.arcsinh(
        np.tan(np.radians(lat))) / np.pi) / 2)) * n


def distance(ring, x, y):
    inside = np.zeros(x.shape, bool)
    dist = np.full(x.shape, np.inf)
    for (a, b), (c, d) in zip(ring, ring[1:]):
        dx, dy = c-a, d-b
        t = np.clip(((x-a)*dx + (y-b)*dy)/(dx*dx+dy*dy), 0, 1)
        dist = np.minimum(dist, np.hypot(x-a-t*dx, y-b-t*dy))
        if dy:
            inside ^= ((b > y) != (d > y)) & (x < a + (y-b)*dx/dy)
    return np.where(inside, -dist, dist)


def contours(h, x, y, n):
    lon = x / n * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi*(1-2*y/n))))
    gen = contourpy.contour_generator(x=lon, y=lat, z=h/256)
    features = []
    for level in range(int(h.min()/1280)*5, int(h.max()/256)+1, 5):
        lines = [line.round(7).tolist() for line in gen.lines(level) if len(line)>2]
        if lines:
            features.append(dict(type='Feature', properties=dict(m=level),
                                 geometry=dict(type='MultiLineString', coordinates=lines)))
    Path('data/contours.geojson').write_text(json.dumps(
        dict(type='FeatureCollection', features=features), separators=(',', ':')))


def rebuild(z):
    n = 256 << z
    scale = 40075017 * np.cos(np.radians(37.558)) / n
    start, end = project([[126.993, 37.562], [127.005, 37.554]], n).astype(int)
    left, top = start // 256
    right, bottom = end // 256
    original = np.zeros(((bottom-top+1)*256, (right-left+1)*256), dtype=int)
    tiles = {}
    for i in range(left, right+1):
        for j in range(top, bottom+1):
            path = Path(f'terrain/{z}/{i}/{j}.png')
            raw = subprocess.check_output(['git', 'show', f'{BASE}:{path}'])
            rgb = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'), dtype=int)
            row, col = (j-top)*256, (i-left)*256
            box = np.s_[row:row+256, col:col+256]
            original[box] = rgb @ [65536, 256, 1] - 32768*256
            tiles[path] = box, raw
    h = original.copy()
    y, x = np.indices(h.shape)
    x, y = x + left*256 + .5, y + top*256 + .5
    changed = np.zeros(h.shape, bool)
    for name, points in areas.items():
        dist = distance(project(points, n), x, y)*scale
        samples = original[dist <= 0]
        target = targets.setdefault(name, round(np.median(samples)))
        # Keep interpolation across edge pixels level, then taper into the hillside.
        t = np.clip((dist - 1.25*scale) / (33 if name == '대운동장' else 22), 0, 1)
        mask = t < 1
        assert not np.any(changed & mask)
        changed |= mask
        h[mask] = np.rint(target + (original-target)*t*t*(3-2*t))[mask]
        assert np.all(h[dist <= 0] == target)
        print(z, name, len(samples), samples.min()/256, samples.max()/256, '=>', target/256)
    assert np.array_equal(h[~changed], original[~changed])
    for path, (box, raw) in tiles.items():
        if np.array_equal(h[box], original[box]):
            assert path.read_bytes() == raw
            continue
        rgb = (h[box][..., None] + 32768*256) >> [16, 8, 0]
        Image.fromarray((rgb & 255).astype('uint8')).save(path)
    if z == 15:
        a, b = start - [left*256, top*256]
        c, d = end - [left*256, top*256]
        contours(h[b:d,a:c], x[0,a:c], y[b:d,0], n)


for zoom in [15, 14]:
    rebuild(zoom)
