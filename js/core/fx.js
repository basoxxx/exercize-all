// fx.js (P1): beeps (WebAudio), voice (speechSynthesis), vibration, wake lock, notifications.
// Every call reads store.get('settings'). Safe to import without a DOM.
import * as store from './store.js';

function settings() {
  try { return store.get('settings') || {}; } catch { return {}; }
}

// ---------- audio ----------
let ctx = null;

function audioCtx() {
  if (ctx) return ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  try { ctx = new AC(); } catch { ctx = null; }
  return ctx;
}

/** Call inside a user gesture: create/resume AudioContext, play a silent buffer, prime speechSynthesis. */
export function unlock() {
  const ac = audioCtx();
  if (ac) {
    try {
      if (ac.state !== 'running') ac.resume().catch(() => {}); // iOS may report 'interrupted'
      const buf = ac.createBuffer(1, 1, 22050);
      const src = ac.createBufferSource();
      src.buffer = buf; src.connect(ac.destination); src.start(0);
    } catch { /* ignore */ }
  }
  const ss = globalThis.speechSynthesis;
  if (!primedSpeech && ss && globalThis.SpeechSynthesisUtterance) {
    // iOS only allows the first speak() inside a user gesture: prime with a silent utterance.
    primedSpeech = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.lang = 'it-IT';
      ss.speak(u);
    } catch { /* ignore */ }
  }
  pickVoice();
}
let primedSpeech = false;

// iOS Safari only unlocks audio on touchend/click (not pointerdown/touchstart): self-register global unlockers.
if (typeof document !== 'undefined') {
  const evs = ['touchend', 'click', 'pointerup'];
  const onGesture = () => {
    unlock();
    if (ctx && ctx.state === 'running' && primedSpeech) evs.forEach((e) => document.removeEventListener(e, onGesture, true));
  };
  evs.forEach((e) => document.addEventListener(e, onGesture, true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  });
}

function tone(ac, { freq, start, dur, type = 'square', gain = 0.18 }) {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.005);               // 5 ms attack
  g.gain.setValueAtTime(gain, start + Math.max(0.006, dur * 0.4));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);          // exponential release
  osc.connect(g); g.connect(ac.destination);
  osc.start(start); osc.stop(start + dur + 0.02);
}

const BEEPS = {
  tick: [{ freq: 880, at: 0, dur: 0.09 }],
  go: [{ freq: 1320, at: 0, dur: 0.35 }],
  rest: [{ freq: 520, at: 0, dur: 0.3 }],
  half: [{ freq: 700, at: 0, dur: 0.12 }, { freq: 700, at: 0.18, dur: 0.12 }],
  done: [{ freq: 523.25, at: 0, dur: 0.16 }, { freq: 659.25, at: 0.16, dur: 0.16 }, { freq: 783.99, at: 0.32, dur: 0.38 }],
  soft: [{ freq: 440, at: 0, dur: 0.15, type: 'sine', gain: 0.07 }],
};

/** 'tick' | 'go' | 'rest' | 'half' | 'done' | 'soft' */
export function beep(kind) {
  if (settings().sound === false) return;
  const spec = BEEPS[kind];
  const ac = audioCtx();
  if (!spec || !ac) return;
  try {
    if (ac.state !== 'running') ac.resume().catch(() => {});
    const t0 = ac.currentTime + 0.01;
    for (const n of spec) {
      tone(ac, { freq: n.freq, start: t0 + n.at, dur: n.dur, type: n.type || (kind === 'done' ? 'triangle' : 'square'), gain: n.gain ?? (kind === 'done' ? 0.22 : 0.16) });
    }
  } catch { /* ignore */ }
}

// ---------- voice ----------
let voice = null;
let voiceListener = false;

function pickVoice() {
  const ss = globalThis.speechSynthesis;
  if (!ss) return null;
  if (!voiceListener && typeof ss.addEventListener === 'function') {
    voiceListener = true;
    ss.addEventListener('voiceschanged', () => { voice = null; pickVoice(); });
  }
  if (voice) return voice;
  const voices = (ss.getVoices?.() || []).filter((v) => /^it(-|_|$)/i.test(v.lang));
  if (!voices.length) return null;
  const score = (v) => {
    let s = 0;
    if (/it[-_]IT/i.test(v.lang)) s += 10;
    if (/premium|enhanced|natural|neural/i.test(v.name)) s += 6;
    if (/alice|federica|luca|paola|elsa|google/i.test(v.name)) s += 3;
    if (v.localService) s += 1;
    return s;
  };
  voice = voices.sort((a, b) => score(b) - score(a))[0];
  return voice;
}

/** lang 'it-IT'; no-op if settings.voice === false */
export function speak(text, { interrupt = true, rate = 1.0 } = {}) {
  const ss = globalThis.speechSynthesis;
  if (!text || !ss || !globalThis.SpeechSynthesisUtterance) return;
  if (settings().voice === false) return;
  try {
    if (interrupt) ss.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'it-IT';
    u.rate = rate;
    const v = pickVoice();
    if (v) u.voice = v;
    ss.speak(u);
  } catch { /* ignore */ }
}

export function stopSpeaking() {
  try { globalThis.speechSynthesis?.cancel(); } catch { /* ignore */ }
}

// ---------- vibration ----------
/** No-op if unsupported (iOS) or settings.vibration === false. */
export function vibrate(pattern) {
  if (settings().vibration === false) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch { /* ignore */ }
}

// ---------- wake lock ----------
let sentinel = null;
let wanted = false;
let visListener = false;

async function requestLock() {
  if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) return;
  if (sentinel && !sentinel.released) return;
  try {
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener?.('release', () => { sentinel = null; });
  } catch { sentinel = null; }
}

/** Re-acquires on visibilitychange; no-op if unsupported or settings.keepAwake === false. */
export const wakeLock = {
  async acquire() {
    if (settings().keepAwake === false) return;
    wanted = true;
    if (!visListener && typeof document !== 'undefined') {
      visListener = true;
      document.addEventListener('visibilitychange', () => {
        if (wanted && document.visibilityState === 'visible') requestLock();
      });
    }
    await requestLock();
  },
  async release() {
    wanted = false;
    const s = sentinel;
    sentinel = null;
    try { await s?.release(); } catch { /* ignore */ }
  },
};

// ---------- notifications ----------
/** Notification via SW registration.showNotification if permission granted; → boolean */
export async function notify(title, body) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    const opts = { body, icon: './assets/icons/icon-192.png', badge: './assets/icons/icon-192.png', lang: 'it' };
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.showNotification) { await reg.showNotification(title, opts); return true; }
    new Notification(title, opts);
    return true;
  } catch {
    return false;
  }
}

/** → 'granted'|'denied'|'default'|'unsupported' */
export async function requestNotifyPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    const r = await Notification.requestPermission();
    return r || Notification.permission;
  } catch {
    return 'unsupported';
  }
}
