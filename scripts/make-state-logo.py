#!/usr/bin/env python3
"""Make a round, transparent state-chapter logo for the national War Map.

Usage:
  python3 scripts/make-state-logo.py /workspace/ypa-logos-src/nc-source.jpg nc
  python3 scripts/make-state-logo.py SOURCE XX [--out-dir war_map/logos] [--no-list]

The source is a round seal (blue outer ring) on a white background, possibly with a
white margin. The script finds the outer edge of the seal, crops a square around it,
masks everything outside the circle to transparent, and writes
  war_map/logos/<xx>.png      (256x256)
  war_map/logos/<xx>@2x.png   (512x512)
It then adds <xx> to war_map/logos/logos.json, the list the War Map reads to decide
which states have a logo (states not in the list show no image).
Needs Pillow and numpy.
"""
import argparse, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(os.path.dirname(HERE), 'war_map', 'logos')

def content_mask(im):
    """True where the pixel is not (near-)white background. Transparent source pixels count as background."""
    rgba = np.asarray(im.convert('RGBA')).astype(int)
    rgb, a = rgba[..., :3], rgba[..., 3]
    white = (rgb.min(axis=2) >= 236) & (rgb.max(axis=2) - rgb.min(axis=2) <= 14)
    return (~white) & (a > 40)

def outer_edge_points(mask, n_rays=720):
    """Walk in from the image border along rays toward the centre; record the first content pixel on each ray."""
    h, w = mask.shape
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    rmax = math.hypot(w, h)
    pts = []
    for i in range(n_rays):
        t = 2 * math.pi * i / n_rays
        dx, dy = math.cos(t), math.sin(t)
        r = rmax
        while r > 0:
            x, y = int(round(cx + dx * r)), int(round(cy + dy * r))
            if 0 <= x < w and 0 <= y < h and mask[y, x]:
                # ignore rays that start on content at the very border only if... keep all
                pts.append((cx + dx * r, cy + dy * r))
                break
            r -= 0.5
    return np.array(pts)

def fit_circle(pts):
    """Algebraic least-squares circle fit, refined by dropping outliers (robust to stray specks)."""
    keep = np.ones(len(pts), bool)
    for _ in range(6):
        p = pts[keep]
        A = np.c_[2 * p[:, 0], 2 * p[:, 1], np.ones(len(p))]
        b = (p ** 2).sum(axis=1)
        cx, cy, c = np.linalg.lstsq(A, b, rcond=None)[0]
        r = math.sqrt(c + cx * cx + cy * cy)
        d = np.abs(np.hypot(pts[:, 0] - cx, pts[:, 1] - cy) - r)
        new = d < max(2.0, 0.01 * r)
        if new.sum() < 0.5 * len(pts) or (new == keep).all():
            keep = new if new.sum() >= 0.5 * len(pts) else keep
            break
        keep = new
    return cx, cy, r, int(keep.sum()), len(pts)

def circle_crop(im, cx, cy, r, size, ss=4):
    """Square crop centred on the circle, resized to size x size, circular alpha mask (supersampled)."""
    side = 2 * r
    # crop with float box; resize handles sub-pixel edges
    box = (cx - r, cy - r, cx + r, cy + r)
    src = im.convert('RGBA')
    # the circle may run past the image edge (seal touching the border): pad with transparency first
    pad = int(math.ceil(max(0, -box[0], -box[1], box[2] - src.width, box[3] - src.height))) + 1
    if pad:
        padded = Image.new('RGBA', (src.width + 2 * pad, src.height + 2 * pad), (0, 0, 0, 0))
        padded.paste(src, (pad, pad))
        src = padded
        box = tuple(v + pad for v in box)
    big = src.resize((size * ss, size * ss), Image.LANCZOS, box=box)
    mask = Image.new('L', (size * ss, size * ss), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * ss - 1, size * ss - 1), fill=255)
    a = big.getchannel('A')
    big.putalpha(Image.fromarray(np.minimum(np.asarray(a), np.asarray(mask)).astype(np.uint8)))
    return big.resize((size, size), Image.LANCZOS)

def update_list(out_dir, code):
    path = os.path.join(out_dir, 'logos.json')
    data = {'logos': []}
    if os.path.exists(path):
        with open(path) as f:
            data = json.load(f)
    s = set(data.get('logos', [])) | {code}
    data['logos'] = sorted(s)
    with open(path, 'w') as f:
        json.dump(data, f, indent=1)
        f.write('\n')
    return path

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('source')
    ap.add_argument('code', help='two-letter postal code, e.g. nc')
    ap.add_argument('--out-dir', default=DEFAULT_OUT)
    ap.add_argument('--no-list', action='store_true', help='do not update logos.json')
    ap.add_argument('--inset', type=float, default=0.0, help='shrink the circle by this many source pixels (default 0)')
    a = ap.parse_args()
    code = a.code.lower()
    if len(code) != 2 or not code.isalpha():
        sys.exit('code must be a two-letter postal code')
    im = Image.open(a.source)
    mask = content_mask(im)
    pts = outer_edge_points(mask)
    cx, cy, r, used, total = fit_circle(pts)
    r -= a.inset
    os.makedirs(a.out_dir, exist_ok=True)
    p1 = os.path.join(a.out_dir, code + '.png')
    p2 = os.path.join(a.out_dir, code + '@2x.png')
    circle_crop(im, cx, cy, r, 256).save(p1, optimize=True)
    circle_crop(im, cx, cy, r, 512).save(p2, optimize=True)
    print(f'{code}: source {im.size[0]}x{im.size[1]}, circle centre ({cx:.1f}, {cy:.1f}), radius {r:.1f}px ({used}/{total} edge points used)')
    print('wrote', p1, 'and', p2)
    if not a.no_list:
        print('updated', update_list(a.out_dir, code))

if __name__ == '__main__':
    main()
