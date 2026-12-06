// clock.js (P1): single timing engine for player, run, kegel, timers.
// Time derives from performance.now() deltas (× globalThis.__EA_TIME_SCALE ?? 1), never from tick counts.
import * as fx from './fx.js';

const now = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());
const scale = () => {
  const s = Number(globalThis.__EA_TIME_SCALE ?? 1);
  return Number.isFinite(s) && s > 0 ? s : 1;
};
const CATCH_UP_REAL_MS = 1500; // a real-time gap larger than this is treated as a catch-up (tab hidden / throttled)

/** Phase: { id?, type, label, duration:number|null, say?, beepStart?:'go'|'rest'|'soft'|null,
 *          countdownBeeps?:boolean (default duration≥5), halfBeep?:boolean, data?:any }
 *  beepStart: undefined → default by type; null → no start beep. */
export function createPhaseTimer({ phases = [], onTick, onPhase, onDone, tickMs = 100 } = {}) {
  const list = Array.isArray(phases) ? phases : [];
  let index = 0;
  let elapsedPhase = 0;   // sec (scaled)
  let elapsedTotal = 0;   // sec, running time only
  let extra = 0;          // addTime() on the current phase
  let running = false;
  let done = false;
  let started = false;
  let destroyed = false;
  let last = 0;
  let interval = null;

  const effDur = () => {
    const p = list[index];
    return p && p.duration != null ? Math.max(0, p.duration + extra) : null;
  };

  const getState = () => {
    const d = effDur();
    return {
      index,
      phase: list[index] || null,
      remaining: d == null ? null : Math.max(0, d - elapsedPhase),
      elapsedPhase,
      elapsedTotal,
      running,
      done,
      count: list.length,
    };
  };

  function startCues(p) {
    if (!p) return;
    if (p.beepStart !== null) {
      const t = p.type;
      fx.beep(p.beepStart ?? (t === 'rest' || t === 'relax' || t === 'walk' ? 'rest' : 'go'));
    }
    if (p.say) fx.speak(p.say);
  }

  function enter(i, { cues = true, fire = true } = {}) {
    index = i;
    elapsedPhase = 0;
    extra = 0;
    const p = list[index];
    if (cues && running) startCues(p);
    if (fire) safe(onPhase, p, index, getState());
  }

  function finish() {
    if (done) return;
    done = true;
    running = false;
    stopInterval();
    fx.beep('done');
    safe(onDone, getState());
  }

  function safe(fn, ...args) {
    if (!fn || destroyed) return;
    try { fn(...args); } catch (e) { console.warn('[clock] callback error', e); }
  }

  /** Advance by dt seconds (scaled). catchUp: suppress intermediate cues; only the last entered phase fires onPhase. */
  function advance(dt, catchUp) {
    let entered = false;
    while (dt > 0 && !done) {
      const p = list[index];
      const d = effDur();
      if (d == null) { elapsedPhase += dt; elapsedTotal += dt; dt = 0; break; }
      const remBefore = d - elapsedPhase;
      const step = Math.min(dt, Math.max(0, remBefore));
      const before = elapsedPhase;
      elapsedPhase += step; elapsedTotal += step; dt -= step;
      const remAfter = d - elapsedPhase;
      if (!catchUp) {
        const cd = p.countdownBeeps ?? (p.duration >= 5);
        if (cd) for (const k of [3, 2, 1]) if (remBefore > k && remAfter <= k && d > k) fx.beep('tick');
        if (p.halfBeep && before < d / 2 && elapsedPhase >= d / 2) fx.beep('half');
      }
      if (remAfter <= 1e-9) {
        if (index + 1 >= list.length) { finish(); break; }
        if (catchUp) { enter(index + 1, { cues: false, fire: false }); entered = true; }
        else enter(index + 1);
      }
    }
    if (entered && !done) {
      if (running) startCues(list[index]);
      safe(onPhase, list[index], index, getState());
    }
  }

  function tick(forceCatchUp = false) {
    if (!running || done || destroyed) return;
    const t = now();
    const realDt = t - last;
    last = t;
    advance((realDt / 1000) * scale(), forceCatchUp || realDt > CATCH_UP_REAL_MS);
    if (!done) safe(onTick, getState());
  }

  function startInterval() {
    stopInterval();
    interval = setInterval(() => tick(false), Math.max(16, tickMs));
  }
  function stopInterval() {
    if (interval) clearInterval(interval);
    interval = null;
  }

  const onVis = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') tick(true);
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

  const api = {
    start() {
      if (destroyed || done) return;
      if (started) { api.resume(); return; }
      started = true;
      if (!list.length) { finish(); return; }
      running = true;
      last = now();
      enter(0);
      startInterval();
      safe(onTick, getState());
    },
    pause() {
      if (!running) return;
      tick(false);
      running = false;
      stopInterval();
      safe(onTick, getState());
    },
    resume() {
      if (running || done || destroyed) return;
      if (!started) { api.start(); return; }
      running = true;
      last = now();
      startInterval();
      safe(onTick, getState());
    },
    toggle() { if (running) api.pause(); else api.resume(); },
    next() {
      if (done || destroyed) return;
      if (index + 1 >= list.length) { finish(); return; }
      enter(index + 1);
      safe(onTick, getState());
    },
    prev() {
      if (done || destroyed || !list.length) return;
      if (elapsedPhase > 3 || index === 0) enter(index);
      else enter(index - 1);
      safe(onTick, getState());
    },
    goTo(i) {
      if (destroyed || !list.length) return;
      const target = Math.max(0, Math.min(list.length - 1, i | 0));
      if (done) { done = false; }
      enter(target);
      safe(onTick, getState());
    },
    addTime(sec) {
      const p = list[index];
      if (!p || p.duration == null || done) return;
      const d = effDur();
      const rem = d - elapsedPhase;
      const add = Math.max(-rem, Number(sec) || 0);
      extra += add;
      safe(onTick, getState());
    },
    destroy() {
      destroyed = true;
      running = false;
      stopInterval();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    },
    get state() { return getState(); },
  };
  return api;
}

/** → { start(), pause(), reset(), lap(), get state(): {elapsedMs, running, laps:number[]} }
 *  laps are cumulative elapsedMs values at each lap() (views compute deltas). */
export function createStopwatch({ onTick, tickMs = 50 } = {}) {
  let elapsedMs = 0;
  let running = false;
  let last = 0;
  let laps = [];
  let interval = null;

  const getState = () => ({ elapsedMs, running, laps: [...laps] });
  const emit = () => { try { onTick?.(getState()); } catch (e) { console.warn('[clock] stopwatch callback error', e); } };
  const sync = () => {
    if (!running) return;
    const t = now();
    elapsedMs += (t - last) * scale();
    last = t;
  };

  return {
    start() {
      if (running) return;
      running = true;
      last = now();
      interval = setInterval(() => { sync(); emit(); }, Math.max(16, tickMs));
      emit();
    },
    pause() {
      if (!running) return;
      sync();
      running = false;
      clearInterval(interval); interval = null;
      emit();
    },
    reset() {
      running = false;
      clearInterval(interval); interval = null;
      elapsedMs = 0; laps = [];
      emit();
    },
    lap() {
      sync();
      laps.push(elapsedMs);
      emit();
      return elapsedMs;
    },
    destroy() {
      running = false;
      clearInterval(interval); interval = null;
    },
    get state() { sync(); return getState(); },
  };
}
