// stats.js (P5): aggregates, streaks, rings, kcal, PRs, achievements. PHASE 0 STUB — frozen signatures, trivial bodies.
import * as store from '../core/store.js';

/** run with distance: 1.0×kg×km; else met × kg × hours; kg = profile.weightKg ?? 70 */
export function kcalFor({ met = 0, durationSec = 0, distanceM = 0, kind } = {}) {
  const kg = store.get('profile')?.weightKg ?? 70;
  if (kind === 'run' && distanceM > 0) return Math.round(kg * distanceM / 1000);
  return Math.round(met * kg * durationSec / 3600);
}
/** → {minutes, kcal, workouts, runs, kegel, hasAny} */
export function dayActivity(iso) { return { minutes: 0, kcal: 0, workouts: 0, runs: 0, kegel: 0, hasAny: false }; }
/** → {values:[v0,v1,v2], labels:[...], raw:{...}} */
export function todayRings() { return { values: [0, 0, 0], labels: ['Movimento', 'Settimana', 'Kegel'], raw: {} }; }
export function dayStreak() { return 0; }
export function weekStreak() { return 0; }
/** → [{weekStart, sessions, minutes, sets, reps, runKm, kcal}] oldest→newest */
export function weeklySeries(n = 8) { return []; }
/** → {workouts, minutes, kcal, runKm, runs, kegelSessions, totalReps} */
export function totals() { return { workouts: 0, minutes: 0, kcal: 0, runKm: 0, runs: 0, kegelSessions: 0, totalReps: 0 }; }
/** → [{exId, name, unit, bestSet, bestTotal, date}] (+ run PRs) */
export function personalRecords() { return []; }
/** → [{date, best, total}] */
export function exerciseSeries(exId) { return []; }
/** [{id, name, desc, icon, color}] */
export const BADGES = [];
/** → Badge[] newly unlocked */
export function checkAchievements() { return []; }
export function markBadgesSeen() {}
