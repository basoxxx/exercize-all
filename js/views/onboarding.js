// onboarding.js (P1): full-screen multi-step setup. Writes profile, settings.reminder, kegel.program and the first plan.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';
import * as programs from '../engine/programs.js';

const { h } = ui;

const GOAL_META = {
  lose: { icon: 'flame', tone: 'move', text: 'Circuiti e HIIT per bruciare e tonificare' },
  abs: { icon: 'bolt', tone: 'gold', text: 'Core forte e addome definito' },
  arms: { icon: 'trophy', tone: 'violet', text: 'Petto, spalle, schiena e braccia' },
  strength: { icon: 'star', tone: 'train', text: 'Forza su tutto il corpo, progressiva' },
  mobility: { icon: 'heart', tone: 'calm', text: 'Scioltezza, postura e benessere' },
};
const LEVEL_META = {
  beg: { bars: 1, text: 'Meno di 5 piegamenti, o fermo da tempo' },
  int: { bars: 2, text: '10–20 piegamenti, mi alleno ogni tanto' },
  adv: { bars: 3, text: 'Più di 20 piegamenti, mi alleno regolarmente' },
};
const SEXES = [
  { value: 'm', label: 'Uomo' },
  { value: 'f', label: 'Donna' },
  { value: 'x', label: 'Preferisco non dirlo' },
];
const EQUIP = [
  ['chair', 'Sedia'], ['wall', 'Muro libero'], ['towel', 'Asciugamano'], ['door', 'Porta'],
  ['table', 'Tavolo robusto'], ['backpack', 'Zaino (da riempire di peso)'],
];
const STEPS = ['welcome', 'you', 'body', 'goal', 'level', 'days', 'setup', 'summary'];

const thisYear = () => new Date().getFullYear();

function initialDraft() {
  const p = store.get('profile') || {};
  const s = store.get('settings') || {};
  const plan = store.get('plan');
  const days = plan?.daysPerWeek || 3;
  return {
    name: p.name || '',
    sex: p.onboarded ? p.sex : null,
    age: p.birthYear ? Math.max(14, Math.min(90, thisYear() - p.birthYear)) : 30,
    weightKg: p.weightKg ?? 70,
    heightCm: p.heightCm ?? 170,
    bodySkipped: false,
    goal: p.onboarded ? p.goal : null,
    level: p.onboarded ? p.level : null,
    daysPerWeek: days,
    weekdays: plan?.weekdays?.length === days ? [...plan.weekdays] : [...(programs.DEFAULT_WEEKDAYS[days] || [0, 2, 4])],
    sessionMinutes: plan?.sessionMinutes || 30,
    equipment: { chair: true, wall: true, towel: true, door: true, table: true, backpack: true, bar: false, ...(p.equipment || {}) },
    reminderOn: !!s.reminder?.enabled,
    reminderTime: s.reminder?.time || '18:30',
  };
}

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container) {
  ui.setChrome({ title: '', tabs: false, header: false, back: false });
  const d = initialDraft();
  let step = 0;
  let busy = false;

  const dots = h('div', { class: 'ob-dots', 'aria-hidden': 'true' }, STEPS.map(() => h('i')));
  const backBtn = h('button', { type: 'button', class: 'ob-back', 'aria-label': 'Indietro', html: ui.icon('chevron-left', 26), onClick: () => go(-1) });
  const skipBtn = h('button', { type: 'button', class: 'ob-skip', onClick: () => { d.bodySkipped = true; go(1); } }, 'Salta');
  const body = h('div', { class: 'ob-body' });
  const footer = h('div', { class: 'ob-footer' });
  const root = h('div', { class: 'ob' },
    h('div', { class: 'ob-top' }, backBtn, dots, skipBtn),
    body, footer);
  container.append(root);

  const cta = (label, onClick, { disabled = false, icon } = {}) => {
    const b = ui.button(label, { onClick, disabled, icon });
    b.classList.add('ob-cta');
    return b;
  };
  const head = (cap, title, sub) => h('div', { class: 'ob-head' },
    cap ? h('div', { class: 'ob-cap' }, cap) : null,
    h('h1', { class: 'ob-title' }, title),
    sub ? h('p', { class: 'ob-sub' }, sub) : null);

  function go(delta) {
    const next = Math.max(0, Math.min(STEPS.length - 1, step + delta));
    if (next === step) return;
    step = next;
    paint(delta < 0);
  }

  function paint(back = false) {
    const name = STEPS[step];
    root.dataset.step = name;
    [...dots.children].forEach((dot, i) => { dot.className = i < step ? 'done' : i === step ? 'on' : ''; });
    dots.style.visibility = step === 0 ? 'hidden' : '';
    backBtn.classList.toggle('hidden', step === 0);
    skipBtn.classList.toggle('hidden', name !== 'body');
    ui.clear(body);
    ui.clear(footer);
    const inner = h('div', { class: ['ob-step', back ? 'ob-in-back' : 'ob-in'] });
    body.append(inner);
    STEP_RENDER[name](inner);
    container.scrollTop = 0;
  }

  // ---------------- steps ----------------
  const STEP_RENDER = {
    welcome(el) {
      const art = h('div', { class: 'ob-hero-art' },
        h('div', { class: 'ob-orb ob-orb-1' }), h('div', { class: 'ob-orb ob-orb-2' }),
        ui.rings({ size: 232, stroke: 22, values: [0.82, 0.64, 0.92], center: `<div class="ob-hero-mark">${ui.icon('bolt', 44)}</div>` }));
      el.append(
        art,
        h('div', { class: 'ob-hero-text' },
          h('div', { class: 'ob-cap' }, 'Exercize All'),
          h('h1', { class: 'ob-hero-title' }, 'Torna in forma,', h('br'), h('span', { class: 'grad-text' }, 'un allenamento alla volta.')),
          h('p', { class: 'ob-sub' }, 'Allenamenti a corpo libero guidati, corsa, Kegel e timer. Un piano che cresce con te, tutto offline.')));
      footer.append(cta('Iniziamo', () => go(1), { icon: 'chevron-right' }));
    },

    you(el) {
      const next = cta('Continua', () => go(1), { disabled: !d.sex });
      const nameField = ui.field({ label: 'Come ti chiami?', value: d.name, placeholder: 'Il tuo nome', name: 'name', onInput: (v) => { d.name = v.slice(0, 30); } });
      const input = nameField.querySelector('input');
      input.setAttribute('autocomplete', 'given-name');
      input.setAttribute('maxlength', '30');
      input.setAttribute('enterkeyhint', 'next');
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
      const sexes = h('div', { class: 'opt-list' }, SEXES.map((s) => optionCard({
        title: s.label, selected: d.sex === s.value, compact: true,
        onClick: (card) => { d.sex = s.value; select(card); next.disabled = false; },
      })));
      el.append(
        head('Su di te', 'Piacere di conoscerti', 'Useremo questi dati solo sul tuo telefono per personalizzare gli allenamenti.'),
        nameField,
        h('div', { class: 'ob-label' }, 'Sesso'),
        sexes,
        h('p', { class: 'ob-note' }, 'Serve per il programma Kegel e la stima delle calorie.'));
      footer.append(next);
    },

    body(el) {
      d.bodySkipped = false;
      const row = (label, st) => h('div', { class: 'ob-metric' }, h('div', { class: 'ob-label' }, label), st);
      el.append(
        head('Il tuo corpo', 'Qualche misura', 'Facoltativo: serve per calorie e progressi. Puoi cambiarle quando vuoi.'),
        row('Età', ui.stepper({ value: d.age, min: 14, max: 90, format: (v) => `${v} anni`, onChange: (v) => { d.age = v; } })),
        row('Peso', ui.stepper({ value: d.weightKg, min: 35, max: 200, step: 1, format: (v) => `${v} kg`, onChange: (v) => { d.weightKg = v; } })),
        row('Altezza', ui.stepper({ value: d.heightCm, min: 120, max: 220, format: (v) => `${v} cm`, onChange: (v) => { d.heightCm = v; } })));
      footer.append(cta('Continua', () => go(1)));
    },

    goal(el) {
      const next = cta('Continua', () => go(1), { disabled: !d.goal });
      el.append(
        head('Obiettivo', 'Cosa vuoi ottenere?', 'Costruiremo le sessioni attorno a questo obiettivo.'),
        h('div', { class: 'opt-list' }, Object.entries(programs.GOALS).map(([id, label]) => {
          const m = GOAL_META[id] || { icon: 'star', tone: 'train', text: '' };
          return optionCard({
            title: label, text: m.text, iconName: m.icon, tone: m.tone, selected: d.goal === id,
            onClick: (card) => { d.goal = id; select(card); next.disabled = false; autoAdvance(); },
          });
        })));
      footer.append(next);
    },

    level(el) {
      const next = cta('Continua', () => go(1), { disabled: !d.level });
      el.append(
        head('Livello', 'Come sei messo?', 'Sii sincero: l\'app adatta il carico dopo ogni allenamento.'),
        h('div', { class: 'opt-list' }, Object.entries(programs.LEVELS).map(([id, label]) => {
          const m = LEVEL_META[id] || { bars: 1, text: '' };
          return optionCard({
            title: label, text: m.text, art: levelBars(m.bars), selected: d.level === id,
            onClick: (card) => { d.level = id; select(card); next.disabled = false; autoAdvance(); },
          });
        })));
      footer.append(next);
    },

    days(el) {
      const next = cta('Continua', () => go(1));
      const counter = h('span', { class: 'ob-counter t-num' });
      const chipsHost = h('div');
      const refresh = () => {
        const ok = d.weekdays.length === d.daysPerWeek;
        counter.textContent = `${d.weekdays.length}/${d.daysPerWeek}`;
        counter.classList.toggle('ok', ok);
        next.disabled = !ok;
      };
      const paintChips = () => {
        ui.clear(chipsHost);
        const c = ui.chips(ui.WEEKDAYS_SHORT.map((l, i) => ({ value: i, label: l })), d.weekdays, (v) => {
          d.weekdays = [...v].sort((a, b) => a - b);
          refresh();
        }, { multi: true });
        c.classList.add('wd-chips');
        chipsHost.append(c);
        refresh();
      };
      el.append(
        head('Disponibilità', 'Quando ti alleni?', 'Scegli quanti giorni a settimana e quali.'),
        h('div', { class: 'ob-label' }, 'Giorni a settimana'),
        ui.stepper({
          value: d.daysPerWeek, min: 2, max: 6, format: (v) => `${v} giorni`,
          onChange: (v) => { d.daysPerWeek = v; d.weekdays = [...(programs.DEFAULT_WEEKDAYS[v] || [])]; paintChips(); },
        }),
        h('div', { class: 'ob-label row' }, h('span', { class: 'grow' }, 'Quali giorni'), counter),
        chipsHost,
        h('div', { class: 'ob-label' }, 'Durata di ogni sessione'),
        ui.segmented([20, 30, 45].map((m) => ({ value: m, label: `${m} min` })), d.sessionMinutes, (v) => { d.sessionMinutes = v; }));
      paintChips();
      footer.append(next);
    },

    setup(el) {
      const NOTE = 'Su iPhone le notifiche arrivano solo con l\'app installata nella Home. Puoi anche aggiungere gli allenamenti al Calendario dal Piano.';
      const note = h('p', { class: 'ob-note', 'aria-live': 'polite' }, NOTE);
      const timeField = ui.field({ label: 'Orario', type: 'time', value: d.reminderTime, onInput: (v) => { if (v) d.reminderTime = v; } });
      timeField.hidden = !d.reminderOn;
      const reminder = ui.toggle({
        label: 'Promemoria allenamento', value: d.reminderOn,
        onChange: async (on) => {
          d.reminderOn = on;
          timeField.hidden = !on;
          if (on) {
            const perm = await fx.requestNotifyPermission();
            // inline hint instead of a toast: a toast here would linger over the home screen after "Crea il mio piano"
            if (perm !== 'granted') {
              note.textContent = perm === 'denied'
                ? 'Notifiche bloccate: vedrai il promemoria nella schermata Oggi. Puoi anche aggiungere gli allenamenti al Calendario dal Piano.'
                : 'Ti ricorderemo l\'allenamento nella schermata Oggi. Puoi anche aggiungere gli allenamenti al Calendario dal Piano.';
            }
          } else note.textContent = NOTE;
        },
      });
      el.append(
        head('Attrezzatura e promemoria', 'Cosa hai in casa?', 'Niente palestra: bastano oggetti di tutti i giorni.'),
        h('div', { class: 'stack' },
          ui.toggle({ label: 'Ho una sbarra per trazioni', value: d.equipment.bar, onChange: (v) => { d.equipment.bar = v; } })),
        h('details', { class: 'ob-details' },
          h('summary', {}, h('span', { class: 'grow' }, 'Altri oggetti di casa'), h('span', { class: 't-2' }, 'tutti disponibili'), h('span', { class: 'ob-chev', html: ui.icon('chevron-right', 18) })),
          h('div', { class: 'stack' }, EQUIP.map(([k, label]) => ui.toggle({ label, value: d.equipment[k] !== false, onChange: (v) => { d.equipment[k] = v; } })))),
        h('div', { class: 'ob-label' }, 'Promemoria'),
        h('div', { class: 'stack' }, reminder, timeField),
        note);
      footer.append(cta('Continua', () => go(1)));
    },

    summary(el) {
      const preview = (() => {
        try { return programs.generatePlan(planArgs()); } catch (e) { console.warn('[onboarding] preview', e); return null; }
      })();
      // Upcoming training days from today, each with the template it will get (new plan: cursor 0).
      const rotation = preview?.rotation || [];
      const rot = [];
      for (let i = 0, iso = ui.todayISO(); rotation.length && rot.length < d.daysPerWeek && i < 14; i++, iso = ui.addDays(iso, 1)) {
        if (!d.weekdays.includes(ui.weekdayIdx(iso))) continue;
        const id = rotation[rot.length % rotation.length];
        rot.push({ day: i === 0 ? 'Oggi' : ui.fmtDate(iso, 'day'), name: preview.templates?.[id]?.name || id });
      }
      const wd = d.weekdays.map((i) => ui.WEEKDAYS_SHORT[i]).join(' · ');
      const rows = [
        ['Obiettivo', programs.GOALS[d.goal] || '–', 'flame'],
        ['Livello', programs.LEVELS[d.level] || '–', 'chart'],
        ['Allenamenti', `${d.daysPerWeek} a settimana · ${d.sessionMinutes} min`, 'calendar'],
        ['Giorni', wd, 'pin'],
        ['Sbarra per trazioni', d.equipment.bar ? 'Sì' : 'No', 'bolt'],
        ['Promemoria', d.reminderOn ? `Alle ${d.reminderTime}` : 'Disattivato', 'timer'],
      ];
      el.append(
        head('Riepilogo', d.name.trim() ? `Tutto pronto, ${d.name.trim()}!` : 'Tutto pronto!', 'Ecco il tuo piano. Potrai modificarlo in qualsiasi momento.'),
        h('div', { class: 'list' }, rows.map(([t, v, ic]) => ui.listRow({
          title: t, left: h('span', { class: 'row-icon tone-train', html: ui.icon(ic, 18) }), right: h('span', { class: 'sum-val' }, v),
        }))),
        rot.length ? h('div', { class: 'stack' },
          h('div', { class: 'ob-label' }, 'I prossimi allenamenti'),
          h('ol', { class: 'rot-list' }, rot.map((r) => h('li', {},
            h('span', { class: 'rot-day' }, r.day),
            h('span', { class: 'rot-name' }, r.name))))) : '');
      footer.append(cta('Crea il mio piano', finish, { icon: 'bolt' }));
    },
  };

  function autoAdvance() {
    const at = step;
    setTimeout(() => { if (step === at && root.isConnected) go(1); }, 320);
  }

  function planArgs() {
    return {
      goal: d.goal || 'lose', level: d.level || 'beg', daysPerWeek: d.daysPerWeek,
      weekdays: [...d.weekdays], sessionMinutes: d.sessionMinutes,
      equipment: { ...d.equipment }, startDate: ui.todayISO(),
    };
  }

  async function finish() {
    if (busy) return;
    busy = true;
    try {
      const skip = d.bodySkipped;
      store.update('profile', (p) => {
        Object.assign(p, {
          onboarded: true,
          name: d.name.trim(),
          sex: d.sex || 'x',
          birthYear: skip ? (p.birthYear ?? null) : thisYear() - d.age,
          weightKg: skip ? (p.weightKg ?? null) : d.weightKg,
          heightCm: skip ? (p.heightCm ?? null) : d.heightCm,
          level: d.level || 'beg',
          goal: d.goal || 'lose',
          equipment: { ...d.equipment },
          createdAt: p.createdAt || new Date().toISOString(),
        });
      });
      store.update('settings', (s) => { s.reminder = { enabled: d.reminderOn, time: d.reminderTime }; });
      if (d.sex === 'm' || d.sex === 'f') store.update('kegel', (k) => { k.program = d.sex; });
      programs.savePlan(programs.generatePlan(planArgs()));
      ui.toast('Piano creato. Si parte!', { type: 'success', ms: 2200 });
      router.navigate('#/home', { replace: true });
    } catch (e) {
      console.warn('[onboarding] finish', e);
      ui.toast('Impossibile creare il piano. Riprova.', { type: 'error' });
      busy = false;
    }
  }

  paint();
  return () => {};
}

// ---------------- helpers ----------------

function select(card) {
  for (const c of card.parentElement.children) {
    c.classList.toggle('selected', c === card);
    c.setAttribute('aria-checked', c === card ? 'true' : 'false');
  }
}

function optionCard({ title, text, iconName, tone, art, selected, compact, onClick }) {
  const el = h('button', {
    type: 'button', role: 'radio', 'aria-checked': selected ? 'true' : 'false',
    class: ['opt', compact && 'opt-compact', tone && `tone-${tone}`, selected && 'selected'],
  },
  iconName ? h('span', { class: 'opt-icon', html: ui.icon(iconName, 24) }) : null,
  art || null,
  h('span', { class: 'opt-text' }, h('span', { class: 'opt-title' }, title), text ? h('span', { class: 'opt-desc' }, text) : null),
  h('span', { class: 'opt-check', html: ui.icon('check', 16) }));
  el.addEventListener('click', () => onClick(el));
  return el;
}

function levelBars(n) {
  return h('span', { class: 'lvl-bars', 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' })));
}
