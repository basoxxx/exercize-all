// store.js (P1): one localStorage key per slice (`ea:<slice>`), in-memory cache, pub/sub.
// Importable in Node: no DOM access at import time; falls back to an in-memory Map.

export const SCHEMA_VERSION = 1;
const APP_ID = 'exercize-all';
const APP_VERSION = '1.0.0';
const PREFIX = 'ea:';

/** Migrations keyed by the schema they upgrade FROM: MIGRATIONS[n](data) → data at schema n+1.
 *  `data` is { [slice]: value }. */
const MIGRATIONS = {
  /* 1: (data) => data  (v1→v2) */
};

function nowISO() { return new Date().toISOString(); }

/** Fresh default value for every slice (new objects each call). */
function defaults() {
  return {
    meta: { schema: SCHEMA_VERSION, createdAt: nowISO(), appVersion: APP_VERSION },
    profile: {
      onboarded: false, name: '', sex: 'x', birthYear: null, weightKg: null, heightCm: null,
      level: 'beg', goal: 'lose',
      equipment: { chair: true, wall: true, towel: true, door: true, table: true, backpack: true, bar: false },
      createdAt: nowISO(),
    },
    settings: {
      sound: true, voice: true, vibration: true, keepAwake: true, units: 'metric', prepSec: 5,
      reminder: { enabled: false, time: '18:30' }, goals: { minutes: 30, kcal: 300, kegelPerDay: 1 },
      kegelEnabled: true, lastReminderDate: null,
    },
    plan: null,
    progress: {
      ex: {}, hiitLevel: null, fatigue: 0, deloadNext: false, deloadRemaining: 0, sessionsSinceDeload: 0,
      lastWorkoutDate: null, inactivityAppliedFor: null,
    },
    workouts: [],
    activeSession: null,
    runs: [],
    runPlan: { programId: null, weekdays: [], startedAt: null, completed: {} },
    kegel: { program: 'm', level: 1, sessionsAtLevel: 0, daysAtLevel: [], logs: [] },
    timers: { presets: [], emom: { minutes: 10, interval: 60 } },
    body: { entries: [] },
    achievements: { unlocked: {}, unseen: [] },
    // 30-day challenges (views/challenges.js): active runs keyed by challenge id + finished/abandoned history.
    // Added after schema 1 shipped: no migration needed, withDefaults() fills it for older data and backups.
    challenges: { active: {}, history: [] },
  };
}

export const SLICES = Object.keys(defaults());

// ---------- backend ----------
const memory = new Map();
const backend = (() => {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      const k = PREFIX + '__probe';
      localStorage.setItem(k, '1'); localStorage.removeItem(k);
      return localStorage;
    }
  } catch { /* private mode or unavailable */ }
  return {
    getItem: (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => { memory.set(k, String(v)); },
    removeItem: (k) => { memory.delete(k); },
    key: (i) => [...memory.keys()][i] ?? null,
    get length() { return memory.size; },
  };
})();

const cache = new Map();
const subs = new Map(); // slice|'*' → Set<cb>
let ready = false;

function isQuotaError(e) {
  return e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
}

function quotaToast() {
  if (typeof document === 'undefined') return;
  import('./ui.js').then((ui) => ui.toast('Memoria piena: esporta e ripulisci i dati', { type: 'error', ms: 5000 })).catch(() => {});
}

function write(slice, value) {
  try {
    backend.setItem(PREFIX + slice, JSON.stringify(value));
  } catch (e) {
    if (isQuotaError(e)) quotaToast();
    else throw e;
  }
}

function readRaw(slice) {
  const raw = backend.getItem(PREFIX + slice);
  if (raw == null) return undefined;
  try { return JSON.parse(raw); } catch { return undefined; }
}

function notify(slice, value) {
  for (const key of [slice, '*']) {
    const set = subs.get(key);
    if (!set) continue;
    for (const cb of [...set]) {
      try { cb(value, slice); } catch (e) { console.warn('[store] subscriber error', e); }
    }
  }
}

/** Fill missing top-level keys of plain-object slices from defaults (forward-compatible reads). */
function withDefaults(slice, value, def) {
  if (value === undefined) return def;
  if (def && typeof def === 'object' && !Array.isArray(def) && value && typeof value === 'object' && !Array.isArray(value)) {
    return { ...def, ...value };
  }
  return value;
}

function runMigrations(data, fromSchema) {
  let schema = fromSchema;
  while (schema < SCHEMA_VERSION) {
    const fn = MIGRATIONS[schema];
    if (fn) data = fn(data) ?? data;
    schema++;
  }
  return data;
}

// ---------- API ----------

/** Load + migrate; idempotent. */
export function init() {
  if (ready) return;
  const def = defaults();
  let meta = readRaw('meta');
  const fresh = !meta;
  let data = {};
  for (const s of SLICES) {
    if (s === 'meta') continue;
    const v = readRaw(s);
    if (v !== undefined) data[s] = v;
  }
  if (!fresh && (meta.schema ?? 1) < SCHEMA_VERSION) {
    data = runMigrations(data, meta.schema ?? 1);
    meta = { ...meta, schema: SCHEMA_VERSION };
    for (const s of Object.keys(data)) write(s, data[s]);
  }
  if (fresh) {
    meta = def.meta;
    write('meta', meta);
  }
  cache.set('meta', withDefaults('meta', meta, def.meta));
  for (const s of SLICES) {
    if (s === 'meta') continue;
    cache.set(s, withDefaults(s, data[s], def[s]));
  }
  ready = true;
  try { globalThis.navigator?.storage?.persist?.()?.catch?.(() => {}); } catch { /* ignore */ }
}

function ensure() { if (!ready) init(); }

/** → current value (treat as read-only). */
export function get(slice) {
  ensure();
  if (!cache.has(slice)) {
    const v = readRaw(slice);
    cache.set(slice, v === undefined ? null : v);
  }
  return cache.get(slice);
}

/** Persist + notify. */
export function set(slice, value) {
  ensure();
  cache.set(slice, value);
  write(slice, value);
  notify(slice, value);
  return value;
}

/** fn(draft) mutates a structuredClone or returns a new value; persist + notify; returns new value. */
export function update(slice, fn) {
  const cur = get(slice);
  const draft = cur == null ? cur : structuredClone(cur);
  const ret = fn(draft);
  return set(slice, ret === undefined ? draft : ret);
}

/** slice or '*'; cb(value, slice); → unsubscribe() */
export function subscribe(slice, cb) {
  if (!subs.has(slice)) subs.set(slice, new Set());
  subs.get(slice).add(cb);
  return () => subs.get(slice)?.delete(cb);
}

/** → {app, schema, exportedAt, data:{[slice]:value}} */
export function exportAll() {
  ensure();
  const data = {};
  for (const s of SLICES) {
    if (s === 'meta') continue;
    data[s] = structuredClone(get(s));
  }
  return { app: APP_ID, schema: SCHEMA_VERSION, exportedAt: nowISO(), data };
}

/** Validates app + schema ≤ current, migrates, replaces all slices; throws Error (Italian message). */
export function importAll(obj) {
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch { throw new Error('File non valido: non è un JSON leggibile.'); }
  }
  if (!obj || typeof obj !== 'object' || obj.app !== APP_ID) {
    throw new Error('File non valido: non è un backup di Exercize All.');
  }
  const schema = Number(obj.schema);
  if (!Number.isInteger(schema) || schema < 1) throw new Error('File non valido: versione dei dati sconosciuta.');
  if (schema > SCHEMA_VERSION) throw new Error('Questo backup proviene da una versione più recente dell\'app. Aggiorna l\'app e riprova.');
  if (!obj.data || typeof obj.data !== 'object') throw new Error('File non valido: dati mancanti.');
  ensure();
  const data = runMigrations(structuredClone(obj.data), schema);
  const def = defaults();
  for (const s of SLICES) {
    if (s === 'meta') continue;
    set(s, withDefaults(s, data[s], def[s]));
  }
  const meta = { ...get('meta'), schema: SCHEMA_VERSION };
  set('meta', meta);
}

/** Removes every ea:* key, re-inits defaults. */
export function resetAll() {
  const keys = [];
  for (let i = 0; i < backend.length; i++) {
    const k = backend.key(i);
    if (k && k.startsWith(PREFIX)) keys.push(k);
  }
  for (const k of keys) backend.removeItem(k);
  cache.clear();
  ready = false;
  init();
  for (const s of SLICES) notify(s, cache.get(s));
}

/** → 'k' + Date.now().toString(36) + random4 */
export function uid() {
  return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, '0');
}
