// ui.js (P1): DOM helpers, components, formatters, date utils, icons.
import * as store from './store.js';
import * as router from './router.js';

// ======================================================================
// DOM
// ======================================================================

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'text', 'tspan',
  'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'use', 'title', 'pattern', 'filter',
  'feGaussianBlur', 'feOffset', 'feMerge', 'feMergeNode', 'feColorMatrix', 'foreignObject', 'symbol', 'marker']);
const PROP_ATTRS = new Set(['value', 'checked', 'selected', 'disabled', 'indeterminate', 'muted', 'volume', 'currentTime', 'scrollTop']);

function appendChildren(el, children) {
  for (const c of children) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) appendChildren(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

/** h(tag, attrs, ...children) → Element.
 *  attrs: {class (string|array), id, style:{}|string, dataset:{}, html:string, onClick/onInput/... (any on*), ...attributes}.
 *  Boolean true → empty attribute; false/null/undefined → omitted. value/checked/disabled/... set as properties. */
export function h(tag, attrs, ...children) {
  const isSvg = SVG_TAGS.has(tag);
  const el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false && !PROP_ATTRS.has(k)) continue;
      if (k === 'class' || k === 'className') {
        const cls = Array.isArray(v) ? v.filter(Boolean).join(' ') : String(v);
        if (cls) el.setAttribute('class', cls);
      } else if (k === 'style') {
        if (typeof v === 'string') el.style.cssText = v;
        else for (const [sk, sv] of Object.entries(v)) {
          if (sv == null) continue;
          if (sk.startsWith('--') || sk.includes('-')) el.style.setProperty(sk, String(sv));
          else el.style[sk] = sv;
        }
      } else if (k === 'dataset') {
        for (const [dk, dv] of Object.entries(v)) if (dv != null) el.dataset[dk] = String(dv);
      } else if (k === 'html') {
        el.innerHTML = v;
      } else if (k.length > 2 && k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (PROP_ATTRS.has(k) && !isSvg) {
        el[k] = v;
      } else if (v === true) {
        el.setAttribute(k, '');
      } else {
        el.setAttribute(k, String(v));
      }
    }
  }
  appendChildren(el, children);
  return el;
}

/** HTML-escape. */
export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function clear(el) {
  if (el) while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

function fromHTML(html) {
  const t = document.createElement('template');
  t.innerHTML = String(html).trim();
  return t.content.childNodes.length === 1 ? t.content.firstChild : t.content;
}

function toNode(x) {
  if (x == null || x === false) return null;
  if (x instanceof Node) return x;
  return fromHTML(x);
}

// ======================================================================
// Icons (24×24, stroke currentColor)
// ======================================================================

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" fill="currentColor"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1.2" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1.2" fill="currentColor"/>',
  skip: '<path d="M5 5v14l10-7z" fill="currentColor"/><path d="M19 5v14"/>',
  prev: '<path d="M19 5v14L9 12z" fill="currentColor"/><path d="M5 5v14"/>',
  check: '<path d="m4.5 12.5 5 5L20 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  'chevron-right': '<path d="m9 5 7 7-7 7"/>',
  'chevron-left': '<path d="m15 5-7 7 7 7"/>',
  timer: '<circle cx="12" cy="13.5" r="8"/><path d="M12 9.5v4l2.5 2.5M9.5 2.5h5M12 2.5v3"/>',
  run: '<circle cx="15" cy="4.5" r="2"/><path d="m8 21 3-6 3 2.5V22M6.5 11l3-3.5 4.5 1.5 2.5 3.5H20M11 15l-1.5-3.5M9.5 7.5 7 12H4"/>',
  flame: '<path d="M12 21c-3.9 0-7-2.8-7-6.6 0-3.4 2.3-5.4 3.6-7.6.3 1.6 1.1 2.8 2.4 3.4C11 6.6 12.6 4 15 2.5c-.3 2.8.6 4.8 2.2 6.6 1.2 1.4 1.8 3 1.8 5.1 0 3.9-3.1 6.8-7 6.8z"/>',
  bolt: '<path d="M13 2.5 4 14h7l-1 7.5L19 10h-7z"/>',
  heart: '<path d="M12 20.5s-8-4.6-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.9c0 6-8 10.6-8 10.6z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 13v4M8 21h8M9 17h6v4H9z"/>',
  drop: '<path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  voice: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  vibrate: '<rect x="7.5" y="3.5" width="9" height="17" rx="2"/><path d="M4 8v8M20 8v8M1.5 10v4M22.5 10v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v3.5h3.5M4 13a8 8 0 0 0 14.5 4.5M20 20v-3.5h-3.5"/>',
  download: '<path d="M12 3.5v12M7 11l5 5 5-5M4 20.5h16"/>',
  upload: '<path d="M12 16V4M7 8.5l5-5 5 5M4 20.5h16"/>',
  trash: '<path d="M4 6.5h16M9.5 6.5V4h5v2.5M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
};

/** → SVG markup string, stroke currentColor. Unknown names render an empty box. */
export function icon(name, size = 24) {
  const body = ICONS[name] || '';
  return `<svg class="icon icon-${esc(name)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

// ======================================================================
// Chrome
// ======================================================================

let backHandler = null;
let chromeWired = false;

function wireChrome() {
  if (chromeWired) return;
  const btn = document.getElementById('topbar-back');
  if (!btn) return;
  chromeWired = true;
  btn.innerHTML = icon('chevron-left', 28);
  btn.addEventListener('click', () => { if (backHandler) backHandler(); });
}

/** setChrome({title, back, tabs, header, right})
 *  back: undefined → auto (shown when the route has sub-path segments, goes router.back());
 *        true → router.back(); false → hidden; string → navigate(hash); function → called. */
export function setChrome({ title = '', back = undefined, tabs = true, header = true, right = null } = {}) {
  if (typeof document === 'undefined') return;
  wireChrome();
  const app = document.getElementById('app');
  const titleEl = document.getElementById('topbar-title');
  const backEl = document.getElementById('topbar-back');
  const rightEl = document.getElementById('topbar-right');
  if (app) {
    app.classList.toggle('no-tabs', !tabs);
    app.classList.toggle('no-header', !header);
  }
  if (titleEl) titleEl.textContent = title || '';
  if (typeof document !== 'undefined' && title) document.title = `${title} · Exercize All`;
  else document.title = 'Exercize All';

  let show = back;
  if (back === undefined) {
    let cur = null;
    try { cur = router.current(); } catch { /* router not ready */ }
    show = !!(cur && cur.path && cur.path.length > 0);
  }
  if (typeof back === 'function') backHandler = back;
  else if (typeof back === 'string') backHandler = () => router.navigate(back);
  else backHandler = () => router.back();
  if (backEl) backEl.classList.toggle('hidden', !show);

  if (rightEl) {
    clear(rightEl);
    if (right) {
      rightEl.appendChild(h('button', {
        type: 'button', 'aria-label': right.label || '', onClick: right.onClick,
        html: right.icon ? icon(right.icon, 24) : esc(right.label || ''),
      }));
    }
  }
}

// ======================================================================
// Components
// ======================================================================

/** button(label, {variant, icon, block, onClick}) → <button> */
export function button(label, { variant = 'primary', icon: ic, block = true, onClick, disabled = false, small = false, type = 'button' } = {}) {
  return h('button', {
    type, class: ['btn', `btn-${variant}`, block && 'btn-block', small && 'btn-sm'], onClick, disabled,
  }, ic ? h('span', { class: 'btn-icon', html: icon(ic, 22) }) : null, label != null ? h('span', {}, label) : null);
}

/** card({title, subtitle, body, onClick, accent, media}) → .card */
export function card({ title, subtitle, body, onClick, accent, media, className } = {}) {
  const mediaNode = toNode(media);
  const textNodes = [
    title != null ? h('div', { class: 'card-title' }, title) : null,
    subtitle != null ? h('div', { class: 'card-sub' }, subtitle) : null,
  ];
  const head = (title != null || subtitle != null || mediaNode)
    ? h('div', { class: 'card-inner' }, h('div', { class: 'card-text' }, textNodes), mediaNode ? h('div', { class: 'card-media' }, mediaNode) : null)
    : null;
  const bodyNode = body == null ? null : (body instanceof Node ? body : (typeof body === 'string' ? fromHTML(body) : body));
  const el = h('div', {
    class: ['card', accent && `card-accent-${accent}`, onClick && 'tap', className],
    onClick, role: onClick ? 'button' : null, tabindex: onClick ? '0' : null,
  }, head, bodyNode != null ? h('div', { class: 'card-body' }, bodyNode) : null);
  return el;
}

/** listRow({title, subtitle, left, right, onClick}) → .list-row */
export function listRow({ title, subtitle, left, right, onClick } = {}) {
  let rightNode = toNode(right);
  if (right === undefined && onClick) rightNode = fromHTML(icon('chevron-right', 20));
  return h('div', { class: ['list-row', onClick && 'tap'], onClick, role: onClick ? 'button' : null },
    left != null ? h('div', { class: 'list-row-left' }, toNode(left)) : null,
    h('div', { class: 'list-row-main' },
      h('div', { class: 'list-row-title' }, title ?? ''),
      subtitle != null ? h('div', { class: 'list-row-sub' }, subtitle) : null),
    rightNode ? h('div', { class: 'list-row-right' }, rightNode) : null);
}

/** chips(options [{value,label}], value, onChange, {multi}) → .chips.
 *  multi: value is an array; onChange receives the new array. */
export function chips(options, value, onChange, { multi = false, scroll = false } = {}) {
  let cur = multi ? [...(value || [])] : value;
  const wrap = h('div', { class: ['chips', scroll && 'scroll'], role: multi ? 'group' : 'radiogroup' });
  const paint = () => {
    for (const b of wrap.children) {
      const v = b._value;
      const on = multi ? cur.includes(v) : cur === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  for (const o of options) {
    const b = h('button', {
      type: 'button', class: 'chip',
      onClick: () => {
        if (multi) cur = cur.includes(o.value) ? cur.filter((x) => x !== o.value) : [...cur, o.value];
        else cur = o.value;
        paint();
        onChange?.(multi ? [...cur] : cur);
      },
    }, o.label);
    b._value = o.value;
    wrap.appendChild(b);
  }
  paint();
  return wrap;
}

/** segmented(options [{value,label}], value, onChange) → .segmented */
export function segmented(options, value, onChange) {
  let cur = value;
  const wrap = h('div', { class: 'segmented', role: 'tablist' });
  const paint = () => { for (const b of wrap.children) b.classList.toggle('active', b._value === cur); };
  for (const o of options) {
    const b = h('button', { type: 'button', class: 'seg', role: 'tab', onClick: () => { if (cur === o.value) return; cur = o.value; paint(); onChange?.(cur); } }, o.label);
    b._value = o.value;
    wrap.appendChild(b);
  }
  paint();
  return wrap;
}

/** stepper({value, min, max, step, format, onChange}) → big − value + */
export function stepper({ value, min = -Infinity, max = Infinity, step = 1, format = (v) => v, onChange } = {}) {
  let cur = Number(value) || 0;
  const valEl = h('div', { class: 'stepper-val t-num' });
  const minus = h('button', { type: 'button', class: 'stepper-btn', 'aria-label': 'Diminuisci', html: icon('minus', 26) });
  const plus = h('button', { type: 'button', class: 'stepper-btn', 'aria-label': 'Aumenta', html: icon('plus', 26) });
  const paint = () => {
    valEl.textContent = String(format(cur));
    minus.disabled = cur <= min;
    plus.disabled = cur >= max;
  };
  const change = (d) => {
    const next = Math.min(max, Math.max(min, Math.round((cur + d) * 1000) / 1000));
    if (next === cur) return;
    cur = next; paint(); onChange?.(cur);
  };
  // Tap = one step; press and hold = auto-repeat (accelerating). Keyboard activation uses click.
  const wire = (btn, d) => {
    let t = null, viaPointer = false;
    const stop = () => { clearTimeout(t); t = null; };
    const repeat = (delay) => { t = setTimeout(() => { if (btn.disabled || !btn.isConnected) { stop(); viaPointer = false; return; } change(d); repeat(Math.max(40, delay * 0.85)); }, delay); };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      viaPointer = true; change(d); stop(); repeat(420);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
    btn.addEventListener('click', () => { if (viaPointer) { viaPointer = false; return; } change(d); });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  wire(minus, -step);
  wire(plus, step);
  paint();
  const el = h('div', { class: 'stepper' }, minus, valEl, plus);
  el.setValue = (v) => { cur = Number(v) || 0; paint(); };
  el.getValue = () => cur;
  return el;
}

/** field({label, type, value, options, suffix, min, max, step, onInput}) → label.field.
 *  type 'select': options [{value,label}]. onInput(value) receives a Number for type 'number' ('' → null). */
export function field({ label, type = 'text', value, options = [], suffix, min, max, step, onInput, placeholder, name } = {}) {
  let input;
  const emit = () => {
    if (!onInput) return;
    let v = input.value;
    if (type === 'number') v = v === '' ? null : Number(v.replace(',', '.'));
    onInput(v);
  };
  if (type === 'select') {
    input = h('select', { class: 'input', name, onChange: emit },
      options.map((o) => h('option', { value: String(o.value), selected: String(o.value) === String(value) }, o.label)));
  } else {
    input = h('input', {
      class: 'input', type, name, placeholder, min, max, step,
      inputmode: type === 'number' ? 'decimal' : null,
      value: value == null ? '' : String(value), onInput: emit,
    });
  }
  return h('label', { class: 'field' },
    label ? h('span', { class: 'field-label' }, label) : null,
    h('div', { class: 'field-wrap' }, input, suffix ? h('span', { class: 'field-suffix' }, suffix) : null));
}

/** toggle({label, value, onChange}) → label.toggle-row with an iOS switch */
export function toggle({ label, value, onChange } = {}) {
  const input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: !!value, onChange: (e) => onChange?.(e.target.checked) });
  return h('label', { class: 'toggle-row' }, h('span', { class: 'toggle-label' }, label ?? ''), input);
}

let gradSeq = 0;
const RING_GRADS = [['#FA114F', '#FF7A1A'], ['#A6FF00', '#D7FF5C'], ['#00E5FF', '#00FFA8']];

/** rings({size, stroke, values:[v0,v1,v2], center}) → Apple-style concentric rings */
export function rings({ size = 180, stroke = 18, values = [0, 0, 0], center } = {}) {
  const id = `rg${++gradSeq}`;
  const gap = Math.max(2, Math.round(stroke * 0.18));
  const c = size / 2;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'rings-svg');
  const defs = document.createElementNS(SVG_NS, 'defs');
  RING_GRADS.forEach(([a, b], i) => {
    const g = document.createElementNS(SVG_NS, 'linearGradient');
    g.setAttribute('id', `${id}-${i}`); g.setAttribute('x1', '0'); g.setAttribute('y1', '0'); g.setAttribute('x2', '1'); g.setAttribute('y2', '1');
    g.innerHTML = `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>`;
    defs.appendChild(g);
  });
  svg.appendChild(defs);
  for (let i = 0; i < 3; i++) {
    const r = c - stroke / 2 - i * (stroke + gap);
    if (r <= stroke / 2) break;
    const circ = 2 * Math.PI * r;
    const track = document.createElementNS(SVG_NS, 'circle');
    track.setAttribute('cx', c); track.setAttribute('cy', c); track.setAttribute('r', r);
    track.setAttribute('fill', 'none'); track.setAttribute('stroke', RING_GRADS[i][0]); track.setAttribute('stroke-opacity', '.18');
    track.setAttribute('stroke-width', stroke);
    svg.appendChild(track);
    for (const layer of ['main', 'over']) {
      const arc = document.createElementNS(SVG_NS, 'circle');
      arc.setAttribute('cx', c); arc.setAttribute('cy', c); arc.setAttribute('r', r);
      arc.setAttribute('fill', 'none'); arc.setAttribute('stroke', `url(#${id}-${i})`);
      arc.setAttribute('stroke-width', stroke); arc.setAttribute('stroke-linecap', 'round');
      arc.setAttribute('stroke-dasharray', circ.toFixed(2)); arc.setAttribute('stroke-dashoffset', circ.toFixed(2));
      arc.setAttribute('transform', `rotate(-90 ${c} ${c})`);
      arc.setAttribute('class', 'ring-arc');
      arc.dataset.ring = String(i); arc.dataset.layer = layer; arc.dataset.circ = String(circ);
      if (layer === 'over') arc.style.filter = 'drop-shadow(0 0 3px rgba(0,0,0,.6))';
      svg.appendChild(arc);
    }
  }
  const el = h('div', { class: 'rings', style: { width: `${size}px`, height: `${size}px` } }, svg,
    center != null ? h('div', { class: 'rings-center' }, toNode(center)) : null);
  // animate from 0 on the next frame
  const apply = () => updateRings(el, values);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(apply));
  else apply();
  return el;
}

/** updateRings(el, values) — values 0..n (>1 overlaps). */
export function updateRings(el, values = []) {
  if (!el) return;
  el.querySelectorAll('.ring-arc').forEach((arc) => {
    const i = Number(arc.dataset.ring);
    const circ = Number(arc.dataset.circ);
    const v = Math.max(0, Number(values[i]) || 0);
    let frac;
    if (arc.dataset.layer === 'main') frac = Math.min(1, v);
    else frac = v > 1 ? Math.min(1, v - 1) : 0;
    // tiny visible dot for 0 < v
    if (frac > 0 && frac < 0.005) frac = 0.005;
    arc.setAttribute('stroke-dashoffset', (circ * (1 - frac)).toFixed(2));
    arc.style.opacity = frac > 0 ? '1' : '0';
  });
}

/** progressBar(value01, {segments}) — segments: number of equal segments (filled proportionally). */
export function progressBar(value01, { segments } = {}) {
  const v = Math.max(0, Math.min(1, Number(value01) || 0));
  if (segments && segments > 1) {
    const filled = v * segments;
    const wrap = h('div', { class: 'progress segmented-bar', role: 'progressbar', 'aria-valuenow': Math.round(v * 100) });
    for (let i = 0; i < segments; i++) {
      const f = Math.max(0, Math.min(1, filled - i));
      wrap.appendChild(h('div', { class: 'progress-seg' }, h('i', { style: { width: `${f * 100}%` } })));
    }
    return wrap;
  }
  return h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': Math.round(v * 100) },
    h('div', { class: 'progress-fill', style: { width: `${v * 100}%` } }));
}

/** emptyState({icon, title, text, cta}) — cta: Element or {label, onClick, href, variant}. */
export function emptyState({ icon: ic, title, text, cta } = {}) {
  let ctaNode = null;
  if (cta instanceof Node) ctaNode = cta;
  else if (cta && cta.label) {
    ctaNode = button(cta.label, { variant: cta.variant || 'primary', block: false, onClick: cta.onClick || (cta.href ? () => router.navigate(cta.href) : undefined) });
  }
  return h('div', { class: 'empty' },
    ic ? h('div', { class: 'empty-icon', html: icon(ic, 48) }) : null,
    title ? h('div', { class: 'empty-title' }, title) : null,
    text ? h('div', { class: 'empty-text' }, text) : null,
    ctaNode);
}

function overlayRoot() {
  let root = document.getElementById('overlay-root');
  if (!root) { root = h('div', { id: 'overlay-root' }); document.body.appendChild(root); }
  return root;
}

/** toast(msg, {type, actionLabel, onAction, ms}) → {close()} */
export function toast(msg, { type = 'info', actionLabel, onAction, ms = 2600 } = {}) {
  const root = overlayRoot();
  let host = root.querySelector('.toast-host');
  if (!host) { host = h('div', { class: 'toast-host', 'aria-live': 'polite' }); root.appendChild(host); }
  let timer = null;
  const close = () => {
    clearTimeout(timer);
    if (!el.isConnected) return;
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  };
  // at most one toast on screen: a new one replaces the previous (they would otherwise stack over the content)
  for (const prev of host.querySelectorAll('.toast:not(.toast-sticky)')) prev.remove();
  const el = h('div', { class: ['toast', `toast-${type}`], role: type === 'error' ? 'alert' : 'status' },
    h('span', { class: 'toast-msg' }, msg),
    actionLabel ? h('button', { type: 'button', class: 'toast-action', onClick: () => { close(); onAction?.(); } }, actionLabel) : null);
  if (!(ms > 0)) el.classList.add('toast-sticky');
  host.appendChild(el);
  if (ms > 0) timer = setTimeout(close, ms);
  return { close, el };
}

/** sheet({title, content, actions, dismissible, onClose}) → {close(), el} (bottom sheet in #overlay-root) */
export function sheet({ title, content, actions = [], dismissible = true, onClose } = {}) {
  const root = overlayRoot();
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    backdrop.classList.add('out');
    setTimeout(() => backdrop.remove(), 200);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape' && dismissible) close(); };
  const actionsEl = actions.length
    ? h('div', { class: 'sheet-actions' }, actions.map((a) => button(a.label, {
      variant: a.variant || 'primary', icon: a.icon,
      onClick: async () => { const r = await a.onClick?.(); if (a.close !== false && r !== false) close(); },
    })))
    : null;
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', onClick: (e) => e.stopPropagation() },
    h('div', { class: 'sheet-handle' }),
    title ? h('div', { class: 'sheet-title' }, title) : null,
    content != null ? h('div', { class: 'sheet-content' }, toNode(content)) : null,
    actionsEl);
  const backdrop = h('div', { class: 'sheet-backdrop', onClick: () => { if (dismissible) close(); } }, panel);
  root.appendChild(backdrop);
  document.addEventListener('keydown', onKey);
  return { close, el: panel };
}

/** confirmDialog(message, {okLabel, cancelLabel, danger}) → Promise<boolean> */
export function confirmDialog(message, { okLabel = 'Conferma', cancelLabel = 'Annulla', danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    sheet({
      content: h('div', { class: 't-body', style: { padding: '8px 2px 0' } }, message),
      actions: [
        { label: okLabel, variant: danger ? 'danger' : 'primary', onClick: () => { result = true; } },
        { label: cancelLabel, variant: 'secondary', onClick: () => { result = false; } },
      ],
      onClose: () => resolve(result),
    });
  });
}

// ======================================================================
// Dates (local time)
// ======================================================================

export const WEEKDAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const pad2 = (n) => String(n).padStart(2, '0');

/** Date → 'YYYY-MM-DD' from local getters. */
export function toISO(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function todayISO() { return toISO(new Date()); }
/** 'YYYY-MM-DD' → Date at local noon. */
export function parseISO(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}
export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
/** B − A in whole days. */
export function diffDays(isoA, isoB) {
  return Math.round((parseISO(isoB) - parseISO(isoA)) / 86400000);
}
/** 0 = Monday … 6 = Sunday */
export function weekdayIdx(iso) { return (parseISO(iso).getDay() + 6) % 7; }
export function mondayOf(iso) { return addDays(iso, -weekdayIdx(iso)); }

/** 'long' → 'lunedì 7 dicembre' | 'short' → '7 dic' | 'day' → 'Lun 7' */
export function fmtDate(iso, style = 'long') {
  if (!iso) return '';
  const d = parseISO(iso);
  const wd = weekdayIdx(iso);
  if (style === 'short') return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  if (style === 'day') return `${WEEKDAYS_SHORT[wd]} ${d.getDate()}`;
  return `${WEEKDAYS[wd].toLowerCase()} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

// ======================================================================
// Formatters
// ======================================================================

function units() {
  try { return store.get('settings')?.units === 'imperial' ? 'imperial' : 'metric'; } catch { return 'metric'; }
}

/** 75 → '1:15', 3725 → '1:02:05' (rounded to whole seconds, negatives clamp to 0) */
export function fmtClock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return hh > 0 ? `${hh}:${pad2(mm)}:${pad2(ss)}` : `${mm}:${pad2(ss)}`;
}

/** '25 min', '1 h 05 min' */
export function fmtDuration(sec) {
  const totalMin = Math.max(0, Math.round((Number(sec) || 0) / 60));
  if (totalMin < 60) return `${totalMin} min`;
  return `${Math.floor(totalMin / 60)} h ${pad2(totalMin % 60)} min`;
}

/** '6:12 /km' (or '/mi' in imperial); '–:–' if invalid */
export function fmtPace(secPerKm) {
  const imp = units() === 'imperial';
  const v = Number(secPerKm);
  const unit = imp ? '/mi' : '/km';
  if (!Number.isFinite(v) || v <= 0 || v > 3600) return `–:– ${unit}`; // > 60 min/km: too little distance to be meaningful
  const s = Math.round(imp ? v * 1.609344 : v);
  return `${Math.floor(s / 60)}:${pad2(s % 60)} ${unit}`;
}

/** '3,42 km' (or mi) */
export function fmtDist(m) {
  const v = Math.max(0, Number(m) || 0);
  return units() === 'imperial' ? `${fmtNum(v / 1609.344, 2)} mi` : `${fmtNum(v / 1000, 2)} km`;
}

/** '72,5 kg' / '159,8 lb'; '–' if null */
export function fmtWeight(kg) {
  if (kg == null || !Number.isFinite(Number(kg))) return '–';
  const v = Number(kg);
  return units() === 'imperial' ? `${fmtNum(v * 2.20462, 1)} lb` : `${fmtNum(v, Number.isInteger(v) ? 0 : 1)} kg`;
}

/** '80 cm' / '31,5 in'; '–' if null */
export function fmtLen(cm) {
  if (cm == null || !Number.isFinite(Number(cm))) return '–';
  const v = Number(cm);
  return units() === 'imperial' ? `${fmtNum(v / 2.54, 1)} in` : `${fmtNum(v, Number.isInteger(v) ? 0 : 1)} cm`;
}

const nfCache = new Map();
/** Italian number format (decimal comma, '.' grouping). */
export function fmtNum(n, decimals = 0) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '–';
  if (!nfCache.has(decimals)) {
    nfCache.set(decimals, new Intl.NumberFormat('it-IT', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  }
  return nfCache.get(decimals).format(v);
}

/** plural(n, one, many) → the word form only: plural(1,'serie','serie'), plural(3,'giorno','giorni') → 'giorni'. */
export function plural(n, one, many) {
  return Number(n) === 1 ? one : many;
}
