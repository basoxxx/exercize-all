// challenges.js: "Sfide 30 giorni" — challenge catalog + pure helpers (Node-importable, no DOM).
// A challenge is 30 days: work days, rest days (about every 4th day) and a few test days.
// Days are resolved on demand by buildDay(), because some targets depend on test results.
import { EX } from './exercises.js';

export const DAYS = 30;
export const DEFAULT_REST = [4, 8, 12, 16, 20, 24, 28];

// ---------------------------------------------------------------- small helpers
const round5 = (v) => Math.max(5, Math.round(v / 5) * 5);
const roundRep = (v) => Math.max(1, Math.round(v));
const nameOf = (exId) => EX[exId]?.name || exId;

/** Work-day index (0-based) of day n among the non-rest, non-test days of a challenge. */
export function workIndex(ch, n) {
  let k = -1;
  for (let d = 1; d <= n; d++) if (dayType(ch, d) === 'work') k++;
  return k;
}

/** 'rest' | 'test' | 'work' */
export function dayType(ch, n) {
  if (!ch) return 'work';
  if ((ch.tests || []).includes(n)) return 'test';
  if ((ch.rest || DEFAULT_REST).includes(n)) return 'rest';
  return 'work';
}

/** Scale a template item by factor f. late: {from, exId, base} swaps in a harder variation from work-day `from`. */
function scaleItem(it, f, k, growth) {
  let { exId, base } = it;
  if (it.late && k >= it.late.from) {
    ({ exId, base } = it.late);
    f = 1 + growth * (k - it.late.from); // the harder variation restarts from its own base
  }
  const unit = EX[exId]?.unit || it.unit || 'reps';
  const target = unit === 'sec' ? round5(base * f) : roundRep(base * f);
  return { exId, unit, target, perSide: !!(it.perSide ?? EX[exId]?.perSide) };
}

/** Circuit day from a rotation of templates. */
function circuit(templates, { growth = 0.045, rounds = (k) => (k < 7 ? 2 : 3), restSec = 15, roundRestSec = 45 } = {}) {
  return (k) => {
    const t = templates[k % templates.length];
    const f = 1 + growth * k;
    return { mode: 'circuit', rounds: rounds(k), restSec, roundRestSec, items: t.map((it) => scaleItem(it, f, k, growth)) };
  };
}

// ---------------------------------------------------------------- catalog
const PLANK_HOLDS = [20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 110, 120, 135, 150, 165, 180, 200, 210];

/** Push-up challenge: the variation and the volume come from the latest test (max full push-ups). */
function pushupWork(k, T) {
  const t = Math.max(0, Number(T) || 0);
  const f = 1 + 0.04 * k;
  if (t <= 2) {
    if (k < 6) return { mode: 'sets', restSec: 45, items: [{ exId: 'incline-pushup', unit: 'reps', target: roundRep((t * 2 + 8) * f), sets: 4 }] };
    if (k < 13) return { mode: 'sets', restSec: 45, items: [{ exId: 'knee-pushup', unit: 'reps', target: roundRep((t * 2 + 5) * f * 0.85), sets: 4 }] };
    return { mode: 'sets', restSec: 60, items: [
      { exId: 'pushup', unit: 'reps', target: roundRep(1 + (k - 13) / 3), sets: 2 },
      { exId: 'knee-pushup', unit: 'reps', target: roundRep((t * 2 + 5) * f * 0.8), sets: 3 },
    ] };
  }
  if (t <= 7) {
    if (k < 7) return { mode: 'sets', restSec: 60, items: [
      { exId: 'pushup', unit: 'reps', target: roundRep(t * 0.6 * f), sets: 2 },
      { exId: 'knee-pushup', unit: 'reps', target: roundRep((t + 6) * f * 0.8), sets: 3 },
    ] };
    return { mode: 'sets', restSec: 60, items: [{ exId: 'pushup', unit: 'reps', target: roundRep(t * 0.7 * f), sets: 5 }] };
  }
  const extra = k >= 7 ? [{ exId: k % 2 ? 'diamond-pushup' : 'wide-pushup', unit: 'reps', target: roundRep(t * 0.3 * f), sets: 2 }] : [];
  return { mode: 'sets', restSec: 60, items: [{ exId: 'pushup', unit: 'reps', target: roundRep(t * 0.55 * f), sets: 4 }, ...extra] };
}

export const CHALLENGES = [
  {
    id: 'plank', name: 'Plank 30 giorni', short: 'Plank', tone: 'train', icon: 'flame', art: 'plank',
    tagline: 'Da 20 secondi a oltre 3 minuti', focus: 'Core e addome',
    desc: 'Un plank al giorno, ogni giorno un po\' più lungo. Rinforza addome, schiena e spalle e migliora la postura.',
    tests: [15, 30],
    tips: ['Gomiti sotto le spalle, corpo in linea da testa a talloni.', 'Se cedi, appoggia le ginocchia e finisci il tempo.', 'Respira con calma: non trattenere il fiato.'],
    work: (k) => ({ mode: 'sets', restSec: 0, items: [{ exId: 'plank', unit: 'sec', target: PLANK_HOLDS[Math.min(k, PLANK_HOLDS.length - 1)], sets: 1 }] }),
    test: (n) => ({ items: [{ exId: 'plank', unit: 'sec', test: true }], title: n === 30 ? 'Prova finale: plank massimo' : 'Test: plank massimo' }),
  },
  {
    id: 'abs', name: 'Addominali piatti 30 giorni', short: 'Addominali', tone: 'move', icon: 'bolt', art: 'bicycle-crunch',
    tagline: 'Mini-circuito quotidiano per il core', focus: 'Addome e obliqui',
    desc: 'Ogni giorno un breve circuito di esercizi per addome e obliqui, con ripetizioni e tempi che crescono. Abbinalo a un\'alimentazione equilibrata per vedere la pancia piatta.',
    tests: [15, 30],
    tips: ['Schiena bassa a contatto col pavimento negli esercizi da supino.', 'Movimenti lenti e controllati: niente slancio.', 'Espira quando contrai l\'addome.'],
    work: circuit([
      [{ exId: 'crunch', base: 12 }, { exId: 'bicycle-crunch', base: 12 }, { exId: 'plank', base: 20 }, { exId: 'leg-raise', base: 8, late: { from: 14, exId: 'v-up', base: 6 } }],
      [{ exId: 'reverse-crunch', base: 10 }, { exId: 'russian-twist', base: 16 }, { exId: 'mountain-climber', base: 20 }, { exId: 'dead-bug', base: 10 }],
      [{ exId: 'bicycle-crunch', base: 14 }, { exId: 'hollow-hold', base: 15 }, { exId: 'crunch', base: 12 }, { exId: 'side-plank', base: 15 }],
    ]),
    test: () => ({ items: [{ exId: 'crunch', unit: 'reps', test: true, testSec: 60 }, { exId: 'plank', unit: 'sec', test: true }] }),
  },
  {
    id: 'arms', name: 'Braccia toniche 30 giorni', short: 'Braccia', tone: 'violet', icon: 'bolt', art: 'chair-dip',
    tagline: 'Piegamenti, dip e plank', focus: 'Tricipiti, spalle e bicipiti',
    desc: 'Varianti di piegamenti, dip alla sedia, curl con lo zaino e lavoro per le spalle: braccia più toniche e definite in un mese.',
    tests: [15, 30],
    tips: ['Gomiti vicini al corpo nei dip e nei piegamenti stretti.', 'Scendi lentamente: la fase di discesa tonifica di più.', 'Spalle lontane dalle orecchie.'],
    work: circuit([
      [{ exId: 'knee-pushup', base: 8, late: { from: 12, exId: 'pushup', base: 5 } }, { exId: 'chair-dip', base: 8 }, { exId: 'plank', base: 20 }, { exId: 'arm-circles', base: 30 }],
      [{ exId: 'incline-pushup', base: 10 }, { exId: 'backpack-curl', base: 10 }, { exId: 'pike-pushup', base: 5 }, { exId: 'prone-y-raise', base: 10 }],
      [{ exId: 'knee-pushup', base: 8, late: { from: 12, exId: 'diamond-pushup', base: 4 } }, { exId: 'chair-dip', base: 10 }, { exId: 'reverse-snow-angel', base: 8 }, { exId: 'plank', base: 25 }],
    ], { growth: 0.04 }),
    test: () => ({ items: [{ exId: 'knee-pushup', unit: 'reps', test: true }, { exId: 'chair-dip', unit: 'reps', test: true }] }),
  },
  {
    id: 'squat', name: 'Squat 30 giorni', short: 'Squat', tone: 'gold', icon: 'run', art: 'squat',
    tagline: 'Fino a oltre 140 squat al giorno', focus: 'Gambe e glutei',
    desc: 'Serie di squat sempre più ricche, alternate a sedia al muro, affondi e polpacci. Gambe più forti e glutei più sodi.',
    tests: [15, 30],
    tips: ['Peso sui talloni, ginocchia nella direzione delle punte.', 'Scendi come per sederti, petto alto.', 'Se senti dolore alle ginocchia, riduci la profondità.'],
    work: circuit([
      [{ exId: 'squat', base: 15 }, { exId: 'wall-sit', base: 20 }],
      [{ exId: 'squat', base: 15 }, { exId: 'side-lunge', base: 6 }],
      [{ exId: 'squat', base: 12 }, { exId: 'calf-raise', base: 15, late: { from: 9, exId: 'jump-squat', base: 6 } }],
    ], { growth: 0.045, rounds: (k) => (k < 7 ? 3 : k < 14 ? 4 : 5), restSec: 20, roundRestSec: 60 }),
    test: () => ({ items: [{ exId: 'squat', unit: 'reps', test: true, testSec: 60 }] }),
  },
  {
    id: 'pushup', name: 'Push-up 30 giorni', short: 'Push-up', tone: 'blue', icon: 'trophy', art: 'pushup',
    tagline: 'Dai piegamenti facilitati a quelli completi', focus: 'Petto, spalle e tricipiti',
    desc: 'Si parte da un test: il programma sceglie la variante giusta (inclinati, sulle ginocchia o completi) e aumenta il volume. A metà e alla fine ripeti il test per misurare i progressi.',
    tests: [1, 15, 30],
    tips: ['Corpo rigido come una tavola: niente bacino che cede.', 'Mani poco più larghe delle spalle, gomiti a 45°.', 'Nel test conta solo le ripetizioni complete e pulite.'],
    work: (k, T) => pushupWork(k, T),
    test: (n) => ({ items: [{ exId: 'pushup', unit: 'reps', test: true }], title: n === 1 ? 'Test iniziale: massimo piegamenti' : n === 30 ? 'Prova finale: massimo piegamenti' : 'Test: massimo piegamenti',
      note: 'Fai quanti più piegamenti completi riesci, senza fermarti. Se non ne riesci a fare nessuno, segna 0: partirai dai piegamenti inclinati.' }),
  },
  {
    id: 'glutes', name: 'Glutei 30 giorni', short: 'Glutei', tone: 'calm', icon: 'heart', art: 'glute-bridge',
    tagline: 'Ponte, affondi e squat', focus: 'Glutei e cosce',
    desc: 'Ponti glutei, affondi e squat in un circuito progressivo: glutei più forti e tonici, anche per proteggere la schiena.',
    tests: [15, 30],
    tips: ['Nel ponte spingi con i talloni e stringi i glutei in alto.', 'Negli affondi il ginocchio davanti resta sopra la caviglia.', 'Bacino stabile: non ruotare.'],
    work: circuit([
      [{ exId: 'glute-bridge', base: 15 }, { exId: 'squat', base: 12 }, { exId: 'reverse-lunge', base: 6 }],
      [{ exId: 'single-leg-bridge', base: 8 }, { exId: 'side-lunge', base: 6 }, { exId: 'glute-bridge', base: 15 }],
      [{ exId: 'split-squat', base: 6, late: { from: 12, exId: 'bulgarian-split-squat', base: 6 } }, { exId: 'glute-bridge', base: 18 }, { exId: 'wall-sit', base: 20 }],
    ], { growth: 0.045, restSec: 15, roundRestSec: 45 }),
    test: () => ({ items: [{ exId: 'glute-bridge', unit: 'reps', test: true, testSec: 60 }] }),
  },
];

export const CH = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));

// ---------------------------------------------------------------- runs (state per challenge)
/** Fresh run state: { id, startedAt:'YYYY-MM-DD', done:{[n]:{date, logId}}, tests:{[n]:number}, completedAt:null } */
export function newRun(id, today) {
  return { id, startedAt: today, done: {}, tests: {}, completedAt: null };
}

/** First day not yet done (DAYS+1 when complete). */
export function currentDay(run) {
  if (!run) return 1;
  for (let n = 1; n <= DAYS; n++) if (!run.done?.[n]) return n;
  return DAYS + 1;
}

export function doneCount(run) {
  return Object.keys(run?.done || {}).filter((n) => Number(n) >= 1 && Number(n) <= DAYS).length;
}

export function isComplete(run) { return currentDay(run) > DAYS; }

/** True if a day of this run was already completed on `today` (one challenge day per calendar day). */
export function doneOn(run, today) {
  return Object.values(run?.done || {}).some((d) => d && d.date === today);
}

/** 'done' | 'today' | 'tomorrow' (next day, unlocks tomorrow) | 'locked' */
export function dayStatus(run, n, today) {
  if (run?.done?.[n]) return 'done';
  const cur = currentDay(run);
  if (n === cur) return run && doneOn(run, today) ? 'tomorrow' : 'today';
  return 'locked';
}

/** Latest recorded test value from a day before `n` (or null). */
export function latestTest(run, n = DAYS + 1) {
  let best = null;
  for (const [d, v] of Object.entries(run?.tests || {})) {
    if (Number.isInteger(Number(d)) && Number(d) < n && Number.isFinite(Number(v))) {
      if (!best || Number(d) > best.day) best = { day: Number(d), value: Number(v) };
    }
  }
  return best ? best.value : null;
}

/** All test results [{day, value}] ascending by day. Multi-item tests store {[n]: number} for the first item and {[n+'.'+i]: number} for the others. */
export function testResults(run) {
  return Object.entries(run?.tests || {})
    .map(([k, v]) => ({ key: k, day: Number(String(k).split('.')[0]), idx: Number(String(k).split('.')[1] || 0), value: Number(v) }))
    .filter((r) => Number.isFinite(r.day) && Number.isFinite(r.value))
    .sort((a, b) => a.day - b.day || a.idx - b.idx);
}

// ---------------------------------------------------------------- day resolution
function estSec(day) {
  let s = 0;
  const repSec = 3;
  const itemSec = (it) => {
    if (it.test) return it.testSec || (it.unit === 'sec' ? 60 : 45);
    const one = it.unit === 'sec' ? it.target : it.target * repSec;
    return it.perSide ? one * 2 + 5 : one;
  };
  if (day.mode === 'circuit') {
    const per = day.items.reduce((a, it) => a + itemSec(it) + (day.restSec || 0), 0);
    s = per * day.rounds + (day.roundRestSec || 0) * Math.max(0, day.rounds - 1);
  } else {
    for (const it of day.items) s += (itemSec(it) + (day.restSec || 0)) * (it.sets || 1);
  }
  return Math.round(s + 10);
}

/** Resolve day n of a challenge → { n, type, title, note, mode, rounds, restSec, roundRestSec, items[], estSec }
 *  items: [{exId, unit, target, sets, perSide, test?, testSec?}] */
export function buildDay(chId, n, run = null) {
  const ch = CH[chId];
  if (!ch || !(n >= 1 && n <= DAYS)) return null;
  const type = dayType(ch, n);
  if (type === 'rest') {
    return { n, type, title: 'Giorno di riposo', note: 'Il recupero fa parte della sfida: i muscoli si rinforzano mentre riposano. Va bene una camminata o un po\' di stretching.', mode: 'sets', rounds: 1, restSec: 0, roundRestSec: 0, items: [], estSec: 0 };
  }
  if (type === 'test') {
    const t = ch.test(n);
    const prev = latestTest(run, n);
    const items = t.items.map((it) => ({ exId: it.exId, unit: it.unit, target: 0, sets: 1, perSide: false, test: true, testSec: it.testSec || null }));
    const what = items.map((it) => (it.unit === 'sec' ? `${nameOf(it.exId)}: tieni il più a lungo possibile` : `${nameOf(it.exId)}: ${it.testSec ? `quante più ripetizioni in ${it.testSec} secondi` : 'quante più ripetizioni riesci'}`)).join(' · ');
    const day = { n, type, title: t.title || (n === DAYS ? 'Prova finale' : 'Giorno di test'), note: t.note || what, mode: 'sets', rounds: 1, restSec: 90, roundRestSec: 0, items, prev };
    day.estSec = estSec(day);
    return day;
  }
  const k = workIndex(ch, n);
  const T = latestTest(run, n);
  const w = ch.work(k, T);
  const items = w.items.map((it) => ({ exId: it.exId, unit: it.unit || EX[it.exId]?.unit || 'reps', target: it.target, sets: w.mode === 'circuit' ? (w.rounds || 1) : (it.sets || 1), perSide: !!it.perSide }));
  const day = { n, type, title: `Giorno ${n}`, note: '', mode: w.mode, rounds: w.mode === 'circuit' ? (w.rounds || 1) : 1, restSec: w.restSec || 0, roundRestSec: w.roundRestSec || 0, items };
  day.estSec = estSec(day);
  return day;
}

/** Short Italian summary of a day: "Plank 45″", "3 giri · 4 esercizi", "Riposo", "Test". */
export function daySummary(day) {
  if (!day) return '';
  if (day.type === 'rest') return 'Riposo';
  if (day.type === 'test') return day.title;
  const fmt = (it) => `${it.unit === 'sec' ? `${it.target}″` : `× ${it.target}`}${it.perSide ? ' per lato' : ''}`;
  if (day.items.length === 1) {
    const it = day.items[0];
    return `${nameOf(it.exId)} ${it.sets > 1 ? `${it.sets} × ` : ''}${fmt(it).replace('× ', '')}`;
  }
  if (day.mode === 'circuit') return `${day.rounds} giri · ${day.items.length} esercizi`;
  return day.items.map((it) => `${nameOf(it.exId)} ${it.sets} × ${it.unit === 'sec' ? `${it.target}″` : it.target}`).join(' + ');
}

// ---------------------------------------------------------------- phases for the clock
const unitWord = (it) => (it.unit === 'sec' ? 'secondi' : 'ripetizioni');

/** Day → clock Phases. data: {kind:'prep'|'work'|'switch'|'rest', item, set, sets, exId, unit, target, perSide, side, test, testSec, step} */
export function buildDayPhases(day, { prepSec = 5 } = {}) {
  if (!day || !day.items?.length) return [];
  const seq = [];
  if (day.mode === 'circuit') {
    for (let r = 0; r < day.rounds; r++) {
      day.items.forEach((it, i) => {
        const lastInRound = i === day.items.length - 1;
        const lastAll = lastInRound && r === day.rounds - 1;
        seq.push({ it, i, set: r, sets: day.rounds, rest: lastAll ? 0 : lastInRound ? (day.roundRestSec || day.restSec) : day.restSec, roundEnd: lastInRound && !lastAll });
      });
    }
  } else {
    day.items.forEach((it, i) => {
      const n = Math.max(1, it.sets || 1);
      for (let s = 0; s < n; s++) {
        const lastAll = i === day.items.length - 1 && s === n - 1;
        seq.push({ it, i, set: s, sets: n, rest: lastAll ? 0 : day.restSec, roundEnd: false });
      }
    });
  }
  const phases = [];
  const first = seq[0].it;
  phases.push({ type: 'prep', label: 'Preparati', duration: Math.max(3, Number(prepSec) || 5), beepStart: 'rest',
    say: `${day.type === 'test' ? day.title : `Giorno ${day.n}`}. Preparati: ${nameOf(first.exId)}`,
    data: { kind: 'prep', item: 0, set: 0, sets: seq[0].sets, exId: first.exId, step: 0 } });
  seq.forEach((s, step) => {
    const { it } = s;
    const base = { item: s.i, set: s.set, sets: s.sets, exId: it.exId, unit: it.unit, target: it.target, perSide: !!it.perSide, test: !!it.test, testSec: it.testSec || null, step };
    const name = nameOf(it.exId);
    if (it.test) {
      if (it.unit === 'sec') {
        phases.push({ type: 'work', label: name, duration: null, say: `${name}: tieni il più a lungo possibile. Tocca stop quando ti fermi.`, data: { ...base, kind: 'work', side: null } });
      } else if (it.testSec) {
        phases.push({ type: 'work', label: name, duration: it.testSec, halfBeep: true, say: `${name}: quante più ripetizioni in ${it.testSec} secondi. Via!`, data: { ...base, kind: 'work', side: null } });
      } else {
        phases.push({ type: 'work', label: name, duration: null, say: `${name}: quante più ripetizioni riesci, senza fermarti. Via!`, data: { ...base, kind: 'work', side: null } });
      }
    } else {
      const last = s.set === s.sets - 1 && s.sets > 1;
      const say = `${last ? (day.mode === 'circuit' ? 'Ultimo giro. ' : 'Ultima serie. ') : ''}${name}, ${it.target} ${unitWord(it)}${it.perSide ? ' per lato' : ''}`;
      if (it.unit === 'sec' && it.perSide) {
        phases.push({ type: 'work', label: 'Lato sinistro', duration: it.target, halfBeep: it.target >= 30, say, data: { ...base, kind: 'work', side: 'sx' } });
        phases.push({ type: 'prep', label: 'Cambia lato', duration: 5, beepStart: 'rest', say: 'Cambia lato', data: { ...base, kind: 'switch', side: 'dx' } });
        phases.push({ type: 'work', label: 'Lato destro', duration: it.target, halfBeep: it.target >= 30, say: 'Lato destro', data: { ...base, kind: 'work', side: 'dx' } });
      } else if (it.unit === 'sec') {
        phases.push({ type: 'work', label: name, duration: it.target, halfBeep: it.target >= 30, say, data: { ...base, kind: 'work', side: null } });
      } else {
        phases.push({ type: 'work', label: name, duration: null, say, data: { ...base, kind: 'work', side: null } });
      }
    }
    const nxt = seq[step + 1];
    if (nxt && s.rest > 0) {
      phases.push({ type: 'rest', label: s.roundEnd ? 'Fine giro' : 'Riposo', duration: s.rest,
        say: `${s.roundEnd ? 'Fine giro. ' : ''}Riposo. Prossimo: ${nameOf(nxt.it.exId)}`,
        data: { ...base, kind: 'rest', roundEnd: s.roundEnd, nextItem: nxt.i, nextSet: nxt.set, nextSets: nxt.sets, nextExId: nxt.it.exId } });
    } else if (nxt) {
      phases.push({ type: 'prep', label: 'Prossimo', duration: 3, beepStart: 'rest', say: nameOf(nxt.it.exId),
        data: { ...base, kind: 'rest', roundEnd: false, nextItem: nxt.i, nextSet: nxt.set, nextSets: nxt.sets, nextExId: nxt.it.exId } });
    }
  });
  return phases;
}

/** Number of work steps (for the progress segments). */
export function workSteps(phases) {
  return new Set(phases.filter((p) => p.data?.kind === 'work').map((p) => p.data.step)).size;
}
