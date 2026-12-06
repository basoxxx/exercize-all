// stats.js (P5): aggregates, streaks, rings, kcal, PRs, achievements.
// Importable in Node: no DOM access; date helpers are local (no import of ui.js).
import * as store from '../core/store.js';
import { EX } from '../data/exercises.js';

// ---------------------------------------------------------------- dates (local time)
const pad = (n) => String(n).padStart(2, '0');
function toISO(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseISO(iso) { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); }
function today() { return toISO(new Date()); }
function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
function diffDays(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
function weekdayIdx(iso) { return (parseISO(iso).getDay() + 6) % 7; }
function mondayOf(iso) { return addDays(iso, -weekdayIdx(iso)); }

// ---------------------------------------------------------------- kcal
/** run with distance: 1.0×kg×km; else met × kg × hours; kg = profile.weightKg ?? 70 */
export function kcalFor({ met = 0, durationSec = 0, distanceM = 0, kind } = {}) {
  const kg = store.get('profile')?.weightKg ?? 70;
  if (kind === 'run' && distanceM > 0) return Math.round(kg * distanceM / 1000);
  const m = met || (kind === 'run' ? 8 : 0);
  return Math.round(m * kg * (durationSec || 0) / 3600);
}

// ---------------------------------------------------------------- per-day index (memoised on slice identity)
let memo = { w: null, r: null, k: null, idx: null };

function emptyDay() {
  return { sec: 0, kcal: 0, workouts: 0, runs: 0, kegel: 0, planWorkouts: 0, sets: 0, reps: 0, runM: 0 };
}

function activityIndex() {
  const w = store.get('workouts') || [];
  const r = store.get('runs') || [];
  const k = (store.get('kegel') || {}).logs || [];
  if (memo.idx && memo.w === w && memo.r === r && memo.k === k) return memo.idx;
  const idx = new Map();
  const day = (iso) => { let e = idx.get(iso); if (!e) { e = emptyDay(); idx.set(iso, e); } return e; };
  for (const l of w) {
    if (!l || !l.date) continue;
    const e = day(l.date);
    e.workouts++;
    if (l.kind === 'plan') e.planWorkouts++;
    e.sec += l.durationSec || l.activeSec || 0;
    e.kcal += l.kcal || 0;
    for (const it of l.items || []) {
      if (it.skipped) continue;
      for (const s of it.sets || []) {
        if ((s.done || 0) > 0) {
          e.sets++;
          if (it.unit === 'reps') e.reps += s.done;
        }
      }
    }
  }
  for (const l of r) {
    if (!l || !l.date) continue;
    const e = day(l.date);
    e.runs++;
    e.sec += l.durationSec || 0;
    e.kcal += l.kcal || 0;
    e.runM += l.distanceM || 0;
  }
  for (const l of k) {
    if (!l || !l.date || l.completed === false) continue;
    const e = day(l.date);
    e.kegel++;
    e.sec += l.durationSec || 0;
  }
  memo = { w, r, k, idx };
  return idx;
}

function planOf() { return store.get('plan') || null; }
function goals() {
  const g = (store.get('settings') || {}).goals || {};
  return { minutes: g.minutes || 30, kcal: g.kcal || 300, kegelPerDay: g.kegelPerDay || 1 };
}

/** → {minutes, kcal, workouts, runs, kegel, hasAny} */
export function dayActivity(iso) {
  const e = activityIndex().get(iso) || emptyDay();
  return {
    minutes: Math.round(e.sec / 6) / 10,
    kcal: Math.round(e.kcal),
    workouts: e.workouts, runs: e.runs, kegel: e.kegel,
    hasAny: e.workouts + e.runs + e.kegel > 0,
  };
}

/** Number of plan workouts logged in the Mon–Sun week containing iso. */
function weekPlanCount(iso) {
  const idx = activityIndex();
  const mon = mondayOf(iso);
  let n = 0;
  for (let i = 0; i < 7; i++) n += idx.get(addDays(mon, i))?.planWorkouts || 0;
  return n;
}

function ringsFor(iso) {
  const a = dayActivity(iso);
  const g = goals();
  const plan = planOf();
  const kegelOn = (store.get('settings') || {}).kegelEnabled !== false;
  const weekDone = weekPlanCount(iso);
  const weekGoal = plan?.daysPerWeek || 0;
  const third = kegelOn ? a.kegel / (g.kegelPerDay || 1) : a.kcal / (g.kcal || 1);
  return {
    values: [a.minutes / (g.minutes || 1), weekGoal ? weekDone / weekGoal : 0, third],
    kegelOn, a, g, weekDone, weekGoal,
  };
}

/** → {values:[v0,v1,v2], labels:[...], texts:[...], raw:{...}} */
export function todayRings() {
  const r = ringsFor(today());
  const labels = ['Movimento', 'Settimana', r.kegelOn ? 'Kegel' : 'Energia'];
  const texts = [
    `${Math.round(r.a.minutes)}/${r.g.minutes} min`,
    r.weekGoal ? `${r.weekDone}/${r.weekGoal}` : '–',
    r.kegelOn ? `${r.a.kegel}/${r.g.kegelPerDay}` : `${r.a.kcal}/${r.g.kcal} kcal`,
  ];
  return {
    values: r.values, labels, texts,
    raw: {
      minutes: r.a.minutes, minutesGoal: r.g.minutes, weekDone: r.weekDone, weekGoal: r.weekGoal,
      kegel: r.a.kegel, kegelGoal: r.g.kegelPerDay, kcal: r.a.kcal, kcalGoal: r.g.kcal, kegelEnabled: r.kegelOn,
    },
  };
}

/** consecutive days with activity, ending today or yesterday */
export function dayStreak() {
  const idx = activityIndex();
  const has = (iso) => { const e = idx.get(iso); return !!e && e.workouts + e.runs + e.kegel > 0; };
  let d = today();
  if (!has(d)) d = addDays(d, -1);
  let n = 0;
  while (has(d) && n < 5000) { n++; d = addDays(d, -1); }
  return n;
}

/** consecutive Mon–Sun weeks with plan workouts ≥ plan.daysPerWeek; the current incomplete week does not break it */
export function weekStreak() {
  const plan = planOf();
  const need = plan?.daysPerWeek || 0;
  if (!need) return 0;
  let w = mondayOf(today());
  let n = 0;
  if (weekPlanCount(w) >= need) n++;
  w = addDays(w, -7);
  while (weekPlanCount(w) >= need && n < 1000) { n++; w = addDays(w, -7); }
  return n;
}

/** → [{weekStart, sessions, minutes, sets, reps, runKm, kcal}] oldest→newest */
export function weeklySeries(n = 8) {
  const idx = activityIndex();
  const cur = mondayOf(today());
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const weekStart = addDays(cur, -7 * i);
    const s = { weekStart, sessions: 0, minutes: 0, sets: 0, reps: 0, runKm: 0, kcal: 0 };
    let sec = 0; let runM = 0;
    for (let d = 0; d < 7; d++) {
      const e = idx.get(addDays(weekStart, d));
      if (!e) continue;
      s.sessions += e.workouts + e.runs;
      sec += e.sec; s.sets += e.sets; s.reps += e.reps; runM += e.runM; s.kcal += e.kcal;
    }
    s.minutes = Math.round(sec / 60);
    s.runKm = Math.round(runM / 10) / 100;
    s.kcal = Math.round(s.kcal);
    out.push(s);
  }
  return out;
}

/** every day with data: Map iso → minutes (for heat strips) */
export function minutesByDay() {
  const m = new Map();
  for (const [iso, e] of activityIndex()) m.set(iso, e.sec / 60);
  return m;
}

/** → {workouts, minutes, kcal, runKm, runs, kegelSessions, totalReps} */
export function totals() {
  const t = { workouts: 0, minutes: 0, kcal: 0, runKm: 0, runs: 0, kegelSessions: 0, totalReps: 0 };
  let sec = 0; let runM = 0;
  for (const e of activityIndex().values()) {
    t.workouts += e.workouts; t.runs += e.runs; t.kegelSessions += e.kegel;
    sec += e.sec; t.kcal += e.kcal; runM += e.runM; t.totalReps += e.reps;
  }
  t.minutes = Math.round(sec / 60);
  t.kcal = Math.round(t.kcal);
  t.runKm = Math.round(runM / 10) / 100;
  return t;
}

// ---------------------------------------------------------------- records
function exName(id) { return EX?.[id]?.name || id; }

/** → [{date, best, total}] one entry per date, ascending */
export function exerciseSeries(exId) {
  const byDate = new Map();
  for (const l of store.get('workouts') || []) {
    for (const it of l.items || []) {
      if (it.exId !== exId || it.skipped) continue;
      const done = (it.sets || []).map((s) => s.done || 0);
      if (!done.length) continue;
      const best = Math.max(...done);
      const total = done.reduce((a, b) => a + b, 0);
      if (best <= 0) continue;
      const cur = byDate.get(l.date);
      if (!cur) byDate.set(l.date, { date: l.date, best, total });
      else { cur.best = Math.max(cur.best, best); cur.total = Math.max(cur.total, total); }
    }
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

function runRecords() {
  const runs = store.get('runs') || [];
  let longest = null; let best1k = null; let best5k = null;
  for (const r of runs) {
    const d = r.distanceM || 0;
    if (d > 0 && (!longest || d > longest.v)) longest = { v: d, date: r.date };
    const sp = (r.splits || []).filter((s) => s > 0);
    for (const s of sp) if (!best1k || s < best1k.v) best1k = { v: Math.round(s), date: r.date };
    if (d >= 5000) {
      let t = null;
      if (sp.length >= 5) {
        for (let i = 0; i + 5 <= sp.length; i++) {
          const sum = sp.slice(i, i + 5).reduce((a, b) => a + b, 0);
          if (t == null || sum < t) t = sum;
        }
      } else if (r.durationSec) t = r.durationSec * 5000 / d;
      if (t != null && (!best5k || t < best5k.v)) best5k = { v: Math.round(t), date: r.date };
    }
  }
  return { longest, best1k, best5k };
}

/** → [{exId, name, unit, bestSet, bestTotal, date}] + run PRs {longestRunM, best1kSec, best5kSec} entries (kind:'run') */
export function personalRecords() {
  const out = [];
  const px = (store.get('progress') || {}).ex || {};
  const ids = new Set(Object.keys(px));
  for (const l of store.get('workouts') || []) for (const it of l.items || []) ids.add(it.exId);
  for (const exId of ids) {
    const series = exerciseSeries(exId);
    let bestSet = Math.max(px[exId]?.bestSet || 0, ...series.map((s) => s.best), 0);
    let bestTotal = Math.max(px[exId]?.bestTotal || 0, ...series.map((s) => s.total), 0);
    if (bestSet <= 0) continue;
    const hit = series.find((s) => s.best >= bestSet);
    const date = hit?.date || px[exId]?.lastDate || null;
    out.push({ exId, name: exName(exId), unit: EX?.[exId]?.unit || 'reps', bestSet, bestTotal, date, kind: 'ex' });
  }
  out.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const rr = runRecords();
  if (rr.longest) out.push({ exId: 'run-longest', name: 'Corsa più lunga', unit: 'm', bestSet: rr.longest.v, bestTotal: rr.longest.v, date: rr.longest.date, kind: 'run', longestRunM: rr.longest.v });
  if (rr.best1k) out.push({ exId: 'run-1k', name: 'Miglior km', unit: 'sec', bestSet: rr.best1k.v, bestTotal: rr.best1k.v, date: rr.best1k.date, kind: 'run', best1kSec: rr.best1k.v });
  if (rr.best5k) out.push({ exId: 'run-5k', name: 'Migliori 5 km', unit: 'sec', bestSet: rr.best5k.v, bestTotal: rr.best5k.v, date: rr.best5k.date, kind: 'run', best5kSec: rr.best5k.v });
  return out;
}

// ---------------------------------------------------------------- badges
/** [{id, name, desc, icon, color}] */
export const BADGES = [
  { id: 'first-workout', name: 'Primo passo', desc: 'Completa il tuo primo allenamento', icon: 'check', color: '#C6FF3D' },
  { id: 'workouts-10', name: 'Dieci allenamenti', desc: 'Completa 10 allenamenti', icon: 'bolt', color: '#C6FF3D' },
  { id: 'workouts-25', name: 'Abitudine', desc: 'Completa 25 allenamenti', icon: 'star', color: '#FFD60A' },
  { id: 'workouts-50', name: 'Mezzo centinaio', desc: 'Completa 50 allenamenti', icon: 'trophy', color: '#FF7A1A' },
  { id: 'workouts-100', name: 'Centurione', desc: 'Completa 100 allenamenti', icon: 'trophy', color: '#FFD60A' },
  { id: 'streak-3', name: 'Tre di fila', desc: 'Attivo per 3 giorni consecutivi', icon: 'flame', color: '#FF7A1A' },
  { id: 'streak-7', name: 'Settimana di fuoco', desc: 'Attivo per 7 giorni consecutivi', icon: 'flame', color: '#FA114F' },
  { id: 'streak-30', name: 'Inarrestabile', desc: 'Attivo per 30 giorni consecutivi', icon: 'flame', color: '#FF453A' },
  { id: 'week-perfect', name: 'Settimana perfetta', desc: 'Completa tutti gli allenamenti pianificati in una settimana', icon: 'calendar', color: '#00E5FF' },
  { id: 'weeks-4', name: 'Mese costante', desc: '4 settimane consecutive con il piano completato', icon: 'calendar', color: '#00FFA8' },
  { id: 'first-run', name: 'Prima corsa', desc: 'Registra la tua prima corsa', icon: 'run', color: '#00E5FF' },
  { id: 'run-5k', name: 'Cinque chilometri', desc: 'Corri almeno 5 km in una sola uscita', icon: 'run', color: '#00E5FF' },
  { id: 'run-10k', name: 'Dieci chilometri', desc: 'Corri almeno 10 km in una sola uscita', icon: 'run', color: '#7DFF6A' },
  { id: 'run-total-50', name: 'Cinquanta in totale', desc: 'Percorri 50 km complessivi di corsa', icon: 'pin', color: '#FFD60A' },
  { id: 'c25k-done', name: 'Da 0 a 5 km', desc: 'Completa tutto il programma Da 0 a 5 km', icon: 'trophy', color: '#C6FF3D' },
  { id: 'kegel-first', name: 'Primo Kegel', desc: 'Completa la tua prima sessione di Kegel', icon: 'heart', color: '#00FFA8' },
  { id: 'kegel-7', name: 'Sette giorni di Kegel', desc: 'Kegel per 7 giorni consecutivi', icon: 'heart', color: '#00E5FF' },
  { id: 'kegel-l3', name: 'Controllo', desc: 'Raggiungi il livello 3 del Kegel', icon: 'star', color: '#00FFA8' },
  { id: 'plank-60', name: 'Plank da un minuto', desc: 'Tieni il plank per 60 secondi', icon: 'timer', color: '#FA114F' },
  { id: 'pushup-20', name: 'Venti piegamenti', desc: 'Fai 20 piegamenti in una serie', icon: 'bolt', color: '#FF7A1A' },
  { id: 'level-up', name: 'Passo avanti', desc: 'Passa a una variante più difficile di un esercizio', icon: 'chart', color: '#C6FF3D' },
  { id: 'rings-closed', name: 'Anelli chiusi', desc: 'Chiudi tutti e tre gli anelli in un giorno', icon: 'check', color: '#FA114F' },
  { id: 'early-bird', name: 'Mattiniero', desc: 'Inizia un allenamento prima delle 7:00', icon: 'drop', color: '#FFD60A' },
  { id: 'body-5', name: 'Sotto controllo', desc: 'Registra 5 misurazioni del corpo', icon: 'user', color: '#00E5FF' },
  { id: 'minutes-1000', name: 'Mille minuti', desc: 'Accumula 1000 minuti di attività', icon: 'timer', color: '#7DFF6A' },
];

function bestOf(exId) {
  const px = (store.get('progress') || {}).ex?.[exId]?.bestSet || 0;
  let best = px;
  for (const s of exerciseSeries(exId)) best = Math.max(best, s.best);
  return best;
}

function longestConsecutive(dates) {
  const set = [...new Set(dates)].sort();
  let best = 0; let run = 0; let prev = null;
  for (const d of set) {
    run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  return best;
}

function evaluate() {
  const t = totals();
  const workouts = store.get('workouts') || [];
  const runs = store.get('runs') || [];
  const kegel = store.get('kegel') || { logs: [], level: 1 };
  const plan = planOf();
  const need = plan?.daysPerWeek || 0;
  const maxRun = Math.max(0, ...runs.map((r) => r.distanceM || 0));

  let weekPerfect = false;
  if (need) {
    const perWeek = new Map();
    for (const l of workouts) if (l.kind === 'plan') perWeek.set(mondayOf(l.date), (perWeek.get(mondayOf(l.date)) || 0) + 1);
    weekPerfect = [...perWeek.values()].some((n) => n >= need);
  }

  const c25 = new Set(runs.filter((r) => r.programId === 'c25k' && r.key).map((r) => r.key));
  const rp = store.get('runPlan');
  if (rp?.programId === 'c25k') for (const k of Object.keys(rp.completed || {})) c25.add(k);
  let c25done = true;
  for (let w = 1; w <= 9 && c25done; w++) for (let d = 1; d <= 3; d++) if (!c25.has(`w${w}d${d}`)) { c25done = false; break; }

  const px = (store.get('progress') || {}).ex || {};
  let levelUp = false;
  for (const [id, st] of Object.entries(px)) {
    const prev = EX?.[id]?.prev;
    if (st?.lastDate && prev && px[prev]?.lastDate) { levelUp = true; break; }
  }

  let ringsClosed = false;
  for (const [iso, e] of activityIndex()) {
    if (e.sec <= 0) continue;
    if (ringsFor(iso).values.every((v) => v >= 1)) { ringsClosed = true; break; }
  }

  const early = workouts.some((l) => {
    if (!l.startedAt) return false;
    const d = new Date(l.startedAt);
    return !Number.isNaN(d.getTime()) && d.getHours() < 7;
  });

  const kegelDone = (kegel.logs || []).filter((l) => l.completed !== false);
  const ds = dayStreak();
  const checks = {
    'first-workout': t.workouts >= 1,
    'workouts-10': t.workouts >= 10,
    'workouts-25': t.workouts >= 25,
    'workouts-50': t.workouts >= 50,
    'workouts-100': t.workouts >= 100,
    'streak-3': ds >= 3,
    'streak-7': ds >= 7,
    'streak-30': ds >= 30,
    'week-perfect': weekPerfect,
    'weeks-4': weekStreak() >= 4,
    'first-run': runs.length >= 1,
    'run-5k': maxRun >= 5000,
    'run-10k': maxRun >= 10000,
    'run-total-50': t.runKm >= 50,
    'c25k-done': c25done,
    'kegel-first': kegelDone.length >= 1,
    'kegel-7': longestConsecutive(kegelDone.map((l) => l.date)) >= 7,
    'kegel-l3': (kegel.level || 1) >= 3,
    'plank-60': bestOf('plank') >= 60,
    'pushup-20': bestOf('pushup') >= 20,
    'level-up': levelUp,
    'rings-closed': ringsClosed,
    'early-bird': early,
    'body-5': ((store.get('body') || {}).entries || []).length >= 5,
    'minutes-1000': t.minutes >= 1000,
  };
  return checks;
}

/** evaluates all; stores newly unlocked (unlocked[id]=today, pushes to unseen); → Badge[] newly unlocked */
export function checkAchievements() {
  let checks;
  try { checks = evaluate(); } catch (e) { console.warn('[stats] achievements failed', e); return []; }
  const cur = store.get('achievements') || { unlocked: {}, unseen: [] };
  const fresh = BADGES.filter((b) => checks[b.id] && !cur.unlocked?.[b.id]);
  if (!fresh.length) return [];
  const iso = today();
  store.update('achievements', (a) => {
    a.unlocked = a.unlocked || {};
    a.unseen = a.unseen || [];
    for (const b of fresh) {
      a.unlocked[b.id] = iso;
      if (!a.unseen.includes(b.id)) a.unseen.push(b.id);
    }
  });
  return fresh;
}

export function markBadgesSeen() {
  const cur = store.get('achievements');
  if (!cur || !(cur.unseen || []).length) return;
  store.update('achievements', (a) => { a.unseen = []; });
}
