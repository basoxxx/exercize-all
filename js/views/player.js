// player.js (P3): workout preview, guided player, summary (§5.7).
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import { createPhaseTimer } from '../core/clock.js';
import { EX } from '../data/exercises.js';
import { createFigure, figureThumb } from '../figure/figure.js';
import * as programs from '../engine/programs.js';
import * as progression from '../engine/progression.js';
import * as stats from '../engine/stats.js';

const { h } = ui;
const RESUME_MAX_MS = 3 * 3600 * 1000;
const SUMMARY_KEY = 'ea-ui:last-summary';
const FEEDBACK = [{ value: 1, label: 'Facile' }, { value: 2, label: 'Giusto' }, { value: 3, label: 'Difficile' }];
const KIND_BY_PREFIX = { d: 'plan', q: 'quick', x: 'single' };
let mutedPrev = null;   // settings before the in-player mute toggle
const KIND_LABEL = { straight: 'Forza', circuit: 'Circuito', hiit: 'HIIT', flow: 'Mobilità' };

// ======================================================================
// shared helpers (also used by plan.js)
// ======================================================================

export function exOf(exId) { return EX[exId] || progression.exInfo(exId); }

export function thumbHTML(exId, size = 56) {
  const ex = exOf(exId);
  try { return figureThumb(ex.anim || exId, { size, highlight: ex.primary || [] }); } catch { return ''; }
}

/** '3 × 12', '3 × 30″', '2 × 10 per lato' */
export function fmtSetsTarget(item) {
  const t = item.unit === 'sec' ? `${item.target}″` : String(item.target);
  return `${item.sets > 1 ? `${item.sets} × ` : ''}${t}${item.perSide ? ' per lato' : ''}`;
}

/** Block list for previews (plan day detail + workout preview). */
export function sessionBlocksEl(session, { linkToLibrary = true } = {}) {
  const wrap = h('div', { class: 'wk-blocks' });
  for (const b of session?.blocks || []) {
    const head = h('div', { class: 'wk-block-head' },
      h('span', { class: 't-cap' }, b.title),
      b.mode === 'circuit' && b.rounds > 1 ? h('span', { class: 'wk-block-rounds' }, `${b.rounds} giri`) : null);
    const list = h('div', { class: 'list' });
    for (const it of b.items) {
      const ex = exOf(it.exId);
      const sub = b.mode === 'circuit' && b.rounds > 1
        ? `${it.unit === 'sec' ? `${it.target}″` : `× ${it.target}`}${it.perSide ? ' per lato' : ''}${it.restSec ? ` · rec. ${it.restSec}″` : ''}`
        : `${fmtSetsTarget(it)}${it.restSec && it.sets > 1 ? ` · rec. ${it.restSec}″` : ''}`;
      list.appendChild(ui.listRow({
        title: ex.name,
        subtitle: sub,
        left: h('div', { class: 'wk-thumb', html: thumbHTML(it.exId, 52) }),
        onClick: linkToLibrary && EX[it.exId] ? () => router.navigate(`#/library/${it.exId}`) : undefined,
      }));
    }
    wrap.append(h('div', { class: 'wk-block' }, head, list));
  }
  return wrap;
}

function activeFor(sid) {
  const a = store.get('activeSession');
  if (!a || a.sid !== sid) return null;
  const at = Date.parse(a.savedAt || a.startedAt);
  return Number.isFinite(at) && Date.now() - at < RESUME_MAX_MS ? a : null;
}

function countItems(session) {
  return (session.blocks || []).filter((b) => b.type !== 'warmup' && b.type !== 'cooldown').reduce((a, b) => a + b.items.length, 0);
}

// ======================================================================
// step expansion
// ======================================================================

/** Session → clock Phases. data: {exId, itemRef, setIdx, setsTotal, target, unit, side, block, kind, ...} */
export function buildSteps(session, prepSec = 5) {
  const flat = [];
  const seq = [];
  for (const b of session.blocks || []) {
    const refs = b.items.map((it) => { const ref = flat.length; flat.push({ ...it, ref, blockType: b.type, mode: b.mode }); return ref; });
    if (b.mode === 'circuit') {
      const rounds = Math.max(1, b.rounds || 1);
      for (let r = 0; r < rounds; r++) {
        refs.forEach((ref, i) => {
          const it = flat[ref];
          const lastInRound = i === refs.length - 1;
          const rest = lastInRound && r < rounds - 1 ? (b.roundRestSec || it.restSec || 0) : (it.restSec || 0);
          seq.push({ it, setIdx: r, setsTotal: rounds, rest, circuit: true, roundEnd: lastInRound && r < rounds - 1 });
        });
      }
    } else {
      for (const ref of refs) {
        const it = flat[ref];
        const n = Math.max(1, it.sets || 1);
        for (let s = 0; s < n; s++) seq.push({ it, setIdx: s, setsTotal: n, rest: it.restSec || 0, circuit: false });
      }
    }
  }
  const phases = [];
  const nameOf = (it) => exOf(it.exId).name;
  if (seq.length) {
    const f = seq[0].it;
    phases.push({ type: 'prep', label: 'Preparati', duration: Math.max(3, Number(prepSec) || 5), beepStart: 'rest',
      say: `Preparati: ${nameOf(f)}`, data: { kind: 'prep', exId: f.exId, itemRef: f.ref, setIdx: 0, nextRef: f.ref, nextSetIdx: 0, step: 0 } });
  }
  seq.forEach((s, k) => {
    const { it } = s;
    const ex = exOf(it.exId);
    const last = s.setIdx === s.setsTotal - 1;
    const base = { exId: it.exId, itemRef: it.ref, setIdx: s.setIdx, setsTotal: s.setsTotal, target: it.target, unit: it.unit,
      block: it.block || it.blockType, blockType: it.blockType, circuit: s.circuit, perSide: !!it.perSide, step: k, lastSet: last };
    const prefix = last && s.setsTotal > 1 ? 'Ultima serie. ' : '';
    const unitWord = it.unit === 'sec' ? 'secondi' : 'ripetizioni';
    const say = `${prefix}${ex.name}, ${it.target} ${unitWord}${it.perSide ? ' per lato' : ''}`;
    if (it.unit === 'sec') {
      if (it.perSide) {
        phases.push({ type: 'work', label: 'Lato sinistro', duration: it.target, halfBeep: it.target >= 30, say, data: { ...base, kind: 'work', side: 'sx' } });
        phases.push({ type: 'prep', label: 'Cambia lato', duration: 5, beepStart: 'rest', say: 'Cambia lato', data: { ...base, kind: 'switch', side: 'dx' } });
        phases.push({ type: 'work', label: 'Lato destro', duration: it.target, halfBeep: it.target >= 30, say: 'Lato destro', data: { ...base, kind: 'work', side: 'dx' } });
      } else {
        phases.push({ type: 'work', label: ex.name, duration: it.target, halfBeep: it.target >= 30, say, data: { ...base, kind: 'work', side: null } });
      }
    } else {
      phases.push({ type: 'work', label: ex.name, duration: null, say, data: { ...base, kind: 'work', side: null } });
    }
    const nxt = seq[k + 1];
    if (nxt && s.rest > 0) {
      const nName = nameOf(nxt.it);
      phases.push({ type: 'rest', label: s.roundEnd ? 'Fine giro' : 'Riposo', duration: s.rest, say: `Riposo. Prossimo: ${nName}`,
        data: { ...base, kind: 'rest', nextRef: nxt.it.ref, nextSetIdx: nxt.setIdx, nextSetsTotal: nxt.setsTotal, nextExId: nxt.it.exId,
          lastOfItem: last, roundEnd: !!s.roundEnd, transition: nxt.it.ref !== it.ref } });
    }
  });
  return { phases, flat, workSteps: seq.length };
}

// ======================================================================
// render
// ======================================================================

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container, params) {
  const [sid, mode] = params.path || [];
  if (!sid) { router.navigate('#/home', { replace: true }); return; }
  if (mode === 'play') return renderPlayer(container, sid, params.query || {});
  if (mode === 'done') return renderDone(container, sid);
  return renderPreview(container, sid);
}

// ----------------------------------------------------------------------
// Preview
// ----------------------------------------------------------------------
function notFound(container) {
  ui.setChrome({ title: 'Allenamento', tabs: false, back: true });
  container.append(h('div', { class: 'section' }, ui.emptyState({
    icon: 'info', title: 'Sessione non trovata', text: 'Questo allenamento non è disponibile. Crea un piano o scegli una sessione rapida.',
    cta: { label: 'Torna a Oggi', href: '#/home' },
  })));
}

function renderPreview(container, sid) {
  const session = programs.getSession(sid);
  if (!session) return notFound(container);
  ui.setChrome({ title: '', tabs: false, back: true });
  const first = (session.blocks.find((b) => b.type === 'main' || b.type === 'core') || session.blocks[0])?.items?.[0];
  const active = activeFor(sid);
  const hero = h('div', { class: 'wk-hero' },
    h('div', { class: 'wk-hero-fig', html: first ? thumbHTML(first.exId, 150) : '' }),
    h('div', { class: 'wk-hero-text' },
      h('div', { class: 't-cap wk-hero-cap' }, session.focus || KIND_LABEL[session.kind] || ''),
      h('h1', { class: 't-display' }, session.name),
      h('div', { class: 'wk-hero-meta' },
        h('span', { class: 'wk-meta' }, h('b', { class: 't-num' }, String(session.estMin)), ' min'),
        h('span', { class: 'wk-meta' }, h('b', { class: 't-num' }, String(countItems(session))), ' esercizi'),
        h('span', { class: 'wk-meta' }, KIND_LABEL[session.kind] || ''))));
  container.append(hero);
  if (session.deload) {
    container.append(h('div', { class: 'wk-banner wk-banner-calm' },
      h('span', { html: ui.icon('drop', 22) }),
      h('div', {}, h('b', {}, 'Settimana di scarico'), h('div', { class: 't-2' }, 'Meno serie e ripetizioni: il corpo recupera e si rafforza.'))));
  }
  container.append(sessionBlocksEl(session));
  const startNew = async () => {
    store.set('activeSession', null);
    router.navigate(`#/workout/${sid}/play`);
  };
  const cta = active
    ? h('div', { class: 'wk-cta stack' },
      ui.button('Riprendi', { icon: 'play', onClick: () => router.navigate(`#/workout/${sid}/play?resume=1`) }),
      ui.button('Ricomincia', { variant: 'secondary', icon: 'refresh', onClick: startNew }))
    : h('div', { class: 'wk-cta' }, ui.button('Inizia allenamento', { icon: 'play', onClick: startNew }));
  container.append(cta);
}

// ----------------------------------------------------------------------
// Player
// ----------------------------------------------------------------------
function ringSVG(cls) {
  const R = 108, C = 2 * Math.PI * R;
  const gid = `wkg-${cls}`;
  const el = h('div', { class: `wk-ring ${cls}`, html:
    `<svg viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">` +
    (cls === 'wk-ring-calm' ? '<stop offset="0" stop-color="#00E5FF"/><stop offset="1" stop-color="#00FFA8"/>' : '<stop offset="0" stop-color="#FF7A1A"/><stop offset="1" stop-color="#FFD60A"/>') +
    `</linearGradient></defs><circle cx="120" cy="120" r="${R}" class="wk-ring-track"/>` +
    `<circle cx="120" cy="120" r="${R}" class="wk-ring-arc" stroke="url(#${gid})" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 120 120)"/></svg>` });
  const num = h('div', { class: 'wk-ring-num t-num' }, '0');
  const lab = h('div', { class: 'wk-ring-label' }, '');
  el.append(h('div', { class: 'wk-ring-center' }, lab, num));
  const arc = el.querySelector('.wk-ring-arc');
  el.set = (frac, text, label) => {
    arc.setAttribute('stroke-dashoffset', (C * (1 - Math.max(0, Math.min(1, frac)))).toFixed(1));
    if (text != null) num.textContent = text;
    if (label != null) lab.textContent = label;
  };
  return el;
}

function renderPlayer(container, sid, query) {
  const session = programs.getSession(sid);
  if (!session) return notFound(container);
  ui.setChrome({ title: '', tabs: false, header: false });
  const settings = store.get('settings') || {};
  const { phases, flat, workSteps } = buildSteps(session, settings.prepSec ?? 5);
  if (!phases.length) return notFound(container);

  // ---------- state ----------
  const records = flat.map((it) => Array.from({ length: Math.max(1, it.mode === 'circuit' ? it.sets : it.sets || 1) }, () => ({ target: it.target, done: null, skipped: false, sides: {} })));
  const feedback = flat.map(() => null);
  const activeByRef = flat.map(() => 0);
  let startedAt = new Date().toISOString();
  let offsetSec = 0, offsetActive = 0, restSec = 0;
  let startIndex = 0;
  const resume = query.resume ? activeFor(sid) : null;
  if (resume) {
    startedAt = resume.startedAt || startedAt;
    offsetSec = Number(resume.elapsedSec) || 0;
    startIndex = Math.min(phases.length - 1, Math.max(0, resume.stepIndex | 0));
    (resume.items || []).forEach((it, i) => {
      if (!records[i] || it.exId !== flat[i].exId) return;
      (it.sets || []).forEach((s, j) => { if (records[i][j]) Object.assign(records[i][j], { done: s.done ?? null, skipped: !!s.skipped }); });
      feedback[i] = it.feedback ?? null;
      activeByRef[i] = Number(it.activeSec) || 0;
    });
    offsetActive = activeByRef.reduce((a, b) => a + b, 0);
  }

  let curIdx = null;
  let pending = null;         // exit reason for the current phase: 'done'|'skip'|'prev'|'jump'
  let exitElapsed = 0;
  let lastTotal = 0;
  let cueSpokenFor = -1;
  let finished = false;
  let openSheet = null;
  let fig = null;
  let destroyed = false;

  // ---------- DOM ----------
  const segs = h('div', { class: 'wk-segs' }, Array.from({ length: workSteps }, () => h('i', {}, h('b'))));
  const elapsedEl = h('div', { class: 'wk-elapsed t-num' }, '0:00');
  const soundBtn = h('button', { type: 'button', class: 'wk-icon-btn', 'aria-label': 'Audio', onClick: () => toggleSound() });
  const closeBtn = h('button', { type: 'button', class: 'wk-icon-btn', 'aria-label': 'Chiudi', html: ui.icon('close', 22), onClick: () => router.navigate(`#/workout/${sid}`) });
  const top = h('div', { class: 'wk-top' }, segs, h('div', { class: 'wk-topbar' }, closeBtn, elapsedEl, soundBtn));

  // work layout
  const figWrap = h('div', { class: 'wk-fig' });
  const sideTag = h('div', { class: 'wk-side' });
  const nameEl = h('h1', { class: 'wk-name t-display' });
  const setEl = h('div', { class: 'wk-set' });
  const bigEl = h('div', { class: 'wk-big t-num' });
  const barFill = h('i');
  const timeBar = h('div', { class: 'wk-timebar' }, barFill);
  const cueEl = h('div', { class: 'wk-cue' });
  const infoBtn = h('button', { type: 'button', class: 'wk-info', 'aria-label': 'Come si esegue', html: ui.icon('info', 22), onClick: () => showInfo() });
  const doneBtn = ui.button('Fatto ✓', { onClick: () => { if (!timer.state.running) timer.resume(); exit('done'); } });
  doneBtn.classList.add('wk-done-btn');
  const workView = h('div', { class: 'wk-work' },
    h('div', { class: 'wk-fig-stage' }, figWrap, sideTag, infoBtn),
    h('div', { class: 'wk-work-text' }, setEl, nameEl, bigEl, timeBar, cueEl),
    doneBtn);

  // rest layout
  const ring = ringSVG('wk-ring-calm');
  const restTitle = h('div', { class: 'wk-rest-title t-cap' });
  const addBtn = ui.button('+15 s', { variant: 'secondary', block: false, small: true, onClick: () => timer.addTime(15) });
  const skipRestBtn = ui.button('Salta', { variant: 'secondary', block: false, small: true, onClick: () => exit('skip') });
  const askWrap = h('div', { class: 'wk-ask' });
  const nextCard = h('div', { class: 'wk-next' });
  const restView = h('div', { class: 'wk-rest' }, restTitle, ring, h('div', { class: 'wk-rest-btns' }, addBtn, skipRestBtn), askWrap, nextCard);

  const pausedEl = h('div', { class: 'wk-paused' }, 'In pausa');
  const prevBtn = h('button', { type: 'button', class: 'wk-ctl', 'aria-label': 'Indietro', html: ui.icon('prev', 28), onClick: () => exit('prev') });
  const playBtn = h('button', { type: 'button', class: 'wk-ctl wk-ctl-main', 'aria-label': 'Pausa', onClick: () => togglePause() });
  const nextBtn = h('button', { type: 'button', class: 'wk-ctl', 'aria-label': 'Salta', html: ui.icon('skip', 28), onClick: () => exit('skip') });
  const controls = h('div', { class: 'wk-controls' }, prevBtn, playBtn, nextBtn);

  const root = h('div', { class: 'wk-player' }, top, h('div', { class: 'wk-stage' }, workView, restView, pausedEl), controls);
  container.append(root);

  try {
    const size = Math.min(320, Math.max(200, (window.innerWidth || 390) - 70), Math.max(180, (window.innerHeight || 844) * 0.36));
    fig = createFigure(figWrap, exOf(flat[0].exId).anim || flat[0].exId, { size, highlight: exOf(flat[0].exId).primary || [] });
  } catch (e) { console.warn('[player] figure', e); fig = null; }

  // ---------- helpers ----------
  const paintSound = () => {
    const s = store.get('settings') || {};
    const on = s.sound !== false || s.voice !== false;
    soundBtn.innerHTML = ui.icon('sound', 22);
    soundBtn.classList.toggle('off', !on);
  };
  const toggleSound = () => {
    const s = store.get('settings') || {};
    const on = s.sound !== false || s.voice !== false;
    store.update('settings', (d) => {
      if (on) { mutedPrev = { sound: d.sound, voice: d.voice }; d.sound = false; d.voice = false; }
      else { d.sound = mutedPrev?.sound ?? true; d.voice = mutedPrev?.voice ?? true; mutedPrev = null; }
    });
    if (on) fx.stopSpeaking();
    paintSound();
    ui.toast(on ? 'Audio disattivato' : 'Audio attivato', { ms: 1200 });
  };
  const paintPlay = () => {
    const running = timer.state.running;
    playBtn.innerHTML = ui.icon(running ? 'pause' : 'play', 34);
    playBtn.setAttribute('aria-label', running ? 'Pausa' : 'Riprendi');
    root.classList.toggle('is-paused', !running && !finished);
  };
  const togglePause = () => { timer.toggle(); paintPlay(); if (!timer.state.running) fx.stopSpeaking(); };

  function showInfo() {
    const p = phases[curIdx ?? 0];
    const ex = exOf(p?.data?.exId || p?.data?.nextExId);
    const wasRunning = timer.state.running;
    if (wasRunning) { timer.pause(); paintPlay(); }
    const content = h('div', { class: 'wk-info-sheet' },
      ex.desc ? h('p', { class: 't-2' }, ex.desc) : null,
      ex.steps?.length ? h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Come si esegue'), h('ol', { class: 'wk-ol' }, ex.steps.map((s) => h('li', {}, s)))) : null,
      ex.mistakes?.length ? h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Errori comuni'), h('ul', { class: 'wk-ul' }, ex.mistakes.map((s) => h('li', {}, s)))) : null,
      ex.breathing ? h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Respirazione'), h('p', {}, ex.breathing)) : null,
      ex.safety ? h('div', { class: 'section' }, h('span', { class: 't-cap' }, 'Sicurezza'), h('p', {}, ex.safety)) : null);
    openSheet = ui.sheet({ title: ex.name, content, actions: [{ label: 'Continua', onClick: () => {} }],
      onClose: () => { openSheet = null; if (wasRunning && !destroyed && !finished) { timer.resume(); paintPlay(); } } });
  }

  function recordWork(i, reason, elapsed) {
    const p = phases[i];
    const d = p?.data;
    if (!d || d.kind !== 'work') return;
    const rec = records[d.itemRef]?.[d.setIdx];
    if (!rec) return;
    let v;
    if (d.unit === 'sec') v = reason === 'skip' ? Math.min(d.target, Math.floor(elapsed || 0)) : d.target;
    else v = reason === 'skip' ? 0 : d.target;
    if (d.side) {
      rec.sides[d.side] = v;
      rec.done = Math.min(...Object.values(rec.sides));
    } else rec.done = v;
    rec.skipped = reason === 'skip' && rec.done === 0;
  }

  function exit(reason) {
    if (finished || destroyed) return;
    const st = timer.state;
    pending = reason;
    exitElapsed = st.elapsedPhase;
    if (reason === 'prev') timer.prev();
    else timer.next();
  }

  function partialItems() {
    return flat.map((it, i) => ({
      exId: it.exId, unit: it.unit, block: logBlock(it),
      sets: records[i].map((r) => ({ target: r.target, done: r.done, skipped: r.skipped })),
      feedback: feedback[i], activeSec: Math.round(activeByRef[i]), skipped: false,
    }));
  }
  function persist() {
    if (finished) return;
    store.set('activeSession', { sid, startedAt, stepIndex: curIdx ?? 0, elapsedSec: Math.round(offsetSec + timer.state.elapsedTotal),
      items: partialItems(), savedAt: new Date().toISOString() });
  }

  function setLabel(d) {
    const word = d.circuit ? 'Giro' : 'Serie';
    return `${word} ${d.setIdx + 1} di ${d.setsTotal}`;
  }

  function paintSegs(idx, frac = 0) {
    const step = phases[idx]?.data?.step ?? 0;
    const isWork = phases[idx]?.data?.kind === 'work';
    [...segs.children].forEach((seg, i) => {
      const f = i < step ? 1 : i === step ? (isWork ? Math.max(0.08, frac) : (phases[idx].data.kind === 'rest' ? 1 : 0)) : 0;
      seg.firstChild.style.width = `${f * 100}%`;
    });
  }

  function showPhase(p, idx) {
    const d = p.data || {};
    const isWork = d.kind === 'work';
    root.classList.toggle('mode-work', isWork);
    root.classList.toggle('mode-rest', !isWork);
    root.dataset.kind = d.kind;
    if (isWork) {
      const ex = exOf(d.exId);
      fig?.setAnim?.(ex.anim || d.exId);
      fig?.setHighlight?.(ex.primary || []);
      fig?.play?.();
      nameEl.textContent = ex.name;
      setEl.textContent = setLabel(d);
      sideTag.textContent = d.side === 'sx' ? 'Lato sinistro' : d.side === 'dx' ? 'Lato destro' : d.perSide ? 'Per lato' : '';
      sideTag.hidden = !sideTag.textContent;
      const cues = ex.cues || [];
      cueEl.textContent = cues.length ? cues[(d.setIdx + d.step) % cues.length] : '';
      if (d.unit === 'sec') {
        bigEl.textContent = String(d.target);
        timeBar.hidden = false;
        doneBtn.hidden = true;
      } else {
        bigEl.innerHTML = `<span class="wk-x">×</span>${d.target}${d.perSide ? '<span class="wk-per">per lato</span>' : ''}`;
        timeBar.hidden = true;
        doneBtn.hidden = false;
      }
      root.classList.toggle('timed', d.unit === 'sec');
    } else {
      fig?.pause?.();
      const nextRef = d.kind === 'rest' ? d.nextRef : d.itemRef;
      const nextSet = d.kind === 'rest' ? d.nextSetIdx : d.setIdx;
      const nx = flat[nextRef];
      restTitle.textContent = d.kind === 'prep' ? 'Preparati' : d.kind === 'switch' ? 'Cambia lato' : (d.roundEnd ? 'Fine giro · recupera' : 'Riposo');
      root.classList.toggle('is-prep', d.kind !== 'rest');
      addBtn.hidden = d.kind !== 'rest';
      ring.classList.toggle('wk-ring-warm', d.kind !== 'rest');
      // next card
      ui.clear(nextCard);
      if (nx) {
        const nex = exOf(nx.exId);
        const nTarget = nx.unit === 'sec' ? `${nx.target}″` : `× ${nx.target}`;
        const nSets = d.kind === 'rest' ? d.nextSetsTotal : d.setsTotal;
        nextCard.append(
          h('div', { class: 'wk-next-thumb', html: thumbHTML(nx.exId, 64) }),
          h('div', { class: 'wk-next-text' },
            h('div', { class: 't-cap' }, d.kind === 'switch' ? 'Ora' : 'Prossimo'),
            h('div', { class: 'wk-next-name' }, nex.name),
            h('div', { class: 't-2' }, `${nTarget}${nx.perSide ? ' per lato' : ''} · ${nx.mode === 'circuit' ? 'Giro' : 'Serie'} ${(nextSet ?? 0) + 1} di ${nSets ?? nx.sets}`)));
      }
      // ask reps + feedback for the set just finished
      ui.clear(askWrap);
      if (d.kind === 'rest') {
        const rec = records[d.itemRef]?.[d.setIdx];
        if (rec && d.unit === 'reps') {
          const st = ui.stepper({ value: rec.done ?? d.target, min: 0, max: Math.max(d.target * 3, d.target + 20), onChange: (v) => { rec.done = v; rec.skipped = false; persist(); } });
          askWrap.append(h('div', { class: 'wk-ask-row' }, h('div', { class: 'wk-ask-label' }, d.perSide ? 'Ripetizioni fatte (per lato)' : 'Ripetizioni fatte'), st));
        }
        const it = flat[d.itemRef];
        if (d.lastOfItem && it && (it.block === 'main' || it.block === 'core')) {
          const fbChips = ui.chips(FEEDBACK, feedback[d.itemRef], (v) => { feedback[d.itemRef] = v; persist(); });
          fbChips.classList.add('wk-fb');
          askWrap.append(h('div', { class: 'wk-ask-row' }, h('div', { class: 'wk-ask-label' }, `Com'era ${exOf(it.exId).name}?`), fbChips));
        }
      }
    }
    paintSegs(idx, 0);
    paintPlay();
  }

  function onTick(state) {
    if (destroyed) return;
    const p = state.phase;
    if (!p) return;
    const d = p.data || {};
    const dt = Math.max(0, state.elapsedTotal - lastTotal);
    lastTotal = state.elapsedTotal;
    if (d.kind === 'work') activeByRef[d.itemRef] += dt; else restSec += dt;
    elapsedEl.textContent = ui.fmtClock(Math.floor(offsetSec + state.elapsedTotal));
    if (d.kind === 'work') {
      if (p.duration != null) {
        const rem = Math.max(0, state.remaining ?? 0);
        bigEl.textContent = String(Math.ceil(rem - 1e-6));
        const frac = p.duration ? 1 - rem / p.duration : 0;
        barFill.style.width = `${frac * 100}%`;
        paintSegs(state.index, d.side === 'dx' ? 0.5 + frac / 2 : d.side === 'sx' ? frac / 2 : frac);
        if (p.duration >= 20 && cueSpokenFor !== state.index && state.elapsedPhase >= p.duration * 0.4) {
          cueSpokenFor = state.index;
          const cues = exOf(d.exId).cues || [];
          if (cues.length) fx.speak(cues[Math.floor(Math.random() * cues.length)], { interrupt: false });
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
    const prevIdx = curIdx;
    const reason = pending || 'natural';
    pending = null;
    if (prevIdx != null && reason !== 'prev' && reason !== 'jump' && idx > prevIdx) {
      for (let i = prevIdx; i < idx; i++) recordWork(i, i === prevIdx ? reason : 'natural', i === prevIdx ? exitElapsed : null);
    }
    curIdx = idx;
    showPhase(phase, idx);
    persist();
  }

  function onDone(state) {
    if (destroyed || finished) return;
    const reason = pending || 'natural';
    pending = null;
    if (curIdx != null) recordWork(curIdx, reason, exitElapsed);
    finished = true;
    lastTotal = state.elapsedTotal;
    finishWorkout(Math.round(offsetSec + state.elapsedTotal));
  }

  const timer = createPhaseTimer({ phases, onTick, onPhase, onDone, tickMs: 100 });

  // ---------- finishing ----------
  function logBlock(it) {
    const b = it.block || it.blockType;
    return ['warmup', 'main', 'core', 'finisher', 'cooldown'].includes(b) ? b : 'main';
  }

  function finishWorkout(durationSec) {
    router.setLeaveGuard(null);
    fx.wakeLock.release();
    fig?.pause?.();
    root.classList.add('is-finished');
    fx.speak('Allenamento completato, ottimo lavoro!');
    let overall = null;
    // the last main item has no following rest → ask its feedback here
    const lastWork = [...phases].reverse().find((p) => p.data?.kind === 'work')?.data;
    const lastIt = lastWork ? flat[lastWork.itemRef] : null;
    const askLast = lastIt && (lastIt.block === 'main' || lastIt.block === 'core') && feedback[lastIt.ref] == null;
    const content = h('div', { class: 'wk-final' },
      h('div', { class: 'wk-final-hero', html: ui.icon('trophy', 44) }),
      h('p', { class: 't-2 t-center' }, 'Com\'è andato l\'allenamento nel complesso?'),
      (() => { const c = ui.chips(FEEDBACK, overall, (v) => { overall = v; }); c.classList.add('wk-fb', 'wk-fb-center'); return c; })(),
      askLast ? h('p', { class: 't-2 t-center', style: { marginTop: '14px' } }, `E ${exOf(lastIt.exId).name}?`) : null,
      askLast ? (() => { const c = ui.chips(FEEDBACK, null, (v) => { feedback[lastIt.ref] = v; }); c.classList.add('wk-fb', 'wk-fb-center'); return c; })() : null);
    let saved = false;
    const save = () => {
      if (saved) return;
      saved = true;
      const result = saveWorkout({ durationSec, overall });
      try { sessionStorage.setItem(SUMMARY_KEY, JSON.stringify(result)); } catch { /* ignore */ }
      router.navigate(`#/workout/${sid}/done`, { replace: true });
    };
    openSheet = ui.sheet({ title: 'Allenamento completato!', content, dismissible: false,
      actions: [{ label: 'Salva e vedi il riepilogo', icon: 'check', onClick: save }], onClose: () => { openSheet = null; } });
  }

  function saveWorkout({ durationSec, overall }) {
    const kind = KIND_BY_PREFIX[sid[0]] || 'quick';
    const items = flat.map((it, i) => {
      const sets = records[i].map((r) => ({ target: r.target, done: Math.max(0, Math.round(r.done ?? 0)) }));
      const main = it.block === 'main' || it.block === 'core';
      return { exId: it.exId, unit: it.unit, block: logBlock(it), sets, feedback: feedback[i] ?? (main ? 2 : null),
        skipped: records[i].every((r) => (r.done ?? 0) === 0) };
    });
    const activeSec = Math.round(activeByRef.reduce((a, b) => a + b, 0));
    let kcal = 0;
    try {
      flat.forEach((it, i) => { kcal += stats.kcalFor({ met: exOf(it.exId).met || 4, durationSec: activeByRef[i], kind: 'workout' }) || 0; });
      kcal += stats.kcalFor({ met: 2, durationSec: Math.max(0, durationSec - activeSec), kind: 'workout' }) || 0;
    } catch { /* stats stub */ }
    const log = {
      id: store.uid(), date: ui.todayISO(), startedAt, endedAt: new Date().toISOString(), durationSec, activeSec, kind, sid,
      templateId: session.templateId || undefined, name: session.name, deload: !!session.deload, kcal: Math.round(kcal), feedback: overall ?? null, items,
    };
    if (!log.templateId) delete log.templateId;
    const before = {};
    const P0 = store.get('progress')?.ex || {};
    for (const it of items) before[it.exId] = P0[it.exId]?.bestSet || 0;
    store.update('workouts', (w) => { const arr = Array.isArray(w) ? w : []; arr.push(log); return arr; });
    store.set('activeSession', null);
    let changes = [];
    try { changes = progression.applySession(log) || []; } catch (e) { console.warn('[player] progression', e); }
    let badges = [];
    try { badges = stats.checkAchievements() || []; } catch (e) { console.warn('[player] achievements', e); }
    const P1 = store.get('progress')?.ex || {};
    const prs = items.filter((it) => !it.skipped && before[it.exId] > 0 && (P1[it.exId]?.bestSet || 0) > before[it.exId])
      .map((it) => ({ exId: it.exId, from: before[it.exId], to: P1[it.exId].bestSet, unit: it.unit }));
    const uniquePrs = [...new Map(prs.map((p) => [p.exId, p])).values()];
    return { sid, logId: log.id, changes, prs: uniquePrs, badges: badges.map((b) => ({ id: b.id, name: b.name, desc: b.desc, icon: b.icon, color: b.color })) };
  }

  // ---------- start ----------
  paintSound();
  router.setLeaveGuard(async () => {
    if (finished) return true;
    const wasRunning = timer.state.running;
    if (wasRunning) { timer.pause(); paintPlay(); }
    const ok = await ui.confirmDialog('Vuoi interrompere l\'allenamento? Potrai riprenderlo entro 3 ore.', { okLabel: 'Interrompi', cancelLabel: 'Continua', danger: true });
    if (!ok && wasRunning && !destroyed) { timer.resume(); paintPlay(); }
    return ok;
  });
  fx.unlock();
  fx.wakeLock.acquire();
  timer.start();
  if (startIndex > 0) { pending = 'jump'; timer.goTo(startIndex); }

  return () => {
    destroyed = true;
    timer.destroy();
    fx.stopSpeaking();
    fx.wakeLock.release();
    try { fig?.destroy?.(); } catch { /* ignore */ }
    openSheet?.close?.();
  };
}

// ----------------------------------------------------------------------
// Done / summary
// ----------------------------------------------------------------------
function renderDone(container, sid) {
  ui.setChrome({ title: '', tabs: false, header: false });
  let summary = null;
  try { summary = JSON.parse(sessionStorage.getItem(SUMMARY_KEY) || 'null'); } catch { summary = null; }
  const logs = store.get('workouts') || [];
  const log = (summary && logs.find((l) => l.id === summary.logId)) || [...logs].reverse().find((l) => l.sid === sid);
  if (!log) { router.navigate(`#/workout/${sid}`, { replace: true }); return; }
  if (!summary || summary.logId !== log.id) summary = { changes: [], prs: [], badges: [] };

  const setsDone = log.items.reduce((a, it) => a + it.sets.filter((s) => s.done > 0).length, 0);
  const reps = log.items.filter((it) => it.unit === 'reps').reduce((a, it) => a + it.sets.reduce((b, s) => b + (s.done || 0), 0), 0);
  const stat = (val, label) => h('div', { class: 'wk-stat' }, h('div', { class: 'wk-stat-val t-num' }, val), h('div', { class: 'wk-stat-label' }, label));

  const wrap = h('div', { class: 'wk-summary' },
    h('div', { class: 'wk-sum-hero' },
      h('div', { class: 'wk-sum-badge', html: ui.icon('check', 46) }),
      h('div', { class: 't-cap' }, ui.fmtDate(log.date, 'long')),
      h('h1', { class: 't-display' }, 'Ottimo lavoro!'),
      h('div', { class: 't-2' }, log.name)),
    h('div', { class: 'wk-stats' },
      stat(ui.fmtClock(log.durationSec), 'Durata'),
      stat(String(log.kcal || 0), 'kcal'),
      stat(String(setsDone), 'Serie'),
      stat(String(reps), 'Ripetizioni')));

  if (summary.prs?.length) {
    const list = h('div', { class: 'list' }, summary.prs.map((p) => ui.listRow({
      title: exOf(p.exId).name, subtitle: `Record personale: ${p.to}${p.unit === 'sec' ? '″' : ''} (prima ${p.from}${p.unit === 'sec' ? '″' : ''})`,
      left: h('span', { class: 'wk-pr-ic', html: ui.icon('trophy', 22) }), right: null,
    })));
    wrap.append(h('div', { class: 'section' }, h('h2', { class: 'wk-sec-title' }, 'Nuovi record'), list));
  }

  const changes = summary.changes || [];
  const TYPE_ICON = { reps_up: 'bolt', variation_up: 'star', set_added: 'plus', range_up: 'trophy', reps_down: 'refresh', variation_down: 'refresh', hold: 'check', deload_scheduled: 'drop' };
  const nextList = changes.length
    ? h('div', { class: 'list' }, changes.map((c) => ui.listRow({
      title: c.message, left: h('span', { class: `wk-ch-ic wk-ch-${c.type}`, html: ui.icon(TYPE_ICON[c.type] || 'check', 20) }), right: null,
    })))
    : h('div', { class: 'card t-2' }, 'Mantieni gli stessi obiettivi: stai consolidando la tecnica.');
  wrap.append(h('div', { class: 'section wk-nexttime' }, h('h2', { class: 'wk-sec-title' }, 'La prossima volta'), nextList));

  if (summary.badges?.length) {
    wrap.append(h('div', { class: 'section' }, h('h2', { class: 'wk-sec-title' }, 'Nuovi badge'),
      h('div', { class: 'list' }, summary.badges.map((b) => ui.listRow({
        title: b.name, subtitle: b.desc, left: h('span', { class: 'wk-pr-ic', html: ui.icon(b.icon || 'trophy', 22) }), right: null,
        onClick: () => router.navigate('#/progress/badges'),
      })))));
  }
  wrap.append(h('div', { class: 'wk-cta' }, ui.button('Fine', { onClick: () => router.navigate('#/home') })));
  container.append(wrap);
}
