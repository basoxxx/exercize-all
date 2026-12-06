// figure.js (P2): skeleton FK + SVG renderer/animator.
// Pure parts (solve, poseAt) are DOM-free and importable in Node.
import { BASES, ANIMS } from '../data/poses.js';
import { EX } from '../data/exercises.js';

export const GROUND = 180;
export const POSE_KEYS = ['sp', 'ch', 'hd', 'uaN', 'faN', 'uaF', 'faF', 'thN', 'shN', 'ftN', 'thF', 'shF', 'ftF', 'x', 'lift'];

const L = { spine: 22, chest: 24, head: 14, headR: 9, upperArm: 24, forearm: 22, thigh: 36, shin: 34, foot: 12 };
const OFFSETS = { side: { shoulderW: 0, hipW: 0 }, front: { shoulderW: 15, hipW: 8 } };
const PAD = { toeN: 3, toeF: 3, ankleN: 4, ankleF: 4, handN: 3, handF: 3, kneeN: 5, kneeF: 5, elbowN: 4, elbowF: 4, hip: 8, waist: 7, neck: 6, head: 9 };
const RAD = Math.PI / 180;

const dir = (a) => [Math.sin(a * RAD), Math.cos(a * RAD)];
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function at(p, len, a) {
  const [dx, dy] = dir(a);
  return { x: p.x + len * dx, y: p.y + len * dy };
}

/** Forward kinematics + placement. → { [jointName]: {x,y} } (also shoulderN/F, hipN/F for rendering). Pure. */
export function solve(pose, view = 'side', pin) {
  const P = { ...BASES.stand, ...(pose || {}) };
  const off = OFFSETS[view] || OFFSETS.side;
  const J = {};
  J.hip = { x: num(P.x, 100), y: 100 };
  J.waist = at(J.hip, L.spine, P.sp);
  J.neck = at(J.waist, L.chest, P.ch);
  J.head = at(J.neck, L.head, P.hd);
  J.shoulderN = { x: J.neck.x + off.shoulderW, y: J.neck.y };
  J.shoulderF = { x: J.neck.x - off.shoulderW, y: J.neck.y };
  J.elbowN = at(J.shoulderN, L.upperArm, P.uaN);
  J.handN = at(J.elbowN, L.forearm, P.faN);
  J.elbowF = at(J.shoulderF, L.upperArm, P.uaF);
  J.handF = at(J.elbowF, L.forearm, P.faF);
  J.hipN = { x: J.hip.x + off.hipW, y: J.hip.y };
  J.hipF = { x: J.hip.x - off.hipW, y: J.hip.y };
  J.kneeN = at(J.hipN, L.thigh, P.thN);
  J.ankleN = at(J.kneeN, L.shin, P.shN);
  J.toeN = at(J.ankleN, L.foot, P.ftN);
  J.kneeF = at(J.hipF, L.thigh, P.thF);
  J.ankleF = at(J.kneeF, L.shin, P.shF);
  J.toeF = at(J.ankleF, L.foot, P.ftF);

  let dy = 0;
  if (pin && typeof pin.y === 'number' && J[pin.joint]) {
    dy = pin.y - J[pin.joint].y;
  } else {
    let maxY = -Infinity;
    for (const k in PAD) maxY = Math.max(maxY, J[k].y + PAD[k]);
    dy = GROUND - num(P.lift, 0) - maxY;
  }
  let dx = 0;
  if (pin && typeof pin.x === 'number' && J[pin.joint]) dx = pin.x - J[pin.joint].x;
  for (const k in J) { J[k].x += dx; J[k].y += dy; }
  return J;
}

const EASE = {
  linear: (u) => u,
  inOut: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
  in: (u) => 1 - Math.cos((Math.PI / 2) * u),
  out: (u) => Math.sin((Math.PI / 2) * u),
};

function fullFrame(anim, f) {
  return { x: 100, lift: 0, ...(BASES[anim.base] || BASES.stand), ...((f && f.p) || {}) };
}

function lerpPose(a, b, u) {
  const o = {};
  for (const k of POSE_KEYS) {
    const va = num(a[k], 0), vb = num(b[k], va);
    o[k] = va + (vb - va) * u;
  }
  return o;
}

/** → interpolated full Pose at cycle time t01 (pure). */
export function poseAt(anim, t01) {
  const a = anim && anim.frames && anim.frames.length ? anim : ANIMS.idle;
  const frames = a.frames;
  let t = num(t01, 0);
  t = t - Math.floor(t); // wrap into [0,1)
  if (frames.length === 1) return fullFrame(a, frames[0]);
  const mode = a.mode || 'pingpong';
  let u = t;
  if (mode === 'pingpong') u = t <= 0.5 ? t * 2 : (1 - t) * 2;
  // find segment
  const last = frames[frames.length - 1];
  if (mode === 'loop' && u >= last.t) {
    const span = 1 - last.t;
    const lu = span > 0 ? (u - last.t) / span : 1;
    const ease = EASE[frames[0].ease || 'inOut'] || EASE.inOut;
    return lerpPose(fullFrame(a, last), fullFrame(a, frames[0]), ease(lu));
  }
  if (u >= last.t) return fullFrame(a, last);
  let i = 0;
  while (i < frames.length - 1 && frames[i + 1].t <= u) i++;
  const f0 = frames[i], f1 = frames[i + 1];
  const span = f1.t - f0.t;
  const lu = span > 0 ? (u - f0.t) / span : 1;
  const ease = EASE[f1.ease || 'inOut'] || EASE.inOut;
  return lerpPose(fullFrame(a, f0), fullFrame(a, f1), ease(lu));
}

/** Default thumbnail time: last frame of pingpong (t=.5), else anim.thumbT or 0. */
export function thumbTime(anim) {
  if (!anim) return 0;
  if (typeof anim.thumbT === 'number') return anim.thumbT;
  if ((anim.mode || 'pingpong') === 'pingpong' && anim.frames && anim.frames.length > 1) return 0.5;
  return 0;
}

export function getAnim(animId) {
  if (animId && ANIMS[animId]) return ANIMS[animId];
  const alias = animId && EX[animId] && EX[animId].anim;
  return (alias && ANIMS[alias]) || ANIMS.idle;
}

// ----------------------------------------------------------------------
// Geometry → drawable primitives
// ----------------------------------------------------------------------

// segment: [key, fromJoint, toJoint, width, group, muscleZone]
const SEGS = [
  ['uaF', 'shoulderF', 'elbowF', 8.5, 'far', 'ua'],
  ['faF', 'elbowF', 'handF', 7, 'far', 'fa'],
  ['thF', 'hipF', 'kneeF', 12, 'far', 'th'],
  ['shF', 'kneeF', 'ankleF', 9.5, 'far', 'sh'],
  ['ftF', 'ankleF', 'toeF', 6, 'far', 'ft'],
  ['nk', 'neck', 'headBase', 6, 'torso', 'nk'],
  ['sp', 'hip', 'waist', 13, 'torso', 'sp'],
  ['ch', 'waist', 'neck', 14.5, 'torso', 'ch'],
  ['thN', 'hipN', 'kneeN', 12, 'near', 'th'],
  ['shN', 'kneeN', 'ankleN', 9.5, 'near', 'sh'],
  ['ftN', 'ankleN', 'toeN', 6, 'near', 'ft'],
  ['uaN', 'shoulderN', 'elbowN', 8.5, 'near', 'ua'],
  ['faN', 'elbowN', 'handN', 7, 'near', 'fa'],
];
const ZONE_OF_MUSCLE = {
  abs: 'sp', obliques: 'sp', transverse: 'sp', lowerback: 'sp', spine: 'sp',
  chest: 'ch', upperback: 'ch', lats: 'ch',
  shoulders: 'ua', triceps: 'ua', biceps: 'ua',
  forearms: 'fa',
  glutes: 'hipdot', hipflexors: 'hipdot', pelvic: 'hipdot',
  quads: 'th', hamstrings: 'th', adductors: 'th',
  calves: 'sh',
};
function zonesFor(muscles) {
  const z = new Set();
  for (const m of muscles || []) if (ZONE_OF_MUSCLE[m]) z.add(ZONE_OF_MUSCLE[m]);
  return z;
}

function headBase(J) {
  // point just under the head, along neck→head
  const dx = J.head.x - J.neck.x, dy = J.head.y - J.neck.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: J.neck.x + dx * (d - 6) / d, y: J.neck.y + dy * (d - 6) / d };
}

function shadowOf(J, lift) {
  let minX = Infinity, maxX = -Infinity, low = -Infinity;
  for (const k in J) { minX = Math.min(minX, J[k].x); maxX = Math.max(maxX, J[k].x); low = Math.max(low, J[k].y); }
  const gap = Math.max(0, GROUND - low - 6);
  const k = Math.max(0.25, 1 - gap / 60);
  return { cx: (minX + maxX) / 2, rx: Math.max(18, (maxX - minX) / 2 + 12) * (0.7 + 0.3 * k), op: 0.9 * k };
}

const r2 = (v) => Math.round(v * 100) / 100;
// light from top-left → specular stripe offset
const HI = (w) => [-w * 0.17, -w * 0.17];

let idSeq = 0;
function defsMarkup(id) {
  return `<defs>`
    + `<linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="40" y2="190"><stop offset="0" style="stop-color:var(--fig-body,#F2F2F7)"/><stop offset="1" style="stop-color:var(--fig-body-2,#9EA0AE)"/></linearGradient>`
    + `<linearGradient id="${id}a" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="40" y2="190"><stop offset="0" style="stop-color:var(--fig-accent-1,#E6FF8F)"/><stop offset=".55" style="stop-color:var(--fig-accent,#C6FF3D)"/><stop offset="1" style="stop-color:var(--fig-accent-2,#6FBF12)"/></linearGradient>`
    + `<radialGradient id="${id}h" cx=".38" cy=".34" r=".75"><stop offset="0" style="stop-color:#fff"/><stop offset=".6" style="stop-color:var(--fig-body,#F2F2F7)"/><stop offset="1" style="stop-color:var(--fig-body-2,#9EA0AE)"/></radialGradient>`
    + `<radialGradient id="${id}s"><stop offset="0" style="stop-color:var(--fig-shadow,#5A5A66);stop-opacity:.75"/><stop offset="1" style="stop-color:var(--fig-shadow,#5A5A66);stop-opacity:0"/></radialGradient>`
    + `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="6" y1="0" x2="194" y2="0"><stop offset="0" style="stop-color:var(--fig-ground,#2C2C2E);stop-opacity:0"/><stop offset=".2" style="stop-color:var(--fig-ground,#2C2C2E)"/><stop offset=".8" style="stop-color:var(--fig-ground,#2C2C2E)"/><stop offset="1" style="stop-color:var(--fig-ground,#2C2C2E);stop-opacity:0"/></linearGradient>`
    + `</defs>`;
}

function propMarkup(p) {
  if (!p) return '';
  if (p.t === 'line') return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke-width="${p.w ?? 4}" stroke-linecap="round" class="fig-prop-s"${p.op ? ` opacity="${p.op}"` : ''}/>`;
  if (p.t === 'rect') return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${p.r ?? 2}" class="fig-prop-f"${p.op ? ` opacity="${p.op}"` : ''}/>`;
  if (p.t === 'circle') return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" class="fig-prop-f"${p.op ? ` opacity="${p.op}"` : ''}/>`;
  if (p.t === 'path') return `<path d="${p.d}" class="${p.fill ? 'fig-prop-f' : 'fig-prop-s'}" fill="${p.fill ? '' : 'none'}" stroke-width="${p.w ?? 3}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return '';
}

function hairPath(J, view) {
  const r = L.headR + 0.4;
  const c = J.head;
  const th = Math.atan2(c.y - J.neck.y, c.x - J.neck.x);
  let a1, a2;
  if (view === 'front') { a1 = th - 1.25; a2 = th + 1.25; } else { a1 = th + 0.3; a2 = th - 2.2; }
  const sx = c.x + r * Math.cos(a1), sy = c.y + r * Math.sin(a1);
  const ex = c.x + r * Math.cos(a2), ey = c.y + r * Math.sin(a2);
  const large = Math.abs(a1 - a2) > Math.PI ? 1 : 0;
  const sweep = a2 > a1 ? 1 : 0;
  // inner edge: slight curve toward centre for a natural hairline
  const mx = c.x + r * 0.35 * Math.cos(th), my = c.y + r * 0.35 * Math.sin(th);
  return `M${r2(sx)} ${r2(sy)}A${r} ${r} 0 ${large} ${sweep} ${r2(ex)} ${r2(ey)}Q${r2(mx)} ${r2(my)} ${r2(sx)} ${r2(sy)}Z`;
}

// tether: a rope/towel from a fixed point to a moving joint, e.g. { x, y, joint:'handN', w }
function tetherMarkup(t, J, i) {
  const p = J[t.joint] || J.handN;
  return `<line data-k="teth${i}" x1="${t.x}" y1="${t.y}" x2="${r2(p.x)}" y2="${r2(p.y)}" stroke-width="${t.w ?? 3}" stroke-linecap="round" class="fig-prop-s"/>`;
}

function attachGeom(a, J) {
  const p = J[a.joint] || J.handN;
  return { x: p.x + (a.dx || 0), y: p.y + (a.dy || 0) };
}
function attachMarkup(a, J, i) {
  const g = attachGeom(a, J);
  if (a.t === 'circle') return `<circle data-k="att${i}" class="fig-att" cx="${r2(g.x)}" cy="${r2(g.y)}" r="${a.r || 6}"/>`;
  return `<rect data-k="att${i}" class="fig-att" x="${r2(g.x)}" y="${r2(g.y)}" width="${a.w || 12}" height="${a.h || 12}" rx="${a.r ?? 3}"/>`;
}

const fitCache = new Map();
/** Square viewBox tightly framing the whole motion of an animation (used for small figures). */
export function fitBox(anim) {
  if (fitCache.has(anim)) return fitCache.get(anim);
  let minX = Infinity, maxX = -Infinity, minY = Infinity;
  for (let i = 0; i <= 16; i++) {
    const J = solve(poseAt(anim, i / 16), anim.view || 'side', anim.pin);
    for (const k in J) { minX = Math.min(minX, J[k].x); maxX = Math.max(maxX, J[k].x); minY = Math.min(minY, J[k].y); }
  }
  for (const p of anim.props || []) {
    if (p.t === 'line') { minX = Math.min(minX, p.x1, p.x2); maxX = Math.max(maxX, p.x1, p.x2); minY = Math.min(minY, p.y1, p.y2); }
    if (p.t === 'rect') { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x + p.w); minY = Math.min(minY, p.y); }
  }
  minX -= 12; maxX += 12; minY -= 12;
  const maxY = GROUND + 8;
  const side = Math.min(200, Math.max(maxX - minX, maxY - minY, 96));
  const cx = (minX + maxX) / 2;
  // whole motion always inside the box; spare height goes mostly above the figure (keeps the ground low in frame)
  const spare = Math.max(0, side - (maxY - minY));
  const y0 = Math.max(0, Math.min(minY - spare * 0.7, 200 - side));
  const box = `${r2(cx - side / 2)} ${r2(y0)} ${r2(side)} ${r2(side)}`;
  fitCache.set(anim, box);
  return box;
}

/** Full static markup (used by figureThumb and as the initial DOM of createFigure). */
function buildMarkup(anim, pose, { id, size, zones, ground, cls = '', fit = false }) {
  const view = anim.view || 'side';
  const J = solve(pose, view, anim.pin);
  J.headBase = headBase(J);
  const b = `url(#${id}b)`, a = `url(#${id}a)`;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" class="fig ${cls}" viewBox="${fit ? fitBox(anim) : '0 0 200 200'}" width="${size}" height="${size}" aria-hidden="true" data-view="${view}">`);
  out.push(defsMarkup(id));
  if (ground) {
    const s = shadowOf(J, pose.lift);
    out.push(`<line class="fig-ground" x1="6" y1="${GROUND}" x2="194" y2="${GROUND}" stroke="url(#${id}g)" stroke-width="1.6"/>`);
    out.push(`<ellipse class="fig-shadow" data-k="shadow" cx="${r2(s.cx)}" cy="${GROUND + 0.5}" rx="${r2(s.rx)}" ry="4.5" fill="url(#${id}s)" opacity="${r2(s.op)}"/>`);
  }
  out.push(`<g class="fig-props">${(anim.props || []).map(propMarkup).join('')}${(anim.tethers || []).map((t, i) => tetherMarkup(t, J, i)).join('')}</g>`);
  const groups = { far: [], torso: [], near: [] };
  for (const [k, j1, j2, w, g, zone] of SEGS) {
    const p1 = J[j1], p2 = J[j2];
    const stroke = zones.has(zone) ? a : b;
    const [hx, hy] = HI(w);
    groups[g].push(
      `<line data-k="${k}" x1="${r2(p1.x)}" y1="${r2(p1.y)}" x2="${r2(p2.x)}" y2="${r2(p2.y)}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`
      + `<line class="fig-hi" data-k="${k}~" x1="${r2(p1.x + hx)}" y1="${r2(p1.y + hy)}" x2="${r2(p2.x + hx)}" y2="${r2(p2.y + hy)}" stroke-width="${r2(w * 0.3)}" stroke-linecap="round"/>`);
  }
  const dot = (k, j, r, fill, extra = '') => `<circle data-k="${k}" cx="${r2(J[j].x)}" cy="${r2(J[j].y)}" r="${r}" fill="${fill}"${extra}/>`;
  groups.far.push(dot('hF', 'handF', 4.4, b), dot('eF', 'elbowF', 2.3, 'var(--fig-joint,#000)', ' class="fig-joint"'), dot('kF', 'kneeF', 2.5, 'var(--fig-joint,#000)', ' class="fig-joint"'));
  const hipFill = zones.has('hipdot') ? a : b;
  groups.torso.splice(1, 0, dot('hip', 'hip', 7.5, hipFill));
  groups.near.push(dot('kN', 'kneeN', 2.5, 'var(--fig-joint,#000)', ' class="fig-joint"'));
  // near arm drawn after near leg (already), then hand + elbow dot
  groups.near.push(dot('hN', 'handN', 4.4, b), dot('eN', 'elbowN', 2.3, 'var(--fig-joint,#000)', ' class="fig-joint"'));
  const farOp = view === 'front' ? 1 : 0.45;
  out.push(`<g class="fig-far" opacity="${farOp}">${groups.far.join('')}</g>`);
  out.push(`<g class="fig-torso">${groups.torso.join('')}</g>`);
  out.push(`<g class="fig-near">${groups.near.join('')}</g>`);
  out.push(`<circle data-k="head" cx="${r2(J.head.x)}" cy="${r2(J.head.y)}" r="${L.headR}" fill="url(#${id}h)"/>`);
  out.push(`<path data-k="hair" class="fig-hair" d="${hairPath(J, view)}"/>`);
  for (let i = 0; i < (anim.attach || []).length; i++) out.push(attachMarkup(anim.attach[i], J, i));
  out.push(`<g class="fig-ctl" opacity="0"><circle cx="100" cy="100" r="20" fill="rgba(0,0,0,.55)"/><path d="M94 90v20l17-10z" fill="#fff"/></g>`);
  out.push(`</svg>`);
  return out.join('');
}

/** → SVG markup string of the static pose at thumbT (the exercise "image"). */
export function figureThumb(animId, { size = 72, highlight = [], fit = true } = {}) {
  const anim = getAnim(animId);
  const id = `fgt${++idSeq}`;
  return buildMarkup(anim, poseAt(anim, thumbTime(anim)), { id, size, zones: zonesFor(highlight), ground: true, cls: 'fig-thumb', fit });
}

// ----------------------------------------------------------------------
// Live figures: shared rAF loop, IntersectionObserver gating
// ----------------------------------------------------------------------

const live = new Set();
let rafId = 0;
let lastTs = 0;
let io = null;

function loop(ts) {
  rafId = 0;
  const dt = lastTs ? Math.min(100, Math.max(0, ts - lastTs)) : 16;
  lastTs = ts;
  const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
  let any = false;
  for (const f of live) {
    if (!f._playing) continue;
    any = true;
    if (visible && f._inView) f._advance(dt);
  }
  if (any) rafId = requestAnimationFrame(loop);
  else lastTs = 0;
}
function kick() {
  if (!rafId && typeof requestAnimationFrame === 'function') { lastTs = 0; rafId = requestAnimationFrame(loop); }
}
function observer() {
  if (io || typeof IntersectionObserver === 'undefined') return io;
  io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.target.__fig) e.target.__fig._inView = e.isIntersecting;
  }, { rootMargin: '40px' });
  return io;
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** opts: {size=240, autoplay=true, speed=1, highlight=[], ground=true, controls=false}
 *  → { el, play(), pause(), toggle(), seek(t01), setAnim(animId), setSpeed(x), setHighlight(muscles), destroy(), get playing() } */
export function createFigure(container, animId, opts = {}) {
  const size = opts.size ?? 240;
  const ground = opts.ground !== false;
  const controls = !!opts.controls;
  const fit = opts.fit ?? size <= 120;
  let speed = num(opts.speed, 1);
  let highlight = opts.highlight || [];
  let anim = getAnim(animId);
  let t = 0;
  let ms = 0;
  const id = `fg${++idSeq}`;

  const host = document.createElement('div');
  const autoplay = opts.autoplay ?? !reducedMotion();
  const paintStatic = () => {
    t = autoplay ? 0 : thumbTime(anim);
    host.innerHTML = buildMarkup(anim, poseAt(anim, t), { id, size, zones: zonesFor(highlight), ground, fit, cls: controls ? 'fig-live fig-controls' : 'fig-live' });
  };
  paintStatic();
  let el = host.firstChild;
  let nodes = {};
  const index = () => {
    nodes = {};
    for (const n of el.querySelectorAll('[data-k]')) nodes[n.getAttribute('data-k')] = n;
  };
  index();

  const api = {
    _playing: false,
    _inView: typeof IntersectionObserver === 'undefined',
    _advance(dt) {
      t += (dt * speed) / (anim.dur || 2000);
      if (t >= 1) t -= Math.floor(t);
      ms += dt * speed;
      draw();
    },
  };

  function draw() {
    const pose = poseAt(anim, t);
    if (anim.hold && api._playing) {
      const s = Math.sin((2 * Math.PI * ms) / 3500);
      pose.ch += 1.2 * s;
      pose.hd += 0.8 * s;
    }
    const J = solve(pose, anim.view || 'side', anim.pin);
    J.headBase = headBase(J);
    for (const [k, j1, j2, w] of SEGS) {
      const n = nodes[k], hn = nodes[k + '~'];
      const p1 = J[j1], p2 = J[j2];
      if (n) { n.setAttribute('x1', r2(p1.x)); n.setAttribute('y1', r2(p1.y)); n.setAttribute('x2', r2(p2.x)); n.setAttribute('y2', r2(p2.y)); }
      if (hn) {
        const [hx, hy] = HI(w);
        hn.setAttribute('x1', r2(p1.x + hx)); hn.setAttribute('y1', r2(p1.y + hy)); hn.setAttribute('x2', r2(p2.x + hx)); hn.setAttribute('y2', r2(p2.y + hy));
      }
    }
    const setC = (k, j) => { const n = nodes[k]; if (n) { n.setAttribute('cx', r2(J[j].x)); n.setAttribute('cy', r2(J[j].y)); } };
    const hair = nodes.hair;
    if (hair) hair.setAttribute('d', hairPath(J, anim.view || 'side'));
    (anim.tethers || []).forEach((tt, i) => {
      const n = nodes['teth' + i], p = J[tt.joint] || J.handN;
      if (n) { n.setAttribute('x2', r2(p.x)); n.setAttribute('y2', r2(p.y)); }
    });
    (anim.attach || []).forEach((a, i) => {
      const n = nodes['att' + i];
      if (!n) return;
      const g = attachGeom(a, J);
      if (a.t === 'circle') { n.setAttribute('cx', r2(g.x)); n.setAttribute('cy', r2(g.y)); } else { n.setAttribute('x', r2(g.x)); n.setAttribute('y', r2(g.y)); }
    });
    setC('hF', 'handF'); setC('eF', 'elbowF'); setC('kF', 'kneeF'); setC('kN', 'kneeN'); setC('hN', 'handN'); setC('eN', 'elbowN'); setC('hip', 'hip'); setC('head', 'head');
    const sh = nodes.shadow;
    if (sh) {
      const s = shadowOf(J, pose.lift);
      sh.setAttribute('cx', r2(s.cx)); sh.setAttribute('rx', r2(s.rx)); sh.setAttribute('opacity', r2(s.op));
    }
  }

  function wire() {
    el.__fig = api;
    if (controls || reducedMotion()) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => obj.toggle());
    }
    const o = observer();
    if (o) o.observe(el);
    const ctl = el.querySelector('.fig-ctl');
    if (ctl) ctl.setAttribute('opacity', controls && !api._playing ? '1' : '0');
  }
  function paintCtl() {
    const ctl = el.querySelector('.fig-ctl');
    if (ctl) ctl.setAttribute('opacity', controls && !api._playing ? '1' : '0');
    el.classList.toggle('is-playing', api._playing);
  }
  function rebuild() {
    const parent = el.parentNode, next = el.nextSibling;
    const o = observer();
    if (o) o.unobserve(el);
    const keepT = t;
    host.innerHTML = buildMarkup(anim, poseAt(anim, keepT), { id, size, zones: zonesFor(highlight), ground, fit, cls: controls ? 'fig-live fig-controls' : 'fig-live' });
    const nel = host.firstChild;
    if (parent) parent.insertBefore(nel, next);
    el.remove();
    el = nel;
    obj.el = el;
    index();
    wire();
    paintCtl();
    draw();
  }

  const obj = {
    el,
    play() { api._playing = true; live.add(api); paintCtl(); kick(); },
    pause() { api._playing = false; paintCtl(); draw(); },
    toggle() { if (api._playing) obj.pause(); else obj.play(); },
    seek(t01) { t = num(t01, 0); t -= Math.floor(t); draw(); },
    setAnim(nid) { anim = getAnim(nid); t = 0; ms = 0; rebuild(); },
    setSpeed(x) { speed = Math.max(0.05, num(x, 1)); },
    setHighlight(m) { highlight = m || []; rebuild(); },
    destroy() {
      api._playing = false;
      live.delete(api);
      if (io) io.unobserve(el);
      el.remove();
    },
    get playing() { return api._playing; },
  };
  wire();
  if (container) container.appendChild(el);
  if (autoplay) obj.play();
  paintCtl();
  return obj;
}
