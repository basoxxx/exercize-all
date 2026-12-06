// progression.js (P3): progression algorithm. PHASE 0 STUB — frozen signatures, trivial bodies.
import * as store from '../core/store.js';
import { EX } from '../data/exercises.js';

/** frac={beg:0,int:.25,adv:.4}; roundStep(min + frac*(max-min)) */
export function initTarget(ex, level) {
  if (!ex) return 0;
  const frac = { beg: 0, int: 0.25, adv: 0.4 }[level] ?? 0;
  const [min, max] = ex.range;
  const step = ex.step || 1;
  return Math.round((min + frac * (max - min)) / step) * step;
}
/** ensures progress.ex[exId] exists, returns it */
export function getState(exId) {
  return store.get('progress')?.ex?.[exId] ?? {
    target: initTarget(EX[exId], store.get('profile')?.level), extraSets: 0, maxBonus: 0, failStreak: 0, topStreak: 0,
    lastFeedback: null, lastDate: null, bestSet: 0, bestTotal: 0,
  };
}
/** → {sets, target}; ctx = {deload, weekIndex, level} */
export function resolveItem(item, ctx) {
  return { sets: item?.baseSets ?? 1, target: item?.fixedTarget ?? getState(item?.exId).target };
}
/** mutates the progress + plan slices; → Change[] */
export function applySession(log) { return []; }
/** called by getSession */
export function applyInactivity(today) {}
/** progress.deloadRemaining > 0 */
export function isDeloadSession() { return (store.get('progress')?.deloadRemaining || 0) > 0; }
