// run.js (P4): run hub, programs, run player (phase timer / stopwatch + GPS), manual log, history.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import { createPhaseTimer, createStopwatch } from '../core/clock.js';
import { createFigure } from '../figure/figure.js';
import * as stats from '../engine/stats.js';
import { RUN_PROGRAMS, RUNP, sessionKeys, nextRunKey, buildRunPhases, runSummary, parseKey } from '../data/runs.js';

const { h, icon } = ui;

// ======================================================================
// Helpers
// ======================================================================

const runPlan = () => ({ programId: null, weekdays: [], startedAt: null, completed: {}, ...(store.get('runPlan') || {}) });
const allRuns = () => store.get('runs') || [];
const sortedRuns = () => [...allRuns()].sort((a, b) => (b.startedAt || b.date || '').localeCompare(a.startedAt || a.date || ''));
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function localISOTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Split a formatted "3,42 km" / "6:12 /km" into [value, unit]. */
function splitUnit(str) {
  const i = String(str).indexOf(' ');
  return i < 0 ? [str, ''] : [str.slice(0, i), str.slice(i + 1)];
}
const paceStr = (sec) => (sec > 0 && Number.isFinite(sec) ? splitUnit(ui.fmtPace(sec)) : ['–:–', splitUnit(ui.fmtPace(0))[1]]);

function haversine(a, b) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

const NUMW = ['zero', 'un', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci'];
function paceSay(sec) {
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m} ${m === 1 ? 'minuto' : 'minuti'}${r ? ` e ${r}` : ''}`;
}
function kmSay(km, avgSec) {
  const w = String(NUMW[km] ?? km);
  const head = km === 1 ? 'Un chilometro' : `${w.charAt(0).toUpperCase()}${w.slice(1)} chilometri`;
  return `${head}. Passo medio ${paceSay(avgSec)}.`;
}

/** Normalise a lat/lon track into an SVG polyline sketch. */
function routeSvg(track, { w = 320, h: hh = 180, pad = 14 } = {}) {
  if (!track || track.length < 2) return null;
  const lat0 = track.reduce((s, p) => s + p[0], 0) / track.length;
  const k = Math.cos(lat0 * Math.PI / 180);
  const pts = track.map(([la, lo]) => [lo * k, -la]);
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const sc = Math.min((w - 2 * pad) / (maxX - minX || 1e-9), (hh - 2 * pad) / (maxY - minY || 1e-9));
  const ox = (w - (maxX - minX) * sc) / 2; const oy = (hh - (maxY - minY) * sc) / 2;
  const mapped = pts.map(([x, y]) => [ox + (x - minX) * sc, oy + (y - minY) * sc]);
  const poly = mapped.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const [sx, sy] = mapped[0]; const [ex, ey] = mapped[mapped.length - 1];
  return h('svg', { class: 'run-route', viewBox: `0 0 ${w} ${hh}`, width: '100%', role: 'img', 'aria-label': 'Percorso' },
    h('polyline', { points: poly, fill: 'none', stroke: '#C6FF3D', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    h('circle', { cx: sx, cy: sy, r: 6, fill: '#00E5FF' }),
    h('circle', { cx: ex, cy: ey, r: 6, fill: '#FA114F' }));
}

/** Progress ring (single arc). */
function ringSvg(frac, { size = 96, stroke = 10, color = 'url(#rg)', track = 'rgba(255,255,255,.2)', from = '#A6FF00', to = '#D7FF5C', gid = 'rg' } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  return h('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, class: 'run-ring' },
    h('defs', {}, h('linearGradient', { id: gid, x1: 0, y1: 0, x2: 1, y2: 1 },
      h('stop', { offset: 0, 'stop-color': from }), h('stop', { offset: 1, 'stop-color': to }))),
    h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: track, 'stroke-width': stroke }),
    h('circle', {
      class: 'run-ring-arc', cx: size / 2, cy: size / 2, r, fill: 'none', stroke: color === 'url(#rg)' ? `url(#${gid})` : color,
      'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-dasharray': c.toFixed(2),
      'stroke-dashoffset': (c * (1 - f)).toFixed(2), transform: `rotate(-90 ${size / 2} ${size / 2})`,
    }));
}

function metric(label, id) {
  return h('div', { class: 'run-metric' },
    h('div', { class: 'run-metric-val t-num' }, h('span', { id }, '–'), h('small', { id: `${id}-u` })),
    h('div', { class: 'run-metric-lab' }, label));
}

const FEEL = [{ value: 1, label: 'Faticosa' }, { value: 2, label: 'Bene' }, { value: 3, label: 'Ottima' }];
const FEEL_LABEL = { 1: 'Faticosa', 2: 'Bene', 3: 'Ottima' };

function runKcal({ durationSec, distanceM, programId, key }) {
  let met = 8;
  if (programId && key) {
    const p = RUNP[programId];
    const { week } = parseKey(key);
    const sum = runSummary(p?.sessions[key] || []);
    if (programId === 'c25k' && week < 4 && sum.walkSec > sum.runSec) met = 6;
  }
  try { return stats.kcalFor({ met, durationSec, distanceM, kind: 'run' }) || 0; } catch { return 0; }
}

function saveRun(log) {
  store.update('runs', (d) => { d.push(log); });
  if (log.kind === 'program' && log.programId && log.key) {
    store.update('runPlan', (rp) => {
      rp.completed = rp.completed || {};
      rp.completed[log.key] = log.id;
      if (!rp.programId) { rp.programId = log.programId; rp.startedAt = rp.startedAt || log.date; }
    });
  }
  try { stats.checkAchievements(); } catch { /* ignore */ }
}

// ======================================================================
// GPS tracker
// ======================================================================

/** createGpsTracker({onUpdate, onKm}) → {start(), pause(), resume(), stop(), state}.
 *  Filters: accuracy ≤ 30 m, step ≥ max(3, acc*0.3), speed ≤ 8 m/s. Distance uses fix timestamps. */
export function createGpsTracker({ onUpdate, onKm } = {}) {
  const state = { distanceM: 0, lastPaceSecKm: null, accuracy: null, points: [], splits: [], status: 'off', activeSec: 0 };
  let watchId = null;
  let paused = false;
  let last = null; // {p:[lat,lon], t:ms}
  let win = [];    // [{t, d}]
  let nextKm = 1000;
  let lastSplitT = 0;
  const emit = () => { try { onUpdate?.(state); } catch (e) { console.warn(e); } };

  function onFix(pos) {
    if (paused) return;
    const c = pos.coords;
    const acc = Number.isFinite(c.accuracy) ? c.accuracy : 999;
    state.accuracy = acc;
    if (acc > 30) { if (state.status !== 'ok') state.status = 'searching'; emit(); return; }
    const t = pos.timestamp || Date.now();
    const p = [c.latitude, c.longitude];
    state.status = 'ok';
    if (!last) {
      last = { p, t };
      win = [{ t, d: state.distanceM }];
      state.points.push(p);
      emit();
      return;
    }
    const d = haversine(last.p, p);
    const dt = (t - last.t) / 1000;
    if (d < Math.max(3, acc * 0.3)) { emit(); return; }
    if (dt <= 0 || d / dt > 8) { emit(); return; }
    const prevD = state.distanceM;
    const prevAct = state.activeSec;
    state.distanceM += d;
    state.activeSec += dt;
    last = { p, t };
    // 1 km crossings
    while (state.distanceM >= nextKm) {
      const frac = (nextKm - prevD) / (state.distanceM - prevD);
      const tc = prevAct + frac * dt;
      const split = tc - lastSplitT;
      lastSplitT = tc;
      state.splits.push(Math.round(split));
      const km = nextKm / 1000;
      nextKm += 1000;
      try { onKm?.(km, Math.round(split), tc / km); } catch (e) { console.warn(e); }
    }
    // pace window (30 s)
    win.push({ t, d: state.distanceM });
    while (win.length > 1 && t - win[0].t > 30000) win.shift();
    const dd = state.distanceM - win[0].d;
    const wt = (t - win[0].t) / 1000;
    state.lastPaceSecKm = dd >= 10 && wt > 0 ? (wt / dd) * 1000 : null;
    // track downsampling
    const tp = state.points[state.points.length - 1];
    if (!tp || haversine(tp, p) >= 15) {
      state.points.push(p);
      if (state.points.length > 300) state.points = state.points.filter((_, i) => i % 2 === 0 || i === state.points.length - 1);
    }
    emit();
  }

  function onErr(err) {
    if (err && err.code === 1) {
      state.status = 'denied';
      stopWatch();
    } else if (state.status !== 'ok') state.status = 'unavailable';
    emit();
  }
  function stopWatch() {
    if (watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  return {
    state,
    start() {
      if (!('geolocation' in navigator)) { state.status = 'unavailable'; emit(); return; }
      state.status = 'searching';
      paused = false;
      emit();
      watchId = navigator.geolocation.watchPosition(onFix, onErr, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
    },
    pause() { paused = true; },
    resume() { paused = false; last = null; win = []; state.lastPaceSecKm = null; },
    stop() { stopWatch(); paused = true; if (state.status !== 'denied' && state.status !== 'unavailable') state.status = 'off'; },
  };
}

const GPS_TEXT = {
  off: 'GPS spento',
  searching: 'Ricerca segnale GPS…',
  ok: 'GPS attivo',
  denied: 'Permesso negato: attivalo in Impostazioni > Privacy > Localizzazione',
  unavailable: 'GPS non disponibile',
};

// ======================================================================
// Entry
// ======================================================================

export function render(container, params) {
  const [sub, a, b] = params.path;
  const reg = { cleanups: [] };
  const cleanup = () => { for (const f of reg.cleanups.splice(0).reverse()) { try { f(); } catch (e) { console.warn(e); } } };
  const wrapper = h('div', { class: 'run-view' });
  container.append(wrapper);
  if (!sub) hub(wrapper);
  else if (sub === 'program') programView(wrapper, a);
  else if (sub === 'play') player(wrapper, { mode: 'program', programId: a, key: b }, reg);
  else if (sub === 'free') player(wrapper, { mode: 'free' }, reg);
  else if (sub === 'add') addRun(wrapper);
  else if (sub === 'log') (a ? logDetail(wrapper, a) : logList(wrapper));
  else router.navigate('#/run', { replace: true });
  return cleanup;
}

// ======================================================================
// Hub
// ======================================================================

function kmSince(isoFrom) {
  return allRuns().filter((r) => r.date >= isoFrom).reduce((s, r) => s + (r.distanceM || 0), 0);
}

function runRow(r) {
  const prog = r.programId ? RUNP[r.programId] : null;
  const title = r.kind === 'manual' ? 'Corsa manuale' : prog ? `${prog.name}` : 'Corsa libera';
  const bits = [ui.fmtDate(r.date, 'short'), ui.fmtDuration(r.durationSec)];
  if (r.avgPaceSecKm) bits.push(ui.fmtPace(r.avgPaceSecKm));
  return ui.listRow({
    title, subtitle: bits.join(' · '),
    right: h('span', { class: 't-num', style: { color: 'var(--text)', fontSize: '17px' } }, r.distanceM ? ui.fmtDist(r.distanceM) : '–'),
    onClick: () => router.navigate(`#/run/log/${r.id}`),
  });
}

function hub(root) {
  ui.setChrome({ title: 'Corsa', back: '#/explore' });
  const rp = runPlan();
  const prog = rp.programId ? RUNP[rp.programId] : null;
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  root.append(stack);

  if (prog) {
    const keys = sessionKeys(prog.id);
    const done = keys.filter((k) => rp.completed[k]).length;
    const next = nextRunKey(prog.id, rp.completed);
    const nk = next ? parseKey(next) : null;
    stack.append(h('div', { class: 'card run-hero' },
      h('div', { class: 'run-hero-top' },
        h('div', { class: 'run-hero-ring' }, ringSvg(done / keys.length, { size: 92, stroke: 11, color: '#fff', from: '#fff', to: '#fff', track: 'rgba(255,255,255,.28)', gid: 'rgh' }),
          h('div', { class: 'run-hero-ring-n t-num' }, `${done}/${keys.length}`)),
        h('div', { class: 'grow' },
          h('div', { class: 't-cap', style: { color: 'rgba(255,255,255,.8)' } }, 'Programma attivo'),
          h('div', { class: 't-title' }, prog.name),
          next ? h('div', { class: 'run-hero-sub' }, `Prossima: Settimana ${nk.week} · Giorno ${nk.day}`)
            : h('div', { class: 'run-hero-sub' }, 'Programma completato!'))),
      next ? h('button', { class: 'run-hero-btn', onClick: () => router.navigate(`#/run/play/${prog.id}/${next}`) },
        h('span', { html: icon('play', 20) }), 'Inizia') : null,
      h('button', { class: 'run-hero-link', onClick: () => router.navigate(`#/run/program/${prog.id}`) }, 'Vedi il programma')));
  } else {
    stack.append(ui.card({
      accent: 'move', title: 'Inizia a correre', subtitle: 'Scegli un programma guidato con voce e intervalli, o corri libero.',
      media: h('div', { html: icon('run', 56), style: { color: '#fff' } }),
    }));
  }

  stack.append(h('div', { class: 'run-tot' },
    h('div', { class: 'run-tot-c' }, h('div', { class: 'run-tot-n t-num' }, ui.fmtDist(kmSince(ui.mondayOf(ui.todayISO())))), h('div', { class: 'run-tot-l' }, 'Questa settimana')),
    h('div', { class: 'run-tot-c' }, h('div', { class: 'run-tot-n t-num' }, ui.fmtDist(kmSince(`${ui.todayISO().slice(0, 7)}-01`))), h('div', { class: 'run-tot-l' }, 'Questo mese'))));

  stack.append(h('div', { class: 'btn-row' },
    ui.button('Corsa libera', { icon: 'bolt', onClick: () => router.navigate('#/run/free') }),
    ui.button('Manuale', { variant: 'secondary', icon: 'plus', onClick: () => router.navigate('#/run/add') })));

  const sec = (title) => h('div', { class: 'section' }, h('span', { class: 't-cap' }, title));
  const progSec = sec('Programmi');
  progSec.append(h('div', { class: 'stack' }, RUN_PROGRAMS.map((p) => {
    const keys = sessionKeys(p.id);
    const done = prog && prog.id === p.id ? keys.filter((k) => rp.completed[k]).length : 0;
    return ui.card({
      title: p.name,
      subtitle: `${p.weeks} settimane · ${p.perWeek} uscite${done ? ` · ${done}/${keys.length} fatte` : ''}`,
      onClick: () => router.navigate(`#/run/program/${p.id}`),
      media: h('div', { class: 'run-prog-ico', html: icon(p.id === 'fatburn' ? 'flame' : 'run', 30) }),
    });
  })));
  root.append(progSec);

  const last = sortedRuns().slice(0, 5);
  const recent = sec('Ultime corse');
  if (last.length) {
    recent.append(h('div', { class: 'list' }, last.map(runRow)));
    recent.append(h('div', { style: { marginTop: '8px' } }, ui.button('Tutte le corse', { variant: 'ghost', onClick: () => router.navigate('#/run/log') })));
  } else {
    recent.append(ui.emptyState({ icon: 'run', title: 'Nessuna corsa ancora', text: 'Le tue uscite appariranno qui.' }));
  }
  root.append(recent);
  root.append(h('div', { class: 'spacer' }));
}

// ======================================================================
// Program view
// ======================================================================

function programView(root, id) {
  const prog = RUNP[id];
  if (!prog) { ui.setChrome({ title: 'Corsa', back: '#/run' }); root.append(ui.emptyState({ icon: 'run', title: 'Programma non trovato', cta: { label: 'Torna alla corsa', href: '#/run' } })); return; }
  ui.setChrome({ title: prog.name, back: '#/run' });
  const rp = runPlan();
  const active = rp.programId === prog.id;
  let weekdays = (rp.weekdays && rp.weekdays.length ? rp.weekdays : [1, 3, 5]).slice();
  const keys = sessionKeys(prog.id);
  const next = nextRunKey(prog.id, active ? rp.completed : {});
  const nextWeek = next ? parseKey(next).week : prog.weeks;

  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  root.append(stack);
  stack.append(h('div', { class: 'card' },
    h('div', { class: 't-body t-2' }, prog.desc),
    h('div', { class: 'run-prog-meta' },
      h('span', { class: 'tag' }, `${prog.weeks} settimane`), h('span', { class: 'tag' }, `${prog.perWeek} uscite a settimana`),
      h('span', { class: 'tag' }, `${Math.round(runSummary(prog.sessions[keys[0]]).totalSec / 60)}–${Math.round(runSummary(prog.sessions[keys[keys.length - 1]]).totalSec / 60)} min`))));

  const warn = h('div', { class: 'run-warn', hidden: true });
  const planDays = store.get('plan')?.weekdays || [];
  const refreshWarn = () => {
    const ov = weekdays.filter((d) => planDays.includes(d));
    warn.hidden = !ov.length;
    warn.textContent = ov.length ? `Attenzione: ${ov.map((d) => ui.WEEKDAYS[d]).join(', ')} coincide con un giorno di allenamento del tuo piano. Puoi comunque tenerlo.` : '';
  };
  const persistDays = () => {
    refreshWarn();
    if (active) store.update('runPlan', (d) => { d.weekdays = [...weekdays]; });
  };
  stack.append(h('div', { class: 'section', style: { marginTop: '8px' } },
    h('span', { class: 't-cap' }, 'Giorni di corsa'),
    ui.chips(ui.WEEKDAYS_SHORT.map((l, i) => ({ value: i, label: l })), weekdays, (v) => { weekdays = v.sort(); persistDays(); }, { multi: true }),
    warn));
  refreshWarn();

  if (active) {
    stack.append(ui.button('Interrompi programma', {
      variant: 'ghost', onClick: async () => {
        if (await ui.confirmDialog('Interrompere il programma? Le corse già fatte restano nello storico.', { okLabel: 'Interrompi', danger: true })) {
          store.update('runPlan', (d) => { d.programId = null; d.startedAt = null; d.completed = {}; });
          router.navigate('#/run');
        }
      },
    }));
  } else {
    stack.append(ui.button('Inizia programma', {
      icon: 'play', onClick: () => {
        store.update('runPlan', (d) => { d.programId = prog.id; d.weekdays = [...weekdays]; d.startedAt = ui.todayISO(); d.completed = {}; });
        ui.toast('Programma attivato', { type: 'success' });
        router.navigate('#/run');
      },
    }));
  }

  const weeks = h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Sessioni'));
  for (let w = 1; w <= prog.weeks; w++) {
    const wk = [];
    for (let d = 1; d <= prog.perWeek; d++) wk.push(`w${w}d${d}`);
    const doneN = active ? wk.filter((k) => rp.completed[k]).length : 0;
    const body = h('div', { class: 'list run-week-body', hidden: w !== nextWeek },
      wk.map((k, i) => {
        const segs = prog.sessions[k];
        const sm = runSummary(segs);
        const isDone = active && !!rp.completed[k];
        return ui.listRow({
          title: `Giorno ${i + 1}`,
          subtitle: `${Math.round(sm.totalSec / 60)} min · ${segDesc(segs)}`,
          left: h('span', { class: ['run-chk', isDone && 'on'], html: isDone ? icon('check', 18) : '' }),
          right: h('span', { html: icon('play', 20), style: { color: 'var(--lime)' } }),
          onClick: () => router.navigate(`#/run/play/${prog.id}/${k}`),
        });
      }));
    const head = h('button', { class: 'run-week-head', 'aria-expanded': String(w === nextWeek), onClick: () => { body.hidden = !body.hidden; head.setAttribute('aria-expanded', String(!body.hidden)); head.classList.toggle('open', !body.hidden); } },
      h('span', { class: 'run-week-t' }, `Settimana ${w}`),
      h('span', { class: 't-2' }, `${doneN}/${prog.perWeek}`),
      h('span', { class: 'run-week-chev', html: icon('chevron-right', 20) }));
    if (w === nextWeek) head.classList.add('open');
    weeks.append(h('div', { class: 'run-week' }, head, body));
  }
  stack.append(weeks);
  root.append(h('div', { class: 'spacer' }));
}

/** "8 × (corri 1', cammina 1'30)" style one-liner for a session. */
function segDesc(segs) {
  const core = segs.slice(1, -1);
  const fmt = (s) => (s % 60 === 0 ? `${s / 60}'` : s < 60 ? `${s}"` : `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}`);
  const name = { run: 'corri', walk: 'cammina', fast: 'veloce', easy: 'recupero' };
  if (core.length === 1) return `${name[core[0][0]]} ${fmt(core[0][1])}`;
  // detect repeated pattern of 2
  if (core.length >= 4 && core.length % 2 === 0) {
    const [a, c] = core;
    if (core.every((s, i) => s[0] === core[i % 2][0] && s[1] === core[i % 2][1])) return `${core.length / 2} × (${name[a[0]]} ${fmt(a[1])}, ${name[c[0]]} ${fmt(c[1])})`;
  }
  return core.filter((s) => s[0] !== 'walk' && s[0] !== 'easy').map((s) => fmt(s[1])).join(' + ') + ' di corsa';
}

// ======================================================================
// Player
// ======================================================================

function player(root, opts, reg) {
  const free = opts.mode === 'free';
  const prog = free ? null : RUNP[opts.programId];
  const segs = free ? null : prog?.sessions[opts.key];
  if (!free && !segs) {
    ui.setChrome({ title: 'Corsa', back: '#/run' });
    root.append(ui.emptyState({ icon: 'run', title: 'Sessione non trovata', cta: { label: 'Torna alla corsa', href: '#/run' } }));
    return;
  }
  ui.setChrome({ title: free ? 'Corsa libera' : prog.name, tabs: false, header: false });
  const phases = free ? [] : buildRunPhases(segs);
  const sum = free ? null : runSummary(segs);
  const totalSec = free ? 0 : sum.totalSec;
  const kp = free ? null : parseKey(opts.key);

  const S = {
    started: false, finished: false, saved: false, paused: false, startedAt: null,
    gpsOn: false, halfSaid: false, timer: null, sw: null, gps: null, fig: null, figAnim: null,
    lastElapsed: 0, phaseKind: null,
  };
  const elapsed = () => {
    if (S.finished) return S.lastElapsed;
    if (free) return S.sw ? S.sw.state.elapsedMs / 1000 : 0;
    return S.timer ? S.timer.state.elapsedTotal : 0;
  };

  const back = () => router.navigate('#/run');
  const guard = async () => {
    if (S.saved || (!S.started && !S.finished)) return true;
    return ui.confirmDialog('Uscire senza salvare la corsa?', { okLabel: 'Esci', cancelLabel: 'Resta', danger: true });
  };
  router.setLeaveGuard(guard);

  reg.cleanups.push(() => {
    S.timer?.destroy(); S.sw?.destroy?.(); S.gps?.stop();
    fx.wakeLock.release(); fx.stopSpeaking();
    S.fig?.destroy();
    router.setLeaveGuard(null);
  });

  // ---------------- pre-start ----------------
  async function gpsDefault() {
    try {
      if (!navigator.geolocation) return false;
      const st = await navigator.permissions?.query({ name: 'geolocation' });
      return st?.state === 'granted';
    } catch { return false; }
  }

  async function preStart() {
    ui.clear(root);
    S.gpsOn = await gpsDefault();
    const stack = h('div', { class: 'stack run-pre' });
    stack.append(h('div', { class: 'run-pre-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Indietro', html: icon('chevron-left', 22), onClick: back }),
      h('div', { class: 't-cap' }, free ? 'Corsa libera' : `Settimana ${kp.week} · Giorno ${kp.day}`)));
    stack.append(h('h1', { class: 't-display' }, free ? 'Corsa libera' : prog.name));
    if (!free) {
      stack.append(h('div', { class: 'run-pre-stats' },
        h('div', {}, h('div', { class: 'run-pre-n t-num' }, ui.fmtDuration(sum.totalSec)), h('div', { class: 'run-tot-l' }, 'Totale')),
        h('div', {}, h('div', { class: 'run-pre-n t-num', style: { color: 'var(--lime)' } }, ui.fmtDuration(sum.runSec)), h('div', { class: 'run-tot-l' }, 'Di corsa')),
        h('div', {}, h('div', { class: 'run-pre-n t-num', style: { color: 'var(--cyan)' } }, ui.fmtDuration(sum.walkSec)), h('div', { class: 'run-tot-l' }, 'Di camminata'))));
      stack.append(h('div', { class: 'run-timeline' }, segs.map(([k, s]) => h('i', { class: `tl-${k === 'walk' || k === 'easy' ? 'walk' : 'run'}`, style: { flexGrow: s } }))));
    } else {
      stack.append(h('p', { class: 't-body t-2' }, 'Nessun intervallo: corri al tuo ritmo. Tempo, distanza e passo si aggiornano in tempo reale.'));
    }
    stack.append(ui.toggle({ label: 'Traccia con GPS', value: S.gpsOn, onChange: (v) => { S.gpsOn = v; } }));
    stack.append(h('div', { class: 'run-notice' },
      h('span', { html: icon('lock', 20) }),
      h('div', {}, h('b', {}, 'Tieni lo schermo acceso. '), 'Con lo schermo bloccato il GPS si ferma: l’app lo mantiene attivo durante la corsa, non spegnerlo.')));
    stack.append(ui.button('Inizia', { icon: 'play', onClick: start }));
    root.append(stack);
  }

  // ---------------- running UI ----------------
  const ui_ = {};
  function buildRunUI() {
    ui.clear(root);
    const el = h('div', { class: 'run-play' });
    ui_.root = el;
    ui_.gps = h('div', { class: 'run-gps' });
    ui_.ring = null;
    ui_.label = h('div', { class: 'run-phase-label' }, free ? 'Corri' : '');
    ui_.count = h('div', { class: 'run-count t-num' }, '0:00');
    ui_.ringWrap = h('div', { class: 'run-ring-wrap' });
    ui_.next = h('div', { class: 'run-next' });
    ui_.bar = ui.progressBar(0);
    ui_.figBox = h('div', { class: 'run-fig' });
    ui_.pauseBtn = h('button', { class: 'run-ctl run-ctl-main', 'aria-label': 'Pausa', onClick: togglePause, html: icon('pause', 34) });
    el.append(...[
      h('div', { class: 'run-top' },
        h('button', { class: 'icon-btn', 'aria-label': 'Chiudi', html: icon('close', 22), onClick: () => router.navigate('#/run') }),
        ui_.gps,
        h('div', { style: { width: '44px' } })),
      h('div', { class: 'run-main' },
        free ? h('div', { class: 'run-count run-count-big t-num', id: 'run-big' }, '0:00') : h('div', {}, ui_.label, ui_.ringWrap, ui_.next),
        ui_.figBox),
      free ? null : h('div', { class: 'run-bar' }, ui_.bar),
      h('div', { class: 'run-metrics' },
        metric('Tempo', 'rm-time'), metric('Distanza', 'rm-dist'), metric('Passo medio', 'rm-avg'), metric('Passo attuale', 'rm-cur')),
      h('div', { class: 'run-notice run-notice-sm' }, h('span', { html: icon('lock', 16) }), 'Tieni lo schermo acceso per non perdere il GPS'),
      h('div', { class: 'run-ctls' },
        free ? h('div', { style: { width: '64px' } }) : h('button', { class: 'run-ctl', 'aria-label': 'Salta fase', html: icon('skip', 26), onClick: () => S.timer?.next() }),
        ui_.pauseBtn,
        h('button', { class: 'run-ctl run-ctl-end', onClick: confirmEnd }, 'Termina'))].filter(Boolean)); // Element.append(null) would print "null"
    root.append(el);
    ui_.time = el.querySelector('#rm-time'); ui_.dist = el.querySelector('#rm-dist'); ui_.distU = el.querySelector('#rm-dist-u');
    ui_.avg = el.querySelector('#rm-avg'); ui_.avgU = el.querySelector('#rm-avg-u'); ui_.cur = el.querySelector('#rm-cur'); ui_.curU = el.querySelector('#rm-cur-u');
    ui_.big = el.querySelector('#run-big');
    if (!free) {
      ui_.ringWrap.append(h('svg', { class: 'run-cring', viewBox: '0 0 260 260', width: 260, height: 260 },
        h('circle', { cx: 130, cy: 130, r: 118, fill: 'none', stroke: 'rgba(255,255,255,.12)', 'stroke-width': 14 }),
        h('circle', { id: 'run-cring-arc', cx: 130, cy: 130, r: 118, fill: 'none', stroke: 'currentColor', 'stroke-width': 14, 'stroke-linecap': 'round',
          'stroke-dasharray': (2 * Math.PI * 118).toFixed(2), 'stroke-dashoffset': 0, transform: 'rotate(-90 130 130)' })),
      h('div', { class: 'run-ring-in' }, ui_.count));
      ui_.arc = el.querySelector('#run-cring-arc');
    }
    paintGps();
  }

  function setFig(kind) {
    const anim = kind === 'walk' || kind === 'easy' ? 'walk' : 'run';
    if (S.figAnim === anim) return;
    S.figAnim = anim;
    try {
      if (S.fig) S.fig.setAnim(anim);
      else { S.fig = createFigure(ui_.figBox, anim, { size: free ? 150 : 96, autoplay: true, ground: false }); }
    } catch { /* figure optional */ }
  }

  function paintGps() {
    if (!ui_.gps) return;
    if (!S.gpsOn) { ui_.gps.className = 'run-gps off'; ui_.gps.textContent = 'GPS spento'; return; }
    const st = S.gps?.state.status || 'searching';
    ui_.gps.className = `run-gps ${st}`;
    ui_.gps.textContent = st === 'denied' || st === 'unavailable' ? (st === 'denied' ? 'Permesso GPS negato' : GPS_TEXT[st]) : GPS_TEXT[st];
    if (st === 'ok' && S.gps.state.accuracy != null) ui_.gps.textContent = `GPS ±${Math.round(S.gps.state.accuracy)} m`;
  }

  function paintMetrics() {
    const el = elapsed();
    const dist = S.gpsOn && S.gps ? S.gps.state.distanceM : 0;
    ui_.time.textContent = ui.fmtClock(el);
    const [dv, du] = splitUnit(ui.fmtDist(dist));
    ui_.dist.textContent = dv; ui_.distU.textContent = ` ${du}`;
    const avg = dist >= 20 ? el / (dist / 1000) : 0;
    const [av, au] = paceStr(avg);
    ui_.avg.textContent = av; ui_.avgU.textContent = ` ${au}`;
    const [cv, cu] = paceStr(S.gps?.state.lastPaceSecKm);
    ui_.cur.textContent = cv; ui_.curU.textContent = ` ${cu}`;
    if (!S.gpsOn) { ui_.dist.textContent = '–'; ui_.distU.textContent = ''; }
  }

  function onTick(st) {
    if (S.finished) return;
    const el = free ? st.elapsedMs / 1000 : st.elapsedTotal;
    if (free) {
      if (ui_.big) ui_.big.textContent = ui.fmtClock(el);
    } else {
      const ph = st.phase;
      if (ph) {
        ui_.count.textContent = ui.fmtClock(Math.ceil(st.remaining ?? 0));
        const dur = ph.duration || 1;
        ui_.arc.setAttribute('stroke-dashoffset', (2 * Math.PI * 118 * (1 - (st.remaining ?? 0) / dur)).toFixed(2));
      }
      ui_.bar.firstChild.style.width = `${Math.min(100, (el / totalSec) * 100)}%`;
      if (!S.halfSaid && el >= totalSec / 2) { S.halfSaid = true; fx.speak('Sei a metà!', { interrupt: false }); }
    }
    ui_.pauseBtn.innerHTML = icon(st.running ? 'pause' : 'play', 34);
    ui_.pauseBtn.setAttribute('aria-label', st.running ? 'Pausa' : 'Riprendi');
    paintMetrics();
  }

  function onPhase(ph, i) {
    S.phaseKind = ph.type;
    const isWalk = ph.type === 'walk' || ph.type === 'easy';
    ui_.root.classList.toggle('ph-walk', isWalk);
    ui_.root.classList.toggle('ph-run', !isWalk);
    ui_.root.classList.toggle('ph-fast', ph.type === 'fast');
    ui_.label.textContent = ph.label.toUpperCase();
    const nx = phases[i + 1];
    ui_.next.textContent = nx ? `Poi: ${nx.label.toUpperCase()} · ${ui.fmtClock(nx.duration)}` : 'Ultima fase';
    setFig(ph.type);
    fx.vibrate([200, 80, 200]);
  }

  function togglePause() {
    if (S.finished) return;
    const running = free ? S.sw.state.running : S.timer.state.running;
    if (running) {
      free ? S.sw.pause() : S.timer.pause();
      S.gps?.pause();
      ui_.root.classList.add('paused');
    } else {
      free ? S.sw.start() : S.timer.resume();
      S.gps?.resume();
      ui_.root.classList.remove('paused');
    }
  }

  async function confirmEnd() {
    const wasRunning = free ? S.sw.state.running : S.timer.state.running;
    if (wasRunning) togglePause();
    const ok = await ui.confirmDialog('Terminare la corsa?', { okLabel: 'Termina', cancelLabel: 'Continua' });
    if (ok) finish(false);
    else if (wasRunning) togglePause();
  }

  function start() {
    fx.unlock();
    fx.wakeLock.acquire();
    S.started = true;
    S.startedAt = new Date();
    buildRunUI();
    if (S.gpsOn) {
      S.gps = createGpsTracker({
        onUpdate: () => { paintGps(); if (!S.finished) paintMetrics(); },
        onKm: (km, split, avg) => fx.speak(kmSay(km, avg), { interrupt: false }),
      });
      S.gps.start();
    }
    if (free) {
      S.sw = createStopwatch({ onTick });
      setFig('run');
      ui_.root.classList.add('ph-run');
      S.sw.start();
      fx.speak('Buona corsa!');
    } else {
      S.timer = createPhaseTimer({
        phases, onTick, onPhase,
        onDone: () => { fx.speak('Sessione completata. Ottimo lavoro!'); fx.vibrate([300, 100, 300, 100, 300]); finish(true); },
      });
      S.timer.start();
    }
  }

  // ---------------- summary ----------------
  function finish(completed) {
    if (S.finished) return;
    S.lastElapsed = elapsed();
    S.finished = true;
    S.timer?.destroy(); S.sw?.pause(); S.gps?.stop();
    fx.wakeLock.release();
    summary(completed);
  }

  function summary(completed) {
    ui.setChrome({ title: 'Riepilogo', tabs: false, back: false });
    ui.clear(root);
    const dur = Math.round(S.lastElapsed);
    const gps = S.gpsOn && S.gps && S.gps.state.distanceM > 0;
    let distM = gps ? Math.round(S.gps.state.distanceM) : 0;
    let manualKm = null;
    let feel = null;
    let note = '';
    const splits = gps ? [...S.gps.state.splits] : [];
    const track = gps && S.gps.state.points.length > 1 ? S.gps.state.points.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]) : undefined;

    const kcalEl = h('span', { class: 't-num' });
    const paceEl = h('div', { class: 'run-sum-n t-num' });
    const distEl = h('div', { class: 'run-sum-n t-num' });
    const upd = () => {
      const d = gps ? distM : (manualKm != null ? Math.round(manualKm * 1000) : 0);
      distEl.textContent = d ? ui.fmtDist(d) : '–';
      paceEl.textContent = d > 0 ? ui.fmtPace(dur / (d / 1000)) : '–';
      kcalEl.textContent = String(runKcal({ durationSec: dur, distanceM: d, programId: free ? null : prog.id, key: opts.key }));
    };

    const stack = h('div', { class: 'stack run-sum', style: { paddingTop: 'calc(12px + var(--safe-top))' } });
    stack.append(h('div', { class: 'run-sum-head' },
      h('div', { class: 'run-done-ico', html: icon('check', 34) }),
      h('h1', { class: 't-display' }, completed ? 'Sessione completata!' : 'Corsa terminata'),
      h('div', { class: 't-2' }, free ? 'Corsa libera' : `${prog.name} · Settimana ${kp.week}, giorno ${kp.day}`)));
    stack.append(h('div', { class: 'run-sum-grid' },
      h('div', {}, distEl, h('div', { class: 'run-tot-l' }, 'Distanza')),
      h('div', {}, h('div', { class: 'run-sum-n t-num' }, ui.fmtClock(dur)), h('div', { class: 'run-tot-l' }, 'Tempo')),
      h('div', {}, paceEl, h('div', { class: 'run-tot-l' }, 'Passo medio')),
      h('div', {}, h('div', { class: 'run-sum-n t-num' }, kcalEl, h('small', {}, ' kcal')), h('div', { class: 'run-tot-l' }, 'Calorie'))));
    if (!gps) {
      stack.append(ui.field({
        label: 'Distanza percorsa (facoltativa)', type: 'number', suffix: 'km', min: 0, step: 0.01, placeholder: '0,00',
        onInput: (v) => { manualKm = v && v > 0 ? v : null; upd(); },
      }));
    }
    const rs = track ? routeSvg(track) : null;
    if (rs) stack.append(h('div', { class: 'card run-route-card' }, rs));
    if (splits.length) {
      stack.append(h('div', { class: 'section', style: { marginTop: '4px' } }, h('span', { class: 't-cap' }, 'Parziali'),
        h('div', { class: 'list' }, splits.map((s, i) => ui.listRow({ title: `Km ${i + 1}`, right: h('span', { class: 't-num', style: { color: 'var(--text)' } }, ui.fmtPace(s)) })))));
    }
    stack.append(h('div', { class: 'section', style: { marginTop: '4px' } }, h('span', { class: 't-cap' }, 'Com’è andata?'),
      ui.chips(FEEL, null, (v) => { feel = v; })));
    stack.append(h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Note'),
      h('div', { class: 'field-wrap' }, h('textarea', { class: 'input run-note', rows: 2, placeholder: 'Sensazioni, percorso, meteo…', onInput: (e) => { note = e.target.value; } }))));
    stack.append(ui.button('Salva corsa', {
      icon: 'check', onClick: () => {
        if (dur < 5) { ui.toast('Corsa troppo breve per essere salvata', { type: 'error' }); return; }
        const d = gps ? distM : (manualKm != null ? Math.round(manualKm * 1000) : 0);
        const id = store.uid();
        const st = S.startedAt || new Date();
        const log = {
          id, date: ui.toISO(st), startedAt: localISOTime(st), durationSec: dur, distanceM: d,
          avgPaceSecKm: d > 0 ? Math.round(dur / (d / 1000)) : 0,
          kind: free ? 'free' : 'program', gps: !!gps, splits, kcal: runKcal({ durationSec: dur, distanceM: d, programId: free ? null : prog.id, key: opts.key }),
          feel, note: note.trim(),
        };
        if (!free) { log.programId = prog.id; log.key = opts.key; }
        if (track) log.track = track;
        saveRun(log);
        S.saved = true;
        router.setLeaveGuard(null);
        ui.toast('Corsa salvata', { type: 'success' });
        router.navigate(`#/run/log/${id}`, { replace: true });
      },
    }));
    stack.append(ui.button('Scarta', {
      variant: 'ghost', onClick: async () => {
        if (await ui.confirmDialog('Scartare questa corsa?', { okLabel: 'Scarta', danger: true })) { S.saved = true; router.setLeaveGuard(null); router.navigate('#/run', { replace: true }); }
      },
    }));
    root.append(stack);
    upd();
  }

  preStart();
}

// ======================================================================
// Manual add
// ======================================================================

function addRun(root) {
  ui.setChrome({ title: 'Aggiungi corsa', back: '#/run' });
  const f = { date: ui.todayISO(), km: null, hh: 0, mm: 30, ss: 0, feel: null, note: '' };
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  stack.append(ui.field({ label: 'Data', type: 'date', value: f.date, onInput: (v) => { f.date = v; } }));
  stack.append(ui.field({ label: 'Distanza', type: 'number', suffix: 'km', min: 0, step: 0.01, placeholder: '5,00', onInput: (v) => { f.km = v; } }));
  stack.append(h('div', {}, h('span', { class: 'field-label' }, 'Durata'),
    h('div', { class: 'run-hms' },
      ui.field({ type: 'number', value: f.hh, suffix: 'h', min: 0, step: 1, onInput: (v) => { f.hh = v || 0; } }),
      ui.field({ type: 'number', value: f.mm, suffix: 'min', min: 0, max: 59, step: 1, onInput: (v) => { f.mm = v || 0; } }),
      ui.field({ type: 'number', value: f.ss, suffix: 's', min: 0, max: 59, step: 1, onInput: (v) => { f.ss = v || 0; } }))));
  stack.append(h('div', {}, h('span', { class: 'field-label' }, 'Com’è andata?'), ui.chips(FEEL, null, (v) => { f.feel = v; })));
  stack.append(ui.field({ label: 'Note', type: 'text', placeholder: 'Facoltativo', onInput: (v) => { f.note = v; } }));
  stack.append(ui.button('Salva', {
    icon: 'check', onClick: () => {
      const dur = Math.round((f.hh || 0) * 3600 + (f.mm || 0) * 60 + (f.ss || 0));
      if (!f.date) { ui.toast('Inserisci la data', { type: 'error' }); return; }
      if (dur <= 0) { ui.toast('Inserisci la durata', { type: 'error' }); return; }
      const d = f.km && f.km > 0 ? Math.round(f.km * 1000) : 0;
      const id = store.uid();
      saveRun({
        id, date: f.date, startedAt: `${f.date}T12:00:00`, durationSec: dur, distanceM: d, avgPaceSecKm: d > 0 ? Math.round(dur / (d / 1000)) : 0,
        kind: 'manual', gps: false, splits: [], kcal: runKcal({ durationSec: dur, distanceM: d }), feel: f.feel, note: (f.note || '').trim(),
      });
      ui.toast('Corsa aggiunta', { type: 'success' });
      router.navigate(`#/run/log/${id}`, { replace: true });
    },
  }));
  root.append(stack);
}

// ======================================================================
// Log list + detail
// ======================================================================

function logList(root) {
  ui.setChrome({ title: 'Le mie corse', back: '#/run' });
  const runs = sortedRuns();
  if (!runs.length) {
    root.append(ui.emptyState({ icon: 'run', title: 'Nessuna corsa', text: 'Registra una corsa o inizia un programma.', cta: { label: 'Corsa libera', href: '#/run/free' } }));
    return;
  }
  const groups = new Map();
  for (const r of runs) {
    const k = (r.date || '').slice(0, 7);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  for (const [k, list] of groups) {
    const [y, m] = k.split('-');
    const km = list.reduce((s, r) => s + (r.distanceM || 0), 0);
    stack.append(h('div', { class: 'section', style: { marginTop: '12px' } },
      h('span', { class: 't-cap' }, `${MONTHS[Number(m) - 1] ?? m} ${y} · ${ui.fmtDist(km)}`),
      h('div', { class: 'list' }, list.map(runRow))));
  }
  root.append(stack);
}

function logDetail(root, id) {
  ui.setChrome({ title: 'Corsa', back: '#/run/log' });
  const r = allRuns().find((x) => x.id === id);
  if (!r) { root.append(ui.emptyState({ icon: 'run', title: 'Corsa non trovata', cta: { label: 'Le mie corse', href: '#/run/log' } })); return; }
  const prog = r.programId ? RUNP[r.programId] : null;
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  stack.append(h('div', {},
    h('div', { class: 't-cap' }, ui.fmtDate(r.date)),
    h('h1', { class: 't-display' }, r.kind === 'manual' ? 'Corsa manuale' : prog ? prog.name : 'Corsa libera'),
    r.key ? h('div', { class: 't-2' }, `Settimana ${parseKey(r.key).week}, giorno ${parseKey(r.key).day}`) : null));
  stack.append(h('div', { class: 'run-sum-grid' },
    h('div', {}, h('div', { class: 'run-sum-n t-num' }, r.distanceM ? ui.fmtDist(r.distanceM) : '–'), h('div', { class: 'run-tot-l' }, 'Distanza')),
    h('div', {}, h('div', { class: 'run-sum-n t-num' }, ui.fmtClock(r.durationSec)), h('div', { class: 'run-tot-l' }, 'Tempo')),
    h('div', {}, h('div', { class: 'run-sum-n t-num' }, r.avgPaceSecKm ? ui.fmtPace(r.avgPaceSecKm) : '–'), h('div', { class: 'run-tot-l' }, 'Passo medio')),
    h('div', {}, h('div', { class: 'run-sum-n t-num' }, `${r.kcal || 0}`, h('small', {}, ' kcal')), h('div', { class: 'run-tot-l' }, 'Calorie'))));
  const rs = routeSvg(r.track);
  if (rs) stack.append(h('div', { class: 'card run-route-card' }, rs));
  if (r.splits?.length) {
    stack.append(h('div', { class: 'section', style: { marginTop: '4px' } }, h('span', { class: 't-cap' }, 'Parziali'),
      h('div', { class: 'list' }, r.splits.map((s, i) => ui.listRow({ title: `Km ${i + 1}`, right: h('span', { class: 't-num', style: { color: 'var(--text)' } }, ui.fmtPace(s)) })))));
  }
  if (r.feel) stack.append(h('div', { class: 'card' }, h('div', { class: 't-cap' }, 'Com’è andata'), h('div', { class: 't-head', style: { marginTop: '4px' } }, FEEL_LABEL[r.feel])));
  if (r.note) stack.append(h('div', { class: 'card' }, h('div', { class: 't-cap' }, 'Note'), h('div', { class: 't-body', style: { marginTop: '4px', userSelect: 'text' } }, r.note)));
  stack.append(ui.button('Elimina corsa', {
    variant: 'danger', icon: 'trash', onClick: async () => {
      if (!(await ui.confirmDialog('Eliminare questa corsa?', { okLabel: 'Elimina', danger: true }))) return;
      store.update('runs', (d) => d.filter((x) => x.id !== id));
      store.update('runPlan', (d) => { for (const [k, v] of Object.entries(d.completed || {})) if (v === id) delete d.completed[k]; });
      ui.toast('Corsa eliminata');
      router.navigate('#/run/log', { replace: true });
    },
  }));
  root.append(stack, h('div', { class: 'spacer' }));
}
