// library.js (P2): exercise list (#/library?cat=) and detail (#/library/<id>).
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import { EXERCISES, EX, CATEGORIES, MUSCLES, EQUIPMENT, LEVEL_LABEL, ytUrl, isAvailable } from '../data/exercises.js';
import { createFigure, figureThumb } from '../figure/figure.js';

const { h } = ui;
const CAT_ORDER = ['core', 'push', 'pull', 'legs', 'cardio', 'mobility', 'kegel'];
const CAT_SHORT = { core: 'Core', push: 'Spinta', pull: 'Trazione', legs: 'Gambe', cardio: 'Cardio', mobility: 'Mobilità', kegel: 'Kegel' };

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container, params) {
  const id = params.path[0];
  if (id) return renderDetail(container, id);
  return renderList(container, params.query || {});
}

// ---------------------------------------------------------------- helpers
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function fmtRange(ex) {
  const [a, b] = ex.range;
  const u = ex.unit === 'sec' ? 's' : 'rip.';
  return `${a}–${b} ${u}${ex.perSide ? ' per lato' : ''}`;
}

function levelDots(level) {
  return h('span', { class: 'lib-dots', 'aria-label': LEVEL_LABEL[level], title: LEVEL_LABEL[level] },
    [1, 2, 3].map((i) => h('i', { class: i <= level ? 'on' : '' })));
}

function muscleText(ex) {
  return ex.primary.map((m) => MUSCLES[m] || m).join(' · ');
}

// ---------------------------------------------------------------- list
function renderList(container, query) {
  ui.setChrome({ title: 'Esercizi' });
  let cat = CATEGORIES[query.cat] ? query.cat : 'all';
  let level = ['1', '2', '3'].includes(query.level) ? Number(query.level) : 0;
  let q = query.q || '';
  let figs = [];

  const page = h('div', { class: 'lib-page' });
  const search = h('input', {
    class: 'input lib-search', type: 'search', placeholder: 'Cerca esercizio o muscolo', value: q,
    'aria-label': 'Cerca esercizio', autocomplete: 'off', enterkeyhint: 'search',
  });
  const searchWrap = h('label', { class: 'lib-search-wrap' }, h('span', { class: 'lib-search-ic', html: searchIcon() }), search);

  const catChips = ui.chips(
    [{ value: 'all', label: 'Tutti' }, ...CAT_ORDER.map((c) => ({ value: c, label: CAT_SHORT[c] }))],
    cat, (v) => { cat = v; syncUrl(); paint(); }, { scroll: true });
  catChips.classList.add('lib-cats');
  const lvlSeg = ui.segmented(
    [{ value: 0, label: 'Tutti i livelli' }, { value: 1, label: 'Base' }, { value: 2, label: 'Medio' }, { value: 3, label: 'Avanzato' }],
    level, (v) => { level = v; syncUrl(); paint(); });
  lvlSeg.classList.add('lib-levels');

  const count = h('div', { class: 't-cap lib-count' });
  const listWrap = h('div', { class: 'lib-list-wrap' });
  page.append(searchWrap, catChips, lvlSeg, count, listWrap);
  container.append(page);

  function syncUrl() {
    const qs = new URLSearchParams();
    if (cat !== 'all') qs.set('cat', cat);
    if (level) qs.set('level', String(level));
    const s = qs.toString();
    const hash = '#/library' + (s ? '?' + s : '');
    if (location.hash !== hash) history.replaceState(history.state, '', hash);
  }

  function matches(ex) {
    if (cat !== 'all' && ex.cat !== cat) return false;
    if (level && ex.level !== level) return false;
    if (q) {
      const hay = norm([ex.name, ex.id, CATEGORIES[ex.cat], ...ex.primary.map((m) => MUSCLES[m]), ...ex.secondary.map((m) => MUSCLES[m])].join(' '));
      return norm(q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
    }
    return true;
  }

  function destroyFigs() { for (const f of figs) f.destroy(); figs = []; }

  function row(ex) {
    const thumb = h('div', { class: 'lib-thumb' });
    const fig = createFigure(thumb, ex.anim || ex.id, { size: 64, highlight: ex.primary });
    figs.push(fig);
    const equip = ex.equipment.length ? h('span', { class: 'lib-eq' }, ex.equipment.map((e) => EQUIPMENT[e]).join(', ')) : null;
    return h('a', { class: 'lib-row', href: `#/library/${ex.id}`, dataset: { id: ex.id } },
      thumb,
      h('div', { class: 'lib-row-main' },
        h('div', { class: 'lib-row-title' }, ex.name),
        h('div', { class: 'lib-row-sub' }, muscleText(ex)),
        h('div', { class: 'lib-row-meta' }, levelDots(ex.level), h('span', {}, fmtRange(ex)), equip)),
      h('span', { class: 'lib-chev', html: ui.icon('chevron-right', 18) }));
  }

  function paint() {
    destroyFigs();
    ui.clear(listWrap);
    const items = EXERCISES.filter(matches);
    count.textContent = `${items.length} ${ui.plural(items.length, 'esercizio', 'esercizi')}`;
    if (!items.length) {
      listWrap.append(ui.emptyState({ icon: 'info', title: 'Nessun esercizio', text: 'Prova a cambiare ricerca o filtri.' }));
      return;
    }
    const groups = cat === 'all' && !q ? CAT_ORDER : [null];
    for (const g of groups) {
      const list = items.filter((e) => g == null || e.cat === g);
      if (!list.length) continue;
      const sec = h('section', { class: 'lib-group' });
      if (g) sec.append(h('div', { class: 't-cap lib-group-title' }, CATEGORIES[g]));
      sec.append(h('div', { class: 'lib-list' }, list.map(row)));
      listWrap.append(sec);
    }
  }

  let tmr = 0;
  search.addEventListener('input', () => {
    clearTimeout(tmr);
    tmr = setTimeout(() => { q = search.value.trim(); paint(); }, 120);
  });

  paint();
  return () => { clearTimeout(tmr); destroyFigs(); };
}

function searchIcon() {
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
}

// ---------------------------------------------------------------- detail
function renderDetail(container, id) {
  const ex = EX[id];
  if (!ex) {
    ui.setChrome({ title: 'Esercizio', back: '#/library' });
    container.append(ui.emptyState({ icon: 'info', title: 'Esercizio non trovato', text: 'Questo esercizio non esiste nel catalogo.', cta: { label: 'Tutti gli esercizi', href: '#/library' } }));
    return () => {};
  }
  ui.setChrome({ title: CAT_SHORT[ex.cat] || 'Esercizio' });

  const vw = (typeof window !== 'undefined' && window.innerWidth) ? Math.min(window.innerWidth, 640) : 390;
  const size = Math.max(200, Math.min(vw - 32, 340));
  const figs = [];

  // hero
  const stage = h('div', { class: 'lib-stage' });
  const fig = createFigure(stage, ex.anim || ex.id, { size, controls: true, highlight: ex.primary, fit: true });
  figs.push(fig);
  const playBtn = h('button', { type: 'button', class: 'icon-btn lib-play', 'aria-label': 'Riproduci o metti in pausa' });
  const paintPlay = () => { playBtn.innerHTML = ui.icon(fig.playing ? 'pause' : 'play', 22); playBtn.setAttribute('aria-pressed', fig.playing ? 'true' : 'false'); };
  playBtn.addEventListener('click', () => { fig.toggle(); paintPlay(); });
  fig.el.addEventListener('click', () => setTimeout(paintPlay, 0));
  paintPlay();
  const speed = ui.segmented([{ value: 0.5, label: '0,5×' }, { value: 1, label: '1×' }], 1, (v) => fig.setSpeed(v));
  speed.classList.add('lib-speed');
  const sideNote = ex.perSide ? h('div', { class: 'lib-side-note' }, 'Animazione di un lato: ripeti con l\'altro') : null;
  const hero = h('div', { class: 'lib-hero' }, stage,
    h('div', { class: 'lib-hero-ctl' }, playBtn, speed),
    sideNote);

  // header
  const pills = [
    h('span', { class: 'lib-pill lib-pill-cat' }, CATEGORIES[ex.cat]),
    h('span', { class: 'lib-pill' }, levelDots(ex.level), LEVEL_LABEL[ex.level]),
    h('span', { class: 'lib-pill' }, ex.equipment.length ? ex.equipment.map((e) => EQUIPMENT[e]).join(' + ') : 'Corpo libero'),
    h('span', { class: 'lib-pill' }, fmtRange(ex)),
  ];
  const head = h('div', { class: 'lib-head' },
    h('h2', { class: 't-title lib-name' }, ex.name),
    h('div', { class: 'lib-pills' }, pills),
    h('p', { class: 'lib-desc' }, ex.desc));

  // equipment availability
  const profile = store.get('profile') || {};
  const missing = !isAvailable(ex, profile.equipment || {});
  const warn = missing ? h('div', { class: 'lib-warn' }, h('span', { html: ui.icon('info', 18) }),
    `Richiede: ${ex.equipment.map((e) => EQUIPMENT[e]).join(', ')}. Puoi attivarlo nel Profilo.`) : null;

  // muscles
  const muscles = h('div', { class: 'lib-muscles' },
    ex.primary.map((m) => h('span', { class: 'lib-mpill primary' }, MUSCLES[m] || m)),
    ex.secondary.map((m) => h('span', { class: 'lib-mpill' }, MUSCLES[m] || m)));

  // personal best
  const st = (store.get('progress') || {}).ex?.[ex.id];
  let best = null;
  if (st && (st.bestSet || st.bestTotal || st.target)) {
    const u = ex.unit === 'sec' ? 's' : '';
    const cell = (label, val) => h('div', { class: 'lib-stat' }, h('div', { class: 'lib-stat-v t-num' }, val), h('div', { class: 'lib-stat-l' }, label));
    best = h('div', { class: 'lib-stats' },
      cell('Miglior serie', st.bestSet ? `${st.bestSet}${u}` : '–'),
      cell('Miglior totale', st.bestTotal ? `${st.bestTotal}${u}` : '–'),
      cell('Obiettivo attuale', st.target ? `${st.target}${u}` : '–'));
  }

  // actions
  const isKegel = ex.cat === 'kegel';
  const primaryBtn = isKegel
    ? ui.button('Apri sezione Kegel', { icon: 'drop', onClick: () => router.navigate('#/kegel') })
    : ui.button('Prova ora', { icon: 'play', onClick: () => router.navigate(`#/workout/x-${ex.id}`) });
  const yt = h('a', { class: 'btn btn-secondary btn-block lib-yt', href: ytUrl(ex), target: '_blank', rel: 'noopener' },
    h('span', { class: 'btn-icon', html: ui.icon('youtube', 22) }), h('span', {}, 'Cerca video su YouTube'));
  const actions = h('div', { class: 'lib-actions' }, primaryBtn, yt);

  // content sections
  const section = (title, body, cls = '') => h('section', { class: `section lib-sec ${cls}` }, h('div', { class: 't-cap' }, title), body);
  const steps = h('ol', { class: 'lib-steps' }, ex.steps.map((s, i) => h('li', {}, h('span', { class: 'lib-step-n' }, String(i + 1)), h('span', {}, s))));
  const cues = h('ul', { class: 'lib-cues' }, ex.cues.map((c) => h('li', {}, h('span', { class: 'lib-ic ok', html: ui.icon('check', 16) }), h('span', {}, c))));
  const mistakes = h('ul', { class: 'lib-cues' }, ex.mistakes.map((c) => h('li', {}, h('span', { class: 'lib-ic bad', html: ui.icon('close', 16) }), h('span', {}, c))));
  const breath = h('div', { class: 'lib-box' }, h('span', { class: 'lib-ic calm', html: ui.icon('voice', 18) }), h('span', {}, ex.breathing));
  const safety = ex.safety ? h('div', { class: 'lib-box lib-box-warn' }, h('span', { class: 'lib-ic warn', html: ui.icon('info', 18) }), h('span', {}, ex.safety)) : null;

  // variations
  const varRow = (label, vid) => {
    const v = EX[vid];
    if (!v) return null;
    return h('a', { class: 'lib-row lib-var', href: `#/library/${v.id}` },
      h('div', { class: 'lib-thumb', html: figureThumb(v.anim || v.id, { size: 56, highlight: v.primary }) }),
      h('div', { class: 'lib-row-main' }, h('div', { class: 'lib-row-sub lib-var-label' }, label), h('div', { class: 'lib-row-title' }, v.name)),
      h('span', { class: 'lib-chev', html: ui.icon('chevron-right', 18) }));
  };
  const vars = [varRow('Più facile', ex.prev), varRow('Più difficile', ex.next)].filter(Boolean);

  container.append(h('div', { class: 'lib-detail' },
    hero, head, warn,
    section('Muscoli coinvolti', muscles),
    best ? section('I tuoi record', best) : null,
    actions,
    section('Come si esegue', steps),
    section('Punti chiave', cues),
    section('Errori comuni', mistakes),
    section('Respirazione', breath),
    safety ? section('Sicurezza', safety) : null,
    vars.length ? section('Variazioni', h('div', { class: 'lib-list' }, vars)) : null,
  ));

  return () => { for (const f of figs) f.destroy(); };
}
