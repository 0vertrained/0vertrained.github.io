// Switchyard's results as pegs in the wall, to try a choice of model on. Two cords are strung across the board: one at
// the lowest share of answers that will do, one at the most a prompt may cost. A model that is under the one or past the
// other falls off the wall, and what is left says which model to use. The numbers are in the page; nothing is fetched.

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const COUNT = ["None", "One", "Two", "Three", "Four", "All five"];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// The board: from 36% at its foot to 104% at its top, and from a tenth of a cent at its left to ten cents, by tens.
const topOf = (share) => (104 - share) / 68;
const costAt = (x) => 0.001 * 100 ** x;
const dollars = (cost) => `$${cost < 0.0095 ? cost.toFixed(4).replace(/0$/, "") : cost.toFixed(3).replace(/0$/, "")}`;

export function initPegs(root) {
  const board = root.querySelector("[data-board]");
  const said = root.querySelector("[data-left]");
  const pegs = [...board.querySelectorAll("[data-model]")].map((peg) => ({
    peg,
    name: peg.dataset.model,
    pass: Number(peg.dataset.pass),
    cost: Number(peg.dataset.cost),
    note: peg.dataset.note ?? "",
  }));
  const dials = Object.fromEntries(["pass", "cost"].map((name) => [name, { cord: root.querySelector(`[data-cord="${name}"]`), slider: root.querySelector(`[data-set="${name}"]`), shown: root.querySelector(`[data-shown="${name}"]`) }]));
  const set = { pass: Number(dials.pass.slider.value), cost: Number(dials.cost.slider.value) / 100 };

  function show(first) {
    const most = set.cost >= 1 ? Infinity : costAt(set.cost);
    dials.pass.cord.style.setProperty("--at", topOf(set.pass).toFixed(4));
    dials.cost.cord.style.setProperty("--at", set.cost.toFixed(4));
    const text = { pass: `${set.pass}%`, cost: most === Infinity ? "any price" : dollars(most) };
    for (const name of ["pass", "cost"]) {
      dials[name].shown.textContent = text[name];
      dials[name].slider.setAttribute("aria-valuetext", text[name]);
      dials[name].slider.value = name === "pass" ? set.pass : Math.round(set.cost * 100);
    }
    const left = pegs.filter((m) => m.pass >= set.pass && m.cost <= most * 1.0001);
    const pick = left.reduce((best, m) => (!best || m.cost < best.cost ? m : best), null);
    for (const m of pegs) {
      m.peg.classList.toggle("peg--out", !left.includes(m));
      m.peg.classList.toggle("peg--pick", m === pick);
    }
    const words = !left.length
      ? set.pass > 94 ? "None is left. Not one of the five is that good." : "None is left at that price."
      : left.length === 1
        ? `One model is left: ${pick.name}, at ${dollars(pick.cost)} a prompt.${pick.note}`
        : `${COUNT[left.length]} ${left.length === 5 ? "are left" : "models are left"}, and the cheapest is ${pick.name}, at ${dollars(pick.cost)} a prompt.${pick.note}`;
    if (said.textContent !== words || first) said.textContent = words;
  }

  for (const [name, { slider, cord }] of Object.entries(dials)) {
    slider.addEventListener("input", () => {
      set[name] = name === "pass" ? Number(slider.value) : Number(slider.value) / 100;
      show();
    });
    // The cords can be taken hold of too, by the bead at their end or anywhere along them.
    const take = (event) => {
      const box = board.getBoundingClientRect();
      if (name === "pass") set.pass = Math.round(clamp(104 - ((event.clientY - box.top) / box.height) * 68, 40, 100));
      else set.cost = clamp((event.clientX - box.left) / box.width, 0.08, 1);
      show();
    };
    cord.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button) return;
      event.preventDefault();
      cord.setPointerCapture(event.pointerId);
      cord.classList.add("cord--held");
    });
    cord.addEventListener("pointermove", (event) => cord.hasPointerCapture(event.pointerId) && take(event));
    for (const end of ["pointerup", "pointercancel"]) cord.addEventListener(end, () => cord.classList.remove("cord--held"));
  }

  root.classList.add("pegs--live");
  if (calm.matches) return show(true);
  // It opens with every model on the wall, and the cord goes up to where the page's own choice was made.
  const wanted = set.pass;
  set.pass = 40;
  show(true);
  let started = 0;
  const rise = (time) => {
    started ||= time;
    const t = clamp((time - started - 1100) / 900, 0, 1);
    if (set.pass === 40 || t > 0) {
      set.pass = Math.round(40 + (wanted - 40) * (t * t * (3 - 2 * t)));
      show();
    }
    if (t < 1 && !root.contains(document.activeElement)) requestAnimationFrame(rise);
  };
  new IntersectionObserver(([entry], watch) => {
    if (!entry.isIntersecting) return;
    watch.disconnect();
    requestAnimationFrame(rise);
  }, { threshold: 0.5 }).observe(board);
}
