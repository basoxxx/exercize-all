// challenges.js: "Sfide 30 giorni" — list, challenge detail (30-day grid), day preview + guided runner.
// Routes: #/challenges, #/challenges/<id>, #/challenges/<id>/day/<n>
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import { createPhaseTimer } from '../core/clock.js';
import { EX } from '../data/exercises.js';
import { createFigure, figureThumb } from '../figure/figure.js';
import * as stats from '../engine/stats.js';
import {
  CHALLENGES, CH, DAYS, buildDay, buildDayPhases, workSteps, newRun, currentDay, doneCount, isComplete,
  dayStatus, dayType, daySummary, testResults,
} from '../data/challenges.js';

const { h } = ui;

// ---------------------------------------------------------------- state helpers
const chState = () => ({ active: {}, history: [], ...(store.get('challenges') || {}) });
const runOf = (id) => chState().active?.[id] || null;
const exName = (id) => EX[id]?.name || id;
const thumb = (exId, size) => { try { return figureThumb(EX[exId]?.anim || exId, { size, highlight: EX[exId]?.primary || [] }); } catch { return ''; } };
const fmtTarget = (it) => (it.test ? (it.unit === 'sec' ? 'Massimo tempo' : it.testSec ? `Max in ${it.testSec}″` : 'Massimo ripetizioni')
  : `${it.unit === 'sec' ? `${it.target}″` : `× ${it.target}`}${it.perSide ? ' per lato' : ''}`);
const fmtVal = (v, unit) => (unit === 'sec' ? ui.fmtClock(v) : String(v));

function localISOTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function startChallenge(id) {
  const today = ui.todayISO();
  store.update('challenges', (s) => {
    s = { active: {}, history: [], ...(s || {}) };
    s.active = { ...(s.active || {}), [id]: newRun(id, today) };
    return s;
  });
}

function endChallenge(id, { restart = false } = {}) {
  const today = ui.todayISO();
  store.update('challenges', (s) => {
    s = { active: {}, history: [], ...(s || {}) };
    const run = s.active?.[id];
    if (run && !run.completedAt && doneCount(run) > 0) {
      s.history = [...(s.history || []), { id, startedAt: run.startedAt, endedAt: today, days: doneCount(run), completed: false }];
    }
    const active = { ...(s.active || {}) };
    if (restart) active[id] = newRun(id, today); else delete active[id];
    s.active = active;
    return s;
  });
}

// ---------------------------------------------------------------- exported cards (home / explore)
/** Home: "Sfida in corso" cards for active, not completed challenges (null if none). */
export function homeCards() {
  const s = chState();
  const today = ui.todayISO();
  const runs = Object.values(s.active || {}).filter((r) => r && CH[r.id] && !isComplete(r));
  if (!runs.length) return null;
  return h('div', { class: 'stack ch-home-stack' }, runs.slice(0, 2).map((run) => {
    const ch = CH[run.id];
    const n = currentDay(run);
    const st = dayStatus(run, n, today);
    const day = buildDay(ch.id, n, run);
    const sub = st === 'tomorrow' ? `Fatto oggi ✓ · domani il giorno ${n}` : day.type === 'rest' ? 'Oggi: giorno di riposo' : `Oggi: ${daySummary(day)}`;
    const go = () => router.navigate(st === 'today' ? `#/challenges/${ch.id}/day/${n}` : `#/challenges/${ch.id}`);
    return h('section', { class: ['ch-home', `ch-tone-${ch.tone}`, 'tap'], onClick: go },
      h('div', { class: 'ch-home-art', html: thumb(ch.art, 96) }),
      h('div', { class: 'ch-home-body' },
        h('div', { class: 'ch-home-cap' }, 'Sfida in corso', h('span', { class: 'ch-home-day t-num' }, `Giorno ${Math.min(n, DAYS)}/${DAYS}`)),
        h('div', { class: 'ch-home-title' }, ch.name),
        h('div', { class: 'ch-home-sub' }, sub),
        h('div', { class: 'ch-bar' }, h('i', { style: { width: `${(doneCount(run) / DAYS) * 100}%` } }))),
      h('span', { class: 'ch-home-go', html: ui.icon(st === 'today' && day.type !== 'rest' ? 'play' : 'chevron-right', 20) }));
  }));
}

/** Explore: prominent promo card. */
export function promoCard() {
  const active = Object.values(chState().active || {}).filter((r) => r && CH[r.id] && !isComplete(r));
  return h('a', { href: '#/challenges', class: 'ch-promo' },
    h('div', { class: 'ch-promo-glow' }),
    h('div', { class: 'ch-promo-art', html: thumb('squat', 96) }),
    h('div', { class: 'ch-promo-text' },
      h('div', { class: 'ch-promo-cap' }, active.length ? `${active.length} ${ui.plural(active.length, 'sfida in corso', 'sfide in corso')}` : 'Nuovo'),
      h('div', { class: 'ch-promo-title' }, 'Sfide 30 giorni'),
      h('div', { class: 'ch-promo-sub' }, 'Plank, addominali, braccia, squat, push-up e glutei: un piccolo passo ogni giorno.')),
    h('span', { class: 'ch-promo-go', html: ui.icon('chevron-right', 22) }));
}

// ---------------------------------------------------------------- render
/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container, params) {
  const [id, sub, nStr] = params.path || [];
  const reg = [];
  const root = h('div', { class: 'ch-view' });
  container.append(root);
  if (!id) renderList(root);
  else if (!CH[id]) { ui.setChrome({ title: 'Sfide', back: '#/challenges' }); root.append(ui.emptyState({ icon: 'trophy', title: 'Sfida non trovata', cta: { label: 'Tutte le sfide', href: '#/challenges' } })); }
  else if (sub === 'day') renderDay(root, CH[id], Number(nStr), reg);
  else renderDetail(root, CH[id], params.query || {});
  return () => { for (const f of reg.splice(0).reverse()) { try { f(); } catch (e) { console.warn('[challenges]', e); } } };
}

// ---------------------------------------------------------------- list
function challengeCard(ch, run) {
  const done = run ? doneCount(run) : 0;
  const complete = run && isComplete(run);
  return h('a', { href: `#/challenges/${ch.id}`, class: ['ch-card', `ch-tone-${ch.tone}`] },
    h('div', { class: 'ch-card-glow' }),
    h('div', { class: 'ch-card-art', html: thumb(ch.art, 118) }),
    h('div', { class: 'ch-card-text' },
      h('div', { class: 'ch-card-cap' }, complete ? 'Completata ✓' : run ? `In corso · giorno ${Math.min(currentDay(run), DAYS)}` : `30 giorni · ${ch.focus}`),
      h('div', { class: 'ch-card-title' }, ch.name),
      h('div', { class: 'ch-card-sub' }, ch.tagline),
      run ? h('div', { class: 'ch-bar ch-bar-ink' }, h('i', { style: { width: `${(done / DAYS) * 100}%` } })) : null));
}

function renderList(root) {
  ui.setChrome({ title: 'Sfide 30 giorni', back: '#/explore' });
  const s = chState();
  const active = CHALLENGES.filter((c) => s.active?.[c.id]);
  const others = CHALLENGES.filter((c) => !s.active?.[c.id]);
  const finished = (s.history || []).filter((x) => x.completed).length;
  root.append(h('div', { class: 'page' },
    h('header', { class: 'page-head' },
      h('div', { class: 't-cap' }, '30 giorni, un passo al giorno'),
      h('h1', { class: 't-display page-title' }, 'Sfide'),
      h('p', { class: 't-2 ch-lead' }, 'Programmi progressivi con giorni di riposo e test per misurare i progressi. Ogni giorno conta per anelli e serie.'),
      finished ? h('div', { class: 'ch-finished', html: `${ui.icon('trophy', 18)}<span>${finished} ${ui.plural(finished, 'sfida completata', 'sfide completate')}</span>` }) : null),
    active.length ? h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, 'In corso')),
      h('div', { class: 'stack' }, active.map((c) => challengeCard(c, s.active[c.id])))) : null,
    h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, active.length ? 'Altre sfide' : 'Scegli la tua sfida')),
      h('div', { class: 'stack' }, others.map((c) => challengeCard(c, null))))));
}

// ---------------------------------------------------------------- detail
function gridEl(ch, run, today) {
  const cells = [];
  for (let n = 1; n <= DAYS; n++) {
    const type = dayType(ch, n);
    const st = run ? dayStatus(run, n, today) : 'locked';
    const ic = st === 'done' ? ui.icon('check', 18) : type === 'rest' ? ui.icon('drop', 13) : type === 'test' ? ui.icon('star', 13) : ui.icon('lock', 11);
    cells.push(h('button', {
      type: 'button', class: ['ch-cell', `ch-cell-${st}`, `ch-cell-${type}`], dataset: { day: n },
      'aria-label': `Giorno ${n}`,
      onClick: () => {
        if (!run) { ui.toast('Inizia la sfida per sbloccare il giorno 1'); return; }
        if (st === 'locked') { ui.toast('Si sblocca completando i giorni precedenti'); return; }
        router.navigate(`#/challenges/${ch.id}/day/${n}`);
      },
    },
    h('span', { class: 'ch-cell-n t-num' }, String(n)),
    h('span', { class: 'ch-cell-ic', html: st === 'done' || type !== 'work' || st === 'locked' ? ic : '' })));
  }
  return h('div', { class: 'ch-grid' }, cells);
}

function renderDetail(root, ch, query) {
  ui.setChrome({ title: '', back: '#/challenges' });
  const today = ui.todayISO();
  const run = runOf(ch.id);
  const n = run ? currentDay(run) : 1;
  const complete = run && isComplete(run);
  const st = run && !complete ? dayStatus(run, n, today) : null;
  const day = !complete ? buildDay(ch.id, Math.min(n, DAYS), run) : null;

  if (query.done && run?.done?.[query.done]) {
    setTimeout(() => ui.toast(complete ? 'Sfida completata! 🏆' : `Giorno ${query.done} completato!`, { type: 'success' }), 120);
  }

  let cta = null;
  if (!run) cta = ui.button('Inizia la sfida', { icon: 'play', onClick: () => { startChallenge(ch.id); router.navigate(`#/challenges/${ch.id}/day/1`); } });
  else if (complete) cta = ui.button('Ricomincia la sfida', { icon: 'refresh', onClick: () => { endChallenge(ch.id, { restart: true }); router.navigate(`#/challenges/${ch.id}`, { replace: true }); } });
  else if (st === 'today') cta = ui.button(day.type === 'rest' ? `Giorno ${n}: riposo` : `Inizia il giorno ${n}`, { icon: day.type === 'rest' ? 'drop' : 'play', onClick: () => router.navigate(`#/challenges/${ch.id}/day/${n}`) });
  else cta = h('div', { class: 'ch-wait' }, h('span', { html: ui.icon('check', 20) }), h('span', {}, `Fatto per oggi! Il giorno ${n} si sblocca domani.`));

  const hero = h('section', { class: ['ch-hero', `ch-tone-${ch.tone}`] },
    h('div', { class: 'ch-card-glow' }),
    h('div', { class: 'ch-hero-art', html: thumb(ch.art, 150) }),
    h('div', { class: 'ch-hero-cap' }, `30 giorni · ${ch.focus}`),
    h('h1', { class: 'ch-hero-title' }, ch.name),
    h('p', { class: 'ch-hero-desc' }, ch.desc),
    run ? h('div', { class: 'ch-hero-stats' },
      h('div', {}, h('b', { class: 't-num' }, String(doneCount(run))), h('span', {}, '/30 giorni')),
      h('div', {}, h('b', { class: 't-num' }, `${Math.round((doneCount(run) / DAYS) * 100)}%`), h('span', {}, 'completato')),
      h('div', {}, h('b', { class: 't-num' }, ui.fmtDate(run.startedAt, 'short')), h('span', {}, 'inizio'))) : null);

  const todayInfo = run && !complete && day ? h('div', { class: 'card ch-today' },
    h('div', { class: 't-cap' }, st === 'today' ? `Oggi · giorno ${n}` : `Domani · giorno ${n}`),
    h('div', { class: 't-head' }, day.type === 'work' ? daySummary(day) : day.title),
    h('div', { class: 't-2' }, day.type === 'rest' ? 'Recupero attivo: stretching o una camminata.' : `Circa ${Math.max(1, Math.round(day.estSec / 60))} min`)) : null;

  const results = run ? testResults(run) : [];
  const testsSec = results.length ? h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, 'Risultati dei test')),
    h('div', { class: 'list' }, results.map((r) => {
      const t = buildDay(ch.id, r.day, run);
      const it = t?.items?.[r.idx];
      return ui.listRow({ title: `${exName(it?.exId)} · ${fmtVal(r.value, it?.unit)}`, subtitle: `Giorno ${r.day}`, left: h('span', { class: 'row-icon tone-gold', html: ui.icon('star', 18) }) });
    }))) : null;

  const legend = h('div', { class: 'ch-legend' },
    h('span', { class: 'ch-lg ch-lg-done' }, 'Fatto'), h('span', { class: 'ch-lg ch-lg-today' }, 'Oggi'),
    h('span', { class: 'ch-lg ch-lg-rest', html: `${ui.icon('drop', 12)}Riposo` }), h('span', { class: 'ch-lg ch-lg-test', html: `${ui.icon('star', 12)}Test` }));

  const actions = run ? h('section', { class: 'section ch-actions' },
    !complete ? ui.button('Ricomincia da capo', { variant: 'secondary', icon: 'refresh', onClick: async () => {
      if (!(await ui.confirmDialog('Ricominciare la sfida dal giorno 1? I progressi della sfida verranno azzerati (gli allenamenti restano nello storico).', { okLabel: 'Ricomincia' }))) return;
      endChallenge(ch.id, { restart: true }); router.navigate(`#/challenges/${ch.id}`, { replace: true });
    } }) : null,
    ui.button(complete ? 'Archivia la sfida' : 'Abbandona la sfida', { variant: 'danger', icon: 'close', onClick: async () => {
      if (!complete && !(await ui.confirmDialog('Abbandonare la sfida? Gli allenamenti fatti restano nello storico.', { okLabel: 'Abbandona', danger: true }))) return;
      endChallenge(ch.id); router.navigate('#/challenges', { replace: true });
    } })) : null;

  root.append(h('div', { class: 'page ch-detail' },
    hero,
    h('div', { class: 'ch-cta' }, cta),
    todayInfo,
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, 'Il percorso'), h('span', { class: 'section-aside t-num' }, `${run ? doneCount(run) : 0}/${DAYS}`)),
      h('div', { class: 'card ch-grid-card' }, gridEl(ch, run, today), legend)),
    testsSec,
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, 'Consigli')),
      h('div', { class: 'card' }, h('ul', { class: 'ch-tips' }, ch.tips.map((t) => h('li', {}, h('span', { html: ui.icon('check', 16) }), h('span', {}, t)))))),
    actions));
}

// ---------------------------------------------------------------- day preview
function renderDay(root, ch, n, reg) {
  const run = runOf(ch.id);
  if (!run || !(n >= 1 && n <= DAYS)) { router.navigate(`#/challenges/${ch.id}`, { replace: true }); return; }
  const today = ui.todayISO();
  const st = dayStatus(run, n, today);
  if (st === 'locked') { router.navigate(`#/challenges/${ch.id}`, { replace: true }); return; }
  const day = buildDay(ch.id, n, run);
  ui.setChrome({ title: `Giorno ${n}`, back: `#/challenges/${ch.id}` });

  const head = h('section', { class: ['ch-dayhead', `ch-tone-${ch.tone}`] },
    h('div', { class: 'ch-card-glow' }),
    h('div', { class: 'ch-dayhead-n t-num' }, String(n), h('small', {}, `/${DAYS}`)),
    h('div', { class: 'ch-dayhead-text' },
      h('div', { class: 'ch-hero-cap' }, ch.name),
      h('div', { class: 'ch-dayhead-title' }, day.type === 'work' ? (day.mode === 'circuit' ? `Circuito · ${day.rounds} giri` : daySummary(day)) : day.title),
      day.type !== 'rest' ? h('div', { class: 'ch-dayhead-meta' }, `Circa ${Math.max(1, Math.round(day.estSec / 60))} min${st === 'done' ? ' · completato ✓' : ''}`) : null));
  const page = h('div', { class: 'page ch-day' }, head);

  if (day.type === 'rest') {
    page.append(h('div', { class: 'card ch-rest' },
      h('div', { class: 'ch-rest-ic', html: ui.icon('drop', 34) }),
      h('div', { class: 't-head' }, 'Oggi si recupera'),
      h('p', { class: 't-2' }, day.note)));
    if (st === 'today') {
      page.append(h('div', { class: 'ch-cta stack' },
        ui.button('Segna il riposo come fatto', { icon: 'check', onClick: () => { markDone(ch, n, null, {}); router.navigate(`#/challenges/${ch.id}?done=${n}`, { replace: true }); } }),
        ui.button('Stretching leggero', { variant: 'secondary', icon: 'play', onClick: () => router.navigate('#/workout/q-stretch-8') })));
    } else page.append(statusNote(st, n));
    root.append(page);
    return;
  }

  if (day.note) page.append(h('div', { class: 'ch-note' }, h('span', { html: ui.icon(day.type === 'test' ? 'star' : 'info', 20) }), h('span', {}, day.note)));
  if (day.type === 'test' && day.prev != null) page.append(h('div', { class: 'ch-note ch-note-gold' }, h('span', { html: ui.icon('trophy', 20) }), h('span', {}, `Ultimo test: ${day.prev}. Prova a superarlo!`)));

  const list = h('div', { class: 'list' }, day.items.map((it) => ui.listRow({
    title: exName(it.exId),
    subtitle: day.mode === 'circuit' ? fmtTarget(it) : `${it.sets > 1 ? `${it.sets} serie · ` : ''}${fmtTarget(it)}`,
    left: h('div', { class: 'ch-thumb', html: thumb(it.exId, 52) }),
    onClick: () => router.navigate(`#/library/${it.exId}`),
  })));
  page.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, day.mode === 'circuit' ? `${day.rounds} giri · recupero ${day.roundRestSec}″ tra i giri` : 'Esercizi')),
    list));

  if (st === 'today' || st === 'done') {
    page.append(h('div', { class: 'ch-cta' }, ui.button(st === 'done' ? 'Ripeti questo giorno' : day.type === 'test' ? 'Inizia il test' : 'Inizia', {
      icon: st === 'done' ? 'refresh' : 'play', variant: st === 'done' ? 'secondary' : 'primary',
      onClick: () => { ui.clear(root); runDay(root, ch, day, reg, st === 'done'); },
    })));
  } else page.append(statusNote(st, n));
  root.append(page);
}

function statusNote(st, n) {
  return h('div', { class: 'ch-wait' }, h('span', { html: ui.icon(st === 'done' ? 'check' : 'lock', 20) }),
    h('span', {}, st === 'done' ? `Giorno ${n} completato` : `Hai già fatto il tuo giorno oggi: il giorno ${n} si sblocca domani. Il riposo fa parte della sfida!`));
}

function markDone(ch, n, logId, tests) {
  const today = ui.todayISO();
  store.update('challenges', (s) => {
    s = { active: {}, history: [], ...(s || {}) };
    const run = s.active?.[ch.id];
    if (!run) return s;
    if (!run.done[n]) run.done[n] = { date: today, logId };
    run.tests = { ...(run.tests || {}), ...tests };
    if (isComplete(run) && !run.completedAt) {
      run.completedAt = today;
      s.history = [...(s.history || []), { id: ch.id, startedAt: run.startedAt, endedAt: today, days: DAYS, completed: true }];
    }
    return s;
  });
}

// ---------------------------------------------------------------- runner
function ringEl() {
  const R = 100, C = 2 * Math.PI * R;
  const el = h('div', { class: 'ch-ring', html:
    `<svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="${R}" class="ch-ring-track"/>` +
    `<circle cx="110" cy="110" r="${R}" class="ch-ring-arc" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 110 110)"/></svg>` });
  const num = h('div', { class: 'ch-ring-num t-num' }, '0');
  const lab = h('div', { class: 'ch-ring-lab' }, '');
  el.append(h('div', { class: 'ch-ring-center' }, lab, num));
  const arc = el.querySelector('.ch-ring-arc');
  el.set = (frac, text, label) => {
    arc.setAttribute('stroke-dashoffset', (C * (1 - Math.max(0, Math.min(1, frac)))).toFixed(1));
    num.textContent = text; lab.textContent = label;
  };
  return el;
}

function runDay(root, ch, day, reg, repeat) {
  ui.setChrome({ title: '', tabs: false, header: false });
  const settings = store.get('settings') || {};
  const phases = buildDayPhases(day, { prepSec: settings.prepSec ?? 5 });
  const steps = workSteps(phases);
  const records = day.items.map((it) => Array.from({ length: Math.max(1, it.sets || 1) }, () => ({ target: it.target, done: null, sides: {} })));
  const recorded = new Set();
  const startedAt = new Date();
  let activeSec = 0, lastTotal = 0, curIdx = null, finished = false, destroyed = false, fig = null;
  let spoke = {};

  // DOM
  const segs = h('div', { class: 'ch-segs' }, Array.from({ length: steps }, () => h('i', {}, h('b'))));
  const elapsedEl = h('div', { class: 'ch-elapsed t-num' }, '0:00');
  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Chiudi', html: ui.icon('close', 22), onClick: () => router.navigate(`#/challenges/${ch.id}`) });
  const top = h('div', { class: 'ch-run-top' }, segs, h('div', { class: 'ch-run-bar' }, closeBtn,
    h('div', { class: 'ch-run-title' }, h('div', { class: 'ch-run-cap' }, ch.short), h('div', { class: 'ch-run-day' }, day.type === 'test' ? 'Test' : `Giorno ${day.n}`)), elapsedEl));
  const figWrap = h('div', { class: 'ch-fig' });
  const sideTag = h('div', { class: 'ch-side' });
  const setEl = h('div', { class: 'ch-set' });
  const nameEl = h('h1', { class: 'ch-name' });
  const bigEl = h('div', { class: 'ch-big t-num' });
  const barFill = h('i');
  const timeBar = h('div', { class: 'ch-timebar' }, barFill);
  const hintEl = h('div', { class: 'ch-hint' });
  const doneBtn = ui.button('Fatto ✓', { onClick: () => finishPhase(false) });
  doneBtn.classList.add('ch-done-btn');
  const workView = h('div', { class: 'ch-work' }, h('div', { class: 'ch-stage' }, figWrap, sideTag), setEl, nameEl, bigEl, timeBar, hintEl, doneBtn);
  const ring = ringEl();
  const restTitle = h('div', { class: 'ch-rest-title t-cap' });
  const nextCard = h('div', { class: 'ch-next' });
  const addBtn = ui.button('+15 s', { variant: 'secondary', block: false, small: true, onClick: () => timer.addTime(15) });
  const skipBtn = ui.button('Salta', { variant: 'secondary', block: false, small: true, onClick: () => timer.next() });
  const restView = h('div', { class: 'ch-restv' }, restTitle, ring, h('div', { class: 'btn-row ch-rest-btns' }, addBtn, skipBtn), nextCard);
  const prevBtn = h('button', { type: 'button', class: 'ch-ctl', 'aria-label': 'Indietro', html: ui.icon('prev', 26), onClick: () => timer.prev() });
  const playBtn = h('button', { type: 'button', class: 'ch-ctl ch-ctl-main', 'aria-label': 'Pausa', onClick: () => { timer.toggle(); paintPlay(); if (!timer.state.running) fx.stopSpeaking(); } });
  const nextBtn = h('button', { type: 'button', class: 'ch-ctl', 'aria-label': 'Salta', html: ui.icon('skip', 26), onClick: () => finishPhase(true) });
  const runRoot = h('div', { class: ['ch-run', `ch-tone-${ch.tone}`] }, top, h('div', { class: 'ch-run-stage' }, workView, restView), h('div', { class: 'ch-controls' }, prevBtn, playBtn, nextBtn));
  root.append(runRoot);

  try {
    const size = Math.min(300, Math.max(190, (window.innerWidth || 390) - 90), Math.max(170, (window.innerHeight || 844) * 0.33));
    fig = createFigure(figWrap, EX[day.items[0].exId]?.anim || day.items[0].exId, { size, highlight: EX[day.items[0].exId]?.primary || [] });
  } catch (e) { console.warn('[challenges] figure', e); }

  const paintPlay = () => {
    const r = timer.state.running;
    playBtn.innerHTML = ui.icon(r ? 'pause' : 'play', 32);
    playBtn.setAttribute('aria-label', r ? 'Pausa' : 'Riprendi');
    runRoot.classList.toggle('is-paused', !r && !finished);
  };

  function record(i, elapsed, skipped) {
    const d = phases[i]?.data;
    if (!d || d.kind !== 'work' || recorded.has(i)) return;
    recorded.add(i);
    const rec = records[d.item]?.[d.set];
    if (!rec) return;
    let v;
    if (d.test) v = d.unit === 'sec' ? Math.round(elapsed || 0) : (rec.done ?? 0);
    else if (d.unit === 'sec') v = skipped ? Math.min(d.target, Math.floor(elapsed || 0)) : d.target;
    else v = skipped ? 0 : d.target;
    if (d.side) { rec.sides[d.side] = v; rec.done = Math.min(...Object.values(rec.sides)); } else rec.done = v;
  }

  function finishPhase(skipped) {
    if (finished || destroyed || curIdx == null) return;
    const st = timer.state;
    if (!st.running) timer.resume();
    record(curIdx, st.elapsedPhase, skipped);
    timer.next();
  }

  function paintSegs(idx, frac) {
    const step = phases[idx]?.data?.step ?? 0;
    const kind = phases[idx]?.data?.kind;
    [...segs.children].forEach((seg, i) => {
      const f = i < step ? 1 : i === step ? (kind === 'work' ? Math.max(0.06, frac) : kind === 'rest' ? 1 : 0) : 0;
      seg.firstChild.style.width = `${f * 100}%`;
    });
  }

  function showPhase(p, idx) {
    const d = p.data || {};
    const isWork = d.kind === 'work';
    runRoot.classList.toggle('mode-work', isWork);
    runRoot.classList.toggle('mode-rest', !isWork);
    spoke = {};
    if (isWork) {
      const ex = EX[d.exId] || {};
      fig?.setAnim?.(ex.anim || d.exId); fig?.setHighlight?.(ex.primary || []); fig?.play?.();
      nameEl.textContent = ex.name || d.exId;
      setEl.textContent = d.test ? 'Test' : `${day.mode === 'circuit' ? 'Giro' : 'Serie'} ${d.set + 1} di ${d.sets}`;
      sideTag.textContent = d.side === 'sx' ? 'Lato sinistro' : d.side === 'dx' ? 'Lato destro' : d.perSide ? 'Per lato' : '';
      sideTag.hidden = !sideTag.textContent;
      const timed = p.duration != null;
      timeBar.hidden = !timed;
      barFill.style.width = '0%';
      if (d.test) {
        hintEl.textContent = d.unit === 'sec' ? 'Tieni il più a lungo possibile' : timed ? 'Conta le ripetizioni: le segnerai alla fine' : 'Quante più ripetizioni riesci, poi tocca Fatto';
        bigEl.textContent = timed ? String(p.duration) : d.unit === 'sec' ? '0:00' : 'MAX';
        doneBtn.querySelector('span:last-child').textContent = d.unit === 'sec' ? 'Stop' : 'Fatto ✓';
        doneBtn.hidden = timed;
      } else if (d.unit === 'sec') {
        hintEl.textContent = (ex.cues || [])[d.set % Math.max(1, (ex.cues || []).length)] || '';
        bigEl.textContent = String(p.duration);
        doneBtn.hidden = true;
      } else {
        hintEl.textContent = (ex.cues || [])[d.set % Math.max(1, (ex.cues || []).length)] || '';
        bigEl.innerHTML = `<span class="ch-x">×</span>${d.target}${d.perSide ? '<span class="ch-per">per lato</span>' : ''}`;
        doneBtn.querySelector('span:last-child').textContent = 'Fatto ✓';
        doneBtn.hidden = false;
      }
    } else {
      fig?.pause?.();
      const nx = d.kind === 'prep' ? { exId: d.exId, set: 0, sets: d.sets } : d.kind === 'switch' ? { exId: d.exId, set: d.set, sets: d.sets } : { exId: d.nextExId, set: d.nextSet, sets: d.nextSets };
      const it = day.items[d.kind === 'rest' ? d.nextItem : d.item] || {};
      restTitle.textContent = d.kind === 'prep' ? 'Preparati' : d.kind === 'switch' ? 'Cambia lato' : d.roundEnd ? 'Fine giro · recupera' : 'Riposo';
      addBtn.hidden = d.kind !== 'rest';
      runRoot.classList.toggle('is-prep', d.kind !== 'rest');
      ui.clear(nextCard);
      nextCard.append(h('div', { class: 'ch-thumb', html: thumb(nx.exId, 60) }),
        h('div', { class: 'grow' },
          h('div', { class: 't-cap' }, d.kind === 'switch' ? 'Ora' : 'Prossimo'),
          h('div', { class: 'ch-next-name' }, exName(nx.exId)),
          h('div', { class: 't-2' }, `${fmtTarget(it)}${!it.test && nx.sets > 1 ? ` · ${day.mode === 'circuit' ? 'giro' : 'serie'} ${nx.set + 1} di ${nx.sets}` : ''}`)));
    }
    paintSegs(idx, 0);
    paintPlay();
  }

  function onTick(state) {
    if (destroyed) return;
    const p = state.phase; if (!p) return;
    const d = p.data || {};
    const dt = Math.max(0, state.elapsedTotal - lastTotal);
    lastTotal = state.elapsedTotal;
    if (d.kind === 'work') activeSec += dt;
    elapsedEl.textContent = ui.fmtClock(Math.floor(state.elapsedTotal));
    if (d.kind === 'work') {
      if (p.duration != null) {
        const rem = Math.max(0, state.remaining ?? 0);
        bigEl.textContent = String(Math.ceil(rem - 1e-6));
        const frac = p.duration ? 1 - rem / p.duration : 0;
        barFill.style.width = `${frac * 100}%`;
        paintSegs(state.index, d.side === 'dx' ? 0.5 + frac / 2 : d.side === 'sx' ? frac / 2 : frac);
        if (p.duration >= 30 && !spoke.half && state.elapsedPhase >= p.duration / 2) { spoke.half = true; fx.speak('Metà! Continua così', { interrupt: false }); }
        if (p.duration >= 45 && !spoke.last && rem <= 10.5) { spoke.last = true; fx.speak('Ultimi dieci secondi', { interrupt: false }); }
      } else if (d.test && d.unit === 'sec') {
        const e = Math.floor(state.elapsedPhase);
        bigEl.textContent = ui.fmtClock(e);
        paintSegs(state.index, 0.5);
        const mark = Math.floor(e / 30);
        if (mark > 0 && !spoke[`m${mark}`]) {
          spoke[`m${mark}`] = true;
          fx.speak(e % 60 === 0 ? `${e / 60} ${e === 60 ? 'minuto' : 'minuti'}` : `${e} secondi`, { interrupt: false });
        }
      }
    } else if (p.duration != null) {
      const rem = Math.max(0, state.remaining ?? 0);
      const total = state.elapsedPhase + rem;
      ring.set(total ? rem / total : 0, String(Math.ceil(rem - 1e-6)), d.kind === 'rest' ? 'secondi' : '');
    }
  }

  function onPhase(phase, idx) {
    if (destroyed) return;
    if (curIdx != null && idx > curIdx) for (let i = curIdx; i < idx; i++) record(i, phases[i].duration, false);
    else if (curIdx != null) for (const i of [...recorded]) if (i >= idx) recorded.delete(i); // went back: redo
    curIdx = idx;
    showPhase(phase, idx);
  }

  function onDone(state) {
    if (destroyed || finished) return;
    if (curIdx != null) record(curIdx, phases[curIdx].duration ?? state.elapsedPhase, false);
    finished = true;
    lastTotal = state.elapsedTotal;
    finish(Math.round(state.elapsedTotal));
  }

  const timer = createPhaseTimer({ phases, onTick, onPhase, onDone, tickMs: 100 });

  function finish(durationSec) {
    router.setLeaveGuard(null);
    fx.wakeLock.release();
    fig?.pause?.();
    fx.speak(day.n === DAYS ? 'Sfida completata! Sei stato fantastico.' : `Giorno ${day.n} completato! Ottimo lavoro.`);
    ui.clear(root);
    const testInputs = [];
    day.items.forEach((it, i) => {
      if (!it.test) return;
      const rec = records[i][0];
      if (it.unit === 'reps' || !(rec.done > 0)) {
        rec.done = rec.done ?? 0;
        testInputs.push(h('div', { class: 'ch-test-row' },
          h('div', { class: 'ch-test-label' }, it.unit === 'sec' ? `${exName(it.exId)}: secondi tenuti` : `${exName(it.exId)}: ripetizioni fatte`),
          ui.stepper({ value: rec.done, min: 0, max: it.unit === 'sec' ? 900 : 300, onChange: (v) => { rec.done = v; } })));
      } else {
        testInputs.push(h('div', { class: 'ch-test-row' }, h('div', { class: 'ch-test-label' }, exName(it.exId)), h('div', { class: 'ch-test-val t-num' }, ui.fmtClock(rec.done))));
      }
    });
    const stat = (v, l) => h('div', { class: 'ch-stat' }, h('div', { class: 'ch-stat-v t-num' }, v), h('div', { class: 'ch-stat-l' }, l));
    const kcal = Math.round(day.items.reduce((a, it) => a + (stats.kcalFor({ met: EX[it.exId]?.met || 4, durationSec: activeSec / day.items.length, kind: 'workout' }) || 0), 0)
      + (stats.kcalFor({ met: 2, durationSec: Math.max(0, durationSec - activeSec), kind: 'workout' }) || 0));
    const save = () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      saveLog(durationSec, kcal);
      router.navigate(`#/challenges/${ch.id}?done=${day.n}`, { replace: true });
    };
    const saveBtn = ui.button(testInputs.length ? 'Salva il risultato' : 'Salva', { icon: 'check', onClick: save });
    root.append(h('div', { class: ['ch-final', `ch-tone-${ch.tone}`] },
      h('div', { class: 'ch-final-badge', html: ui.icon(day.n === DAYS ? 'trophy' : 'check', 46) }),
      h('div', { class: 't-cap' }, ch.name),
      h('h1', { class: 't-display' }, day.n === DAYS ? 'Sfida completata!' : `Giorno ${day.n} completato!`),
      h('div', { class: 'ch-stats' }, stat(ui.fmtClock(durationSec), 'Durata'), stat(String(kcal), 'kcal'), stat(`${day.n}/${DAYS}`, 'Giorni')),
      testInputs.length ? h('div', { class: 'card ch-tests' }, h('div', { class: 't-head' }, 'Il tuo risultato'), testInputs) : null,
      h('div', { class: 'ch-cta' }, saveBtn)));
  }

  function saveLog(durationSec, kcal) {
    const items = day.items.map((it, i) => {
      const sets = records[i].map((r) => ({ target: it.test ? Math.max(0, Math.round(r.done ?? 0)) : r.target, done: Math.max(0, Math.round(r.done ?? 0)) }));
      return { exId: it.exId, unit: it.unit, block: ch.id === 'abs' || ch.id === 'plank' ? 'core' : 'main', sets, feedback: null, skipped: sets.every((s) => s.done === 0) };
    });
    const log = {
      id: store.uid(), date: ui.todayISO(), startedAt: localISOTime(startedAt), endedAt: localISOTime(), durationSec, activeSec: Math.round(activeSec),
      kind: 'challenge', sid: `c-${ch.id}-${day.n}`, name: `${ch.name} · Giorno ${day.n}`, deload: false, kcal, feedback: null, items,
      challengeId: ch.id, challengeDay: day.n,
    };
    store.update('workouts', (w) => { const arr = Array.isArray(w) ? w : []; arr.push(log); return arr; });
    if (!repeat) {
      const tests = {};
      day.items.forEach((it, i) => { if (it.test) tests[i ? `${day.n}.${i}` : String(day.n)] = Math.max(0, Math.round(records[i][0].done ?? 0)); });
      markDone(ch, day.n, log.id, tests);
    }
    try { stats.checkAchievements(); } catch (e) { console.warn('[challenges] achievements', e); }
  }

  router.setLeaveGuard(async () => {
    if (finished) return true;
    const was = timer.state.running;
    if (was) { timer.pause(); paintPlay(); }
    const ok = await ui.confirmDialog('Interrompere il giorno? Dovrai ricominciarlo da capo.', { okLabel: 'Interrompi', cancelLabel: 'Continua', danger: true });
    if (!ok && was && !destroyed) { timer.resume(); paintPlay(); }
    return ok;
  });
  reg.push(() => {
    destroyed = true; timer.destroy(); fx.stopSpeaking(); fx.wakeLock.release();
    try { fig?.destroy?.(); } catch { /* ignore */ }
    router.setLeaveGuard(null);
  });
  fx.wakeLock.acquire();
  timer.start();
}

