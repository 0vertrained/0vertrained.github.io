# 0vertrained.github.io

Rami Martinez's portfolio, served by GitHub Pages at https://0vertrained.github.io: a front page with the work
in brief, and a case study for each project.

The pages are plain HTML, CSS and JavaScript modules, with no framework and no build step. They work without
JavaScript; the scripts add the parts that move, and `assets/js/main.js` loads each part's script only on a
page that has the part.

## The pages

- `index.html` is the front page: the view east, an introduction with three results that each link to where
  they come from, each project in brief (its product, three things that were measured, and the ways in),
  experience and contact.
- `work/caduceus/`, `work/ensemble/`, `work/switchyard/`, `work/overtrained/` and `work/lattice/` are the case studies. They are
  written by hand like the front page and share its stylesheet and scripts, so a project's name, the line
  under it and any number shown in both places are changed in both.
- `404.html` is what GitHub Pages serves for an address with nothing at it. Its links are written from the
  root so they work at any depth.
- `assets/img/share/` holds the picture each case study's link unfolds into when it is shared, and
  `assets/img/og.jpg` the front page's. Serve the site, then `node tools/share/build.cjs` draws all six again,
  the five from the site's own fonts and screenshots and the front page's from its hero.
- `sitemap.xml` lists the front page and the case studies for search engines, so a new page goes in it.

## The parts that move

- **The view east.** `assets/js/sky.js` works out where the sun and moon stand over Santa Fe at any minute
  (NOAA's solar equations, and the Astronomical Almanac's short series for the moon), and the light they give.
  `assets/js/scene.js` draws the view from a rooftop on the Plaza toward the Sangre de Cristo Mountains in
  WebGL 2: the sky from the sun's height, the sun, the moon with its phase, the stars that are up (Hipparcos to
  magnitude 5), and the name baked into a plaster height field on the CPU and lit on the GPU, each pixel's
  shadow traced across the relief. The skyline is traced from USGS elevation data (`assets/js/skyline-data.js`),
  and the land below it is fifteen photographs of the view, one per light of the day, blended by the sun's
  height (`assets/js/land.js`, `assets/img/land/`). `assets/js/hero.js` ties it to the hour control, which is a
  native range input, so it works by keyboard and screen reader. The plaster name moves up the view where the
  words on the wall need the room. Where WebGL 2 is missing, the name is drawn
  in CSS with a shadow cast the same way. `tools/sky/` holds the tools that made the skyline and the
  photographs, and says how to make another set.
- **Blob tracking.** `assets/js/track.js` looks at the view the way a blob tracker looks at film. Each time
  the hero draws, `scene.js` hands it a small copy of the picture: the graphics card shrinks the canvas, and
  the copy is read back when the card has finished with it, so the page is never held up. In that copy it
  finds what stands out bright against its surroundings, such as snow on the peak, a lit window, a star, the
  moon or the sun. Land is measured against land and sky against sky, so snow on a summit is not lost against
  a bright sky. It boxes a few of the finds, labels each with its bearing and its height above the horizon,
  and with its name where it has one, joins them with lines that pass behind the plaster name, and every few
  seconds lets one go and takes up another. The pointer over the view is followed the same way. A control
  beside the hour hides it and the choice is kept in the browser; under reduced motion the boxes hold
  still. It is a vision technique run on the page's own picture, and has nothing to do with tracking readers.
- **The bar.** It stays at the top, names each project and says under the name what it is, on every page
  alike. `assets/js/nav.js` marks the part of the front page now on screen in it, and keeps that link in view
  where the links scroll sideways on a phone.
- **What leaves the building.** `assets/js/leaves.js` animates the real output of Caduceus's de-identifier.
- **One round, including the interruption.** `assets/js/lattice.js` replays the 271 measured Gazebo map poses
  of one recorded inspection round (`assets/data/lattice-round.json`), including the core being stopped and the
  reviewed recovery. It reads a checked-in file and never contacts a robot.
- **Still frames.** A recording far down a page is marked `data-poster`, and `main.js` gives it its still
  frame when the reader is about a screen away. Without scripts, a `<noscript>` rule in the page shows the
  same picture behind the player.

Motion follows `prefers-reduced-motion` and colour follows `prefers-color-scheme`. These pages collect
nothing about the reader and send nothing anywhere: no cookies, no analytics, nothing loaded from another
site. The one thing they keep in the browser is whether the blob tracking is shown. (The Lattice tour and
the Ensemble page described below are builds of those projects, and keep their own settings there, such as
the tour's theme.)

The résumés are built, not uploaded. `tools/resume/resume.json` holds the content, and each file in
`tools/resume/variants/` lays a version for one kind of role over it: its own headline and summary, the same
facts in a different order. The pages link to the one for AI engineering, `assets/Rami-Martinez-AI-Engineer.pdf`.
`assets/Rami-Martinez-resume.pdf` is the general one, kept up to date for the links already sent. `python3 tools/resume/build.py` prints each as a PDF, writes its Word
copy, and reads both back the way a résumé parser would, failing if a line is lost or a page is overrun.

## Run it

Any static server works, for example:

```
python3 -m http.server 8000
```

## Credits

Set in Archivo and Source Serif 4, both under the SIL Open Font License (`assets/fonts/`). Star positions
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
has written it since: last on 25 December, after three runs that day. The Ensemble case study links to it from
the note under its scorecard, which says what those runs measured.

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
