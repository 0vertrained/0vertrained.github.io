"""Records what is on the screens in the film: the real apps, a picture for every frame they are shown.

screens/app/     Ensemble playing back one of its recorded runs, close on the team (ensemble/, step by step)
screens/ways/    the same eleven jobs done by the team and by one agent, from the runs' logs (work/ensemble/, minute by minute)
screens/case-*   a case in the live Caduceus demo, whose patients are made up, with one criterion's evidence open, then the next's

Usage: python3 screens.py FOLDER
The site must be served; SITE_URL overrides the default. Needs playwright.
"""
import json
import os
import pathlib
import re
import sys

from playwright.sync_api import sync_playwright

SITE = os.environ.get("SITE_URL", "http://127.0.0.1:8123/")
DEMO = "https://caduceusdemo.netlify.app/"
RATE = 30
INSURERS = r"humana|united|aetna|cigna|blue cross|medicare"  # names of real ones, none of which may be in the picture

# Moves a slider as a hand would, as far as the page can tell.
SLIDE = """([value, which]) => {
  const slider = document.querySelector(which);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(slider, String(value));
  for (const type of ["input", "change"]) slider.dispatchEvent(new Event(type, { bubbles: true }));
}"""
# Holds everything that moves by itself at one moment.
HOLD = """(now) => {
  for (const moving of document.getAnimations()) {
    if (moving.effect.getComputedTiming().iterations === Infinity) { moving.pause(); moving.currentTime = now; } else moving.finish();
  }
}"""
SETTLE = "() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))"


def opened(browser, address, width, height, scale, **more):
    page = browser.new_context(viewport=dict(width=width, height=height), device_scale_factor=scale, timezone_id="America/Denver", locale="en-US", **more).new_page()
    page.goto(address, wait_until="load")
    page.wait_for_timeout(2500)
    return page


def played(page, folder, values, which, clip):
    folder.mkdir(parents=True, exist_ok=True)
    for k, value in enumerate(values):
        page.evaluate(SLIDE, [value, which])
        page.evaluate(SETTLE)
        page.evaluate(HOLD, 1000 * k / RATE)
        page.screenshot(path=folder / f"{k:03d}.png", clip=clip)
    print(folder.name, len(values))


def app(browser, folder):
    page = opened(browser, f"{SITE}ensemble/#run-recorded-1", 480, 900, 1280 / 470)
    page.get_by_role("button", name="Pause").click()
    # The app scrolls to what is new; the camera stays on the team.
    page.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); window.scrollTo = window.scrollBy = Element.prototype.scrollIntoView = () => {}; }")
    page.wait_for_timeout(300)
    first = page.locator("button[aria-label^='PO:']").bounding_box()  # the first of the team, top left in their room
    played(page, folder / "app", [round(1 + 103 * k / 91) for k in range(92)], "input[type=range]", dict(x=first["x"] - 60, y=first["y"] - 41.33, width=470, height=293.75))


def ways(browser, folder):
    page = opened(browser, f"{SITE}work/ensemble/?live&still", 512, 1000, 1280 / 492, has_touch=True, is_mobile=True)
    page.evaluate("document.querySelector('.ways').scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(1500)
    x, y, width = page.evaluate("(() => { const all = document.querySelector('.ways').getBoundingClientRect(); return [all.x, document.querySelector('.way').getBoundingClientRect().top - 8, all.width]; })()")
    page.evaluate("document.querySelector('[data-minute]').max = 3000")  # so that it can be told the very end
    played(page, folder / "ways", [round(2110 * k / 129) for k in range(130)], "[data-minute]", dict(x=x, y=y, width=width, height=width * 5 / 8))


def case(browser, folder):
    page = opened(browser, DEMO, 1120, 700, 3)
    who = page.get_by_role("button", name=re.compile("Dolores Montoya")).last
    who.wait_for(timeout=90000)
    tour = page.get_by_role("button", name=re.compile("Hide the tour"))
    if tour.count():
        tour.first.click()
    who.click()
    page.get_by_text("Open case").first.click(timeout=90000)
    page.get_by_text(re.compile("Coverage criteria")).first.wait_for(timeout=90000)
    page.wait_for_timeout(2500)
    links = page.get_by_text(re.compile(r"^Show the .*page"))
    for i in range(2):
        links.nth(i).evaluate("link => link.click()")
        page.wait_for_timeout(1000)
        if not i:
            page.evaluate("""() => {
              const heading = [...document.querySelectorAll("h2, h3")].find((h) => /^Coverage criteria/.test(h.textContent.trim()));
              scrollTo(0, (heading.closest("section, article") ?? heading.parentElement).getBoundingClientRect().top + scrollY - 28);
            }""")
            page.wait_for_timeout(700)
        seen = page.evaluate("""() => {
          const words = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
          while (walker.nextNode()) {
            range.selectNodeContents(walker.currentNode);
            const box = range.getBoundingClientRect(), folded = walker.currentNode.parentElement.closest("details:not([open])");
            if (box.width && box.bottom > 0 && box.top < innerHeight && (!folded || walker.currentNode.parentElement.closest("summary"))) words.push(walker.currentNode.textContent);
          }
          return words.join(" ");
        }""")
        if re.search(INSURERS, seen, re.I):
            sys.exit("a real insurer's name is in the picture")
        page.evaluate("document.activeElement?.blur()")
        page.wait_for_timeout(200)
        page.screenshot(path=folder / f"case-{i}.png")
    boxes = [links.nth(i).bounding_box() for i in range(2)]
    (folder / "case.json").write_text(json.dumps([(b["x"] + b["width"] * 0.62, b["y"] + b["height"] * 0.55) for b in boxes]))
    print("case", 2)


if __name__ == "__main__":
    folder = pathlib.Path(sys.argv[1]) / "screens"
    folder.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for record in (app, ways, case):
            record(browser, folder)
        browser.close()
