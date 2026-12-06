// progress.js (P5): summary, history, body log, records, badges. Charts are private helpers (inline SVG, no libraries).
import * as store from '../core/store.js';
import * as ui from '../core/ui.js';
import * as router from '../core/router.js';
import * as stats from '../engine/stats.js';
import { EX } from '../data/exercises.js';

const { h } = ui;

// ======================================================================
// Small helpers
// ======================================================================

let gradSeq = 0;
const nextId = (p) => `${p}${++gradSeq}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const FEEDBACK = { 1: 'Facile', 2: 'Giusto', 3: 'Difficile' };
const FEEL = { 1: 'Ottima', 2: 'Buona', 3: 'Dura' };

function monthLabel(iso) {
  const d = ui.parseISO(iso);
  return cap(d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }));
}

function units() { return (store.get('settings') || {}).units === 'imperial' ? 'imperial' : 'metric'; }

function svg(tag, attrs, ...children) { return h(tag, attrs, ...children); }

function sectionTitle(text, right) {
  return h('div', { class: 'pr-sec' }, h('h2', { class: 't-head' }, text), right || null);
}

function link(label, hash) {
  return h('button', { type: 'button', class: 'pr-link', onClick: () => router.navigate(hash) }, label);
}

// ======================================================================
// Charts
// ======================================================================

/** Rounded gradient bars, last bar highlighted, tap for value, dashed average. */
function barChart(el, { values, labels, color = '#C6FF3D', format = (v) => String(v) }) {
  const W = 340; const H = 200; const padT = 30; const padB = 26; const padX = 6;
  const n = values.length;
  const max = Math.max(...values, 1);
  const innerH = H - padT - padB;
  const slot = (W - padX * 2) / n;
  const bw = Math.min(30, slot * 0.62);
  const gid = nextId('bg');
  let sel = n - 1;
  const avg = values.reduce((a, b) => a + b, 0) / (n || 1);

  const root = svg('svg', { class: 'pr-chart pr-bar', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Grafico a barre' });
  const draw = () => {
    ui.clear(root);
    root.append(svg('defs', {},
      svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
        svg('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 1 }),
        svg('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0.35 }))));
    root.append(svg('line', { x1: padX, x2: W - padX, y1: H - padB, y2: H - padB, class: 'pr-axis' }));
    values.forEach((v, i) => {
      const bh = v > 0 ? Math.max(4, (v / max) * innerH) : 2;
      const x = padX + slot * i + (slot - bw) / 2;
      const y = H - padB - bh;
      const isSel = i === sel;
      root.append(svg('rect', {
        x, y, width: bw, height: bh, rx: Math.min(8, bw / 2.4), ry: Math.min(8, bw / 2.4),
        fill: v > 0 ? `url(#${gid})` : 'rgba(255,255,255,.08)', opacity: isSel || i === n - 1 ? 1 : 0.55,
        class: 'pr-bar-rect', dataset: { i },
      }));
      // generous invisible tap target
      root.append(svg('rect', { x: padX + slot * i, y: 0, width: slot, height: H - padB, fill: 'transparent', onClick: () => { sel = i; draw(); } }));
      root.append(svg('text', { x: padX + slot * i + slot / 2, y: H - 8, 'text-anchor': 'middle', class: 'pr-axis-text' }, labels[i] ?? ''));
      if (isSel) {
        const lx = Math.min(W - 24, Math.max(24, padX + slot * i + slot / 2));
        root.append(svg('text', { x: lx, y: Math.max(14, y - 8), 'text-anchor': 'middle', class: 'pr-bar-val' }, format(v)));
      }
    });
    if (avg > 0) {
      const ay = H - padB - (avg / max) * innerH;
      root.append(svg('line', { x1: padX, x2: W - padX, y1: ay, y2: ay, class: 'pr-avg' }));
      root.append(svg('text', { x: padX, y: ay - 4, 'text-anchor': 'start', class: 'pr-axis-text' }, `media ${format(Math.round(avg * 10) / 10)}`));
    }
  };
  draw();
  el.append(root);
  return root;
}

/** Catmull-Rom → cubic Bézier path through pts [{x,y}] (pixel space). */
function smoothPath(pts) {
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6; const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6; const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Smoothed line with gradient area, dots, min/max labels and tap tooltip. points: [{x:iso, y:number}] ascending. */
function lineChart(el, { points, format = (v) => String(v), color = '#C6FF3D' }) {
  const W = 340; const H = 210; const padL = 40; const padR = 14; const padT = 18; const padB = 28;
  const pts = points.filter((p) => Number.isFinite(p.y));
  const gid = nextId('lg');
  const root = svg('svg', { class: 'pr-chart pr-line', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Grafico lineare' });
  if (!pts.length) { el.append(root); return root; }
  const ys = pts.map((p) => p.y);
  let lo = Math.min(...ys); let hi = Math.max(...ys);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const padV = (hi - lo) * 0.12; lo -= padV; hi += padV;
  const t0 = pts[0].x; const span = Math.max(1, ui.diffDays(t0, pts[pts.length - 1].x));
  const X = (iso) => (pts.length === 1 ? (padL + W - padR) / 2 : padL + (ui.diffDays(t0, iso) / span) * (W - padL - padR));
  const Y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const px = pts.map((p) => ({ x: X(p.x), y: Y(p.y) }));
  const baseY = H - padB;

  root.append(svg('defs', {},
    svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
      svg('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.45 }),
      svg('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }))));
  // y ticks (≤ 4)
  for (let i = 0; i < 4; i++) {
    const v = lo + ((hi - lo) * i) / 3;
    const y = Y(v);
    root.append(svg('line', { x1: padL, x2: W - padR, y1: y, y2: y, class: 'pr-grid' }));
    root.append(svg('text', { x: padL - 6, y: y + 3.5, 'text-anchor': 'end', class: 'pr-axis-text' }, format(Math.round(v * 10) / 10)));
  }
  // x labels
  root.append(svg('text', { x: padL, y: H - 8, 'text-anchor': 'start', class: 'pr-axis-text' }, ui.fmtDate(pts[0].x, 'short')));
  if (pts.length > 1) root.append(svg('text', { x: W - padR, y: H - 8, 'text-anchor': 'end', class: 'pr-axis-text' }, ui.fmtDate(pts[pts.length - 1].x, 'short')));

  let linePath;
  if (pts.length === 1) {
    linePath = `M${padL},${px[0].y} L${W - padR},${px[0].y}`;
  } else {
    linePath = smoothPath(px);
    root.append(svg('path', { d: `${linePath} L${px[px.length - 1].x.toFixed(1)},${baseY} L${px[0].x.toFixed(1)},${baseY} Z`, fill: `url(#${gid})`, class: 'pr-area' }));
  }
  root.append(svg('path', { d: linePath, fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'pr-line-path' }));

  const dots = px.map((p, i) => {
    const c = svg('circle', { cx: p.x, cy: p.y, r: pts.length > 40 ? 2 : 3.5, fill: '#000', stroke: color, 'stroke-width': 2, class: 'pr-dot' });
    root.append(c);
    return c;
  });
  // min / max labels
  if (pts.length > 1) {
    const iMin = ys.indexOf(Math.min(...ys)); const iMax = ys.indexOf(Math.max(...ys));
    const lab = (i, above) => root.append(svg('text', {
      x: Math.min(W - padR - 14, Math.max(padL + 14, px[i].x)), y: px[i].y + (above ? -9 : 17), 'text-anchor': 'middle', class: 'pr-minmax',
    }, format(pts[i].y)));
    lab(iMax, true);
    if (iMin !== iMax) lab(iMin, false);
  }

  // tooltip
  const tip = svg('g', { class: 'pr-tip', style: { display: 'none' } });
  const tipRect = svg('rect', { rx: 8, ry: 8, height: 38, class: 'pr-tip-bg' });
  const tipV = svg('text', { class: 'pr-tip-v', 'text-anchor': 'middle' });
  const tipD = svg('text', { class: 'pr-tip-d', 'text-anchor': 'middle' });
  tip.append(tipRect, tipV, tipD);
  root.append(tip);
  const showTip = (i) => {
    dots.forEach((d, j) => d.setAttribute('r', j === i ? 6 : (pts.length > 40 ? 2 : 3.5)));
    const w = 88; const x = Math.min(W - w / 2 - 2, Math.max(w / 2 + 2, px[i].x));
    const y = Math.max(2, px[i].y - 52);
    tipRect.setAttribute('x', x - w / 2); tipRect.setAttribute('y', y); tipRect.setAttribute('width', w);
    tipV.setAttribute('x', x); tipV.setAttribute('y', y + 17); tipV.textContent = format(pts[i].y);
    tipD.setAttribute('x', x); tipD.setAttribute('y', y + 31); tipD.textContent = ui.fmtDate(pts[i].x, 'short');
    tip.style.display = '';
  };
  root.addEventListener('click', (e) => {
    const r = root.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    let best = 0; let bd = Infinity;
    px.forEach((p, i) => { const d = Math.abs(p.x - vx); if (d < bd) { bd = d; best = i; } });
    showTip(best);
  });
  el.append(root);
  return root;
}

// ======================================================================
// Shared UI
// ======================================================================

const TABS = [
  { value: 'overview', label: 'Riepilogo', hash: '#/progress' },
  { value: 'history', label: 'Storico', hash: '#/progress/history' },
  { value: 'body', label: 'Corpo', hash: '#/progress/body' },
  { value: 'records', label: 'Record', hash: '#/progress/records' },
  { value: 'badges', label: 'Badge', hash: '#/progress/badges' },
];

function tabsBar(active) {
  const seg = ui.segmented(TABS.map((t) => ({ value: t.value, label: t.label })), active, (v) => {
    router.navigate(TABS.find((t) => t.value === v).hash);
  });
  seg.classList.add('pr-tabs');
  return h('div', { class: 'pr-tabs-wrap' }, seg);
}

function tile(value, label, accent) {
  return h('div', { class: ['pr-tile', accent && `pr-tile-${accent}`] },
    h('div', { class: 'pr-tile-val t-num' }, value),
    h('div', { class: 'pr-tile-lab' }, label));
}

function fmtPR(r) {
  if (r.unit === 'm') return ui.fmtDist(r.bestSet);
  if (r.unit === 'sec' && r.kind === 'run') return ui.fmtClock(r.bestSet);
  if (r.unit === 'sec') return `${ui.fmtNum(r.bestSet)}″`;
  return `${ui.fmtNum(r.bestSet)} rip.`;
}

function badgeIcon(b, locked, size = 56) {
  return h('div', {
    class: ['pr-badge-ico', locked && 'locked'], style: { width: `${size}px`, height: `${size}px`, '--bc': b.color },
    html: locked ? ui.icon('lock', Math.round(size * 0.46)) : ui.icon(b.icon, Math.round(size * 0.5)),
  });
}

function toastNewBadges(list) {
  if (!list || !list.length) return;
  ui.toast(`Nuovo badge: ${list.map((b) => b.name).join(', ')}`, { type: 'success', actionLabel: 'Vedi', onAction: () => router.navigate('#/progress/badges'), ms: 4500 });
}

// ======================================================================
// Overview
// ======================================================================

function renderOverview(c) {
  stats.checkAchievements();
  c.append(tabsBar('overview'));

  // streaks
  const ds = stats.dayStreak(); const ws = stats.weekStreak();
  c.append(h('div', { class: 'pr-grid2' },
    h('div', { class: 'pr-streak' },
      h('div', { class: 'pr-streak-ico', html: ui.icon('flame', 26) }),
      h('div', {}, h('div', { class: 'pr-streak-val t-num' }, String(ds)), h('div', { class: 'pr-tile-lab' }, ui.plural(ds, 'giorno di fila', 'giorni di fila')))),
    h('div', { class: 'pr-streak pr-streak-week' },
      h('div', { class: 'pr-streak-ico', html: ui.icon('calendar', 26) }),
      h('div', {}, h('div', { class: 'pr-streak-val t-num' }, String(ws)), h('div', { class: 'pr-tile-lab' }, ui.plural(ws, 'settimana piena', 'settimane piene'))))));

  // totals
  const t = stats.totals();
  c.append(sectionTitle('In totale'));
  c.append(h('div', { class: 'pr-grid3' },
    tile(ui.fmtNum(t.workouts), 'Allenamenti'),
    tile(t.minutes < 100 ? `${ui.fmtNum(t.minutes)} min` : `${ui.fmtNum(t.minutes / 60, 1)} h`, 'Tempo attivo'),
    tile(ui.fmtNum(t.kcal), 'kcal bruciate'),
    tile(ui.fmtDist(t.runKm * 1000), 'Corsa'),
    tile(ui.fmtNum(t.kegelSessions), 'Sessioni Kegel'),
    tile(ui.fmtNum(t.totalReps), 'Ripetizioni')));

  // weekly bar chart
  c.append(sectionTitle('Ultime 8 settimane'));
  const series = stats.weeklySeries(8);
  const METRICS = {
    minutes: { label: 'Minuti', key: 'minutes', color: '#C6FF3D', fmt: (v) => `${ui.fmtNum(v)} min` },
    sessions: { label: 'Sessioni', key: 'sessions', color: '#00E5FF', fmt: (v) => ui.fmtNum(v) },
    km: { label: 'Km', key: 'runKm', color: '#00FFA8', fmt: (v) => `${ui.fmtNum(v, v % 1 ? 1 : 0)} km` },
    kcal: { label: 'kcal', key: 'kcal', color: '#FF7A1A', fmt: (v) => `${ui.fmtNum(v)}` },
  };
  const chartBox = h('div', { class: 'pr-chart-box' });
  const drawBars = (m) => {
    ui.clear(chartBox);
    const M = METRICS[m];
    const values = series.map((s) => s[M.key]);
    if (values.every((v) => !v)) {
      chartBox.append(ui.emptyState({ icon: 'chart', title: 'Ancora nessun dato', text: 'Completa un allenamento per vedere qui i tuoi progressi settimanali.' }));
      return;
    }
    barChart(chartBox, { values, labels: series.map((s) => { const [, m, d] = s.weekStart.split('-'); return `${+d}/${+m}`; }), color: M.color, format: M.fmt });
  };
  c.append(h('div', { class: 'card pr-card' },
    ui.chips(Object.entries(METRICS).map(([value, m]) => ({ value, label: m.label })), 'minutes', drawBars, { scroll: true }),
    chartBox));
  drawBars('minutes');

  // heat strip: 12 weeks
  c.append(sectionTitle('Costanza · 12 settimane'));
  const mins = stats.minutesByDay();
  const todayIso = ui.todayISO();
  const start = ui.addDays(ui.mondayOf(todayIso), -7 * 11);
  const heat = h('div', { class: 'pr-heat', role: 'img', 'aria-label': 'Mappa di attività delle ultime 12 settimane' });
  for (let w = 0; w < 12; w++) {
    for (let d = 0; d < 7; d++) {
      const iso = ui.addDays(start, w * 7 + d);
      const future = iso > todayIso;
      const m = mins.get(iso) || 0;
      const lvl = future ? -1 : m <= 0 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 45 ? 3 : 4;
      heat.append(h('div', { class: ['pr-heat-cell', `lv${lvl}`, iso === todayIso && 'today'], title: `${ui.fmtDate(iso, 'short')}: ${Math.round(m)} min`, dataset: { date: iso, lv: lvl } }));
    }
  }
  c.append(h('div', { class: 'card pr-card' }, heat,
    h('div', { class: 'pr-heat-legend' }, h('span', {}, 'Meno'), ...[0, 1, 2, 3, 4].map((l) => h('i', { class: `pr-heat-cell lv${l}` })), h('span', {}, 'Più'))));

  // latest records
  const prs = stats.personalRecords();
  c.append(sectionTitle('Ultimi record', prs.length ? link('Vedi tutti', '#/progress/records') : null));
  if (!prs.length) {
    c.append(h('div', { class: 'card pr-card pr-muted' }, 'I tuoi record personali compariranno qui dopo i primi allenamenti.'));
  } else {
    c.append(h('div', { class: 'list' }, prs.slice(0, 3).map((r) => ui.listRow({
      title: r.name, subtitle: r.date ? ui.fmtDate(r.date, 'long') : '', right: h('b', { class: 'pr-pr-val' }, fmtPR(r)),
      onClick: () => router.navigate('#/progress/records'),
    }))));
  }

  // recent badges
  const ach = store.get('achievements') || { unlocked: {} };
  const recent = stats.BADGES.filter((b) => ach.unlocked?.[b.id]).sort((a, b) => ach.unlocked[b.id].localeCompare(ach.unlocked[a.id])).slice(0, 4);
  c.append(sectionTitle('Badge recenti', link(`${Object.keys(ach.unlocked || {}).length}/${stats.BADGES.length}`, '#/progress/badges')));
  if (!recent.length) {
    c.append(h('div', { class: 'card pr-card pr-muted' }, 'Sblocca il tuo primo badge completando un allenamento.'));
  } else {
    c.append(h('div', { class: 'pr-badge-row' }, recent.map((b) => h('div', { class: 'pr-badge-mini', onClick: () => router.navigate('#/progress/badges') },
      badgeIcon(b, false, 52), h('div', { class: 'pr-badge-mini-name' }, b.name)))));
  }
}

// ======================================================================
// History
// ======================================================================

function historyEntries() {
  const out = [];
  for (const l of store.get('workouts') || []) {
    out.push({ type: 'w', id: l.id, date: l.date, when: l.startedAt || `${l.date}T12:00:00`, log: l });
  }
  for (const l of store.get('runs') || []) {
    out.push({ type: 'r', id: l.id, date: l.date, when: l.startedAt || `${l.date}T12:00:00`, log: l });
  }
  for (const l of (store.get('kegel') || {}).logs || []) {
    out.push({ type: 'k', id: l.id, date: l.date, when: l.startedAt || `${l.date}T12:00:00`, log: l });
  }
  out.sort((a, b) => (a.when < b.when ? 1 : a.when > b.when ? -1 : 0));
  return out;
}

function entryRow(e) {
  const l = e.log;
  let title; let sub; let ic;
  if (e.type === 'w') {
    title = l.name || 'Allenamento';
    sub = `${ui.fmtDate(e.date, 'short')} · ${ui.fmtDuration(l.durationSec || 0)}${l.kcal ? ` · ${ui.fmtNum(l.kcal)} kcal` : ''}`;
    ic = l.kind === 'timer' ? 'timer' : 'bolt';
  } else if (e.type === 'r') {
    title = l.distanceM > 0 ? `Corsa · ${ui.fmtDist(l.distanceM)}` : 'Corsa';
    sub = `${ui.fmtDate(e.date, 'short')} · ${ui.fmtDuration(l.durationSec || 0)}${l.avgPaceSecKm && l.avgPaceSecKm <= 3600 ? ` · ${ui.fmtPace(l.avgPaceSecKm)}` : ''}`;
    ic = 'run';
  } else {
    title = 'Kegel';
    sub = `${ui.fmtDate(e.date, 'short')} · ${ui.fmtDuration(l.durationSec || 0)}${l.completed === false ? ' · interrotta' : ''}`;
    ic = 'drop';
  }
  const hash = e.type === 'r' ? `#/run/log/${e.id}` : `#/progress/history/${e.id}`;
  return ui.listRow({
    title, subtitle: sub,
    left: h('div', { class: ['pr-row-ico', `pr-row-${e.type}`], html: ui.icon(ic, 22) }),
    onClick: () => router.navigate(hash),
  });
}

function renderHistory(c) {
  c.append(tabsBar('history'));
  const entries = historyEntries();
  if (!entries.length) {
    c.append(ui.emptyState({ icon: 'calendar', title: 'Nessuna attività registrata', text: 'Gli allenamenti, le corse e le sessioni di Kegel completati compariranno qui.', cta: { label: 'Vai a Piano', href: '#/plan' } }));
    return;
  }
  const groups = new Map();
  for (const e of entries.slice(0, 500)) {
    const k = monthLabel(e.date);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  for (const [k, list] of groups) {
    c.append(h('div', { class: 'pr-month t-cap' }, k, h('span', {}, `${list.length}`)));
    c.append(h('div', { class: 'list' }, list.map(entryRow)));
  }
}

function setsText(it) {
  return (it.sets || []).map((s) => `${s.done ?? 0}/${s.target ?? '–'}`).join(' · ');
}

function renderHistoryDetail(c, id) {
  ui.setChrome({ title: 'Dettaglio', back: '#/progress/history' });
  const w = (store.get('workouts') || []).find((x) => x.id === id);
  const kg = ((store.get('kegel') || {}).logs || []).find((x) => x.id === id);
  const r = (store.get('runs') || []).find((x) => x.id === id);
  const del = (slice, label) => h('div', { style: { marginTop: '20px' } }, ui.button('Elimina', {
    variant: 'danger', icon: 'trash',
    onClick: async () => {
      if (!(await ui.confirmDialog(`Eliminare ${label}? L'operazione non si può annullare.`, { okLabel: 'Elimina', danger: true }))) return;
      store.update(slice, (v) => {
        if (slice === 'kegel') v.logs = (v.logs || []).filter((x) => x.id !== id);
        else return v.filter((x) => x.id !== id);
      });
      ui.toast('Eliminato', { type: 'success' });
      router.navigate('#/progress/history', { replace: true });
    },
  }));

  if (w) {
    c.append(h('div', { class: 'card pr-card' },
      h('div', { class: 't-cap' }, ui.fmtDate(w.date, 'long')),
      h('div', { class: 't-title', style: { marginTop: '4px' } }, w.name || 'Allenamento'),
      h('div', { class: 'pr-grid3', style: { marginTop: '14px' } },
        tile(ui.fmtDuration(w.durationSec || 0), 'Durata'),
        tile(ui.fmtNum(w.kcal || 0), 'kcal'),
        tile(w.feedback ? FEEDBACK[w.feedback] : '–', 'Sensazione')),
      w.deload ? h('div', { class: 'pr-chip-deload' }, 'Sessione di scarico') : null));
    const items = (w.items || []).filter((it) => (it.sets || []).length);
    if (items.length) {
      c.append(sectionTitle('Esercizi'));
      c.append(h('div', { class: 'list' }, items.map((it) => ui.listRow({
        title: EX?.[it.exId]?.name || it.exId,
        subtitle: it.skipped ? 'Saltato' : `${setsText(it)}${it.unit === 'sec' ? ' (secondi)' : ''}`,
        right: it.feedback ? h('span', { class: ['pr-fb', `fb${it.feedback}`] }, FEEDBACK[it.feedback]) : null,
      }))));
    } else {
      c.append(h('div', { class: 'card pr-card pr-muted', style: { marginTop: '12px' } }, 'Nessun dettaglio sugli esercizi per questa sessione.'));
    }
    c.append(del('workouts', 'questo allenamento'));
  } else if (kg) {
    c.append(h('div', { class: 'card pr-card' },
      h('div', { class: 't-cap' }, ui.fmtDate(kg.date, 'long')),
      h('div', { class: 't-title', style: { marginTop: '4px' } }, 'Sessione Kegel'),
      h('div', { class: 'pr-grid3', style: { marginTop: '14px' } },
        tile(ui.fmtDuration(kg.durationSec || 0), 'Durata'),
        tile(ui.fmtNum(kg.contractions || 0), 'Contrazioni'),
        tile(`Liv. ${kg.level ?? 1}`, kg.completed === false ? 'Interrotta' : 'Completata'))));
    c.append(del('kegel', 'questa sessione'));
  } else if (r) {
    c.append(h('div', { class: 'card pr-card' },
      h('div', { class: 't-cap' }, ui.fmtDate(r.date, 'long')),
      h('div', { class: 't-title', style: { marginTop: '4px' } }, 'Corsa'),
      h('div', { class: 'pr-grid3', style: { marginTop: '14px' } },
        tile(ui.fmtDist(r.distanceM || 0), 'Distanza'), tile(ui.fmtDuration(r.durationSec || 0), 'Durata'), tile(r.avgPaceSecKm ? ui.fmtPace(r.avgPaceSecKm) : '–', 'Passo'))));
    c.append(del('runs', 'questa corsa'));
  } else {
    c.append(ui.emptyState({ icon: 'info', title: 'Attività non trovata', text: 'Potrebbe essere stata eliminata.', cta: { label: 'Torna allo storico', href: '#/progress/history' } }));
  }
}

// ======================================================================
// Body
// ======================================================================

const BODY_METRICS = [
  { key: 'weightKg', label: 'Peso', kind: 'w', color: '#C6FF3D' },
  { key: 'waistCm', label: 'Vita', kind: 'l', color: '#FA114F' },
  { key: 'chestCm', label: 'Petto', kind: 'l', color: '#00E5FF' },
  { key: 'hipsCm', label: 'Fianchi', kind: 'l', color: '#FF7A1A' },
  { key: 'armCm', label: 'Braccio', kind: 'l', color: '#00FFA8' },
  { key: 'thighCm', label: 'Coscia', kind: 'l', color: '#FFD60A' },
];
const LB = 2.20462; const IN = 1 / 2.54;
const toDisp = (m, v) => (units() === 'imperial' ? v * (m.kind === 'w' ? LB : IN) : v);
const fromDisp = (m, v) => (units() === 'imperial' ? v / (m.kind === 'w' ? LB : IN) : v);
const unitOf = (m) => (units() === 'imperial' ? (m.kind === 'w' ? 'lb' : 'in') : (m.kind === 'w' ? 'kg' : 'cm'));
const r1 = (v) => Math.round(v * 10) / 10;

function bodyEntries() {
  return [...((store.get('body') || {}).entries || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
}

function saveBodyEntry(entry, originalDate) {
  store.update('body', (b) => {
    let list = b.entries || [];
    if (originalDate) list = list.filter((e) => e.date !== originalDate);
    const i = list.findIndex((e) => e.date === entry.date);
    if (i >= 0) list[i] = { ...list[i], ...entry }; else list.push(entry);
    list.sort((a, b2) => (a.date < b2.date ? -1 : 1));
    b.entries = list;
  });
  // keep the profile weight (used for kcal) in sync with the latest weigh-in
  const withW = bodyEntries().filter((e) => e.weightKg);
  const last = withW[withW.length - 1];
  if (last) {
    const p = store.get('profile');
    if (p && p.weightKg !== last.weightKg) store.update('profile', (pr) => { pr.weightKg = last.weightKg; });
  }
  toastNewBadges(stats.checkAchievements());
}

function openEntrySheet(existing, done) {
  const draft = existing ? { ...existing } : { date: ui.todayISO() };
  const original = existing?.date || null;
  const form = h('div', { class: 'pr-form' });
  form.append(ui.field({ label: 'Data', type: 'date', value: draft.date, max: ui.todayISO(), onInput: (v) => { if (v) draft.date = v; } }));
  for (const m of BODY_METRICS) {
    const cur = draft[m.key];
    form.append(ui.field({
      label: m.label, type: 'number', step: 0.1, min: 0, suffix: unitOf(m), name: m.key,
      value: cur != null ? r1(toDisp(m, cur)) : '',
      onInput: (v) => { draft[m.key] = v == null || Number.isNaN(v) ? null : fromDisp(m, v); },
    }));
  }
  form.append(ui.field({ label: 'Nota', type: 'text', value: draft.note || '', placeholder: 'Facoltativa', onInput: (v) => { draft.note = v; } }));
  const actions = [{
    label: 'Salva',
    onClick: () => {
      const entry = { date: draft.date };
      let any = false;
      for (const m of BODY_METRICS) {
        const v = draft[m.key];
        if (v != null && Number.isFinite(v) && v > 0) { entry[m.key] = Math.round(v * 100) / 100; any = true; }
      }
      if (!any) { ui.toast('Inserisci almeno una misura', { type: 'error' }); return false; }
      if (draft.note && draft.note.trim()) entry.note = draft.note.trim();
      if (!existing) saveBodyEntry(entry, null); else saveBodyEntry(entry, original);
      ui.toast('Misurazione salvata', { type: 'success' });
      done?.();
      return true;
    },
  }];
  if (existing) {
    actions.push({
      label: 'Elimina', variant: 'danger', close: false,
      onClick: async () => {
        if (!(await ui.confirmDialog('Eliminare questa misurazione?', { okLabel: 'Elimina', danger: true }))) return false;
        store.update('body', (b) => { b.entries = (b.entries || []).filter((e) => e.date !== original); });
        ui.toast('Misurazione eliminata');
        sh.close();
        done?.();
        return true;
      },
    });
  }
  actions.push({ label: 'Annulla', variant: 'secondary' });
  const sh = ui.sheet({ title: existing ? 'Modifica misurazione' : 'Nuova misurazione', content: form, actions });
}

function bmiInfo(kg, cm) {
  if (!kg || !cm) return null;
  const v = kg / ((cm / 100) ** 2);
  const label = v < 18.5 ? 'Sottopeso' : v < 25 ? 'Normopeso' : v < 30 ? 'Sovrappeso' : 'Obesità';
  return { v, label };
}

function renderBody(c, state) {
  c.append(tabsBar('body'));
  const entries = bodyEntries();
  const repaint = () => { ui.clear(c); renderBody(c, state); };

  c.append(h('div', { style: { margin: '12px 0' } }, ui.button('Aggiungi misurazione', { icon: 'plus', onClick: () => openEntrySheet(null, repaint) })));

  if (!entries.length) {
    c.append(ui.emptyState({ icon: 'chart', title: 'Nessuna misurazione', text: 'Registra peso e misure (vita, petto, fianchi…) per vedere come cambia il tuo corpo.' }));
    return;
  }

  const metricsWithData = BODY_METRICS.filter((m) => entries.some((e) => e[m.key] != null));
  if (!metricsWithData.find((m) => m.key === state.metric)) state.metric = metricsWithData[0]?.key || 'weightKg';
  const M = BODY_METRICS.find((m) => m.key === state.metric);

  const chartCard = h('div', { class: 'card pr-card' });
  c.append(chartCard);
  chartCard.append(ui.chips(metricsWithData.map((m) => ({ value: m.key, label: m.label })), state.metric, (v) => { state.metric = v; repaint(); }, { scroll: true }));
  chartCard.append(h('div', { style: { height: '10px' } }));
  chartCard.append(ui.segmented([{ value: '30', label: '30 giorni' }, { value: '90', label: '90 giorni' }, { value: 'all', label: 'Tutto' }], state.range, (v) => { state.range = v; repaint(); }));

  const today = ui.todayISO();
  let pts = entries.filter((e) => e[M.key] != null).map((e) => ({ x: e.date, y: r1(toDisp(M, e[M.key])) }));
  if (state.range !== 'all') {
    const cut = ui.addDays(today, -Number(state.range));
    const inRange = pts.filter((p) => p.x >= cut);
    pts = inRange.length ? inRange : pts.slice(-1);
  }
  const first = pts[0]; const last = pts[pts.length - 1];
  const delta = last && first ? r1(last.y - first.y) : 0;
  const u = unitOf(M);
  chartCard.append(h('div', { class: 'pr-delta' },
    h('div', { class: 'pr-delta-now t-num' }, last ? `${ui.fmtNum(last.y, 1)} ${u}` : '–'),
    pts.length > 1
      ? h('div', { class: ['pr-delta-chip', delta < 0 ? 'down' : delta > 0 ? 'up' : ''] }, `${delta > 0 ? '+' : ''}${ui.fmtNum(delta, 1)} ${u} dal ${ui.fmtDate(first.x, 'short')}`)
      : h('div', { class: 'pr-muted' }, 'Aggiungi un\'altra misura per vedere la variazione')));
  const box = h('div', { class: 'pr-chart-box' });
  chartCard.append(box);
  lineChart(box, { points: pts, color: M.color, format: (v) => ui.fmtNum(v, 1) });

  // BMI
  const profile = store.get('profile') || {};
  const lastW = [...entries].reverse().find((e) => e.weightKg)?.weightKg ?? profile.weightKg;
  const bmi = bmiInfo(lastW, profile.heightCm);
  if (bmi) {
    c.append(h('div', { class: 'card pr-card pr-bmi' },
      h('div', {}, h('div', { class: 't-cap' }, 'Indice di massa corporea'), h('div', { class: 'pr-bmi-val t-num' }, ui.fmtNum(bmi.v, 1))),
      h('div', { class: 'pr-bmi-label' }, bmi.label)));
  }

  c.append(sectionTitle('Misurazioni'));
  c.append(h('div', { class: 'list' }, [...entries].reverse().map((e) => {
    const parts = BODY_METRICS.filter((m) => e[m.key] != null).map((m) => `${m.label} ${m.kind === 'w' ? ui.fmtWeight(e[m.key]) : ui.fmtLen(e[m.key])}`);
    return ui.listRow({
      title: ui.fmtDate(e.date, 'long'), subtitle: parts.join(' · ') + (e.note ? ` — ${e.note}` : ''),
      right: h('span', { html: ui.icon('edit', 20) }),
      onClick: () => openEntrySheet(e, repaint),
    });
  })));
}

// ======================================================================
// Records
// ======================================================================

function renderRecords(c) {
  c.append(tabsBar('records'));
  const prs = stats.personalRecords();
  if (!prs.length) {
    c.append(ui.emptyState({ icon: 'trophy', title: 'Nessun record ancora', text: 'Completa qualche allenamento: i tuoi migliori risultati appariranno qui.', cta: { label: 'Vai a Piano', href: '#/plan' } }));
    return;
  }
  const exs = prs.filter((r) => r.kind === 'ex');
  const runs = prs.filter((r) => r.kind === 'run');
  if (exs.length) {
    c.append(sectionTitle('Esercizi'));
    c.append(h('div', { class: 'list' }, exs.map((r) => ui.listRow({
      title: r.name,
      subtitle: `${r.date ? ui.fmtDate(r.date, 'long') : ''}${r.bestTotal ? ` · totale ${ui.fmtNum(r.bestTotal)}${r.unit === 'sec' ? '″' : ''}` : ''}`,
      right: h('div', { class: 'pr-pr-right' }, h('b', { class: 'pr-pr-val' }, fmtPR(r)), h('span', { html: ui.icon('chevron-right', 18) })),
      onClick: () => {
        const series = stats.exerciseSeries(r.exId);
        const box = h('div', { class: 'pr-chart-box' });
        if (series.length) lineChart(box, { points: series.map((s) => ({ x: s.date, y: s.best })), format: (v) => (r.unit === 'sec' ? `${ui.fmtNum(v)}″` : ui.fmtNum(v)) });
        else box.append(h('div', { class: 'pr-muted' }, 'Nessun dato storico.'));
        ui.sheet({ title: r.name, content: h('div', {}, h('div', { class: 'pr-muted', style: { marginBottom: '8px' } }, 'Migliore serie per allenamento'), box), actions: [{ label: 'Chiudi', variant: 'secondary' }] });
      },
    }))));
  }
  if (runs.length) {
    c.append(sectionTitle('Corsa'));
    c.append(h('div', { class: 'list' }, runs.map((r) => ui.listRow({
      title: r.name, subtitle: r.date ? ui.fmtDate(r.date, 'long') : '', right: h('b', { class: 'pr-pr-val' }, fmtPR(r)),
    }))));
  }
}

// ======================================================================
// Badges
// ======================================================================

function renderBadges(c) {
  toastNewBadges(stats.checkAchievements());
  c.append(tabsBar('badges'));
  const ach = store.get('achievements') || { unlocked: {}, unseen: [] };
  const unseen = new Set(ach.unseen || []);
  const total = stats.BADGES.length;
  const got = stats.BADGES.filter((b) => ach.unlocked?.[b.id]).length;
  c.append(h('div', { class: 'card pr-card', style: { marginBottom: '14px' } },
    h('div', { class: 'pr-badges-head' }, h('div', { class: 'pr-streak-val t-num' }, `${got}/${total}`), h('div', { class: 'pr-tile-lab' }, 'badge sbloccati')),
    ui.progressBar(total ? got / total : 0)));
  c.append(h('div', { class: 'pr-badges' }, stats.BADGES.map((b) => {
    const date = ach.unlocked?.[b.id];
    return h('div', { class: ['pr-badge', !date && 'locked'], dataset: { badge: b.id } },
      badgeIcon(b, !date, 64),
      unseen.has(b.id) ? h('span', { class: 'pr-new' }, 'Nuovo') : null,
      h('div', { class: 'pr-badge-name' }, b.name),
      h('div', { class: 'pr-badge-desc' }, date ? `Sbloccato il ${ui.fmtDate(date, 'short')}` : b.desc));
  })));
  stats.markBadgesSeen();
}

// ======================================================================
// Entry point
// ======================================================================

export function render(container, params) {
  ui.setChrome({ title: 'Progressi', back: false }); // sub-tabs are siblings, not children: no back arrow
  const root = h('div', { class: 'pr-view' });
  container.append(root);
  const [sub, id] = params.path || [];
  try {
    if (sub === 'history' && id) renderHistoryDetail(root, id);
    else if (sub === 'history') renderHistory(root);
    else if (sub === 'body') renderBody(root, { metric: 'weightKg', range: 'all' });
    else if (sub === 'records') renderRecords(root);
    else if (sub === 'badges') renderBadges(root);
    else renderOverview(root);
  } catch (e) {
    console.error(e);
    root.append(ui.emptyState({ icon: 'info', title: 'Qualcosa è andato storto', text: 'Impossibile mostrare i progressi.' }));
  }
  return () => {};
}
