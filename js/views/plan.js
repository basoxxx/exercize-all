// plan.js (P3): plan overview with calendar, setup wizard, day detail (§5.6).
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import * as programs from '../engine/programs.js';
import { sessionBlocksEl } from './player.js';

const { h } = ui;
const WD_LETTERS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const STATUS_LABEL = { done: 'Completato', planned: 'In programma', missed: 'Saltato', rest: 'Riposo', none: 'Nessun piano' };
const GOAL_ICON = { lose: 'flame', abs: 'bolt', arms: 'trophy', strength: 'star', mobility: 'heart' }; // same as onboarding
const GOAL_DESC = {
  lose: 'Circuiti e HIIT per bruciare e definire',
  abs: 'Core forte e vita più stretta',
  arms: 'Petto, spalle, schiena e braccia',
  strength: 'Forza a corpo libero su tutto il corpo',
  mobility: 'Flessibilità, postura e schiena sana',
};
const LEVEL_DESC = {
  beg: 'Meno di 5 piegamenti / fermo da tempo',
  int: '10–20 piegamenti, mi alleno ogni tanto',
  adv: 'Più di 20 piegamenti, mi alleno regolarmente',
};
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container, params) {
  const [sub, arg] = params.path || [];
  if (sub === 'setup') return renderSetup(container);
  if (sub === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(arg || '')) return renderDay(container, arg);
  return renderOverview(container);
}

// ======================================================================
// Overview
// ======================================================================
let monthCursor = null; // 'YYYY-MM-01'

function weekIndexOf(plan, iso) {
  return Math.floor(Math.max(0, ui.diffDays(plan.startDate || iso, iso)) / 7) + 1;
}

function dotsFor(iso, info, ctx) {
  const dots = [];
  if (info.status === 'done') dots.push('done');
  else if (info.status === 'planned') dots.push('planned');
  else if (info.status === 'missed') dots.push('missed');
  if (ctx.runDates.has(iso)) dots.push('run');
  else if (ctx.runPlan?.programId && (ctx.runPlan.weekdays || []).includes(ui.weekdayIdx(iso)) && iso >= ctx.today) dots.push('run-planned');
  if (ctx.kegelDates.has(iso)) dots.push('kegel');
  return h('span', { class: 'plan-dots' }, dots.map((d) => h('i', { class: `plan-dot plan-dot-${d}` })));
}

function calendarCtx() {
  const runs = store.get('runs') || [];
  const kegel = store.get('kegel') || {};
  return {
    today: ui.todayISO(),
    runDates: new Set(runs.map((r) => r.date)),
    runPlan: store.get('runPlan'),
    kegelDates: new Set((kegel.logs || []).map((l) => l.date)),
  };
}

function weekStrip(ctx) {
  const mon = ui.mondayOf(ctx.today);
  return h('div', { class: 'plan-week' }, Array.from({ length: 7 }, (_, i) => {
    const iso = ui.addDays(mon, i);
    const info = programs.dayInfo(iso);
    return h('a', { href: `#/plan/day/${iso}`, class: ['plan-pill', `is-${info.status}`, iso === ctx.today && 'is-today'] },
      h('span', { class: 'plan-pill-wd' }, WD_LETTERS[i]),
      h('span', { class: 'plan-pill-n t-num' }, String(ui.parseISO(iso).getDate())),
      dotsFor(iso, info, ctx));
  }));
}

function monthCalendar(ctx) {
  const wrap = h('div', { class: 'card plan-cal' });
  const paint = () => {
    ui.clear(wrap);
    const first = monthCursor;
    const d0 = ui.parseISO(first);
    const title = `${MONTHS[d0.getMonth()]} ${d0.getFullYear()}`;
    const shift = (n) => { const d = ui.parseISO(monthCursor); d.setMonth(d.getMonth() + n, 1); monthCursor = ui.toISO(d); paint(); };
    wrap.append(h('div', { class: 'plan-cal-head' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Mese precedente', html: ui.icon('chevron-left', 22), onClick: () => shift(-1) }),
      h('div', { class: 'plan-cal-title' }, title),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Mese successivo', html: ui.icon('chevron-right', 22), onClick: () => shift(1) })));
    const grid = h('div', { class: 'plan-cal-grid' }, ui.WEEKDAYS_SHORT.map((w) => h('div', { class: 'plan-cal-wd' }, w[0])));
    const start = ui.mondayOf(first);
    const month = d0.getMonth();
    const nextMonth = new Date(d0.getFullYear(), month + 1, 1, 12);
    const end = ui.addDays(ui.mondayOf(ui.toISO(nextMonth)), ui.weekdayIdx(ui.toISO(nextMonth)) === 0 ? 0 : 7);
    for (let iso = start; iso < end; iso = ui.addDays(iso, 1)) {
      const inMonth = ui.parseISO(iso).getMonth() === month;
      if (!inMonth) { grid.append(h('div', { class: 'plan-cal-day is-out' })); continue; }
      const info = programs.dayInfo(iso);
      grid.append(h('a', { href: `#/plan/day/${iso}`, class: ['plan-cal-day', `is-${info.status}`, iso === ctx.today && 'is-today'], dataset: { date: iso, status: info.status } },
        h('span', { class: 'plan-cal-n' }, String(ui.parseISO(iso).getDate())),
        dotsFor(iso, info, ctx)));
    }
    wrap.append(grid, h('div', { class: 'plan-legend' },
      h('span', {}, h('i', { class: 'plan-dot plan-dot-done' }), 'Fatto'),
      h('span', {}, h('i', { class: 'plan-dot plan-dot-planned' }), 'Previsto'),
      h('span', {}, h('i', { class: 'plan-dot plan-dot-missed' }), 'Saltato'),
      h('span', {}, h('i', { class: 'plan-dot plan-dot-run' }), 'Corsa'),
      h('span', {}, h('i', { class: 'plan-dot plan-dot-kegel' }), 'Kegel')));
  };
  paint();
  return wrap;
}

function downloadICS(plan) {
  const time = store.get('settings')?.reminder?.time || '18:30';
  const text = programs.exportICS(plan, time);
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: 'exercize-all-allenamenti.ics' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  ui.toast('File calendario scaricato: aprilo per aggiungere gli allenamenti', { type: 'success', ms: 3600 });
}

function renderOverview(container) {
  ui.setChrome({ title: 'Piano' });
  const plan = store.get('plan');
  if (!plan) {
    container.append(h('div', { class: 'section' }, ui.emptyState({
      icon: 'calendar', title: 'Nessun piano attivo',
      text: 'Scegli obiettivo, livello e giorni: creiamo un programma su misura che progredisce con te.',
      cta: { label: 'Crea il tuo piano', href: '#/plan/setup' },
    })));
    return;
  }
  const ctx = calendarCtx();
  if (!monthCursor) monthCursor = ctx.today.slice(0, 8) + '01';
  const progress = store.get('progress') || {};
  const deload = (progress.deloadRemaining || 0) > 0;
  const week = weekIndexOf(plan, ctx.today);
  const weekDone = Array.from({ length: 7 }, (_, i) => programs.dayInfo(ui.addDays(ui.mondayOf(ctx.today), i))).filter((d) => d.status === 'done' && d.logs.some((l) => l.kind === 'plan')).length;

  container.append(h('div', { class: 'plan-hero' },
    h('div', { class: 'plan-hero-top' },
      h('span', { class: 'plan-hero-ic', html: ui.icon(GOAL_ICON[plan.goal] || 'bolt', 26) }),
      deload ? h('span', { class: 'plan-badge' }, 'Settimana di scarico') : null),
    h('div', { class: 't-cap plan-hero-cap' }, `Settimana ${plan.startDate > ctx.today ? 0 : week}`),
    h('h1', { class: 't-title plan-hero-title' }, programs.GOALS[plan.goal] || 'Il tuo piano'),
    h('div', { class: 'plan-hero-meta' }, `${programs.LEVELS[plan.level] || ''} · ${plan.daysPerWeek} giorni · ${plan.sessionMinutes} min`),
    h('div', { class: 'plan-hero-progress' },
      h('div', { class: 'plan-hero-num t-num' }, `${Math.min(weekDone, plan.daysPerWeek)}`, h('span', {}, `/${plan.daysPerWeek}`)),
      h('div', { class: 'plan-hero-label' }, 'allenamenti questa settimana'))));

  container.append(h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Questa settimana'), weekStrip(ctx)));
  container.append(h('div', { class: 'section' }, monthCalendar(ctx)));

  const next = programs.upcoming(5);
  if (next.length) {
    const list = h('div', { class: 'list' }, next.map((u) => {
      const d = ui.parseISO(u.date);
      return ui.listRow({
        title: u.name,
        subtitle: `${cap(ui.fmtDate(u.date, 'long'))}${u.estMin ? ` · ${u.estMin} min` : ''}`,
        left: h('div', { class: ['plan-datechip', u.date === ctx.today && 'is-today'] },
          h('span', {}, ui.WEEKDAYS_SHORT[ui.weekdayIdx(u.date)]), h('b', { class: 't-num' }, String(d.getDate()))),
        onClick: () => router.navigate(`#/plan/day/${u.date}`),
      });
    }));
    container.append(h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Prossimi allenamenti'), list));
  }

  container.append(h('div', { class: 'section stack' },
    ui.button('Modifica piano', { variant: 'secondary', icon: 'edit', onClick: () => router.navigate('#/plan/setup') }),
    (() => { const b = ui.button('Aggiungi promemoria al Calendario', { variant: 'secondary', icon: 'calendar', onClick: () => downloadICS(plan) }); b.classList.add('plan-ics-btn'); return b; })(),
    h('p', { class: 'plan-note t-3' }, 'Il file .ics aggiunge gli allenamenti ricorrenti al Calendario di iPhone con un avviso 10 minuti prima.')));
}

// ======================================================================
// Setup wizard
// ======================================================================
const STEPS = ['goal', 'level', 'days', 'weekdays', 'duration', 'reminder', 'summary'];

function renderSetup(container) {
  const plan = store.get('plan');
  const profile = store.get('profile') || {};
  const settings = store.get('settings') || {};
  const st = {
    step: 0,
    goal: plan?.goal || profile.goal || 'strength',
    level: plan?.level || profile.level || 'beg',
    days: plan?.daysPerWeek || 3,
    weekdays: plan?.weekdays ? [...plan.weekdays] : [...programs.DEFAULT_WEEKDAYS[3]],
    minutes: plan?.sessionMinutes || 30,
    reminder: !!settings.reminder?.enabled,
    time: settings.reminder?.time || '18:30',
  };
  const editing = !!plan;
  const body = h('div', { class: 'plan-wiz-body' });
  const dots = h('div', { class: 'plan-wiz-dots' }, STEPS.map(() => h('i')));
  const footer = h('div', { class: 'plan-wiz-foot' });
  container.append(h('div', { class: 'plan-wiz' }, dots, body, footer));

  const goStep = (n) => { st.step = Math.max(0, Math.min(STEPS.length - 1, n)); paint(); };
  const backFn = () => { if (st.step > 0) goStep(st.step - 1); else router.back(); };

  function choiceCards(options, value, onPick) {
    return h('div', { class: 'plan-choices' }, options.map((o) => h('button', {
      type: 'button', class: ['plan-choice', o.value === value && 'active'],
      onClick: () => { onPick(o.value); },
    }, o.icon ? h('span', { class: 'plan-choice-ic', html: ui.icon(o.icon, 26) }) : null,
    h('span', { class: 'plan-choice-text' }, h('b', {}, o.label), o.desc ? h('span', {}, o.desc) : null),
    h('span', { class: 'plan-choice-check', html: ui.icon('check', 20) }))));
  }

  function paint() {
    ui.setChrome({ title: editing ? 'Modifica piano' : 'Crea il tuo piano', tabs: false, back: backFn });
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i <= st.step));
    ui.clear(body); ui.clear(footer);
    const key = STEPS[st.step];
    let canNext = true;
    const title = (t, sub) => body.append(h('h1', { class: 't-title plan-wiz-title' }, t), sub ? h('p', { class: 't-2 plan-wiz-sub' }, sub) : '');
    if (key === 'goal') {
      title('Qual è il tuo obiettivo?', 'Il piano cambia tipo di sessioni in base all\'obiettivo.');
      body.append(choiceCards(Object.entries(programs.GOALS).map(([value, label]) => ({ value, label, desc: GOAL_DESC[value], icon: GOAL_ICON[value] })), st.goal,
        (v) => { st.goal = v; goStep(st.step + 1); }));
    } else if (key === 'level') {
      title('Qual è il tuo livello?', 'Scegli con onestà: l\'app adatta i carichi dopo ogni allenamento.');
      body.append(choiceCards(Object.entries(programs.LEVELS).map(([value, label]) => ({ value, label, desc: LEVEL_DESC[value] })), st.level,
        (v) => { st.level = v; goStep(st.step + 1); }));
    } else if (key === 'days') {
      title('Quanti giorni a settimana?', 'Meglio pochi giorni costanti che tanti saltati.');
      body.append(h('div', { class: 'plan-wiz-center' }, ui.stepper({
        value: st.days, min: 2, max: 6, format: (v) => `${v}`,
        onChange: (v) => { st.days = v; st.weekdays = [...programs.DEFAULT_WEEKDAYS[v]]; daysLabel.textContent = ui.plural(v, 'giorno', 'giorni') + ' a settimana'; },
      })));
      const daysLabel = h('div', { class: 't-2 t-center' }, ui.plural(st.days, 'giorno', 'giorni') + ' a settimana');
      body.append(daysLabel);
    } else if (key === 'weekdays') {
      title('In quali giorni?', `Seleziona esattamente ${st.days} giorni.`);
      const count = h('div', { class: 'plan-wd-count t-2' });
      const upd = () => {
        const ok = st.weekdays.length === st.days;
        count.textContent = `${st.weekdays.length} di ${st.days} selezionati`;
        count.classList.toggle('ok', ok);
        nextBtn.disabled = !ok;
      };
      body.append(ui.chips(ui.WEEKDAYS.map((label, value) => ({ value, label })), st.weekdays, (v) => { st.weekdays = v.sort((a, b) => a - b); upd(); }, { multi: true }), count);
      canNext = st.weekdays.length === st.days;
      queueMicrotask(upd);
    } else if (key === 'duration') {
      title('Quanto tempo per sessione?', 'Riscaldamento e defaticamento inclusi.');
      body.append(choiceCards([20, 30, 45].map((v) => ({ value: v, label: `${v} minuti`, desc: v === 20 ? 'Rapido ed efficace' : v === 30 ? 'Il giusto equilibrio' : 'Allenamento completo', icon: 'timer' })), st.minutes,
        (v) => { st.minutes = v; goStep(st.step + 1); }));
    } else if (key === 'reminder') {
      title('Promemoria', 'Ti ricordiamo l\'allenamento nei giorni previsti.');
      const timeField = ui.field({ label: 'Orario', type: 'time', value: st.time, onInput: (v) => { st.time = v || '18:30'; } });
      timeField.hidden = !st.reminder;
      body.append(h('div', { class: 'card stack' },
        ui.toggle({ label: 'Attiva promemoria', value: st.reminder, onChange: async (v) => {
          st.reminder = v; timeField.hidden = !v;
          if (v) {
            const r = await fx.requestNotifyPermission();
            if (r === 'denied') ui.toast('Notifiche bloccate: useremo il promemoria in app e il Calendario', { ms: 3600 });
          }
        } }),
        timeField),
        h('p', { class: 'plan-note t-3' }, 'Su iPhone le notifiche arrivano solo con l\'app installata nella Home e aperta di recente. Puoi anche aggiungere gli allenamenti al Calendario dalla pagina Piano.'));
    } else if (key === 'summary') {
      const preview = buildPlan(st);
      title('Il tuo piano', `${programs.GOALS[st.goal]} · ${programs.LEVELS[st.level]}`);
      body.append(h('div', { class: 'plan-sum-chips' },
        h('span', { class: 'tag' }, `${st.days} giorni`), h('span', { class: 'tag' }, st.weekdays.map((d) => ui.WEEKDAYS_SHORT[d]).join(' · ')),
        h('span', { class: 'tag' }, `${st.minutes} min`), st.reminder ? h('span', { class: 'tag' }, `Promemoria ${st.time}`) : null));
      const list = h('div', { class: 'list' }, preview.rotation.map((id, i) => {
        const t = preview.templates[id];
        const n = (t.main || []).length;
        return ui.listRow({
          title: t.name,
          subtitle: `${t.focus} · ${n} esercizi`,
          left: h('div', { class: 'plan-datechip' }, h('span', {}, 'Giorno'), h('b', { class: 't-num' }, String(i + 1))),
          right: null,
        });
      }));
      body.append(h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Rotazione delle sessioni'), list));
      if (editing) body.append(h('p', { class: 'plan-note t-3' }, 'I tuoi progressi sugli esercizi vengono mantenuti.'));
    }
    const nextBtn = ui.button(key === 'summary' ? 'Salva piano' : 'Avanti', { icon: key === 'summary' ? 'check' : undefined, onClick: () => {
      if (key === 'summary') save(); else goStep(st.step + 1);
    } });
    nextBtn.disabled = !canNext;
    footer.append(nextBtn);
  }

  function buildPlan(s) {
    return programs.generatePlan({
      goal: s.goal, level: s.level, daysPerWeek: s.days, weekdays: s.weekdays, sessionMinutes: s.minutes,
      equipment: (store.get('profile') || {}).equipment, startDate: ui.todayISO(),
    });
  }

  function save() {
    const p = buildPlan(st);
    programs.savePlan(p);
    store.update('settings', (d) => { d.reminder = { ...(d.reminder || {}), enabled: !!st.reminder, time: st.time || '18:30' }; });
    ui.toast('Piano salvato', { type: 'success' });
    router.navigate('#/plan', { replace: true });
  }

  paint();
}

// ======================================================================
// Day detail
// ======================================================================
function renderDay(container, iso) {
  const today = ui.todayISO();
  ui.setChrome({ title: cap(ui.fmtDate(iso, 'long')), back: true });
  const plan = store.get('plan');
  const info = programs.dayInfo(iso);
  const status = info.status;
  const statusIcon = { done: 'check', planned: 'calendar', missed: 'close', rest: 'heart', none: 'info' }[status];
  container.append(h('div', { class: ['plan-day-status', `is-${status}`] },
    h('span', { class: 'plan-day-ic', html: ui.icon(statusIcon, 22) }),
    h('div', {}, h('div', { class: 'plan-day-label' }, STATUS_LABEL[status] + (iso === today ? ' · oggi' : '')),
      info.name ? h('div', { class: 't-2' }, info.name + (info.estMin ? ` · ${info.estMin} min` : '')) : null)));

  if (!plan) {
    container.append(h('div', { class: 'section' }, ui.emptyState({ icon: 'calendar', title: 'Nessun piano', text: 'Crea un piano per vedere gli allenamenti in calendario.', cta: { label: 'Crea il tuo piano', href: '#/plan/setup' } })));
  } else if (status !== 'done') {
    const isRest = status === 'rest';
    const session = programs.getSession(`d-${isRest ? today : iso}`);
    if (isRest) {
      container.append(h('p', { class: 't-2 plan-day-text' }, iso === today
        ? 'Oggi è giorno di riposo: recupero attivo, una camminata o una sessione di mobilità leggera.'
        : 'Giorno di riposo. Il recupero è parte dell\'allenamento.'));
    }
    if (session) {
      const startToday = status === 'planned' && iso === today;
      const label = startToday ? 'Inizia' : 'Allenati oggi comunque';
      const sid = `d-${today}`;
      const todaySes = startToday ? session : programs.getSession(sid);
      container.append(h('div', { class: 'section' },
        h('span', { class: 't-cap' }, isRest ? 'Prossimo allenamento' : (session.deload ? 'Sessione · scarico' : 'Sessione')),
        h('h2', { class: 't-title plan-day-name' }, session.name),
        h('div', { class: 't-2' }, `${session.focus} · ${session.estMin} min`)));
      container.append(sessionBlocksEl(session));
      const cta = h('div', { class: 'wk-cta stack' },
        ui.button(label, { icon: 'play', variant: startToday ? 'primary' : (iso >= today || status === 'missed' ? 'primary' : 'secondary'), onClick: () => router.navigate(`#/workout/${sid}`) }));
      if (!startToday && todaySes && todaySes.name !== session.name) cta.append(h('p', { class: 'plan-note t-3' }, `Oggi faresti: ${todaySes.name} (la prossima sessione della rotazione).`));
      container.append(cta);
    }
  }

  if (info.logs.length) {
    container.append(h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Registrato in questo giorno'),
      h('div', { class: 'list' }, info.logs.map((l) => ui.listRow({
        title: l.name || 'Allenamento',
        subtitle: `${ui.fmtDuration(l.durationSec || 0)}${l.kcal ? ` · ${l.kcal} kcal` : ''}`,
        left: h('span', { class: 'plan-log-ic', html: ui.icon('check', 20) }),
        onClick: () => router.navigate(`#/progress/history/${l.id}`),
      })))));
  }
}
