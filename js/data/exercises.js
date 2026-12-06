// exercises.js (P2): exercise catalog (content). PHASE 0 STUB — labels are final, EXERCISES is empty.

export const CATEGORIES = { core:'Core e addome', push:'Spinta (petto, spalle, tricipiti)', pull:'Trazione (schiena, bicipiti)', legs:'Gambe e glutei', cardio:'Cardio e HIIT', mobility:'Mobilità e stretching', kegel:'Pavimento pelvico' };
export const MUSCLES = { abs:'Retto addominale', obliques:'Obliqui', transverse:'Trasverso', lowerback:'Lombari', chest:'Pettorali', shoulders:'Spalle', triceps:'Tricipiti', biceps:'Bicipiti', lats:'Dorsali', upperback:'Trapezio e romboidi', forearms:'Avambracci', glutes:'Glutei', quads:'Quadricipiti', hamstrings:'Femorali', calves:'Polpacci', hipflexors:'Flessori dell\'anca', adductors:'Adduttori', pelvic:'Pavimento pelvico', cardio:'Sistema cardiovascolare', spine:'Colonna vertebrale' };
export const EQUIPMENT = { chair:'Sedia', wall:'Muro', towel:'Asciugamano', door:'Porta', table:'Tavolo robusto', backpack:'Zaino con peso', bar:'Sbarra per trazioni' };
export const LEVEL_LABEL = {1:'Principiante', 2:'Intermedio', 3:'Avanzato'};

/** @typedef Exercise
 * { id, name, cat, primary:string[], secondary:string[], level:1|2|3, equipment:string[],
 *   unit:'reps'|'sec', range:[min,max], step:number, perSide:boolean,
 *   next:string|null, prev:string|null, met:number, repSec:number, anim:string,
 *   desc:string, steps:string[], cues:string[], mistakes:string[], breathing:string, safety?:string, yt:string } */

/** @type {Exercise[]} */
export const EXERCISES = [];

// prev is derived from next at module load
for (const ex of EXERCISES) ex.prev = ex.prev ?? null;
for (const ex of EXERCISES) if (ex.next) { const n = EXERCISES.find((e) => e.id === ex.next); if (n) n.prev = ex.id; }

/** @type {Record<string, Exercise>} */
export const EX = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export function byCategory(cat) { return EXERCISES.filter((e) => e.cat === cat); }
export function ytUrl(ex) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ex?.yt || ex?.name || ''); }
/** every ex.equipment item is true in profile.equipment */
export function isAvailable(ex, equipment) { return !!ex && (ex.equipment || []).every((k) => !!(equipment && equipment[k])); }
