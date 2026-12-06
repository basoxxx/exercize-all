// timers.js (P4): standalone interval/HIIT/Tabata, EMOM and stopwatch timers.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import { createPhaseTimer, createStopwatch } from '../core/clock.js';
import * as stats from '../engine/stats.js';

const { h, icon } = ui;

const BUILTIN = [
  { id: 'tabata', name: 'Tabata 20/10×8', prep: 10, work: 20, rest: 10, rounds: 8, cycles: 1, cycleRest: 60 },
  { id: 'hiit30', name: 'HIIT 30/30×10', prep: 10, work: 30, rest: 30, rounds: 10, cycles: 1, cycleRest: 60 },
  { id: 'hiit40', name: '40/20×8', prep: 10, work: 40, rest: 20, rounds: 8, cycles: 1, cycleRest: 60 },
  { id: 'hiit45', name: '45/15×6', prep: 10, work: 45, rest: 15, rounds: 6, cycles: 1, cycleRest: 60 },
];
const timersState = () => ({ presets: [], emom: { minutes: 10, interval: 60 }, ...(store.get('timers') || {}) });

function localISOTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Interval phases from a config {prep, work, rest, rounds, cycles, cycleRest}. */
export function buildIntervalPhases(c) {
  const out = [];
  if (c.prep > 0) out.push({ type: 'prep', label: 'Preparati', duration: c.prep, say: 'Preparati', beepStart: 'rest', data: { cycle: 1, cycles: c.cycles, round: 0, rounds: c.rounds } });
  for (let cy = 1; cy <= c.cycles; cy++) {
    for (let r = 1; r <= c.rounds; r++) {
      const last = r === c.rounds && cy === c.cycles;
      out.push({ type: 'work', label: 'Lavoro', duration: c.work, say: last ? 'Ultimo round' : 'Via!', data: { cycle: cy, cycles: c.cycles, round: r, rounds: c.rounds } });
      if (r < c.rounds && c.rest > 0) out.push({ type: 'rest', label: 'Recupero', duration: c.rest, say: 'Recupero', data: { cycle: cy, cycles: c.cycles, round: r, rounds: c.rounds } });
      else if (r === c.rounds && cy < c.cycles && c.cycleRest > 0) out.push({ type: 'rest', label: 'Pausa tra cicli', duration: c.cycleRest, say: 'Pausa. Respira.', data: { cycle: cy, cycles: c.cycles, round: r, rounds: c.rounds, cycleBreak: true } });
    }
  }
  return out;
}

export function render(container, params) {
  const [sub] = params.path;
  const reg = [];
  const wrap = h('div', { class: 'tm-view' });
  container.append(wrap);
  if (!sub) hub(wrap);
  else if (sub === 'interval') intervalConfig(wrap, params.query, reg);
  else if (sub === 'emom') emomConfig(wrap, reg);
  else if (sub === 'stopwatch') stopwatch(wrap, reg);
  else router.navigate('#/timers', { replace: true });
  return () => { for (const f of reg.splice(0).reverse()) { try { f(); } catch (e) { console.warn(e); } } };
}

// ======================================================================
// Hub
// ======================================================================

function hub(root) {
  ui.setChrome({ title: 'Timer', back: '#/explore' });
  const st = timersState();
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  const big = (title, sub, ic, grad, hash) => h('button', { class: `tm-big ${grad}`, onClick: () => router.navigate(hash) },
    h('div', { class: 'tm-big-t' }, h('div', { class: 't-title' }, title), h('div', { class: 'tm-big-s' }, sub)),
    h('div', { class: 'tm-big-i', html: icon(ic, 44) }));
  stack.append(
    big('Intervalli / HIIT', 'Lavoro, recupero, round e cicli. Include Tabata.', 'bolt', 'g-train', '#/timers/interval'),
    big('EMOM', 'Ogni minuto, sul minuto: scatta il via a ogni intervallo.', 'timer', 'g-move', '#/timers/emom'),
    big('Cronometro', 'Con giri e differenze tra un giro e l’altro.', 'play', 'g-calm', '#/timers/stopwatch'));
  const sec = h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'I tuoi preset'));
  if (!st.presets.length) sec.append(h('p', { class: 't-2', style: { padding: '0 4px' } }, 'Configura un timer a intervalli e tocca “Salva preset” per ritrovarlo qui.'));
  else {
    sec.append(h('div', { class: 'list' }, st.presets.map((p) => ui.listRow({
      title: p.name, subtitle: `${p.work}s lavoro · ${p.rest}s recupero · ${p.rounds} round · ${ui.fmtDuration(totalOf(p))}`,
      onClick: () => router.navigate(`#/timers/interval?preset=${encodeURIComponent(p.id)}`),
    }))));
  }
  stack.append(sec);
  root.append(stack);
}

const totalOf = (c) => buildIntervalPhases(c).reduce((s, p) => s + p.duration, 0);

// ======================================================================
// Shared phase runner (interval + EMOM)
// ======================================================================

/** cfg: {name, phases, headline(state) → string, sub(state) → string, back, kind:'interval'|'emom'} */
function runPhases(root, cfg, reg, onExit) {
  ui.setChrome({ title: cfg.name, tabs: false, header: false });
  ui.clear(root);
  const phases = cfg.phases;
  const total = phases.reduce((s, p) => s + p.duration, 0);
  const S = { done: false, started: true, saved: false };
  const C = 2 * Math.PI * 128;
  const count = h('div', { class: 'tm-count t-num' });
  const label = h('div', { class: 'tm-label' });
  const head = h('div', { class: 'tm-head' });
  const next = h('div', { class: 'tm-next' });
  const bar = ui.progressBar(0);
  const arc = h('circle', { cx: 150, cy: 150, r: 128, fill: 'none', stroke: 'currentColor', 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-dasharray': C.toFixed(2), 'stroke-dashoffset': 0, transform: 'rotate(-90 150 150)' });
  const pauseBtn = h('button', { class: 'tm-ctl tm-ctl-main', 'aria-label': 'Pausa', html: icon('pause', 34), onClick: () => timer.toggle() });
  const rootEl = h('div', { class: 'tm-run tm-prep' },
    h('div', { class: 'run-top' },
      h('button', { class: 'icon-btn tm-icon', 'aria-label': 'Chiudi', html: icon('close', 22), onClick: () => router.navigate('#/timers') }),
      head, h('div', { style: { width: '44px' } })),
    label,
    h('div', { class: 'tm-stage' },
      h('svg', { viewBox: '0 0 300 300', width: 300, height: 300, class: 'tm-ring' },
        h('circle', { cx: 150, cy: 150, r: 128, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '.18', 'stroke-width': 12 }), arc),
      count),
    next,
    h('div', { class: 'run-bar tm-bar' }, bar),
    h('div', { class: 'tm-ctls' },
      h('button', { class: 'tm-ctl', 'aria-label': 'Precedente', html: icon('prev', 26), onClick: () => timer.prev() }),
      pauseBtn,
      h('button', { class: 'tm-ctl', 'aria-label': 'Successivo', html: icon('skip', 26), onClick: () => timer.next() })));
  root.append(rootEl);

  const startedAt = new Date();
  fx.unlock();
  fx.wakeLock.acquire();
  router.setLeaveGuard(async () => (S.done ? true : ui.confirmDialog('Interrompere il timer?', { okLabel: 'Interrompi', cancelLabel: 'Continua', danger: true })));

  const onPhase = (ph, i) => {
    rootEl.classList.remove('tm-prep', 'tm-work', 'tm-rest');
    rootEl.classList.add(`tm-${ph.type}`);
    label.textContent = ph.label.toUpperCase();
    head.textContent = cfg.headline(ph);
    const nx = phases[i + 1];
    next.textContent = nx ? `Poi: ${nx.label} · ${ui.fmtClock(nx.duration)}` : 'Ultima fase';
    fx.vibrate(ph.type === 'work' ? [150] : [60]);
  };
  const onTick = (s) => {
    if (S.done || !s.phase) return;
    count.textContent = ui.fmtClock(Math.ceil(s.remaining ?? 0));
    arc.setAttribute('stroke-dashoffset', (C * (1 - (s.remaining ?? 0) / s.phase.duration)).toFixed(2));
    bar.firstChild.style.width = `${Math.min(100, (s.elapsedTotal / total) * 100)}%`;
    pauseBtn.innerHTML = icon(s.running ? 'pause' : 'play', 34);
    pauseBtn.setAttribute('aria-label', s.running ? 'Pausa' : 'Riprendi');
    rootEl.classList.toggle('paused', !s.running);
  };
  const timer = createPhaseTimer({ phases, onTick, onPhase, onDone: () => finish() });
  reg.push(() => { timer.destroy(); fx.wakeLock.release(); fx.stopSpeaking(); router.setLeaveGuard(null); });

  function finish() {
    if (S.done) return;
    S.done = true;
    fx.wakeLock.release();
    fx.speak('Fatto! Ottimo lavoro.');
    router.setLeaveGuard(null);
    const dur = Math.round(timer.state.elapsedTotal);
    const active = Math.round(phases.filter((p) => p.type === 'work').reduce((s, p) => s + p.duration, 0));
    count.textContent = '0:00';
    label.textContent = 'FINITO';
    rootEl.classList.remove('tm-prep', 'tm-work');
    rootEl.classList.add('tm-rest');
    ui.sheet({
      title: 'Salva come allenamento?',
      content: h('p', { class: 't-2' }, `${cfg.name} · ${ui.fmtDuration(dur)}. Salvandolo conta nei tuoi progressi e nelle calorie.`),
      dismissible: false,
      actions: [
        { label: 'Salva', onClick: () => { save(dur, active); } },
        { label: 'Non salvare', variant: 'secondary', onClick: () => { onExit(); } },
      ],
    });
  }

  function save(dur, active) {
    const id = store.uid();
    let kcal = 0;
    try { kcal = stats.kcalFor({ met: 8, durationSec: dur }) || 0; } catch { /* ignore */ }
    store.update('workouts', (d) => {
      d.push({
        id, date: ui.toISO(startedAt), startedAt: localISOTime(startedAt), endedAt: localISOTime(new Date()), durationSec: dur, activeSec: active,
        kind: 'timer', sid: `t-${id}`, name: cfg.kind === 'emom' ? 'Timer EMOM' : 'Timer intervalli', deload: false, kcal, feedback: null, items: [],
      });
    });
    try { stats.checkAchievements(); } catch { /* ignore */ }
    ui.toast('Allenamento salvato', { type: 'success' });
    onExit();
  }

  timer.start();
  return timer;
}

// ======================================================================
// Interval config + run
// ======================================================================

function intervalConfig(root, query, reg) {
  const st = timersState();
  let cfg = { ...BUILTIN[0] };
  if (query?.preset) {
    const p = [...BUILTIN, ...st.presets].find((x) => x.id === query.preset);
    if (p) cfg = { ...p };
  }
  const toHub = () => router.navigate('#/timers');
  const show = () => {
    ui.clear(root);
    ui.setChrome({ title: 'Intervalli', back: '#/timers' });
    const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
    const totalEl = h('div', { class: 'tm-total t-num' });
    const upd = () => { totalEl.textContent = ui.fmtClock(totalOf(cfg)); };
    const row = (lab, key, min, max, step, fmt) => h('div', { class: 'tm-row' }, h('div', { class: 'tm-row-l' }, lab),
      ui.stepper({ value: cfg[key], min, max, step, format: fmt || ((v) => v), onChange: (v) => { cfg[key] = v; cfg.id = undefined; upd(); } }));
    const secF = (v) => `${v}s`;
    stack.append(
      h('div', { class: 'section', style: { marginTop: 0 } }, h('span', { class: 't-cap' }, 'Preset'),
        ui.chips([...BUILTIN, ...st.presets].map((p) => ({ value: p.id, label: p.name })), cfg.id ?? null, (v) => {
          const p = [...BUILTIN, ...st.presets].find((x) => x.id === v); if (p) { cfg = { ...p }; show(); }
        }, { scroll: true })),
      h('div', { class: 'card tm-cfg' },
        row('Preparazione', 'prep', 0, 60, 5, secF), row('Lavoro', 'work', 5, 300, 5, secF), row('Recupero', 'rest', 0, 300, 5, secF),
        row('Round', 'rounds', 1, 50, 1), row('Cicli', 'cycles', 1, 10, 1), row('Pausa tra cicli', 'cycleRest', 0, 300, 10, secF)),
      h('div', { class: 'tm-total-wrap' }, h('span', { class: 't-cap' }, 'Durata totale'), totalEl),
      ui.button('Avvia', { icon: 'play', onClick: () => runPhases(root, { name: 'Timer intervalli', kind: 'interval', phases: buildIntervalPhases(cfg), headline: (ph) => (ph.data.round ? `Round ${ph.data.round}/${ph.data.rounds} · Ciclo ${ph.data.cycle}/${ph.data.cycles}` : `Ciclo 1/${ph.data.cycles}`) }, reg, toHub) }),
      ui.button('Salva preset', { variant: 'secondary', icon: 'plus', onClick: savePreset }));
    root.append(stack);
    upd();
  };
  function savePreset() {
    let name = '';
    ui.sheet({
      title: 'Salva preset',
      content: ui.field({ label: 'Nome', type: 'text', value: '', placeholder: `${cfg.work}/${cfg.rest}×${cfg.rounds}`, onInput: (v) => { name = v; } }),
      actions: [{
        label: 'Salva', onClick: () => {
          const id = store.uid();
          const p = { id, name: (name || '').trim() || `${cfg.work}/${cfg.rest}×${cfg.rounds}`, prep: cfg.prep, work: cfg.work, rest: cfg.rest, rounds: cfg.rounds, cycles: cfg.cycles, cycleRest: cfg.cycleRest };
          store.update('timers', (d) => { d.presets = d.presets || []; d.presets.push(p); });
          cfg.id = id;
          ui.toast('Preset salvato', { type: 'success' });
          show();
        },
      }, { label: 'Annulla', variant: 'secondary' }],
    });
  }
  show();
}

// ======================================================================
// EMOM
// ======================================================================

function emomConfig(root, reg) {
  const st = timersState();
  const cfg = { minutes: st.emom?.minutes || 10, interval: st.emom?.interval || 60, label: '' };
  ui.setChrome({ title: 'EMOM', back: '#/timers' });
  const stack = h('div', { class: 'stack', style: { marginTop: '8px' } });
  const totalEl = h('div', { class: 'tm-total t-num' });
  const upd = () => { totalEl.textContent = ui.fmtClock(cfg.minutes * cfg.interval); };
  stack.append(
    h('div', { class: 'card tm-cfg' },
      h('div', { class: 'tm-row' }, h('div', { class: 'tm-row-l' }, 'Minuti'), ui.stepper({ value: cfg.minutes, min: 1, max: 60, step: 1, onChange: (v) => { cfg.minutes = v; upd(); } }))),
    h('div', { class: 'section', style: { marginTop: 0 } }, h('span', { class: 't-cap' }, 'Ogni'),
      ui.chips([30, 60, 90, 120].map((s) => ({ value: s, label: `${s} s` })), cfg.interval, (v) => { cfg.interval = v; upd(); })),
    ui.field({ label: 'Etichetta (facoltativa)', type: 'text', placeholder: 'es. 10 burpees', onInput: (v) => { cfg.label = v; } }),
    h('div', { class: 'tm-total-wrap' }, h('span', { class: 't-cap' }, 'Durata totale'), totalEl),
    ui.button('Avvia', {
      icon: 'play', onClick: () => {
        store.update('timers', (d) => { d.emom = { minutes: cfg.minutes, interval: cfg.interval }; });
        const phases = [{ type: 'prep', label: 'Preparati', duration: 5, say: 'Preparati', beepStart: 'rest', data: { i: 0, n: cfg.minutes } }];
        const unit = cfg.interval === 60 ? 'Minuto' : 'Intervallo';
        for (let i = 1; i <= cfg.minutes; i++) {
          phases.push({
            type: 'work', label: cfg.label.trim() || `${unit} ${i}`, duration: cfg.interval, beepStart: 'go',
            say: i === 1 ? 'Via!' : (i === cfg.minutes ? (cfg.interval === 60 ? 'Ultimo minuto' : 'Ultimo intervallo') : undefined), data: { i, n: cfg.minutes },
          });
        }
        runPhases(root, { name: 'EMOM', kind: 'emom', phases, headline: (ph) => (ph.data.i ? `${unit} ${ph.data.i} di ${ph.data.n}` : 'EMOM') }, reg, () => router.navigate('#/timers'));
      },
    }));
  root.append(stack);
  upd();
}

// ======================================================================
// Stopwatch
// ======================================================================

function stopwatch(root, reg) {
  ui.setChrome({ title: 'Cronometro', back: '#/timers' });
  const fmt = (ms) => {
    const t = Math.max(0, Math.floor(ms / 10));
    const cs = t % 100; const s = Math.floor(t / 100) % 60; const m = Math.floor(t / 6000);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };
  const disp = h('div', { class: 'tm-sw-disp t-num' }, '00:00.00');
  const lapList = h('div', { class: 'tm-laps' });
  const left = h('button', { class: 'tm-sw-btn', onClick: () => { if (sw.state.running) sw.lap(); else sw.reset(); } }, 'Giro');
  const right = h('button', { class: 'tm-sw-btn go', onClick: () => {
    if (sw.state.running) { sw.pause(); fx.wakeLock.release(); } else { fx.unlock(); sw.start(); fx.wakeLock.acquire(); }
  } }, 'Avvia');
  const paintLaps = (laps) => {
    ui.clear(lapList);
    if (!laps.length) return;
    const deltas = laps.map((t, i) => t - (i ? laps[i - 1] : 0));
    const best = Math.min(...deltas); const worst = Math.max(...deltas);
    for (let i = laps.length - 1; i >= 0; i--) {
      lapList.append(h('div', { class: ['tm-lap', laps.length > 2 && deltas[i] === best && 'best', laps.length > 2 && deltas[i] === worst && 'worst'] },
        h('span', {}, `Giro ${i + 1}`), h('span', { class: 't-num' }, fmt(deltas[i])), h('span', { class: 't-num t-2' }, fmt(laps[i]))));
    }
  };
  const onTick = (s) => {
    disp.textContent = fmt(s.elapsedMs);
    right.textContent = s.running ? 'Pausa' : (s.elapsedMs > 0 ? 'Riprendi' : 'Avvia');
    right.classList.toggle('go', !s.running); right.classList.toggle('stop', s.running);
    left.textContent = s.running ? 'Giro' : 'Reset';
    left.disabled = !s.running && s.elapsedMs === 0;
    if (lapList._n !== s.laps.length) { lapList._n = s.laps.length; paintLaps(s.laps); }
  };
  const sw = createStopwatch({ onTick, tickMs: 30 });
  reg.push(() => { sw.destroy?.(); sw.pause(); fx.wakeLock.release(); });
  root.append(h('div', { class: 'tm-sw' }, disp, h('div', { class: 'tm-sw-btns' }, left, right), lapList));
  onTick(sw.state);
}
