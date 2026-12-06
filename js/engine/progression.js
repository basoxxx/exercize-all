// progression.js (P3): progression algorithm (§5.4). Pure data module: no DOM access, importable in Node.
import * as store from '../core/store.js';
import { EX, isAvailable } from '../data/exercises.js';

export const MAX_SETS_BONUS = 1;
/** HIIT table (§5.5): index = progress.hiitLevel → [work, rest, rounds]. */
export const HIIT_TABLE = [[30, 30, 3], [35, 25, 3], [40, 20, 3], [40, 20, 4], [45, 15, 4], [50, 10, 4]];
export const HIIT_INIT = { beg: 0, int: 2, adv: 3 };
const INIT_FRAC = { beg: 0, int: 0.25, adv: 0.4 };

// ---------- helpers ----------

/** Exercise lookup that tolerates a missing/stub catalog. */
export function exInfo(exId) {
  const ex = EX[exId];
  if (ex) return ex;
  return { id: exId, name: String(exId || ''), cat: 'core', primary: [], secondary: [], level: 1, equipment: [], unit: 'reps',
    range: [8, 15], step: 1, perSide: false, next: null, prev: null, met: 4.5, repSec: 3, anim: exId, cues: [], steps: [], mistakes: [] };
}

function stepOf(ex) { return ex?.step || (ex?.unit === 'sec' ? 5 : 1); }
function roundStepEx(ex, v) { const s = stepOf(ex); return Math.round(v / s) * s; }

function parseISO(iso) { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); }
function diffDays(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }

function defaultProgress() {
  return { ex: {}, hiitLevel: null, fatigue: 0, deloadNext: false, deloadRemaining: 0, sessionsSinceDeload: 0,
    lastWorkoutDate: null, inactivityAppliedFor: null };
}
function newState(target) {
  return { target, extraSets: 0, maxBonus: 0, failStreak: 0, topStreak: 0, lastFeedback: null, lastDate: null, bestSet: 0, bestTotal: 0 };
}
/** Ensure a state exists on a progress draft. */
export function ensureState(P, exId, level, initTo) {
  if (!P.ex) P.ex = {};
  if (!P.ex[exId]) P.ex[exId] = newState(initTo ?? initTarget(exInfo(exId), level || 'beg'));
  return P.ex[exId];
}
function profileLevel() { return store.get('profile')?.level || 'beg'; }
function equipment() { return store.get('profile')?.equipment || {}; }
function avail(exId, eq) { const ex = EX[exId]; return ex ? isAvailable(ex, eq) : false; }
function fmtTarget(ex, sets, target) {
  const t = ex.unit === 'sec' ? `${target}″` : String(target);
  return `${sets}×${t}${ex.perSide ? ' per lato' : ''}`;
}

// ---------- public API ----------

/** frac={beg:0,int:.25,adv:.4}; roundStep(min + frac*(max-min)) */
export function initTarget(ex, level) {
  if (!ex || !Array.isArray(ex.range)) return 0;
  const frac = INIT_FRAC[level] ?? 0;
  const [min, max] = ex.range;
  return roundStepEx(ex, min + frac * (max - min));
}

/** Ensures progress.ex[exId] exists (init with profile.level), returns it. */
export function getState(exId) {
  const cur = store.get('progress');
  if (cur?.ex?.[exId]) return cur.ex[exId];
  const level = profileLevel();
  const next = store.update('progress', (d) => { const P = d || defaultProgress(); ensureState(P, exId, level); return P; });
  return next.ex[exId];
}

/** → {sets, target}; ctx = {deload, weekIndex, level} */
export function resolveItem(item, ctx = {}) {
  if (!item) return { sets: 1, target: 0 };
  if (item.fixedTarget) return { sets: item.baseSets || 1, target: item.fixedTarget };
  const st = getState(item.exId);
  const ex = exInfo(item.exId);
  let sets = (item.baseSets || 1) + (st.extraSets || 0) + (ctx.level === 'beg' && ctx.weekIndex >= 3 && item.block === 'main' ? 1 : 0);
  let target = st.target;
  if (ctx.deload) {
    sets = Math.max(1, sets - 1);
    target = Math.max(ex.range[0], roundStepEx(ex, target * 0.8));
  }
  return { sets, target };
}

/** progress.deloadRemaining > 0 */
export function isDeloadSession() { return (store.get('progress')?.deloadRemaining || 0) > 0; }

/** Mutates the progress + plan slices; → Change[] */
export function applySession(log) {
  if (!log) return [];
  const P = structuredClone(store.get('progress') || defaultProgress());
  if (!P.ex) P.ex = {};
  const planCur = store.get('plan');
  const plan = planCur ? structuredClone(planCur) : null;
  const level = profileLevel();
  const eq = equipment();
  const changes = [];
  const items = Array.isArray(log.items) ? log.items : [];
  const isPlan = log.kind === 'plan';
  const noProgress = !!log.deload || log.kind === 'timer';
  const mainItems = items.filter((i) => (i.block === 'main' || i.block === 'core') && !i.skipped && i.sets?.length);
  const tpl = templateFor(log, plan);

  // bests (all items with sets)
  for (const it of items) {
    if (!it.sets?.length) continue;
    const st = ensureState(P, it.exId, level);
    const done = it.sets.map((s) => Number(s.done) || 0);
    st.bestSet = Math.max(st.bestSet || 0, ...done);
    st.bestTotal = Math.max(st.bestTotal || 0, done.reduce((a, b) => a + b, 0));
    st.lastDate = log.date;
    st.lastFeedback = it.feedback ?? null;
  }

  const ctx = { P, plan, level, eq };
  if (!noProgress) {
    for (const it of mainItems) {
      if (!itemProgresses(it, tpl)) continue;
      const ch = progressOne(it, ctx);
      if (ch) changes.push(ch);
    }
    if (isPlan) {
      const hard = mainItems.filter((i) => i.feedback === 3 || i.sets.some((s) => (Number(s.done) || 0) < s.target)).length;
      const hardShare = hard / Math.max(1, mainItems.length);
      P.fatigue = hardShare >= 0.5 ? (P.fatigue || 0) + 1 : 0;
      P.sessionsSinceDeload = (P.sessionsSinceDeload || 0) + 1;
      const days = plan?.daysPerWeek || 3;
      if (P.fatigue >= 2) {
        P.deloadRemaining = 1; P.fatigue = 0;
        changes.push({ exId: null, type: 'deload_scheduled', from: 0, to: 1,
          message: 'Sessione di scarico: la prossima volta volume ridotto per recuperare' });
      } else if (P.sessionsSinceDeload >= 4 * days) {
        P.deloadRemaining = days;
        changes.push({ exId: null, type: 'deload_scheduled', from: 0, to: days,
          message: `Settimana di scarico: volume ridotto per le prossime ${days} sessioni` });
      }
      if (tpl?.kind === 'hiit' && log.feedback) {
        const base = P.hiitLevel ?? HIIT_INIT[plan?.level || level] ?? 0;
        const nl = Math.min(5, Math.max(0, base + (log.feedback === 1 ? 1 : log.feedback === 3 ? -1 : 0)));
        if (nl !== base) {
          const [w, r, n] = HIIT_TABLE[nl];
          changes.push({ exId: null, type: nl > base ? 'reps_up' : 'reps_down', from: base, to: nl,
            message: `HIIT: prossima volta ${n} giri, ${w}″ lavoro / ${r}″ recupero` });
        }
        P.hiitLevel = nl;
      }
    }
  } else if (log.deload && isPlan) {
    P.deloadRemaining = Math.max(0, (P.deloadRemaining || 0) - 1);
    if (P.deloadRemaining === 0) { P.sessionsSinceDeload = 0; P.fatigue = 0; }
  }
  P.deloadNext = (P.deloadRemaining || 0) > 0;
  P.lastWorkoutDate = log.date;
  if (isPlan && plan && plan.rotation?.length) plan.cursor = ((plan.cursor || 0) + 1) % plan.rotation.length;

  store.set('progress', P);
  if (plan) store.set('plan', plan);
  return changes;
}

/** Called by getSession: once per gap of ≥10 days, scale every target down. */
export function applyInactivity(today) {
  const P = store.get('progress');
  if (!P || !P.lastWorkoutDate || !today) return false;
  const gap = diffDays(P.lastWorkoutDate, today);
  if (gap < 10 || P.inactivityAppliedFor === P.lastWorkoutDate) return false;
  const f = gap >= 42 ? 0.7 : gap >= 21 ? 0.8 : 0.9;
  store.update('progress', (d) => {
    for (const [id, st] of Object.entries(d.ex || {})) {
      const ex = exInfo(id);
      st.target = Math.max(ex.range[0], roundStepEx(ex, st.target * f));
      st.failStreak = 0; st.topStreak = 0;
    }
    d.inactivityAppliedFor = d.lastWorkoutDate;
    d.fatigue = 0; d.deloadRemaining = 0; d.deloadNext = false;
  });
  return true;
}

// ---------- internals ----------

/** Template the log came from (plan template, or quick template), if any. */
function templateFor(log, plan) {
  if (!log.templateId) return null;
  if (log.kind === 'plan' && plan?.templates?.[log.templateId]) return plan.templates[log.templateId];
  if (log.kind === 'quick') {
    const id = String(log.templateId).replace(/^q-/, '');
    if (id.startsWith('hiit')) return { kind: 'hiit', main: [] };
    if (id.startsWith('stretch') || id.startsWith('risveglio')) return { kind: 'flow', main: [] };
  }
  return null;
}
function itemProgresses(it, tpl) {
  if (!tpl) return true;
  if (tpl.kind === 'hiit' || tpl.kind === 'flow') return false;
  const ti = [...(tpl.main || [])].find((x) => x.exId === it.exId);
  if (!ti) return true;
  return ti.progress !== false && !ti.fixedTarget;
}

function progressOne(it, ctx) {
  const { P, level } = ctx;
  const ex = exInfo(it.exId);
  const st = ensureState(P, it.exId, level);
  const fb = it.feedback ?? 2;
  const sets = it.sets;
  const target = st.target;
  const complete = sets.every((s) => (Number(s.done) || 0) >= s.target);
  const sumDone = sets.reduce((a, s) => a + (Number(s.done) || 0), 0);
  const sumTarget = sets.reduce((a, s) => a + (Number(s.target) || 0), 0);
  const ratio = sumTarget > 0 ? sumDone / sumTarget : 1;
  const maxEff = ex.range[1] + (st.maxBonus || 0);
  let nSets = sets.length;
  const mk = (type, extra = {}) => ({ exId: ex.id, type, from: target, to: st.target, ...extra,
    message: extra.message || `${ex.name}: ${type === 'hold' ? 'mantieni' : 'prossima volta'} ${fmtTarget(ex, nSets, st.target)}` });

  if (complete) {
    st.failStreak = 0;
    if (st.target >= maxEff) {
      if (fb <= 2) st.topStreak = (st.topStreak || 0) + 1;
      if (st.topStreak >= 2) return promote(ex, st, ctx, nSets);
      return mk('hold');
    }
    const delta = fb === 1 ? 2 * stepOf(ex) : fb === 2 ? stepOf(ex) : 0;
    st.target = Math.min(maxEff, st.target + delta);
    st.topStreak = (st.target >= maxEff && fb === 1) ? 1 : 0;
    return mk(delta > 0 ? 'reps_up' : 'hold');
  }
  let type;
  if (ratio >= 0.85) {
    if (fb === 3) st.failStreak = (st.failStreak || 0) + 1;
    type = 'hold';
  } else {
    st.failStreak = (st.failStreak || 0) + 1;
    st.target = Math.max(ex.range[0], st.target - stepOf(ex));
    type = 'reps_down';
  }
  if (st.failStreak >= 2) {
    st.failStreak = 0;
    if (st.target <= ex.range[0]) return demote(ex, st, ctx, nSets) || mk('hold');
    st.target = Math.max(ex.range[0], roundStepEx(ex, st.target * 0.85));
    if (st.extraSets > 0) { st.extraSets--; nSets = Math.max(1, nSets - 1); }
    type = 'reps_down';
  }
  return mk(type);
}

function walk(startId, dir, eq) {
  const seen = new Set();
  let id = startId;
  while (id && !seen.has(id)) {
    seen.add(id);
    if (avail(id, eq)) return id;
    id = EX[id]?.[dir] || null;
  }
  return null;
}

function replaceInPlan(plan, fromId, toId) {
  if (!plan?.templates) return;
  for (const t of Object.values(plan.templates)) {
    for (const key of ['warmup', 'main', 'cooldown']) {
      for (const item of t[key] || []) if (item.exId === fromId && !item.fixedTarget) item.exId = toId;
    }
  }
}

function promote(ex, st, ctx, nSets) {
  const { P, plan, eq } = ctx;
  const from = st.target;
  const nxtId = walk(ex.next, 'next', eq);
  st.topStreak = 0;
  if (nxtId) {
    const nxt = exInfo(nxtId);
    replaceInPlan(plan, ex.id, nxtId);
    const ns = ensureState(P, nxtId, null, nxt.range[0]);
    return { exId: ex.id, type: 'variation_up', from, to: ns.target, toExId: nxtId,
      message: `${ex.name} → ${nxt.name}: nuovo esercizio sbloccato! Prossima volta ${fmtTarget(nxt, nSets, ns.target)}` };
  }
  const [min, max] = ex.range;
  if ((st.extraSets || 0) < MAX_SETS_BONUS) {
    st.extraSets = (st.extraSets || 0) + 1;
    st.target = roundStepEx(ex, min + 0.5 * (max - min));
    return { exId: ex.id, type: 'set_added', from, to: st.target,
      message: `${ex.name}: una serie in più! Prossima volta ${fmtTarget(ex, nSets + 1, st.target)}` };
  }
  const inc = ex.unit === 'sec' ? 10 : Math.max(2, Math.round(0.2 * max));
  st.maxBonus = Math.min(max, (st.maxBonus || 0) + inc);
  return { exId: ex.id, type: 'range_up', from, to: st.target,
    message: `${ex.name}: nuovo limite, puoi arrivare a ${max + st.maxBonus}${ex.unit === 'sec' ? '″' : ''}` };
}

function demote(ex, st, ctx, nSets) {
  const { P, plan, eq, level } = ctx;
  const prvId = walk(ex.prev, 'prev', eq);
  if (!prvId) return null;
  const prv = exInfo(prvId);
  replaceInPlan(plan, ex.id, prvId);
  const ps = ensureState(P, prvId, level);
  ps.target = Math.max(ps.target, roundStepEx(prv, prv.range[0] + 0.6 * (prv.range[1] - prv.range[0])));
  return { exId: ex.id, type: 'variation_down', from: st.target, to: ps.target, toExId: prvId,
    message: `${ex.name} → ${prv.name}: consolidiamo la base. Prossima volta ${fmtTarget(prv, nSets, ps.target)}` };
}
