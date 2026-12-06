// app.js (P1): bootstrap, route table, tab bar, SW registration, reminder check, audio unlock.
import * as store from './core/store.js';
import * as router from './core/router.js';
import * as ui from './core/ui.js';
import * as fx from './core/fx.js';

export const ROUTES = {
  home: { load: () => import('./views/home.js'), tab: 'home' },
  onboarding: { load: () => import('./views/onboarding.js'), tab: null },
  explore: { load: () => import('./views/explore.js'), tab: 'explore' },
  library: { load: () => import('./views/library.js'), tab: 'explore' },
  plan: { load: () => import('./views/plan.js'), tab: 'plan' },
  workout: { load: () => import('./views/player.js'), tab: null },
  run: { load: () => import('./views/run.js'), tab: 'explore' },
  kegel: { load: () => import('./views/kegel.js'), tab: 'explore' },
  timers: { load: () => import('./views/timers.js'), tab: 'explore' },
  challenges: { load: () => import('./views/challenges.js'), tab: 'explore' },
  progress: { load: () => import('./views/progress.js'), tab: 'progress' },
  settings: { load: () => import('./views/settings.js'), tab: 'settings' },
};

const TABS = [
  { tab: 'home', label: 'Oggi', icon: 'home' },
  { tab: 'plan', label: 'Piano', icon: 'calendar' },
  { tab: 'explore', label: 'Esplora', icon: 'compass' },
  { tab: 'progress', label: 'Progressi', icon: 'chart' },
  { tab: 'settings', label: 'Profilo', icon: 'user' },
];

function buildTabbar() {
  const nav = document.getElementById('tabbar');
  if (!nav) return;
  ui.clear(nav);
  for (const t of TABS) {
    nav.appendChild(ui.h('a', { href: `#/${t.tab}`, dataset: { tab: t.tab }, 'aria-label': t.label, html: ui.icon(t.icon, 25) + `<span>${ui.esc(t.label)}</span>` }));
  }
}

// ---------- service worker ----------
function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  const offerUpdate = (worker) => {
    ui.toast('Aggiornamento disponibile', {
      actionLabel: 'Ricarica', ms: 0,
      onAction: () => worker.postMessage({ type: 'SKIP_WAITING' }),
    });
  };
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
      });
    });
  }).catch((e) => console.warn('[app] SW registration failed', e));
}

// ---------- reminder ----------
async function checkReminder() {
  try {
    const settings = store.get('settings');
    if (!settings?.reminder?.enabled) return;
    const today = ui.todayISO();
    if (settings.lastReminderDate === today) return;
    const plan = store.get('plan');
    if (!plan || !Array.isArray(plan.weekdays)) return;
    if (!plan.weekdays.includes(ui.weekdayIdx(today)) || (plan.startDate && today < plan.startDate)) return;
    const workouts = store.get('workouts') || [];
    if (workouts.some((w) => w.date === today)) return;
    const [hh, mm] = String(settings.reminder.time || '18:30').split(':').map(Number);
    const n = new Date();
    if (n.getHours() * 60 + n.getMinutes() < hh * 60 + (mm || 0)) return;
    let name = 'Allenamento di oggi';
    try {
      const programs = await import('./engine/programs.js');
      name = programs.todaySession()?.name || name;
    } catch { /* ignore */ }
    await fx.notify('È ora di allenarti 💪', name);
    store.update('settings', (s) => { s.lastReminderDate = today; });
  } catch (e) {
    console.warn('[app] reminder check failed', e);
  }
}

// ---------- bootstrap ----------
function boot() {
  store.init();
  router.registerRoutes(ROUTES);
  buildTabbar();
  router.start();
  window.addEventListener('pointerdown', fx.unlock, { once: true });
  registerSW();
  checkReminder();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReminder(); });
  setInterval(checkReminder, 60000);
}

boot();
