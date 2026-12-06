// router.js (P1): hash router. Format: #/<view>/<seg1>/<seg2>...?k=v
// Only the first segment selects a module; each view interprets its own sub-path.
import * as store from './store.js';
import * as ui from './ui.js';

let routes = {};
let started = false;
let cleanup = null;
let leaveGuard = null;
let renderSeq = 0;
let lastHash = '';
let depth = 0;          // in-app navigations performed (for back())
let goingBack = false;  // next render is a back navigation
let bypassGuard = false;

/** table: { [viewName]: { load: () => import(...), tab: 'home'|'plan'|'explore'|'progress'|'settings'|null } } */
export function registerRoutes(table) {
  routes = { ...routes, ...table };
}

function parse(hash) {
  let h = String(hash || '').replace(/^#/, '');
  let query = {};
  const qi = h.indexOf('?');
  if (qi >= 0) {
    const qs = h.slice(qi + 1);
    h = h.slice(0, qi);
    for (const [k, v] of new URLSearchParams(qs)) query[k] = v;
  }
  const segs = h.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
  return { view: segs[0] || '', path: segs.slice(1), query };
}

/** → { view, path: string[], query: {} } */
export function current() {
  return parse(typeof location !== 'undefined' ? location.hash : '');
}

/** fn: () => boolean|Promise<boolean>; consulted before leaving the current view; auto-cleared after a successful navigation. */
export function setLeaveGuard(fn) {
  leaveGuard = typeof fn === 'function' ? fn : null;
}

async function guardAllows() {
  if (!leaveGuard || bypassGuard) return true;
  try { return !!(await leaveGuard()); } catch { return false; }
}

/** hash like '#/library/pushup' */
export async function navigate(hash, { replace = false } = {}) {
  if (!hash.startsWith('#')) hash = '#' + hash.replace(/^\/?/, '/');
  if (!(await guardAllows())) return false;
  bypassGuard = true; // guard already consulted for this navigation
  if (hash === location.hash) {
    await handle();
    return true;
  }
  if (replace) location.replace(hash);
  else { depth++; location.hash = hash; }
  return true;
}

/** history.back(), or the parent route if there is no history. */
export function back() {
  if (depth > 0 && history.length > 1) {
    depth--;
    goingBack = true;
    history.back();
    return;
  }
  const { view, path } = current();
  const parent = path.length > 0 ? `#/${[view, ...path.slice(0, -1)].map(encodeURIComponent).join('/')}` : '#/home';
  goingBack = true;
  navigate(parent, { replace: true });
}

/** attach hashchange, render current */
export function start() {
  if (started) return;
  started = true;
  window.addEventListener('hashchange', () => handle());
  // In-app links count as forward navigations for back()
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (a && a.getAttribute('href') !== location.hash) depth++;
  }, true);
  handle();
}

function showError(container, err) {
  console.warn('[router] view error', err);
  ui.clear(container);
  container.appendChild(ui.h('div', { class: 'card error-card' },
    ui.h('div', { class: 'card-title' }, 'Qualcosa è andato storto'),
    ui.h('div', { class: 'card-sub' }, (err && err.message) ? String(err.message) : 'Errore sconosciuto'),
    ui.button('Ricarica', { variant: 'secondary', icon: 'refresh', onClick: () => location.reload() })));
}

async function handle() {
  const seq = ++renderSeq;
  const hash = location.hash;
  const r = parse(hash);
  const wasBack = goingBack;
  goingBack = false;

  // Empty or unknown → home
  if (!r.view || !routes[r.view]) {
    bypassGuard = true;
    location.replace('#/home');
    return;
  }
  // Onboarding redirect
  let profile = null;
  try { profile = store.get('profile'); } catch { /* ignore */ }
  if ((!profile || profile.onboarded !== true) && r.view !== 'onboarding') {
    bypassGuard = true;
    location.replace('#/onboarding');
    return;
  }

  // Leave guard (navigations not initiated via navigate(): links, browser back)
  if (lastHash && hash !== lastHash && !bypassGuard && leaveGuard) {
    const ok = await guardAllows();
    if (seq !== renderSeq) return;
    if (!ok) {
      history.replaceState(null, '', lastHash);
      return;
    }
  }
  bypassGuard = false;
  leaveGuard = null;

  // Tear down the previous view
  if (cleanup) {
    const fn = cleanup;
    cleanup = null;
    try { fn(); } catch (e) { console.warn('[router] cleanup error', e); }
  }
  lastHash = hash;
  // Sheets/dialogs belong to the view that opened them: don't let them float over the next view.
  for (const b of document.querySelectorAll('#overlay-root .sheet-backdrop')) b.remove();

  const container = document.getElementById('view');
  ui.clear(container);
  container.scrollTop = 0;
  container.classList.remove('view-enter', 'view-enter-back');
  void container.offsetWidth; // restart animation
  container.classList.add(wasBack ? 'view-enter-back' : 'view-enter');

  // Default chrome
  ui.setChrome({ title: '', back: r.path.length > 0, tabs: true, header: true });
  const route = routes[r.view];
  for (const a of document.querySelectorAll('#tabbar [data-tab]')) {
    a.classList.toggle('active', a.dataset.tab === route.tab);
  }

  try {
    const mod = await route.load();
    if (seq !== renderSeq) return;
    const result = await mod.render(container, { path: r.path, query: r.query });
    if (seq !== renderSeq) {
      if (typeof result === 'function') { try { result(); } catch { /* ignore */ } }
      return;
    }
    cleanup = typeof result === 'function' ? result : null;
  } catch (err) {
    if (seq !== renderSeq) return;
    showError(container, err);
  }
}
