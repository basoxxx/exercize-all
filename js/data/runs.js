// runs.js (P4): run programs + helpers. PHASE 0 STUB — frozen signatures, trivial bodies.

/** RunProgram { id, name, desc, weeks, perWeek:3, sessions:{ [key]: Seg[] } }; Seg = ['walk'|'run'|'fast'|'easy', seconds] */
export const RUN_PROGRAMS = [];
export const RUNP = Object.fromEntries(RUN_PROGRAMS.map((p) => [p.id, p]));

/** ordered ['w1d1', ...] */
export function sessionKeys(programId) { return []; }
/** first key not in completed, or null */
export function nextRunKey(programId, completed) { return null; }
/** → clock Phases */
export function buildRunPhases(segs) { return []; }
/** → {totalSec, runSec, walkSec} */
export function runSummary(segs) { return { totalSec: 0, runSec: 0, walkSec: 0 }; }
/** → {programId, key, name, totalSec}|null */
export function todayRun() { return null; }
