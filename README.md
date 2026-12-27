# 0vertrained.github.io

Rami Martinez's portfolio, served by GitHub Pages at https://0vertrained.github.io: a front page that is one day
in Santa Fe, with the work in brief along it, and a case study for each project.

The pages are plain HTML, CSS and JavaScript modules, with no framework. They work without JavaScript; the
scripts add the light and the parts that move. The case studies are put together by one small script with nothing to
install, and committed, so GitHub Pages serves every page as it is.

## The pages

- `index.html` is the front page. A plaster wall stands in front of the mountains, each scene has a word
  standing on it, and the work hangs below, lit by the scene's own hour:

  | Scene | Word | Hour |
  | --- | --- | --- |
  | The opening | RAMI | whatever it is now |
  | Ensemble | ENSEMBLE | 2:10 am |
  | Caduceus | CADUCEUS | 10:40 am |
  | Switchyard | SWITCHYARD | noon |
  | Experience | EXPERIENCE | 4:18 pm |
  | Lattice and 0VERTRAINED | MORE | 8:49 pm, as the moon comes over the range |
  | About and contact | MARTINEZ | 7:32 the next morning |

  The hours belong to December 26, 2026, and are written on each section (`data-at`), with its word
  (`data-word`) and how far the view is turned (`data-pan`). The page has a stylesheet and a script to itself,
  `assets/css/day.css` and `assets/js/day.js`.
- `work/ensemble/` is a case study on the same wall as the front page (below). The others, `work/caduceus/`,
  `work/switchyard/`, `work/lattice/`, `work/overtrained/` and `work/experience/`, are still the earlier design,
  written by hand on `assets/css/site.css` and `assets/js/main.js`, and are being moved over one by one. A number
  shown on the front page and in a case study is changed in both.
- `404.html` is what GitHub Pages serves for an address with nothing at it. Its links are written from the
  root so they work at any depth.
- `assets/img/share/` holds the picture each case study's link unfolds into when it is shared, and
  `assets/img/og.jpg` the front page's. Serve the site, then `node tools/share/build.cjs` draws all six again,
  the five from the site's own fonts and screenshots and the front page's from its opening.
- `sitemap.xml` lists the pages for search engines, so a new page goes in it.

## The case studies

A case study is its project's scene on the front page, opened up: the same word at the same hour, with something to
operate where the front page has a recording. Reading brings the wall up to the links, and the word goes down into it.
The way out runs the hours to the next project, which is standing there as its own page opens, so going from page to
page never breaks the day: the old page stays in view until the new one's light is drawn, and the light starts as it
was (`handOver` and `takeOver` in `assets/js/day.js`, and the script in each page's head).

- **Sources.** `site/pages/*.html` holds what each page says, `site/facts.json` every number with what was
  measured, when, what it doesn't say and where to check, and `site/site.json` the hours, words and links the pages
  share. `node site/build.mjs` writes the pages into `work/`.
- **A number says where it comes from.** In a page's source it is written `[[$0.49|ensemble.cost.team]]`. On the page
  it has a dotted line under it, and pressing it shows its source. `node site/build.mjs --check` fails when a number has
  none, when it differs from the facts file, or when a page is not what the build makes; the workflow
  `check-pages.yml` runs it on every push.
- **What there is to operate.** `assets/js/study.js` loads a page's part from `assets/js/parts/`. Ensemble's
  (`ways.js`) plays back the same 11 jobs done three ways, from the logs of its own benchmark runs, which
  `tools/ensemble/ways.py` packs into `assets/data/ensemble-ways.json` after checking them against the totals the
  benchmark reported.

## The day

- **Down the page.** While a scene is being read its hour stands still. Over the bare wall between two scenes the
  scroll runs the hours to the next: the light turns, the letters sink into the parapet one after another, the
  view opens a little, and the next word comes up in the light of its own hour. The hours are spread so that the
  light changes at an even pace, slowly through a twilight and quickly through the middle of a night. The
  opening keeps to the clock in Santa Fe. The line over the page is the sun's height through it all, with a
  stop for each scene, and the sun on it can be dragged.
- **The light.** `assets/js/sky.js` works out where the sun and moon stand over Santa Fe at any minute (NOAA's
  solar equations, and the Astronomical Almanac's short series for the moon), and the light they give.
  `assets/js/scene.js` draws it in WebGL 2: the sky from the sun's height, the sun, the moon with its phase,
  the 5,588 stars to magnitude 7 that pass over the range (Hipparcos), and the wall, a height field of plaster lit
  with a shadow traced for every pixel. `assets/js/plaster.js` casts the words in it, in a worker, so that the
  page never waits for one. Screens on the wall light it after dark, in the colour of what they show.
- **The land.** The skyline is traced from USGS elevation data (`assets/js/skyline-data.js`), and the land below
  it is fifteen photographs of the view, one per light of the day, blended by the sun's height
  (`assets/js/land.js`, `assets/img/land/`). A scene rests on one of them; the others pass by on the way, at half
  the size, and are fetched a scene ahead of the reader. `tools/sky/` holds the tools that made the skyline, the
  stars and the photographs, and says how to make another set.
- **The page over it.** The words are ordinary HTML. The canvas sticks to the top of the window once the wall
  has come up, so the browser scrolls the words and the wall as one. `day.js` works out the text's colour, the
  shadows under what hangs on the wall and the colour of a phone's bars from the light. Measured through a whole
  day, every line stays at 4.5:1 or better against what is behind it. When a folding phone is opened, what was
  being read stays where it was.
- **Where the light can't run.** Without JavaScript, without WebGL 2, or where the picture would have to be drawn
  in software, each scene is a still at its own hour on a plain wall (`assets/img/day/`). Serve the site, then
  `node tools/day/stills.cjs` makes them again; each section's `--flat` is the colour of the wall at the still's
  lower edge. Under `prefers-reduced-motion` the live picture stays, but changes from scene to scene with a
  fade, and the recordings wait to be played.
- **Seeing another hour.** `?at=2026-12-26T16:24:00-07:00` opens the page at that instant, `&still` skips the
  opening move, and `&live` keeps the light running on a machine that would be shown the stills.
- **Blob tracking.** A line at the foot of the page turns it on. `assets/js/track.js` then looks at the view
  the way a blob tracker looks at film: when the picture comes to rest, `scene.js` hands it a small copy, shrunk by
  the graphics card and read back when the card has finished with it. In that copy it finds what stands out
  bright against its surroundings, such as snow on the peak, a lit window, a star, the moon or the sun. Land is
  measured against land and sky against sky, so snow on a summit is not lost against a bright sky. It boxes a
  few of the finds, labels each with its bearing and its height above the horizon, and with its name where it
  has one, joins them with lines that pass behind the letters, and every few seconds lets one go and takes up
  another. The pointer over the view is followed the same way. It is a vision technique run on the page's own
  picture, and has nothing to do with tracking readers.

## The recordings on the front page

They run without sound while they are on screen, with a button to stop them. Each is the product itself:

- `assets/video/ensemble-run.mp4` is a recorded run of Ensemble, played back by its app (below).
- `assets/video/caduceus-evidence.mp4` is a made-up case in the live demo, opening the evidence behind three of
  the insurer's criteria.
- `assets/video/lattice-tour-dark.mp4` is the opening of `lattice/` in its dark theme.
- `assets/img/overtrained/*-dark.webp` are three screens of the 0VERTRAINED demo in its dark theme.

## The parts that move in the earlier case studies

- **The bar.** It stays at the top, names each project and says under the name what it is, on every page
  alike. `assets/js/nav.js` brings the link to the page being read into view where the links scroll sideways on
  a phone.
- **What leaves the building.** `assets/js/leaves.js` animates the real output of Caduceus's de-identifier.
- **One round, including the interruption.** `assets/js/lattice.js` replays the 271 measured Gazebo map poses
  of one recorded inspection round (`assets/data/lattice-round.json`), including the core being stopped and the
  reviewed recovery. It reads a checked-in file and never contacts a robot.
- **Still frames.** A recording far down a page is marked `data-poster`, and `main.js` gives it its still
  frame when the reader is about a screen away. Without scripts, a `<noscript>` rule in the page shows the
  same picture behind the player.

In the earlier case studies colour follows `prefers-color-scheme`; everywhere else it follows the light. Motion
follows `prefers-reduced-motion` everywhere. These pages collect nothing about the reader and send nothing
anywhere: no cookies, no analytics, nothing loaded from another site. The one thing they keep in the browser is
whether the blob tracking is shown. (The Lattice tour and the Ensemble page described below are builds of those
projects, and keep their own settings there, such as the tour's theme.)

## The résumés

The résumés are built, not uploaded. `tools/resume/resume.json` holds the content, and each file in
`tools/resume/variants/` lays a version for one kind of role over it: its own headline and summary, the same
facts in a different order. The pages link to the one for AI engineering, `assets/Rami-Martinez-AI-Engineer.pdf`.
`assets/Rami-Martinez-resume.pdf` is the general one, kept up to date for the links already sent.
`python3 tools/resume/build.py` prints each as a PDF, writes its Word copy, and reads both back the way a résumé
parser would, failing if a line is lost or a page is overrun.

## Run it

Any static server works, for example:

```
python3 -m http.server 8000
```

## Credits

Set in Archivo and Source Serif 4, with Ensemble's display in VT323, all three under the SIL Open Font License
(`assets/fonts/`). Star positions
are from the Hipparcos catalogue by way of d3-celestial, BSD-3-Clause (`assets/js/LICENSE-d3-celestial.txt`).
The skyline comes from the USGS 3D Elevation Program, which is public domain. The land photographs were
generated with Higgsfield from this page's own renders.

## Lattice guided tour

`lattice/` is a generated static build from `0vertrained/Lattice` (commit `5cc7a8d`): four recorded stories
(blocked aisle, rover to quadruped, two-rover handoff, core restart), each told in chapters
drawn from its recording, with light and dark themes and an optional 3D replay. It requires
JavaScript and makes no robot API calls; the case study in `work/lattice/` works without it.
`theme.js` and `favicon.svg` sit beside its `index.html` because the tour's
Content-Security-Policy allows only same-origin scripts, so the theme can't be set inline.
Rebuild it from the Lattice checkout, after `npm ci` in `apps/control-center`, with:

```bash
LATTICE_HOSTED_ORIGIN=https://lattice-robotics.netlify.app node scripts/export-portfolio-demo.mjs /path/to/this/portfolio
```

The operator console isn't part of this copy. `LATTICE_HOSTED_ORIGIN` makes `lattice/operator.html`
point to the hosted console, which sits behind a sign-in at https://lattice-robotics.netlify.app,
with the core on Google Cloud Run.

`assets/video/lattice-tour-opening.mp4` is a recording of the tour's opening from this copy, and
the `console-*.webp` screens come from the console with sample data; their route plans are the
planner's real output for the warehouse map.

## Ensemble recorded runs

`ensemble/index.html` is one self-contained page built from `0vertrained/Ensemble` (commit `e2a44a4`):
the app itself, with five recorded runs written into it and no server behind it. It makes no requests, and
each run can be played back and scrubbed step by step. `ensemble/#run-recorded-1` to `#run-recorded-5` open
the runs directly, in the order below.

The logs are in `ensemble/runs/`, as GitHub runners recorded them on 10 and 11 November 2026 (they are kept
on that repository's `live-runs` branch):

| File | Run | Recorded as |
| --- | --- | --- |
| `rename-glm-5.3.jsonl` | Add a rename command, glm-5.3, the sample project | `20261111-072720-benchmark2/rename` |
| `km-paces-0vertrained-gemma4.jsonl` | Paces per kilometre, gemma4:31b, a copy of 0VERTRAINED | `20261110-201819-project2` |
| `priorities-after-gemma4.jsonl` | Add priorities, gemma4:31b, after the harness began checking what was read | `20261110-123856-sample2` |
| `priorities-before-gemma4.jsonl` | The same request two hours earlier, which asked for help | `20261110-105024-sample1` |
| `undo-glm-5.3.jsonl` | Add an undo command, glm-5.3, the sample project | `20261111-072720-benchmark2/undo` |

Rebuild it from the Ensemble checkout, after `npm install` and `npm run build`, giving the runs in that
order:

```bash
node scripts/build-static.mjs "glm-5.3 on the sample project=/path/to/this/portfolio/ensemble/runs/rename-glm-5.3.jsonl" ... --out /path/to/this/portfolio/ensemble/index.html
```

The recording at the head of the case study (`assets/video/ensemble-run.mp4`) is that page playing the
first run at its own pace. The desktop stills in `assets/img/ensemble/` are the same page at chosen steps;
the two phone stills are the app's scripted demo, which needs no model. The page was checked with axe-core
against WCAG 2.2 AA on 40 screens: ten moments of the runs, in both colourings, at desktop and phone width.

## Ensemble benchmark results

`ensemble/results/` is the page of every run of Ensemble's benchmark: what the team solved by checks it never
saw, and the model calls, tokens and time each task took. `0vertrained/Ensemble` makes it with its `results`
command from the reports its **Benchmark** workflow keeps on the `live-runs` branch. It is one static file
that runs no scripts; `results.json` beside it holds the same numbers, and `OFL.txt` the licence of its
typeface.

Ensemble's **Publish the benchmark results** workflow writes this folder, and nothing else here, when a
benchmark run ends, if that repository has a secret named `PORTFOLIO_TOKEN`: a fine-grained token that can
write the contents of this repository and no other. The page can also be built by hand from the Ensemble
checkout, after `npm install` and `npm run build`:

```bash
node packages/cli/dist/main.js results --runs /path/to/live-runs/runs --out /path/to/this/portfolio/ensemble/results
```

The first copy was built that way on 24 November 2026, from the two runs of 10 and 11 November. The workflow
has written it since. The Ensemble case study links to it from the note under its scorecard, which says what
those runs measured, so a new run can mean a new line there.

## Switchyard figures

The three figures in the Switchyard case study, how its parts fit, what passed against what it cost, and the load
on GKE, are drawn as SVG by `tools/charts/switchyard.html` from the numbers in `0vertrained/Switchyard`'s docs
(commit `8d8afb2`): `docs/router.md` for the models, `docs/phase-6-results.md` for the load, and the README's
architecture diagram. Each set of numbers in the page says where it comes from. Every figure is drawn twice, wide
and narrow for a phone, in light and dark, and the case study picks one with `<picture>`. Serve the site, then

```bash
node tools/charts/build.mjs
```

saves all twelve to `assets/img/switchyard/` as WebP at twice their size. It needs only Chrome, which it runs
headless (`CHROME_PATH` says where it is). The figures' colours are the site's own, and the ramp for 1, 2 and 4
replicas was checked to read as one hue in order, its faintest step clearing 2:1 against the surface in both
schemes.
