// kegel.js (P4): kegel exercises, levels, phase builder. PHASE 0 STUB — frozen signatures, trivial bodies.

const emptyText = () => ({ intro: '', findMuscles: '', cues: { contract: 'Contrai', relax: 'Rilassa' }, tips: [] });
export const KEGEL_TEXT = { m: emptyText(), f: emptyText() };
/** @type {string[]} */
export const KEGEL_SAFETY = [];
/** Record<1..6, {name, blocks: Block[]}> */
export const KEGEL_LEVELS = {
  1: { name: 'Scoperta', blocks: [] },
  2: { name: 'Base', blocks: [] },
  3: { name: 'Controllo', blocks: [] },
  4: { name: 'Resistenza', blocks: [] },
  5: { name: 'Forza', blocks: [] },
  6: { name: 'Mantenimento', blocks: [] },
};
export const KEGEL_ROUTINES = [
  { id: 'daily', name: 'Sessione del giorno' },
  { id: 'quick', name: 'Express 2 minuti' },
  { id: 'relax', name: 'Rilassamento (Kegel inverso)' },
  { id: 'elevator', name: 'Ascensore' },
  { id: 'bridge', name: 'Ponte con Kegel' },
];
/** → clock Phases */
export function buildKegelPhases(routineId, level, sex) { return []; }
export function contractionsCount(phases) { return (phases || []).filter((p) => p.type === 'contract').length; }
/** sessionsAtLevel ≥ 10 && distinct daysAtLevel ≥ 7 && level < 6 */
export function levelUpReady(kegelState) {
  const k = kegelState || {};
  return (k.sessionsAtLevel || 0) >= 10 && new Set(k.daysAtLevel || []).size >= 7 && (k.level || 1) < 6;
}
