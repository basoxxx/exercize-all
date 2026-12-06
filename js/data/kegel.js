// kegel.js (P4): pelvic-floor exercises, levels, phase builder. Importable in Node (no DOM).

export const KEGEL_TEXT = {
  m: {
    title: 'Programma uomo',
    intro: 'Il pavimento pelvico è un “amaca” di muscoli che sostiene vescica e intestino e partecipa al controllo dell’urina, dei gas e alla funzione sessuale. Allenarlo con regolarità migliora continenza, controllo e tono; dopo un intervento alla prostata può aiutare il recupero, ma solo su indicazione del medico.',
    benefits: [
      'Maggiore continenza e controllo della vescica (anche dopo sforzi e colpi di tosse)',
      'Miglior controllo e sostegno nella funzione sessuale',
      'Supporto al recupero dopo prostatectomia, su indicazione del medico',
      'Postura e stabilità del core più solide',
    ],
    findMuscles: 'Siediti o sdraiati comodamente. Contrai come per trattenere l’urina e i gas insieme: senti sollevarsi la base del pene e il perineo (la zona tra testicoli e ano) che si “tira” verso l’interno e verso l’alto. Per individuare i muscoli puoi provare a interrompere il getto dell’urina una sola volta: serve solo per capire quali sono, poi non ripeterlo durante la minzione. Addome, glutei e cosce devono restare morbidi, il respiro libero.',
    cues: {
      contract: 'Contrai: come per trattenere urina e gas, solleva la base del pene',
      relax: 'Rilassa del tutto: lascia andare, senti la zona morbida e pesante',
      hold: 'Mantieni la contrazione, respira normalmente',
      inhale: 'Inspira e lascia gonfiare la pancia: il pavimento pelvico si distende',
      release: 'Espira lentamente e lascia scendere tutto, come per iniziare a urinare',
    },
    tips: [
      'La qualità conta più della forza: contrazioni dolci e precise.',
      'Respira sempre: non trattenere il fiato.',
      'Il rilassamento è importante quanto la contrazione.',
      'Allenati sdraiato all’inizio, poi seduto e in piedi.',
      'Pratica con costanza: i primi risultati arrivano dopo 4-8 settimane.',
    ],
  },
  f: {
    title: 'Programma donna',
    intro: 'Il pavimento pelvico sostiene vescica, utero e intestino. Allenarlo aiuta a prevenire e ridurre le perdite di urina da sforzo, a recuperare dopo il parto e a sostenere gli organi pelvici nei lievi prolassi.',
    benefits: [
      'Riduzione dell’incontinenza da sforzo (tosse, starnuti, corsa, salti)',
      'Recupero dopo il parto, quando il medico o l’ostetrica lo consentono',
      'Supporto nei prolassi lievi degli organi pelvici',
      'Più tono e sensibilità, anche nella vita intima',
    ],
    findMuscles: 'Sdraiata con le ginocchia piegate, stringi e solleva verso l’alto, come per trattenere pipì e gas insieme: senti la vagina e l’ano che si chiudono e si sollevano. Per riconoscere i muscoli puoi provare a interrompere il getto dell’urina una sola volta, senza ripeterlo durante la minzione. Addome, glutei e cosce restano morbidi e il respiro continua libero.',
    cues: {
      contract: 'Contrai: stringi e solleva verso l’alto, come per trattenere pipì e gas',
      relax: 'Rilassa completamente: lascia andare e senti la zona morbida',
      hold: 'Mantieni la contrazione, respira normalmente',
      inhale: 'Inspira e lascia gonfiare la pancia: il pavimento pelvico si distende',
      release: 'Espira lentamente e lascia scendere tutto, senza spingere',
    },
    tips: [
      'Tecnica Knack: contrai il pavimento pelvico un attimo prima di tossire, starnutire o sollevare un peso.',
      'Gravidanza e post-parto: chiedi sempre a ostetrica o fisioterapista del pavimento pelvico quando e come iniziare.',
      'Respira sempre e non spingere verso il basso durante la contrazione.',
      'Il rilassamento conta quanto la contrazione: non saltarlo.',
      'I risultati arrivano di solito dopo 6-12 settimane di pratica costante.',
    ],
  },
};

/** @type {string[]} */
export const KEGEL_SAFETY = [
  'Non fare gli esercizi mentre urini: interrompere il getto serve solo una volta per individuare i muscoli.',
  'Non trattenere il respiro e non contrarre glutei, addome o cosce.',
  'Rilassa completamente tra una contrazione e l’altra: il rilassamento conta quanto la contrazione.',
  'Non esagerare: massimo 3 sessioni al giorno.',
  'Fermati in caso di dolore e, se persiste, consulta il medico o un fisioterapista del pavimento pelvico.',
  'In caso di dolore pelvico, difficoltà a urinare o tensione cronica, privilegia il Kegel inverso (rilassamento) e consulta il medico o un fisioterapista del pavimento pelvico.',
  'Dopo un intervento alla prostata o altri interventi chirurgici, e dopo il parto, chiedi al medico prima di iniziare. In gravidanza e nel post-parto confrontati con ostetrica o fisioterapista del pavimento pelvico.',
  'L’app non sostituisce un parere medico.',
];

/** Record<1..6, {name, blocks: Block[]}> */
const REV5 = { ex: 'kegel-reverse', inhale: 4, release: 6, reps: 5 };
export const KEGEL_LEVELS = {
  1: { name: 'Scoperta', blocks: [
    { ex: 'kegel-long', contract: 3, relax: 6, reps: 8 },
    { ex: 'kegel-quick', reps: 8, series: 2, seriesRest: 10 },
    REV5] },
  2: { name: 'Base', blocks: [
    { ex: 'kegel-long', contract: 5, relax: 5, reps: 10 },
    { ex: 'kegel-quick', reps: 10, series: 2, seriesRest: 10 },
    REV5] },
  3: { name: 'Controllo', blocks: [
    { ex: 'kegel-long', contract: 6, relax: 6, reps: 10 },
    { ex: 'kegel-quick', reps: 10, series: 3, seriesRest: 10 },
    { ex: 'kegel-elevator', reps: 3, stepSec: 2, holdTop: 3, relax: 6 },
    REV5] },
  4: { name: 'Resistenza', blocks: [
    { ex: 'kegel-long', contract: 8, relax: 8, reps: 10 },
    { ex: 'kegel-quick', reps: 15, series: 3, seriesRest: 10 },
    { ex: 'kegel-elevator', reps: 5, stepSec: 2, holdTop: 3, relax: 6 },
    REV5] },
  5: { name: 'Forza', blocks: [
    { ex: 'kegel-long', contract: 10, relax: 10, reps: 10 },
    { ex: 'kegel-quick', reps: 20, series: 3, seriesRest: 10 },
    { ex: 'kegel-elevator', reps: 5, stepSec: 2, holdTop: 3, relax: 6 },
    { ex: 'kegel-bridge', contract: 5, relax: 5, reps: 10 },
    REV5] },
  6: { name: 'Mantenimento', blocks: [
    { ex: 'kegel-long', contract: 10, relax: 10, reps: 12 },
    { ex: 'kegel-quick', reps: 20, series: 3, seriesRest: 10 },
    { ex: 'kegel-elevator', reps: 5, stepSec: 2, holdTop: 3, relax: 6 },
    { ex: 'kegel-bridge', contract: 5, relax: 5, reps: 12 },
    REV5] },
};

export const KEGEL_ROUTINES = [
  { id: 'daily', name: 'Sessione del giorno' },
  { id: 'quick', name: 'Express 2 minuti' },
  { id: 'relax', name: 'Rilassamento (Kegel inverso)' },
  { id: 'elevator', name: 'Ascensore' },
  { id: 'bridge', name: 'Ponte con Kegel' },
];

export const KEGEL_BLOCK_NAMES = {
  'kegel-long': 'Tenute lunghe',
  'kegel-quick': 'Contrazioni rapide',
  'kegel-elevator': 'Ascensore',
  'kegel-bridge': 'Ponte con Kegel',
  'kegel-reverse': 'Kegel inverso',
};

const NUM = ['zero', 'una', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici'];
const say = (n) => (n >= 0 && n < NUM.length ? NUM[n] : String(n));

function blockIntro(b) {
  switch (b.ex) {
    case 'kegel-long': return `Tenute lunghe. Contrai per ${b.contract} secondi, poi rilassa per ${b.relax} secondi. ${b.reps} ripetizioni.`;
    case 'kegel-quick': return `Contrazioni rapide. Contrai e rilassa a ritmo veloce, ${b.reps} colpi per ${b.series === 1 ? 'una serie' : b.series + ' serie'}.`;
    case 'kegel-elevator': return 'Ascensore. Sali di tre piani contraendo sempre di più, mantieni, poi scendi piano piano.';
    case 'kegel-bridge': return 'Ponte con Kegel. Sdraiati con le ginocchia piegate. Solleva il bacino e contrai.';
    case 'kegel-reverse': return 'Kegel inverso. Inspira e lascia gonfiare la pancia, poi rilascia tutto con calma.';
    default: return '';
  }
}

/** Phases of one block. ctx: {block, blocks}. */
function blockPhases(b, ctx) {
  const out = [];
  const mk = (type, label, duration, o = {}) => out.push({
    type, label, duration,
    say: o.say, beepStart: o.beepStart === undefined ? 'soft' : o.beepStart, countdownBeeps: false,
    data: { ex: b.ex, intensity: o.intensity, rep: o.rep, reps: o.reps ?? b.reps, block: ctx.block, blocks: ctx.blocks,
      blockName: KEGEL_BLOCK_NAMES[b.ex], vib: o.vib, countAs: o.countAs, floor: o.floor, series: o.series, seriesCount: o.seriesCount },
  });
  const C = { vib: [60] };
  const Rl = { vib: [30, 40, 30] };
  switch (b.ex) {
    case 'kegel-long':
    case 'kegel-bridge':
      for (let r = 1; r <= b.reps; r++) {
        const bridge = b.ex === 'kegel-bridge';
        mk('contract', 'Contrai', b.contract, { intensity: 1, rep: r, say: bridge && r === 1 ? 'Solleva il bacino e contrai' : 'Contrai', ...C });
        mk('relax', 'Rilassa', b.relax, { intensity: 0.55, rep: r, say: bridge && r === 1 ? 'Rilassa, abbassa il bacino' : 'Rilassa', ...Rl });
      }
      break;
    case 'kegel-quick':
      for (let s = 1; s <= b.series; s++) {
        for (let r = 1; r <= b.reps; r++) {
          mk('contract', 'Contrai', 1, { intensity: 1, rep: r, series: s, seriesCount: b.series, say: r === 1 ? (b.series > 1 ? `Serie ${say(s)}. Via!` : 'Via!') : undefined, ...C });
          mk('relax', 'Rilassa', 1, { intensity: 0.55, rep: r, series: s, seriesCount: b.series, ...Rl });
        }
        if (s < b.series) mk('rest', 'Pausa', b.seriesRest ?? 10, { intensity: 0.55, rep: b.reps, series: s, seriesCount: b.series, say: 'Pausa. Respira.', beepStart: 'rest' });
      }
      break;
    case 'kegel-elevator': {
      const step = b.stepSec ?? 2;
      const names = ['Primo piano', 'Secondo piano', 'Terzo piano'];
      const lv = [0.7, 0.85, 1];
      for (let r = 1; r <= b.reps; r++) {
        names.forEach((n, i) => mk('contract', n, step, { intensity: lv[i], rep: r, floor: i + 1, countAs: i === 0, say: n, ...C }));
        mk('hold', 'Mantieni', b.holdTop ?? 3, { intensity: 1, rep: r, floor: 3, say: 'Mantieni', beepStart: null });
        [2, 1, 0].forEach((fl, i) => mk('relax', i === 0 ? 'Scendi' : (i === 1 ? 'Scendi' : 'Scendi'), step, {
          intensity: [0.85, 0.7, 0.55][i], rep: r, floor: fl, say: i === 0 ? 'Scendi' : undefined, ...(i === 0 ? Rl : {}), beepStart: i === 0 ? 'soft' : null,
        }));
        mk('relax', 'Rilassa', b.relax ?? 6, { intensity: 0.55, rep: r, floor: 0, say: 'Rilassa del tutto', beepStart: null });
      }
      break;
    }
    case 'kegel-reverse':
      for (let r = 1; r <= b.reps; r++) {
        mk('inhale', 'Inspira', b.inhale ?? 4, { intensity: 0.85, rep: r, say: 'Inspira' });
        mk('release', 'Rilascia', b.release ?? 6, { intensity: 0.45, rep: r, say: 'Rilascia', vib: [30] });
      }
      break;
    default: break;
  }
  return out;
}

/** Blocks for a routine at a given level. */
export function routineBlocks(routineId, level = 1) {
  const lv = KEGEL_LEVELS[Math.max(1, Math.min(6, level | 0 || 1))];
  const find = (ex) => lv.blocks.find((b) => b.ex === ex);
  switch (routineId) {
    case 'quick': {
      const long = find('kegel-long');
      return [
        { ex: 'kegel-long', contract: Math.min(long.contract, 5), relax: Math.min(long.relax, 5), reps: 5 },
        { ex: 'kegel-quick', reps: 10, series: 1, seriesRest: 10 },
        { ex: 'kegel-reverse', inhale: 4, release: 6, reps: 3 },
      ];
    }
    case 'relax': return [{ ex: 'kegel-reverse', inhale: 4, release: 6, reps: 10 }];
    case 'elevator': {
      const e = KEGEL_LEVELS[3].blocks.find((b) => b.ex === 'kegel-elevator');
      return [{ ...e }, { ex: 'kegel-reverse', inhale: 4, release: 6, reps: 3 }];
    }
    case 'bridge': {
      const b5 = KEGEL_LEVELS[5].blocks.find((b) => b.ex === 'kegel-bridge');
      const useLv = find('kegel-bridge') || b5;
      return [{ ...useLv }, { ex: 'kegel-reverse', inhale: 4, release: 6, reps: 3 }];
    }
    case 'daily':
    default: return lv.blocks.map((b) => ({ ...b }));
  }
}

/** → clock Phases: type 'contract'|'hold'|'relax'|'inhale'|'release'|'rest'|'prep' */
export function buildKegelPhases(routineId, level, sex) {
  const blocks = routineBlocks(routineId, level);
  const phases = [];
  blocks.forEach((b, i) => {
    const ctx = { block: i + 1, blocks: blocks.length };
    const intro = blockIntro(b);
    if (i === 0) {
      phases.push({
        type: 'prep', label: 'Preparati', duration: 8, say: `Mettiti comodo e respira. ${intro}`, beepStart: null, countdownBeeps: false,
        data: { ex: b.ex, intensity: 0.55, rep: 0, reps: b.reps, block: 1, blocks: blocks.length, blockName: KEGEL_BLOCK_NAMES[b.ex] },
      });
    } else {
      phases.push({
        type: 'rest', label: 'Pausa', duration: 15, say: `Pausa. Prossimo esercizio. ${intro}`, beepStart: 'rest', countdownBeeps: false,
        data: { ex: b.ex, intensity: 0.55, rep: 0, reps: b.reps, block: i + 1, blocks: blocks.length, blockName: KEGEL_BLOCK_NAMES[b.ex], blockStart: true },
      });
    }
    const bp = blockPhases(b, ctx);
    bp[0].data.blockFirst = true;
    phases.push(...bp);
  });
  phases.forEach((p, i) => { p.id = `k${i}`; p.data.sex = sex || null; });
  return phases;
}

/** Number of contractions (one per rep; elevator floors count once). */
export function contractionsCount(phases) {
  return (phases || []).filter((p) => p.type === 'contract' && p.data?.countAs !== false).length;
}

/** Index of the first phase of each block (for "skip block"). */
export function blockStarts(phases) {
  const out = [];
  let last = -1;
  (phases || []).forEach((p, i) => { if (p.data && p.data.block !== last) { last = p.data.block; out.push(i); } });
  return out;
}

/** sessionsAtLevel ≥ 10 && distinct daysAtLevel ≥ 7 && level < 6 */
export function levelUpReady(kegelState) {
  const k = kegelState || {};
  return (k.sessionsAtLevel || 0) >= 10 && new Set(k.daysAtLevel || []).size >= 7 && (k.level || 1) < 6;
}
