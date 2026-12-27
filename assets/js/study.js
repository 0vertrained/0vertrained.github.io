// What the case studies have besides the light (day.js): the sources behind the numbers, the parts to operate, which
// each page brings for itself, and the frame in which a recording gives way to the real thing.

const parts = {
  "[data-ways]": () => import("./parts/ways.js").then((m) => m.initWays),
  "[data-pegs]": () => import("./parts/pegs.js").then((m) => m.initPegs),
  "[data-yard]": () => import("./parts/yard.js").then((m) => m.initYard),
  "[data-hatch]": () => import("./parts/hatch.js").then((m) => m.initHatch),
  "[data-tubes]": () => import("./parts/tubes.js").then((m) => m.initTubes),
  "[data-morning]": () => import("./parts/morning.js").then((m) => m.initMorning),
  "[data-twice]": () => import("./parts/twice.js").then((m) => m.initTwice),
  "[data-floor]": () => import("./parts/floor.js").then((m) => m.initFloor),
  "[data-star]": () => import("./parts/star.js").then((m) => m.initStar),
  "[data-fade]": () => import("./parts/fade.js").then((m) => m.initFade),
};

for (const [selector, load] of Object.entries(parts)) {
  const roots = document.querySelectorAll(selector);
  if (!roots.length) continue;
  load()
    .then((init) => Promise.all([...roots].map(init)))
    .catch((error) => console.error(`${selector} did not start; the page says the same in words`, error));
}

/* ---------- Where a number comes from ---------- */

// A source opens beside its number where there is room, and at the foot of a narrow window (study.css).
const wide = matchMedia("(min-width: 48rem)");
let pressed = null;
document.addEventListener("click", (event) => (pressed = event.target.closest?.(".fact") ?? pressed), true);

for (const source of document.querySelectorAll(".source")) {
  source.addEventListener("toggle", ({ newState }) => {
    for (const fact of document.querySelectorAll(`[popovertarget="${source.id}"]`)) fact.setAttribute("aria-expanded", String(newState === "open" && fact === pressed));
    if (newState !== "open" || !wide.matches || !pressed) return;
    const number = pressed.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = source;
    const left = Math.min(Math.max(16, number.left - 20), innerWidth - offsetWidth - 16);
    const under = number.bottom + 10;
    const top = under + offsetHeight < innerHeight - 12 ? under : Math.max(12, number.top - offsetHeight - 10);
    source.style.inset = `${top}px auto auto ${left}px`;
  });
}
// A source belongs to the line it was opened from, and goes when the page moves on.
let opened = 0;
document.addEventListener("toggle", (event) => event.newState === "open" && event.target.matches?.(".source") && (opened = scrollY), true);
addEventListener("scroll", () => {
  const open = document.querySelector(".source:popover-open");
  if (open && Math.abs(scrollY - opened) > 90) open.hidePopover();
}, { passive: true });

/* ---------- Taking the controls ---------- */

for (const button of document.querySelectorAll("[data-take]")) {
  button.hidden = false;
  button.addEventListener("click", () => {
    const figure = button.closest("figure");
    const frame = figure.querySelector(".hung__frame");
    const page = document.createElement("iframe");
    page.title = button.dataset.title;
    page.src = button.dataset.take;
    page.className = "taken";
    const film = frame.querySelector("video");
    film?.pause();
    frame.replaceChildren(page);
    figure.querySelector("[data-play-toggle]")?.remove();
    figure.querySelector("[data-taken]").hidden = false;
    button.remove();
    page.addEventListener("load", () => page.focus(), { once: true });
  });
}
