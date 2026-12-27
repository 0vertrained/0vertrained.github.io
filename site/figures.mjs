// What the posts draw. Each is plain HTML or SVG, made from data that a tool in tools/ has checked, so it needs no script
// and can be read out. `text` is build.mjs's, and so is the rule that a number here says where it comes from: the data
// file or the table does, and `data-plain` tells the check so.

const cents = (dollars) => `${(dollars * 100).toFixed(1)}¢`;

/** What each of the 11 jobs cost: two pegs a row, for one agent and for the team, and the line between them. */
export function costs(rows, text) {
  const most = 0.08;
  const at = (dollars) => ((dollars / most) * 100).toFixed(1);
  const lines = rows.map(
    ([job, alone, team]) => `<tr role="row"><th scope="row" role="rowheader">${text(job)}</th><td class="costs__alone" role="cell">${cents(alone)}</td><td class="costs__track" role="presentation"><i style="--a: ${at(alone)}; --b: ${at(team)}"><b style="--at: ${at(alone)}"></b><b style="--at: ${at(team)}"></b></i></td><td class="costs__team" role="cell">${cents(team)}</td></tr>`,
  );
  return `<figure class="essay__figure" aria-labelledby="costs-title">
  <p class="essay__name" id="costs-title">What each job cost</p>
  <table class="costs" role="table">
    <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">The job</th><th scope="col" role="columnheader" class="costs__alone">One agent</th><td class="costs__track" role="presentation"></td><th scope="col" role="columnheader" class="costs__team">The team</th></tr></thead>
    <tbody role="rowgroup">${lines.join("")}</tbody>
  </table>
  <figcaption>Cents at list price, from <a href="https://github.com/0vertrained/Ensemble/blob/live-runs/runs/20261225-035357-benchmark6/switchyard.json">the gateway’s ledger of that run</a>. Each job was done once by either.</figcaption>
</figure>`;
}

/** Every call of the run of all 27 changes, as a brick on its job's stack. */
export function bricks(jobs, text) {
  const [wide, high, pitch, gap] = [31, 7, 40, 1.5];
  const most = Math.max(...jobs.map(([, calls]) => calls.length));
  const width = jobs.length * pitch - (pitch - wide);
  const height = most * (high + gap) + 1;
  const kinds = { a: "agent", r: "reviewer", t: "team" };
  const stacks = jobs.map(([title, calls], column) => {
    const x = column * pitch;
    const runs = [...calls].map((kind, row) => {
      // Bricks are laid by hand: none sits quite where the one below it does.
      const off = (((column * 7 + row * 13) % 5) - 2) * 0.45;
      return `<use href="#brick-${kinds[kind]}" x="${(x + off).toFixed(2)}" y="${(height - (row + 1) * (high + gap)).toFixed(1)}"/>`;
    });
    return `<g><title>${text(title)}: ${calls.length} calls</title>${runs.join("")}</g>`;
  });
  const brick = (kind) => `<g id="brick-${kind}" class="brick brick--${kind}"><rect width="${wide}" height="${high}" rx="1.2"/><path d="M1 .7H${wide - 1}"/></g>`;
  return `<figure class="essay__figure essay__figure--bricks" aria-labelledby="bricks-title">
  <div class="bricks">
    <div class="bricks__key">
      <p class="essay__name" id="bricks-title">All 27 real changes in one run. Every brick is one call to the model, and every stack is a job.</p>
      <ul><li class="brick--agent">The agent</li><li class="brick--reviewer">Its reviewer</li><li class="brick--team">The team</li></ul>
    </div>
    <svg viewBox="-2 0 ${width + 4} ${height}" preserveAspectRatio="none" role="img" aria-label="Twenty-seven stacks of bricks. In twenty-six of them one agent and its reviewer needed between three and twenty-six calls. The last one is more than twice as high as any other: forty calls by the agent and its reviewer, and fifteen by the team on top."><defs>${Object.values(kinds).map(brick).join("")}</defs>${stacks.join("")}</svg>
  </div>
  <figcaption>From <a href="https://github.com/0vertrained/Ensemble/tree/live-runs/runs/20261227-052519-benchmark11">the run’s own logs</a>, in the order the calls came. The jobs stand in the order of the benchmark’s list.</figcaption>
</figure>`.replace(/All 27 real/, '<span data-plain>All 27</span> real');
}

/** The five models as pegs on the wall, as on the front page, and what a perfect router would have done. */
export function board() {
  const models = [
    ["Claude Haiku 5.5", "94%", "$0.0037"],
    ["GLM 5.4", "71%", "$0.055"],
    ["Kimi K2.7 Code", "70%", "$0.022"],
    ["DeepSeek V4.1 Flash", "65%", "$0.0061"],
    ["Gemma 4 31B, the default until then", "43%", "$0.0018"],
    ["A perfect router, in hindsight", "100%", "$0.0041"],
  ];
  const line = (v) => `<p class="pegs__line" style="--v:${v}"><span data-plain>${v}%</span></p>`;
  const cost = (h, dollars, between) => `<p class="pegs__cost${between ? " pegs__cost--between" : ""}" data-plain style="--h:${h}">${dollars}</p>`;
  const peg = (kind, h, v, side, words) => `<p class="peg peg--${kind}" style="--h:${h};--v:${v}"><i></i><span class="peg__${side}" data-plain>${words}</span></p>`;
  return `<figure class="essay__figure pegs" aria-labelledby="board-title">
  <p class="pegs__title" id="board-title">Answers that passed, against the cost of a prompt</p>
  <table class="said">
    <caption>Five models on the same 82 of Ensemble’s prompts</caption>
    <thead><tr><th scope="col">Model</th><th scope="col">Passed</th><th scope="col">Cost a prompt</th></tr></thead>
    <tbody>${models.map(([name, passed, price]) => `<tr><th scope="row">${name}</th><td>${passed}</td><td>${price}</td></tr>`).join("")}</tbody>
  </table>
  <div class="pegs__board" aria-hidden="true">
    ${[100, 80, 60, 40].map(line).join("")}
    ${cost(0, "$0.001")}${cost(23.9, "$0.003", true)}${cost(50, "$0.01")}${cost(73.9, "$0.03", true)}${cost(97, "$0.10")}
    ${peg("ghost", 30.6, 100, "right", "A perfect router, in hindsight")}
    ${peg("best", 28.4, 94, "right", "Claude Haiku 5.5, 94%")}
    ${peg("deepseek", 39.3, 65, "up", "DeepSeek V4.1 Flash, 65%")}
    ${peg("kimi", 67.1, 70, "up", "Kimi K2.7 Code, 70%")}
    ${peg("glm", 87, 71, "up", "GLM 5.4, 71%")}
    ${peg("old", 12.8, 43, "right", "Gemma 4 31B, 43%: my default until then")}
  </div>
  <figcaption>The same prompts for every model, and both judges on every answer. The scale of cost is logarithmic. <a href="https://github.com/0vertrained/Switchyard/blob/main/docs/results.md">The results in full</a>.</figcaption>
</figure>`;
}

/** A piece of a real screen, hung on the wall: as it is on a computer, and on a phone for a phone. */
export const screen = (up, { name, wide, narrow, alt, said }) => `<figure class="essay__figure essay__figure--screen hung">
  <div class="hung__frame"><picture><source media="(max-width: 47.99rem)" srcset="${up}assets/img/writing/${name}-narrow.webp" width="${narrow[0]}" height="${narrow[1]}"><img src="${up}assets/img/writing/${name}.webp" width="${wide[0]}" height="${wide[1]}" loading="lazy" decoding="async" alt="${alt}"></picture></div>
  <figcaption>${said}</figcaption>
</figure>`;
