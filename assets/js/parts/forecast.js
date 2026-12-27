// How well the ideas of a sky would be remembered over the next year, by Astrolabe's own timing: left alone, and with every
// review it asks for. fade.js shows it, and tools/astrolabe/forecast.mjs prints it.

import { DAY, dice, fading, replay, timing } from "./astrolabe-engine.js";

export const YEAR = 365;

export async function openForecast(days, start = Date.now()) {
  const timer = await timing();
  const today = replay(days.map(({ ago, ...entry }) => ({ ...entry, t: start - ago * DAY })), timer).cards;
  const all = Object.keys(today);
  let kept = null;

  /** The year with its reviews. What is due is asked, and missed as often as the forecast says it would be. */
  function keep() {
    if (kept) return kept;
    const roll = dice(977);
    let cards = today;
    let asked = 0;
    kept = [];
    for (let day = 0; day <= YEAR; day++) {
      const t = start + day * DAY;
      const due = fading(cards, timer, t);
      if (due.length) cards = { ...cards };
      for (const id of due) {
        cards[id] = timer.review(cards[id], roll() < timer.recall(cards[id], t) ? 3 : 1, t);
        asked++;
      }
      kept.push({ cards, asked });
    }
    return kept;
  }

  return {
    all,
    /**
     * A day from now: each idea's chance of being recalled, which are still fresh, and how many questions it took. An idea is
     * fresh until the day the app asks for it again, which is when it would be recalled nine times in ten.
     */
    on(day, reviewing) {
      const { cards, asked } = reviewing ? keep()[day] : { cards: today, asked: 0 };
      const t = start + day * DAY;
      const faded = new Set(fading(cards, timer, t));
      return { cards, asked, recall: Object.fromEntries(all.map((id) => [id, timer.recall(cards[id], t)])), fresh: all.filter((id) => !faded.has(id)) };
    },
  };
}
