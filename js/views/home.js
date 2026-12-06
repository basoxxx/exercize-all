// home.js (P1): "Oggi" — greeting, activity rings, today's session, run/kegel cards, week strip,
// badges + install banners, quick actions and quick sessions.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';

const { h } = ui;
const INSTALL_KEY = 'ea-ui:install-hint-dismissed';
const RESUME_MAX_MS = 3 * 3600 * 1000;
const WD_LETTERS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

/** Call fn() and return its value, or `fb` if it throws / returns nullish (other packages may still be stubs). */
function safe(fn, fb) {
  try {
    const v = fn();
    return v ?? fb;
  } catch (e) {
    console.warn('[home]', e);
    return fb;
  }
}

/** Load sibling packages defensively: a broken module must not take the home screen down. */
async function loadDeps() {
  const [programs, stats, runs, figure, challenges] = await Promise.allSettled([
    import('../engine/programs.js'),
    import('../engine/stats.js'),
    import('../data/runs.js'),
    import('../figure/figure.js'),
    import('./challenges.js'),
  ]);
  const val = (r) => (r.status === 'fulfilled' ? r.value : {});
  return { programs: val(programs), stats: val(stats), runs: val(runs), figure: val(figure), challenges: val(challenges) };
}

function thumb(figure, exId, size) {
  if (!exId || typeof figure.figureThumb !== 'function') return '';
  return safe(() => figure.figureThumb(exId, { size }), '');
}

function greeting() {
  const hr = new Date().getHours();
  if (hr < 5) return 'Buonanotte';
  if (hr < 13) return 'Buongiorno';
  if (hr < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

function isStandalone() {
  return window.navigator.standalone === true || safe(() => window.matchMedia('(display-mode: standalone)').matches, false);
}

function isIOSSafari() {
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
  return iOS && !otherBrowser && /Safari/.test(ua);
}

function reminderDue(settings) {
  const r = settings?.reminder;
  if (!r?.time) return false;
  const [hh, mm] = String(r.time).split(':').map(Number);
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes() >= hh * 60 + (mm || 0);
}

function sumLogs(logs) {
  return logs.reduce((a, l) => ({ sec: a.sec + (Number(l.durationSec) || 0), kcal: a.kcal + (Number(l.kcal) || 0) }), { sec: 0, kcal: 0 });
}

function sessionStats(session) {
  const blocks = Array.isArray(session?.blocks) ? session.blocks : [];
  const main = blocks.filter((b) => b.type !== 'warmup' && b.type !== 'cooldown');
  const items = main.flatMap((b) => b.items || []);
  const first = (blocks.find((b) => b.type === 'main') || main[0] || blocks[0])?.items?.[0];
  return { count: items.length, firstEx: first?.exId || null };
}

// ----------------------------------------------------------------------
// sections
// ----------------------------------------------------------------------

function header(profile, streak) {
  const today = ui.todayISO();
  const name = (profile.name || '').trim();
  return h('header', { class: 'page-head' },
    h('div', { class: 'page-head-row' },
      h('div', { class: 'grow' },
        h('div', { class: 't-cap' }, ui.fmtDate(today, 'long')),
        h('h1', { class: 't-display page-title' }, name ? `Ciao, ${name}` : greeting())),
      h('a', {
        href: '#/progress', class: ['streak-chip', streak > 0 && 'on'], 'aria-label': `Serie di ${streak} giorni`,
        html: `${ui.icon('flame', 18)}<b class="t-num">${streak}</b>`,
      })));
}

function ringsCard(stats, settings, plan) {
  const r = safe(() => stats.todayRings(), null) || { values: [0, 0, 0], raw: {} };
  const values = Array.isArray(r.values) ? r.values.map((v) => Math.max(0, Number(v) || 0)) : [0, 0, 0];
  const raw = r.raw || {};
  const goals = settings.goals || { minutes: 30, kcal: 300, kegelPerDay: 1 };
  const kegelOn = settings.kegelEnabled !== false;
  const perWeek = plan?.daysPerWeek || 0;
  const pick = (...c) => { for (const x of c) if (Number.isFinite(Number(x))) return Math.round(Number(x)); return 0; };
  const minutes = pick(raw.minutes, values[0] * goals.minutes);
  const weekDone = pick(raw.weekDone, raw.weekSessions, raw.weekSessionsDone, values[1] * perWeek);
  const third = kegelOn
    ? pick(raw.kegel, raw.kegelToday, values[2] * goals.kegelPerDay)
    : pick(raw.kcal, values[2] * goals.kcal);
  const rows = [
    { cls: 'move', label: 'Movimento', val: minutes, goal: goals.minutes, unit: 'min' },
    { cls: 'train', label: 'Settimana', val: weekDone, goal: perWeek || '–', unit: 'sessioni' },
    kegelOn
      ? { cls: 'calm', label: 'Kegel', val: third, goal: goals.kegelPerDay, unit: 'oggi' }
      : { cls: 'calm', label: 'Energia', val: third, goal: goals.kcal, unit: 'kcal' },
  ];
  const ringsEl = ui.rings({ size: 148, stroke: 17, values });
  return h('section', { class: 'card rings-card tap', onClick: () => router.navigate('#/progress') },
    h('div', { class: 'rings-card-inner' },
      ringsEl,
      h('ul', { class: 'ring-legend' }, rows.map((x) => h('li', { class: `ring-leg ring-leg-${x.cls}` },
        h('span', { class: 'ring-leg-label' }, x.label),
        h('span', { class: 'ring-leg-val t-num' }, `${x.val}`, h('small', {}, `/${x.goal} ${x.unit}`)))))));
}

function heroCard({ tone = 'train', cap, title, meta, art, cta, secondary, pill, onClick }) {
  const artNode = art instanceof Node ? art : (art ? h('div', { html: art }) : null);
  return h('section', { class: ['hero', `hero-${tone}`, onClick && 'tap'], onClick },
    h('div', { class: 'hero-glow' }),
    h('div', { class: 'hero-top' }, h('span', { class: 'hero-cap' }, cap), pill ? h('span', { class: 'hero-pill' }, pill) : null),
    h('div', { class: 'hero-main' },
      artNode ? h('div', { class: 'hero-art' }, artNode) : null,
      h('h2', { class: 'hero-title' }, title)),
    meta ? h('div', { class: 'hero-meta' }, meta) : null,
    (cta || secondary) ? h('div', { class: 'hero-actions' }, cta, secondary) : null);
}

function metaLine(parts) {
  return parts.filter(Boolean).map((p, i) => [i ? h('span', { class: 'dot-sep' }) : null, h('span', {}, p)]);
}

function todayCard(ctx) {
  const { programs, figure, plan, settings } = ctx;
  const today = ui.todayISO();
  const go = (hash) => (e) => { e?.stopPropagation?.(); router.navigate(hash); };

  // 1. resumable session
  const active = store.get('activeSession');
  const at = active && Date.parse(active.savedAt || active.startedAt);
  if (active?.sid && Number.isFinite(at) && Date.now() - at < RESUME_MAX_MS) {
    const s = safe(() => programs.getSession?.(active.sid), null);
    return heroCard({
      tone: 'move', cap: 'In corso',
      title: s?.name || 'Allenamento in pausa',
      meta: metaLine([`Iniziato alle ${new Date(Date.parse(active.startedAt) || at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`, active.elapsedSec ? `${ui.fmtClock(active.elapsedSec)} svolti` : null]),
      art: thumb(figure, sessionStats(s).firstEx, 132),
      cta: ui.button('Riprendi allenamento', { icon: 'play', block: false, onClick: go(`#/workout/${active.sid}`) }),
      onClick: go(`#/workout/${active.sid}`),
    });
  }

  // 5. no plan
  if (!plan) {
    return heroCard({
      tone: 'train', cap: 'Inizia da qui',
      title: 'Crea il tuo piano',
      meta: 'Un programma su misura per obiettivo, livello e giorni disponibili.',
      art: thumb(figure, 'squat', 132),
      cta: ui.button('Crea il tuo piano', { icon: 'bolt', block: false, onClick: go('#/plan/setup') }),
      onClick: go('#/plan/setup'),
    });
  }

  // 2. a session to do today
  const session = safe(() => programs.todaySession(), null);
  if (session) {
    const st = sessionStats(session);
    const due = settings.reminder?.enabled && reminderDue(settings);
    const est = session.estMin || safe(() => programs.estimateMinutes?.(session), 0);
    return heroCard({
      tone: 'train', cap: session.deload ? 'Oggi · Scarico' : 'Allenamento di oggi',
      pill: due ? 'È ora di allenarti' : null,
      title: session.name || 'Allenamento',
      meta: metaLine([est ? `${Math.round(est)} min` : null, st.count ? `${st.count} ${ui.plural(st.count, 'esercizio', 'esercizi')}` : null, session.focus]),
      art: thumb(figure, st.firstEx, 140),
      cta: ui.button('Inizia', { icon: 'play', block: false, onClick: go(`#/workout/d-${today}`) }),
      onClick: go(`#/workout/d-${today}`),
    });
  }

  const info = safe(() => programs.dayInfo(today), null) || { status: 'none', logs: [] };
  const todayLogs = (store.get('workouts') || []).filter((w) => w.date === today);

  // 3. done today
  if (info.status === 'done' || todayLogs.some((w) => w.kind === 'plan')) {
    const logs = info.logs?.length ? info.logs : todayLogs;
    // feature the plan workout (not a later timer/quick session); its own duration/kcal, not the day's sum
    const last = [...logs].reverse().find((w) => w.kind === 'plan') || logs[logs.length - 1];
    const tot = sumLogs(last ? [last] : []);
    return heroCard({
      tone: 'calm', cap: 'Oggi',
      title: 'Completato',
      meta: metaLine([last?.name, tot.sec ? ui.fmtDuration(tot.sec) : null, tot.kcal ? `${Math.round(tot.kcal)} kcal` : null]),
      art: h('div', { class: 'hero-check', html: ui.icon('check', 40) }),
      cta: last?.id ? ui.button('Vedi riepilogo', { variant: 'secondary', block: false, onClick: go(`#/progress/history/${last.id}`) }) : null,
      secondary: ui.button('Piano', { variant: 'ghost', block: false, onClick: go('#/plan') }),
    });
  }

  // 4. rest day (or anything else: missed / none)
  const quick = safe(() => programs.quickSessions(), []);
  const stretch = quick.find((q) => q.id === 'stretch-8') || quick.find((q) => /stretch|mobil/i.test(`${q.id} ${q.focus}`));
  const next = safe(() => programs.upcoming?.(1), [])[0];
  return heroCard({
    tone: 'rest', cap: 'Oggi',
    title: 'Giorno di riposo',
    meta: stretch
      ? `Recupero attivo: prova “${stretch.name}” (${stretch.estMin} min) o una camminata leggera.`
      : 'Recupero attivo: un po’ di mobilità o una camminata leggera.',
    art: thumb(figure, 'child-pose', 132),
    cta: stretch
      ? ui.button(`${stretch.name}`, { icon: 'play', block: false, onClick: go(`#/workout/q-${stretch.id}`) })
      : ui.button('Camminata', { icon: 'run', block: false, onClick: go('#/run/free') }),
    secondary: ui.button('Allenati comunque', { variant: 'ghost', block: false, onClick: go(`#/workout/d-${today}`) }),
    pill: next?.date ? `Prossimo: ${ui.fmtDate(next.date, 'day')}` : null,
  });
}

function miniCard({ tone, iconName, cap, title, sub, right, onClick }) {
  return h('div', { class: ['mini', `mini-${tone}`, 'tap'], onClick, role: 'button', tabindex: '0' },
    h('div', { class: 'mini-icon', html: ui.icon(iconName, 24) }),
    h('div', { class: 'grow' },
      h('div', { class: 'mini-cap' }, cap),
      h('div', { class: 'mini-title' }, title),
      sub ? h('div', { class: 'mini-sub' }, sub) : null),
    right ?? h('span', { class: 'mini-go', html: ui.icon('chevron-right', 20) }));
}

function moduleCards(ctx) {
  const { runs, settings } = ctx;
  const out = [];
  const run = safe(() => runs.todayRun?.(), null);
  if (run) {
    out.push(miniCard({
      tone: 'run', iconName: 'run', cap: 'Corsa di oggi', title: run.name || 'Corsa',
      sub: run.totalSec ? ui.fmtDuration(run.totalSec) : null,
      onClick: () => router.navigate(`#/run/play/${run.programId}/${run.key}`),
    }));
  }
  if (settings.kegelEnabled !== false) {
    const today = ui.todayISO();
    const logs = store.get('kegel')?.logs || [];
    const done = logs.filter((l) => l.date === today && l.completed !== false).length;
    const goal = Math.max(1, settings.goals?.kegelPerDay || 1);
    const ok = done >= goal;
    out.push(miniCard({
      tone: 'kegel', iconName: 'drop', cap: 'Kegel', title: 'Sessione del giorno',
      sub: ok ? 'Obiettivo di oggi raggiunto' : `5 min · ${done}/${goal} ${ui.plural(goal, 'sessione', 'sessioni')} oggi`,
      right: h('span', { class: ['mini-count', ok && 'ok'], html: ok ? ui.icon('check', 18) : `<b class="t-num">${done}/${goal}</b>` }),
      onClick: () => router.navigate(ok ? '#/kegel' : '#/kegel/play/daily'),
    }));
  }
  return out.length ? h('div', { class: 'stack mini-stack' }, out) : null;
}

function weekStrip(ctx) {
  const { programs } = ctx;
  const today = ui.todayISO();
  const mon = ui.mondayOf(today);
  const runs = store.get('runs') || [];
  const days = [];
  let done = 0, planned = 0;
  for (let i = 0; i < 7; i++) {
    const iso = ui.addDays(mon, i);
    const info = safe(() => programs.dayInfo(iso), null) || { status: 'none' };
    if (info.status === 'done') done++;
    if (info.status === 'done' || info.status === 'planned' || info.status === 'missed') planned++;
    const ran = runs.some((r) => r.date === iso);
    days.push(h('button', {
      type: 'button',
      class: ['wday', `wday-${info.status || 'none'}`, iso === today && 'today', iso > today && 'future'],
      title: info.name || '',
      onClick: () => router.navigate(`#/plan/day/${iso}`),
    },
    h('span', { class: 'wday-l' }, WD_LETTERS[i]),
    h('span', { class: 'wday-n t-num', html: info.status === 'done' ? ui.icon('check', 16) : String(ui.parseISO(iso).getDate()) }),
    h('span', { class: ['wday-dot', ran && 'run'] })));
  }
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' },
      h('span', { class: 't-cap' }, 'Questa settimana'),
      planned ? h('span', { class: 'section-aside t-num' }, `${done}/${planned}`) : null,
      h('a', { href: '#/plan', class: 'section-link' }, 'Piano')),
    h('div', { class: 'week-strip' }, days));
}

function badgesBanner() {
  const unseen = store.get('achievements')?.unseen || [];
  if (!unseen.length) return null;
  const n = unseen.length;
  return h('a', { href: '#/progress/badges', class: 'banner banner-gold' },
    h('span', { class: 'banner-icon', html: ui.icon('trophy', 22) }),
    h('span', { class: 'grow' },
      h('b', {}, n === 1 ? 'Nuovo badge sbloccato!' : `${n} nuovi badge sbloccati!`),
      h('span', { class: 'banner-sub' }, 'Tocca per vederli')),
    h('span', { html: ui.icon('chevron-right', 20) }));
}

function installBanner() {
  let dismissed = false;
  try { dismissed = localStorage.getItem(INSTALL_KEY) === '1'; } catch { /* ignore */ }
  if (dismissed || isStandalone() || !isIOSSafari()) return null;
  const el = h('div', { class: 'banner banner-install', role: 'note' },
    h('span', { class: 'banner-icon', html: ui.icon('download', 22) }),
    h('span', { class: 'grow' },
      h('b', {}, 'Installa l\'app'),
      h('span', { class: 'banner-sub', html: `Tocca Condividi <span class="share-glyph">${ui.icon('upload', 15)}</span> → Aggiungi a Home` })),
    h('button', {
      type: 'button', class: 'banner-close', 'aria-label': 'Chiudi', html: ui.icon('close', 18),
      onClick: () => {
        try { localStorage.setItem(INSTALL_KEY, '1'); } catch { /* ignore */ }
        el.classList.add('out');
        setTimeout(() => el.remove(), 220);
      },
    }));
  return el;
}

const QUICK_ACTIONS = [
  { label: 'Corsa', icon: 'run', hash: '#/run', tone: 'move' },
  { label: 'Timer', icon: 'timer', hash: '#/timers', tone: 'train' },
  { label: 'Kegel', icon: 'drop', hash: '#/kegel', tone: 'calm' },
  { label: 'Esercizi', icon: 'bolt', hash: '#/library', tone: 'gold' },
];

function quickActions() {
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, 'Azioni rapide')),
    h('div', { class: 'qa-grid' }, QUICK_ACTIONS.map((a) => h('a', { href: a.hash, class: `qa qa-${a.tone}` },
      h('span', { class: 'qa-icon', html: ui.icon(a.icon, 24) }),
      h('span', { class: 'qa-label' }, a.label)))));
}

export const QUICK_TONES = ['move', 'train', 'calm', 'violet', 'gold', 'blue'];

/** Horizontal scroller of quick sessions (shared look with explore via CSS). */
export function quickScroller(list, figure) {
  return h('div', { class: 'hscroll' }, list.map((q, i) => h('a', {
    href: `#/workout/q-${q.id}`, class: `qs qs-${QUICK_TONES[i % QUICK_TONES.length]}`,
  },
  h('div', { class: 'qs-top' },
    h('span', { class: 'qs-time t-num' }, `${Math.round(q.estMin || 0)}`, h('small', {}, 'min')),
    h('span', { class: 'qs-play', html: ui.icon('play', 14) })),
  h('div', { class: 'qs-name' }, q.name),
  q.focus ? h('div', { class: 'qs-focus' }, q.focus) : null)));
}

function quickSessions(ctx) {
  const list = safe(() => ctx.programs.quickSessions(), []);
  if (!Array.isArray(list) || !list.length) return null;
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' },
      h('span', { class: 't-cap' }, 'Sessioni rapide'),
      h('a', { href: '#/explore', class: 'section-link' }, 'Tutte')),
    quickScroller(list, ctx.figure));
}

// ----------------------------------------------------------------------

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export async function render(container) {
  ui.setChrome({ title: 'Oggi', header: false, back: false });
  const deps = await loadDeps();
  const profile = store.get('profile') || {};
  const settings = store.get('settings') || {};
  const plan = store.get('plan');
  const ctx = { ...deps, profile, settings, plan };
  const streak = safe(() => deps.stats.dayStreak(), 0);

  const blocks = [
    header(profile, streak),
    installBanner(),
    badgesBanner(),
    todayCard(ctx),
    safe(() => deps.challenges.homeCards?.(), null),
    ringsCard(deps.stats, settings, plan),
    moduleCards(ctx),
    plan ? weekStrip(ctx) : null,
    quickActions(),
    quickSessions(ctx),
  ].filter(Boolean);
  const page = h('div', { class: 'page home' }, blocks);
  container.append(page);

  // Refresh when the day rolls over while the app stays open.
  const day = ui.todayISO();
  const onVis = () => {
    if (document.visibilityState === 'visible' && ui.todayISO() !== day) router.navigate('#/home', { replace: true });
  };
  document.addEventListener('visibilitychange', onVis);
  return () => document.removeEventListener('visibilitychange', onVis);
}
