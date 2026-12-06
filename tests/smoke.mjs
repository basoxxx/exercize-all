// smoke.mjs (P5): Playwright end-to-end smoke tests at 390×844. Run via tests/run.sh (needs a static server).
// Fails on any pageerror, console.error or same-origin response ≥ 400.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4190/exercize-all/';
const OUT = path.join(ROOT, 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const problems = [];
let currentStep = '(setup)';

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  locale: 'it-IT', permissions: ['geolocation'], geolocation: { latitude: 45.4642, longitude: 9.19, accuracy: 5 },
  acceptDownloads: true,
});
await context.addInitScript(() => { window.__EA_TIME_SCALE = 60; });
const page = await context.newPage();

const origin = new URL(BASE).origin;
const ignorable = (url) => /favicon\.ico/.test(url);
page.on('pageerror', (e) => problems.push(`[${currentStep}] pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const loc = m.location()?.url || '';
  if (ignorable(loc)) return;
  problems.push(`[${currentStep}] console.error: ${m.text()}${loc ? ` (${loc})` : ''}`);
});
page.on('response', (r) => {
  const u = r.url();
  if (u.startsWith(origin) && r.status() >= 400 && !ignorable(u)) problems.push(`[${currentStep}] HTTP ${r.status()} ${u}`);
});

// ---------------------------------------------------------------- helpers
async function step(name, fn) {
  currentStep = name;
  const before = problems.length;
  // sheets/toasts left open by a previous step must not capture clicks
  await page.evaluate(() => document.querySelectorAll('#overlay-root .sheet-backdrop, #overlay-root .toast').forEach((e) => e.remove())).catch(() => {});
  try { await fn(); await assertNoStrayText(); } catch (e) { results.push({ name, ok: false, err: String(e.message || e).split('\n')[0] }); console.log(`  FAIL  ${name}\n          ${String(e.message || e).split('\n')[0]}`); return; }
  const newProblems = problems.slice(before);
  if (newProblems.length) { results.push({ name, ok: false, err: newProblems[0] }); console.log(`  FAIL  ${name}\n          ${newProblems.slice(0, 3).join('\n          ')}`); } else { results.push({ name, ok: true }); console.log(`  ok    ${name}`); }
}
/** a bare "null"/"undefined"/"NaN" text node means something appended a missing value (Element.append(null) prints "null") */
const assertNoStrayText = async () => {
  const bad = await page.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) if (/^(null|undefined|NaN|\[object Object\])$/.test(n.textContent.trim()) || /\b(undefined|NaN)\b/.test(n.textContent)) out.push(`${n.parentElement?.className || n.parentElement?.tagName}: ${n.textContent.trim().slice(0, 40)}`);
    return out;
  });
  if (bad.length) throw new Error(`stray text in DOM: ${bad.slice(0, 3).join(' | ')}`);
};
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await sleep(350); };
const hashNow = () => page.evaluate(() => location.hash);
const bodyText = () => page.evaluate(() => document.body.innerText);
const waitText = (re, timeout = 8000) => page.waitForFunction(([src, fl]) => new RegExp(src, fl).test(document.body.innerText), [re.source, re.flags], { timeout });
const shot = async (name) => { try { await page.screenshot({ path: path.join(OUT, `${name}.png`) }); } catch { /* ignore */ } };
/** click the first visible clickable whose text matches; returns true if clicked */
const clickText = (re, scope = 'body') => page.evaluate(([src, fl, sc]) => {
  const rx = new RegExp(src, fl);
  const root = document.querySelector(sc) || document.body;
  const els = [...root.querySelectorAll('button, a, [role=button], [role=radio], .tap, .opt')];
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const el = els.find((e) => vis(e) && !e.disabled && rx.test((e.innerText || e.textContent || '').trim()));
  if (!el) return false;
  el.click(); return true;
}, [re.source, re.flags, scope]);
const mustClick = async (re, scope) => { if (!(await clickText(re, scope))) throw new Error(`button not found: ${re}`); await sleep(250); };
const ls = (key) => page.evaluate((k) => { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); }, key);
const fillLabel = async (label, value) => { const loc = page.getByLabel(label).first(); await loc.fill(String(value)); };

// ---------------------------------------------------------------- 0. boot (SW claim reloads the page once)
console.log(`Smoke tests against ${BASE}`);
await page.goto(BASE, { waitUntil: 'load' });
await page.evaluate(() => navigator.serviceWorker?.ready).catch(() => {});
await sleep(1200);
await page.goto(BASE, { waitUntil: 'load' });
await sleep(600);

// ---------------------------------------------------------------- 1. onboarding
await step('1. fresh load → onboarding → home (rings + today card)', async () => {
  await waitText(/Torna in forma|Iniziamo/i, 8000);
  if (!/#\/onboarding/.test(await hashNow())) throw new Error(`expected #/onboarding, got ${await hashNow()}`);
  for (let i = 0; i < 24 && !/#\/home/.test(await hashNow()); i++) {
    const nameInput = page.locator('.ob input[name=name], .ob input[type=text]').first();
    if (await nameInput.count() && await nameInput.isVisible() && !(await nameInput.inputValue())) await nameInput.fill('Test');
    const clicked = await page.evaluate(() => {
      const cta = document.querySelector('.ob-footer .ob-cta');
      if (cta && !cta.disabled) { cta.click(); return 'cta'; }
      const opt = document.querySelector('.ob-body .opt'); // choice step: select first option
      if (opt) { opt.click(); return 'opt'; }
      return null;
    });
    await sleep(clicked === 'opt' ? 600 : 400);
  }
  await page.waitForFunction(() => location.hash.startsWith('#/home'), null, { timeout: 8000 });
  await waitText(/Ciao/i, 6000);
  await page.waitForSelector('#view svg', { timeout: 5000 });
  const prof = await ls('ea:profile');
  if (!prof?.onboarded) throw new Error('profile.onboarded not set');
  if (!(await ls('ea:plan'))) throw new Error('plan not created');
  await sleep(900);
  await shot('home');
});

// ---------------------------------------------------------------- 2. tabs
await step('2. each of the 5 tabs renders a non-empty #view', async () => {
  for (const tab of ['home', 'plan', 'explore', 'progress', 'settings']) {
    await go(`#/${tab}`);
    const len = await page.evaluate(() => document.querySelector('#view').innerText.trim().length);
    if (len < 10) throw new Error(`tab ${tab} is empty`);
    const active = await page.evaluate((t) => document.querySelector(`#tabbar [data-tab="${t}"]`)?.className || '', tab);
    if (!/active|current|on/.test(active) && !(await page.evaluate((t) => document.querySelector(`#tabbar [data-tab="${t}"]`)?.getAttribute('aria-current'), tab))) throw new Error(`tab ${tab} not highlighted`);
  }
});

// ---------------------------------------------------------------- 3. library
await step('3. library: ≥63 rows, pushup figure animates, YouTube link', async () => {
  await go('#/library');
  await sleep(500);
  const rows = await page.evaluate(() => document.querySelectorAll('#view .lib-row, #view .list-row').length);
  if (rows < 63) throw new Error(`only ${rows} rows`);
  await go('#/library/pushup');
  await page.waitForSelector('#view svg.fig line', { timeout: 6000, state: 'attached' });
  const snap = () => page.evaluate(() => [...document.querySelectorAll('#view svg.fig line, #view svg line')].slice(0, 30).map((l) => `${l.getAttribute('x1')},${l.getAttribute('y1')},${l.getAttribute('x2')},${l.getAttribute('y2')}`).join('|'));
  const a = await snap(); await sleep(400); const b = await snap();
  if (a === b) throw new Error('figure did not animate (limb coordinates identical after 400 ms)');
  const yt = await page.evaluate(() => { const el = document.querySelector('#view a[href*="youtube.com/results"]'); return el ? { target: el.target, href: el.href } : null; });
  if (!yt || yt.target !== '_blank') throw new Error('YouTube link missing or without target=_blank');
  await shot('library-detail');
});

// ---------------------------------------------------------------- 4. plan
await step('4. plan: calendar renders, selected weekdays are planned', async () => {
  await go('#/plan');
  await sleep(500);
  await waitText(/Prossimi allenamenti/i, 5000);
  const info = await page.evaluate(async () => {
    const programs = await import('./js/engine/programs.js'); const ui = await import('./js/core/ui.js'); const store = await import('./js/core/store.js');
    const plan = store.get('plan'); const up = programs.upcoming(5);
    const statuses = [];
    for (let i = 0; i < 7; i++) { const iso = ui.addDays(ui.todayISO(), i); statuses.push([ui.weekdayIdx(iso), programs.dayInfo(iso).status]); }
    return { weekdays: plan.weekdays, upcoming: up.length, statuses };
  });
  if (info.upcoming < 1) throw new Error('no upcoming sessions');
  for (const [wd, st] of info.statuses) if (info.weekdays.includes(wd) && !['planned', 'done'].includes(st)) throw new Error(`weekday ${wd} should be planned, is ${st}`);
});

// ---------------------------------------------------------------- 5. workout
await step('5. workout: play to the summary; log saved; "La prossima volta"', async () => {
  const sid = await page.evaluate(async () => { const p = await import('./js/engine/programs.js'); const s = p.todaySession?.() || null; return s?.sid || (p.upcoming(1)[0] ? `d-${p.upcoming(1)[0].date}` : null); });
  if (!sid) throw new Error('no session to play');
  await go(`#/workout/${sid}`);
  await sleep(400);
  await mustClick(/Inizia/i);
  await sleep(500);
  await shot('player');
  let done = false;
  const deadline = Date.now() + 90000;
  for (let i = 0; i < 700 && !done && Date.now() < deadline; i++) {
    if (/La prossima volta/i.test(await bodyText())) { done = true; break; }
    if (await clickText(/Salva e vedi il riepilogo/i, '#overlay-root')) { await sleep(400); continue; }
    if (await clickText(/Fatto/i)) { await sleep(120); continue; }
    if (await clickText(/^\s*Giusto\s*$/i)) { await sleep(120); continue; }
    if (await clickText(/^\s*Salta\s*$/i)) { await sleep(120); continue; }
    await sleep(150);
  }
  if (!done) throw new Error('summary "La prossima volta" never appeared');
  const w = await ls('ea:workouts');
  if (!Array.isArray(w) || w.length !== 1) throw new Error(`expected 1 workout log, got ${w?.length}`);
  await shot('workout-summary');
  await clickText(/^\s*Fine\s*$/i);
});

// ---------------------------------------------------------------- 6. timers
await step('6. timers: Tabata completes; stopwatch start/lap/stop', async () => {
  await go('#/timers/interval');
  await sleep(300);
  await mustClick(/Tabata/i);
  await mustClick(/^\s*(Avvia|Inizia|Start|Via)/i);
  await waitText(/Salva come allenamento|Completat|Finito|Ottimo lavoro|Fine/i, 30000);
  await go('#/timers/stopwatch');
  await sleep(300);
  await mustClick(/^\s*(Avvia|Start|Inizia)/i);
  await sleep(600);
  await mustClick(/Giro/i);
  await sleep(300);
  await mustClick(/^\s*(Stop|Pausa|Ferma)/i);
});

// ---------------------------------------------------------------- 7. kegel
await step('7. kegel: quick routine completes and is logged', async () => {
  await go('#/kegel');
  await sleep(400);
  await go('#/kegel/play/quick');
  await sleep(500);
  await clickText(/^\s*(Inizia|Avvia|Via)/i);
  await shot('kegel');
  await page.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('ea:kegel')).logs.length >= 1; } catch { return false; } }, null, { timeout: 60000 });
  const k = await ls('ea:kegel');
  if (k.logs.length !== 1) throw new Error(`expected 1 kegel log, got ${k.logs.length}`);
});

// ---------------------------------------------------------------- 8. run
await step('8. run: free GPS run (mocked), manual add', async () => {
  await go('#/run/free');
  await sleep(500);
  await clickText(/^\s*(Avvia|Inizia|Via|Start)/i);
  await sleep(800);
  await shot('run');
  let lat = 45.4642;
  for (let i = 0; i < 6; i++) {
    lat += 0.00015; // ~16.7 m per fix; spaced to stay under the 8 m/s speed filter
    await context.setGeolocation({ latitude: lat, longitude: 9.19, accuracy: 5 });
    await sleep(3000);
  }
  await mustClick(/Termina/i);
  await sleep(400);
  await clickText(/^\s*(Termina|Conferma|Sì|Si|Ok)\b/i, '#overlay-root');
  await sleep(600);
  await clickText(/^\s*(Salva|Fatto|Chiudi)/i);
  await sleep(500);
  const runs = await ls('ea:runs');
  if (!runs || runs.length < 1) throw new Error('free run not saved');
  if (!(runs[0].distanceM > 0)) throw new Error(`distance should be > 0, got ${runs[0].distanceM}`);
  await go('#/run/add');
  await sleep(400);
  const dist = page.getByLabel(/Distanza/i).first();
  if (await dist.count()) await dist.fill('3.2');
  const dur = page.getByLabel(/Durata|Minuti/i).first();
  if (await dur.count()) await dur.fill('20');
  await mustClick(/^\s*Salva/i);
  await sleep(500);
  const after = await ls('ea:runs');
  if (after.length < 2) throw new Error('manual run not saved');
});

// ---------------------------------------------------------------- 9. progress
await step('9. progress: 5 sub-tabs render; body entry draws a chart', async () => {
  for (const [sub, probe] of [['', /Riepilogo/], ['/history', /Storico/], ['/body', /Aggiungi misurazione/], ['/records', /Record/], ['/badges', /badge sbloccati/]]) {
    await go(`#/progress${sub}`);
    await sleep(350);
    const t = await bodyText();
    if (!probe.test(t)) throw new Error(`sub-tab ${sub || 'overview'} did not render (${probe})`);
  }
  await go('#/progress');
  await sleep(300);
  if (!(await page.evaluate(() => !!document.querySelector('#view svg.pr-bar')))) throw new Error('bar chart missing in overview');
  await shot('progress');
  await go('#/progress/body');
  await mustClick(/Aggiungi misurazione/i);
  await sleep(300);
  await fillLabel(/^Peso/i, '72.5');
  await fillLabel(/^Vita/i, '81');
  await mustClick(/^\s*Salva\s*$/i, '#overlay-root');
  await sleep(500);
  const body = await ls('ea:body');
  if (!body || body.entries.length !== 1 || body.entries[0].waistCm !== 81) throw new Error('body entry not saved with waist: ' + JSON.stringify(body));
  const hasPath = await page.evaluate(() => { const p = document.querySelector('#view svg.pr-line path.pr-line-path'); return !!p && (p.getAttribute('d') || '').length > 5; });
  if (!hasPath) throw new Error('line chart path missing');
  await go('#/progress/history');
  await sleep(300);
  await clickText(/Esercizi|min|kcal/i, '#view .list');
  await sleep(500);
});

// ---------------------------------------------------------------- 9b. challenges
await step('9b. challenges: start plank challenge, complete day 1, logged + home card', async () => {
  await go('#/explore');
  await page.waitForSelector('#view a.ch-promo', { timeout: 5000 });
  await go('#/challenges');
  await waitText(/Plank 30 giorni/i, 5000);
  await page.click('#view a.ch-card[href="#/challenges/plank"]');
  await sleep(400);
  await mustClick(/Inizia la sfida/i);
  await page.waitForFunction(() => location.hash === '#/challenges/plank/day/1', null, { timeout: 5000 });
  await sleep(300);
  await mustClick(/^\s*Inizia\s*$/i);
  await sleep(300);
  await shot('challenge-player');
  await waitText(/Giorno 1 completato/i, 20000);
  await mustClick(/^\s*Salva\s*$/i);
  await page.waitForFunction(() => location.hash.startsWith('#/challenges/plank'), null, { timeout: 5000 });
  await sleep(400);
  const st = await ls('ea:challenges');
  const run = st?.active?.plank;
  if (!run?.done?.[1]?.logId) throw new Error('day 1 not marked done: ' + JSON.stringify(st));
  const w = (await ls('ea:workouts')) || [];
  const log = w.find((x) => x.id === run.done[1].logId);
  if (!log || log.kind !== 'challenge' || log.items[0].exId !== 'plank' || log.items[0].sets[0].done !== 20) throw new Error('challenge workout log invalid: ' + JSON.stringify(log));
  const cells = await page.evaluate(() => ({ done: document.querySelectorAll('#view .ch-cell-done').length, next: document.querySelectorAll('#view .ch-cell-tomorrow, #view .ch-cell-today').length }));
  if (cells.done !== 1 || cells.next !== 1) throw new Error(`grid state wrong: ${JSON.stringify(cells)}`);
  await shot('challenge-detail');
  await go('#/home');
  await waitText(/Sfida in corso/i, 5000);
});

// ---------------------------------------------------------------- 10. settings
await step('10. settings: export download; reset → onboarding', async () => {
  await go('#/settings');
  await sleep(400);
  await shot('settings');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 6000 }), mustClick(/Esporta dati/i)]);
  if (!/^exercize-all-backup-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename())) throw new Error(`bad filename ${dl.suggestedFilename()}`);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  const parsed = JSON.parse(text);
  if (parsed.app !== 'exercize-all' || !parsed.data) throw new Error('export content invalid');
  await mustClick(/Azzera tutti i dati/i);
  await sleep(300);
  await mustClick(/^\s*Continua\s*$/i, '#overlay-root');
  await sleep(400);
  await page.getByLabel(/Scrivi AZZERA/i).first().fill('AZZERA');
  await mustClick(/Azzera definitivamente/i, '#overlay-root');
  await page.waitForFunction(() => location.hash.startsWith('#/onboarding'), null, { timeout: 6000 });
  const prof = await ls('ea:profile');
  if (prof?.onboarded) throw new Error('profile still onboarded after reset');
});

// ---------------------------------------------------------------- 11. PWA
await step('11. PWA: SW ready, manifest 200, offline reload still renders', async () => {
  // restore an onboarded profile so the app lands on home offline
  await page.evaluate(async () => {
    const store = await import('./js/core/store.js');
    store.update('profile', (p) => { p.onboarded = true; p.name = 'Test'; });
  });
  await go('#/home');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const href = await page.evaluate(() => document.querySelector('link[rel=manifest]')?.href);
  if (!href) throw new Error('no manifest link');
  const res = await page.request.get(href);
  if (res.status() !== 200) throw new Error(`manifest status ${res.status()}`);
  await sleep(800);
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'load' });
    await sleep(800);
    const len = await page.evaluate(() => document.querySelector('#view')?.innerText.trim().length || 0);
    if (len < 10) throw new Error('home did not render offline');
    await shot('offline-home');
  } finally { await context.setOffline(false); }
});

// ---------------------------------------------------------------- 11b. precache list == shipped files
await step('11b. sw.js PRECACHE lists every shipped js/css/icon file (and nothing missing)', async () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const list = [...sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`./${dir}/${d.name}`]));
  const shipped = [...walk('js'), ...walk('css'), ...walk('assets'), './index.html', './manifest.webmanifest'];
  const missing = shipped.filter((f) => !list.includes(f));
  const extra = list.filter((f) => f !== './' && !shipped.includes(f));
  if (missing.length || extra.length) throw new Error(`missing: ${missing.join(', ') || '-'}; not shipped: ${extra.join(', ') || '-'}`);
  for (const f of list) { const r = await page.request.get(new URL(f, BASE).href); if (r.status() !== 200) throw new Error(`${f} → ${r.status()}`); }
});

// ---------------------------------------------------------------- 12. dev gallery screenshot
await step('12. dev/figures.html loads (screenshot)', async () => {
  await page.goto(new URL('dev/figures.html', BASE).href, { waitUntil: 'load' });
  await sleep(800);
  await shot('figures');
});

await browser.close();

// ---------------------------------------------------------------- summary
const failed = results.filter((r) => !r.ok);
const stray = problems.filter((p) => !failed.some((f) => f.err === p) && !results.some((r) => !r.ok && p.startsWith(`[${r.name}]`)));
console.log(`\n${results.length - failed.length}/${results.length} smoke steps passed; ${problems.length} runtime problem(s)`);
if (stray.length) console.log('Unattributed problems:\n  ' + stray.slice(0, 10).join('\n  '));
if (failed.length || stray.length) process.exit(1);
