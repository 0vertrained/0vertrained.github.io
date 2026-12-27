# 0vertrained.github.io

Rami Martinez's portfolio, served by GitHub Pages at https://0vertrained.github.io: a front page that is one day
in Santa Fe, with the work in brief along it, and a case study for each project.

The pages are plain HTML, CSS and JavaScript modules, with no framework. They work without JavaScript; the
scripts add the light and the parts that move. All but the front page are put together by one small script with nothing
to install, and committed, so GitHub Pages serves every page as it is.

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
  | The posts | WRITING | 4:49 pm, as the sun goes down |
  | Astrolabe, Lattice and 0VERTRAINED | MORE | 8:49 pm, as the moon comes over the range |
  | About and contact | MARTINEZ | 7:32 the next morning |

  The hours belong to December 26, 2026, and are written on each section (`data-at`), with its word
  (`data-word`) and how far the view is turned (`data-pan`). The page has a stylesheet and a script to itself,
  `assets/css/day.css` and `assets/js/day.js`.
- `work/*/` are the case studies, one for each project and one for the two jobs, on the same wall (below). A number shown
  on the front page and in a case study is changed in both.
- `film/` is the film's page: the work in 39 seconds, on the wall after dark, and everything it says written out under it.
- `writing/*/` are the posts (below), and `writing/feed.xml` tells feed readers about them.
- `404.html` is what GitHub Pages serves for an address with nothing at it: the word LOST, in the light that Santa Fe
  has at that minute, and every page there is. Its links are written from the root so they work at any depth.
- `assets/img/share/` holds the picture each case study's link unfolds into when it is shared, and `assets/img/og.jpg`
  the front page's. Serve the site, then `node tools/share/build.cjs` makes them all again: each case study's is its own
  first screen, with the finding large, each post's is its title, and the film's is a frame of it.
- `sitemap.xml` lists the pages for search engines, so a new page goes in it.

## The case studies

A case study is its project's scene on the front page, opened up: the same word at the same hour, with something to
operate where the front page has a recording. Reading brings the wall up to the links, and the word goes down into it.
The way out runs the hours to the next project, which is standing there as its own page opens, so going from page to
page never breaks the day: the old page stays in view until the new one's light is drawn, and the light starts as it
was (`handOver` and `takeOver` in `assets/js/day.js`, and the script in each page's head).

- **Sources.** `site/pages/*.html` holds what each page says, `site/facts.json` every number with what was
  measured, when, what it doesn't say and where to check, and `site/site.json` the hours, words and links the pages
  share. `node site/build.mjs` writes the pages into `work/`, `film/` and `404.html`.
- **A number says where it comes from.** In a page's source it is written `[[$0.49|ensemble.cost.team]]`. On the page
  it has a dotted line under it, and pressing it shows its source. `node site/build.mjs --check` fails when a number has
  none, when it differs from the facts file, or when a page is not what the build makes; the workflow
  `check-pages.yml` runs it on every push.
- **One order.** The finding is the headline, with one thing to operate beside it. Then the problem, three decisions with
  what each cost, what went wrong, five measurements with a dot for every case, and what they don't prove.

What there is to operate is loaded by `assets/js/study.js` from `assets/js/parts/`, with its styles in
`assets/css/parts/`. Wherever it can be, it's the project's own code or its own data, and a tool shows that it is:

| Page | What the reader does | What it runs on | How that is checked |
| --- | --- | --- | --- |
| Ensemble | Plays back the same 11 jobs done three ways (`ways.js`) | The logs of its own benchmark runs | `tools/ensemble/ways.py` packs them, and fails if they don't add up to the reported totals |
| Caduceus | Tries to get a name past the wall of the clinic (`hatch.js`) | Its de-identifier, ported to JavaScript (`safe-harbor.js`) | `tools/caduceus/deid.py` runs the original and the port over the same texts |
| Switchyard | Sets the least that has to pass and the most it may cost (`pegs.js`), and takes a provider down (`yard.js`) | Its results, and its circuit breaker, ported line for line | The numbers are in `site/facts.json` |
| Experience | Opens an account, with and without two of the services (`tubes.js`) | The real shape of the services. The pace is made up, and the page says so | |
| Lattice | Approves what two robots do next, and closes aisles (`floor.js`, `hall.js`) | Its route planner, compiled from its own Rust (`planner.js`, `assets/wasm/`), and two recorded runs | `tools/lattice/build.mjs --check` compiles it again, and `tools/lattice/same.mjs` asks it the 30 questions of its recorded evaluation |
| Astrolabe | Answers from memory until a star lights (`star.js`), and turns the year to see what fades (`fade.js`) | The app's own questions, marking and timing, bundled from its source (`astrolabe-engine.js`). The progress is made up, and the page says so | `tools/astrolabe/build.mjs --check` bundles it again, and `same.mjs` compares 3,900 questions and 7,263 dates with the app itself |
| 0VERTRAINED | Changes last night, and gets the call for the day (`morning.js`, `twice.js`) | The app's own engine, bundled from its source (`overtrained-engine.js`) | `tools/overtrained/build.mjs --check` bundles it again, `same.py` compares 40 mornings with the app itself, and `rule.mjs` tries its one rule on 4,319,568 |

Every part has its last state in the page as text or a still, so a reader without scripts misses the playing and not the
point. Under `prefers-reduced-motion` a part goes straight to the next thing to decide.

## The posts

Three posts, and one sunset: 4:36, 4:46 and 4:50 pm, each read in its own light, with the next one rising at its end. The
text is in Source Serif, with every section's heading hanging beside it. `site/writing/*.html` holds the words, and
`node site/build.mjs` makes the pages from them under the same rule as the case studies: a number opens its source, or the
check fails. What a post draws is made in `site/figures.mjs`, as plain HTML and SVG. The data behind the first one's
figures is packed by `tools/ensemble/post.py` from the runs' own logs and ledgers, and fails if it doesn't add up to the
totals they reported. The two screens in the third are from Caduceus's live demo (`assets/img/writing/`).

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
  `node tools/day/stills.cjs` makes them again, and `node tools/lattice/still.cjs` the ones of Lattice's hall. Each
  section's `--flat` is the colour of the wall at the still's lower edge. Under `prefers-reduced-motion` the live picture stays, but changes from scene to scene with a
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
- `assets/video/astrolabe-star.mp4` is a question answered in Astrolabe's case study, until its star lights.
  `node tools/astrolabe/film.cjs` films it from the page.
- `assets/video/lattice-mission.mp4` is the mission of Lattice's case study. `node tools/lattice/film.cjs` films it from the
  page, one frame at a time.
- `assets/img/overtrained/*-dark.webp` are three screens of the 0VERTRAINED demo in its dark theme.

The case studies have four more: `ensemble-run.mp4` and `lattice-tour-dark.mp4` in `assets/video/`, which give way to the
real thing when the reader takes the controls, the app's Recovery screen before and after, and the walkthrough of
Caduceus in `assets/media/`, which its own repository records.

[The film](https://0vertrained.github.io/film/) is `assets/video/film.mp4`, and on a phone `film-tall.mp4`: three projects over
one day, in 39 seconds. It plays once and stays on its last picture. What it is made of and how to make it again is in
[`tools/film/README.md`](tools/film/README.md).

Colour follows the light, and motion follows `prefers-reduced-motion`. These pages collect nothing about the reader and
send nothing anywhere: no cookies, no analytics, nothing loaded from another site. The one thing they keep in the browser
is whether the blob tracking is shown. (The Lattice tour and the Ensemble page described below are builds of those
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

Set in Archivo, with the posts in Source Serif 4, Ensemble's display in VT323, 0VERTRAINED's screens in its own Newsreader, IBM Plex Sans and IBM
Plex Mono, and Astrolabe's in its own Commissioner, STIX Two Text and Mynerve, all under the SIL Open Font License
(`assets/fonts/`). Astrolabe's timing is FSRS-7, by Open Spaced Repetition, with its licenses beside it
(`assets/js/parts/LICENSE-fsrs.txt`). Star positions are from the Hipparcos catalogue by way of d3-celestial,
BSD-3-Clause (`assets/js/LICENSE-d3-celestial.txt`). The skyline comes from the USGS 3D Elevation Program, which is
public domain. The land photographs were generated with Higgsfield from this page's own renders, and so were the
film's three time-lapses. The tone curve in
Lattice's hall is Krzysztof Narkowicz's fit of ACES.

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

The recording in the case study and on the front page (`assets/video/ensemble-run.mp4`) is that page playing the first run
at its own pace. The page was checked with axe-core against WCAG 2.2 AA on 40 screens: ten moments of the runs, in both
colourings, at desktop and phone width.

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
has written it since. The Ensemble case study links to it as the source of its totals (`site/facts.json`), so a new
run can mean a new line there.
