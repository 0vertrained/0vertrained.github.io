// One morning in 0VERTRAINED, from last night's numbers to the call on the screen: what the case study needs from the
// app, in the order the app runs it. src/recoveryLoad.js scores the night, src/RecoveryDashboard.jsx and
// src/TodayTab.jsx each read the morning, and src/sharedCall.js shows the more cautious of the two. Nothing is worked
// out here. build.mjs bundles this with the app's own modules into assets/js/parts/overtrained-engine.js.

import {
  calcRecoveryScore, calcSleepDebt, calcTrainingReadiness, hrvTrendSlopePerDay, rhrTrendSlopePerDay,
} from "app/wearables/recoveryEngine";
import { mainSleepDurationSeconds, recoveryDates } from "app/oura/normalization";
import { calcOuraDataQuality, calcRecoveryConfidence, getTrainingRecommendation } from "app/oura/insights";
import { checkAlerts } from "app/oura/alerts";
import { resolveRecovery } from "app/recovery";
import { buildDecisionContext, getDailyRecommendation } from "app/decisionEngine";
import { buildTodayDecision } from "app/todayDecision";
import { deriveRecoveryVerdict, resolveSharedCall } from "app/sharedCall";
import { buildRecoveryVerdict, describeCall, describeTodayCall, formatDebtHours } from "app/recovery/verdictResolver";
import { checkinSeverity, readCheckin } from "app/checkinMorning";
import { buildRecoveryVerdict as verdictBefore } from "before/recovery/verdictResolver";
import { getTrainingRecommendation as recommendationBefore } from "before/oura/insights";
import NIGHTS from "demo-nights";

// The training behind the morning stays the same: in the app's words, an optimal load, and a day of lifting ahead.
const LOAD = { acute: 420, chronic: 400, ratio: 1.05, zone: "optimal", trend: "stable", monotony: 1.2 };
const PLANNED = { type: "Upper A \u2014 Push + Triceps", code: "UPPER A", lifting: [{ name: "Barbell Bench Press" }], cardio: null };

/** The demo athlete's nights, oldest first, as [day, hrv, resting heart rate, hours asleep, the rest]. */
export const nights = NIGHTS;

/** The days the way the app keeps them, with last night's numbers changed. */
export function daysWith({ hrv, rhr, hours }) {
  const last = NIGHTS.length - 1;
  return Object.fromEntries(NIGHTS.map(([day, ...night], i) => {
    const [h, r, asleep, efficiency, latency, awake, skin, breath, score] = i === last ? [hrv, rhr, hours, ...night.slice(3)] : night;
    const total = asleep * 3600;
    return [day, {
      sleep: { data: [{
        day, total_sleep_duration: total, time_in_bed: total + 2200, awake_time: awake,
        deep_sleep_duration: total * 0.17, rem_sleep_duration: total * 0.22, sleep_latency: latency,
        sleep_efficiency: efficiency, lowest_heart_rate: r, average_heart_rate: r + 5,
        heart_rate_variability: { average: h, rmssd: h }, skin_temperature_deviation: skin,
      }] },
      readiness: { data: [{ day, score, temperature_deviation: 0.1, respiratory_rate: breath }] },
    }];
  }));
}

/**
 * The call the app shows, and what each of its two engines made of the morning.
 * @param {object} days - from daysWith.
 * @param {object} body - this morning's check-in: sleepQuality, soreness, stress and energy, 1 to 10.
 */
export function readMorning(days, body = {}) {
  const [today] = recoveryDates(days);
  const recovery = calcRecoveryScore(days, {}, null);
  const slept = recoveryDates(days).map((day) => (mainSleepDurationSeconds(days[day]) ?? 0) / 3600).filter(Boolean);
  const sleepDebt = calcSleepDebt(slept.slice(0, 7), { baselineSamples: slept });
  const quality = calcOuraDataQuality(days, 14);
  const readiness = calcTrainingReadiness(
    recovery.score, hrvTrendSlopePerDay(days), rhrTrendSlopePerDay(days), null, sleepDebt.debtHours,
  );
  const recommendation = getTrainingRecommendation({ recovery, readiness, quality, loadZone: LOAD.zone, sleepDebt });

  // Recovery's read of the morning.
  const { verdict } = deriveRecoveryVerdict({
    recovery, sleepDebt, recommendation, alerts: checkAlerts(days).alerts, trainingLoad: { rolling: LOAD },
    confidence: calcRecoveryConfidence(quality, recovery), ouraGrouped: days, todayBody: body, todayKey: today,
    signalDay: today, loadDay: today,
  });

  // Today's read of the same morning.
  const scored = resolveRecovery({ ouraScore: recovery.score, wearableSource: recovery.source });
  const decision = buildTodayDecision({
    recommendation: getDailyRecommendation(buildDecisionContext({
      todayProgram: PLANNED, trainingLoad: LOAD, todayKey: today, recovery: scored,
    })),
    recovery: scored, todayProgram: PLANNED, trainingLoad: LOAD, manualBody: body, recoveryVerdict: verdict,
  });

  return {
    call: resolveSharedCall({ todayCall: decision.engineCall, recoveryVerdict: verdict, score: scored.score }),
    todo: decision.primaryAction,
    today: { ...describeTodayCall(decision.engineCall), note: decision.engineNote },
    recovery: { ...describeCall(verdict.call), limiters: verdict.limiters.map(({ key }) => key) },
    points: Object.fromEntries(recovery.ledger.map(({ key, points, max }) => [key, { points, max }])),
    debt: sleepDebt.debtHours >= 0.1 ? formatDebtHours(sleepDebt.debtHours) : null,
  };
}

/**
 * Recovery's engine alone, in version 19.6.0 and in the one in use, run as the app's verdictMonotone.test.js runs it.
 * @returns {{ before: object, now: object }}
 */
export function readTwice({ score, debt = 0, zone = LOAD.zone, illness = false, body = {} }) {
  const answers = readCheckin(body);
  const run = (recommend, resolve) => {
    const sleepDebt = { debtHours: debt };
    return describeCall(resolve({
      recommendation: recommend({ recovery: { score }, readiness: null, quality: null, loadZone: zone, sleepDebt }),
      recovery: { score }, sleepDebt, alerts: illness ? [{ type: "illness_warning", severity: "warning" }] : [],
      trainingLoad: { rolling: { zone } }, confidence: null,
      checkin: { severity: checkinSeverity(answers), flags: answers.flags },
    }).call);
  };
  return { before: run(recommendationBefore, verdictBefore), now: run(getTrainingRecommendation, buildRecoveryVerdict) };
}
