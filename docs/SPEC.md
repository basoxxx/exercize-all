# SPEC: "Exercize All" — fitness PWA (vanilla JS, GitHub Pages, offline, Italian UI)

Repo state: `/home/user/exercize-all` contains only `README.md` on branch `claude/cool-noether-ueavjd`, so everything below is greenfield. Tooling confirmed in this environment: Node 22, global `playwright@1.63`, `/usr/bin/google-chrome`, `python3` (no Python playwright).

Three platform limits the spec designs around:
- **Reminders on iPhone**: no scheduled local notifications without a push server. Notifications fire only while the app is open; the reliable paths are the in-app "Oggi" prompt and an optional `.ics` calendar export.
- **Vibration**: not supported on iOS Safari; `fx.vibrate` is a silent no-op there.
- **GPS**: stops when the iPhone screen locks. The run player holds a wake lock and shows a "tieni lo schermo acceso" notice.

---

## 0. Global rules (all packages)

- No build, no npm deps, no CDN. ES modules (`<script type="module">`), plain CSS.
- **All URLs relative** (`./js/app.js`, `./sw.js`, `./assets/...`). Never start a path with `/`. Module imports are relative to the importing file.
- All UI text in Italian. Code identifiers and comments in English.
- Dates are **local** ISO strings `YYYY-MM-DD` built from local getters (never `toISOString()`). Weekday index: **0 = Lunedì … 6 = Domenica**.
- Data modules (`js/data/*`, `js/engine/*`, `js/core/store.js`) must be importable in Node: no DOM access at import time. `store.js` falls back to an in-memory Map when `localStorage` is undefined.
- CSS class prefixes per owner: P1 unprefixed generics (`.btn`, `.card`, …); P2 `.lib-`, `.fig-`; P3 `.wk-`, `.plan-`; P4 `.run-`, `.kg-`, `.tm-`; P5 `.pr-`, `.set-`.
- Inputs use font-size ≥ 16px (prevents iOS zoom). Tap targets ≥ 44px.
- An agent edits **only** files its package owns. If a contract change is needed, ask the P1 owner.

---

## 1. File tree

```
index.html                    P1  shell: meta tags, #app, #view, #tabbar, #overlay-root, links all CSS, loads js/app.js
manifest.webmanifest          P1
sw.js                         P1  offline cache
.nojekyll                     P1
.github/workflows/pages.yml   P1
assets/icons/icon.svg         P1  source icon
assets/icons/icon-180.png     P1  apple-touch-icon (PNG committed; generated once via Playwright screenshot of icon.svg)
assets/icons/icon-192.png     P1
assets/icons/icon-512.png     P1
assets/icons/icon-maskable-512.png P1
css/base.css                  P1  tokens, reset, typography, layout, tab bar, header, transitions
css/components.css            P1  buttons, cards, chips, forms, sheet, toast, rings, stepper, segmented, list rows
css/library.css               P2
css/workout.css               P3  plan + player
css/modules.css               P4  run, kegel, timers
css/progress.css              P5  progress + settings
js/app.js                     P1  bootstrap, route table, tab bar, SW registration, reminder check, install hint
js/core/router.js             P1
js/core/store.js              P1
js/core/ui.js                 P1  DOM helpers, components, formatters, date utils, icons
js/core/fx.js                 P1  beeps (WebAudio), voice, vibration, wake lock
js/core/clock.js              P1  phase timer engine + stopwatch
js/data/exercises.js          P2  exercise catalog (content)
js/data/poses.js              P2  base poses + animations
js/figure/figure.js           P2  skeleton FK + SVG renderer/animator
js/data/runs.js               P4  run programs + helpers
js/data/kegel.js              P4  kegel exercises, levels, phase builder
js/engine/programs.js         P3  plan generator, session resolver, schedule
js/engine/progression.js      P3  progression algorithm
js/engine/stats.js            P5  aggregates, streaks, rings, kcal, PRs, achievements
js/views/home.js              P1  "Oggi"
js/views/onboarding.js        P1
js/views/explore.js           P1  hub: Esercizi / Corsa / Kegel / Timer / Sessioni rapide
js/views/library.js           P2  exercise list + detail
js/views/plan.js              P3  plan setup wizard, calendar, day detail
js/views/player.js            P3  workout preview, player, summary
js/views/run.js               P4  run hub, program, player (GPS), log
js/views/kegel.js             P4
js/views/timers.js            P4
js/views/progress.js          P5  stats, history, body, records, badges (charts private here)
js/views/settings.js          P5  "Profilo"
dev/figures.html              P2  gallery of all animations (dev/QA only, not precached)
tests/smoke.mjs               P5  Playwright smoke tests
tests/unit.mjs                P5  Node data/engine tests
tests/run.sh                  P5  starts static server under /exercize-all/ and runs both
```

That is 25 JS modules and 6 CSS files. The count is deliberately above 20 so each package has its own disjoint files.

**Phase 0 (lead or P1, before fan-out, about 15 minutes):** commit *stub versions of every JS file* exporting the exact signatures below with trivial bodies. View stubs render `<h1>` plus the route name. Also commit empty CSS files, `index.html`, the route table, and a working `store`, `router` and `ui.h`. After that the packages only overwrite their own files.

---

## 2. Shell, router, view contract, store

### 2.1 index.html (P1)

Head: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">`, `theme-color #000000`, `apple-mobile-web-app-capable=yes`, `mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style=black-translucent`, `apple-mobile-web-app-title="Exercize"`, `<link rel="apple-touch-icon" href="./assets/icons/icon-180.png">`, `<link rel="manifest" href="./manifest.webmanifest">`, all six CSS files, `<html lang="it">`.

Body:
```html
<div id="app">
  <header id="topbar"><button id="topbar-back"></button><h1 id="topbar-title"></h1><div id="topbar-right"></div></header>
  <main id="view"></main>
  <nav id="tabbar"><!-- 5 <a href="#/..." data-tab="..."> --></nav>
</div>
<div id="overlay-root"></div>
<script type="module" src="./js/app.js"></script>
```
Layout: `#app{height:100dvh; display:grid; grid-template-rows:auto 1fr auto}`. `#view{overflow-y:auto; -webkit-overflow-scrolling:touch; padding: 0 16px calc(16px + env(safe-area-inset-bottom))}`. Topbar `padding-top: env(safe-area-inset-top)`. Tabbar `padding-bottom: env(safe-area-inset-bottom)` with `backdrop-filter: blur(20px)`. `body{overscroll-behavior:none; -webkit-tap-highlight-color:transparent; touch-action:manipulation; user-select:none}`.

manifest: `{name:"Exercize All", short_name:"Exercize", lang:"it", start_url:"./", scope:"./", display:"standalone", orientation:"portrait", background_color:"#000000", theme_color:"#000000", icons:[192, 512, maskable 512 with relative src]}`.

### 2.2 Design tokens (css/base.css)

```
--bg:#000; --bg-1:#0E0E10; --card:#1C1C1E; --card-2:#2C2C2E; --line:rgba(255,255,255,.08);
--text:#fff; --text-2:rgba(235,235,245,.62); --text-3:rgba(235,235,245,.35);
--lime:#C6FF3D; --lime-2:#7DFF6A; --pink:#FA114F; --orange:#FF7A1A; --cyan:#00E5FF; --teal:#00FFA8; --yellow:#FFD60A; --red:#FF453A;
--grad-move:linear-gradient(135deg,#FA114F,#FF7A1A);   /* ring 1 */
--grad-train:linear-gradient(135deg,#A6FF00,#D7FF5C);  /* ring 2, primary CTA */
--grad-calm:linear-gradient(135deg,#00E5FF,#00FFA8);   /* ring 3, kegel, mobility */
--r-card:22px; --r-btn:16px; --tab-h:56px;
--font: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif;
type scale: .t-display 34/1.05/800 (letter-spacing -.02em), .t-title 24/700, .t-head 19/700, .t-body 17/400, .t-cap 13/600 uppercase .06em (text-2), .t-num tabular-nums 800
```
- Primary button: lime gradient background, black text, height 56, radius 16, weight 700.
- Cards: `--card` background, radius 22, padding 18. Hero cards may use gradient backgrounds with a large figure thumbnail.
- View transition: `.view-enter{animation:viewIn .22s ease-out}` (opacity 0→1, translateY 10px→0). Back navigation uses `.view-enter-back` (translateX −12px).
- Respect `prefers-reduced-motion`.

### 2.3 Router (js/core/router.js)

Hash format: `#/<view>/<seg1>/<seg2>...?k=v`. The router maps only the **first segment** to a module; each view interprets its own sub-path.

```js
export function registerRoutes(table)   // table: { [viewName]: { load: () => import(...), tab: 'home'|'plan'|'explore'|'progress'|'settings'|null } }
export function start()                 // attach hashchange, render current
export function navigate(hash, {replace=false} = {})   // hash like '#/library/pushup'
export function back()                  // history.back(), or the parent route if there is no history
export function current()               // → { view, path: string[], query: {} }
export function setLeaveGuard(fn|null)  // fn: () => boolean|Promise<boolean>; consulted before leaving the current view; auto-cleared after a successful navigation
```
Behaviour:
- Empty or unknown hash → `#/home`.
- If `store.get('profile').onboarded !== true` and view ≠ `onboarding` → redirect to `#/onboarding`.
- On navigation: run the leave guard, call the previous view's cleanup, set `#view.innerHTML = ''`, reset scroll, apply default chrome (title `''`, tabs visible, back shown when `path.length > 0`), highlight the tab, then `await mod.render(view, params)`.
- If the hash changed while awaiting, discard the stale render.
- Wrap in try/catch and show an error card ("Qualcosa è andato storto" + reload button).

**View module contract** (every `js/views/*.js`):
```js
/** @param {HTMLElement} container  empty #view element
 *  @param {{path:string[], query:Record<string,string>}} params
 *  @returns {void|Function|Promise<void|Function>}  optional cleanup function (stop timers, rAF, listeners, wake lock) */
export function render(container, params) {}
```
Views call `ui.setChrome(...)` at the top of `render`. Views never touch `#tabbar` or `#topbar` directly.

**Route table (in app.js) and sub-routes (normative):**

| view | tab | sub-routes |
|---|---|---|
| `home` | home | `#/home` |
| `onboarding` | – | `#/onboarding` (no tabs, no header) |
| `explore` | explore | `#/explore` |
| `library` | explore | `#/library?cat=<cat>`, `#/library/<exId>` |
| `plan` | plan | `#/plan`, `#/plan/setup`, `#/plan/day/<iso>` |
| `workout` (player.js) | – | `#/workout/<sid>` preview, `#/workout/<sid>/play`, `#/workout/<sid>/done` |
| `run` | explore | `#/run`, `#/run/program/<programId>`, `#/run/play/<programId>/<key>`, `#/run/free`, `#/run/add`, `#/run/log`, `#/run/log/<runId>` |
| `kegel` | explore | `#/kegel`, `#/kegel/play/<routineId>`, `#/kegel/info` |
| `timers` | explore | `#/timers`, `#/timers/interval`, `#/timers/emom`, `#/timers/stopwatch` |
| `progress` | progress | `#/progress`, `#/progress/history`, `#/progress/history/<logId>`, `#/progress/body`, `#/progress/records`, `#/progress/badges` |
| `settings` | settings | `#/settings` |

Tab bar: **Oggi** (home), **Piano** (plan), **Esplora** (explore), **Progressi** (progress), **Profilo** (settings).

Session ids (`sid`): `d-YYYY-MM-DD` (planned session of that date), `q-<quickId>` (quick session), `x-<exId>` (single-exercise practice, 3 sets).

### 2.4 Store (js/core/store.js)

One localStorage key per slice: `ea:<slice>`. In-memory cache, with JSON parsed once.

```js
export const SCHEMA_VERSION = 1;
export function init()                         // load + migrate; idempotent; calls navigator.storage?.persist?.()
export function get(slice)                     // → current value (treat as read-only)
export function set(slice, value)              // persist + notify
export function update(slice, fn)              // fn(draft) mutates a structuredClone or returns a new value; persist + notify; returns new value
export function subscribe(slice, cb)           // slice or '*'; cb(value, slice); → unsubscribe()
export function exportAll()                    // → {app:'exercize-all', schema:1, exportedAt:ISO, data:{[slice]:value}}
export function importAll(obj)                 // validates app + schema ≤ current, migrates, replaces all slices; throws Error(italian message)
export function resetAll()                     // removes every ea:* key, re-inits defaults
export function uid()                          // → 'k' + Date.now().toString(36) + random4
```
Migrations: `const MIGRATIONS = { /* 1: (data) => data  (v1→v2) */ }`. `ea:meta = {schema, createdAt, appVersion}`. On init, while `meta.schema < SCHEMA_VERSION`, apply `MIGRATIONS[meta.schema]`. A quota error on write produces the toast "Memoria piena: esporta e ripulisci i dati".

**Slices, defaults and writers** (only the listed writer package mutates; everyone may read):

```ts
profile  (P1 onboarding, P5 settings) =
 { onboarded:false, name:'', sex:'m'|'f'|'x', birthYear:number|null, weightKg:number|null, heightCm:number|null,
   level:'beg'|'int'|'adv', goal:'lose'|'abs'|'arms'|'strength'|'mobility',
   equipment:{chair:true, wall:true, towel:true, door:true, table:true, backpack:true, bar:false}, createdAt:ISO }

settings (P5; onboarding sets reminder) =
 { sound:true, voice:true, vibration:true, keepAwake:true, units:'metric'|'imperial', prepSec:5,
   reminder:{enabled:false, time:'18:30'}, goals:{minutes:30, kcal:300, kegelPerDay:1}, kegelEnabled:true, lastReminderDate:null }

plan (P3) = null | Plan            // see §5
progress (P3) =
 { ex:{ [exId]: {target:number, extraSets:0, maxBonus:0, failStreak:0, topStreak:0, lastFeedback:null, lastDate:null, bestSet:0, bestTotal:0} },
   hiitLevel:null|0..5, fatigue:0, deloadNext:false, deloadRemaining:0, sessionsSinceDeload:0,
   lastWorkoutDate:null, inactivityAppliedFor:null }
workouts (P3 player; P4 timers may append kind:'timer') = WorkoutLog[]
activeSession (P3) = null | {sid, startedAt, stepIndex, elapsedSec, items:[...partial log], savedAt}
runs (P4) = RunLog[]
runPlan (P4) = { programId:null|string, weekdays:number[], startedAt:null, completed:{[key:string]: runLogId} }
kegel (P4) = { program:'m'|'f', level:1, sessionsAtLevel:0, daysAtLevel:string[], logs:KegelLog[] }
timers (P4) = { presets:[{id,name,prep,work,rest,rounds,cycles,cycleRest}], emom:{minutes:10, interval:60} }
body (P5) = { entries:[{date, weightKg?, waistCm?, chestCm?, hipsCm?, armCm?, thighCm?, note?}] }   // one entry per date, sorted ascending
achievements (P5) = { unlocked:{[badgeId]:ISOdate}, unseen:string[] }
```
```ts
WorkoutLog { id, date, startedAt:ISO, endedAt:ISO, durationSec, activeSec, kind:'plan'|'quick'|'single'|'timer',
  sid, templateId?:string, name, deload:boolean, kcal, feedback:1|2|3|null,
  items:[{ exId, unit:'reps'|'sec', block:'warmup'|'main'|'core'|'finisher'|'cooldown',
           sets:[{target:number, done:number}], feedback:1|2|3|null, skipped:boolean }] }
RunLog { id, date, startedAt, durationSec, distanceM, avgPaceSecKm, kind:'program'|'free'|'manual', programId?, key?,
  gps:boolean, splits:number[] /*sec per km*/, track?:[number,number][] /*≤300 points lat,lon*/, kcal, feel:1|2|3|null, note:'' }
KegelLog { id, date, startedAt, routineId, level, durationSec, contractions, completed:boolean }
```
All internal values are metric (kg, cm, m). `units` affects display and input only (`ui.fmtWeight`, `ui.fmtDist`).

### 2.5 UI helpers (js/core/ui.js)

```js
// DOM
export function h(tag, attrs, ...children)   // attrs: {class, id, style:{}|string, dataset:{}, html:string, onClick/onInput..., ...attributes}; children: Node|string|number|null|array → Element
export function esc(str)                     // HTML-escape
export function clear(el)
export function icon(name, size=24)          // → SVG string, stroke currentColor. Names: home, calendar, compass, chart, user, play, pause, skip, prev, check, close, plus, minus, chevron-right, chevron-left, timer, run, flame, bolt, heart, trophy, drop, settings, sound, voice, vibrate, info, youtube, lock, star, refresh, download, upload, trash, edit, pin
// Chrome
export function setChrome({title='', back=undefined, tabs=true, header=true, right=null /*{icon,label,onClick}*/})
// Components (each returns an Element)
export function button(label, {variant='primary'|'secondary'|'ghost'|'danger', icon, block=true, onClick})
export function card({title, subtitle, body, onClick, accent /*'move'|'train'|'calm'*/, media /*Element|string*/})
export function listRow({title, subtitle, left, right, onClick})
export function chips(options /*[{value,label}]*/, value, onChange, {multi=false})
export function segmented(options, value, onChange)
export function stepper({value, min, max, step=1, format=v=>v, onChange})          // big − value +
export function field({label, type='text'|'number'|'date'|'time'|'select', value, options, suffix, min, max, step, onInput})
export function toggle({label, value, onChange})
export function rings({size=180, stroke=18, values:[v0,v1,v2] /*0..n, >1 overlaps*/, center /*html*/})   // Apple-style concentric rings with gradients move/train/calm, rounded caps, animated stroke-dashoffset
export function updateRings(el, values)
export function progressBar(value01, {segments})
export function emptyState({icon, title, text, cta})
export function toast(msg, {type='info'|'success'|'error', actionLabel, onAction, ms=2600})
export function sheet({title, content /*Element|string*/, actions=[] /*{label, variant, onClick, close=true}*/, dismissible=true})  // bottom sheet in #overlay-root → {close(), el}
export function confirmDialog(message, {okLabel='Conferma', cancelLabel='Annulla', danger=false})  // → Promise<boolean>
// Dates (local time)
export function todayISO(); export function toISO(date); export function parseISO(iso) /*→ Date at local noon*/;
export function addDays(iso, n); export function diffDays(isoA, isoB) /*B−A*/; export function weekdayIdx(iso) /*0=Mon*/; export function mondayOf(iso);
export const WEEKDAYS = ['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica']; export const WEEKDAYS_SHORT = ['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
export function fmtDate(iso, style='long'|'short'|'day')   // 'lunedì 7 dicembre' | '7 dic' | 'Lun 7'
// Formatters
export function fmtClock(sec)        // 75 → '1:15', 3725 → '1:02:05'
export function fmtDuration(sec)     // '25 min', '1 h 05 min'
export function fmtPace(secPerKm)    // '6:12 /km' (or /mi)
export function fmtDist(m)           // '3,42 km' (or mi)
export function fmtWeight(kg); export function fmtLen(cm); export function fmtNum(n, decimals=0) // Italian decimal comma
export function plural(n, one, many)
```

### 2.6 fx.js (sound, voice, haptics, wake lock)

```js
export function unlock()                 // call inside a user gesture: create/resume AudioContext, play a silent buffer, prime speechSynthesis with an empty utterance
export function beep(kind)               // 'tick' (880Hz 90ms) | 'go' (1320Hz 350ms) | 'rest' (520Hz 300ms) | 'half' (700Hz 120ms ×2) | 'done' (C5-E5-G5 arpeggio) | 'soft' (440Hz sine 150ms, low gain — kegel)
export function speak(text, {interrupt=true, rate=1.0} = {})   // lang 'it-IT'; picks the best it-IT voice (cached on 'voiceschanged'); no-op if settings.voice=false
export function stopSpeaking()
export function vibrate(pattern)         // no-op if unsupported or settings.vibration=false
export const wakeLock = { async acquire(), async release() }   // re-acquires on visibilitychange; no-op if unsupported or settings.keepAwake=false
export async function notify(title, body) // Notification via SW registration.showNotification if permission granted; returns boolean
export async function requestNotifyPermission() // → 'granted'|'denied'|'default'|'unsupported'
```
Each call reads `store.get('settings')`. Oscillator beeps use a gain envelope (5 ms attack, exponential release). `app.js` calls `fx.unlock()` on the first `pointerdown`.

### 2.7 clock.js (single timing engine for player, run, kegel, timers)

```js
/** Phase: { id?:string, type:'prep'|'work'|'rest'|'hold'|'relax'|'walk'|'run'|string, label:string, duration:number|null /*sec; null = untimed, waits for next()*/,
 *           say?:string /*spoken at phase start*/, beepStart?:'go'|'rest'|'soft'|null, countdownBeeps?:boolean /*default true if duration≥5*/, halfBeep?:boolean, data?:any } */
export function createPhaseTimer({ phases, onTick, onPhase, onDone, tickMs=100 })
// → { start(), pause(), resume(), toggle(), next(), prev(), goTo(index), addTime(sec), destroy(),
//     get state(): { index, phase, remaining /*sec float|null*/, elapsedPhase, elapsedTotal /*running time only*/, running, done, count } }
// onTick(state) about every tickMs while running; onPhase(phase, index, state) at each phase entry; onDone(state) once.
export function createStopwatch({ onTick, tickMs=50 })  // → { start(), pause(), reset(), lap(), get state(): {elapsedMs, running, laps:number[]} }
```
Rules:
- Time derives from `performance.now()` deltas, never from tick counts.
- On `visibilitychange` → visible, recompute and **catch up** across phases (only the last entered phase fires `onPhase`).
- Built-in cues: phase start → `fx.beep(phase.beepStart ?? (type==='rest'||type==='relax'||type==='walk' ? 'rest' : 'go'))` plus `fx.speak(phase.say)`. At remaining 3/2/1 s → `beep('tick')`. `halfBeep` → `beep('half')` at the midpoint. End of all phases → `beep('done')`.
- **Test hook:** elapsed deltas are multiplied by `globalThis.__EA_TIME_SCALE ?? 1`.
- `prev()`: if `elapsedPhase > 3` restart the current phase, else go to the previous one.

### 2.8 app.js responsibilities

1. `store.init()`, register routes, build the tab bar, `router.start()`.
2. Register the SW (`navigator.serviceWorker.register('./sw.js')`). On `updatefound` → installed-and-waiting, show the toast "Aggiornamento disponibile" with action "Ricarica" (postMessage `{type:'SKIP_WAITING'}`, then reload on `controllerchange`).
3. `checkReminder()` on start, on `visibilitychange`, and every 60 s: if `settings.reminder.enabled`, today is a plan weekday, no workout is logged today, now ≥ reminder time, and `settings.lastReminderDate !== today` → `fx.notify('È ora di allenarti 💪', session.name)` and set `lastReminderDate`. Home shows the in-app prompt regardless.
4. Install hint: if iOS Safari and not `navigator.standalone`, show a dismissible banner on home: "Installa l'app: tocca Condividi → Aggiungi a Home".
5. `window.addEventListener('pointerdown', fx.unlock, {once:true})`.

### 2.9 sw.js

`const VERSION='__BUILD__'; const CACHE='ea-'+VERSION;` (the deploy workflow replaces `__BUILD__` with the short SHA; the literal is fine locally).
- `PRECACHE` = `./`, `./index.html`, the manifest, all CSS, all JS and all icons from the tree above (not `dev/`, not `tests/`).
- install: `cache.addAll(PRECACHE.map(u => new Request(u, {cache:'reload'})))`.
- activate: delete other `ea-*` caches, `clients.claim()`.
- fetch (same-origin GET only): stale-while-revalidate. Navigation requests fall back to cached `./index.html`.
- message `SKIP_WAITING` → `skipWaiting()`.

---

## 3. Exercise data

### 3.1 Schema (js/data/exercises.js)

```js
export const CATEGORIES = { core:'Core e addome', push:'Spinta (petto, spalle, tricipiti)', pull:'Trazione (schiena, bicipiti)', legs:'Gambe e glutei', cardio:'Cardio e HIIT', mobility:'Mobilità e stretching', kegel:'Pavimento pelvico' };
export const MUSCLES = { abs:'Retto addominale', obliques:'Obliqui', transverse:'Trasverso', lowerback:'Lombari', chest:'Pettorali', shoulders:'Spalle', triceps:'Tricipiti', biceps:'Bicipiti', lats:'Dorsali', upperback:'Trapezio e romboidi', forearms:'Avambracci', glutes:'Glutei', quads:'Quadricipiti', hamstrings:'Femorali', calves:'Polpacci', hipflexors:'Flessori dell\'anca', adductors:'Adduttori', pelvic:'Pavimento pelvico', cardio:'Sistema cardiovascolare', spine:'Colonna vertebrale' };
export const EQUIPMENT = { chair:'Sedia', wall:'Muro', towel:'Asciugamano', door:'Porta', table:'Tavolo robusto', backpack:'Zaino con peso', bar:'Sbarra per trazioni' };
export const LEVEL_LABEL = {1:'Principiante', 2:'Intermedio', 3:'Avanzato'};

/** @typedef Exercise
 * { id, name, cat, primary:string[], secondary:string[], level:1|2|3, equipment:string[] /*[] = none*/,
 *   unit:'reps'|'sec', range:[min,max], step:number /*reps: 1 (2 if max≥24); sec: 5*/, perSide:boolean,
 *   next:string|null, prev:string|null, met:number, repSec:number /*seconds per rep, for time estimates; default 3*/,
 *   anim:string /*key in ANIMS; default = id*/,
 *   desc:string, steps:string[] /*3–5*/, cues:string[] /*2–4, short, speakable*/, mistakes:string[] /*2–4*/, breathing:string, safety?:string,
 *   yt:string /*YouTube search query, e.g. 'push up tecnica corretta'*/ } */
export const EXERCISES /*: Exercise[] */;
export const EX /*: Record<id, Exercise>*/;
export function byCategory(cat); export function ytUrl(ex) /* 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ex.yt) */;
export function isAvailable(ex, equipment) /* every ex.equipment item is true in profile.equipment */;
```
`prev` is derived automatically from `next` at module load. The YouTube link renders as `<a target="_blank" rel="noopener">Cerca video su YouTube</a>`.

### 3.2 Exercise list (63 exercises + 5 kegel)

Range is per set; for `perSide` it is per side. L = level. Equipment "—" means none.

**CORE (12)**
| id | Nome | Muscoli primari | L | Attr. | Unità | Range | next |
|---|---|---|---|---|---|---|---|
| plank-knee | Plank sulle ginocchia | abs, transverse | 1 | — | sec | 20–45 | plank |
| plank | Plank sugli avambracci | abs, transverse | 2 | — | sec | 20–60 | hollow-hold |
| hollow-hold | Hollow hold (barchetta) | abs, hipflexors | 3 | — | sec | 15–45 | — |
| side-plank | Plank laterale | obliques | 2 | — | sec/lato | 15–45 | — |
| dead-bug | Dead bug | transverse, abs | 1 | — | reps | 8–16 | bicycle-crunch |
| bicycle-crunch | Crunch bicicletta | obliques, abs | 2 | — | reps | 12–30 | russian-twist |
| russian-twist | Russian twist | obliques | 3 | — | reps | 12–30 | — |
| bird-dog | Bird dog | lowerback, glutes, transverse | 1 | — | reps | 8–16 | — |
| crunch | Crunch | abs | 1 | — | reps | 10–20 | reverse-crunch |
| reverse-crunch | Crunch inverso | abs | 2 | — | reps | 8–15 | leg-raise |
| leg-raise | Sollevamento gambe da supino | abs, hipflexors | 2 | — | reps | 8–15 | v-up |
| v-up | V-up (chiusura a libro) | abs, hipflexors | 3 | — | reps | 6–15 | — |

**PUSH (9)**
| id | Nome | Muscoli | L | Attr. | Unità | Range | next |
|---|---|---|---|---|---|---|---|
| wall-pushup | Piegamenti al muro | chest, triceps | 1 | wall | reps | 8–15 | incline-pushup |
| incline-pushup | Piegamenti inclinati (mani rialzate) | chest, triceps, shoulders | 1 | chair | reps | 8–15 | knee-pushup |
| knee-pushup | Piegamenti sulle ginocchia | chest, triceps | 1 | — | reps | 6–15 | pushup |
| pushup | Piegamenti (push-up) | chest, triceps, shoulders | 2 | — | reps | 6–15 | diamond-pushup |
| wide-pushup | Piegamenti a presa larga | chest, shoulders | 2 | — | reps | 6–15 | — |
| diamond-pushup | Piegamenti a diamante | triceps, chest | 3 | — | reps | 5–12 | decline-pushup |
| decline-pushup | Piegamenti declinati (piedi rialzati) | chest, shoulders | 3 | chair | reps | 6–12 | — |
| pike-pushup | Pike push-up | shoulders, triceps | 2 | — | reps | 5–12 | — |
| chair-dip | Dip alla sedia | triceps, shoulders | 1 | chair | reps | 6–15 | — |

**PULL (10)**
| id | Nome | Muscoli | L | Attr. | Unità | Range | next |
|---|---|---|---|---|---|---|---|
| superman | Superman | lowerback, glutes | 1 | — | reps | 8–15 | prone-y-raise |
| prone-y-raise | Alzate a Y da proni | upperback, shoulders | 2 | — | reps | 8–15 | reverse-snow-angel |
| reverse-snow-angel | Angelo della neve inverso | upperback, lats | 2 | — | reps | 8–15 | — |
| towel-row | Rematore con asciugamano alla porta | lats, biceps | 1 | towel, door | reps | 8–15 | table-row |
| table-row | Rematore inverso sotto il tavolo | lats, upperback, biceps | 2 | table | reps | 5–12 | — |
| backpack-row | Rematore con zaino | lats, upperback | 1 | backpack | reps/lato | 8–15 | — |
| backpack-curl | Curl bicipiti con zaino | biceps, forearms | 1 | backpack | reps | 8–15 | — |
| dead-hang | Sospensione alla sbarra | forearms, lats | 1 | bar | sec | 10–45 | negative-pullup |
| negative-pullup | Trazioni negative | lats, biceps | 2 | bar | reps | 3–6 | pullup |
| pullup | Trazioni alla sbarra | lats, biceps, upperback | 3 | bar | reps | 3–10 | — |

**LEGS / GLUTES (12)**
| id | Nome | Muscoli | L | Attr. | Unità | Range | next |
|---|---|---|---|---|---|---|---|
| chair-squat | Squat alla sedia | quads, glutes | 1 | chair | reps | 8–15 | squat |
| squat | Squat a corpo libero | quads, glutes | 1 | — | reps | 10–20 | jump-squat |
| jump-squat | Squat con salto | quads, glutes, calves | 2 | — | reps | 8–15 | — |
| split-squat | Split squat (affondo statico) | quads, glutes | 1 | — | reps/lato | 6–12 | reverse-lunge |
| reverse-lunge | Affondo indietro | quads, glutes, hamstrings | 2 | — | reps/lato | 6–12 | bulgarian-split-squat |
| bulgarian-split-squat | Squat bulgaro | quads, glutes | 3 | chair | reps/lato | 6–12 | — |
| side-lunge | Affondo laterale | adductors, glutes, quads | 2 | — | reps/lato | 6–12 | — |
| wall-sit | Sedia al muro | quads | 1 | wall | sec | 20–60 | — |
| glute-bridge | Ponte glutei | glutes, hamstrings | 1 | — | reps | 10–20 | single-leg-bridge |
| single-leg-bridge | Ponte glutei a una gamba | glutes, hamstrings | 2 | — | reps/lato | 6–15 | — |
| single-leg-rdl | Stacco rumeno a una gamba | hamstrings, glutes | 2 | — | reps/lato | 6–12 | — |
| calf-raise | Sollevamento sui polpacci | calves | 1 | — | reps | 12–25 | — |

**CARDIO / HIIT (8)**
| id | Nome | Muscoli | L | Attr. | Unità | Range | next |
|---|---|---|---|---|---|---|---|
| march-in-place | Marcia sul posto a ginocchia alte | cardio, hipflexors | 1 | — | sec | 30–60 | jumping-jack |
| jumping-jack | Jumping jack | cardio, shoulders, calves | 1 | — | sec | 20–45 | high-knees |
| high-knees | Skip a ginocchia alte | cardio, hipflexors | 2 | — | sec | 20–40 | — |
| butt-kicks | Corsa calciata | cardio, hamstrings | 1 | — | sec | 20–40 | — |
| mountain-climber | Mountain climber | cardio, abs, shoulders | 2 | — | sec | 20–40 | — |
| skater-jump | Salti del pattinatore | cardio, glutes | 2 | — | sec | 20–40 | — |
| half-burpee | Burpee senza salto | cardio, quads, chest | 2 | — | reps | 6–12 | burpee |
| burpee | Burpee | cardio, chest, quads | 3 | — | reps | 6–15 | — |

**MOBILITY / STRETCHING (12)**
| id | Nome | Muscoli | L | Attr. | Unità | Range |
|---|---|---|---|---|---|---|
| arm-circles | Circonduzioni delle braccia | shoulders | 1 | — | sec | 20–40 |
| inchworm | Inchworm (camminata sulle mani) | hamstrings, shoulders, abs | 1 | — | reps | 4–8 |
| cat-cow | Gatto-mucca | spine, lowerback | 1 | — | sec | 30–60 |
| child-pose | Posizione del bambino | lowerback, lats | 1 | — | sec | 30–60 |
| cobra | Cobra | abs, spine | 1 | — | sec | 20–40 |
| down-dog | Cane a testa in giù | hamstrings, calves, shoulders | 1 | — | sec | 20–45 |
| worlds-greatest | Affondo con rotazione del busto | hipflexors, spine, hamstrings | 2 | — | reps/lato | 3–6 |
| hip-flexor-stretch | Allungamento flessori dell'anca | hipflexors, quads | 1 | — | sec/lato | 20–45 |
| hamstring-stretch | Allungamento femorali da seduto | hamstrings | 1 | — | sec/lato | 20–45 |
| figure-4 | Allungamento glutei da supino (figura 4) | glutes | 1 | — | sec/lato | 20–45 |
| calf-stretch | Allungamento polpacci al muro | calves | 1 | wall | sec/lato | 20–45 |
| deep-squat-hold | Squat profondo in tenuta | adductors, calves, hipflexors | 1 | — | sec | 20–60 |

**KEGEL (5)** — `cat:'kegel'`, excluded from the plan generator and used by the kegel module. They also live in `EXERCISES` so the library can show them.
| id | Nome | L | Unità | Range |
|---|---|---|---|---|
| kegel-long | Contrazioni lente (tenute) | 1 | reps | 8–12 |
| kegel-quick | Contrazioni rapide | 1 | reps | 8–20 |
| kegel-elevator | L'ascensore | 2 | reps | 3–5 |
| kegel-reverse | Kegel inverso (rilascio) | 1 | reps | 5–8 |
| kegel-bridge | Ponte glutei con Kegel | 2 | reps | 8–12 |

MET defaults: core/push/pull/legs 4.5, cardio 8 (burpee 10, march 4), mobility 2.5, kegel 1.5. `repSec`: 3 default, push-ups 3, burpee 4, inchworm 6, negative-pullup 7, kegel n/a.

Content requirements for P2:
- `steps` describe setup then execution. `cues` are imperative and at most 8 words ("Gomiti a 45 gradi", "Schiena neutra, addome attivo").
- `mistakes` are the real common errors (hips sagging, knees caving, neck pulling in crunches, and so on). `breathing` e.g. "Espira salendo, inspira scendendo".
- `safety` is required where relevant. table-row: check table stability. towel-row: door closed toward you, knot on the far side. pullup/dead-hang: bar properly fixed. chair-dip: limited depth if the shoulder is sore. burpee/jump: low-impact alternative.

---

## 4. Skeleton animation system (P2)

### 4.1 Coordinate system and angle convention

- SVG `viewBox="0 0 200 200"`, y down. Ground line at **y = 180** (`GROUND`).
- Every segment has an **absolute** angle `a` in degrees. `end = start + L·(sin a, cos a)`.
  - `0` = straight **down**, `90` = toward **+x** (screen right), `180` = **up**, `−90` = toward −x.
  - Values outside ±180 are allowed, to control interpolation direction.
- `view:'side'`: the athlete faces +x (right). Suffix `N` = near-side limb (drawn on top, full colour); `F` = far-side limb (drawn first, 45% opacity).
- `view:'front'`: `N` limbs attach at +offset (screen right), `F` at −offset. Both are full opacity.

### 4.2 Skeleton

Segment lengths (units):
`spine 22` (hip→waist), `chest 24` (waist→neck), `headOffset 14` (neck→head centre), `headR 9`, `upperArm 24`, `forearm 22`, `thigh 36`, `shin 34`, `foot 12`.
Attachment offsets: side view `shoulderW 0, hipW 0`; front view `shoulderW 15, hipW 8`.

Joint names (FK output, also used for pinning): `hip, waist, neck, head, elbowN, handN, elbowF, handF, kneeN, ankleN, toeN, kneeF, ankleF, toeF`.

**Pose** — an object with these 15 angle keys plus optional offsets:
```
sp  spine      (hip→waist)      ch  chest (waist→neck)     hd  head (neck→head centre)
uaN, faN       upper arm / forearm near        uaF, faF   far
thN, shN, ftN  thigh / shin / foot near        thF, shF, ftF  far
x     optional root x (default 100)   lift  optional height above ground after grounding (default 0; used for jumps)
```
FK: `waist = hip + 22·dir(sp)`; `neck = waist + 24·dir(ch)`; `head = neck + 14·dir(hd)`; `shoulderN = neck + (shoulderW,0)`; `elbowN = shoulderN + 24·dir(uaN)`; `handN = elbowN + 22·dir(faN)`; `hipN = hip + (hipW,0)`; `kneeN = hipN + 36·dir(thN)`; `ankleN = kneeN + 34·dir(shN)`; `toeN = ankleN + 12·dir(ftN)`. The F side mirrors the offsets.

**Placement** (after FK with hip at (pose.x ?? 100, 100)):
1. If `anim.pin?.y` is defined, translate so joint `pin.joint` has y = `pin.y` (hanging exercises). Otherwise **auto-ground**: translate vertically so `max(joint.y + pad[joint]) = GROUND − lift`. Pads: toe 3, ankle 4, hand 3, knee 5, elbow 4, hip 8, waist 7, neck 6, head 9.
2. If `anim.pin?.x` is defined, translate horizontally so `pin.joint` has x = `pin.x`. This keeps planted feet or hands still.

### 4.3 Base poses (normative, in `poses.js` as `BASES`)

```js
export const BASES = {
  stand:  {sp:180,ch:180,hd:180, uaN:0,faN:0,uaF:0,faF:0, thN:0,shN:0,ftN:90, thF:0,shF:0,ftF:90},
  plank:  {sp:107,ch:107,hd:112, uaN:0,faN:0,uaF:0,faF:0, thN:-73,shN:-73,ftN:10, thF:-73,shF:-73,ftF:10},       // push-up top, head right
  forearm:{sp:98,ch:98,hd:102,  uaN:0,faN:90,uaF:0,faF:90, thN:-82,shN:-82,ftN:10, thF:-82,shF:-82,ftF:10},      // forearm plank
  quad:   {sp:90,ch:90,hd:100,  uaN:0,faN:0,uaF:0,faF:0, thN:0,shN:-90,ftN:-90, thF:0,shF:-90,ftF:-90},          // all fours
  prone:  {sp:90,ch:90,hd:90,   uaN:90,faN:90,uaF:90,faF:90, thN:-90,shN:-90,ftN:-90, thF:-90,shF:-90,ftF:-90},  // face down, arms overhead
  supine: {sp:-90,ch:-90,hd:-90, uaN:90,faN:90,uaF:90,faF:90, thN:90,shN:90,ftN:180, thF:90,shF:90,ftF:180},     // on back, head left
  hook:   {sp:-90,ch:-90,hd:-90, uaN:90,faN:90,uaF:90,faF:90, thN:135,shN:45,ftN:90, thF:135,shF:45,ftF:90},     // supine, knees bent, feet flat
  sit:    {sp:180,ch:180,hd:180, uaN:20,faN:60,uaF:20,faF:60, thN:90,shN:90,ftN:180, thF:90,shF:90,ftF:180},     // long sitting
  hang:   {sp:180,ch:180,hd:180, uaN:180,faN:180,uaF:180,faF:180, thN:0,shN:0,ftN:60, thF:0,shF:0,ftF:60},       // use pin {joint:'handN', x:100, y:32}
  frontStand: {sp:180,ch:180,hd:180, uaN:8,faN:4,uaF:-8,faF:-4, thN:3,shN:0,ftN:20, thF:-3,shF:0,ftF:-20},       // view:'front'
};
```

### 4.4 Animation format

```js
/** @typedef Anim {
 *   view?: 'side'|'front'          // default 'side'
 *   base: keyof BASES              // every frame = {...BASES[base], ...frame.p}
 *   dur: number                    // ms for one full cycle (one rep)
 *   mode?: 'pingpong'|'loop'       // pingpong (default): frames describe start→end, played forward then reversed within dur; loop: frames describe the full cycle, wraps last→first
 *   hold?: boolean                 // static hold: renderer adds breathing micro-motion (ch += 1.2·sin(2π·ms/3500))
 *   pin?: {joint:string, x?:number, y?:number}
 *   props?: Array<{t:'line',x1,y1,x2,y2,w?} | {t:'rect',x,y,w,h,r?} | {t:'circle',cx,cy,r}>   // chair, wall, bar, table, towel; drawn behind the figure
 *   frames: Array<{ t:number /*0..1 ascending, first = 0*/, p:Partial<Pose>, ease?:'inOut'|'linear'|'out'|'in' }>   // ease applies to the segment ARRIVING at this frame; default 'inOut' (sine)
 *   thumbT?: number                // 0..1 time used for the static thumbnail (default: the most characteristic frame = last frame of pingpong)
 * } */
export const ANIMS /*: Record<string, Anim>*/;   // one per exercise id + 'idle','walk','run' + shared
```
Interpolation is linear per key on eased local t (plain numeric lerp, no angle wrapping). `x` and `lift` interpolate the same way.

Calibration examples (must render correctly):
```js
squat: { base:'stand', dur:2600, pin:{joint:'ankleN', x:92},
  frames:[ {t:0, p:{}}, {t:1, p:{sp:152,ch:150,hd:160, thN:78,shN:-24, thF:78,shF:-24, uaN:80,faN:95, uaF:80,faF:95}} ] },
pushup: { base:'plank', dur:2600, pin:{joint:'handN', x:138},
  frames:[ {t:0, p:{}}, {t:1, p:{sp:92,ch:92,hd:98, thN:-88,shN:-88, thF:-88,shF:-88, uaN:-70,faN:75, uaF:-70,faF:75}} ] },
plank: { base:'forearm', dur:3500, hold:true, frames:[{t:0,p:{}}] },
'jumping-jack': { view:'front', base:'frontStand', dur:900, mode:'pingpong',
  frames:[ {t:0,p:{}}, {t:1,p:{uaN:150,faN:165,uaF:-150,faF:-165, thN:22,shN:22,thF:-22,shF:-22, lift:6}} ] },
```
`perSide` exercises animate one side only; the UI labels the side. Alternating exercises (dead-bug, bicycle, mountain-climber, march, high-knees, run) use `mode:'loop'` with both sides. Kegel entries: `kegel-bridge` reuses the glute-bridge animation; the other four use the `hook` hold with breathing.

### 4.5 Renderer API (js/figure/figure.js)

```js
export function solve(pose, view='side', pin)                  // → { [jointName]: {x,y} } after placement (pure; unit-testable in Node)
export function poseAt(anim, t01)                              // → interpolated full Pose (pure)
export function createFigure(container, animId, opts = {})     // opts: {size=240 (CSS px, square), autoplay=true, speed=1, highlight=[] /*muscle ids*/, ground=true, controls=false /*tap to play/pause*/}
//   → { el:SVGElement, play(), pause(), toggle(), seek(t01), setAnim(animId), setSpeed(x), setHighlight(muscles), destroy(), get playing() }
export function figureThumb(animId, {size=72, highlight=[]} = {})   // → SVG markup string of the static pose at thumbT (the exercise "image")
```
Implementation rules:
- Unknown `animId` → fall back to `ANIMS.idle` (stand + hold). Never throw.
- Build the DOM once: `<svg class="fig">` with a ground line, props group, far limbs group (opacity .45), torso, near limbs, head. Each frame updates only `x1/y1/x2/y2/cx/cy` attributes.
- Limbs are `<line stroke-linecap="round">` with widths: spine/chest 13, thigh 11, shin 9, foot 6, upper arm 8, forearm 7. Head is a circle r=9. Joint dots r=2.5 at knee/elbow in `--bg` for definition.
- Colours via CSS variables on `.fig`: `--fig-body:#F2F2F7`, `--fig-accent:var(--lime)`, `--fig-prop:#3A3A3C`, `--fig-ground:#2C2C2E`.
- **Muscle highlight**: segments whose muscle group is in `highlight` use `--fig-accent`. Mapping: `abs/obliques/transverse/lowerback/spine → spine`; `chest/upperback/lats → chest`; `shoulders/triceps/biceps → upper arms`; `forearms → forearms`; `glutes/hipflexors/pelvic → hip dot (r=7 circle)`; `quads/hamstrings/adductors → thighs`; `calves → shins`. Views pass `ex.primary`.
- One shared rAF loop serves all figures. A figure animates only while it is in the viewport (IntersectionObserver) and `document.visibilityState==='visible'`. `destroy()` unregisters it.
- With `prefers-reduced-motion`, `autoplay` defaults to false and tap plays.
- `dev/figures.html` is a grid of every ANIMS key with name labels and a speed slider, used for visual QA and Playwright screenshots.

### 4.6 Library view (P2)

- `#/library`: search field, category chips (`?cat=`), level filter. Rows show `figureThumb`, name, muscles and level dots.
- `#/library/<id>`:
  - hero `createFigure` (size = min(viewport width − 32, 340), controls, highlight = primary) with a speed toggle 0.5×/1×;
  - name, chips (category, level, equipment, unit and range);
  - sections "Come si esegue" (steps), "Punti chiave" (cues), "Errori comuni", "Respirazione", "Sicurezza";
  - "Più facile / Più difficile" links (prev/next);
  - personal best from `progress.ex[id]`;
  - buttons "Prova ora" (→ `#/workout/x-<id>`) and "Cerca video su YouTube".
- Kegel entries link "Apri sezione Kegel" instead of "Prova ora".

---

## 5. Program generator and progression (P3)

### 5.1 Labels and plan schema (js/engine/programs.js)

```js
export const GOALS = { lose:'Dimagrire e tonificare', abs:'Addominali piatti', arms:'Braccia e parte superiore', strength:'Full body forza', mobility:'Mobilità e benessere' };
export const LEVELS = { beg:'Principiante', int:'Intermedio', adv:'Avanzato' };
export const DEFAULT_WEEKDAYS = {2:[0,3], 3:[0,2,4], 4:[0,1,3,4], 5:[0,1,2,4,5], 6:[0,1,2,3,4,5]};

/** Plan { id, createdAt, startDate, goal, level, daysPerWeek:2..6, weekdays:number[], sessionMinutes:20|30|45,
 *         rotation:string[] /*template ids*/, cursor:number /*index into rotation of the next session*/,
 *         templates:{ [id]: Template } }
 *  Template { id, name, focus, kind:'straight'|'circuit'|'hiit'|'flow',
 *             warmup:Item[], main:Item[], cooldown:Item[] }
 *  Item { exId, pattern, block:'warmup'|'main'|'core'|'finisher'|'cooldown', baseSets:number, restSec:number, fixedTarget?:number /*warmup, cooldown, flow: no progression*/ } */

export function generatePlan({goal, level, daysPerWeek, weekdays, sessionMinutes, equipment, startDate}) // → Plan (pure, deterministic)
export function savePlan(plan)                 // store.set('plan'), ensures progress entries exist
export function getSession(sid)                // → Session|null (targets resolved NOW from progress, with deload/inactivity applied)
export function dayInfo(iso)                   // → { status:'done'|'planned'|'missed'|'rest'|'none', templateId?, name?, estMin?, logs:WorkoutLog[] }
export function upcoming(n=7)                  // → [{date, templateId, name, estMin}] next n scheduled sessions from today
export function todaySession()                 // → Session|null if today is a training day not yet done
export function quickSessions()                // → [{id,name,estMin,focus}] ('addome-10','stretch-8','hiit-12','risveglio-7','braccia-10','glutei-10')
export function estimateMinutes(session)       // Σ sets×(work+rest); work = unit sec ? target : target×repSec (×2 if perSide)
export function exportICS(plan, reminderTime)  // → string (VCALENDAR with weekly RRULE BYDAY + VALARM); the plan view offers a download

/** Session { sid, date, name, focus, templateId, kind, deload:boolean, estMin,
 *            blocks:[{ type:'warmup'|'main'|'core'|'finisher'|'cooldown', title, mode:'straight'|'circuit', rounds:number, roundRestSec:number,
 *                      items:[{exId, sets, target, unit, perSide, restSec, progress:boolean}] }] } */
```

### 5.2 Pattern → exercise start table

`pick(pattern, level, equipment)`: take the cell below. If it is unavailable (equipment), walk `prev` then `next` until an available exercise is found; if none, use the fallback.

| pattern | beg | int | adv | fallback |
|---|---|---|---|---|
| push | incline-pushup | pushup | diamond-pushup | knee-pushup |
| push2 | knee-pushup | wide-pushup | decline-pushup | pushup |
| pushV | chair-dip | pike-pushup | pike-pushup | knee-pushup |
| triceps | chair-dip | chair-dip | diamond-pushup | knee-pushup |
| pull | bar ? dead-hang : towel-row | bar ? negative-pullup : table-row | bar ? pullup : table-row | superman |
| pull2 | backpack-row | backpack-row | table-row | prone-y-raise |
| biceps | backpack-curl | backpack-curl | backpack-curl | towel-row |
| back | superman | prone-y-raise | reverse-snow-angel | superman |
| squat | chair-squat | squat | jump-squat | squat |
| uni | split-squat | reverse-lunge | bulgarian-split-squat | reverse-lunge |
| lateral | side-lunge | side-lunge | side-lunge | — |
| hinge | glute-bridge | single-leg-bridge | single-leg-rdl | glute-bridge |
| iso | wall-sit | wall-sit | wall-sit | squat |
| calf | calf-raise | calf-raise | calf-raise | — |
| coreStatic | plank-knee | plank | hollow-hold | plank |
| coreSide | side-plank | side-plank | side-plank | — |
| coreFlex | crunch | reverse-crunch | leg-raise | crunch |
| coreRot | dead-bug | bicycle-crunch | russian-twist | dead-bug |
| coreStab | bird-dog | bird-dog | bird-dog | — |
| cardioA | march-in-place | jumping-jack | high-knees | — |
| cardioB | butt-kicks | mountain-climber | mountain-climber | — |
| cardioC | jumping-jack | skater-jump | burpee | — |
| cardioD | squat | half-burpee | burpee | — |

### 5.3 Templates

Main slots are listed in execution order with a priority in parentheses. Keep the `N` lowest-priority-number slots, where `N = {20:4, 30:6, 45:8}[sessionMinutes]`, preserving order.

- **FB_A "Full Body A"** (straight): squat(1), push(2), pull(3), hinge(4), coreStatic(5), pushV(6), uni(7), coreRot(8)
- **FB_B "Full Body B"** (straight): uni(2), pull2(3), push2(1), hinge(5), coreFlex(4), back(6), calf(8), coreSide(7)
- **UP_A "Parte superiore – Spinta"**: push(1), pull(2), pushV(3), back(6), triceps(4), biceps(5), coreStatic(7), coreRot(8)
- **UP_B "Parte superiore – Trazione e braccia"**: pull(1), push2(2), biceps(3), triceps(4), pull2(5), back(7), coreSide(8), coreFlex(6)
- **LO_A "Gambe e glutei A"**: squat(1), hinge(2), uni(3), calf(5), coreStatic(4), iso(6), coreFlex(7), lateral(8)
- **LO_B "Gambe e glutei B"**: uni(1), hinge(2), lateral(4), squat(3), calf(6), coreSide(5), iso(8), coreStab(7)
- **CORE_A "Addome e core A"**: coreStatic(1), coreFlex(2), coreRot(3), coreSide(4), coreStab(6), back(5), hinge(7), cardioB(8)
- **CORE_B "Addome e core B"**: coreStab(5), coreRot(1), coreFlex(2), coreStatic(3), coreSide(4), cardioB(6), back(7), hinge(8)
- **CIRC_A / CIRC_B "Circuito Total Body A/B"** (circuit): the same slots as FB_A / FB_B, with slot 4 replaced by cardioA (A) / cardioC (B). `mode:'circuit'`, rounds = baseSets, item rest 20 s, round rest 75 s.
- **HIIT "HIIT brucia-grassi"** (hiit): a circuit of 6 timed stations: cardioA, cardioD, cardioB, push, cardioC, coreRot. Every item is `unit:'sec'` with work/rest/rounds from the HIIT table (§5.5), and `progress:false`.
- **MOB_A "Mobilità totale"** (flow, 1 round, fixedTarget, rest 5 s): cat-cow 45, child-pose 40, cobra 30, down-dog 30, worlds-greatest 4/lato, hip-flexor-stretch 30/lato, hamstring-stretch 30/lato, figure-4 30/lato, deep-squat-hold 30, arm-circles 30
- **MOB_B "Mobilità e core dolce"** (flow): cat-cow 45, bird-dog 10, dead-bug 10, glute-bridge 12, down-dog 30, cobra 30, calf-stretch 30/lato, hip-flexor-stretch 30/lato, figure-4 30/lato, child-pose 45

Warm-up (prepended to all except MOB_*; 1 round, fixedTarget, rest 5 s, `progress:false`):
- upper templates: arm-circles 30 s, cat-cow 30 s, inchworm 4
- lower templates: march-in-place 40 s, worlds-greatest 3/lato, deep-squat-hold 20 s
- full/circuit/HIIT/core: march-in-place 40 s (int/adv: jumping-jack 30 s), arm-circles 30 s, worlds-greatest 3/lato

Cool-down (appended; fixedTarget, no rest, `progress:false`):
- upper: child-pose 40, cobra 30, down-dog 30
- lower: hip-flexor-stretch 30/lato, hamstring-stretch 30/lato, figure-4 30/lato
- others: child-pose 40, hip-flexor-stretch 30/lato, hamstring-stretch 30/lato

For `sessionMinutes: 20`, warm-up and cool-down keep only their first two items.

Volume:
- `baseSets`: main items `{beg:2, int:3, adv:4}`; core-pattern items `{beg:2, int:3, adv:3}`. A beginner gains +1 set on main items from plan week 3 (computed at `getSession` time: `weekIndex ≥ 3`).
- `restSec`: goal strength `{beg:60, int:75, adv:90}`; other goals `{beg:45, int:60, adv:60}`; core items 30/40/45.

**Rotation table** `ROT[goal][daysPerWeek]`:
```
strength: 2:[FB_A,FB_B] 3:[FB_A,FB_B] 4:[UP_A,LO_A,UP_B,LO_B] 5:[UP_A,LO_A,UP_B,LO_B,CORE_A] 6:[UP_A,LO_A,UP_B,LO_B,CORE_A,MOB_A]
lose:     2:[CIRC_A,CIRC_B] 3:[CIRC_A,HIIT,CIRC_B] 4:[CIRC_A,HIIT,CIRC_B,CORE_A] 5:[CIRC_A,HIIT,CIRC_B,CORE_A,HIIT] 6:[CIRC_A,HIIT,CIRC_B,CORE_A,HIIT,MOB_A]
abs:      2:[CORE_A,CIRC_A] 3:[CORE_A,CIRC_A,CORE_B] 4:[CORE_A,CIRC_A,CORE_B,HIIT] 5:[CORE_A,CIRC_A,CORE_B,HIIT,FB_B] 6:[CORE_A,CIRC_A,CORE_B,HIIT,FB_B,MOB_A]
arms:     2:[UP_A,UP_B] 3:[UP_A,LO_A,UP_B] 4:[UP_A,LO_A,UP_B,CORE_A] 5:[UP_A,LO_A,UP_B,CORE_A,FB_A] 6:[UP_A,LO_A,UP_B,CORE_A,FB_A,MOB_A]
mobility: 2:[MOB_A,MOB_B] 3:[MOB_A,CORE_A,MOB_B] 4:[MOB_A,FB_A,MOB_B,CORE_A] 5:[MOB_A,FB_A,MOB_B,CORE_A,MOB_A] 6:[MOB_A,FB_A,MOB_B,CORE_A,MOB_A,MOB_B]
```

**Scheduling** (sequential, so a missed day never skips a template):
- A date is a training day iff `weekdayIdx(date) ∈ plan.weekdays` and `date ≥ plan.startDate`.
- The session for today or the k-th upcoming training day (k = 0 for the next one not yet done) is `rotation[(cursor + k) % len]`. Completing a planned session does `cursor = (cursor+1) % len`.
- Past training days without a `kind:'plan'` log are `missed`. `dayInfo` for past dates reads the logs.
- `d-<iso>` for a future or non-training date still resolves (it previews, or allows doing the next session early: "Allenati oggi comunque").

### 5.4 Progression (js/engine/progression.js)

```js
export function initTarget(ex, level)          // frac={beg:0,int:.25,adv:.4}; roundStep(min + frac*(max-min))
export function getState(exId)                 // ensures progress.ex[exId] exists (init with profile.level), returns it
export function resolveItem(item, ctx)         // → {sets, target} ; ctx = {deload:boolean, weekIndex, level}
export function applySession(log)              // mutates the progress + plan slices; → Change[]
export function applyInactivity(today)         // called by getSession
export function isDeloadSession()              // progress.deloadRemaining > 0
/** Change { exId, type:'reps_up'|'hold'|'reps_down'|'variation_up'|'variation_down'|'set_added'|'range_up'|'deload_scheduled', from, to, toExId?, message /*Italian, e.g. "Push-up: prossima volta 3×11"*/ } */
```

Exact algorithm:
```
roundStep(v) = round(v / ex.step) * ex.step
maxEff(ex, st) = ex.range[1] + st.maxBonus
MAX_SETS_BONUS = 1

resolveItem(item, ctx):
  if item.fixedTarget: return {sets: item.baseSets, target: item.fixedTarget}
  st = getState(item.exId); ex = EX[item.exId]
  sets = item.baseSets + st.extraSets + (ctx.level=='beg' && ctx.weekIndex>=3 && item.block=='main' ? 1 : 0)
  target = st.target
  if ctx.deload: sets = max(1, sets-1); target = max(ex.range[0], roundStep(target*0.8))
  return {sets, target}

applySession(log):
  changes = []
  noProgress = log.deload || log.kind=='timer'
  mainItems = log.items.filter(i => i.block in ['main','core'] && !i.skipped && i.sets.length)
  for it in log.items where it.sets.length>0:
     st = getState(it.exId)
     st.bestSet = max(st.bestSet, max(done)); st.bestTotal = max(st.bestTotal, Σdone); st.lastDate = log.date; st.lastFeedback = it.feedback
  if !noProgress:
     for it in mainItems where templateItem(it).progress !== false:
        changes.push(progressOne(it))
     hardShare = count(mainItems where feedback==3 || any set done<target) / max(1, mainItems.length)
     progress.fatigue = hardShare >= 0.5 ? progress.fatigue+1 : 0
     progress.sessionsSinceDeload++
     if progress.fatigue >= 2: progress.deloadRemaining = 1; progress.fatigue = 0; changes.push(deload_scheduled)           // reactive deload: next session
     else if progress.sessionsSinceDeload >= 4*plan.daysPerWeek: progress.deloadRemaining = plan.daysPerWeek; changes.push(deload_scheduled)   // scheduled: deload "week" after 4 weeks of load
     if log.kind=='plan' && template.kind=='hiit' && log.feedback: progress.hiitLevel = clamp(hiitLevel + (fb==1 ? +1 : fb==3 ? -1 : 0), 0, 5)
  else if log.deload:
     progress.deloadRemaining = max(0, deloadRemaining-1); if deloadRemaining==0: sessionsSinceDeload = 0; fatigue = 0
  progress.lastWorkoutDate = log.date
  if log.kind=='plan': plan.cursor = (plan.cursor+1) % plan.rotation.length
  return changes

progressOne(it):
  ex, st; fb = it.feedback ?? 2
  complete = every set done >= target
  ratio = Σdone / Σtarget
  if complete:
     st.failStreak = 0
     if st.target >= maxEff:                        // already at the top of the range
        if fb <= 2: st.topStreak++                  // 'hard' at the top does not count
        if st.topStreak >= 2: return promote()
        return hold
     delta = fb==1 ? 2*ex.step : fb==2 ? ex.step : 0
     st.target = min(maxEff, st.target + delta)
     st.topStreak = (st.target >= maxEff && fb==1) ? 1 : 0      // fast-track when it was easy
     return delta>0 ? reps_up : hold
  else if ratio >= 0.85:
     if fb==3: st.failStreak++
     result = hold
  else:
     st.failStreak++; st.target = max(ex.range[0], st.target - ex.step); result = reps_down
  if st.failStreak >= 2:
     st.failStreak = 0
     if st.target <= ex.range[0]: return demote()
     st.target = max(ex.range[0], roundStep(st.target*0.85)); if st.extraSets>0: st.extraSets--
     result = reps_down
  return result

promote():
  nxt = first available exercise following ex.next (skip ones needing equipment not owned)
  if nxt:  replace exId ex.id→nxt.id in ALL plan.templates items; getState(nxt.id) (keeps the existing state, else target = nxt.range[0]); st.topStreak=0 → variation_up
  elif st.extraSets < MAX_SETS_BONUS: st.extraSets++; st.target = roundStep(min + 0.5*(max-min)); st.topStreak=0 → set_added
  else: st.maxBonus = min(ex.range[1], st.maxBonus + (ex.unit=='sec' ? 10 : max(2, round(0.2*ex.range[1])))); st.topStreak=0 → range_up
demote():
  prv = first available following ex.prev
  if prv: replace in plan; prvState.target = max(prvState.target, roundStep(prv.min + 0.6*(prv.max-prv.min))) → variation_down
  else: hold

applyInactivity(today):   // once per gap
  gap = diffDays(progress.lastWorkoutDate, today)
  if gap >= 10 && progress.inactivityAppliedFor != progress.lastWorkoutDate:
     f = gap>=42 ? .7 : gap>=21 ? .8 : .9
     for each st: st.target = max(ex.range[0], roundStep(st.target*f)); st.failStreak=0; st.topStreak=0
     progress.inactivityAppliedFor = progress.lastWorkoutDate; fatigue=0; deloadRemaining=0
```
- Single-exercise practice (`x-`) and quick sessions update bests and apply `progressOne` for the main items, but do not touch `cursor`, `sessionsSinceDeload` or `fatigue`.
- Streaks are computed in stats (§9), not stored.

### 5.5 HIIT table (index = `progress.hiitLevel`; initial beg 0, int 2, adv 3)

`[work, rest, rounds]`: `[30,30,3] [35,25,3] [40,20,3] [40,20,4] [45,15,4] [50,10,4]`. Round rest is 60 s.

### 5.6 Plan view (views/plan.js)

- `#/plan` with no plan → empty state with CTA "Crea il tuo piano".
- `#/plan` with a plan:
  - header card (goal, level, week n, "Settimana di scarico" badge if deloading);
  - **week strip** (7 day pills with status dots);
  - **month calendar** grid (Mon-first). Dots: lime = workout done, outline = planned, red = missed, cyan = run (from `runs` logs and `runPlan.weekdays`), small dot = kegel. Tapping a day goes to `#/plan/day/<iso>`;
  - list "Prossimi allenamenti" (`upcoming(5)`);
  - buttons "Modifica piano", "Aggiungi promemoria al Calendario" (.ics).
- `#/plan/setup`: steps goal → level → days per week (stepper 2–6) → weekday chips (must select exactly N; prefilled from `DEFAULT_WEEKDAYS`) → duration (20/30/45) → reminder toggle + time (calls `fx.requestNotifyPermission()`) → summary of the generated rotation → "Salva piano". Editing an existing plan keeps `progress`.
- `#/plan/day/<iso>`: day status, session preview (list with thumbnails, sets×target), "Inizia" (today or "Allenati oggi comunque") → `#/workout/d-<iso>`; logs of that day linking to `#/progress/history/<id>`.

### 5.7 Workout player (views/player.js)

**Preview `#/workout/<sid>`**: name, estimated minutes, deload banner, blocks listing items (thumbnail, name, `3 × 12` / `3 × 30″`, tap → library detail), big "Inizia allenamento". If `activeSession.sid === sid` and it is under 3 h old: "Riprendi" / "Ricomincia".

**Step expansion** `buildSteps(session) → Phase[]` (clock phases with `data:{exId, itemRef, setIdx, setsTotal, target, unit, side, block, kind:'work'|'rest'|'prep'}`):
- Start: `prep` of `settings.prepSec` ("Preparati: <first exercise>").
- Straight block: for each item, for each set: `work`, then `rest(item.restSec)`. The rest after the last set of an item is the transition rest (same duration) and its label previews the next exercise. No rest after the final step of the session.
- Circuit block: for round 1..rounds, for each item: `work`, `rest(item.restSec)`; after each round `rest(roundRestSec)`.
- `work` for `unit:'sec'`: timed, `duration = target`, `halfBeep` if ≥ 30. If `perSide`, two phases ("lato sinistro", "lato destro") joined by a 5 s `prep` "Cambia lato".
- `work` for `unit:'reps'`: `duration:null`. The primary button is "Fatto ✓". With `perSide`, the label reads "12 per lato".
- Spoken text (`say`):
  - work start: "<nome>, <n> ripetizioni" / "<nome>, <n> secondi";
  - rest: "Riposo. Prossimo: <nome>";
  - timed work ≥ 20 s: one random `ex.cues` entry spoken at 40% of the duration (in `onTick`);
  - last set of an item: prefix "Ultima serie.".

**Player screen** (no tabs, no header, wake lock acquired, leave guard "Vuoi interrompere l'allenamento?"):
- Top: segmented progress bar (one segment per work step), close ✕, elapsed time, sound toggle.
- Work layout: large `createFigure` (highlight primary), exercise name (t-display), "Serie 2 di 3", either a giant countdown or giant `×12`, one cue line, and an info button that opens a sheet with steps and mistakes.
- Rest layout: calm-gradient ring countdown, "+15 s" and "Salta" buttons, and a "Prossimo" card with thumbnail.
  - During rest, a stepper prefilled with the target asks **"Ripetizioni fatte"** for the set just finished (timed sets are recorded automatically as elapsed seconds, capped at the target).
  - After the **last set of an item**, three feedback chips **Facile / Giusto / Difficile** (→ 1/2/3) are shown. If untouched, feedback defaults to 2.
- Bottom controls: ⏮ (prev), ⏯ pause/resume, ⏭ skip. A skipped work set records `done:0`; if all sets of an item are skipped, `skipped:true`.
- `activeSession` is persisted on every phase change.
- If the last item has no following rest, a final feedback sheet appears.

**Done (`/done` state)**: `beep('done')`, speak "Allenamento completato, ottimo lavoro!", then:
1. An overall feedback sheet (Facile/Giusto/Difficile).
2. Build the `WorkoutLog` (kcal via `stats.kcalFor`), append it to `workouts`, clear `activeSession`.
3. `changes = progression.applySession(log)`.
4. `newBadges = stats.checkAchievements()`.

The summary screen shows duration, kcal, sets completed, total reps, PRs (bestSet increased), the list of `changes[].message` under "La prossima volta", new badges, and a "Fine" button → `#/home`.

---

## 6. Running, Kegel, Timers (P4)

### 6.1 Running data (js/data/runs.js)

```js
/** RunProgram { id, name, desc, weeks:number, perWeek:3, sessions:{ [key /*'w1d1'*/]: Seg[] } }
 *  Seg = ['walk'|'run'|'fast'|'easy', seconds] */
export const RUN_PROGRAMS; export const RUNP /*by id*/;
export function sessionKeys(programId)              // ordered ['w1d1',...]
export function nextRunKey(programId, completed)    // first key not in completed, or null
export function buildRunPhases(segs)                // → clock Phases with labels/say: walk → 'Cammina' ("Cammina per 90 secondi"), run → 'Corri', fast → 'Veloce', easy → 'Recupero'; first walk labelled 'Riscaldamento', last 'Defaticamento'
export function runSummary(segs)                    // → {totalSec, runSec, walkSec}
export function todayRun()                          // → {programId, key, name, totalSec}|null if runPlan.programId set, today ∈ runPlan.weekdays, not yet run today
```
Programs (every session starts with `['walk',300]` and ends with `['walk',300]`; only the core is listed):

**`c25k` "Da 0 a 5 km" (9 weeks × 3)**
- W1: 8×(run 60, walk 90)
- W2: 6×(run 90, walk 120)
- W3: 2×(run 90, walk 90, run 180, walk 180)
- W4: run 180, walk 90, run 300, walk 150, run 180, walk 90, run 300
- W5: d1: run 300, walk 180, run 300, walk 180, run 300 · d2: run 480, walk 300, run 480 · d3: run 1200
- W6: d1: run 300, walk 180, run 480, walk 180, run 300 · d2: run 600, walk 180, run 600 · d3: run 1500
- W7: run 1500 (×3 days)
- W8: run 1680
- W9: run 1800

**`5to10` "Da 5 a 10 km" (6 weeks × 3)**
- d1 easy run: 30, 35, 40, 45, 50, 55 min (weeks 1–6)
- d2 intervals: 6×(fast 120, easy 120) growing to 8×(fast 180, easy 120)
- d3 long run: 35, 40, 45, 50, 55, 60 min

**`fatburn` "Camminata e corsa brucia-grassi" (4 weeks × 3)**
- W1: 10×(fast 60, walk 120)
- W2: 10×(fast 90, walk 90)
- W3: 8×(fast 120, walk 60)
- W4: 6×(fast 180, walk 60)

### 6.2 Run views (views/run.js)

- `#/run`:
  - hero for the active program (progress ring `completed/total`, next session card "Settimana 3 · Giorno 2", "Inizia");
  - program list;
  - "Corsa libera" (→ `/run/free`);
  - "Aggiungi corsa manuale" (→ `/run/add`);
  - the last 5 runs; totals (km this week / this month).
- `#/run/program/<id>`: description; weekday chips for run days (stored in `runPlan.weekdays`, default `[1,3,5]`; warn if they overlap plan days, but allow it); week accordion of sessions (done ✓, tap → play); "Inizia programma" sets `runPlan.programId` and `startedAt`.
- `#/run/play/<programId>/<key>` and `#/run/free` — the **run player**:
  - wake lock, leave guard, GPS toggle "Traccia con GPS" (default on if permission was previously granted);
  - Program mode: `createPhaseTimer(buildRunPhases(segs))`. Giant phase label (CORRI in lime / CAMMINA in cyan), phase countdown, upcoming phase, total-progress bar, figure animation `run` / `walk`.
  - Free mode: stopwatch.
  - Live metrics: tempo, distanza, passo medio, passo attuale. Controls: pause/resume, skip phase (program mode), "Termina" (confirm).
  - Voice: phase cues; with GPS, every full km: "Un chilometro. Passo medio 6 minuti e 20." At the halfway point of the total time: "Sei a metà!".
  - End: summary (distance, time, pace, splits, route sketch = SVG polyline of `track` normalised to its box, kcal), a "Com'è andata?" 3-chip question, and a note. Save the `RunLog`; in program mode `runPlan.completed[key] = id`; then `stats.checkAchievements()`.
- **GPS tracker** (internal to run.js): `createGpsTracker({onUpdate}) → {start(), pause(), resume(), stop(), state:{distanceM, lastPaceSecKm, accuracy, points, status:'off'|'searching'|'ok'|'denied'|'unavailable'}}`
  - `navigator.geolocation.watchPosition(cb, err, {enableHighAccuracy:true, maximumAge:1000, timeout:15000})`.
  - Discard fixes with `accuracy > 30`.
  - Add the haversine distance from the last accepted point only if `d ≥ max(3, accuracy*0.3)` and the implied speed is ≤ 8 m/s.
  - While paused, drop points and reset the last point on resume.
  - Current pace = over the last 30 s window (shown as "–:–" if < 10 m in the window).
  - Splits = time at each 1000 m crossing.
  - Track downsampling: keep one point every ≥ 15 m; if > 300 points, drop every second one.
  - Errors: show Italian status text ("GPS non disponibile", "Permesso negato: attivalo in Impostazioni > Privacy > Localizzazione").
  - Without GPS, distance is entered manually at the end (optional).
- `#/run/add`: form with date, distance (km), duration (hh:mm:ss), feel, note → `RunLog kind:'manual'`.
- `#/run/log`: list by month. `#/run/log/<id>`: detail with delete.
- kcal for runs: `1.0 × weightKg × km` if distance > 0, else MET 8 × time (walk-heavy sessions before week 4: MET 6). Use `stats.kcalFor`.

### 6.3 Kegel (js/data/kegel.js + views/kegel.js)

```js
export const KEGEL_TEXT = { m:{intro, findMuscles, cues:{contract,relax,...}, tips[]}, f:{...} }  // Italian content per program
export const KEGEL_SAFETY /*: string[]*/;
export const KEGEL_LEVELS /*: Record<1..6, {name, blocks: Block[]}>*/;
/** Block: {ex:'kegel-long', contract, relax, reps}
 *       | {ex:'kegel-quick', reps, series, seriesRest}            // 1 s on / 1 s off
 *       | {ex:'kegel-elevator', reps, stepSec:2, holdTop:3, relax:6}  // 3 floors up, hold, 3 floors down
 *       | {ex:'kegel-bridge', contract, relax, reps}
 *       | {ex:'kegel-reverse', inhale:4, release:6, reps} */
export const KEGEL_ROUTINES  // [{id:'daily',name:'Sessione del giorno'}, {id:'quick',name:'Express 2 minuti'}, {id:'relax',name:'Rilassamento (Kegel inverso)'}, {id:'elevator',name:'Ascensore'}, {id:'bridge',name:'Ponte con Kegel'}]
export function buildKegelPhases(routineId, level, sex)   // → clock Phases: type 'contract'|'relax'|'inhale'|'release'|'rest'|'prep'; data:{ex, intensity:0..1, rep, reps, block, blocks}
export function contractionsCount(phases)
export function levelUpReady(kegelState)   // sessionsAtLevel ≥ 10 && distinct daysAtLevel ≥ 7 && level < 6
```
Levels (the `daily` routine = the blocks in order; **every level ends with kegel-reverse ×5**):

| L | Nome | kegel-long (contrai/rilassa × reps) | kegel-quick (reps × serie) | elevator | bridge |
|---|---|---|---|---|---|
| 1 | Scoperta | 3 s / 6 s × 8 | 8 × 2 | – | – |
| 2 | Base | 5 / 5 × 10 | 10 × 2 | – | – |
| 3 | Controllo | 6 / 6 × 10 | 10 × 3 | × 3 | – |
| 4 | Resistenza | 8 / 8 × 10 | 15 × 3 | × 5 | – |
| 5 | Forza | 10 / 10 × 10 | 20 × 3 | × 5 | 5 s / 5 s × 10 |
| 6 | Mantenimento | 10 / 10 × 12 | 20 × 3 | × 5 | 5 / 5 × 12 |

- Series rest is 10 s; rest between blocks is 15 s with a voice intro for the next block.
- `quick` routine: long ×5 at the level timings, plus quick ×10, plus reverse ×3.
- `relax` routine: reverse ×10 with inhale 4 / release 6.
- The elevator and bridge routines are available from L1 with the L3 and L5 parameters.

Phases use `beepStart:'soft'`, `countdownBeeps:false`, and `say`: "Contrai" / "Rilassa" / "Inspira" / "Rilascia" / "Primo piano" "Secondo piano" "Terzo piano" "Scendi". Vibration: contract `[60]`, relax `[30,40,30]`.

**Programs (content, P4 writes it):**
- **Uomo (`m`)**: locating cue "come per trattenere l'urina e i gas insieme; senti sollevarsi la base del pene"; benefits (continenza, controllo, recupero post-prostatectomia su indicazione medica).
- **Donna (`f`)**: cue "stringi e solleva verso l'alto, come per trattenere pipì e gas"; benefits (incontinenza da sforzo, post-parto, prolasso lieve); tip "the Knack" (contract before a cough, sneeze or lift); note gravidanza/post-parto: chiedi a ostetrica/fisioterapista.
- Both programs use the same level structure with different texts. The default program comes from `profile.sex` (`x` → chooser).

**Safety notes (required, shown on first entry and in `/kegel/info`):**
- non fare gli esercizi mentre urini (solo una volta per individuare i muscoli);
- non trattenere il respiro; non contrarre glutei, addome o cosce;
- rilassa completamente tra una contrazione e l'altra (il rilassamento conta quanto la contrazione);
- non esagerare: massimo 3 sessioni al giorno;
- fermati in caso di dolore;
- in caso di dolore pelvico, difficoltà a urinare o tensione cronica, privilegia il Kegel inverso e consulta un fisioterapista del pavimento pelvico;
- dopo interventi chirurgici o parto, chiedi al medico;
- l'app non sostituisce un parere medico.

**Views:**
- `#/kegel`: level card (level n, "x/10 sessioni"), today counter vs `settings.goals.kegelPerDay`, routine list, a 7-day consistency strip, "Come trovare i muscoli" plus the safety link. When `levelUpReady` is true, show a card with a self-check ("Riesci a completare le tenute senza trattenere il respiro né contrarre glutei e addome?") and the buttons "Sì, passa al livello n+1" / "Resto ancora qui".
- `#/kegel/play/<routineId>`: full-screen guided timer.
  - Central **pulse orb**: SVG/CSS circle with the calm gradient. Its scale tracks `intensity` (contract → 1.0, relax → 0.55, elevator 0.7/0.85/1.0, reverse release → 0.45 with a softer glow), with a CSS transition equal to the phase duration for long phases.
  - Big label CONTRAI / RILASSA / INSPIRA / RILASCIA, phase countdown, "Ripetizione 4 di 10", block name, a 3-floor indicator for the elevator, and the mini figure (bridge animation) for kegel-bridge.
  - Controls: pause, skip block, close.
  - On completion: save a `KegelLog`. If the routine is `daily` and completed: `sessionsAtLevel++` and add the date to `daysAtLevel`. Call `stats.checkAchievements()`.

### 6.4 Standalone timers (views/timers.js)

- `#/timers`: three large cards plus saved presets.
- `#/timers/interval`:
  - Config steppers: Preparazione (default 10 s), Lavoro (30), Recupero (15), Round (8), Cicli (1), Pausa tra cicli (60).
  - Preset chips: **Tabata 20/10×8**, **HIIT 30/30×10**, **40/20×8**, **45/15×6**. "Salva preset" stores to `timers.presets`. Total time is previewed.
  - Run screen: full-bleed colour by phase (work = lime gradient with black text, rest = cyan, prep = orange), giant countdown, "Round 3/8 · Ciclo 1/1", pause/prev/next, wake lock. `say`: "Via!" / "Recupero" / "Ultimo round".
  - Finish: sheet "Salva come allenamento?" → appends `WorkoutLog {kind:'timer', name:'Timer intervalli', items:[], durationSec, kcal (MET 8)}` and calls `stats.checkAchievements()`.
- `#/timers/emom`: minutes (1–60, default 10), interval (30/60/90/120 s), optional label. Run: "Minuto 4 di 10", countdown within the interval, `beep('go')` at each interval start, tick beeps on the last 3 s. Same save flow.
- `#/timers/stopwatch`: `createStopwatch`, display mm:ss.cc, Giro/Reset, lap list with deltas.

---

## 7. Home, Explore, Onboarding (P1)

**Onboarding** (`#/onboarding`, full-screen steps with progress dots; back allowed):
1. Welcome hero ("Torna in forma, un allenamento alla volta").
2. Nome + sesso (Uomo / Donna / Preferisco non dirlo).
3. Età (stored as `birthYear`), peso, altezza (steppers; optional skip).
4. Obiettivo (5 big cards from `GOALS`).
5. Livello (3 cards with a self-assessment hint: beg "meno di 5 piegamenti / fermo da tempo", int "10–20 piegamenti, mi alleno ogni tanto", adv "più di 20 piegamenti, mi alleno regolarmente").
6. Giorni a settimana + weekday chips + durata (20/30/45).
7. Attrezzatura (toggle "Ho una sbarra per trazioni"; the other household items default to on) + promemoria (toggle + time → permission request).
8. Riepilogo → "Crea il mio piano": write `profile` (onboarded: true) and `settings.reminder`, call `programs.savePlan(programs.generatePlan({...}))`, set `kegel.program` from sex, navigate to `#/home`.

**Home "Oggi"**:
- Greeting ("Ciao, <nome>") + date + streak flame chip.
- **Activity rings** card: `ui.rings` with values from `stats.todayRings()` and a legend (Movimento min, Settimana n/N, Kegel n/N or Energia kcal).
- **Today card** (hero, gradient, figure thumbnail of the first main exercise). The first matching condition applies:
  - an `activeSession` under 3 h old → "Riprendi allenamento";
  - `todaySession()` → name, minutes, "Inizia" (→ `#/workout/d-<today>`);
  - done today → "Completato ✓" with a summary;
  - rest day → "Giorno di riposo" with a suggestion (a quick mobility session or a walk) and "Allenati comunque";
  - no plan → "Crea il tuo piano".
- If `runs.todayRun()` → run card. If `settings.kegelEnabled` → kegel mini-card ("Sessione del giorno · 5 min", done n/N).
- Week strip (7 pills from `programs.dayInfo`).
- Unseen badges banner (`achievements.unseen`) → `#/progress/badges`.
- Install hint banner (iOS, not standalone).
- "Sessioni rapide" horizontal scroller from `programs.quickSessions()`.

**Explore**: big cards for Esercizi (`#/library`), Corsa (`#/run`), Kegel (`#/kegel`), Timer (`#/timers`), plus the list "Sessioni rapide" and category shortcuts (`#/library?cat=core` and so on).

---

## 8. Stats, progress, settings (P5)

### 8.1 js/engine/stats.js

```js
export function kcalFor({met, durationSec, distanceM=0, kind})   // run with distance: 1.0×kg×km; else met × kg × hours; kg = profile.weightKg ?? 70
export function dayActivity(iso)      // → {minutes, kcal, workouts, runs, kegel, hasAny}
export function todayRings()          // → {values:[minutes/goals.minutes, weekSessionsDone/plan.daysPerWeek (0 if no plan), kegelEnabled ? kegelToday/goals.kegelPerDay : kcal/goals.kcal], labels:[...], raw:{...}}
export function dayStreak()           // consecutive days with hasAny, ending today or yesterday (today not yet active does not break it)
export function weekStreak()          // consecutive ISO weeks (Mon–Sun) with plan workouts done ≥ plan.daysPerWeek; the current incomplete week does not break it
export function weeklySeries(n=8)     // → [{weekStart, sessions, minutes, sets, reps, runKm, kcal}] oldest→newest
export function totals()              // → {workouts, minutes, kcal, runKm, runs, kegelSessions, totalReps}
export function personalRecords()     // → [{exId, name, unit, bestSet, bestTotal, date}] from progress.ex + run PRs {longestRunM, best1kSec, best5kSec}
export function exerciseSeries(exId)  // → [{date, best, total}] from workout logs
export const BADGES                   // [{id, name, desc, icon, color}]
export function checkAchievements()   // evaluates all; stores newly unlocked (unlocked[id]=today, pushes to unseen); → Badge[] newly unlocked
export function markBadgesSeen()
```
Badges (24):
- Workout counts: `first-workout` Primo passo; `workouts-10`; `workouts-25`; `workouts-50`; `workouts-100`.
- Streaks: `streak-3`; `streak-7`; `streak-30` (dayStreak); `week-perfect` (all planned sessions in a week); `weeks-4` (weekStreak ≥ 4).
- Running: `first-run`; `run-5k` (single run ≥ 5 km); `run-10k`; `run-total-50` (50 km total); `c25k-done` (all c25k keys completed).
- Kegel: `kegel-first`; `kegel-7` (7 distinct consecutive days); `kegel-l3` (level ≥ 3).
- Exercise bests: `plank-60` (plank bestSet ≥ 60); `pushup-20` (pushup bestSet ≥ 20); `level-up` (any exercise with lastDate whose `prev` also has lastDate — the first variation promotion).
- Other: `rings-closed` (all 3 rings ≥ 1 in a day); `early-bird` (workout started before 07:00); `body-5` (5 body entries); `minutes-1000`.

### 8.2 views/progress.js

- `#/progress` overview: segmented control (Riepilogo | Storico | Corpo | Record | Badge) that navigates to the sub-routes.
- Riepilogo:
  - streak cards (giorni, settimane);
  - totals grid;
  - **bar chart** of weekly minutes (8 weeks) with a metric switch (minuti / sessioni / km / kcal);
  - **heat strip** of the last 12 weeks (GitHub-style 7×12 grid of rounded squares, lime intensity by minutes);
  - latest PRs;
  - recent badges.
- Storico: logs (workouts, runs and kegel merged) grouped by month. The detail page for a workout lists items with sets `12/12 · 11/12 · 9/12` and feedback, and offers delete with confirmation.
- Corpo:
  - "Aggiungi misurazione" sheet (date, peso, vita, petto, fianchi, braccio, coscia — all optional, at least one required);
  - **line chart** with a metric selector and a 30/90/all range, showing the delta since the first entry;
  - BMI if height is known;
  - entries list with edit/delete.
- Record: list from `personalRecords()`. Tapping an exercise shows a mini line chart of `exerciseSeries`.
- Badge: grid of all badges (locked ones greyed with a lock icon). Calls `markBadgesSeen()`.

**Charts** (private helpers in progress.js, inline SVG, no libraries):
- `barChart(el, {values, labels, color, format})`: rounded bars with gradient fill, the last bar highlighted, the value label on a tapped bar, a dashed average line.
- `lineChart(el, {points:[{x:date,y}], format})`: smoothed path (Catmull-Rom → cubic Bézier), gradient area fill, dots, min/max labels, tap to show a tooltip.
- Both are responsive via `viewBox` and use text-2 for axes with at most 4 y-ticks.
- Empty states via `ui.emptyState`.

### 8.3 views/settings.js ("Profilo")

- Profile card (name, edit sheet for all onboarding fields; changing level or goal offers "Rigenera piano" → `#/plan/setup`).
- Toggles: Suoni, Voce guida, Vibrazione, Schermo sempre acceso.
- Unità (metrico / imperiale).
- Preparazione (3/5/10 s).
- Obiettivi giornalieri (minuti, kcal, kegel/giorno).
- Sezione Kegel on/off + program m/f.
- Attrezzatura toggles.
- Promemoria (toggle, time, permission status, and an honest note: "Su iPhone le notifiche arrivano solo se l'app è installata nella Home e aperta di recente; usa anche il promemoria nel Calendario").
- **Dati**:
  - "Esporta dati" (Blob download `exercize-all-backup-YYYY-MM-DD.json`; also `navigator.share({files})` if available);
  - "Importa dati" (file input → `store.importAll` → reload);
  - "Azzera tutti i dati" (double confirmation, typing "AZZERA") → `resetAll` → `#/onboarding`.
- Info: version, "Come installare su iPhone", disclaimer medico.

---

## 9. Work packages

| Pkg | Scope | Owns (exclusive) | Depends on (contracts) |
|---|---|---|---|
| **P1 Core & Shell** | PWA shell, router, store, ui, fx, clock, design system, home, explore, onboarding, deploy workflow, icons, phase-0 stubs | `index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `.github/workflows/pages.yml`, `assets/icons/*`, `css/base.css`, `css/components.css`, `js/app.js`, `js/core/*`, `js/views/home.js`, `js/views/onboarding.js`, `js/views/explore.js` | `programs.{GOALS, LEVELS, DEFAULT_WEEKDAYS, generatePlan, savePlan, todaySession, dayInfo, quickSessions}`, `stats.{todayRings, dayStreak}`, `runs.todayRun`, `figure.figureThumb` |
| **P2 Exercises & Figure** | catalog content (63 + 5), skeleton renderer, all animations, library views, figure gallery | `js/data/exercises.js`, `js/data/poses.js`, `js/figure/figure.js`, `js/views/library.js`, `css/library.css`, `dev/figures.html` | `ui`, `store` (read `progress`, `profile`), `router` |
| **P3 Training engine** | plan generator, progression, plan/calendar views, workout player | `js/engine/programs.js`, `js/engine/progression.js`, `js/views/plan.js`, `js/views/player.js`, `css/workout.css` | `EX/EXERCISES/isAvailable` (ids from §3.2 are frozen), `createFigure/figureThumb`, `clock`, `fx`, `ui`, `store`, `stats.{kcalFor, checkAchievements}` |
| **P4 Run, Kegel, Timers** | run programs + player + GPS + log, kegel data + guided timer, standalone timers | `js/data/runs.js`, `js/data/kegel.js`, `js/views/run.js`, `js/views/kegel.js`, `js/views/timers.js`, `css/modules.css` | `clock`, `fx`, `ui`, `store`, `createFigure` (anims `run`, `walk`, `glute-bridge`), `stats.{kcalFor, checkAchievements}` |
| **P5 Progress, Settings, QA** | stats engine, achievements, progress views + charts, body log, settings (export/import/reset), tests | `js/engine/stats.js`, `js/views/progress.js`, `js/views/settings.js`, `css/progress.css`, `tests/*` | `store` (all slices, schemas in §2.4), `ui`, `fx.requestNotifyPermission`, `EX` |

Shared-contract rules:
- The signatures in §2, §3.1, §4.5, §5.1, §5.4, §6.1, §6.3 and §8.1 are frozen. The slice schemas in §2.4 are frozen.
- Cross-package imports are limited to the functions named in the "Depends on" column.
- Every consumer must tolerate empty data (no plan, no logs, null weight).
- Views must return a cleanup that stops timers, rAF, wake lock and geolocation.

Sequencing: Phase 0 stubs (P1) → P1–P5 in parallel → integration pass (lead): run `tests/run.sh`, fix seams, bump the SW precache list if any file name changed.

Definition of done per package:
- No console errors on any of its routes at 390×844.
- Works with a fresh store and with populated data.
- All text is Italian.
- No absolute paths.
- Cleanup verified (navigate away mid-timer → no further beeps).

---

## 10. Testing and deployment

### 10.1 Tests (P5)

`tests/run.sh`:
```
ROOT=$(cd "$(dirname "$0")/.." && pwd); PARENT=$(dirname "$ROOT")
(cd "$PARENT" && python3 -m http.server 4173 >/dev/null 2>&1 &)   # app served at http://localhost:4173/exercize-all/ → validates sub-path-relative URLs
node "$ROOT/tests/unit.mjs" && NODE_PATH=$(npm root -g) node "$ROOT/tests/smoke.mjs"; kill %1
```
Run the server and the tests in one shell so the trap or kill works. `smoke.mjs` loads Playwright with `createRequire(import.meta.url)('playwright')` (global install via `NODE_PATH`), and launches `chromium.launch({executablePath:'/usr/bin/google-chrome', headless:true})`. Context: `viewport {390, 844}`, `deviceScaleFactor 3`, `isMobile:true`, `hasTouch:true`, `locale:'it-IT'`, `permissions:['geolocation']`, `geolocation` set; `addInitScript(() => { window.__EA_TIME_SCALE = 60; })`.

**unit.mjs** (pure Node, imports modules directly):
- Exercises: unique ids; exactly the ids of §3.2; `next`/`prev` targets exist with no cycles; `range[0] < range[1]`; non-empty `steps`/`cues`/`mistakes`/`yt`; every `anim` exists in `ANIMS`; every ANIMS frame after base merge has all 15 numeric keys.
- `solve()` for every animation at t = 0, 0.5, 1: all joints finite and inside 0..200; with auto-ground the lowest point is at 180 ± 0.5 (when lift = 0).
- `generatePlan` for all 5 goals × 3 levels × days 2–6 × {bar, no bar}: rotation length = days; every item's exId exists and is available; `getSession` of each template has ≥ 1 main item; `estimateMinutes` is within 60%–140% of `sessionMinutes`.
- Progression simulations:
  - 'ok' + complete ×N raises the target by `step` each session up to max, then after 2 sessions at the top → `variation_up` (or `set_added` when there is no `next`);
  - two failed sessions → −15%;
  - failing at min → `variation_down`;
  - after 4×days sessions → `deloadRemaining = days`, and a deload session does not change targets;
  - inactivity of 21 days → ×0.8.
- Store: export → reset → import round-trip equality.
- Runs: c25k has 27 sessions; w1d1 total = 300 + 8×150 + 300 s; w9d3 run = 1800 s.
- Kegel: phases for levels 1–6 are non-empty and the last block is always reverse.

**smoke.mjs** (fail on any `pageerror`, any `console.error`, or any same-origin response ≥ 400):
1. Fresh load → redirected to `#/onboarding`; complete all steps; lands on `#/home`; the rings SVG and the today card are visible.
2. Tab bar: each of the 5 tabs renders a non-empty `#view`.
3. Library: the list has ≥ 63 rows; open `pushup`; the figure animates (the `x1`/`y1` of a limb line differs between two samples 400 ms apart); the YouTube link has `target=_blank` and a `youtube.com/results` href.
4. Plan: the calendar renders; the selected weekdays are marked as planned.
5. Workout: open today's (or the next) session → Inizia → drive it by clicking "Fatto"/"Salta" until the summary (the time scale makes timed phases short); assert that `ea:workouts` has 1 entry and that the summary lists "La prossima volta".
6. Timers: Tabata preset start → finishes (scaled) → done state. Stopwatch start/lap/stop.
7. Kegel: the `quick` routine completes; `ea:kegel.logs.length === 1`.
8. Run: free run with the mocked geolocation moved through 5 points (`context.setGeolocation` in a loop) → distance > 0 → terminate → saved. The manual add form saves.
9. Progress: all 5 sub-tabs render with data. Body: add an entry → the chart path exists.
10. Settings: export produces a download; reset returns to onboarding.
11. PWA: `navigator.serviceWorker.ready` resolves; the manifest link resolves with 200; then `context.setOffline(true)` + reload → the app still renders home.
12. Screenshots saved to `tests/out/*.png` (git-ignored via `tests/.gitignore`) for home, library detail, player, kegel, run, progress and `dev/figures.html`, for visual review.

### 10.2 GitHub Pages deployment (P1) — `.github/workflows/pages.yml`

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main, claude/cool-noether-ueavjd]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - name: Stage site
        run: |
          mkdir _site
          rsync -a --exclude '.git' --exclude '.github' --exclude 'tests' --exclude '_site' ./ _site/
          sed -i "s/__BUILD__/${GITHUB_SHA::7}/" _site/sw.js
          touch _site/.nojekyll
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: _site
      - id: deployment
        uses: actions/deploy-pages@v4
```
The `sed` stamp is a deploy-time cache-buster, not a build step: the app runs unmodified from the repository root.

**Manual steps the repo owner must do once** (they cannot be done from the workflow):
1. Settings → Pages → Source: **GitHub Actions**.
2. Settings → Environments → `github-pages` → Deployment branches: add `claude/cool-noether-ueavjd`. By default only the default branch may deploy, so the job would be rejected otherwise.
3. If the repo is private, Pages needs a paid plan.

Final URL: `https://basoxxx.github.io/exercize-all/`.

iPhone install check (manual): open the URL in Safari → Condividi → Aggiungi a Home → launches standalone with a black status bar, content clear of the notch and home indicator, working offline in airplane mode after the first load.

---

### Critical Files for Implementation
- /home/user/exercize-all/js/core/store.js
- /home/user/exercize-all/js/core/clock.js
- /home/user/exercize-all/js/figure/figure.js
- /home/user/exercize-all/js/data/exercises.js
- /home/user/exercize-all/js/engine/progression.js