"""Does the case study give the app's own answer? 40 mornings through both, compared word for word.

    python3 tools/overtrained/same.py <a full clone of 0vertrained.exe> <a node_modules folder with what the app needs>

The app is built in its demo mode from the commit that build.mjs names, with two changes: last night and the check-in can
be set from outside, and only one wearable is connected. Each morning is opened in Chrome, and the call, the score, the
headline and the line under it are read off the Today screen. The page's own answer comes from
assets/js/parts/overtrained-engine.js. Needs Node, Chrome and Playwright for Python.
"""

import asyncio
import functools
import http.server
import json
import random
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[1] / "assets/js/parts/overtrained-engine.js"
COMMIT = re.search(r'NOW = "(\w+)"', (HERE / "build.mjs").read_text()).group(1)
MORNING = "2026-11-30T13:16:00Z"
FINE = {"sleepQuality": 6, "soreness": 2, "stress": 2, "energy": 6}

# What the app is told from outside, as (file, what it says, what it says here).
CHANGES = [
    ("src/whoop/auth.js", "if (isDemoMode()) return true;", "if (isDemoMode()) return false;"),
    ("src/whoop/auth.js", "      connected: true,", "      connected: false,"),
    ("src/demo/demoDataset.js", "const hrv = Math.round(58", "let hrv = Math.round(58"),
    ("src/demo/demoDataset.js", "const rhr = Math.round(56", "let rhr = Math.round(56"),
    (
        "src/demo/demoDataset.js",
        "    const totalSleep = (6.6 + r() * 1.7) * 3600;\n",
        "    let totalSleep = (6.6 + r() * 1.7) * 3600;\n    const given = i === 0 ? globalThis.__night : null;\n"
        "    if (given) { hrv = given.hrv; rhr = given.rhr; totalSleep = given.hours * 3600; }\n",
    ),
    ("src/demo/demoDataset.js", "buildDemoWhoop(entries, days = 35) {", "buildDemoWhoop(entries, days = 35) {\n  return {};"),
    (
        "src/demo/demoDataset.js",
        "    entries[key] = day;\n  }\n  return entries;",
        "    if (isToday && globalThis.__body) Object.assign(day.body, globalThis.__body);\n    entries[key] = day;\n  }\n  return entries;",
    ),
]
ASK = """
const { daysWith, readMorning } = await import(process.argv[1]);
console.log(JSON.stringify(JSON.parse(process.argv[2]).map(({ night, body }) => {
  const { call, todo } = readMorning(daysWith(night), body);
  return [call.stamp, call.score, call.headline, todo];
})));
"""
READ = """() => {
  const card = document.querySelector('[data-ui="today-command-center"]');
  const text = (what) => card.querySelector(what).textContent;
  return [text(".stamp"), Number(text(".n-md")), text("h2"), text("h2 + p")];
}"""


def mornings():
    """The app's own demo morning, eight chosen to reach every call, and the rest by chance."""
    pick = random.Random(7)
    chosen = [
        (61, 57, 7.27, {"sleepQuality": 9, "energy": 9}), (48, 57, 7.3, {}), (61, 57, 4.5, {}), (61, 66, 7, {}), (44, 57, 7.3, {}),
        (61, 57, 4.5, {"sleepQuality": 3, "stress": 8, "energy": 3}), (61, 57, 7.3, {"soreness": 8}), (36, 70, 4, {}),
        (54, 61, 5, {"sleepQuality": 3, "soreness": 8}),
    ]  # fmt: skip
    for hrv, rhr, hours, body in chosen:
        yield {"night": {"hrv": hrv, "rhr": rhr, "hours": hours}, "body": FINE | body}
    for _ in range(40 - len(chosen)):
        night = {"hrv": pick.randint(30, 90), "rhr": pick.randint(48, 74), "hours": round(pick.uniform(3, 9.5), 1)}
        taps = {"sleepQuality": (3, 6, 9), "soreness": (2, 5, 8), "stress": (2, 5, 8), "energy": (3, 6, 9)}
        yield {"night": night, "body": {name: pick.choice(values) for name, values in taps.items()}}


def build(clone, modules, folder):
    archive = subprocess.run(["git", "-C", clone, "archive", COMMIT], capture_output=True, check=True).stdout
    subprocess.run(["tar", "x", "-C", folder], input=archive, check=True)
    for name, was, now in CHANGES:
        path = Path(folder, name)
        text = path.read_text()
        assert was in text, f"{name} has changed: {was!r} is gone"
        path.write_text(text.replace(was, now, 1))
    Path(folder, "node_modules").symlink_to(Path(modules).resolve())
    subprocess.run(["npx", "vite", "build"], cwd=folder, env={**__import__("os").environ, "VITE_DEMO_MODE": "true"}, check=True, capture_output=True)
    return Path(folder, "dist")


async def compare(dist, asked, answers):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=dist)
    handler.log_message = lambda *_: None
    http.server.SimpleHTTPRequestHandler.log_message = lambda *_: None
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    different = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch(channel="chrome")
        for morning, answer in zip(asked, answers, strict=True):
            page = await browser.new_page(viewport={"width": 390, "height": 844}, timezone_id="America/Denver")
            body = json.dumps({name: str(value) for name, value in morning["body"].items()})
            await page.add_init_script(f"globalThis.__night = {json.dumps(morning['night'])}; globalThis.__body = {body};")
            await page.clock.install(time=MORNING)
            await page.goto(f"http://127.0.0.1:{server.server_port}/", wait_until="load")
            await page.clock.run_for(5000)
            await page.wait_for_timeout(700)
            await page.clock.run_for(2000)
            says = await page.evaluate(READ)
            if says != answer:
                different += 1
                print(morning, "\n   the app: ", says, "\n   the page:", answer)
            await page.close()
        await browser.close()
    print(f"{len(asked) - different} of {len(asked)} mornings the same")
    return different


if __name__ == "__main__":
    clone, modules = sys.argv[1:]
    asked = list(mornings())
    node = ["node", "--input-type=module", "-e", ASK, ENGINE.as_uri(), json.dumps(asked)]
    answers = json.loads(subprocess.run(node, capture_output=True, text=True, check=True).stdout)
    with tempfile.TemporaryDirectory() as folder:
        sys.exit(bool(asyncio.run(compare(build(clone, modules, folder), asked, answers))))
