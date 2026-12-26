# The view east

The front page shows the view from a rooftop on the Santa Fe Plaza toward the Sangre de Cristo Mountains. The sky,
the sun, the moon, the stars and the plaster wall are rendered live in WebGL (`assets/js/scene.js`); the land is a
set of fifteen photographs, one per light of the day, blended by the sun's height (`assets/js/land.js`). These are
the tools that made the data and the photographs. None of them run on the page.

## The skyline

`assets/js/skyline-data.js` is traced from USGS 3DEP 1/3 arc-second elevation data, tile `n36w106`, which the
USGS serves from `https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n36w106/USGS_13_n36w106.tif`
(about 400 MB, public domain).

```bash
pip install numpy tifffile imagecodecs
python3 -I skyline.py USGS_13_n36w106.tif skyline.json       # marches a ray per hundredth of a degree: a few minutes
python3 -I pack.py skyline.json summits.json ../../assets/js/skyline-data.js
```

`skyline.py` stands the eye 8 m above the ground at 35.687° N, 105.9378° W, allows for the earth's curve and
standard refraction, and for each azimuth from 15° to 165° records the highest land along the line of sight,
how far away it is, and the same profile for the land within 9 km and within 3 km (the foothills and the hills
behind the town; the page draws these as separate bands). It also prints each listed summit's altitude against
the skyline at its azimuth. `summits.json` holds the summits' positions snapped to the highest point of the
elevation data within 700 m of their published coordinates, which is why they differ a little from the maps.
`pack.py` keeps the azimuths the page can show (30° to 100°), packs each profile as 16-bit values in base64,
and drops summits that stand behind a nearer ridge; the page names a summit when the sun or moon rises over
it.

## The stars

`assets/js/stars-data.js` holds the 5,588 stars to magnitude 7 between 5° and 56° north, the band that passes
through the window over the range, six bytes each. They come from d3-celestial's copy of the Hipparcos catalogue:

```bash
npm pack d3-celestial && tar xzf d3-celestial-*.tgz
node stars.mjs package/data/stars.8.json
```

## The photographs of the land

The land photographs (`assets/img/land/*.webp`) were made with an image model, Higgsfield's Nano Banana 2.1,
from the page's own renders, so their geometry is the page's geometry.

1. **Key times.** `node keytimes.mjs 2026-11-08` prints when the sun reaches each keyframe's height on a date,
   morning and evening: night (−24°), astronomical dawn (−15°), nautical dawn (−9°), civil dawn (−4°), sunrise
   (0.3°), early morning (8°), mid-morning (20°), midday, afternoon (20°), late afternoon (8°), golden hour
   (3°), alpenglow (0.4°), civil dusk (−4°), nautical dusk (−9°), astronomical dusk (−15°). The list in
   `assets/js/land.js` must match.
2. **Plates.** Serve the site, then `node plates.cjs plates 2026-11-08 "02:30=night,05:40=astronomical-dawn,…"`
   renders the view alone at each time, azimuth 40° to 80° and altitude −4.5° to 5.5°, 5120 × 1280
   (`tools/day/view.html` draws the scene with nothing of the page over it). A plate is the drawn land under the
   real sky of that minute: the model's job is only to make the land real.
3. **Generation.** The afternoon plate became the master photograph: the model was asked for a photograph
   from the Plaza rooftop in that light, keeping every ridge line exactly where the plate has it, with
   November colours (bare cottonwoods, dry grass, piñon and juniper, light snow on the summits), no people
   and no text. Each other frame was then relit from two references, the master and that hour's plate, and
   asked to keep the master's land and change only its light. Strips at 4:1 keep the geometry within a
   tenth or two of a degree; full-frame generations tended to make the mountains about twice as tall, and
   masked inpainting was not honoured, which is why the sky is not asked of the model at all. At 4K each
   image cost 3 credits; the set was about 60.
4. **Lock.** `python3 -I lock.py frames skyline.json textures` (it needs `pip install numpy pillow`) finds
   the sky/land edge in each frame near where the traced skyline says it should be, as the first sharp change
   below open sky, and stretches every column so the edge lands exactly on the skyline. Above the skyline it
   carries the ridge's colour on upward in place of the generated sky, so there is no sky in the texture for
   filtering to pull down over the ridge. It writes a PNG at 3200 × 800 for checking and the two WebP files
   the page serves, 2560 × 640 (quality 80) and 1600 × 400 (quality 78); copy those into `assets/img/land/`.
   Each frame's edge is found in that frame alone, because the frames do not all hold the range at the same
   height: the lock report lists each one's drift before the lock, a hundredth or two of a degree for most,
   but 0.2° for late afternoon and 0.09° for golden hour and civil dusk. An edge borrowed from the master
   leaves a pale strip of generated sky along the ridge in those frames.
5. **Checks.** `node render.cjs out desk 06:40,12:30,17:05 2026-11-08` pictures the top of the finished page at
   given times.

The frames were first lit for November, with light snow on the summits. A set for another season is the same
steps again with that season's colours asked of the model; `land.js` could then choose a set by the date.

### Snow on the range

In December 2026 the set was given a mid-winter snowpack on the high Sangre de Cristos, by editing the November
strips rather than generating new ones, so the land keeps the geometry it was locked with:

1. **Master.** The afternoon strip was edited (Nano Banana 2.1, 4K, 4:1) to carry deep snow on the far range
   only, following the terrain, with the forest showing through below the summits, and nothing else changed:
   the foothills dry, the town and the sky as they were.
2. **Each hour.** Every other strip was edited from two references, the snowy master and that hour's own
   strip, asked to put the master's snow on the hour's range in the hour's own light. Sunrise and early morning
   needed the hour's strip given first and the backlight spelled out, or they came back lit from the front.
   Fourteen edits and those two again, at 3 credits each.
3. **Exposure.** The model pulls a dark frame toward the daylight master, so `python3 -I match.py edited
   originals matched` maps each edited strip's land back onto the tones of the strip it came from, by the
   10th, 50th and 90th percentiles of each channel, and the snow moves with it. The curve stops at white, or a
   brightened frame clips its snow to a flat colour.
4. **Lock.** `node unpack.mjs skyline.json` writes the skyline back out of `assets/js/skyline-data.js`, so
   `lock.py` runs without the elevation data. The edits moved the ridge more than the first set (0.1° to 0.3° on
   average, 0.7° at most in midday and golden hour), and the lock takes it all out; the town and the foothills
   of neighbouring hours line up as closely as before, so the blend between them shows no double edges.

## Running the renderers

`plates.cjs` and `render.cjs` need Playwright with Chromium (`npm i playwright && npx playwright install
chromium`) and the site served on `http://127.0.0.1:8030/` (`python3 -m http.server 8030` from the
repository root), or `SITE_URL` set to wherever it is. They render with software GL so the output is the same
on any machine.
