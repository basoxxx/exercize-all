// unit.mjs (P5): pure Node tests for data, engines and store. Run: node tests/unit.mjs
// Each test is isolated: a failure is reported and the run continues; exit code 1 if any failed.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = async (rel) => {
  try { return await import(path.join(ROOT, rel)); } catch (e) { return { __error: e }; }
};

let passed = 0; let failed = 0; let skipped = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  ok    ${name}`); } catch (e) {
    failed++; failures.push(name);
    console.log(`  FAIL  ${name}\n          ${String(e && e.message || e).split('\n').slice(0, 3).join('\n          ')}`);
  }
}
const group = (t) => console.log(`\n${t}`);
const mod = (m, name) => { if (m.__error) throw new Error(`module failed to import: ${m.__error.message}`); if (!(name in m)) throw new Error(`missing export "${name}"`); return m[name]; };

// ---------------------------------------------------------------- date helpers (local)
const pad = (n) => String(n).padStart(2, '0');
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const weekdayIdx = (iso) => (parseISO(iso).getDay() + 6) % 7;
const mondayOf = (iso) => addDays(iso, -weekdayIdx(iso));
const TODAY = toISO(new Date());

// ---------------------------------------------------------------- modules
const store = await load('js/core/store.js');
const exm = await load('js/data/exercises.js');
const poses = await load('js/data/poses.js');
const fig = await load('js/figure/figure.js');
const programs = await load('js/engine/programs.js');
const prog = await load('js/engine/progression.js');
const stats = await load('js/engine/stats.js');
const runs = await load('js/data/runs.js');
const kegel = await load('js/data/kegel.js');
const chall = await load('js/data/challenges.js');

const EXPECTED_IDS = [
  // core
  'plank-knee', 'plank', 'hollow-hold', 'side-plank', 'dead-bug', 'bicycle-crunch', 'russian-twist', 'bird-dog', 'crunch', 'reverse-crunch', 'leg-raise', 'v-up',
  // push
  'wall-pushup', 'incline-pushup', 'knee-pushup', 'pushup', 'wide-pushup', 'diamond-pushup', 'decline-pushup', 'pike-pushup', 'chair-dip',
  // pull
  'superman', 'prone-y-raise', 'reverse-snow-angel', 'towel-row', 'table-row', 'backpack-row', 'backpack-curl', 'dead-hang', 'negative-pullup', 'pullup',
  // legs
  'chair-squat', 'squat', 'jump-squat', 'split-squat', 'reverse-lunge', 'bulgarian-split-squat', 'side-lunge', 'wall-sit', 'glute-bridge', 'single-leg-bridge', 'single-leg-rdl', 'calf-raise',
  // cardio
  'march-in-place', 'jumping-jack', 'high-knees', 'butt-kicks', 'mountain-climber', 'skater-jump', 'half-burpee', 'burpee',
  // mobility
  'arm-circles', 'inchworm', 'cat-cow', 'child-pose', 'cobra', 'down-dog', 'worlds-greatest', 'hip-flexor-stretch', 'hamstring-stretch', 'figure-4', 'calf-stretch', 'deep-squat-hold',
  // kegel
  'kegel-long', 'kegel-quick', 'kegel-elevator', 'kegel-reverse', 'kegel-bridge',
];

// ================================================================ EXERCISES
group('Exercises');
await test('ids are unique and match SPEC §3.2 exactly (63 + 5 kegel)', () => {
  const EXERCISES = mod(exm, 'EXERCISES');
  const ids = EXERCISES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids');
  assert.equal(EXPECTED_IDS.length, 68);
  const missing = EXPECTED_IDS.filter((i) => !ids.includes(i));
  const extra = ids.filter((i) => !EXPECTED_IDS.includes(i));
  assert.deepEqual({ missing, extra }, { missing: [], extra: [] });
});
await test('next/prev targets exist, prev is the inverse of next, no cycles', () => {
  const EX = mod(exm, 'EX');
  for (const ex of Object.values(EX)) {
    if (ex.next) { assert.ok(EX[ex.next], `${ex.id}.next -> ${ex.next} missing`); assert.equal(EX[ex.next].prev, ex.id, `${ex.next}.prev should be ${ex.id}`); }
    if (ex.prev) assert.ok(EX[ex.prev], `${ex.id}.prev -> ${ex.prev} missing`);
    for (const dir of ['next', 'prev']) {
      const seen = new Set([ex.id]); let cur = ex[dir];
      while (cur) { assert.ok(!seen.has(cur), `cycle via ${dir} from ${ex.id}`); seen.add(cur); cur = EX[cur]?.[dir]; }
    }
  }
});
await test('range, step, unit, and content fields', () => {
  for (const ex of mod(exm, 'EXERCISES')) {
    assert.ok(Array.isArray(ex.range) && ex.range[0] < ex.range[1], `${ex.id} range`);
    assert.ok(['reps', 'sec'].includes(ex.unit), `${ex.id} unit`);
    assert.ok(ex.step > 0, `${ex.id} step`);
    for (const k of ['steps', 'cues', 'mistakes']) assert.ok(Array.isArray(ex[k]) && ex[k].length > 0, `${ex.id}.${k} empty`);
    assert.ok(typeof ex.yt === 'string' && ex.yt.length > 2, `${ex.id}.yt`);
    assert.ok(typeof ex.name === 'string' && ex.name.length > 1, `${ex.id}.name`);
    assert.ok(ex.met > 0, `${ex.id}.met`);
  }
});
await test('every anim exists in ANIMS', () => {
  const ANIMS = mod(poses, 'ANIMS');
  for (const ex of mod(exm, 'EXERCISES')) assert.ok(ANIMS[ex.anim || ex.id], `${ex.id}: anim "${ex.anim || ex.id}" missing`);
  for (const k of ['idle', 'walk', 'run']) assert.ok(ANIMS[k], `ANIMS.${k} missing`);
});
await test('every frame (after base merge) has all numeric pose keys', () => {
  const ANIMS = mod(poses, 'ANIMS'); const BASES = mod(poses, 'BASES');
  const keys = Object.keys(BASES.stand);
  assert.ok(keys.length >= 13);
  for (const [id, a] of Object.entries(ANIMS)) {
    assert.ok(BASES[a.base], `${id}: unknown base ${a.base}`);
    for (const f of a.frames) {
      const pose = { ...BASES[a.base], ...f.p };
      for (const k of keys) assert.ok(Number.isFinite(pose[k]), `${id}: key ${k} not numeric`);
    }
    assert.equal(a.frames[0].t, 0, `${id}: first frame t must be 0`);
  }
});

// ================================================================ FIGURE
group('Figure solver');
await test('solve() for every animation at t=0,0.5,1: finite, inside 0..200, grounded at 180', () => {
  const ANIMS = mod(poses, 'ANIMS'); const solve = mod(fig, 'solve'); const poseAt = mod(fig, 'poseAt');
  const PAD = { toeN: 3, toeF: 3, ankleN: 4, ankleF: 4, handN: 3, handF: 3, kneeN: 5, kneeF: 5, elbowN: 4, elbowF: 4, hip: 8, waist: 7, neck: 6, head: 9 };
  for (const [id, a] of Object.entries(ANIMS)) {
    for (const t of [0, 0.5, 1]) {
      const pose = poseAt(a, t);
      const j = solve(pose, a.view || 'side', a.pin);
      for (const [name, p] of Object.entries(j)) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `${id}@${t} ${name} not finite`);
        assert.ok(p.x >= 0 && p.x <= 200 && p.y >= 0 && p.y <= 200, `${id}@${t} ${name} out of box (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`);
      }
      if (a.pin?.y === undefined && !(pose.lift > 0.001)) {
        let low = -Infinity;
        for (const [n, pad] of Object.entries(PAD)) if (j[n]) low = Math.max(low, j[n].y + pad);
        assert.ok(Math.abs(low - 180) <= 0.5, `${id}@${t} lowest point ${low.toFixed(2)} != 180`);
      }
    }
  }
});

// ================================================================ PLAN GENERATOR
group('Plan generator');
function freshStore(profilePatch = {}) {
  store.resetAll();
  store.update('profile', (p) => Object.assign(p, { onboarded: true, level: 'int', goal: 'strength' }, profilePatch));
}
const GOALS = ['lose', 'abs', 'arms', 'strength', 'mobility'];
const LEVELS = ['beg', 'int', 'adv'];
await test('generatePlan: 5 goals × 3 levels × days 2–6 × {bar, no bar}', () => {
  const generatePlan = mod(programs, 'generatePlan'); const savePlan = mod(programs, 'savePlan'); const getSession = mod(programs, 'getSession');
  const estimateMinutes = mod(programs, 'estimateMinutes'); const DW = mod(programs, 'DEFAULT_WEEKDAYS');
  const EX = mod(exm, 'EX'); const isAvailable = mod(exm, 'isAvailable');
  const problems = [];
  let n = 0;
  for (const goal of GOALS) for (const level of LEVELS) for (const days of [2, 3, 4, 5, 6]) for (const bar of [false, true]) {
    const sessionMinutes = [20, 30, 45][(n++) % 3];
    const equipment = { chair: true, wall: true, towel: true, door: true, table: true, backpack: true, bar };
    const tag = `${goal}/${level}/${days}d/${bar ? 'bar' : 'nobar'}/${sessionMinutes}m`;
    freshStore({ level, goal, equipment });
    const plan = generatePlan({ goal, level, daysPerWeek: days, weekdays: DW[days], sessionMinutes, equipment, startDate: TODAY });
    // rotation length = days, except intentionally alternating templates (strength 3d: FB_A/FB_B A-B-A, B-A-B)
    const alternating = goal === 'strength' && days === 3 && plan.rotation.join() === 'FB_A,FB_B';
    if (plan.rotation.length !== days && !alternating) problems.push(`${tag}: rotation length ${plan.rotation.length}`);
    for (const tpl of Object.values(plan.templates)) {
      for (const it of [...tpl.warmup, ...tpl.main, ...tpl.cooldown]) {
        if (!EX[it.exId]) problems.push(`${tag}: unknown exId ${it.exId}`);
        else if (!isAvailable(EX[it.exId], equipment)) problems.push(`${tag}: ${it.exId} not available`);
      }
    }
    savePlan(plan);
    // first `days` training days from today
    const dates = []; let d = TODAY;
    while (dates.length < days && dates.length < 40) { if (DW[days].includes(weekdayIdx(d))) dates.push(d); d = addDays(d, 1); }
    for (const date of dates) {
      const s = getSession(`d-${date}`);
      if (!s) { problems.push(`${tag}: getSession d-${date} null`); continue; }
      const mainItems = s.blocks.filter((b) => ['main', 'core', 'finisher'].includes(b.type)).flatMap((b) => b.items);
      if (!mainItems.length) problems.push(`${tag}/${s.templateId}: no main items`);
      for (const b of s.blocks) for (const it of b.items) if (!EX[it.exId] || !isAvailable(EX[it.exId], equipment)) problems.push(`${tag}: session item ${it.exId} unavailable`);
      const est = estimateMinutes(s);
      if (!(est >= sessionMinutes * 0.6 && est <= sessionMinutes * 1.4)) problems.push(`${tag}/${s.templateId}: estimate ${Math.round(est)} min vs ${sessionMinutes}`);
    }
  }
  assert.equal(problems.length, 0, `${problems.length} problems, e.g.:\n          ${problems.slice(0, 6).join('\n          ')}`);
});

// ================================================================ PROGRESSION
group('Progression');
function setupPlan({ level = 'int', goal = 'strength', days = 3 } = {}) {
  const generatePlan = mod(programs, 'generatePlan'); const savePlan = mod(programs, 'savePlan');
  const equipment = { chair: true, wall: true, towel: true, door: true, table: true, backpack: true, bar: false };
  freshStore({ level, goal, equipment });
  const wd = [0, 2, 4].map((o) => (weekdayIdx(TODAY) + o) % 7);
  const plan = generatePlan({ goal, level, daysPerWeek: days, weekdays: wd, sessionMinutes: 30, equipment, startDate: TODAY });
  savePlan(plan);
  return plan;
}
/** Build a WorkoutLog from the resolved session; `perEx(exId)` → {ratio, fb} overrides. */
function logFor(session, { deload = false, perEx = () => ({}) } = {}) {
  const items = [];
  for (const b of session.blocks) for (const it of b.items) {
    const o = { ratio: 1, fb: 2, ...perEx(it.exId) };
    const done = Math.max(0, Math.round(it.target * o.ratio));
    items.push({ exId: it.exId, unit: it.unit, block: b.type, sets: Array.from({ length: it.sets }, () => ({ target: it.target, done })), feedback: o.fb, skipped: false });
  }
  return { id: 'k' + Math.random().toString(36).slice(2, 8), date: TODAY, startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), durationSec: 1500, activeSec: 1200, kind: 'plan', sid: session.sid, templateId: session.templateId, name: session.name, deload, kcal: 150, feedback: 2, items };
}
function nextSession() {
  store.update('plan', (p) => { p.cursor = 0; });   // keep the rotation on the template that contains pushup (FB_A)
  return mod(programs, 'getSession')(`d-${TODAY}`);
}
const pushupItem = (s) => s.blocks.flatMap((b) => b.items).find((i) => i.exId === 'pushup');
const apply = (log) => { store.update('workouts', (w) => { w.push(log); }); return mod(prog, 'applySession')(log); };
const stateOf = (id) => structuredClone(store.get('progress').ex[id]);

await test('ok + complete raises target by step up to max, then variation_up/set_added after 2 sessions at top', () => {
  setupPlan();
  const EX = mod(exm, 'EX'); const ex = EX.pushup;
  const targets = []; let promoted = null; let sessionsAtTop = 0;
  for (let i = 0; i < 14 && !promoted; i++) {
    const s = nextSession(); const it = pushupItem(s);
    assert.ok(it, 'pushup must be in the strength/int Full Body A session');
    targets.push(it.target);
    if (it.target >= ex.range[1]) sessionsAtTop++;
    const changes = apply(logFor(s));
    promoted = changes.find((c) => c.exId === 'pushup' && ['variation_up', 'set_added'].includes(c.type)) || null;
  }
  for (let i = 1; i < targets.length; i++) {
    if (targets[i - 1] < ex.range[1]) assert.equal(targets[i], Math.min(ex.range[1], targets[i - 1] + ex.step), `step increase at session ${i}: ${targets.join(',')}`);
  }
  assert.ok(promoted, `no promotion after ${targets.length} sessions: ${targets.join(',')}`);
  assert.ok(sessionsAtTop >= 2, `promotion should need 2 sessions at the top (had ${sessionsAtTop})`);
  assert.equal(promoted.type, 'variation_up', 'pushup has a next variation (diamond-pushup)');
});
await test('two failed sessions → −15% reduction', () => {
  setupPlan();
  const ex = mod(exm, 'EX').pushup; const getState = mod(prog, 'getState');
  getState('pushup');
  store.update('progress', (p) => { p.ex.pushup.target = 12; });
  const failing = { perEx: (id) => (id === 'pushup' ? { ratio: 0.5, fb: 3 } : {}) };
  apply(logFor(nextSession(), failing));
  const t1 = stateOf('pushup').target;
  assert.equal(t1, 11, 'first failure lowers by one step');
  apply(logFor(nextSession(), failing));
  const rs = (v) => Math.round(v / ex.step) * ex.step;
  const expected = Math.max(ex.range[0], rs(Math.max(ex.range[0], t1 - ex.step) * 0.85));
  assert.equal(stateOf('pushup').target, expected);
  assert.ok(stateOf('pushup').target <= 9);
});
await test('failing at min → variation_down', () => {
  setupPlan();
  const ex = mod(exm, 'EX').pushup; mod(prog, 'getState')('pushup');
  store.update('progress', (p) => { p.ex.pushup.target = ex.range[0]; });
  const failing = { perEx: (id) => (id === 'pushup' ? { ratio: 0.4, fb: 3 } : {}) };
  const c1 = apply(logFor(nextSession(), failing));
  assert.ok(!c1.some((c) => c.type === 'variation_down'), 'one failure is not enough');
  const c2 = apply(logFor(nextSession(), failing));
  const down = c2.find((c) => c.exId === 'pushup' && c.type === 'variation_down');
  assert.ok(down, `expected variation_down, got ${c2.map((c) => c.type).join(',')}`);
  assert.equal(down.toExId, 'knee-pushup');
});
await test('after 4×days sessions → deloadRemaining = days; deload session leaves targets unchanged', () => {
  const plan = setupPlan({ days: 3 });
  for (let i = 0; i < 4 * plan.daysPerWeek; i++) apply(logFor(nextSession()));
  const pr = store.get('progress');
  assert.equal(pr.deloadRemaining, plan.daysPerWeek, `deloadRemaining=${pr.deloadRemaining}`);
  assert.equal(mod(prog, 'isDeloadSession')(), true);
  // getSession(d-<date>) of an already-logged day reflects what was done (log.deload); the deload applies to the
  // next not-yet-done session, so move the loading logs to yesterday and resolve today's session fresh.
  store.update('workouts', (w) => { for (const l of w) l.date = addDays(TODAY, -1); });
  const s = nextSession();
  assert.equal(s.deload, true, 'session should be flagged deload');
  const before = Object.fromEntries(Object.entries(store.get('progress').ex).map(([k, v]) => [k, v.target]));
  apply(logFor(s, { deload: true }));
  const after = Object.fromEntries(Object.entries(store.get('progress').ex).map(([k, v]) => [k, v.target]));
  assert.deepEqual(after, before, 'targets changed during deload');
  assert.equal(store.get('progress').deloadRemaining, plan.daysPerWeek - 1);
});
await test('inactivity of 21 days → targets ×0.8', () => {
  setupPlan();
  const ex = mod(exm, 'EX').pushup; mod(prog, 'getState')('pushup');
  store.update('progress', (p) => { p.ex.pushup.target = 12; p.lastWorkoutDate = addDays(TODAY, -21); p.inactivityAppliedFor = null; });
  mod(prog, 'applyInactivity')(TODAY);
  const expected = Math.max(ex.range[0], Math.round(12 * 0.8 / ex.step) * ex.step);
  assert.equal(stateOf('pushup').target, expected);
});

// ================================================================ STORE
group('Store');
await test('export → reset → import round-trip equality', () => {
  freshStore();
  store.set('workouts', [{ id: 'a', date: TODAY, durationSec: 600, items: [] }]);
  store.set('body', { entries: [{ date: TODAY, weightKg: 70.5, waistCm: 80 }] });
  store.update('settings', (s) => { s.units = 'imperial'; s.goals.minutes = 45; });
  store.set('achievements', { unlocked: { 'first-workout': TODAY }, unseen: ['first-workout'] });
  const exp = store.exportAll();
  assert.equal(exp.app, 'exercize-all');
  assert.equal(exp.schema, store.SCHEMA_VERSION);
  const json = JSON.parse(JSON.stringify(exp));
  store.resetAll();
  assert.deepEqual(store.get('workouts'), []);
  store.importAll(json);
  assert.deepEqual(store.exportAll().data, exp.data);
});
await test('importAll rejects foreign files with an Italian message', () => {
  assert.throws(() => store.importAll({ app: 'other', schema: 1, data: {} }), /File non valido|non è/);
  assert.throws(() => store.importAll('not json'), /non valido|JSON/);
});

// ================================================================ STATS (P5)
group('Stats');
await test('kcalFor', () => {
  freshStore({ weightKg: 80 });
  assert.equal(stats.kcalFor({ met: 8, durationSec: 3600 }), 640);
  assert.equal(stats.kcalFor({ kind: 'run', distanceM: 5000, durationSec: 1800 }), 400);
  store.update('profile', (p) => { p.weightKg = null; });
  assert.equal(stats.kcalFor({ met: 4, durationSec: 1800 }), 140);
});
await test('dayActivity, dayStreak and rings', () => {
  freshStore();
  assert.equal(stats.dayStreak(), 0);
  const mk = (date, extra = {}) => ({ id: 'w' + date, date, startedAt: `${date}T18:00:00`, durationSec: 1800, kind: 'plan', kcal: 200, items: [{ exId: 'pushup', unit: 'reps', block: 'main', sets: [{ target: 10, done: 10 }, { target: 10, done: 8 }], skipped: false }], ...extra });
  store.set('workouts', [mk(addDays(TODAY, -2)), mk(addDays(TODAY, -1))]);
  assert.equal(stats.dayStreak(), 2, 'today not yet active does not break the streak');
  store.update('workouts', (w) => { w.push(mk(TODAY)); });
  assert.equal(stats.dayStreak(), 3);
  const a = stats.dayActivity(TODAY);
  assert.equal(a.minutes, 30); assert.equal(a.kcal, 200); assert.equal(a.workouts, 1); assert.equal(a.hasAny, true);
  const r = stats.todayRings();
  assert.equal(r.values.length, 3);
  assert.ok(Math.abs(r.values[0] - 1) < 1e-9, 'minutes ring = 30/30');
  assert.equal(r.values[1], 0, 'no plan → week ring 0');
  const t = stats.totals();
  assert.equal(t.workouts, 3); assert.equal(t.totalReps, 54);
  const ser = stats.weeklySeries(8);
  assert.equal(ser.length, 8);
  assert.equal(ser[7].weekStart, mondayOf(TODAY));
  assert.equal(stats.exerciseSeries('pushup').length, 3);
});
await test('weekStreak ignores the current incomplete week', () => {
  freshStore();
  store.set('plan', { daysPerWeek: 2, weekdays: [0, 3], rotation: [], templates: {}, cursor: 0 });
  const logs = [];
  const mon = mondayOf(TODAY);
  for (let w = 1; w <= 3; w++) for (const d of [0, 3]) logs.push({ id: `p${w}${d}`, date: addDays(mon, -7 * w + d), kind: 'plan', durationSec: 900, items: [] });
  store.set('workouts', logs);
  assert.equal(stats.weekStreak(), 3);
});
await test('badges: 24+ defined with Italian names; first-workout unlocks once', () => {
  assert.ok(stats.BADGES.length >= 24, `${stats.BADGES.length} badges`);
  const expectedIds = ['first-workout', 'workouts-10', 'workouts-25', 'workouts-50', 'workouts-100', 'streak-3', 'streak-7', 'streak-30', 'week-perfect', 'weeks-4', 'first-run', 'run-5k', 'run-10k', 'run-total-50', 'c25k-done', 'kegel-first', 'kegel-7', 'kegel-l3', 'plank-60', 'pushup-20', 'level-up', 'rings-closed', 'early-bird', 'body-5', 'minutes-1000'];
  for (const id of expectedIds) assert.ok(stats.BADGES.find((b) => b.id === id), `badge ${id} missing`);
  for (const b of stats.BADGES) { assert.ok(b.name && b.desc && b.icon && b.color, `badge ${b.id} incomplete`); }
  freshStore();
  assert.deepEqual(stats.checkAchievements(), []);
  store.set('workouts', [{ id: 'x', date: TODAY, startedAt: `${TODAY}T06:30:00`, durationSec: 1800, kind: 'quick', kcal: 100, items: [] }]);
  const got = stats.checkAchievements().map((b) => b.id);
  assert.ok(got.includes('first-workout') && got.includes('early-bird'), got.join(','));
  assert.deepEqual(stats.checkAchievements(), [], 'second call must not re-unlock');
  assert.ok(store.get('achievements').unseen.includes('first-workout'));
  stats.markBadgesSeen();
  assert.deepEqual(store.get('achievements').unseen, []);
});
await test('personalRecords from progress + runs', () => {
  freshStore();
  store.update('progress', (p) => { p.ex.pushup = { target: 10, extraSets: 0, maxBonus: 0, failStreak: 0, topStreak: 0, lastFeedback: null, lastDate: TODAY, bestSet: 21, bestTotal: 50 }; });
  store.set('runs', [{ id: 'r1', date: TODAY, distanceM: 5200, durationSec: 1700, splits: [330, 340, 335, 340, 345, 10], kind: 'free', gps: true, kcal: 300 }]);
  const prs = stats.personalRecords();
  const pu = prs.find((r) => r.exId === 'pushup');
  assert.ok(pu && pu.bestSet === 21 && pu.bestTotal === 50);
  assert.ok(prs.some((r) => r.exId === 'run-longest' && r.bestSet === 5200));
  stats.checkAchievements();
  assert.ok(store.get('achievements').unlocked['pushup-20'] && store.get('achievements').unlocked['run-5k']);
});

// ================================================================ RUNS
group('Runs');
await test('c25k has 27 sessions; w1d1 and w9d3 totals', () => {
  const RUNP = mod(runs, 'RUNP'); const sessionKeys = mod(runs, 'sessionKeys'); const runSummary = mod(runs, 'runSummary');
  assert.equal(sessionKeys('c25k').length, 27);
  assert.equal(Object.keys(RUNP.c25k.sessions).length, 27);
  assert.equal(runSummary(RUNP.c25k.sessions.w1d1).totalSec, 300 + 8 * 150 + 300);
  assert.equal(runSummary(RUNP.c25k.sessions.w9d3).runSec, 1800);
  for (const id of ['5to10', 'fatburn']) assert.ok(RUNP[id], `program ${id}`);
});
await test('buildRunPhases produces labelled phases', () => {
  const RUNP = mod(runs, 'RUNP'); const build = mod(runs, 'buildRunPhases');
  const ph = build(RUNP.c25k.sessions.w1d1);
  assert.ok(ph.length >= 17 && ph.every((p) => p.label && p.duration > 0));
  assert.equal(ph[0].label, 'Riscaldamento');
  assert.equal(ph[ph.length - 1].label, 'Defaticamento');
});

// ================================================================ KEGEL
group('Kegel');
await test('phases for levels 1–6 are non-empty and the last block is reverse', () => {
  const build = mod(kegel, 'buildKegelPhases');
  for (let lvl = 1; lvl <= 6; lvl++) {
    for (const sex of ['m', 'f']) {
      const ph = build('daily', lvl, sex);
      assert.ok(ph.length > 0, `L${lvl} empty`);
      const last = ph[ph.length - 1];
      assert.equal(last.data?.ex, 'kegel-reverse', `L${lvl} last block is ${last.data?.ex}`);
    }
  }
  for (const r of ['quick', 'relax', 'elevator', 'bridge']) assert.ok(build(r, 1, 'm').length > 0, r);
  assert.ok(mod(kegel, 'contractionsCount')(build('daily', 3, 'm')) > 0);
});

// ================================================================ CHALLENGES
group('Challenges');
await test('6 challenges × 30 days; only catalog exercise ids; valid targets', () => {
  const CHALLENGES = mod(chall, 'CHALLENGES'); const buildDay = mod(chall, 'buildDay'); const EX = mod(exm, 'EX');
  assert.equal(CHALLENGES.length, 6);
  assert.deepEqual(CHALLENGES.map((c) => c.id).sort(), ['abs', 'arms', 'glutes', 'plank', 'pushup', 'squat']);
  for (const c of CHALLENGES) {
    for (const T of [0, 5, 15]) {
      const run = { done: {}, tests: { 1: T, 15: T } };
      for (let n = 1; n <= 30; n++) {
        const d = buildDay(c.id, n, run);
        assert.ok(d && d.n === n, `${c.id} day ${n}`);
        for (const it of d.items) {
          assert.ok(EX[it.exId], `${c.id} d${n}: unknown exercise ${it.exId}`);
          assert.ok(['reps', 'sec'].includes(it.unit));
          if (!it.test) assert.ok(Number.isInteger(it.target) && it.target > 0, `${c.id} d${n} ${it.exId} target ${it.target}`);
          if (!it.test) assert.equal(it.unit, EX[it.exId].unit, `${c.id} d${n} ${it.exId} unit`);
        }
        if (d.type === 'rest') assert.equal(d.items.length, 0);
        else assert.ok(d.items.length > 0 && d.estSec > 0 && d.estSec < 40 * 60, `${c.id} d${n} est ${d.estSec}`);
      }
    }
  }
});
await test('rest about every 4th day, tests present, day 30 is a test', () => {
  const CHALLENGES = mod(chall, 'CHALLENGES'); const dayType = mod(chall, 'dayType');
  for (const c of CHALLENGES) {
    const types = Array.from({ length: 30 }, (_, i) => dayType(c, i + 1));
    const rests = types.filter((t) => t === 'rest').length;
    assert.ok(rests >= 6 && rests <= 8, `${c.id} rests ${rests}`);
    assert.equal(types[29], 'test', `${c.id} day 30`);
    assert.ok(types.filter((t) => t === 'test').length >= 2);
    let streak = 0;
    for (const t of types) { streak = t === 'work' ? streak + 1 : 0; assert.ok(streak <= 3, `${c.id}: more than 3 work days in a row`); }
  }
  assert.equal(dayType(mod(chall, 'CH').pushup, 1), 'test', 'push-up challenge starts with a test');
});
await test('plank progression: 20 s on day 1, ≥ 3 min near the end, monotonic', () => {
  const buildDay = mod(chall, 'buildDay');
  assert.equal(buildDay('plank', 1).items[0].target, 20);
  const holds = [];
  for (let n = 1; n <= 30; n++) { const d = buildDay('plank', n); if (d.type === 'work') holds.push(d.items[0].target); }
  for (let i = 1; i < holds.length; i++) assert.ok(holds[i] >= holds[i - 1], 'non-decreasing');
  assert.ok(holds[holds.length - 1] >= 180, `last hold ${holds[holds.length - 1]}`);
});
await test('push-up variation follows the test result; volume grows', () => {
  const buildDay = mod(chall, 'buildDay');
  const ex = (T, n) => buildDay('pushup', n, { done: {}, tests: { 1: T } }).items.map((i) => i.exId);
  assert.deepEqual(ex(0, 2), ['incline-pushup']);
  assert.ok(ex(5, 2).includes('knee-pushup') && ex(5, 2).includes('pushup'));
  assert.deepEqual(ex(15, 2), ['pushup']);
  const vol = (n) => buildDay('pushup', n, { done: {}, tests: { 1: 10 } }).items.reduce((a, i) => a + i.sets * i.target, 0);
  assert.ok(vol(29) > vol(2), 'volume increases');
  // a mid-challenge retest raises the targets of later days
  const t = (T15) => buildDay('pushup', 17, { done: {}, tests: { 1: 10, 15: T15 } }).items[0].target;
  assert.ok(t(20) > t(10));
});
await test('run state: currentDay, one day per calendar day, latestTest', () => {
  const { newRun, currentDay, dayStatus, doneCount, isComplete, latestTest } = chall;
  const run = newRun('plank', '2026-01-01');
  assert.equal(currentDay(run), 1);
  assert.equal(dayStatus(run, 1, '2026-01-01'), 'today');
  assert.equal(dayStatus(run, 2, '2026-01-01'), 'locked');
  run.done[1] = { date: '2026-01-01', logId: 'x' };
  assert.equal(dayStatus(run, 1, '2026-01-01'), 'done');
  assert.equal(dayStatus(run, 2, '2026-01-01'), 'tomorrow');
  assert.equal(dayStatus(run, 2, '2026-01-02'), 'today');
  assert.equal(doneCount(run), 1);
  for (let n = 2; n <= 30; n++) run.done[n] = { date: `d${n}` };
  assert.ok(isComplete(run));
  assert.equal(latestTest({ tests: { 1: 4, '15': 9, '15.1': 30 } }, 20), 9);
  assert.equal(latestTest({ tests: { 1: 4, 15: 9 } }, 15), 4);
  assert.equal(latestTest({ tests: {} }, 5), null);
});
await test('buildDayPhases: prep + timed plank; circuit rounds; test phases untimed', () => {
  const { buildDay, buildDayPhases, workSteps } = chall;
  const p1 = buildDayPhases(buildDay('plank', 1), { prepSec: 5 });
  assert.deepEqual(p1.map((p) => [p.type, p.duration]), [['prep', 5], ['work', 20]]);
  assert.ok(p1.every((p) => p.say && p.label));
  const abs = buildDay('abs', 1);
  const pa = buildDayPhases(abs);
  assert.equal(workSteps(pa), abs.rounds * abs.items.length);
  assert.ok(pa.some((p) => p.label === 'Fine giro'));
  assert.notEqual(pa[pa.length - 1].type, 'rest', 'no trailing rest');
  const pt = buildDayPhases(buildDay('plank', 15));
  assert.equal(pt[1].duration, null);
  assert.ok(pt[1].data.test);
  const sq = buildDayPhases(buildDay('squat', 15));
  assert.equal(sq[1].duration, 60);
});

console.log(`\n${passed} passed, ${failed} failed${skipped ? `, ${skipped} skipped` : ''}`);
if (failed) { console.log('Failed:\n  - ' + failures.join('\n  - ')); process.exit(1); }
