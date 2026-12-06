// explore.js (P1): hub — Esercizi / Corsa / Kegel / Timer, quick sessions, category shortcuts.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import { quickScroller, QUICK_TONES } from './home.js';

const { h } = ui;

const MODULES = [
  { id: 'library', hash: '#/library', tone: 'train', icon: 'bolt', title: 'Esercizi', sub: '63 esercizi animati', art: 'pushup' },
  { id: 'run', hash: '#/run', tone: 'move', icon: 'run', title: 'Corsa', sub: 'Da 0 a 5 km e oltre', art: 'run' },
  { id: 'kegel', hash: '#/kegel', tone: 'calm', icon: 'drop', title: 'Kegel', sub: 'Pavimento pelvico', art: 'glute-bridge' },
  { id: 'timers', hash: '#/timers', tone: 'violet', icon: 'timer', title: 'Timer', sub: 'Tabata, EMOM, cronometro', art: null },
];

const CATS = [
  { id: 'core', label: 'Core e addome', icon: 'flame', ex: 'plank' },
  { id: 'push', label: 'Spinta', icon: 'bolt', ex: 'pushup' },
  { id: 'pull', label: 'Trazione', icon: 'refresh', ex: 'superman' },
  { id: 'legs', label: 'Gambe e glutei', icon: 'run', ex: 'squat' },
  { id: 'cardio', label: 'Cardio e HIIT', icon: 'heart', ex: 'jumping-jack' },
  { id: 'mobility', label: 'Mobilità', icon: 'star', ex: 'down-dog' },
  { id: 'kegel', label: 'Pavimento pelvico', icon: 'drop', ex: null },
];

function safe(fn, fb) {
  try { return fn() ?? fb; } catch (e) { console.warn('[explore]', e); return fb; }
}

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export async function render(container) {
  ui.setChrome({ title: 'Esplora', header: false, back: false });
  const [programsR, figureR, challengesR] = await Promise.allSettled([import('../engine/programs.js'), import('../figure/figure.js'), import('./challenges.js')]);
  const programs = programsR.status === 'fulfilled' ? programsR.value : {};
  const figure = figureR.status === 'fulfilled' ? figureR.value : {};
  const thumb = (id, size) => (id && figure.figureThumb ? safe(() => figure.figureThumb(id, { size }), '') : '');
  const kegelOn = store.get('settings')?.kegelEnabled !== false;

  const mods = MODULES.filter((m) => m.id !== 'kegel' || kegelOn);
  const grid = h('div', { class: 'hub-grid' }, mods.map((m, i) => h('a', {
    href: m.hash, class: ['hub', `hub-${m.tone}`, (i === 0 || (i === mods.length - 1 && mods.length % 2 === 0)) && 'hub-wide'],
  },
  h('div', { class: 'hub-glow' }),
  m.art ? h('div', { class: 'hub-art', html: thumb(m.art, 150) }) : h('div', { class: 'hub-art hub-art-icon', html: ui.icon(m.icon, 64) }),
  h('span', { class: 'hub-icon', html: ui.icon(m.icon, 20) }),
  h('div', { class: 'hub-text' },
    h('div', { class: 'hub-title' }, m.title),
    h('div', { class: 'hub-sub' }, m.sub)))));

  const quick = safe(() => programs.quickSessions(), []);
  const quickSec = Array.isArray(quick) && quick.length
    ? h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('span', { class: 't-cap' }, 'Sessioni rapide')),
      quickScroller(quick, figure))
    : null;

  const cats = CATS.filter((c) => c.id !== 'kegel' || kegelOn);
  const catList = h('section', { class: 'section' },
    h('div', { class: 'section-head' },
      h('span', { class: 't-cap' }, 'Categorie'),
      h('a', { href: '#/library', class: 'section-link' }, 'Tutti')),
    h('div', { class: 'cat-grid' }, cats.map((c, i) => h('a', {
      href: `#/library?cat=${c.id}`, class: `cat cat-${QUICK_TONES[i % QUICK_TONES.length]}`,
    },
    h('span', { class: 'cat-thumb', html: c.ex ? thumb(c.ex, 56) || ui.icon(c.icon, 26) : ui.icon(c.icon, 26) }),
    h('span', { class: 'cat-label' }, c.label)))));

  const extra = h('section', { class: 'section' },
    h('div', { class: 'list' },
      ui.listRow({ title: 'Il mio piano', subtitle: 'Calendario e prossimi allenamenti', left: h('span', { class: 'row-icon tone-train', html: ui.icon('calendar', 20) }), onClick: () => router.navigate('#/plan') }),
      ui.listRow({ title: 'Cronometro', subtitle: 'Giri e tempi parziali', left: h('span', { class: 'row-icon tone-violet', html: ui.icon('timer', 20) }), onClick: () => router.navigate('#/timers/stopwatch') }),
      ui.listRow({ title: 'Corsa libera', subtitle: 'Con GPS, passo e distanza', left: h('span', { class: 'row-icon tone-move', html: ui.icon('pin', 20) }), onClick: () => router.navigate('#/run/free') })));

  container.append(h('div', { class: 'page explore' },
    h('header', { class: 'page-head' },
      h('div', { class: 't-cap' }, 'Allenati come vuoi'),
      h('h1', { class: 't-display page-title' }, 'Esplora')),
    challengesR.status === 'fulfilled' ? safe(() => challengesR.value.promoCard(), null) : null,
    grid, quickSec, catList, extra));
}
