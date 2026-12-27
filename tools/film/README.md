# How the film was made

[The film](https://0vertrained.github.io/film/) shows three projects over one day in Santa Fe, in 39 seconds, without sound.
There are two cuts of it, 1920 × 1080 and, for a phone, 1080 × 1350.

It is laid together from four things:

- **The screens** are recordings of the real apps (`screens.py`): Ensemble playing back one of its recorded runs, the same 11
  jobs done by the team and by one agent, out of the runs' own logs, and a case in the live Caduceus demo, whose patients are
  made up. The playback is sped up, and the pointer over Caduceus is drawn in afterwards.
- **The wall and the letters** are drawn by the site's own engine, at the hour each project belongs to (`wall.html`). The
  engine mixes the wall over the land pixel by pixel. Drawn once in front of black and once in front of white, a wall
  gives both its colour and how much it hides, so it can be moved over any other picture.
- **The words and Switchyard's board** are set in the site's own type (`words.html`). The five results are the ones in
  [the case study](https://0vertrained.github.io/work/switchyard/).
- **The hours between the projects** are three generated time-lapses. Each was given two pictures the engine had drawn of the
  same land, at the hour before and the hour after, as its first and its last frame. They are the only generated moving
  pictures in the film.

`film.py` puts these together, a frame at a time, and holds the script: what is said, when, and for how long.

## Make it again

```bash
python3 tools/film/screens.py FOLDER    # records the apps into FOLDER/screens/
python3 tools/film/film.py FOLDER       # lays the film together, both cuts; --at 60,300 draws only those frames
```

Both need the site served (`SITE_URL`), Playwright and, for the second, OpenCV and ffmpeg. The time-lapses aren't in this
repository. `film.py` looks for them in `FOLDER` as `dawn.mp4`, `clouds.mp4` and `dusk.mp4`, 124 frames each.

They were made on December 27, 2026 with MiniMax H3 on Higgsfield, 5 seconds at 2560 × 1440. Their first and last frames are
`window.land({ at, width: 1920, height: 1080, scale: 80, horizon: 720 })` in `wall.html`, at 2:10 am, 10:40 am, 12:00 pm and
4:48 pm on December 26, 2026. All three prompts begin and end alike:

> Time-lapse photography from a tripod, the camera completely locked, no zoom, no pan. … Mountains, hills, bushes, trees and
> buildings stay exactly where they are and keep their exact shape; only light, shadow and clouds change. Photorealistic,
> natural color, fine detail. No people, no cars, no text.

and in between they say what the hours do:

- **dawn**: the stars wheel slowly, the first light grows behind the range, the town's few lit windows go out one after
  another, and daylight pours down over the foothills.
- **clouds**: cumulus clouds form over the peaks and stream across the sky, their shadows race over the foothills and the
  roofs, and the sky is clear again at noon.
- **dusk**: the light turns gold, then deep orange, a shadow climbs the foothills, and only the snow on the peaks still glows.

The land in the site's picture for noon sits a little differently from the others. The clouds hide the change on the way
there, and at the start of dusk the film goes over from one to the other while the wall is on its way down.
