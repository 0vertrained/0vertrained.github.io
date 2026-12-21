"""Brings each edited land strip back to the exposure of the strip it was made from.

Usage: python3 -I match.py <edited-dir> <originals-dir> <out-dir>

An image model asked to add something to a photograph, such as snow on the far range, tends to pull the whole
picture toward its other reference: a night frame edited with a daylight master comes back lighter. The land
below the far range is not meant to change at all, so its tones in the original say what the edited frame's
tones should be. For each channel, the 10th, 50th and 90th percentiles of the lower half of the edited strip are
mapped onto the same percentiles of the original, with straight lines between them, a line from black to the
first, and above the last the upper slope carried on, unless that would run past white: then the line bends to
meet white instead, so a brightened frame keeps its highlights rather than clipping them to a flat colour. The
whole strip goes through that curve. Whatever was added above, the snow among it, is darkened or lightened with
the land it stands over. Strips are matched by file name and written under the same name, ready
for lock.py.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

edited_dir, originals_dir, out_dir = sys.argv[1:4]
os.makedirs(out_dir, exist_ok=True)

POINTS = (10, 50, 90)
LAND_FROM = 0.5  # the lower half of the strip: the foothills and the town, below the far range


def sample(img):
    """The land the curve is fitted on, every fourth pixel of the lower half: plenty for percentiles."""
    h = img.shape[0]
    return img[int(h * LAND_FROM)::4, ::4].reshape(-1, 3)


def curve(src, dst):
    """A piecewise-linear map through the matched percentiles, from black, and never past white."""
    xs, ys = np.asarray(src, dtype=np.float64), np.asarray(dst, dtype=np.float64)
    xs[0] = max(xs[0], 1.0)
    for i in range(1, len(xs)):
        xs[i] = max(xs[i], xs[i - 1] + 1.0)
    xs[-1] = min(xs[-1], 254.0)
    hi = min((ys[-1] - ys[-2]) / (xs[-1] - xs[-2]), (255.0 - ys[-1]) / (255.0 - xs[-1]))

    def apply(v):
        out = np.interp(v, xs, ys)
        out = np.where(v < xs[0], v * ys[0] / xs[0], out)
        return np.where(v > xs[-1], ys[-1] + (v - xs[-1]) * hi, out)

    return apply


report = {}
for name in sorted(f for f in os.listdir(edited_dir) if f[:2].isdigit() and f.endswith(".png")):
    edited = np.asarray(Image.open(os.path.join(edited_dir, name)).convert("RGB")).astype(np.float32)
    original = np.asarray(Image.open(os.path.join(originals_dir, name)).convert("RGB")).astype(np.float32)
    a, b = sample(edited), sample(original)
    out = np.empty_like(edited)
    report[name] = {}
    for c, channel in enumerate("rgb"):
        src = np.percentile(a[:, c], POINTS)
        dst = np.percentile(b[:, c], POINTS)
        out[..., c] = curve(src, dst)(edited[..., c])
        report[name][channel] = {"edited": [round(float(v), 1) for v in src], "original": [round(float(v), 1) for v in dst]}
    Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(out_dir, name))
    shift = np.mean([report[name][ch]["original"][1] - report[name][ch]["edited"][1] for ch in "rgb"])
    print(f"{name:28s} median land moved {shift:+.1f} levels")

json.dump(report, open(os.path.join(out_dir, "match-report.json"), "w"), indent=1)
