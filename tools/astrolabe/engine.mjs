// What the page about Astrolabe takes from the app (build.mjs bundles it): the map of machine learning, the programs that
// make its questions, and the timing of its reviews. Nothing here decides anything; the app's own files do.

import { DefaultScheduler } from "ts-fsrs";
import dat from "app/topics/ml/dat.js";
import jud from "app/topics/ml/jud.js";
import lan from "app/topics/ml/lan.js";
import lrn from "app/topics/ml/lrn.js";
import mod from "app/topics/ml/mod.js";
import net from "app/topics/ml/net.js";
import { TOPIC } from "app/data.js";
import { Timer } from "app/mind.js";

export { dice } from "app/bank.js";
export { BY, OPENS } from "app/data.js";
export { path } from "app/math.js";
export { Lesson } from "app/lesson.js";
export { DAY, dayOf, fading, frontier, replay, toGo, wayTo } from "app/mind.js";
export { comes, count, is, it, plain, set, show, stuck, when } from "app/type.js";

export const topic = TOPIC.ml;

/** The question an idea is asked with, from memory. The seed decides its numbers. */
export const questions = Object.fromEntries(Object.entries({ ...dat, ...mod, ...lrn, ...jud, ...net, ...lan }).map(([id, { ask }]) => [id, ask]));

export const timing = () => Timer.open({ DefaultScheduler });
