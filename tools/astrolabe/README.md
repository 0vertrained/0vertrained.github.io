# What was measured about Astrolabe, and how

The numbers on [Astrolabe's page](https://0vertrained.github.io/work/astrolabe/) come from commit `4e49d28` of the app, on
December 26, 2026. The commands marked "app" run in the app's own folder, after `npm install`. The others run here.

## The questions and their answers

- `npm test` (app): 190 tests, all passing.
- `npm run test:bank` (app): for each of the 64 ideas in linear algebra, 300 questions are made. SymPy, a computer algebra
  system in another language, works out each answer again from the raw numbers. Of 19,200 questions none came out
  differently. It also checks 14,549 sums written in their solutions, and 13,608 answers marked right or wrong.
- `npm run test:lessons` (app): works out the 4,281 calculations written in the lessons on linear algebra again. None was
  wrong.

The other four subjects have no second program that solves their questions. Their own tests make a hundred of each and see
that there is one right answer and a way to it.

## Finding somebody's place

The app's test makes up people who know some of the 64 ideas of linear algebra, never one without what it rests on, and who
slip and guess now and then. With 280 of them instead of the test's 35, the placement took 12.2 questions on average and 24 at
most. It got 97.8% of the stars right. For the person it judged worst, 46 of 64 were right.

## The eight sentences

The lessons' numbers were checked by programs, and their sentences weren't. Read once more on December 24, these claimed too
much or gave a wrong reason:

| Before | After |
| --- | --- |
| That's a bit more than people can hear. That's where the odd number comes from. (22,050, half of a CD's 44,100 samples a second) | A bit more than people can hear. The odd number comes from video recorders: the first CDs were made with them. |
| Large language models have hundreds of billions of them. (parameters) | Large language models have billions of them, and the largest hundreds of billions. |
| The first ones managed about three pages. (context windows) | The first ones managed a page or two. |
| Always the same three moves: what's left, divided by the current you want. | Always the same two moves: what's left, then divided by the current you want. |
| Enough for a few thousand readings a second. For a screen it's too slow. (I²C) | Enough for a thousand readings a second. For a large screen it's too slow. |
| That's called hysteresis, and every refrigerator has it. | That's called hysteresis, and nearly every refrigerator has it. |
| That's inside every charger. | That's inside nearly every charger. |
| That's why every phone has a sensor for the earth's magnetic field, too. | That's why nearly every phone has a sensor for the earth's magnetic field, too. |

## What the page runs

- `build.mjs` bundles the app's map of machine learning, its question makers and its timing into
  `assets/js/parts/astrolabe-engine.js`. With `--check` it says whether the file is still that bundle.
- `same.mjs` asks the bundle and the app for a hundred questions on each of the 39 ideas the page can ask about: 3,900 of
  3,900 are the same, word for word. The other 11 come with a picture of the app's own. It also lets both work out what is
  due when, over 200 made-up logs: 7,263 of 7,263 dates are the same.
- `days.mjs` makes up the progress on the page: 33 days of somebody who learns an idea a day, with 99 reviews.
- `forecast.mjs` prints what the brass ring shows. Left alone, 31 of the 36 ideas are fresh today, 15 after a week, 6 after a
  month and none after half a year. With every review it stays at 36, for 68 questions in the first month and 277 in the
  year. Fresh means that the app wouldn't ask for it yet: it would be recalled at least nine times in ten. The forecast is
  FSRS-7 with its standard settings, which know nothing about the person.
- `still.cjs` makes the stills that stand in for the parts where scripts don't run, and `film.cjs` the recording on the
  front page.
