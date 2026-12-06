// programs.js (P3): plan generator, session resolver, schedule. PHASE 0 STUB — labels final, functions trivial.
import * as store from '../core/store.js';

export const GOALS = { lose:'Dimagrire e tonificare', abs:'Addominali piatti', arms:'Braccia e parte superiore', strength:'Full body forza', mobility:'Mobilità e benessere' };
export const LEVELS = { beg:'Principiante', int:'Intermedio', adv:'Avanzato' };
export const DEFAULT_WEEKDAYS = {2:[0,3], 3:[0,2,4], 4:[0,1,3,4], 5:[0,1,2,4,5], 6:[0,1,2,3,4,5]};

/** → Plan (pure, deterministic) */
export function generatePlan({ goal, level, daysPerWeek, weekdays, sessionMinutes, equipment, startDate } = {}) {
  return {
    id: 'plan-' + (startDate || ''), createdAt: new Date().toISOString(), startDate: startDate || null,
    goal, level, daysPerWeek, weekdays: weekdays || DEFAULT_WEEKDAYS[daysPerWeek] || [], sessionMinutes,
    rotation: [], cursor: 0, templates: {},
  };
}
/** store.set('plan'), ensures progress entries exist */
export function savePlan(plan) { store.set('plan', plan); return plan; }
/** → Session|null */
export function getSession(sid) { return null; }
/** → { status:'done'|'planned'|'missed'|'rest'|'none', templateId?, name?, estMin?, logs:WorkoutLog[] } */
export function dayInfo(iso) { return { status: 'none', logs: [] }; }
/** → [{date, templateId, name, estMin}] */
export function upcoming(n = 7) { return []; }
/** → Session|null */
export function todaySession() { return null; }
/** → [{id,name,estMin,focus}] */
export function quickSessions() { return []; }
/** Σ sets×(work+rest) in minutes */
export function estimateMinutes(session) { return 0; }
/** → string (VCALENDAR) */
export function exportICS(plan, reminderTime) {
  return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Exercize All//IT\r\nEND:VCALENDAR\r\n';
}
