"""Puts the film together: one day in Santa Fe, three projects and what each one showed, without sound.

The wall, the letters and the light are the site's own engine (wall.html), the words and Switchyard's board are the site's
own type (words.html), the screens are recordings of the real apps (screens.py), and the hours between the projects are
three generated time-lapses, each made to start and end on the engine's own picture of the land (README.md).

Usage: python3 film.py FOLDER [--only wide|tall] [--at 60,300,...]
FOLDER holds dawn.mp4, clouds.mp4, dusk.mp4 and screens/. The films go there as film-wide.mp4 and film-tall.mp4; with --at,
only pictures of those frames do. The site must be served; SITE_URL overrides the default. Needs ffmpeg, opencv and playwright.
"""
import argparse
import base64
import json
import math
import os
import pathlib
import subprocess

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE_URL", "http://127.0.0.1:8123/")
CHROME = os.environ.get("CHROMIUM_PATH")
RATE = 30
DAY = "2026-12-26T{}:00-07:00"
ABOVE = 150  # rows of a wall's picture above the parapet, for the letters
BELOW = 250  # and below it, as far as their shadows reach
STEPS = 36  # frames a word takes to rise

# Where everything is in each shape of the film. `parapet`: while something hangs on the wall. `open`: where the wall
# goes when it makes way; on the tall one its top stays in the picture. `lift`: how far the land moves up behind it.
SHAPES = {
    "wide": dict(size=(1920, 1080), left=0, parapet=470, open=1110, lift=200, ratio=4 / 3, cap=118, last=168, most=1500, screen=(1010, 530, 800, 500)),
    "tall": dict(size=(1080, 1350), left=470, parapet=430, open=1056, lift=200, ratio=1.5, cap=96, last=150, most=960, screen=(60, 672, 960, 600)),
}

# The film, in seconds. Each line stays from its first number to its second.
SCENES = [
    dict(word="ENSEMBLE", at="02:10", long=8.7, night=True, note="Real runs, played back from their own logs",
         lines=[(0.35, 2.75, "I built a team of AI agents, one for each role."), (2.95, 5.7, "Then I gave one agent the same 11 jobs."), (5.9, 8.7, "Same score.<br>A quarter of the cost.")]),
    dict(word="CADUCEUS", at="10:40", long=6.0, note="The real app. The patients are made up",
         lines=[(0.0, 2.3, "This one drafts insurance approvals."), (2.5, 6.0, "Every judgment opens the sentence behind it.")]),
    dict(word="SWITCHYARD", at="12:00", long=7.2, note="Five models on the same 82 prompts",
         lines=[(0.0, 2.1, "This one grades models on real work."), (2.3, 4.7, "My own default failed more than half of it."), (4.9, 7.2, "So I replaced it.")]),
    dict(word="RAMI", at="16:48", long=5.2, note="", lines=[]),
]

# Between them the hours pass. `clip`: which time-lapse. `run`: how far the crossing is, and which of its frames shows
# then. `clock`: which of its frames is what time. `light`: hours at which the wall is drawn on the way.
CROSSINGS = [
    dict(clip="dawn", long=4.3, run=[(0, 0), (0.12, 26), (0.26, 48), (0.8, 105), (1, 123)], clock=[(0, 130), (123, 640)], light=["06:20", "07:00", "07:30", "08:30"]),
    dict(clip="clouds", long=3.4, run=[(0, 0), (0.5, 62), (1, 123)], clock=[(0, 640), (123, 720)], light=["11:20"]),
    dict(clip="dusk", long=3.9, run=[(0, 5), (0.22, 46), (0.52, 73), (0.8, 104), (1, 123)], clock=[(5, 720), (45, 900), (70, 975), (78, 988), (100, 998), (123, 1008)], light=["14:00", "15:30", "16:15", "16:35"]),
]
CASE = (600, 112, 520, 325)  # where the camera ends on Caduceus: the page of the chart, in the app's own pixels


def clamp(x, lo=0.0, hi=1.0):
    return min(hi, max(lo, x))


def ease(x):
    x = clamp(x)
    return x * x * x * (x * (6 * x - 15) + 10)


def between(points, x):
    return float(np.interp(x, [p[0] for p in points], [p[1] for p in points]))


# ---------------------------------------------------------------- when


def schedule():
    """What the film is doing in every frame: which scene or crossing, and how far through it."""
    plan = []
    for i, scene in enumerate(SCENES):
        frames = round(scene["long"] * RATE)
        plan += [dict(scene=i, k=k, frames=frames) for k in range(frames)]
        if i < len(CROSSINGS):
            frames = round(CROSSINGS[i]["long"] * RATE)
            plan += [dict(cross=i, k=k, frames=frames) for k in range(frames)]
    return plan


def smoothed(points, frames):
    """The crossing's frame of the time-lapse for every frame of the film, without corners in its speed."""
    raw = np.array([between(points, ease_ends(k / (frames - 1))) for k in range(frames)])
    padded = np.pad(raw, 6, mode="edge")
    out = np.convolve(padded, np.ones(13) / 13, mode="valid")
    out[0], out[-1] = raw[0], raw[-1]
    return out


def ease_ends(x, edge=0.16):
    """Straight on, but setting off and arriving gently."""
    area = 1 - edge
    if x < edge:
        return x * x / (2 * edge) / area
    if x > 1 - edge:
        return 1 - (1 - x) ** 2 / (2 * edge) / area
    return (x - edge / 2) / area


# ---------------------------------------------------------------- what


class Lapse:
    """A time-lapse, read forwards, with the pictures between two of its frames."""

    def __init__(self, path):
        self.reader = cv2.VideoCapture(str(path))
        self.at = -1
        self.kept = {}

    def frame(self, i):
        while self.at < i:
            ok, picture = self.reader.read()
            if not ok:
                raise SystemExit("a time-lapse ended early")
            self.at += 1
            self.kept[self.at] = cv2.resize(picture, (1920, 1080), interpolation=cv2.INTER_AREA)
            self.kept.pop(self.at - 3, None)
        return self.kept[i]

    def __call__(self, x):
        low = int(math.floor(x + 1e-6))
        part = x - low
        first = self.frame(low)
        if part < 0.02 or low >= 123:
            return first
        return cv2.addWeighted(first, 1 - part, self.frame(low + 1), part, 0)


def png(page, code, args):
    out = page.evaluate(code, args)
    return cv2.imdecode(np.frombuffer(base64.b64decode(out["picture"].split(",")[1]), np.uint8), cv2.IMREAD_COLOR)


def walls(browser, folder, shape, name):
    """The wall by itself at every hour the film stops at or passes, and each word on it, rising."""
    kept = folder / f"walls-{name}.npz"
    if kept.exists():
        return dict(np.load(kept))
    width, height = shape["size"]
    parapet = shape["parapet"]
    page = browser.new_page(viewport={"width": width, "height": height})
    page.goto(f"{SITE}tools/film/wall.html")
    page.wait_for_function("document.title === 'ready'", timeout=60000)
    lamp = dict(box=[shape["screen"][0], shape["screen"][1], shape["screen"][0] + shape["screen"][2], shape["screen"][1] + shape["screen"][3]], color=[0.042, 0.075, 0.036])

    def draw(at, rows, **more):
        both = png(page, "o => window.wall(o)", dict(at=DAY.format(at), width=width, height=height, ratio=shape["ratio"], parapet=parapet, most=shape["most"], rows=rows, **more))
        half = both.shape[0] // 2
        on_black, on_white = both[:half], both[half:]
        hides = 255 - np.clip((on_white.astype(np.int16) - on_black).max(axis=2), 0, 255).astype(np.uint8)
        return on_black, hides

    out = {}
    all_of_it, band = [parapet - ABOVE, height], [parapet - ABOVE, parapet + BELOW]
    for at in sorted({s["at"] for s in SCENES} | {h for c in CROSSINGS for h in c["light"]}):
        out[f"bare {at}"], out["edge"] = draw(at, all_of_it)
    for i, scene in enumerate(SCENES):
        cap = shape["last"] if scene["word"] == "RAMI" else shape["cap"]
        for lit in [False, True] if scene.get("night") else [False]:
            lamps = [lamp] if lit else []
            if lit:
                out["bare lit"], _ = draw(scene["at"], all_of_it, lamps=lamps)
            rising = [draw(scene["at"], band, word=scene["word"], cap=cap, up=k / (STEPS - 1), lamps=lamps) for k in range(STEPS)]
            out[f"word {i}{' lit' if lit else ''}"] = np.stack([r[0] for r in rising])
            out[f"hides {i}"] = np.stack([r[1] for r in rising])
        print(name, scene["word"])
    page.close()
    np.savez(kept, **out)
    return out


class Words:
    """Things written on the wall: a picture of each, with how much it covers, and where it goes."""

    def __init__(self, browser, shape, name):
        self.name = name
        self.size = shape["size"]
        self.page = browser.new_page(viewport={"width": self.size[0], "height": self.size[1]})
        self.page.goto(f"{SITE}tools/film/words.html")
        self.page.wait_for_function("document.title === 'ready'", timeout=60000)

    def __call__(self, html, lit=False, clip=None):
        self.page.evaluate("([shape, html, lit]) => window.put(shape, html, lit)", [self.name, html, lit])
        raw = self.page.screenshot(type="png", omit_background=True, clip=clip)
        picture = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
        return Layer(picture)


class Layer:
    """A picture that can be laid over another, trimmed to what there is of it."""

    def __init__(self, picture, x=0, y=0):
        rows = np.flatnonzero(picture[:, :, 3].max(axis=1))
        cols = np.flatnonzero(picture[:, :, 3].max(axis=0))
        self.empty = not len(rows)
        if self.empty:
            return
        top, end, left, right = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
        part = picture[top:end, left:right]
        self.x, self.y = x + left, y + top
        self.alpha = cv2.merge([part[:, :, 3]] * 3)
        self.colour = cv2.multiply(part[:, :, :3], self.alpha, scale=1 / 255)

    def over(self, frame, much=1.0, dx=0, dy=0):
        if self.empty or much <= 0.003:
            return
        x, y = self.x + dx, self.y + dy
        h, w = self.alpha.shape[:2]
        top, left = max(0, -y), max(0, -x)
        end, right = min(h, frame.shape[0] - y), min(w, frame.shape[1] - x)
        if end <= top or right <= left:
            return
        alpha, colour = self.alpha[top:end, left:right], self.colour[top:end, left:right]
        if much < 0.997:
            alpha, colour = cv2.convertScaleAbs(alpha, alpha=much), cv2.convertScaleAbs(colour, alpha=much)
        under = frame[y + top:y + end, x + left:x + right]
        cv2.add(cv2.multiply(under, cv2.bitwise_not(alpha), scale=1 / 255), colour, dst=under)


def shadow(shape, dark, dx=-58, dy=33, soft=17):
    """What a screen on the wall throws beside it, as on the site."""
    x, y, w, h = shape["screen"]
    pad = 90
    alpha = np.zeros((h + 2 * pad, w + 2 * pad), np.uint8)
    alpha[pad + 8:pad + h - 8, pad + 8:pad + w - 8] = round(255 * dark)
    alpha = cv2.GaussianBlur(alpha, (0, 0), soft)
    ink = np.zeros((*alpha.shape, 4), np.uint8)
    ink[:, :, :3], ink[:, :, 3] = (28, 18, 14), alpha
    return Layer(ink, x - pad + dx, y - pad + dy)


# ---------------------------------------------------------------- the screens


class Screens:
    def __init__(self, folder):
        self.folder = folder / "screens"
        self.case = [cv2.imread(str(self.folder / f"case-{i}.png")) for i in range(2)]
        self.links = json.loads((self.folder / "case.json").read_text())
        self.count = {n: len(list((self.folder / n).glob("*.png"))) for n in ("app", "ways")}
        self.level = 1.0

    def played(self, name, x):
        k = clamp(round(x * (self.count[name] - 1)), 0, self.count[name] - 1)
        return cv2.imread(str(self.folder / name / f"{k:03d}.png"))

    def ensemble(self, t):
        """The app doing one job, then the same eleven jobs done by the team and by one agent."""
        change, over = 2.95, 0.24
        picture = None
        if t < change + over:
            picture = self.played("app", 0.04 + 0.96 * clamp(t / change))
        if t > change:
            race = self.played("ways", clamp((t - change - 0.2) / 3.0))
            much = clamp((t - change) / over)
            if picture is not None:
                race = cv2.addWeighted(cv2.resize(picture, race.shape[1::-1]), 1 - much, race, much, 0)
            picture = race
        return picture

    def caduceus(self, t, size, pointer):
        """One criterion is asked for its evidence, and the camera goes up to the sentence that opens."""
        click = 2.05
        after = clamp((t - click - 0.04) / 0.16)
        near = ease((t - 2.65) / 1.25)
        full = (0, 0, 1120, 700)
        x, y, w, h = [a + (b - a) * near for a, b in zip(full, CASE)]
        rows, cols = slice(round(y * 3), round((y + h) * 3)), slice(round(x * 3), round((x + w) * 3))
        picture = cv2.resize(self.case[1 if after >= 1 else 0][rows, cols], size, interpolation=cv2.INTER_AREA)
        if 0 < after < 1:
            picture = cv2.addWeighted(picture, 1 - after, cv2.resize(self.case[1][rows, cols], size, interpolation=cv2.INTER_AREA), after, 0)
        # The hand goes from the first criterion's link to the second's.
        scale = size[0] / w
        way = ease((t - 0.95) / 0.9)
        (ax, ay), (bx, by) = self.links[0], self.links[1]
        px, py = ax + (bx - ax) * way + 30 * 4 * way * (1 - way), ay + (by - ay) * way
        px, py = (px - x) * scale, (py - y) * scale
        ring = clamp((t - click) / 0.34)
        if 0 < ring < 1:
            glow = picture.copy()
            cv2.circle(glow, (round(px * 16), round(py * 16)), round((8 + 16 * ring) * size[0] / 1120 * 16), (80, 107, 10), -1, cv2.LINE_AA, 4)
            picture = cv2.addWeighted(picture, 1 - 0.3 * (1 - ring), glow, 0.3 * (1 - ring), 0)
        pointer.over(picture, 1 - clamp((near - 0.05) / 0.3), round(px), round(py))
        return picture


# ---------------------------------------------------------------- putting it together


PEGS = [("other", 39.3, 65, ""), ("other", 67.1, 70, "Three others, 65 to 71%"), ("other", 87, 71, ""), ("old", 12.8, 43, "<b>43%</b>Gemma 4 31B, my default"), ("best", 28.4, 94, "<b>94%</b>Claude Haiku 5.5")]


def board(words):
    lines = "".join(f'<p class="board__line" style="--v:{v}"><span>{v}%</span></p>' for v in (100, 80, 60, 40))
    costs = "".join(f'<p class="board__cost" style="--h:{h}">{c}</p>' for h, c in ((0, "$0.001"), (50, "$0.01"), (97, "$0.10")))
    whole = '<div class="board">{}<div class="board__field">{}</div></div>'
    out = [words(whole.format('<p class="board__title">Answers that passed, against the cost of a prompt</p>', lines + costs))]
    for kind, h, v, said in PEGS:
        peg = f'<p class="peg peg--{kind}" style="--h:{h};--v:{v}"><i></i><span>{said}</span></p>'
        out.append(words(whole.format("", peg)))
    return out


def clock(minutes):
    minutes = int(minutes)
    hour = minutes // 60
    return f"Santa Fe, {(hour - 1) % 12 + 1}:{minutes % 60:02d} {'am' if hour < 12 else 'pm'}"


class Shape:
    """One shape of the film, and everything that is laid down in it."""

    def __init__(self, browser, folder, name, times):
        self.name = name
        self.shape = shape = SHAPES[name]
        self.walls = walls(browser, folder, shape, name)
        words = Words(browser, shape, name)
        self.lines = [[words(f'<p class="line">{line}</p>', bool(s.get("night"))) for _, _, line in s["lines"]] for s in SCENES]
        self.notes = [words(f'<p class="note soft">{s["note"]}</p>', bool(s.get("night"))) if s["note"] else None for s in SCENES]
        self.board = board(words)
        self.names = [words('<p class="bar"><b>Rami Martinez</b><span>&nbsp;</span></p>', lit) for lit in (False, True)]
        lines = "I build AI that has to<br>show its work." if name == "wide" else "I build AI<br>that has to<br>show its work."
        end = f'<div class="end"><h1>{lines}</h1>{{}}</div>'
        said = '<p{}><strong>Rami Martinez</strong>, full-stack AI engineer. Open&nbsp;to&nbsp;new&nbsp;roles.</p>'
        where = '<p class="where"{}>0vertrained.github.io</p>'
        none = ' style="visibility:hidden"'
        whole = [words(end.format(said.format(a) + where.format(b)).replace("<h1>", f"<h1{c}>")) for c, a, b in (("", none, none), (none, "", none), (none, none, ""))]
        self.end = whole
        self.shadow = shadow(shape, 0.44)
        x, y, w, h = shape["screen"]
        rim = np.zeros((h + 4, w + 4, 4), np.uint8)
        rim[:] = (190, 210, 190, 46)
        rim[2:-2, 2:-2] = 0
        self.rim = Layer(rim, x - 2, y - 2)
        size = 26 * w / 1120 * 1.25
        arrow = f'<svg class="pointer" width="{size}" height="{size * 30 / 26}" viewBox="0 0 26 30"><path d="M3 2v21.5l5.6-5.2 3.7 8.6 3.9-1.7-3.7-8.4H20z" fill="#111820" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>'
        self.pointer = words(arrow)
        self.pointer.x, self.pointer.y = 0, 0
        # The hour, for every minute it is shown, in both inks.
        self.hours = []
        left, top = (110, 83) if name == "wide" else (60, 79)
        tall = 48
        for lit in (False, True):
            sheet = {}
            for start in range(0, len(times), 20):
                some = times[start:start + 20]
                rows = '<p class="rows">' + "".join(f"<span>{t}</span>" for t in some) + "</p>"
                words.page.evaluate("([s, h, l]) => window.put(s, h, l)", [name, rows, lit])
                raw = words.page.screenshot(type="png", omit_background=True, clip=dict(x=0, y=0, width=420, height=tall * len(some)))
                picture = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
                for k, t in enumerate(some):
                    sheet[t] = Layer(picture[k * tall:(k + 1) * tall], left, top - 5)
            self.hours.append(sheet)
        words.page.close()
        self.screen_shown = None

    # ---- the land and the wall

    def ground(self, land, open_):
        width, height = self.shape["size"]
        frame = np.empty((height, width, 3), np.uint8)
        up = round(self.shape["lift"] * (1 - open_))
        seen = min(height, 1080 - up)
        frame[:seen] = land[up:up + seen, self.shape["left"]:self.shape["left"] + width]
        return frame

    def lay(self, frame, colour, hides, dy):
        """A wall's picture over the land: mixed in where it has an edge, and simply there below."""
        top = self.shape["parapet"] - ABOVE + dy
        rows = min(colour.shape[0], frame.shape[0] - top)
        if rows <= 0:
            return
        edge = min(rows, hides.shape[0])
        under = frame[top:top + edge]
        cover = cv2.merge([hides[:edge]] * 3)
        cv2.add(cv2.multiply(under, cv2.bitwise_not(cover), scale=1 / 255), colour[:edge], dst=under)
        if rows > edge:
            frame[top + edge:top + rows] = colour[edge:rows]

    def wall(self, frame, dy, hour, word=None, up=0, glow=0.0, then=None, much=0.0):
        """The wall at an hour, on its way to the next, with a word on it as far up as `up`."""
        w = self.walls
        colour = w[f"bare {hour}"]
        if glow > 0:
            colour = cv2.addWeighted(w["bare lit"], glow, colour, 1 - glow, 0)
        if then and much > 0:
            colour = cv2.addWeighted(colour, 1 - much, w[f"bare {then}"], much, 0)
        hides = w["edge"][:ABOVE + BELOW]
        if word is not None and up > 0:
            k = clamp(round(up * (STEPS - 1)), 0, STEPS - 1)
            risen = w[f"word {word}"][k]
            if glow > 0:
                risen = cv2.addWeighted(w[f"word {word} lit"][k], glow, risen, 1 - glow, 0)
            colour = np.concatenate([risen, colour[ABOVE + BELOW:]])
            hides = w[f"hides {word}"][k]
        self.lay(frame, colour, hides, dy)

    # ---- what hangs on it

    def hang(self, frame, i, t, much, dy, screens):
        """What scene `i` has on the wall `t` seconds in, `much` of it there, and the wall moved down by `dy`."""
        scene = SCENES[i]
        x, y, w, h = self.shape["screen"]
        for (start, end, _), line in zip(scene["lines"], self.lines[i]):
            last = end >= scene["long"]
            shown = clamp((t - start) / 0.27) if start > 0 else 1.0
            gone = 0.0 if last else clamp((t - end) / 0.2)
            line.over(frame, much * shown * (1 - gone), dy=dy)
        if self.notes[i]:
            self.notes[i].over(frame, much, dy=dy)
        if i in (0, 1):
            picture = screens["picture"] if i == 0 else screens["reader"].caduceus(t, (w, h), self.pointer)
            if i == 0:
                picture = cv2.resize(picture, (w, h), interpolation=cv2.INTER_AREA)
                self.rim.over(frame, much, dy=dy)
            else:
                self.shadow.over(frame, much, dy=dy)
            top = y + dy
            rows = min(h, frame.shape[0] - top)
            if rows > 0:
                under = frame[top:top + rows, x:x + w]
                if much > 0.997:
                    under[:] = picture[:rows]
                else:
                    cv2.addWeighted(under, 1 - much, picture[:rows], much, 0, dst=under)
        elif i == 2:
            starts = [None, 0.3, 0.5, 0.7, 2.35, 4.95]
            for start, layer in zip(starts, self.board):
                layer.over(frame, much * (1.0 if start is None else clamp((t - start) / 0.3)), dy=dy)
        else:
            for start, layer in zip((0.25, 0.9, 1.5), self.end):
                layer.over(frame, much * clamp((t - start) / 0.45), dy=dy)

    def bar(self, frame, minutes, night):
        for lit, much in ((0, 1 - night), (1, night)):
            self.names[lit].over(frame, much)
            self.hours[lit][clock(minutes)].over(frame, much)


def hours_of(scene):
    h, m = scene["at"].split(":")
    return int(h) * 60 + int(m)


def film(folder, names, only=None):
    plan = schedule()
    runs = [smoothed(c["run"], round(c["long"] * RATE) - 24) for c in CROSSINGS]
    minutes = []
    for step in plan:
        if "scene" in step:
            minutes.append(hours_of(SCENES[step["scene"]]))
        else:
            c = CROSSINGS[step["cross"]]
            run = runs[step["cross"]]
            minutes.append(between(c["clock"], run[clamp(step["k"] - 10, 0, len(run) - 1)]))
    times = sorted({clock(m) for m in minutes})
    screens = Screens(folder)
    with sync_playwright() as p:
        args = ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        browser = p.chromium.launch(executable_path=CHROME, args=args)
        shapes = [Shape(browser, folder, name, times) for name in names]
        browser.close()
    print(f"{len(plan)} frames, {len(plan) / RATE:.1f} seconds")

    pipes = []
    if not only:
        for shape in shapes:
            width, height = shape.shape["size"]
            out = folder / f"film-{shape.name}.mp4"
            pipes.append(subprocess.Popen([
                "ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(RATE), "-i", "-",
                "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-profile:v", "high", "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE))

    lapses = [Lapse(folder / f"{c['clip']}.mp4") for c in CROSSINGS]
    resting = [lapses[0](0).copy(), None, None, None]  # the land behind each scene, still
    for n, step in enumerate(plan):
        wanted = only is None or n in only
        k = step["k"]
        if "scene" in step:
            i = step["scene"]
            t = k / RATE
            land, open_, glow = resting[i], 0.0, 0.0
            if not wanted:
                continue
            # The word was already on its way up when the wall arrived; the first one starts from nothing.
            up = clamp((k + (14 if i else 2)) / (STEPS - 1))
            picture = None
            if i == 0:
                picture = screens.ensemble(t)
                bright = float(cv2.resize(picture, (16, 10), interpolation=cv2.INTER_AREA).mean())
                screens.level += (clamp(bright / 36, 0.6, 1.3) - screens.level) * (0.25 if only is None else 1)
                glow = screens.level
            for shape in shapes:
                frame = shape.ground(land, 0)
                shape.wall(frame, 0, SCENES[i]["at"], i, up, glow)
                shape.hang(frame, i, t, 1.0, 0, dict(reader=screens, picture=picture))
                shape.bar(frame, minutes[n], 1.0 if SCENES[i].get("night") else 0.0)
                yield_frame(folder, shape, frame, n, only, pipes[shapes.index(shape)] if pipes else None)
        else:
            i = step["cross"]
            c = CROSSINGS[i]
            frames = step["frames"]
            run = runs[i]
            at = run[clamp(k - 10, 0, len(run) - 1)]
            land = lapses[i](float(at))
            if k < 13 and i > 0:
                # One time-lapse ends and the next starts on nearly the same picture: go over from one to the other.
                land = cv2.addWeighted(resting[i], 1 - clamp((k - 4) / 8), land, clamp((k - 4) / 8), 0)
            if k == frames - 1:
                resting[i + 1] = lapses[i](123.0).copy()
            if not wanted:
                continue
            down, back = ease((k - 3) / 34), ease((k - (frames - 40)) / 36)
            open_ = down - back
            # The light on the wall goes from hour to hour, once the old word is gone and before the new one comes.
            hours = [SCENES[i]["at"], *c["light"], SCENES[i + 1]["at"]]
            marks = [hours_of(dict(at=h)) for h in hours]
            now = minutes[n] if 16 <= k <= frames - 16 else marks[0] if k < 16 else marks[-1]
            j = min(max(0, int(np.searchsorted(marks, now, side="right")) - 1), len(marks) - 2)
            much = clamp((now - marks[j]) / (marks[j + 1] - marks[j]))
            # The old word sinks into the wall and the new one comes up out of it.
            sinking, rising = 1 - k / 15, (k - (frames - 14)) / (STEPS - 1)
            word, up = (i, sinking) if sinking > 0 else (i + 1, rising) if rising > 0 else (None, 0)
            leaving, coming = 1 - clamp((k - 2) / 16), clamp((k - (frames - 24)) / 18)
            glow = leaving * screens.level if SCENES[i].get("night") else 0.0
            night = 0.0
            if i == 0:
                night = 1 - clamp((at - 52) / 14)
            for shape in shapes:
                dy = round((shape.shape["open"] - shape.shape["parapet"]) * open_)
                frame = shape.ground(land, open_)
                if word is not None:
                    shape.wall(frame, dy, hours[0] if word == i else hours[-1], word, up, glow)
                else:
                    shape.wall(frame, dy, hours[j], then=hours[j + 1], much=much, glow=glow)
                if leaving > 0:
                    t = SCENES[i]["long"] + k / RATE
                    shape.hang(frame, i, t, leaving, dy, dict(reader=screens, picture=screens.ensemble(t) if i == 0 else None))
                if coming > 0 and i + 1 < 3:
                    shape.hang(frame, i + 1, 0.0, coming, dy, dict(reader=screens, picture=None))
                shape.bar(frame, minutes[n], night)
                yield_frame(folder, shape, frame, n, only, pipes[shapes.index(shape)] if pipes else None)
    for pipe in pipes:
        pipe.stdin.close()
        if pipe.wait():
            raise SystemExit("ffmpeg failed")


def yield_frame(folder, shape, frame, n, only, pipe):
    if only is not None:
        cv2.imwrite(str(folder / f"{shape.name}-{n:04d}.png"), frame)
    else:
        pipe.stdin.write(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).tobytes())


if __name__ == "__main__":
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("folder", type=pathlib.Path)
    ask.add_argument("--only", choices=list(SHAPES))
    ask.add_argument("--at")
    given = ask.parse_args()
    film(given.folder, [given.only] if given.only else list(SHAPES), {int(n) for n in given.at.split(",")} if given.at else None)
