// settings.js (P5): "Profilo" — profile, preferences, goals, equipment, reminders, data export/import/reset.
import * as store from '../core/store.js';
import * as ui from '../core/ui.js';
import * as router from '../core/router.js';
import * as fx from '../core/fx.js';

const { h } = ui;

const APP_VERSION = '1.0.0';
const SEX = { m: 'Uomo', f: 'Donna', x: 'Preferisco non dirlo' };
const LEVELS = { beg: 'Principiante', int: 'Intermedio', adv: 'Avanzato' };
const GOALS = { lose: 'Dimagrire e tonificare', abs: 'Addominali piatti', arms: 'Braccia e parte superiore', strength: 'Full body forza', mobility: 'Mobilità e benessere' };
const EQUIP = { chair: 'Sedia', wall: 'Muro', towel: 'Asciugamano', door: 'Porta', table: 'Tavolo robusto', backpack: 'Zaino con peso', bar: 'Sbarra per trazioni' };
const opts = (o) => Object.entries(o).map(([value, label]) => ({ value, label }));

const settings = () => store.get('settings') || {};
const profile = () => store.get('profile') || {};
const setSetting = (fn) => store.update('settings', (s) => { fn(s); });

function section(title, ...children) {
  return h('section', { class: 'set-sec' }, h('div', { class: 't-cap set-sec-title' }, title), h('div', { class: 'set-stack' }, ...children));
}

function row(label, control, hint) {
  return h('div', { class: 'set-row' },
    h('div', { class: 'set-row-head' }, h('div', { class: 'set-row-label' }, label), hint ? h('div', { class: 'set-row-hint' }, hint) : null),
    control);
}

function actionRow(label, sub, iconName, onClick, danger = false) {
  return h('button', { type: 'button', class: ['set-action', danger && 'danger'], onClick },
    h('span', { class: 'set-action-ico', html: ui.icon(iconName, 22) }),
    h('span', { class: 'set-action-text' }, h('span', { class: 'set-action-label' }, label), sub ? h('span', { class: 'set-action-sub' }, sub) : null));
}

function permissionText() {
  if (typeof Notification === 'undefined') return 'Le notifiche non sono supportate su questo dispositivo.';
  switch (Notification.permission) {
    case 'granted': return 'Notifiche consentite.';
    case 'denied': return 'Notifiche bloccate: attivale dalle impostazioni del browser o del dispositivo.';
    default: return 'Permesso notifiche non ancora richiesto.';
  }
}

// ---------------------------------------------------------------- profile edit
function ageOf(p) { return p.birthYear ? new Date().getFullYear() - p.birthYear : null; }

function openProfileSheet(done) {
  const p = profile();
  const imperial = settings().units === 'imperial';
  const draft = { name: p.name || '', sex: p.sex || 'x', birthYear: p.birthYear, weightKg: p.weightKg, heightCm: p.heightCm, level: p.level || 'beg', goal: p.goal || 'lose' };
  const r1 = (v) => Math.round(v * 10) / 10;
  const form = h('div', { class: 'set-form' },
    ui.field({ label: 'Nome', type: 'text', value: draft.name, onInput: (v) => { draft.name = v; } }),
    h('div', {}, h('div', { class: 'set-mini-label' }, 'Sesso'), ui.chips(opts(SEX), draft.sex, (v) => { draft.sex = v; })),
    ui.field({ label: 'Anno di nascita', type: 'number', min: 1920, max: new Date().getFullYear(), step: 1, value: draft.birthYear ?? '', onInput: (v) => { draft.birthYear = v ? Math.round(v) : null; } }),
    ui.field({
      label: 'Peso', type: 'number', min: 0, step: 0.1, suffix: imperial ? 'lb' : 'kg',
      value: draft.weightKg != null ? r1(imperial ? draft.weightKg * 2.20462 : draft.weightKg) : '',
      onInput: (v) => { draft.weightKg = v ? (imperial ? v / 2.20462 : v) : null; },
    }),
    ui.field({
      label: 'Altezza', type: 'number', min: 0, step: 1, suffix: imperial ? 'in' : 'cm',
      value: draft.heightCm != null ? Math.round(imperial ? draft.heightCm / 2.54 : draft.heightCm) : '',
      onInput: (v) => { draft.heightCm = v ? (imperial ? v * 2.54 : v) : null; },
    }),
    h('div', {}, h('div', { class: 'set-mini-label' }, 'Livello'), ui.chips(opts(LEVELS), draft.level, (v) => { draft.level = v; })),
    h('div', {}, h('div', { class: 'set-mini-label' }, 'Obiettivo'), ui.chips(opts(GOALS), draft.goal, (v) => { draft.goal = v; })));
  ui.sheet({
    title: 'Modifica profilo', content: form,
    actions: [
      {
        label: 'Salva',
        onClick: () => {
          const changedPlan = draft.level !== p.level || draft.goal !== p.goal;
          store.update('profile', (pr) => {
            pr.name = (draft.name || '').trim(); pr.sex = draft.sex; pr.birthYear = draft.birthYear;
            pr.weightKg = draft.weightKg ? Math.round(draft.weightKg * 10) / 10 : null;
            pr.heightCm = draft.heightCm ? Math.round(draft.heightCm) : null;
            pr.level = draft.level; pr.goal = draft.goal;
          });
          if (changedPlan && store.get('plan')) {
            ui.toast('Livello o obiettivo cambiati', { type: 'info', actionLabel: 'Rigenera piano', onAction: () => router.navigate('#/plan/setup'), ms: 7000 });
          } else ui.toast('Profilo aggiornato', { type: 'success' });
          done?.();
        },
      },
      { label: 'Annulla', variant: 'secondary' },
    ],
  });
}

// ---------------------------------------------------------------- data
function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
}

function backupFile() {
  const text = JSON.stringify(store.exportAll(), null, 2);
  return { name: `exercize-all-backup-${ui.todayISO()}.json`, text };
}

function exportData() {
  const { name, text } = backupFile();
  download(name, text);
  ui.toast('Backup scaricato', { type: 'success' });
}

async function shareData() {
  const { name, text } = backupFile();
  try {
    const file = new File([text], name, { type: 'application/json' });
    await navigator.share({ files: [file], title: 'Backup Exercize All' });
  } catch (e) {
    if (e?.name !== 'AbortError') ui.toast('Condivisione non riuscita', { type: 'error' });
  }
}

function importData(fileInput) {
  fileInput.value = '';
  fileInput.onchange = async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    let text;
    try { text = await f.text(); } catch { ui.toast('Impossibile leggere il file', { type: 'error' }); return; }
    const ok = await ui.confirmDialog('Importando questo file tutti i dati attuali verranno sostituiti. Continuare?', { okLabel: 'Importa', danger: true });
    if (!ok) return;
    try {
      store.importAll(text);
    } catch (e) {
      ui.toast(e?.message || 'Importazione non riuscita', { type: 'error', ms: 5000 });
      return;
    }
    ui.toast('Dati importati', { type: 'success' });
    setTimeout(() => location.reload(), 700);
  };
  fileInput.click();
}

async function resetData() {
  const ok = await ui.confirmDialog('Vuoi davvero azzerare tutti i dati? Piano, allenamenti, corse, misure e profilo verranno cancellati.', { okLabel: 'Continua', danger: true });
  if (!ok) return;
  let typed = '';
  const input = ui.field({ label: 'Scrivi AZZERA per confermare', type: 'text', onInput: (v) => { typed = v; } });
  ui.sheet({
    title: 'Conferma definitiva',
    content: h('div', {}, h('p', { class: 'set-note', style: { marginBottom: '12px' } }, 'Questa azione non si può annullare. Se vuoi, esporta prima un backup.'), input),
    actions: [
      {
        label: 'Azzera definitivamente', variant: 'danger',
        onClick: () => {
          if ((typed || '').trim().toUpperCase() !== 'AZZERA') { ui.toast('Scrivi AZZERA per confermare', { type: 'error' }); return false; }
          store.resetAll();
          ui.toast('Dati azzerati', { type: 'success' });
          router.navigate('#/onboarding', { replace: true });
          return true;
        },
      },
      { label: 'Annulla', variant: 'secondary' },
    ],
  });
}

// ---------------------------------------------------------------- render
export function render(container) {
  ui.setChrome({ title: 'Profilo' });
  let alive = true;
  const root = h('div', { class: 'set-view' });
  container.append(root);

  const paint = () => {
    if (!alive) return;
    const keepScroll = container.scrollTop;
    ui.clear(root);
    build(root, paint);
    container.scrollTop = keepScroll;
  };
  paint();
  return () => { alive = false; };
}

function build(root, repaint) {
  const p = profile(); const s = settings();
  const imperial = s.units === 'imperial';

  // ---- profile card
  const age = ageOf(p);
  const facts = [
    age ? `${age} anni` : null,
    p.weightKg ? ui.fmtWeight(p.weightKg) : null,
    p.heightCm ? ui.fmtLen(p.heightCm) : null,
  ].filter(Boolean);
  root.append(h('div', { class: 'set-profile' },
    h('div', { class: 'set-avatar' }, (p.name || '?').trim().charAt(0).toUpperCase() || '?'),
    h('div', { class: 'set-profile-main' },
      h('div', { class: 't-title' }, p.name || 'Il tuo profilo'),
      h('div', { class: 'set-profile-sub' }, `${LEVELS[p.level] || '–'} · ${GOALS[p.goal] || '–'}`),
      facts.length ? h('div', { class: 'set-profile-sub' }, facts.join(' · ')) : null),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Modifica profilo', onClick: () => openProfileSheet(repaint), html: ui.icon('edit', 22) })));
  root.append(h('div', { style: { marginTop: '12px' } }, ui.button('Modifica profilo', { variant: 'secondary', onClick: () => openProfileSheet(repaint) })));

  // ---- toggles
  root.append(section('Suoni e feedback',
    ui.toggle({ label: 'Suoni', value: s.sound !== false, onChange: (v) => setSetting((x) => { x.sound = v; }) }),
    ui.toggle({ label: 'Voce guida', value: s.voice !== false, onChange: (v) => setSetting((x) => { x.voice = v; }) }),
    ui.toggle({ label: 'Vibrazione', value: s.vibration !== false, onChange: (v) => setSetting((x) => { x.vibration = v; }) }),
    ui.toggle({ label: 'Schermo sempre acceso', value: s.keepAwake !== false, onChange: (v) => setSetting((x) => { x.keepAwake = v; }) }),
    h('div', { class: 'set-note' }, 'La vibrazione non è supportata su iPhone.')));

  // ---- units & prep
  root.append(section('Preferenze',
    row('Unità di misura', ui.segmented([{ value: 'metric', label: 'Metrico' }, { value: 'imperial', label: 'Imperiale' }], s.units || 'metric', (v) => { setSetting((x) => { x.units = v; }); repaint(); }),
      imperial ? 'lb, in, miglia' : 'kg, cm, km'),
    row('Preparazione prima dell\'esercizio', ui.segmented([{ value: 3, label: '3 s' }, { value: 5, label: '5 s' }, { value: 10, label: '10 s' }], Number(s.prepSec) || 5, (v) => setSetting((x) => { x.prepSec = Number(v); })))));

  // ---- goals
  const g = s.goals || { minutes: 30, kcal: 300, kegelPerDay: 1 };
  root.append(section('Obiettivi giornalieri',
    row('Movimento', ui.stepper({ value: g.minutes, min: 5, max: 180, step: 5, format: (v) => `${v} min`, onChange: (v) => setSetting((x) => { x.goals = { ...x.goals, minutes: v }; }) })),
    row('Energia', ui.stepper({ value: g.kcal, min: 50, max: 2000, step: 50, format: (v) => `${v} kcal`, onChange: (v) => setSetting((x) => { x.goals = { ...x.goals, kcal: v }; }) })),
    row('Kegel al giorno', ui.stepper({ value: g.kegelPerDay, min: 1, max: 3, step: 1, format: (v) => `${v} ${ui.plural(v, 'sessione', 'sessioni')}`, onChange: (v) => setSetting((x) => { x.goals = { ...x.goals, kegelPerDay: v }; }) }))));

  // ---- kegel
  const kegel = store.get('kegel') || {};
  root.append(section('Kegel',
    ui.toggle({ label: 'Mostra la sezione Kegel', value: s.kegelEnabled !== false, onChange: (v) => setSetting((x) => { x.kegelEnabled = v; }) }),
    row('Programma', ui.segmented([{ value: 'm', label: 'Uomo' }, { value: 'f', label: 'Donna' }], kegel.program || 'm', (v) => store.update('kegel', (k) => { k.program = v; })))));

  // ---- equipment
  const eq = p.equipment || {};
  root.append(section('Attrezzatura',
    ...Object.entries(EQUIP).map(([k, label]) => ui.toggle({ label, value: !!eq[k], onChange: (v) => store.update('profile', (pr) => { pr.equipment = { ...pr.equipment, [k]: v }; }) })),
    h('div', { class: 'set-note' }, 'Dopo aver cambiato l\'attrezzatura rigenera il piano per aggiornare gli esercizi.'),
    ui.button('Rigenera piano', { variant: 'ghost', onClick: () => router.navigate('#/plan/setup') })));

  // ---- reminder
  const rem = s.reminder || { enabled: false, time: '18:30' };
  const permEl = h('div', { class: 'set-note' }, permissionText());
  root.append(section('Promemoria',
    ui.toggle({
      label: 'Promemoria allenamento', value: !!rem.enabled,
      onChange: async (v) => {
        setSetting((x) => { x.reminder = { ...x.reminder, enabled: v }; });
        if (v) {
          try { await fx.requestNotifyPermission(); } catch { /* ignore */ }
          permEl.textContent = permissionText();
        }
      },
    }),
    ui.field({ label: 'Orario', type: 'time', value: rem.time || '18:30', onInput: (v) => { if (v) setSetting((x) => { x.reminder = { ...x.reminder, time: v }; }); } }),
    permEl,
    (typeof Notification !== 'undefined' && Notification.permission === 'default')
      ? ui.button('Consenti notifiche', { variant: 'secondary', onClick: async () => { await fx.requestNotifyPermission(); permEl.textContent = permissionText(); repaint(); } })
      : null,
    h('div', { class: 'set-note' }, 'Su iPhone le notifiche arrivano solo se l\'app è installata nella Home e aperta di recente; usa anche il promemoria nel Calendario (dalla schermata Piano).')));

  // ---- data
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, 'aria-label': 'Importa file di backup' });
  const canShare = (() => {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] })); } catch { return false; }
  })();
  root.append(section('Dati',
    actionRow('Esporta dati', 'Scarica un backup .json', 'download', exportData),
    canShare ? actionRow('Condividi backup', 'Invia il file ad altre app', 'upload', shareData) : null,
    actionRow('Importa dati', 'Ripristina da un backup (sostituisce i dati attuali)', 'upload', () => importData(fileInput)),
    fileInput,
    actionRow('Azzera tutti i dati', 'Cancella ogni cosa e ricomincia', 'trash', resetData, true)));

  // ---- info
  root.append(section('Informazioni',
    h('div', { class: 'set-info-row' }, h('span', {}, 'Versione'), h('b', {}, APP_VERSION)),
    actionRow('Come installare su iPhone', 'Aggiungi l\'app alla Home', 'info', () => ui.sheet({
      title: 'Installa su iPhone',
      content: h('ol', { class: 'set-steps' },
        h('li', {}, 'Apri questa pagina con Safari.'),
        h('li', {}, 'Tocca il pulsante Condividi.'),
        h('li', {}, 'Scegli "Aggiungi a Home".'),
        h('li', {}, 'Apri l\'app dall\'icona: funziona anche offline.')),
      actions: [{ label: 'Chiudi', variant: 'secondary' }],
    })),
    h('div', { class: 'set-disclaimer' }, 'Exercize All non sostituisce il parere del medico. Se hai patologie, dolori o dubbi, consulta un professionista prima di iniziare un programma di allenamento. Fermati in caso di dolore.')));
}
