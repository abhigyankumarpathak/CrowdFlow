import { same } from './same';
import { MODEL_VERSION, oldestCurrentModel } from '../sim/simulation';

/** A stored or local comparison was made for exactly this plan. */
export const forPlan = (run, settings, venue) => Boolean(run) && same(run.settings, settings) && same(run.venue, venue);

/** It was made for this plan by a simulation whose results still hold. */
export const isCurrent = (run, settings, venue) =>
  forPlan(run, settings, venue) && run.model >= oldestCurrentModel(settings) && run.model <= MODEL_VERSION;

/** The comparison to show: an up-to-date one if there is one, else the newest. */
export function latestRun(local, saved, settings, venue) {
  return [local, saved].find((run) => isCurrent(run, settings, venue)) ?? local ?? saved ?? null;
}

/** The staffing comparison for this exact plan, or null when there is none or it's out of date. */
export function currentComparison(local, saved, settings, venue) {
  const run = latestRun(local, saved, settings, venue);
  return isCurrent(run, settings, venue) ? run.comparison : null;
}
