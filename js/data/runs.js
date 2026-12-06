// runs.js (P4): run programs + helpers. Importable in Node (no DOM access).
import * as store from '../core/store.js';

const WARM = ['walk', 300];

/** Wrap a core (list of segments) with the 5 min walk warm-up and cool-down. */
const wrap = (core) => [WARM, ...core, WARM];
/** n × (a, b) repeated. */
const rep = (n, ...segs) => Array.from({ length: n }, () => segs).flat();
const R = (s) => ['run', s];
const W = (s) => ['walk', s];

function buildSessions(weekCores) {
  const sessions = {};
  weekCores.forEach((days, wi) => {
    days.forEach((core, di) => { sessions[`w${wi + 1}d${di + 1}`] = wrap(core); });
  });
  return sessions;
}
const same3 = (core) => [core, core, core];

const C25K = buildSessions([
  same3(rep(8, R(60), W(90))),
  same3(rep(6, R(90), W(120))),
  same3(rep(2, R(90), W(90), R(180), W(180))),
  same3([R(180), W(90), R(300), W(150), R(180), W(90), R(300)]),
  [[R(300), W(180), R(300), W(180), R(300)], [R(480), W(300), R(480)], [R(1200)]],
  [[R(300), W(180), R(480), W(180), R(300)], [R(600), W(180), R(600)], [R(1500)]],
  same3([R(1500)]),
  same3([R(1680)]),
  same3([R(1800)]),
]);

const EASY_MIN = [30, 35, 40, 45, 50, 55];
const LONG_MIN = [35, 40, 45, 50, 55, 60];
const INT_REPS = [6, 6, 7, 7, 8, 8];
const INT_FAST = [120, 150, 150, 180, 180, 180];
const FIVE_TEN = buildSessions(EASY_MIN.map((m, w) => [
  [R(m * 60)],
  rep(INT_REPS[w], ['fast', INT_FAST[w]], ['easy', 120]),
  [R(LONG_MIN[w] * 60)],
]));

const FATBURN = buildSessions([
  same3(rep(10, ['fast', 60], W(120))),
  same3(rep(10, ['fast', 90], W(90))),
  same3(rep(8, ['fast', 120], W(60))),
  same3(rep(6, ['fast', 180], W(60))),
]);

/** RunProgram { id, name, desc, weeks, perWeek:3, sessions:{ [key]: Seg[] } }; Seg = ['walk'|'run'|'fast'|'easy', seconds] */
export const RUN_PROGRAMS = [
  {
    id: 'c25k', name: 'Da 0 a 5 km', weeks: 9, perWeek: 3, sessions: C25K,
    desc: 'Dal divano ai 5 km in 9 settimane: alterni camminata e corsa, con intervalli che crescono ogni settimana. Tre uscite a settimana, con almeno un giorno di riposo in mezzo.',
  },
  {
    id: '5to10', name: 'Da 5 a 10 km', weeks: 6, perWeek: 3, sessions: FIVE_TEN,
    desc: 'Per chi riesce già a correre 30 minuti: un giorno di corsa facile, uno di ripetute e uno di lungo lento. In 6 settimane arrivi a correre un’ora.',
  },
  {
    id: 'fatburn', name: 'Camminata e corsa brucia-grassi', weeks: 4, perWeek: 3, sessions: FATBURN,
    desc: 'Intervalli di corsa veloce alternati a camminata: breve, intenso e a basso impatto. 4 settimane per attivare il metabolismo.',
  },
];
export const RUNP = Object.fromEntries(RUN_PROGRAMS.map((p) => [p.id, p]));

/** ordered ['w1d1', ...] */
export function sessionKeys(programId) {
  const p = RUNP[programId];
  if (!p) return [];
  const out = [];
  for (let w = 1; w <= p.weeks; w++) for (let d = 1; d <= p.perWeek; d++) out.push(`w${w}d${d}`);
  return out;
}

/** first key not in completed, or null */
export function nextRunKey(programId, completed) {
  const done = completed || {};
  return sessionKeys(programId).find((k) => !done[k]) || null;
}

/** 'w3d2' → {week:3, day:2} */
export function parseKey(key) {
  const m = /^w(\d+)d(\d+)$/.exec(key || '');
  return m ? { week: Number(m[1]), day: Number(m[2]) } : { week: 1, day: 1 };
}

/** Spoken duration in Italian: 90 → '90 secondi', 300 → '5 minuti', 330 → '5 minuti e 30'. */
export function sayDuration(sec) {
  const s = Math.round(sec);
  if (s < 120) return `${s} secondi`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} minuti e ${r}` : `${m} minuti`;
}

/** → clock Phases */
export function buildRunPhases(segs) {
  const list = segs || [];
  const lastWalk = (() => { for (let i = list.length - 1; i >= 0; i--) if (list[i][0] === 'walk') return i; return -1; })();
  const firstWalk = list.findIndex((s) => s[0] === 'walk');
  return list.map(([kind, sec], i) => {
    const d = sayDuration(sec);
    let label; let say; let beepStart;
    if (kind === 'walk') {
      if (i === firstWalk && i === 0) { label = 'Riscaldamento'; say = `Riscaldamento: cammina per ${d}`; }
      else if (i === lastWalk && i === list.length - 1) { label = 'Defaticamento'; say = `Defaticamento: cammina per ${d}`; }
      else { label = 'Cammina'; say = `Cammina per ${d}`; }
      beepStart = 'rest';
    } else if (kind === 'run') { label = 'Corri'; say = `Corri per ${d}`; }
    else if (kind === 'fast') { label = 'Veloce'; say = `Veloce per ${d}`; }
    else { label = 'Recupero'; say = `Recupero, ritmo facile per ${d}`; beepStart = 'rest'; }
    return {
      id: `s${i}`, type: kind, label, duration: sec, say, beepStart,
      countdownBeeps: sec >= 10, halfBeep: sec >= 600, data: { kind, index: i },
    };
  });
}

/** → {totalSec, runSec, walkSec} (fast/run count as run; walk/easy as walk) */
export function runSummary(segs) {
  let runSec = 0; let walkSec = 0;
  for (const [k, s] of segs || []) { if (k === 'run' || k === 'fast') runSec += s; else walkSec += s; }
  return { totalSec: runSec + walkSec, runSec, walkSec };
}

function localISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** → {programId, key, name, totalSec}|null */
export function todayRun() {
  try {
    const rp = store.get('runPlan');
    if (!rp || !rp.programId || !RUNP[rp.programId]) return null;
    const now = new Date();
    const wd = (now.getDay() + 6) % 7;
    if (!(rp.weekdays || []).includes(wd)) return null;
    const today = localISO(now);
    if ((store.get('runs') || []).some((r) => r.date === today)) return null;
    const key = nextRunKey(rp.programId, rp.completed);
    if (!key) return null;
    const prog = RUNP[rp.programId];
    const { week, day } = parseKey(key);
    return {
      programId: prog.id, key,
      name: `${prog.name} · Settimana ${week}, giorno ${day}`,
      totalSec: runSummary(prog.sessions[key]).totalSec,
    };
  } catch { return null; }
}
