// kegel.js (P4): pelvic-floor training hub, info page and guided session player.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import { createPhaseTimer } from '../core/clock.js';
import { createFigure } from '../figure/figure.js';
import * as stats from '../engine/stats.js';
import {
  KEGEL_TEXT, KEGEL_SAFETY, KEGEL_LEVELS, KEGEL_ROUTINES, buildKegelPhases, contractionsCount, blockStarts, levelUpReady,
} from '../data/kegel.js';

const { h, icon } = ui;

const kegelState = () => ({ program: 'm', level: 1, sessionsAtLevel: 0, daysAtLevel: [], logs: [], ...(store.get('kegel') || {}) });
const sexOf = () => (kegelState().program === 'f' ? 'f' : 'm');
const totalSec = (phases) => phases.reduce((s, p) => s + (p.duration || 0), 0);
const ROUTINE_DESC = {
  daily: 'Il programma completo del tuo livello',
  quick: 'Tenute, contrazioni rapide e rilassamento',
  relax: 'Per distendere il pavimento pelvico',
  elevator: 'Sali e scendi di tre piani',
  bridge: 'Glutei e pavimento pelvico insieme',
};
const ROUTINE_ICON = { daily: 'star', quick: 'bolt', relax: 'drop', elevator: 'chevron-right', bridge: 'heart' };

function localISOTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function render(container, params) {
  const [sub, routineId] = params.path;
  const reg = [];
  const wrapper = h('div', { class: 'kg-view' });
  container.append(wrapper);
  if (!sub) hub(wrapper);
  else if (sub === 'info') info(wrapper);
  else if (sub === 'play') player(wrapper, routineId, reg);
  else router.navigate('#/kegel', { replace: true });
  return () => { for (const f of reg.splice(0).reverse()) { try { f(); } catch (e) { console.warn(e); } } };
}

// ======================================================================
// Hub
// ======================================================================

function safetyList() {
  return h('ul', { class: 'kg-safety' }, KEGEL_SAFETY.map((t) => h('li', {}, h('span', { html: icon('info', 18) }), h('span', {}, t))));
}

function showSafetySheet() {
  ui.sheet({
    title: 'Prima di iniziare',
    content: h('div', {}, h('p', { class: 't-2', style: { marginBottom: '12px' } }, 'Gli esercizi di Kegel sono sicuri se fatti bene. Leggi queste note:'), safetyList()),
    actions: [{ label: 'Ho capito', onClick: () => { store.update('kegel', (d) => { d.safetySeen = true; }); } }],
    dismissible: false,
  });
}

function hub(root) {
  ui.setChrome({ title: 'Kegel', back: '#/explore', right: { icon: 'info', label: 'Info', onClick: () => router.navigate('#/kegel/info') } });
  const k = kegelState();
  const today = ui.todayISO();
  const prof = store.get('profile') || {};
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  root.append(stack);

  if (!k.safetySeen) setTimeout(showSafetySheet, 250);

  // Program chooser (always available; default from profile)
  stack.append(ui.segmented([{ value: 'm', label: 'Uomo' }, { value: 'f', label: 'Donna' }], k.program === 'f' ? 'f' : 'm', (v) => {
    store.update('kegel', (d) => { d.program = v; });
    ui.clear(root); hub(root);
  }));
  if (prof.sex === 'x' && !store.get('kegel')?.chosen) {
    stack.append(h('div', { class: 'run-warn', style: { background: 'var(--card)', color: 'var(--text-2)' } }, 'Scegli il programma con le indicazioni anatomiche più adatte a te.'));
  }

  const lvl = KEGEL_LEVELS[k.level] || KEGEL_LEVELS[1];
  const days = new Set(k.daysAtLevel || []).size;
  stack.append(h('div', { class: 'card card-accent-calm kg-level' },
    h('div', { class: 'kg-level-top' },
      h('div', {},
        h('div', { class: 't-cap', style: { color: 'rgba(0,0,0,.6)' } }, `Livello ${k.level} di 6`),
        h('div', { class: 't-display' }, lvl.name)),
      h('div', { class: 'kg-orb-mini', 'aria-hidden': 'true' })),
    h('div', { class: 'kg-level-stats' },
      h('span', {}, `${Math.min(k.sessionsAtLevel || 0, 10)}/10 sessioni`), h('span', {}, `${Math.min(days, 7)}/7 giorni`)),
    ui.progressBar(Math.min(1, (k.sessionsAtLevel || 0) / 10))));

  if (levelUpReady(k)) {
    let ok = false;
    const card = h('div', { class: 'card kg-levelup' },
      h('div', { class: 't-head' }, `Pronto per il livello ${k.level + 1}?`),
      h('p', { class: 't-2', style: { margin: '6px 0 12px' } }, 'Riesci a completare le tenute senza trattenere il respiro né contrarre glutei e addome?'),
      h('div', { class: 'btn-row' },
        ui.button(`Sì, passa al livello ${k.level + 1}`, {
          onClick: () => {
            if (ok) return; ok = true;
            store.update('kegel', (d) => { d.level = Math.min(6, (d.level || 1) + 1); d.sessionsAtLevel = 0; d.daysAtLevel = []; });
            ui.toast(`Livello ${k.level + 1} sbloccato!`, { type: 'success' });
            ui.clear(root); hub(root);
          },
        }),
        ui.button('Resto ancora qui', { variant: 'secondary', onClick: () => card.remove() })));
    stack.append(card);
  }

  // today + 7-day strip
  const logs = k.logs || [];
  const doneToday = logs.filter((l) => l.date === today && l.completed !== false).length;
  const goal = store.get('settings')?.goals?.kegelPerDay ?? 1;
  const strip = h('div', { class: 'kg-strip' });
  for (let i = 6; i >= 0; i--) {
    const iso = ui.addDays(today, -i);
    const n = logs.filter((l) => l.date === iso && l.completed !== false).length;
    strip.append(h('div', { class: ['kg-day', n > 0 && 'on', i === 0 && 'today'] },
      h('div', { class: 'kg-day-dot', html: n > 0 ? icon('check', 16) : '' }),
      h('div', { class: 'kg-day-l' }, ui.WEEKDAYS_SHORT[ui.weekdayIdx(iso)].slice(0, 1))));
  }
  stack.append(h('div', { class: 'card' },
    h('div', { class: 'kg-today' },
      h('div', {}, h('div', { class: 't-cap' }, 'Oggi'), h('div', { class: 'kg-today-n t-num' }, `${doneToday}`, h('small', {}, `/${goal}`))),
      h('div', { class: 'grow' }, strip))));

  // routines
  const sec = h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Allenamenti'));
  const list = h('div', { class: 'stack' });
  for (const r of KEGEL_ROUTINES) {
    const mins = Math.max(1, Math.round(totalSec(buildKegelPhases(r.id, k.level, sexOf())) / 60));
    list.append(ui.card({
      title: r.name, subtitle: `${ROUTINE_DESC[r.id]} · ${mins} min`,
      accent: r.id === 'daily' ? undefined : undefined,
      media: h('div', { class: ['kg-routine-ico', r.id === 'daily' && 'main'], html: icon(ROUTINE_ICON[r.id], 28) }),
      onClick: () => router.navigate(`#/kegel/play/${r.id}`),
    }));
  }
  sec.append(list);
  stack.append(sec);

  stack.append(h('div', { class: 'list', style: { marginTop: '8px' } },
    ui.listRow({ title: 'Come trovare i muscoli', subtitle: 'Individua il pavimento pelvico', left: h('span', { html: icon('compass', 22), style: { color: 'var(--cyan)' } }), onClick: () => router.navigate('#/kegel/info') }),
    ui.listRow({ title: 'Note di sicurezza', subtitle: 'Cosa fare e cosa evitare', left: h('span', { html: icon('heart', 22), style: { color: 'var(--pink)' } }), onClick: () => router.navigate('#/kegel/info') })));
  root.append(h('div', { class: 'spacer' }));
}

// ======================================================================
// Info
// ======================================================================

function info(root) {
  ui.setChrome({ title: 'Come funziona', back: '#/kegel' });
  const k = kegelState();
  let sex = k.program === 'f' ? 'f' : 'm';
  const body = h('div', { class: 'stack' });
  const paint = () => {
    ui.clear(body);
    const T = KEGEL_TEXT[sex];
    body.append(
      h('div', { class: 'card' }, h('div', { class: 't-head' }, T.title), h('p', { class: 't-body t-2', style: { marginTop: '6px' } }, T.intro)),
      h('div', { class: 'card' }, h('div', { class: 't-head' }, 'Come trovare i muscoli'), h('p', { class: 't-body t-2', style: { marginTop: '6px' } }, T.findMuscles)),
      h('div', { class: 'card' }, h('div', { class: 't-head' }, 'A cosa serve'),
        h('ul', { class: 'kg-bullets' }, (T.benefits || []).map((b) => h('li', {}, b)))),
      h('div', { class: 'card' }, h('div', { class: 't-head' }, 'Le indicazioni'),
        h('dl', { class: 'kg-cues' }, ...['contract', 'relax', 'inhale', 'release'].flatMap((c) => [h('dt', {}, { contract: 'Contrai', relax: 'Rilassa', inhale: 'Inspira', release: 'Rilascia' }[c]), h('dd', {}, T.cues[c])]))),
      h('div', { class: 'card' }, h('div', { class: 't-head' }, 'Consigli'),
        h('ul', { class: 'kg-bullets' }, T.tips.map((b) => h('li', {}, b)))));
  };
  root.append(h('div', { class: 'stack', style: { marginTop: '8px' } },
    ui.segmented([{ value: 'm', label: 'Uomo' }, { value: 'f', label: 'Donna' }], sex, (v) => { sex = v; paint(); }),
    body,
    h('div', { class: 'card kg-safety-card' }, h('div', { class: 't-head' }, 'Note di sicurezza'), h('div', { style: { marginTop: '10px' } }, safetyList()))),
  h('div', { class: 'spacer' }));
  paint();
}

// ======================================================================
// Player
// ======================================================================

const LABEL_BIG = { prep: 'PREPARATI', rest: 'PAUSA' };

function player(root, routineId, reg) {
  const routine = KEGEL_ROUTINES.find((r) => r.id === routineId);
  if (!routine) { ui.setChrome({ title: 'Kegel', back: '#/kegel' }); root.append(ui.emptyState({ icon: 'heart', title: 'Allenamento non trovato', cta: { label: 'Torna a Kegel', href: '#/kegel' } })); return; }
  const k = kegelState();
  const level = k.level || 1;
  const phases = buildKegelPhases(routine.id, level, sexOf());
  const total = totalSec(phases);
  ui.setChrome({ title: routine.name, tabs: false, header: false });

  const S = { started: false, done: false, saved: false, timer: null, fig: null, figShown: false, startedAt: null };
  const el = {};
  const closeNow = () => router.navigate('#/kegel');

  router.setLeaveGuard(async () => {
    if (!S.started || S.done) return true;
    return ui.confirmDialog('Interrompere la sessione?', { okLabel: 'Interrompi', cancelLabel: 'Continua', danger: true });
  });
  reg.push(() => {
    if (S.started && !S.done && !S.saved) savePartial();
    S.timer?.destroy(); S.fig?.destroy();
    fx.wakeLock.release(); fx.stopSpeaking();
    router.setLeaveGuard(null);
  });

  function savePartial() {
    const st = S.timer?.state;
    if (!st || st.elapsedTotal < 60) return;
    const c = contractionsCount(phases.slice(0, st.index));
    if (c <= 0) return;
    S.saved = true;
    store.update('kegel', (d) => {
      d.logs = d.logs || [];
      d.logs.push({ id: store.uid(), date: ui.toISO(S.startedAt), startedAt: localISOTime(S.startedAt), routineId: routine.id, level, durationSec: Math.round(st.elapsedTotal), contractions: c, completed: false });
    });
  }

  // ---------- intro ----------
  const intro = h('div', { class: 'stack kg-intro' },
    h('div', { class: 'run-pre-top' }, h('button', { class: 'icon-btn', 'aria-label': 'Indietro', html: icon('chevron-left', 22), onClick: closeNow }), h('div', { class: 't-cap' }, `Livello ${level} · ${KEGEL_LEVELS[level].name}`)),
    h('h1', { class: 't-display' }, routine.name),
    h('div', { class: 'kg-intro-orb' }, h('div', { class: 'kg-orb-mini big', 'aria-hidden': 'true' })),
    h('div', { class: 'run-pre-stats' },
      h('div', {}, h('div', { class: 'run-pre-n t-num' }, ui.fmtDuration(total)), h('div', { class: 'run-tot-l' }, 'Durata')),
      h('div', {}, h('div', { class: 'run-pre-n t-num' }, String(contractionsCount(phases))), h('div', { class: 'run-tot-l' }, 'Contrazioni')),
      h('div', {}, h('div', { class: 'run-pre-n t-num' }, String(new Set(phases.map((p) => p.data.block)).size)), h('div', { class: 'run-tot-l' }, 'Esercizi'))),
    h('div', { class: 'run-notice' }, h('span', { html: icon('info', 20) }),
      h('div', {}, 'Mettiti comodo, respira normalmente e non contrarre glutei, addome o cosce. Non farlo mentre urini. Fermati se senti dolore.')),
    ui.button('Inizia', { icon: 'play', onClick: start }));
  root.append(intro);

  function buildUI() {
    ui.clear(root);
    const wrap = h('div', { class: 'kg-play' });
    el.root = wrap;
    el.block = h('div', { class: 'kg-block t-cap' });
    el.label = h('div', { class: 'kg-label' });
    el.count = h('div', { class: 'kg-count t-num' });
    el.orb = h('div', { class: 'kg-orb' }, h('div', { class: 'kg-orb-glow' }), h('div', { class: 'kg-orb-core' }), el.count);
    el.arc = null;
    el.rep = h('div', { class: 'kg-rep' });
    el.floors = h('div', { class: 'kg-floors', hidden: true }, [3, 2, 1].map((n) => h('div', { class: 'kg-floor', dataset: { f: n } }, String(n))));
    el.figBox = h('div', { class: 'kg-fig', hidden: true });
    el.bar = ui.progressBar(0);
    el.pause = h('button', { class: 'run-ctl run-ctl-main', 'aria-label': 'Pausa', html: icon('pause', 34), onClick: () => S.timer.toggle() });
    const C = 2 * Math.PI * 138;
    el.C = C;
    const ring = h('svg', { class: 'kg-ring', viewBox: '0 0 300 300', width: 300, height: 300 },
      h('circle', { cx: 150, cy: 150, r: 138, fill: 'none', stroke: 'rgba(255,255,255,.1)', 'stroke-width': 8 }),
      h('circle', { id: 'kg-arc', cx: 150, cy: 150, r: 138, fill: 'none', stroke: '#00E5FF', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-dasharray': C.toFixed(2), 'stroke-dashoffset': 0, transform: 'rotate(-90 150 150)' }));
    wrap.append(
      h('div', { class: 'run-top' },
        h('button', { class: 'icon-btn', 'aria-label': 'Chiudi', html: icon('close', 22), onClick: closeNow }),
        el.block, h('div', { style: { width: '44px' } })),
      el.label,
      h('div', { class: 'kg-stage' }, ring, el.orb, el.floors),
      el.rep,
      el.figBox,
      h('div', { class: 'run-bar' }, el.bar),
      h('div', { class: 'run-ctls' },
        h('button', { class: 'run-ctl', 'aria-label': 'Blocco precedente', html: icon('prev', 26), onClick: () => skipBlock(-1) }),
        el.pause,
        h('button', { class: 'run-ctl', 'aria-label': 'Salta blocco', html: icon('skip', 26), onClick: () => skipBlock(1) })));
    root.append(wrap);
    el.arc = wrap.querySelector('#kg-arc');
  }

  function skipBlock(dir) {
    const st = S.timer.state;
    const starts = blockStarts(phases);
    const cur = starts.filter((s) => s <= st.index).length - 1;
    const target = dir > 0 ? cur + 1 : (st.elapsedPhase > 3 || st.index > starts[cur] ? cur : cur - 1);
    if (target >= starts.length) { S.timer.goTo(phases.length - 1); return; }
    S.timer.goTo(starts[Math.max(0, target)]);
  }

  function setOrb(ph) {
    const inten = ph.data?.intensity ?? 0.55;
    const sec = ph.duration || 1;
    el.orb.style.setProperty('--dur', `${Math.max(0.25, sec)}s`);
    el.orb.style.setProperty('--s', String(inten));
    el.orb.classList.toggle('soft', ph.type === 'release' || ph.type === 'inhale');
    el.orb.classList.toggle('squeeze', ph.type === 'contract' || ph.type === 'hold');
  }

  function onPhase(ph) {
    const d = ph.data || {};
    el.root.dataset.type = ph.type;
    el.label.textContent = (LABEL_BIG[ph.type] || ph.label).toUpperCase();
    el.block.textContent = d.blockName ? `${d.blockName} · ${d.block}/${d.blocks}` : '';
    if (ph.type === 'prep') el.rep.textContent = 'Respira e rilassati';
    else if (ph.type === 'rest' && d.blockStart) el.rep.textContent = `Prossimo: ${d.blockName}`;
    else if (d.rep) el.rep.textContent = d.series && d.seriesCount > 1 ? `Serie ${d.series} di ${d.seriesCount} · ${d.rep} di ${d.reps}` : `Ripetizione ${d.rep} di ${d.reps}`;
    else el.rep.textContent = '';
    setOrb(ph);
    const isElev = d.ex === 'kegel-elevator' && ph.type !== 'rest' && ph.type !== 'prep';
    el.floors.hidden = !isElev;
    if (isElev) for (const f of el.floors.children) f.classList.toggle('on', Number(f.dataset.f) <= (d.floor || 0));
    const isBridge = d.ex === 'kegel-bridge' && ph.type !== 'prep';
    el.figBox.hidden = !isBridge;
    if (isBridge && !S.fig && !S.figShown) {
      S.figShown = true;
      try { S.fig = createFigure(el.figBox, 'glute-bridge', { size: 120, autoplay: false, ground: true }); } catch { /* optional */ }
    }
    if (S.fig) {
      try { if (isBridge) { ph.type === 'contract' ? S.fig.seek(1) : S.fig.seek(0); } } catch { /* optional */ }
    }
    if (d.vib) fx.vibrate(d.vib);
  }

  function onTick(st) {
    if (S.done || !st.phase) return;
    const ph = st.phase;
    el.count.textContent = String(Math.ceil(st.remaining ?? 0));
    const frac = ph.duration ? (st.remaining ?? 0) / ph.duration : 0;
    el.arc.setAttribute('stroke-dashoffset', (el.C * (1 - frac)).toFixed(2));
    el.bar.firstChild.style.width = `${Math.min(100, (st.elapsedTotal / total) * 100)}%`;
    el.pause.innerHTML = icon(st.running ? 'pause' : 'play', 34);
    el.pause.setAttribute('aria-label', st.running ? 'Pausa' : 'Riprendi');
    el.root.classList.toggle('paused', !st.running);
  }

  function start() {
    fx.unlock();
    fx.wakeLock.acquire();
    S.started = true;
    S.startedAt = new Date();
    buildUI();
    S.timer = createPhaseTimer({ phases, onTick, onPhase, onDone: finish, tickMs: 100 });
    S.timer.start();
  }

  function finish() {
    if (S.done) return;
    S.done = true;
    const dur = Math.round(S.timer.state.elapsedTotal);
    fx.wakeLock.release();
    const contractions = contractionsCount(phases);
    const date = ui.toISO(S.startedAt);
    let readyNow = false;
    store.update('kegel', (d) => {
      d.logs = d.logs || [];
      d.logs.push({ id: store.uid(), date, startedAt: localISOTime(S.startedAt), routineId: routine.id, level, durationSec: dur, contractions, completed: true });
      if (routine.id === 'daily') {
        d.sessionsAtLevel = (d.sessionsAtLevel || 0) + 1;
        d.daysAtLevel = d.daysAtLevel || [];
        if (!d.daysAtLevel.includes(date)) d.daysAtLevel.push(date);
      }
      readyNow = levelUpReady(d);
    });
    S.saved = true;
    try { stats.checkAchievements(); } catch { /* ignore */ }
    fx.speak('Sessione completata. Ottimo lavoro!');
    fx.vibrate([200, 80, 200]);
    router.setLeaveGuard(null);
    ui.setChrome({ title: 'Kegel', tabs: false, header: false });
    ui.clear(root);
    root.append(h('div', { class: 'stack kg-intro', style: { paddingTop: 'calc(24px + var(--safe-top))' } },
      h('div', { class: 'run-done-ico calm', html: icon('check', 34) }),
      h('h1', { class: 't-display' }, 'Sessione completata!'),
      h('div', { class: 'run-sum-grid' },
        h('div', {}, h('div', { class: 'run-sum-n t-num' }, ui.fmtClock(dur)), h('div', { class: 'run-tot-l' }, 'Durata')),
        h('div', {}, h('div', { class: 'run-sum-n t-num' }, String(contractions)), h('div', { class: 'run-tot-l' }, 'Contrazioni'))),
      readyNow ? h('div', { class: 'card kg-levelup' }, h('div', { class: 't-head' }, 'Livello superato?'), h('p', { class: 't-2', style: { marginTop: '4px' } }, 'Hai completato 10 sessioni su almeno 7 giorni: puoi passare al livello successivo dalla schermata Kegel.')) : null,
      ui.button('Fatto', { onClick: () => router.navigate('#/kegel', { replace: true }) })));
  }
}
