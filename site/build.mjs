// Writes the case studies, the film's page, the posts and 404.html: site/pages/*.html in, work/*/index.html out unless a
// page names a folder of its own, and site/writing/*.html in, writing/*/index.html and writing/feed.xml out. Nothing to install, and nothing runs on the server; the pages it writes
// are committed, and GitHub Pages serves them as they are.
//
//   node site/build.mjs           writes the pages
//   node site/build.mjs --check   writes nothing, and fails if a page is out of date or a number has no source
//
// A page is HTML with a few marks in it:
//
//   [[$0.49|ensemble.cost.team]]   a number, and the fact in facts.json it is. On the page it opens its source.
//   {{plain 2:10 am}}              a number that needs no source, let through the check
//   {{dots 51}} {{dots 18 3}}      as many dots, the last three of them hollow
//   {{facts a.b a.c}}              a table of these facts, out of facts.json
//   {{note knee out}}              Caduceus's made-up referrals, before and after its de-identifier, run here
//   {{ways}}                       a list of every page, for the one that isn't there
//   {{costs}} {{bricks}} …         what a post draws, from figures.mjs
//
// Every number on a page is one of the first two, a date, or part of a name listed in NAMES. The check says which
// isn't, so nothing is claimed here that doesn't say how it was measured.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { POLICY, tell } from "../assets/js/parts/hatch.js";
import { deidentify } from "../assets/js/parts/safe-harbor.js";
import { board, bricks, costs, screen } from "./figures.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const site = JSON.parse(read("site/site.json"));
const facts = JSON.parse(read("site/facts.json"));
const checking = process.argv.includes("--check");
const complaints = [];
const complain = (page, what) => complaints.push(`${page}: ${what}`);

const up = "../../"; // every page here is written as two folders down; one that isn't is put right at the end
const text = (s) => s.replace(/&(?!\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/* ---------- Numbers and their sources ---------- */

const idOf = (key) => `source-${key.replaceAll(".", "-")}`;
const ownLink = (href) => (href.startsWith(site.url) ? up + href.slice(site.url.length) : href);

/** What opens when a number is pressed: what was measured, when, what it doesn't say, and where to check. */
function source(key) {
  const { is, when, limit, link } = facts[key];
  return `<div class="source" popover id="${idOf(key)}">
      <p>${is}</p>${limit ? `\n      <p><b>What it doesn’t say</b> ${limit}</p>` : ""}
      <p class="source__foot">${when ? `<span>${when}</span> ` : ""}<a href="${ownLink(link[1])}">${link[0]}</a></p>
    </div>`;
}

const plain = (value) => (Array.isArray(value) ? value[0] : value);

/** A row of dots, or as many rows as they need. The last `off` are hollow. */
function dots(total, off = 0, across = Math.min(total, 39)) {
  const pitch = 10;
  const rows = [];
  for (let from = 0; from < total; from += across) rows.push([from, Math.min(across, total - from)]);
  const line = (row, from, count) => `M${from * pitch + 5} ${row * pitch + 5}h${(count - 1) * pitch + 0.5}`;
  const lines = (first, end) =>
    rows.flatMap(([from, count], row) => {
      const [a, b] = [Math.max(first, from), Math.min(end, from + count)];
      return a < b ? [line(row, a - from, b - a)] : [];
    }).join("");
  const [width, height] = [across * pitch, rows.length * pitch];
  const hollow = off ? `<path class="dots__off" d="${lines(total - off, total)}"/><path class="dots__hole" d="${lines(total - off, total)}"/>` : "";
  return `<svg class="dots" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false"><path d="${lines(0, total - off)}"/>${hollow}</svg>`;
}

function table(keys) {
  const rows = keys.map((key) => {
    const { value, is, when, link } = facts[key];
    return `<tr><td>${plain(value)}</td><td>${is}</td><td>${when ? `${when}<br>` : ""}<a href="${ownLink(link[1])}">${link[0]}</a></td></tr>`;
  });
  return `<table><thead><tr><th scope="col">Result</th><th scope="col">What was measured</th><th scope="col">When, and where to check</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

/* ---------- What Caduceus's de-identifier makes of a referral, for a page without scripts ---------- */

const notes = JSON.parse(read("assets/data/caduceus-notes.json"));

const tokens = ({ pieces }) => pieces.map(({ text: piece, mark }) => `<span${mark ? ' class="token"' : ""} data-plain>${text(piece)}</span>`).join("");

const note = {
  in({ made }) {
    const marks = made.marks.toSorted((a, b) => a.from - b.from);
    const at = (from, to) => text(made.source.slice(from, to).join(""));
    const ends = [0, ...marks.map((mark) => mark.to)];
    return [...marks, { from: made.source.length }].map((mark, i) => `<span data-plain>${at(ends[i], mark.from)}</span>${mark.to ? `<mark data-plain>${at(mark.from, mark.to)}</mark>` : ""}`).join("");
  },
  out: ({ made }) => tokens(made),
  stamp: ({ made }) => `${POLICY}<br data-plain>${createHash("sha256").update(made.text).digest("hex").slice(0, 12)}…`,
  said: (it) => tell(it.made, it),
};

/** One line the way people write it: what went out until the de-identifier was rewritten, and what does now. */
function slip(id, line, identifier) {
  const now = tokens(deidentify(line, notes.find((n) => n.id === id).patient));
  const got = (html) => html.replace(text(identifier), `<b class="through" data-plain>${text(identifier)}</b><span data-plain></span>`);
  return `<li><p class="slip"><span class="said">Before: </span><span data-plain>${got(text(line))}</span></p><p class="slip"><span class="said">Now: </span>${got(now)}</p></li>`;
}

/* ---------- What the posts draw ---------- */

const oneAgent = JSON.parse(read("site/data/one-agent.json"));
const drawn = {
  costs: () => costs(oneAgent.costs, text),
  bricks: () => bricks(oneAgent.calls, text),
  board,
  fax: () =>
    screen(up, {
      name: "fax-check",
      wide: [1460, 552],
      narrow: [1098, 972],
      alt: "A field in Caduceus called Referral number. A warning says: read with 14% confidence, below 90%. Under it are the piece of the fax with the number on it, the number as it was read, a box to tick that says Matches the fax, and a link that says Not on the fax: ask the clinic.",
      said: "A field Caduceus isn’t sure of. The clinic and the patient are made up.",
    }),
  knee: () =>
    screen(up, {
      name: "other-knee",
      wide: [1152, 804],
      narrow: [1104, 1530],
      alt: "Coverage criteria in Caduceus, five of six met. The first is arthritis of the knee being replaced, and it is not met: the left knee is charted, but the request is for the right side. Check which side the clinic meant.",
      said: "The same mix-up in Caduceus today. The clinic and the patient are made up.",
    }),
};

function fill(body, page) {
  const used = new Set();
  const known = (key) => {
    if (!facts[key]) complain(page, `there is no fact called ${key}`);
    return Boolean(facts[key]);
  };
  const filled = body
    .replace(/\{\{dots (\d+)(?: (\d+))?(?: across (\d+))?\}\}/g, (_, n, off, across) => dots(Number(n), Number(off ?? 0), across && Number(across)))
    .replace(/\{\{note (\w+) (\w+)\}\}/g, (_, id, part) => {
      const it = notes.find((n) => n.id === id);
      return note[part]({ ...it, made: deidentify(it.text, it.patient) });
    })
    .replace(/\{\{slip ([^|}]+)\|([^|}]+)\|([^|}]+)\}\}/g, (_, id, line, identifier) => slip(id, line, identifier))
    .replace(/\{\{facts ([^}]+)\}\}/g, (_, keys) => table(keys.trim().split(/\s+/).filter(known)))
    .replace(/\{\{(\w+)\}\}/g, (mark, name) => drawn[name]?.() ?? mark)
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]([,.;:)?!]*)/g, (_, words, key, mark) => {
      if (!known(key)) return words + mark;
      if (![facts[key].value].flat().includes(words)) complain(page, `“${words}” is not how facts.json gives ${key}: ${[facts[key].value].flat().join(", or ")}`);
      used.add(key);
      const number = `<button class="fact" type="button" popovertarget="${idOf(key)}">${words}</button>`;
      return mark ? `<span class="held">${number}${mark}</span>` : number; // a line may not begin with a comma
    });
  return { filled, sources: [...used].map(source).join("\n    ") };
}

/* ---------- Numbers without one ---------- */

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const NAMES = [
  new RegExp(`(?:${MONTHS}) 20\\d\\d`, "g"),
  new RegExp(`(?:${MONTHS}) \\d{1,2}(?: (?:and|to|or) (?:(?:${MONTHS}) )?\\d{1,2})?(?:, 20\\d\\d)?`, "g"),
  /0VERTRAINED|0vertrained|VT323|FSRS-7|Haiku \d\.\d|gemma4:31b|Gemma 4 31B|glm-5\.\d|GLM 5\.4|ROS&nbsp;2|Kimi K2\.[67](?: Code)?|DeepSeek V4\.1 Flash|Qwen2\.5-1\.5B|p95|95th percentile|WCAG 2\.2|© 2026/g,
  /\d{1,2}:\d\d(?: [ap]m)?/g,
];

function strayNumbers(html) {
  let words = html
    .replace(/<(script|style|svg|title|head|table)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<button class="fact"[\s\S]*?<\/button>/g, " ")
    .replace(/<div class="source" popover[\s\S]*?<\/div>/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*data-plain[^>]*>[^<]*/g, " ")
    .replace(/<[^>]+>/g, " ");
  for (const name of NAMES) words = words.replace(name, " ");
  return [...words.matchAll(/\S*\s?\S*\d[\d.,%:]*\s?\S*/g)].map((m) => m[0].trim());
}

/* ---------- A page ---------- */

// The same few lines stand in the head of the front page.
const arrive = `
    // From one page of the site to the next, the old one stays in view until this one's light is drawn (day.js).
    (function (html) {
      var shown = "::view-transition-new(root)", drawn = false;
      html.classList.add("js");
      window.arrive = function () { drawn = true; };
      addEventListener("pagereveal", function (event) {
        if (event.viewTransition && !drawn) event.viewTransition.ready.then(function () {
          var wait = html.animate({ opacity: [0, 0] }, { duration: 1600, pseudoElement: shown, fill: "forwards" });
          window.arrive = function () {
            window.arrive = function () {};
            html.animate({ opacity: [0, 1] }, { duration: 340, easing: "ease-out", pseudoElement: shown, fill: "forwards" });
            wait.cancel();
          };
          if (drawn) window.arrive();
          wait.finished.then(window.arrive, function () {});
        }, function () {});
      });
    })(document.documentElement);
  `;

const still = (name) =>
  `<picture class="still"><source media="(max-width: 47.99rem)" srcset="${up}assets/img/day/${name}-narrow.webp"><img src="${up}assets/img/day/${name}.webp" alt="" loading="lazy" decoding="async"></picture>`;

/** The wall's colour where there is no light to work it out by, and words at full strength on one that is mid-grey. */
const flat = (s) => `--flat: ${s.flat}${s.between ? "; --flat-ink: #fff; --flat-soft: 100%" : ""}`;

/** A scene without an hour of its own has the one that it is. */
const scene = (key, s) => `data-scene data-word="${s.word}"${s.at ? ` data-at="${s.at}"` : ""} data-pan="${s.pan}" style="${flat(s)}"`;

const hrefOf = (stop) => (["writing", "more", "about"].includes(stop.id) ? `${up}#${stop.id}` : `${up}work/${stop.id}/`);
const dated = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "long" });

/** What search engines and shared links are told about a page. */
function described(meta) {
  const address = site.url + meta.folder;
  const post = meta.date && {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: meta.title,
    description: meta.description,
    datePublished: meta.date,
    author: { "@type": "Person", name: "Rami Martinez", url: site.url },
    image: `${site.url}assets/img/${meta.share}`,
    mainEntityOfPage: address,
  };
  const { film } = meta;
  const showing = film && {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: meta.shareTitle,
    description: meta.description,
    thumbnailUrl: site.url + film.still,
    contentUrl: site.url + film.file,
    uploadDate: film.since,
    duration: `PT${film.seconds}S`,
  };
  return `  <meta name="description" content="${text(meta.description)}">
  <link rel="canonical" href="${address}">
  <meta property="og:type" content="${film ? "video.other" : "article"}">
  <meta property="og:url" content="${address}">
  <meta property="og:title" content="${text(meta.shareTitle ?? meta.title)}">
  <meta property="og:description" content="${text(meta.shareLine ?? meta.description)}">
  <meta property="og:image" content="${site.url}assets/img/${meta.share}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${text(meta.shareAlt)}">
  <meta name="twitter:card" content="summary_large_image">${post ? `
  <meta property="article:published_time" content="${meta.date}">
  <link rel="alternate" type="application/atom+xml" title="Rami Martinez" href="../feed.xml">
  <script type="application/ld+json">${JSON.stringify(post)}</script>` : ""}${film ? `
  <meta property="og:video" content="${site.url}${film.file}">
  <meta property="og:video:type" content="video/mp4">
  <meta property="og:video:width" content="${film.wide}">
  <meta property="og:video:height" content="${film.high}">
  <script type="application/ld+json">${JSON.stringify(showing)}</script>` : ""}`;
}

/** The way out: the next project, already standing there. */
const onward = (next, nextScene, id, all = ["#work", "All the work"]) => `
      <section class="scene scene--next${nextScene.night ? " scene--night" : ""}" ${scene(id, nextScene)} data-down aria-labelledby="next-title">
        <div class="scene__gap">${still(nextScene.still)}</div>
        <div class="wall" id="next">
          <div class="next${next.link.startsWith("writing/") ? " next--post" : ""}">
            <h2 id="next-title"><span class="said">Next: ${next.name}. </span><a href="${up}${next.link}">${next.finding}</a></h2>
            <div>
              <p class="lede">${next.line}</p>
              <div class="acts">
                <a class="button button--main" href="${up}${next.link}">${next.act}</a>
                <a class="button" href="${up}${all[0]}">${all[1]}</a>
              </div>
            </div>
          </div>
        </div>
      </section>
`;

const isName = (name) => (/^(Ensemble|Caduceus|Switchyard|Lattice|0VERTRAINED|Astrolabe)$/.test(name) ? ' translate="no"' : "");

/** Every page there is, for somebody who has come to one there isn't. */
const ways = () => `<ul class="ways">
              <li><a href="${up}">The front page</a><span>The work in brief, and how to reach me</span></li>
              <li><a href="${up}film/">The film</a><span>The work in {{plain 39}} seconds, without sound</span></li>
${Object.values(site.next).filter(({ link }) => link.startsWith("work/")).map(({ name, finding, link }) => `              <li><a href="${up}${link}"${isName(name)}>${name}</a><span>${finding}</span></li>`).join("\n")}
              <li><a href="${up}#writing">Writing</a><span>Three posts, on agents, routers and a hospital</span></li>
              <li><a href="${up}assets/Rami-Martinez-AI-Engineer.pdf" type="application/pdf">The résumé</a><span>One page, PDF</span></li>
            </ul>`;

function layout(meta, body, sources) {
  const mine = site.scenes[meta.scene];
  const next = site.next[meta.next];
  const nextScene = site.scenes[meta.next];
  const end = nextScene ?? mine; // the scene that the foot of the page belongs to
  const mark = (stop) => (stop.id === meta.stop ? ` aria-current="${meta.slug === stop.id ? "page" : "true"}"` : "");
  const kind = meta.lost ? "ways back" : meta.film ? "film" : meta.date ? "post" : "case study";
  return `<!doctype html>
<!-- Written by site/build.mjs from ${meta.source}. Change that one, and build again. -->
<html lang="en" class="study${mine.night ? " study--night dark sky-dark" : ""}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${text(meta.date ? `${meta.title.replace(/([^.])$/, "$1.")} By Rami Martinez` : meta.title)}</title>
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="${meta.sky}">
  <link rel="icon" href="${up}assets/img/favicon.svg" type="image/svg+xml">
${meta.lost ? '  <meta name="robots" content="noindex">' : described(meta)}
  <link rel="preload" href="${up}assets/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${up}assets/css/day.css">
  <link rel="stylesheet" href="${up}assets/css/study.css">${meta.date ? `
  <link rel="preload" href="${up}assets/fonts/source-serif-4.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${up}assets/css/writing.css">` : ""}${(meta.styles ?? []).map((s) => `\n  <link rel="stylesheet" href="${up}assets/css/parts/${s}">`).join("")}
  <link rel="modulepreload" href="${up}assets/js/day.js">
  <link rel="modulepreload" href="${up}assets/js/scene.js">
  <link rel="modulepreload" href="${up}assets/js/plaster.js">
  <link rel="modulepreload" href="${up}assets/js/sky.js">
  <link rel="modulepreload" href="${up}assets/js/skyline.js">
  <link rel="modulepreload" href="${up}assets/js/skyline-data.js">
  <link rel="modulepreload" href="${up}assets/js/land.js">
  <link rel="modulepreload" href="${up}assets/js/palette.js">
  <script>${arrive}</script>
  <noscript><style>video[data-play], [data-needs-js] { display: none !important }</style></noscript>
  <script type="module" src="${up}assets/js/day.js"></script>
  <script type="module" src="${up}assets/js/study.js"></script>
</head>
<body>
  <a class="skip" href="#main">Skip to the ${kind}</a>

  <header class="top" data-top>
    <div class="top__in">
      <a class="top__name" href="${up}">Rami Martinez<span class="top__clock" data-clock aria-hidden="true"></span></a>
      <nav class="path" data-path aria-label="The work">
        <svg class="path__line" viewBox="0 0 720 60" preserveAspectRatio="none" aria-hidden="true" focusable="false"><polyline points="" vector-effect="non-scaling-stroke"></polyline></svg>
        <ul class="path__stops">
${site.stops.map((s) => `          <li><a href="${hrefOf(s)}" data-at="${s.at}"${mark(s)}><b${isName(s.name)}>${s.name}</b> <span>${s.what}</span></a></li>`).join("\n")}
        </ul>
        <span class="path__sun" data-sun aria-hidden="true" hidden></span>
      </nav>
      <nav class="top__links" aria-label="Elsewhere">
        <a href="https://github.com/0vertrained">GitHub</a>
        <a href="https://www.linkedin.com/in/rami-m-2931099b">LinkedIn</a>
        <a href="${up}assets/Rami-Martinez-AI-Engineer.pdf" type="application/pdf">Résumé</a>
      </nav>
      <button class="top__menu" type="button" data-menu-open aria-haspopup="dialog">Menu</button>
    </div>
  </header>

  <dialog class="menu" data-menu aria-label="Menu">
    <div class="menu__head">
      <p>Rami Martinez</p>
      <button class="top__menu" type="button" data-menu-close>Close</button>
    </div>
    <ul class="menu__stops">
${site.stops.map((s) => `      <li><a href="${hrefOf(s)}"${mark(s)}><time>${s.time}</time><span><b${isName(s.name)}>${s.name}</b> ${s.menu}</span></a></li>`).join("\n")}
    </ul>
    <p class="menu__links">
      <a href="${up}">Front page</a>
      <a href="${up}assets/Rami-Martinez-AI-Engineer.pdf" type="application/pdf">Résumé</a>
      <a href="https://www.linkedin.com/in/rami-m-2931099b">LinkedIn</a>
      <a href="https://github.com/0vertrained">GitHub</a>
    </p>
  </dialog>

  <div class="day" data-day data-land="${up}assets/img/land/">
    <canvas class="stage" data-stage aria-hidden="true"></canvas>
    <canvas class="front" data-front aria-hidden="true"></canvas>

    <main class="page" id="main" data-page>
      <article class="scene scene--study${mine.night ? " scene--night" : ""}${next ? "" : " scene--last"}" ${scene(meta.scene, mine)} aria-labelledby="title">
        ${still(mine.still)}
        <div class="wall" id="${meta.scene}">
${body.trimEnd()}
        </div>
      </article>
${next ? onward(next, nextScene, meta.next, meta.date ? ["#writing", "All three posts"] : undefined) : ""}
    ${sources}
    </main>

    <footer class="colophon${end.night ? " colophon--night" : ""} page" style="${flat(end)}">
      <div class="colophon__in">
        <p>${meta.lost ? "" : "Press a number with a dotted line under it to see how it was measured. "}<span class="live">The light is Santa Fe’s ${meta.lost ? "as it is now" : "at the hour over the page, on December 26, 2026"}, worked out in your browser.</span><span class="stills">The pictures are stills of December 26, 2026 in Santa Fe. In a browser that can draw it, the light is live.</span> <a href="${up}#about">Who I am, and how to reach me</a>.</p>
        <p>© 2026 Rami Martinez. Nothing about your visit is tracked.</p>
        <button type="button" data-track-toggle hidden>Show what a computer picks out of the view</button>
      </div>
    </footer>
  </div>
</body>
</html>
`;
}

/* ---------- A post ---------- */

/** A title, each of whose sentences stays on a line of its own while there is room for it. */
const sentences = (title) => title.split(/(?<=\.) /).map((sentence) => `<span data-plain>${sentence.replace(/\S+-\S+/, '<span class="held">$&</span><span data-plain></span>')}</span>`).join(" ");

/** Its title, what it comes to, and who wrote it when, over its sections. */
function essay(meta, filled) {
  const words = filled.replace(/<figure[\s\S]*?<\/figure>/g, " ").replace(/<div class="source"[\s\S]*?<\/div>/g, " ").replace(/<[^>]+>/g, " ").trim().split(/\s+/).length;
  const minutes = ["", "One minute", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"][Math.max(1, Math.round(words / 230))];
  return `          <header class="essay__head">
            <h1 id="title">${sentences(meta.title)}</h1>
            <p class="essay__stand">${meta.stand}</p>
            <p class="essay__by"><a href="${up}#about">Rami Martinez</a> <time datetime="${meta.date}">${dated(meta.date)}</time> <span>${minutes} minutes to read</span></p>
          </header>
          <div class="essay">
${filled.trim()}
          <section class="essay__end"><p>Think I’ve got something wrong? <a href="https://www.linkedin.com/in/rami-m-2931099b">Tell me on LinkedIn</a>.</p></section>
          </div>`;
}

/** What a feed reader is told about the posts. */
function feed(posts) {
  const newest = posts.map(({ date }) => date).sort().at(-1);
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Rami Martinez</title>
  <subtitle>Posts on agents, evals and the people who use what we build</subtitle>
  <link href="${site.url}writing/feed.xml" rel="self"/>
  <link href="${site.url}#writing"/>
  <id>${site.url}</id>
  <updated>${newest}T12:00:00Z</updated>
  <author><name>Rami Martinez</name></author>
${posts.map((meta) => `  <entry>
    <title>${text(meta.title)}</title>
    <link href="${site.url}${meta.folder}"/>
    <id>${site.url}${meta.folder}</id>
    <published>${meta.date}T12:00:00Z</published>
    <updated>${meta.date}T12:00:00Z</updated>
    <summary>${text(meta.stand)}</summary>
  </entry>`).join("\n")}
</feed>
`;
}

/* ---------- All of them ---------- */

function write(path, content, page) {
  if (checking) {
    if (read(path) !== content) complain(page, `${path} is not what site/ makes; run node site/build.mjs`);
    return;
  }
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
  console.log(`${path}  ${(content.length / 1024).toFixed(0)} KB`);
}

const usedFacts = new Set();
const posts = [];
for (const [from, to] of [["pages", "work"], ["writing", "writing"]]) for (const file of readdirSync(join(here, from)).sort()) {
  const [, head, body] = read(`site/${from}/${file}`).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const meta = JSON.parse(head);
  meta.slug ??= file.replace(".html", "");
  meta.source = `site/${from}/${file}`;
  meta.folder ??= `${to}/${meta.slug}/`;
  if (meta.date) {
    meta.stop = "writing";
    posts.push(meta);
  }
  for (const [, key] of body.matchAll(/\|([\w.-]+)\]\]/g)) usedFacts.add(key);
  for (const [, keys] of body.matchAll(/\{\{facts ([^}]+)\}\}/g)) for (const key of keys.trim().split(/\s+/)) usedFacts.add(key);
  const { filled, sources } = fill(body, meta.slug);
  let html = layout(meta, (meta.date ? essay(meta, filled) : filled).replace("{{ways}}", ways), sources).replace(/\{\{plain ([^}]+)\}\}/g, (_, words) => `<span data-plain>${words}</span>`);
  // A missing page can be missing anywhere, so its links are written from the root.
  if (meta.lost) html = html.replaceAll(`"${up}`, '"/').replaceAll(`srcset="${up}`, 'srcset="/');
  if (meta.folder.split("/").length === 2) html = html.replaceAll(up, "../");
  for (const stray of new Set(strayNumbers(html.slice(html.indexOf("<main"))))) complain(meta.slug, `“${stray}” has no source`);
  write(meta.lost ? `${meta.slug}.html` : `${meta.folder}index.html`, html, meta.slug);
}
write("writing/feed.xml", feed(site.posts.map((slug) => posts.find((meta) => meta.slug === slug))), "feed");

for (const key of Object.keys(facts)) if (!usedFacts.has(key)) complain("facts.json", `${key} is on no page`);
if (complaints.length) {
  console.error(complaints.join("\n"));
  process.exitCode = 1;
}
