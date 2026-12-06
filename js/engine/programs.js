// programs.js (P3): plan generator, session resolver, schedule (§5.1–5.3). No DOM access: importable in Node.
import * as store from '../core/store.js';
import { EX, isAvailable } from '../data/exercises.js';
import { resolveItem, applyInactivity, isDeloadSession, ensureState, exInfo, initTarget, HIIT_TABLE, HIIT_INIT } from './progression.js';

export const GOALS = { lose:'Dimagrire e tonificare', abs:'Addominali piatti', arms:'Braccia e parte superiore', strength:'Full body forza', mobility:'Mobilità e benessere' };
export const LEVELS = { beg:'Principiante', int:'Intermedio', adv:'Avanzato' };
export const DEFAULT_WEEKDAYS = {2:[0,3], 3:[0,2,4], 4:[0,1,3,4], 5:[0,1,2,4,5], 6:[0,1,2,3,4,5]};

// ---------- dates (local, no DOM) ----------
const pad2 = (n) => String(n).padStart(2, '0');
function toISO(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function todayISO() { return toISO(new Date()); }
function parseISO(iso) { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); }
function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
function diffDays(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
function weekdayIdx(iso) { return (parseISO(iso).getDay() + 6) % 7; }
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- pattern table (§5.2) ----------
const LVL = { beg: 0, int: 1, adv: 2 };
const PATTERNS = {
  push: ['incline-pushup', 'pushup', 'diamond-pushup', 'knee-pushup'],
  push2: ['knee-pushup', 'wide-pushup', 'decline-pushup', 'pushup'],
  pushV: ['chair-dip', 'pike-pushup', 'pike-pushup', 'knee-pushup'],
  triceps: ['chair-dip', 'chair-dip', 'diamond-pushup', 'knee-pushup'],
  pull2: ['backpack-row', 'backpack-row', 'table-row', 'prone-y-raise'],
  biceps: ['backpack-curl', 'backpack-curl', 'backpack-curl', 'towel-row'],
  back: ['superman', 'prone-y-raise', 'reverse-snow-angel', 'superman'],
  squat: ['chair-squat', 'squat', 'jump-squat', 'squat'],
  uni: ['split-squat', 'reverse-lunge', 'bulgarian-split-squat', 'reverse-lunge'],
  lateral: ['side-lunge', 'side-lunge', 'side-lunge', null],
  hinge: ['glute-bridge', 'single-leg-bridge', 'single-leg-rdl', 'glute-bridge'],
  iso: ['wall-sit', 'wall-sit', 'wall-sit', 'squat'],
  calf: ['calf-raise', 'calf-raise', 'calf-raise', null],
  coreStatic: ['plank-knee', 'plank', 'hollow-hold', 'plank'],
  coreSide: ['side-plank', 'side-plank', 'side-plank', null],
  coreFlex: ['crunch', 'reverse-crunch', 'leg-raise', 'crunch'],
  coreRot: ['dead-bug', 'bicycle-crunch', 'russian-twist', 'dead-bug'],
  coreStab: ['bird-dog', 'bird-dog', 'bird-dog', null],
  cardioA: ['march-in-place', 'jumping-jack', 'high-knees', null],
  cardioB: ['butt-kicks', 'mountain-climber', 'mountain-climber', null],
  cardioC: ['jumping-jack', 'skater-jump', 'burpee', null],
  cardioD: ['squat', 'half-burpee', 'burpee', null],
};
const CORE_PATTERNS = new Set(['coreStatic', 'coreSide', 'coreFlex', 'coreRot', 'coreStab']);

function patternRow(pattern, eq) {
  if (pattern === 'pull') return eq?.bar ? ['dead-hang', 'negative-pullup', 'pullup', 'superman'] : ['towel-row', 'table-row', 'table-row', 'superman'];
  return PATTERNS[pattern] || null;
}
/** Unknown ids (stub catalog) count as available so the generator still works. */
function avail(id, eq) { const ex = EX[id]; return ex ? isAvailable(ex, eq) : !!id; }

/** pick(pattern, level, equipment): table cell, else walk prev then next, else fallback. Avoids ids in `used` when possible. */
export function pick(pattern, level, equipment = {}, used = null) {
  const row = patternRow(pattern, equipment);
  if (!row) return null;
  const start = row[LVL[level] ?? 0];
  const cands = [start];
  for (const dir of ['prev', 'next']) {
    const seen = new Set([start]);
    for (let id = EX[start]?.[dir]; id && !seen.has(id); id = EX[id]?.[dir]) { seen.add(id); cands.push(id); }
  }
  if (row[3]) cands.push(row[3]);
  const ok = cands.filter((id) => avail(id, equipment));
  if (!ok.length) return null;
  if (used) return ok.find((id) => !used.has(id)) || ok[0];
  return ok[0];
}

// ---------- templates (§5.3) ----------
const S = (pattern, prio) => ({ pattern, prio });
const FB_A_SLOTS = [S('squat', 1), S('push', 2), S('pull', 3), S('hinge', 4), S('coreStatic', 5), S('pushV', 6), S('uni', 7), S('coreRot', 8)];
const FB_B_SLOTS = [S('uni', 2), S('pull2', 3), S('push2', 1), S('hinge', 5), S('coreFlex', 4), S('back', 6), S('calf', 8), S('coreSide', 7)];
const withSlot4 = (slots, pattern) => slots.map((s, i) => (i === 3 ? S(pattern, s.prio) : s));

const TEMPLATE_DEFS = {
  FB_A: { name: 'Full Body A', focus: 'Tutto il corpo', kind: 'straight', zone: 'full', slots: FB_A_SLOTS },
  FB_B: { name: 'Full Body B', focus: 'Tutto il corpo', kind: 'straight', zone: 'full', slots: FB_B_SLOTS },
  UP_A: { name: 'Parte superiore – Spinta', focus: 'Petto, spalle e braccia', kind: 'straight', zone: 'upper',
    slots: [S('push', 1), S('pull', 2), S('pushV', 3), S('back', 6), S('triceps', 4), S('biceps', 5), S('coreStatic', 7), S('coreRot', 8)] },
  UP_B: { name: 'Parte superiore – Trazione e braccia', focus: 'Schiena e braccia', kind: 'straight', zone: 'upper',
    slots: [S('pull', 1), S('push2', 2), S('biceps', 3), S('triceps', 4), S('pull2', 5), S('back', 7), S('coreSide', 8), S('coreFlex', 6)] },
  LO_A: { name: 'Gambe e glutei A', focus: 'Gambe e glutei', kind: 'straight', zone: 'lower',
    slots: [S('squat', 1), S('hinge', 2), S('uni', 3), S('calf', 5), S('coreStatic', 4), S('iso', 6), S('coreFlex', 7), S('lateral', 8)] },
  LO_B: { name: 'Gambe e glutei B', focus: 'Gambe e glutei', kind: 'straight', zone: 'lower',
    slots: [S('uni', 1), S('hinge', 2), S('lateral', 4), S('squat', 3), S('calf', 6), S('coreSide', 5), S('iso', 8), S('coreStab', 7)] },
  CORE_A: { name: 'Addome e core A', focus: 'Addome e core', kind: 'straight', zone: 'core',
    slots: [S('coreStatic', 1), S('coreFlex', 2), S('coreRot', 3), S('coreSide', 4), S('coreStab', 6), S('back', 5), S('hinge', 7), S('cardioB', 8)] },
  CORE_B: { name: 'Addome e core B', focus: 'Addome e core', kind: 'straight', zone: 'core',
    slots: [S('coreStab', 5), S('coreRot', 1), S('coreFlex', 2), S('coreStatic', 3), S('coreSide', 4), S('cardioB', 6), S('back', 7), S('hinge', 8)] },
  CIRC_A: { name: 'Circuito Total Body A', focus: 'Total body + cardio', kind: 'circuit', zone: 'full', slots: withSlot4(FB_A_SLOTS, 'cardioA') },
  CIRC_B: { name: 'Circuito Total Body B', focus: 'Total body + cardio', kind: 'circuit', zone: 'full', slots: withSlot4(FB_B_SLOTS, 'cardioC') },
  HIIT: { name: 'HIIT brucia-grassi', focus: 'Cardio ad alta intensità', kind: 'hiit', zone: 'full',
    stations: ['cardioA', 'cardioD', 'cardioB', 'push', 'cardioC', 'coreRot'] },
  MOB_A: { name: 'Mobilità totale', focus: 'Mobilità e allungamento', kind: 'flow', zone: 'mob',
    flow: [['cat-cow', 45], ['child-pose', 40], ['cobra', 30], ['down-dog', 30], ['worlds-greatest', 4], ['hip-flexor-stretch', 30],
      ['hamstring-stretch', 30], ['figure-4', 30], ['deep-squat-hold', 30], ['arm-circles', 30]] },
  MOB_B: { name: 'Mobilità e core dolce', focus: 'Mobilità e core leggero', kind: 'flow', zone: 'mob',
    flow: [['cat-cow', 45], ['bird-dog', 10], ['dead-bug', 10], ['glute-bridge', 12], ['down-dog', 30], ['cobra', 30],
      ['calf-stretch', 30], ['hip-flexor-stretch', 30], ['figure-4', 30], ['child-pose', 45]] },
};
export const TEMPLATE_NAMES = Object.fromEntries(Object.entries(TEMPLATE_DEFS).map(([k, v]) => [k, v.name]));

const ROT = {
  strength: { 2: ['FB_A', 'FB_B'], 3: ['FB_A', 'FB_B'], 4: ['UP_A', 'LO_A', 'UP_B', 'LO_B'], 5: ['UP_A', 'LO_A', 'UP_B', 'LO_B', 'CORE_A'], 6: ['UP_A', 'LO_A', 'UP_B', 'LO_B', 'CORE_A', 'MOB_A'] },
  lose: { 2: ['CIRC_A', 'CIRC_B'], 3: ['CIRC_A', 'HIIT', 'CIRC_B'], 4: ['CIRC_A', 'HIIT', 'CIRC_B', 'CORE_A'], 5: ['CIRC_A', 'HIIT', 'CIRC_B', 'CORE_A', 'HIIT'], 6: ['CIRC_A', 'HIIT', 'CIRC_B', 'CORE_A', 'HIIT', 'MOB_A'] },
  abs: { 2: ['CORE_A', 'CIRC_A'], 3: ['CORE_A', 'CIRC_A', 'CORE_B'], 4: ['CORE_A', 'CIRC_A', 'CORE_B', 'HIIT'], 5: ['CORE_A', 'CIRC_A', 'CORE_B', 'HIIT', 'FB_B'], 6: ['CORE_A', 'CIRC_A', 'CORE_B', 'HIIT', 'FB_B', 'MOB_A'] },
  arms: { 2: ['UP_A', 'UP_B'], 3: ['UP_A', 'LO_A', 'UP_B'], 4: ['UP_A', 'LO_A', 'UP_B', 'CORE_A'], 5: ['UP_A', 'LO_A', 'UP_B', 'CORE_A', 'FB_A'], 6: ['UP_A', 'LO_A', 'UP_B', 'CORE_A', 'FB_A', 'MOB_A'] },
  mobility: { 2: ['MOB_A', 'MOB_B'], 3: ['MOB_A', 'CORE_A', 'MOB_B'], 4: ['MOB_A', 'FB_A', 'MOB_B', 'CORE_A'], 5: ['MOB_A', 'FB_A', 'MOB_B', 'CORE_A', 'MOB_A'], 6: ['MOB_A', 'FB_A', 'MOB_B', 'CORE_A', 'MOB_A', 'MOB_B'] },
};

const SLOTS_N = { 20: 4, 30: 6, 45: 8 };
const MAIN_SETS = { beg: 2, int: 3, adv: 4 };
const CORE_SETS = { beg: 2, int: 3, adv: 3 };
const REST_STRENGTH = { beg: 60, int: 75, adv: 90 };
const REST_OTHER = { beg: 45, int: 60, adv: 60 };
const REST_CORE = { beg: 30, int: 40, adv: 45 };
const CIRC_ITEM_REST = 20, CIRC_ROUND_REST = 75, HIIT_ROUND_REST = 60;
const FLOW_REST = 5;

function warmupDef(zone, level) {
  if (zone === 'upper') return [['arm-circles', 30], ['cat-cow', 30], ['inchworm', 4]];
  if (zone === 'lower') return [['march-in-place', 40], ['worlds-greatest', 3], ['deep-squat-hold', 20]];
  return [level === 'beg' ? ['march-in-place', 40] : ['jumping-jack', 30], ['arm-circles', 30], ['worlds-greatest', 3]];
}
function cooldownDef(zone) {
  if (zone === 'upper') return [['child-pose', 40], ['cobra', 30], ['down-dog', 30]];
  if (zone === 'lower') return [['hip-flexor-stretch', 30], ['hamstring-stretch', 30], ['figure-4', 30]];
  return [['child-pose', 40], ['hip-flexor-stretch', 30], ['hamstring-stretch', 30]];
}
const fixedItem = (exId, target, block, restSec) => ({ exId, pattern: null, block, baseSets: 1, restSec, fixedTarget: target, progress: false });

/** Pure time estimate (sec) of a template at generation time (initial targets, week 1). */
function templateEstSec(t, level) {
  const work = (exId, target, unitOverride) => {
    const ex = exInfo(exId);
    const unit = unitOverride || ex.unit;
    let w = unit === 'sec' ? target : target * (ex.repSec || 3);
    if (ex.perSide && !unitOverride) w = w * 2 + 5;
    return w;
  };
  const tgt = (it) => it.fixedTarget || initTarget(exInfo(it.exId), level);
  let sec = 0;
  for (const it of [...t.warmup, ...t.cooldown]) sec += work(it.exId, tgt(it)) + (it.restSec || 0);
  if (t.kind === 'hiit') {
    const [w, r, n] = HIIT_TABLE[HIIT_INIT[level] ?? 0];
    const rounds = n + (t.extraRounds || 0);
    sec += rounds * t.main.length * (w + r) + (rounds - 1) * (t.roundRestSec || 0);
  } else if (t.kind === 'circuit' || t.kind === 'flow') {
    const rounds = t.rounds || 1;
    sec += rounds * t.main.reduce((a, it) => a + work(it.exId, tgt(it)) + (it.restSec || 0), 0) + (rounds - 1) * (t.roundRestSec || 0);
  } else {
    sec += t.main.reduce((a, it) => a + it.baseSets * (work(it.exId, tgt(it)) + (it.restSec || 0)), 0);
  }
  return sec;
}

const FIT_HI = 1.25, FIT_LO = 0.75, MIN_SLOTS = 3, MAX_EXTRA_SETS = 2, MIN_STATIONS = 4;

function buildTemplate(id, { goal, level, sessionMinutes, equipment }) {
  const def = TEMPLATE_DEFS[id];
  const mins = SLOTS_N[sessionMinutes] ? sessionMinutes : 30;
  const budget = mins * 60;
  const t = { id, name: def.name, focus: def.focus, kind: def.kind, warmup: [], main: [], cooldown: [] };
  if (def.kind === 'flow') {
    t.main = def.flow.filter(([ex]) => avail(ex, equipment)).map(([ex, tgt]) => fixedItem(ex, tgt, 'main', FLOW_REST));
    t.rounds = 1;
    t.roundRestSec = 15;
    // a flow round is ~8 min: repeat it to fill the chosen duration
    while (t.rounds < 6 && templateEstSec({ ...t, rounds: t.rounds + 1 }, level) <= budget * 1.05) t.rounds++;
    return t;
  }
  const short = mins === 20;
  t.warmup = warmupDef(def.zone, level).filter(([ex]) => avail(ex, equipment)).slice(0, short ? 2 : 3).map(([ex, tgt]) => fixedItem(ex, tgt, 'warmup', 5));
  t.cooldown = cooldownDef(def.zone).filter(([ex]) => avail(ex, equipment)).slice(0, short ? 2 : 3).map(([ex, tgt]) => fixedItem(ex, tgt, 'cooldown', 0));
  const used = new Set();
  if (def.kind === 'hiit') {
    for (const pattern of def.stations) {
      const exId = pick(pattern, level, equipment, used);
      if (!exId) continue;
      used.add(exId);
      t.main.push({ exId, pattern, block: 'main', baseSets: 1, restSec: 0, unit: 'sec', progress: false });
    }
    t.roundRestSec = HIIT_ROUND_REST;
    t.extraRounds = 0;
    // fit to the chosen duration: fewer stations when short, extra rounds when long
    while (t.main.length > MIN_STATIONS && templateEstSec(t, level) > budget * FIT_HI) t.main.pop();
    while (t.extraRounds < 2 && templateEstSec(t, level) < budget * FIT_LO) t.extraRounds++;
    return t;
  }
  const n = SLOTS_N[mins];
  const restMain = goal === 'strength' ? REST_STRENGTH[level] : REST_OTHER[level];
  const all = [];
  for (const slot of def.slots) {
    const exId = pick(slot.pattern, level, equipment, used);
    if (!exId) continue;
    used.add(exId);
    const isCore = CORE_PATTERNS.has(slot.pattern);
    all.push({ prio: slot.prio, item: { exId, pattern: slot.pattern, block: isCore ? 'core' : 'main',
      baseSets: (isCore ? CORE_SETS : MAIN_SETS)[level] ?? 2,
      restSec: def.kind === 'circuit' ? CIRC_ITEM_REST : (isCore ? REST_CORE[level] : restMain) } });
  }
  const byPrio = [...all].sort((a, b) => a.prio - b.prio);
  let keepN = Math.min(n, all.length);
  const apply = (extra) => {
    const keep = new Set(byPrio.slice(0, keepN));
    t.main = all.filter((x) => keep.has(x)).map((x) => ({ ...x.item, baseSets: Math.max(2, x.item.baseSets + (def.kind === 'circuit' ? 0 : extra)) }));
    if (def.kind === 'circuit') t.rounds = (MAIN_SETS[level] ?? 2) + extra;
  };
  // fit to the chosen duration (spec volume × duration can drift far from the budget at the level extremes)
  let extra = 0;
  apply(extra);
  while (keepN > MIN_SLOTS && templateEstSec(t, level) > budget * FIT_HI) { keepN--; apply(extra); }
  while (extra > -2 && (MAIN_SETS[level] ?? 2) + extra > 2 && templateEstSec(t, level) > budget * FIT_HI) { extra--; apply(extra); }
  while (extra < MAX_EXTRA_SETS && templateEstSec(t, level) < budget * FIT_LO) { extra++; apply(extra); }
  if (extra > 0 && templateEstSec(t, level) > budget * FIT_HI * 1.05) { extra--; apply(extra); }
  if (def.kind === 'circuit') t.roundRestSec = CIRC_ROUND_REST;
  return t;
}

/** → Plan (pure, deterministic) */
export function generatePlan({ goal = 'strength', level = 'beg', daysPerWeek = 3, weekdays, sessionMinutes = 30, equipment, startDate } = {}) {
  goal = ROT[goal] ? goal : 'strength';
  level = LVL[level] != null ? level : 'beg';
  daysPerWeek = Math.min(6, Math.max(2, Number(daysPerWeek) || 3));
  sessionMinutes = SLOTS_N[sessionMinutes] ? Number(sessionMinutes) : 30;
  const eq = equipment || { chair: true, wall: true, towel: true, door: true, table: true, backpack: true, bar: false };
  let wds = Array.isArray(weekdays) ? [...new Set(weekdays.map(Number))].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b) : [];
  if (wds.length !== daysPerWeek) wds = [...DEFAULT_WEEKDAYS[daysPerWeek]];
  const start = startDate && ISO_RE.test(startDate) ? startDate : todayISO();
  const rotation = [...ROT[goal][daysPerWeek]];
  const templates = {};
  for (const id of new Set(rotation)) templates[id] = buildTemplate(id, { goal, level, sessionMinutes, equipment: eq });
  return {
    id: `plan-${start}-${goal}-${level}-${daysPerWeek}`, createdAt: start, startDate: start,
    goal, level, daysPerWeek, weekdays: wds, sessionMinutes, rotation, cursor: 0, templates,
  };
}

/** store.set('plan'), ensures progress entries exist (initialised at the plan level). */
export function savePlan(plan) {
  if (!plan) return plan;
  store.set('plan', plan);
  store.update('progress', (d) => {
    const P = d || { ex: {}, hiitLevel: null, fatigue: 0, deloadNext: false, deloadRemaining: 0, sessionsSinceDeload: 0, lastWorkoutDate: null, inactivityAppliedFor: null };
    for (const t of Object.values(plan.templates || {})) {
      if (t.kind === 'hiit' || t.kind === 'flow') continue;
      for (const it of t.main || []) if (!it.fixedTarget) ensureState(P, it.exId, plan.level);
    }
    if (P.hiitLevel == null && Object.values(plan.templates || {}).some((t) => t.kind === 'hiit')) P.hiitLevel = HIIT_INIT[plan.level] ?? 0;
    return P;
  });
  return plan;
}

// ---------- session building ----------

function sessionItem(item, ctx, unitOverride) {
  const ex = exInfo(item.exId);
  const { sets, target } = resolveItem(item, ctx);
  return {
    exId: item.exId, name: ex.name, sets, target, unit: unitOverride || ex.unit, perSide: unitOverride ? false : !!ex.perSide,
    restSec: item.restSec ?? 0, progress: item.progress !== false && !item.fixedTarget, block: item.block || 'main',
  };
}

function hiitParams(level, deload, extraRounds = 0) {
  const P = store.get('progress');
  const lvl = Math.min(5, Math.max(0, P?.hiitLevel ?? HIIT_INIT[level] ?? 0));
  let [work, rest, rounds] = HIIT_TABLE[lvl];
  rounds += extraRounds || 0;
  if (deload) rounds = Math.max(2, rounds - 1);
  return { work, rest, rounds, level: lvl };
}

/** Template + context → Session (without id/date). */
function buildSession(t, ctx) {
  const blocks = [];
  if (t.warmup?.length) {
    blocks.push({ type: 'warmup', title: 'Riscaldamento', mode: 'straight', rounds: 1, roundRestSec: 0, items: t.warmup.map((i) => sessionItem(i, ctx)) });
  }
  if (t.kind === 'hiit') {
    const hp = hiitParams(ctx.level, ctx.deload, t.extraRounds);
    blocks.push({ type: 'main', title: 'HIIT', mode: 'circuit', rounds: hp.rounds, roundRestSec: t.roundRestSec ?? HIIT_ROUND_REST,
      items: t.main.map((i) => ({ exId: i.exId, name: exInfo(i.exId).name, sets: hp.rounds, target: hp.work, unit: 'sec', perSide: false,
        restSec: hp.rest, progress: false, block: 'main' })) });
  } else if (t.kind === 'circuit') {
    let rounds = (t.rounds || 2) + (ctx.level === 'beg' && ctx.weekIndex >= 3 ? 1 : 0);
    if (ctx.deload) rounds = Math.max(1, rounds - 1);
    blocks.push({ type: 'main', title: 'Circuito', mode: 'circuit', rounds, roundRestSec: t.roundRestSec ?? CIRC_ROUND_REST,
      items: t.main.map((i) => ({ ...sessionItem(i, ctx), sets: rounds })) });
  } else if (t.kind === 'flow') {
    const rounds = t.rounds || 1;
    blocks.push({ type: 'main', title: 'Flow di mobilità', mode: rounds > 1 ? 'circuit' : 'straight', rounds, roundRestSec: t.roundRestSec ?? 15,
      items: t.main.map((i) => ({ ...sessionItem(i, ctx), sets: rounds })) });
  } else {
    const items = t.main.map((i) => sessionItem(i, ctx));
    const allCore = items.length && items.every((i) => i.block === 'core');
    blocks.push({ type: allCore ? 'core' : 'main', title: allCore ? 'Core' : 'Allenamento', mode: 'straight', rounds: 1, roundRestSec: 0, items });
  }
  if (t.cooldown?.length) {
    blocks.push({ type: 'cooldown', title: 'Defaticamento', mode: 'straight', rounds: 1, roundRestSec: 0, items: t.cooldown.map((i) => sessionItem(i, ctx)) });
  }
  return blocks;
}

function finalize(base, blocks) {
  const s = { ...base, blocks };
  s.estMin = estimateMinutes(s);
  return s;
}

function weekIndexOf(plan, iso) {
  if (!plan?.startDate) return 1;
  return Math.floor(Math.max(0, diffDays(plan.startDate, iso)) / 7) + 1;
}

function workouts() { return store.get('workouts') || []; }
function planLogOn(iso) { return workouts().find((w) => w.date === iso && w.kind === 'plan') || null; }
function isTrainingDay(plan, iso) {
  return !!plan && Array.isArray(plan.weekdays) && plan.weekdays.includes(weekdayIdx(iso)) && (!plan.startDate || iso >= plan.startDate);
}

/** Upcoming not-done training days from today: [{date, templateId}] (sequential rotation). */
function scheduleAhead(plan, n, untilIso = null) {
  const out = [];
  const len = plan?.rotation?.length || 0;
  if (!len || !plan.weekdays?.length) return out;
  const today = todayISO();
  let k = 0;
  for (let i = 0; i < 400 && out.length < n; i++) {
    const d = addDays(today, i);
    if (untilIso && d > untilIso) break;
    if (!isTrainingDay(plan, d)) continue;
    if (i === 0 && planLogOn(d)) continue;
    out.push({ date: d, templateId: plan.rotation[((plan.cursor || 0) + k) % len] });
    k++;
  }
  return out;
}

/** Template id for a date: logged → that template; today/future training day → scheduled; otherwise the next session. */
function templateForDate(plan, iso) {
  if (!plan?.rotation?.length) return null;
  const log = planLogOn(iso);
  if (log?.templateId && plan.templates?.[log.templateId]) return log.templateId;
  const today = todayISO();
  if (iso >= today && isTrainingDay(plan, iso)) {
    const hit = scheduleAhead(plan, 400, iso).find((x) => x.date === iso);
    if (hit) return hit.templateId;
  }
  return plan.rotation[(plan.cursor || 0) % plan.rotation.length];
}

function planSession(plan, iso, { deload } = {}) {
  const tid = templateForDate(plan, iso);
  const t = tid && plan.templates?.[tid];
  if (!t) return null;
  const ctx = { deload: deload ?? isDeloadSession(), weekIndex: weekIndexOf(plan, iso), level: plan.level };
  return finalize({ sid: `d-${iso}`, date: iso, name: t.name, focus: t.focus, templateId: tid, kind: t.kind, deload: !!ctx.deload }, buildSession(t, ctx));
}

// ---------- quick sessions ----------
const QUICK_DEFS = {
  'addome-10': { name: 'Addome in 10 minuti', focus: 'Addome e core', kind: 'circuit', rounds: 2, rest: 20, roundRest: 45,
    slots: ['coreStatic', 'coreFlex', 'coreRot', 'coreSide', 'coreStab'] },
  'stretch-8': { name: 'Stretching 8 minuti', focus: 'Allungamento totale', kind: 'flow',
    flow: [['cat-cow', 45], ['child-pose', 45], ['down-dog', 40], ['hip-flexor-stretch', 30], ['hamstring-stretch', 30], ['figure-4', 30],
      ['calf-stretch', 30], ['cobra', 30], ['deep-squat-hold', 30]] },
  'hiit-12': { name: 'HIIT 12 minuti', focus: 'Cardio brucia-grassi', kind: 'hiit', stations: ['cardioA', 'cardioD', 'cardioB', 'cardioC'] },
  'risveglio-7': { name: 'Risveglio muscolare', focus: 'Mobilità del mattino', kind: 'flow',
    flow: [['march-in-place', 40], ['arm-circles', 30], ['cat-cow', 40], ['jumping-jack', 30], ['worlds-greatest', 3], ['inchworm', 4],
      ['deep-squat-hold', 30], ['glute-bridge', 12], ['down-dog', 30], ['cobra', 30], ['squat', 10]] },
  'braccia-10': { name: 'Braccia in 10 minuti', focus: 'Braccia e spalle', kind: 'circuit', rounds: 2, rest: 20, roundRest: 45,
    slots: ['push', 'triceps', 'biceps', 'pushV', 'pull2'] },
  'glutei-10': { name: 'Glutei in 10 minuti', focus: 'Glutei e gambe', kind: 'circuit', rounds: 2, rest: 20, roundRest: 45,
    slots: ['hinge', 'squat', 'uni', 'lateral', 'iso'] },
};

function quickTemplate(id, level, equipment) {
  const def = QUICK_DEFS[id];
  if (!def) return null;
  const t = { id, name: def.name, focus: def.focus, kind: def.kind, warmup: [], main: [], cooldown: [] };
  if (def.kind === 'flow') {
    t.main = def.flow.filter(([ex]) => avail(ex, equipment)).map(([ex, tgt]) => fixedItem(ex, tgt, 'main', FLOW_REST));
    t.rounds = 1;
  } else if (def.kind === 'hiit') {
    const used = new Set();
    for (const p of def.stations) { const ex = pick(p, level, equipment, used); if (ex) { used.add(ex); t.main.push({ exId: ex, pattern: p, block: 'main', baseSets: 1, restSec: 0, unit: 'sec', progress: false }); } }
    t.roundRestSec = 20;
  } else {
    const used = new Set();
    for (const p of def.slots) {
      const ex = pick(p, level, equipment, used);
      if (!ex) continue;
      used.add(ex);
      t.main.push({ exId: ex, pattern: p, block: CORE_PATTERNS.has(p) ? 'core' : 'main', baseSets: def.rounds, restSec: def.rest });
    }
    t.rounds = def.rounds; t.roundRestSec = def.roundRest;
  }
  return t;
}

function quickSession(id) {
  const profile = store.get('profile') || {};
  const level = profile.level || 'beg';
  const t = quickTemplate(id, level, profile.equipment || {});
  if (!t) return null;
  const ctx = { deload: false, weekIndex: 1, level };
  // quick circuits keep a fixed round count (rounds = def.rounds)
  const blocks = buildSession(t, ctx);
  if (t.kind === 'circuit') for (const b of blocks) if (b.type === 'main') { b.rounds = t.rounds; b.items.forEach((i) => { i.sets = t.rounds; }); }
  if (t.kind === 'hiit') {
    for (const b of blocks) if (b.type === 'main') { b.rounds = 3; b.items.forEach((i) => { i.sets = 3; }); }
  }
  return finalize({ sid: `q-${id}`, date: todayISO(), name: t.name, focus: t.focus, templateId: id, kind: t.kind, deload: false }, blocks);
}

function singleSession(exId) {
  const ex = exInfo(exId);
  if (!EX[exId] && Object.keys(EX).length) return null;
  const profile = store.get('profile') || {};
  const level = profile.level || 'beg';
  const isCore = ex.cat === 'core';
  const item = { exId, pattern: null, block: isCore ? 'core' : 'main', baseSets: 3, restSec: isCore ? REST_CORE[level] : REST_OTHER[level] };
  const ctx = { deload: false, weekIndex: 1, level };
  const blocks = [{ type: isCore ? 'core' : 'main', title: 'Esercizio', mode: 'straight', rounds: 1, roundRestSec: 0, items: [sessionItem(item, ctx)] }];
  return finalize({ sid: `x-${exId}`, date: todayISO(), name: ex.name, focus: 'Esercizio singolo', templateId: null, kind: 'straight', deload: false }, blocks);
}

// ---------- public API ----------

/** → Session|null (targets resolved NOW from progress, with deload/inactivity applied) */
export function getSession(sid) {
  if (typeof sid !== 'string' || sid.length < 3) return null;
  try { applyInactivity(todayISO()); } catch (e) { /* tolerate */ }
  const kind = sid.slice(0, 2);
  const rest = sid.slice(2);
  if (kind === 'd-') {
    const plan = store.get('plan');
    if (!plan || !ISO_RE.test(rest)) return null;
    const log = planLogOn(rest);
    return planSession(plan, rest, log ? { deload: !!log.deload } : {});
  }
  if (kind === 'q-') return quickSession(rest);
  if (kind === 'x-') return rest ? singleSession(rest) : null;
  return null;
}

/** → { status:'done'|'planned'|'missed'|'rest'|'none', templateId?, name?, estMin?, logs:WorkoutLog[] } */
export function dayInfo(iso) {
  const logs = workouts().filter((w) => w.date === iso);
  const plan = store.get('plan');
  const doneAny = logs.some((l) => l.kind === 'plan' || l.kind === 'quick' || l.kind === 'single');
  if (!plan) return { status: doneAny ? 'done' : 'none', logs };
  const planLog = logs.find((l) => l.kind === 'plan');
  if (planLog) {
    const t = plan.templates?.[planLog.templateId];
    return { status: 'done', templateId: planLog.templateId, name: planLog.name || t?.name, estMin: Math.round((planLog.durationSec || 0) / 60), logs };
  }
  const today = todayISO();
  if (isTrainingDay(plan, iso)) {
    if (iso < today) return { status: 'missed', logs };
    const tid = templateForDate(plan, iso);
    const s = planSession(plan, iso);
    return { status: 'planned', templateId: tid, name: s?.name || plan.templates?.[tid]?.name, estMin: s?.estMin, logs };
  }
  return { status: doneAny ? 'done' : 'rest', logs };
}

/** → [{date, templateId, name, estMin}] next n scheduled sessions from today */
export function upcoming(n = 7) {
  const plan = store.get('plan');
  if (!plan) return [];
  const est = {};
  return scheduleAhead(plan, n).map(({ date, templateId }) => {
    const t = plan.templates?.[templateId];
    if (est[templateId] == null) est[templateId] = planSession(plan, date)?.estMin ?? null;
    return { date, templateId, name: t?.name || templateId, estMin: est[templateId] };
  });
}

/** → Session|null if today is a training day not yet done */
export function todaySession() {
  const plan = store.get('plan');
  const today = todayISO();
  if (!plan || !isTrainingDay(plan, today) || planLogOn(today)) return null;
  return getSession(`d-${today}`);
}

/** → [{id,name,estMin,focus}] */
export function quickSessions() {
  return Object.keys(QUICK_DEFS).map((id) => {
    let estMin = null;
    try { estMin = quickSession(id)?.estMin ?? null; } catch { /* stub data */ }
    return { id, name: QUICK_DEFS[id].name, estMin, focus: QUICK_DEFS[id].focus };
  });
}

/** Σ sets×(work+rest) (+ round rests), in whole minutes; work = unit sec ? target : target×repSec (×2 if perSide). */
export function estimateMinutes(session) {
  if (!session?.blocks) return 0;
  let sec = 0;
  for (const b of session.blocks) {
    for (const it of b.items || []) {
      const ex = exInfo(it.exId);
      const unit = it.unit || ex.unit;
      let work = unit === 'sec' ? it.target : it.target * (ex.repSec || 3);
      if (it.perSide) work = work * 2 + 5;
      sec += (it.sets || 1) * ((work || 0) + (it.restSec || 0));
    }
    if (b.mode === 'circuit' && b.rounds > 1) sec += (b.rounds - 1) * (b.roundRestSec || 0);
  }
  return Math.max(1, Math.round(sec / 60));
}

/** → string (VCALENDAR with weekly RRULE BYDAY + VALARM) */
export function exportICS(plan, reminderTime = '18:30') {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Exercize All//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (plan?.weekdays?.length) {
    const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    const [hh, mm] = String(reminderTime || '18:30').split(':').map((x) => Number(x) || 0);
    let start = plan.startDate && ISO_RE.test(plan.startDate) ? plan.startDate : todayISO();
    for (let i = 0; i < 7 && !plan.weekdays.includes(weekdayIdx(start)); i++) start = addDays(start, 1);
    const d = start.replace(/-/g, '');
    const t = `${pad2(hh)}${pad2(mm)}00`;
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;
    const esc = (s) => String(s).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
    const names = [...new Set((plan.rotation || []).map((id) => plan.templates?.[id]?.name || id))].join(', ');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${plan.id || 'plan'}@exercize-all`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${d}T${t}`,
      `DURATION:PT${plan.sessionMinutes || 30}M`,
      `RRULE:FREQ=WEEKLY;BYDAY=${[...plan.weekdays].sort().map((w) => BYDAY[w]).join(',')}`,
      `SUMMARY:${esc('Allenamento · Exercize All')}`,
      `DESCRIPTION:${esc(`${GOALS[plan.goal] || ''} — ${names}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc('È ora di allenarti')}`, 'TRIGGER:-PT10M', 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
