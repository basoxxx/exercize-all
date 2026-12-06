// poses.js (P2): base poses + keyframe animations for every exercise.
// Angle convention (see SPEC §4.1): 0 = down, 90 = +x (the athlete faces +x), 180 = up, −90 = −x.

export const BASES = {
  stand:  {sp:180,ch:180,hd:180, uaN:0,faN:0,uaF:0,faF:0, thN:0,shN:0,ftN:90, thF:0,shF:0,ftF:90, x:100, lift:0},
  plank:  {sp:107,ch:107,hd:112, uaN:0,faN:0,uaF:0,faF:0, thN:-73,shN:-73,ftN:10, thF:-73,shF:-73,ftF:10, x:100, lift:0},
  forearm:{sp:98,ch:98,hd:102,  uaN:0,faN:90,uaF:0,faF:90, thN:-82,shN:-82,ftN:10, thF:-82,shF:-82,ftF:10, x:100, lift:0},
  quad:   {sp:90,ch:90,hd:100,  uaN:0,faN:0,uaF:0,faF:0, thN:0,shN:-90,ftN:-90, thF:0,shF:-90,ftF:-90, x:100, lift:0},
  prone:  {sp:90,ch:90,hd:90,   uaN:90,faN:90,uaF:90,faF:90, thN:-90,shN:-90,ftN:-90, thF:-90,shF:-90,ftF:-90, x:100, lift:0},
  supine: {sp:-90,ch:-90,hd:-90, uaN:90,faN:90,uaF:90,faF:90, thN:90,shN:90,ftN:180, thF:90,shF:90,ftF:180, x:100, lift:0},
  hook:   {sp:-90,ch:-90,hd:-90, uaN:90,faN:90,uaF:90,faF:90, thN:135,shN:45,ftN:90, thF:135,shF:45,ftF:90, x:100, lift:0},
  sit:    {sp:180,ch:180,hd:180, uaN:20,faN:60,uaF:20,faF:60, thN:90,shN:90,ftN:180, thF:90,shF:90,ftF:180, x:100, lift:0},
  hang:   {sp:180,ch:180,hd:180, uaN:180,faN:180,uaF:180,faF:180, thN:0,shN:0,ftN:60, thF:0,shF:0,ftF:60, x:100, lift:0},
  frontStand: {sp:180,ch:180,hd:180, uaN:8,faN:4,uaF:-8,faF:-4, thN:3,shN:0,ftN:20, thF:-3,shF:0,ftF:-20, x:100, lift:0},
};

// ---------- tiny pose solver (keeps planted hands/feet still) ----------
// Mirrors the FK of figure.js (side view, no offsets). Used at module load to derive limb angles
// from contact constraints, so frames are authored as "where hands/feet are" rather than raw angles.
const SEG = { sp: 22, ch: 24, ua: 24, fa: 22, th: 36, sh: 34, ft: 12 };
const RADS = Math.PI / 180;
function fk(P) {
  const J = { hip: [0, 0] };
  const at = (p, l, a) => [p[0] + l * Math.sin(a * RADS), p[1] + l * Math.cos(a * RADS)];
  J.waist = at(J.hip, SEG.sp, P.sp); J.neck = at(J.waist, SEG.ch, P.ch);
  for (const s of ['N', 'F']) {
    J['elbow' + s] = at(J.neck, SEG.ua, P['ua' + s]); J['hand' + s] = at(J['elbow' + s], SEG.fa, P['fa' + s]);
    J['knee' + s] = at(J.hip, SEG.th, P['th' + s]); J['ankle' + s] = at(J['knee' + s], SEG.sh, P['sh' + s]);
    J['toe' + s] = at(J['ankle' + s], SEG.ft, P['ft' + s]);
  }
  return J;
}
/** Damped least squares: adjust `free` keys of pose p so that every constraint
 *  {j, rel='hip', dx?, dy?} (J[j] − J[rel] = (dx,dy)) holds, staying close to p. → new pose (rounded). */
function fit(p, cons, free) {
  const q = { ...p };
  const res = () => {
    const J = fk(q), r = [];
    for (const c of cons) {
      const a = J[c.j], b = J[c.rel || 'hip'];
      if (c.dx !== undefined) r.push(a[0] - b[0] - c.dx);
      if (c.dy !== undefined) r.push(a[1] - b[1] - c.dy);
    }
    for (const k of free) r.push((q[k] - p[k]) * 0.02);
    return r;
  };
  for (let it = 0; it < 60; it++) {
    const r0 = res();
    if (r0.slice(0, r0.length - free.length).every((v) => Math.abs(v) < 0.02)) break;
    const Jm = free.map((k) => { const v = q[k]; q[k] = v + 0.01; const r1 = res(); q[k] = v; return r1.map((x, i) => (x - r0[i]) / 0.01); });
    const n = free.length, A = [], g = [];
    for (let i = 0; i < n; i++) {
      A.push(free.map((_, j) => Jm[i].reduce((s2, x, m) => s2 + x * Jm[j][m], 0) + (i === j ? 1e-3 : 0)));
      g.push(-Jm[i].reduce((s2, x, m) => s2 + x * r0[m], 0));
    }
    for (let i = 0; i < n; i++) { // gaussian elimination
      let piv = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[piv][i])) piv = k;
      [A[i], A[piv]] = [A[piv], A[i]]; [g[i], g[piv]] = [g[piv], g[i]];
      for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let m = i; m < n; m++) A[k][m] -= f * A[i][m]; g[k] -= f * g[i]; }
    }
    const d = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { let s2 = g[i]; for (let m = i + 1; m < n; m++) s2 -= A[i][m] * d[m]; d[i] = s2 / A[i][i]; }
    free.forEach((k, i) => { q[k] += Math.max(-20, Math.min(20, d[i])); });
  }
  for (const k of free) q[k] = Math.round(q[k] * 10) / 10;
  return q;
}
const angOf = (dx, dy) => Math.atan2(dx, dy) / RADS;
/** Analytic 2-link IK from point a to point b. side: 'back' (joint toward −x), 'front' (+x), 'up' (−y), 'down' (+y).
 *  → [a1, a2] absolute segment angles. Unreachable targets are clamped (limb straight toward b). */
function ik(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.min(l1 + l2 - 1e-6, Math.max(Math.abs(l1 - l2) + 1e-6, Math.hypot(dx, dy)));
  const base = angOf(dx, dy);
  const al = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) / RADS;
  const cand = [base + al, base - al].map((a1) => {
    const e = [a[0] + l1 * Math.sin(a1 * RADS), a[1] + l1 * Math.cos(a1 * RADS)];
    return { a1, e, a2: angOf(b[0] - e[0], b[1] - e[1]) };
  });
  const bend = (c) => (((c.a2 - c.a1) % 360) + 540) % 360 - 180; // + = elbow-type flexion, − = knee-type
  const score = { back: (c) => c.e[0], front: (c) => -c.e[0], up: (c) => c.e[1], down: (c) => -c.e[1], elbow: (c) => -bend(c), knee: (c) => bend(c) }[side];
  const c = score(cand[0]) <= score(cand[1]) ? cand[0] : cand[1];
  return [r1(c.a1), r1(c.a2)];
}
const r1 = (v) => Math.round(v * 10) / 10;
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
/** Build `n+1` keyframes of a 0→1 motion: pose(u) returns a full pose; frame times follow `ease` on u. */
function sweep(pose, n, t0 = 0, t1 = 1, ease = 'linear') {
  const out = [];
  for (let i = 0; i <= n; i++) out.push({ t: +(t0 + ((t1 - t0) * i) / n).toFixed(4), p: pose(i / n), ease });
  return out;
}
const smooth = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u);
const ALLK = ['sp', 'ch', 'hd', 'uaN', 'faN', 'uaF', 'faF', 'thN', 'shN', 'ftN', 'thF', 'shF', 'ftF'];
const lerpP = (a, b, u) => Object.fromEntries(ALLK.map((k) => [k, (a[k] ?? 0) + ((b[k] ?? a[k] ?? 0) - (a[k] ?? 0)) * u]));
const ARMS = ['uaN', 'faN', 'uaF', 'faF'];
const LEGS = ['thN', 'shN', 'ftN', 'thF', 'shF', 'ftF'];

/** Loop frames for one rep: pose(u), u = 0 start → 1 end of the movement. The first part of the cycle (`out`)
 *  goes 0→1 (e.g. the slow lowering), a short pause, then 1→0 faster. */
function rep(pose, { out = 0.52, pause = 0.06, n = 6, endPause = 0.04 } = {}) {
  const f = [];
  for (let i = 0; i <= n; i++) f.push({ t: +((out * i) / n).toFixed(4), p: pose(smooth(i / n)), ease: 'linear' });
  const back = out + pause, end = 1 - endPause;
  for (let i = 0; i <= n; i++) f.push({ t: +(back + ((end - back) * i) / n).toFixed(4), p: pose(smooth(1 - i / n)), ease: 'linear' });
  return unwrap(f);
}
/** Make every angle continuous between consecutive frames (no 360° spins from ±180 wrap-around). */
function unwrap(frames) {
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].p, b = frames[i].p = { ...frames[i].p };
    for (const k of ALLK) if (typeof a[k] === 'number' && typeof b[k] === 'number') { while (b[k] - a[k] > 180) b[k] -= 360; while (b[k] - a[k] < -180) b[k] += 360; }
  }
  return frames;
}
/** Bisection for f(x) = 0 on [a,b]. */
function root(f, a, b) {
  let fa = f(a);
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2, fm = f(m); if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; }
  return (a + b) / 2;
}
/** Push-up family: rigid body pivoting on `pivot` (toes or knees); hands planted at height `dy` relative to
 *  the pivot (negative = higher, e.g. on a chair), directly under the shoulders at the top; chest stops `gap`
 *  above the hands at the bottom; `hx` shifts the hands forward (+) / back (−) of the shoulders. */
function pushup(o = {}) {
  const { pivot = 'toeN', dy = 0, gap = 9, hx = 0, hd = 5, legs = (th) => ({ thN: th, shN: th, ftN: 10, thF: th, shF: th, ftF: 10 }) } = o;
  const body = (th, arms) => ({ sp: th, ch: th, hd: th + hd, ...legs(th - 180), ...arms });
  const rel = (P, j, k) => { const J = fk(P); return J[j][k] - J[pivot][k]; };
  const thTop = root((th) => rel(body(th, { uaN: 0, faN: 0, uaF: 0, faF: 0 }), 'handN', 1) - dy, 60, 140);
  const D = rel(body(thTop, { uaN: 0, faN: 0, uaF: 0, faF: 0 }), 'handN', 0) + hx;
  const thBot = root((th) => rel(body(th, {}), 'neck', 1) - (dy - gap), 60, 140);
  const cache = new Map();
  const gen = (u) => {
    const key = u.toFixed(4);
    if (cache.has(key)) return cache.get(key);
    const th = thTop + (thBot - thTop) * u;
    const P = body(th, {});
    const J = fk(P);
    const hand = add(J[pivot], [D, dy]);
    const [ua, fa] = ik(J.neck, hand, SEG.ua, SEG.fa, 'elbow');
    const out = { ...P, uaN: ua, faN: fa, uaF: ua, faF: fa };
    cache.set(key, out);
    return out;
  };
  gen.D = D;
  return gen;
}

/** Glute bridge: shoulders + head stay on the floor, feet planted; hips rise by `H(u)` until shoulders–hips–knees
 *  form one line. `single`: the free (far) leg extends in line with its thigh. */
function bridge(single = false) {
  const neck = [0, 171], HTOP = 16;
  const hipAt = (H) => { const y = 172 - H; return [neck[0] + Math.sqrt(46 * 46 - (y - neck[1]) ** 2), y]; };
  const hT = hipAt(HTOP), dirT = [(hT[0] - neck[0]) / 46, (hT[1] - neck[1]) / 46];
  const kT = [hT[0] + 36 * dirT[0], hT[1] + 36 * dirT[1]];
  const ankY = 176, c = (ankY - kT[1]) / 34;
  const ank = [kT[0] + 34 * Math.sqrt(1 - c * c), 0]; // shin slightly forward of vertical at the top
  ank[1] = kT[1] + Math.sqrt(34 * 34 - (ank[0] - kT[0]) ** 2);
  return (u) => {
    const H = 0.5 + (HTOP - 0.5) * u;
    const hip = hipAt(H);
    const t = angOf(neck[0] - hip[0], neck[1] - hip[1]);
    const [th, sh] = ik(hip, ank, SEG.th, SEG.sh, 'up');
    const P = { sp: r1(t), ch: r1(t), hd: -90, uaN: 90, faN: 90, uaF: 90, faF: 90, thN: th, shN: sh, ftN: 90, thF: th, shF: sh, ftF: 90 };
    if (single) Object.assign(P, { thF: th, shF: th - 4 * (1 - u), ftF: th + 30 });
    return P;
  };
}

/** Split stance (side view): front ankle at (0,176) planted, hip sinks straight down from `top` to `bot` (y) at x = hipX.
 *  `back(u)` → {ankle:[x,y], ft} of the rear foot (planted toes or instep on a bench). Torso stays tall. */
function splitStance({ hipX = -31, top = 116, bot = 142, back, lean = 0, arms = { uaN: 6, faN: 14, uaF: 6, faF: 14 } }) {
  return (u) => {
    const hip = [hipX, top + (bot - top) * u];
    const [thN, shN] = ik(hip, [0, 176], SEG.th, SEG.sh, 'knee');
    const b = back(u);
    const [thF, shF] = ik(hip, b.ankle, SEG.th, SEG.sh, 'knee');
    const sp = 180 - lean * u;
    return { sp, ch: sp, hd: 180, ...arms, thN, shN, ftN: 90, thF, shF, ftF: r1(b.ft) };
  };
}
const toeBack = (toeX, ft0, ft1) => (u) => {
  const ft = ft0 + (ft1 - ft0) * u;
  return { ft, ankle: [toeX - SEG.ft * Math.sin(ft * RADS), 177 - SEG.ft * Math.cos(ft * RADS)] };
};

/** Wall push-up: straight body leaning from the toes, hands fixed on the wall at `hand` (relative to the near toe). */
function wallPush(hand = [68, -86]) {
  const body = (th) => ({ sp: th, ch: th, hd: th + 4, thN: th - 180, shN: th - 180, ftN: 90, thF: th - 180, shF: th - 180, ftF: 90 });
  const rel = (th) => { const J = fk(body(th)); return [J.neck[0] - J.toeN[0], J.neck[1] - J.toeN[1]]; };
  const thTop = root((th) => { const n = rel(th); return Math.hypot(hand[0] - n[0], hand[1] - n[1]) - 45; }, 120, 179);
  const thBot = root((th) => hand[0] - rel(th)[0] - 13, 120, 179);
  return (u) => {
    const th = thTop + (thBot - thTop) * u;
    const P = body(th), J = fk(P);
    const [ua, fa] = ik(J.neck, add(J.toeN, hand), SEG.ua, SEG.fa, 'elbow');
    return { ...P, uaN: ua, faN: fa, uaF: ua, faF: fa };
  };
}

/** Rigid body (heels planted) rotating about the near ankle; hands fixed at `hand` (relative to the ankle).
 *  The pose at u is found by scanning body angles from `th0` toward `th1` for the first one where the
 *  shoulder–hand distance equals d(u). `legs(th)` maps the spine angle to leg/foot angles. */
function leanRow({ hand, th0, th1, dBot = 45, dTop = 15, legs, side = 'elbow', hd = 0 }) {
  const body = (th) => ({ sp: th, ch: th, hd: th + hd, ...legs(th) });
  const dist = (th) => { const J = fk(body(th)); return Math.hypot(J.ankleN[0] + hand[0] - J.neck[0], J.ankleN[1] + hand[1] - J.neck[1]); };
  const solveTh = (d) => {
    const n = 400;
    for (let i = 0; i < n; i++) {
      const a = th0 + ((th1 - th0) * i) / n, b = th0 + ((th1 - th0) * (i + 1)) / n;
      if ((dist(a) - d) * (dist(b) - d) <= 0) return root((x) => dist(x) - d, a, b);
    }
    return th1;
  };
  return (u) => {
    const P = body(solveTh(dBot + (dTop - dBot) * u)), J = fk(P);
    const [ua, fa] = ik(J.neck, add(J.ankleN, hand), SEG.ua, SEG.fa, side);
    return { ...P, uaN: ua, faN: fa, uaF: ua, faF: fa };
  };
}

// ---------- props (drawn behind the figure) ----------
const G = 180;
/** Chair seen from the side. x = seat left edge, seat at height h above the floor; backrest on the `back` side. */
function chair(x, h = 36, back = 'left', w = 30) {
  const sy = G - h;
  const bx = back === 'left' ? x + 2 : x + w - 2;
  const out = [
    { t: 'rect', x, y: sy - 2, w, h: 5, r: 2 },
    { t: 'line', x1: x + 3, y1: sy, x2: x + 3, y2: G, w: 3 },
    { t: 'line', x1: x + w - 3, y1: sy, x2: x + w - 3, y2: G, w: 3 },
  ];
  if (back) out.push({ t: 'line', x1: bx, y1: sy, x2: bx, y2: sy - 34, w: 3.5 });
  return out;
}
const wall = (x, side = 'right') => [{ t: 'rect', x: side === 'right' ? x : x - 14, y: 26, w: 14, h: G - 26, r: 1 }];
const bar = (y = 32) => [{ t: 'line', x1: 52, y1: y, x2: 148, y2: y, w: 4 }, { t: 'line', x1: 52, y1: y - 6, x2: 52, y2: y + 6, w: 3 }, { t: 'line', x1: 148, y1: y - 6, x2: 148, y2: y + 6, w: 3 }];
const backpack = (joint = 'handN') => ({ joint, t: 'rect', w: 15, h: 17, dx: -7.5, dy: -1, r: 4 });

// ---------- shared poses ----------
const ARMS_TEMPLES = { uaN: -150, faN: -20, uaF: -150, faF: -20 };
const GUARD = { uaN: 25, faN: 150, uaF: 25, faF: 150 }; // standing, hands in front of chest

const PU = {
  std: pushup({ gap: 10 }),
  wide: pushup({ gap: 10, hx: 3 }),
  diamond: pushup({ gap: 12, hx: -5 }),
  knee: pushup({ pivot: 'kneeN', dy: 2, gap: 13, legs: (th) => ({ thN: th, shN: -100, ftN: -150, thF: th, shF: -100, ftF: -150 }) }),
  incline: pushup({ dy: -39, gap: 16, hx: 5 }),
  decline: pushup({ dy: 42, gap: 19, hd: 18, legs: (th) => ({ thN: th, shN: th, ftN: th + 90, thF: th, shF: th, ftF: th + 90 }) }),
};

/** Burpee keyframes with the hands planted from the squat-down until the feet are back under the body:
 *  the root x of every hands-down pose is solved so that the near hand stays at the same floor spot. */
function burpeeFrames(full) {
  const S = { ...BASES.stand };
  const lowY = (P) => { const J = fk(P); return Math.max(J.handN[1] + 3, J.toeN[1] + 3, J.ankleN[1] + 4, J.kneeN[1] + 5); };
  // crouch: hands on the floor just in front of the feet
  const crouchBase = { ...S, sp: 128, ch: 118, hd: 124, thN: 108, shN: -30, ftN: 90, thF: 108, shF: -30, ftF: 90 };
  const Jc = fk(crouchBase), floorC = Jc.ankleN[1] + 4;
  const handC = [Jc.ankleN[0] + 20, floorC - 3];
  const [cua, cfa] = ik(Jc.neck, handC, SEG.ua, SEG.fa, 'elbow');
  const crouch = { ...crouchBase, uaN: cua, faN: cfa, uaF: cua, faF: cfa };
  const plank = { ...BASES.plank };
  const PU0 = PU.std(0);
  const xStand = 92, xC = xStand; // feet do not move between stand and crouch (same leg root)
  const handX = (P, x) => fk(P).handN[0] + x;
  const hx = handX(crouch, xC);
  const at = (P) => ({ ...P, x: +(hx - fk(P).handN[0]).toFixed(2) });
  void lowY;
  // jump the feet back/in: body angles blend, shoulders stay over the planted hands, feet slightly airborne mid-way
  const rel = (P) => { const J = fk(P); return [J.handN[0] - J.neck[0], J.handN[1] - J.neck[1]]; };
  const rc = rel(crouch), rp = rel(PU0);
  const hop = (A, B, ra, rb, t0, t1, n = 3) => {
    const out = [];
    for (let i = 1; i < n; i++) {
      const u = i / n, P = lerpP(A, B, u), tk = Math.sin(Math.PI * u);
      P.sp -= 26 * tk; P.ch -= 26 * tk; P.hd -= 20 * tk; // hips pop up while the legs travel
      // hands are the support: keep the feet airborne by swinging the shins back if they would touch down
      let J = fk(P);
      const floor = J.handN[1];
      for (const sd of ['N', 'F']) {
        let k = 0;
        while (k++ < 40 && fk(P)['toe' + sd][1] > floor - 7) { P['sh' + sd] -= 4; P['ft' + sd] = P['sh' + sd] + 70; }
      }
      J = fk(P);
      if (J.kneeN[1] > floor - 4) { P.thN = P.thF = P.thN + 12; }
      out.push({ t: +(t0 + ((t1 - t0) * i) / n).toFixed(4), p: at(P), ease: 'linear' });
    }
    out.push({ t: t1, p: at(B), ease: 'linear' });
    return out;
  };
  const tC = full ? 0.12 : 0.15, tP = full ? 0.22 : 0.3, tP2 = full ? 0.44 : 0.45, tC2 = full ? 0.55 : 0.62;
  const f = [{ t: 0, p: { ...S, x: xStand } }, { t: tC, p: at(crouch) }, ...hop(crouch, PU0, rc, rp, tC, tP)];
  if (full) for (let i = 1; i <= 6; i++) { const u = i <= 3 ? i / 3 : (6 - i) / 3; f.push({ t: +(tP + ((tP2 - tP) * i) / 6).toFixed(4), p: at(PU.std(smooth(u))), ease: 'linear' }); }
  else f.push({ t: tP2, p: at(PU0) });
  f.push(...hop(PU0, crouch, rp, rc, tP2, tC2));
  if (full) {
    f.push({ t: 0.7, p: { ...S, x: xStand, sp: 176, thN: 2, shN: -2, ftN: 40, thF: 2, shF: -2, ftF: 40, uaN: 150, faN: 160, uaF: 150, faF: 160 }, ease: 'out' });
    f.push({ t: 0.78, p: { ...S, x: xStand, sp: 180, thN: 4, shN: -2, ftN: 30, thF: 4, shF: -2, ftF: 30, uaN: 165, faN: 172, uaF: 165, faF: 172, lift: 12 }, ease: 'out' });
    f.push({ t: 0.88, p: { ...S, x: xStand, sp: 172, ch: 174, thN: 30, shN: -12, thF: 30, shF: -12, uaN: 30, faN: 50, uaF: 30, faF: 50 }, ease: 'in' });
  } else {
    f.push({ t: 0.82, p: { ...S, x: xStand } });
  }
  void plank;
  return f;
}

/** Side lunge (front view): both feet planted `w` either side of the start; the hips shift toward the near
 *  (screen-right) foot and sink while the far leg stays long. Front-view hips sit ±8 from the root. */
function sideLunge() {
  const w = 44, ank = { N: [w, 0], F: [-w, 0] };
  const at = (u) => [26 * u, -59 + 25 * u]; // hip root relative to the stance centre (y up = −)
  return (u) => {
    const h = at(u);
    const [thN, shN] = ik([h[0] + 8, h[1]], ank.N, SEG.th, SEG.sh, 'front');
    const [thF, shF] = ik([h[0] - 8, h[1]], ank.F, SEG.th, SEG.sh, 'back');
    return { sp: 180 - 4 * u, ch: 180 - 2 * u, hd: 180, thN, shN, ftN: 40, thF, shF, ftF: -40, uaN: 18 + 4 * u, faN: -95 + 5 * u, uaF: -18 + 4 * u, faF: 95 + 5 * u };
  };
}
/** Mountain climber: hips and hands fixed in the top push-up position; each knee drives toward the chest with
 *  the foot hovering ~9 units above the floor, then returns to the same toe spot. */
function climberFrames() {
  const P0 = PU.std(0), J0 = fk(P0);
  const H0 = J0.handN, rel0 = (j) => [J0[j][0] - H0[0], J0[j][1] - H0[1]];
  const hipR = rel0('hip'), toeR = rel0('toeN'), ankR = rel0('ankleN');
  const tuckR = [hipR[0] - 8, hipR[1] + 16]; // ankle tucked under the hips (knee under the chest), relative to the hands
  // drive leg `d` (N/F), support leg `sp2` keeps its toes on the same spot; hips rise a little mid-drive so the knee clears the floor
  const pose = (d, s2) => {
    const sup = d === 'N' ? 'F' : 'N';
    const H = 11 * Math.sin(Math.PI * Math.min(1, s2 * 1.25)) + 3 * s2;
    const B = fit({ ...P0 }, [{ j: 'hip', rel: 'handN', dy: hipR[1] - H }, { j: 'toe' + sup, rel: 'handN', dx: toeR[0], dy: toeR[1] }],
      ['sp', 'ch', 'uaN', 'faN', 'th' + sup, 'sh' + sup]);
    B.ch = B.ch; B.uaF = B.uaN; B.faF = B.faN;
    const J = fk(B), hand = J.handN;
    const lift = 10 * Math.sin(Math.PI * Math.min(1, s2 * 1.4));
    const ank = [hand[0] + ankR[0] + (tuckR[0] - ankR[0]) * s2, hand[1] + ankR[1] + (tuckR[1] - ankR[1]) * s2 - lift];
    const [th, sh] = ik(J.hip, ank, SEG.th, SEG.sh, 'knee');
    B['th' + d] = th; B['sh' + d] = sh; B['ft' + d] = 10 - 35 * s2;
    return B;
  };
  const seq = [0, 0.3, 0.6, 0.85, 1, 0.7, 0.35];
  const f = [];
  seq.forEach((s2, i) => f.push({ t: +((0.5 * i) / seq.length).toFixed(4), p: pose('N', s2), ease: 'linear' }));
  seq.forEach((s2, i) => f.push({ t: +(0.5 + (0.5 * i) / seq.length).toFixed(4), p: pose('F', s2), ease: 'linear' }));
  return unwrap(f);
}
/** Inchworm: feet planted; fold, then the hands walk out in alternating steps to a plank, hold, walk back, stand. */
function inchwormFrames() {
  const stand = { ...BASES.stand };
  const fold = { ...stand, sp: 24, ch: 12, hd: 8, thN: 4, shN: 0, ftN: 90, thF: 4, shF: 0, ftF: 90 };
  const pike = { ...stand, sp: 62, ch: 60, hd: 56, thN: -34, shN: -34, ftN: 40, thF: -34, shF: -34, ftF: 40 };
  const plank = { ...BASES.plank, ...pick(PU.std(0), ['sp', 'ch', 'hd', 'thN', 'shN', 'ftN', 'thF', 'shF', 'ftF']) };
  const bodyAt = (s) => (s < 0.5 ? lerpP(fold, pike, s * 2) : lerpP(pike, plank, s * 2 - 1));
  const rel = (P, j) => { const J = fk(P); return [J[j][0] - J.toeN[0], J[j][1] - J.toeN[1]]; };
  const target = (s) => rel(bodyAt(s), 'neck')[0] + 6 * (1 - s); // floor spot under (slightly ahead of) the shoulders
  const handX = (tau, ph) => { // stepped hand position + lift during a step (4 steps per hand)
    let from = target(0);
    for (let k = 0; k < 4; k++) {
      const a = ph + k * 0.22, b = a + 0.1, to = target(k === 3 ? 1 : Math.min(1, a + 0.25));
      if (tau < a) return [from, 0];
      if (tau <= b) { const v = (tau - a) / 0.1; return [from + (to - from) * smooth(v), 8 * Math.sin(Math.PI * v)]; }
      from = to;
    }
    return [from, 0];
  };
  const walk = (tau) => {
    const P = bodyAt(tau), J = fk(P), floor = J.toeN[1];
    const out = { ...P };
    for (const [sd, ph] of [['N', 0], ['F', 0.11]]) {
      const [x, lift] = handX(tau, ph);
      const [ua, fa] = ik(J.neck, [J.toeN[0] + x, floor - lift], SEG.ua, SEG.fa, 'elbow');
      out['ua' + sd] = ua; out['fa' + sd] = fa;
    }
    return out;
  };
  const f = [{ t: 0, p: stand }];
  const n = 20, t0 = 0.16, t1 = 0.44, t2 = 0.56, t3 = 0.84;
  f.push({ t: 0.14, p: walk(0) });
  for (let i = 0; i <= n; i++) f.push({ t: +(t0 + ((t1 - t0) * i) / n).toFixed(4), p: walk(i / n), ease: 'linear' });
  for (let i = 0; i <= n; i++) f.push({ t: +(t2 + ((t3 - t2) * i) / n).toFixed(4), p: walk(1 - i / n), ease: 'linear' });
  f.push({ t: 0.86, p: walk(0) });
  return unwrap(f);
}
/** Supine figure-4: the far (support) leg is pulled toward the chest with the hands behind the thigh; the near
 *  ankle lies across the far knee (shin horizontal, knee flexed ~90°, thigh opened toward the head). */
function figure4(u) {
  const thF = 136 + 22 * u, shF = 70 + 16 * u;
  const P = { ...BASES.hook, ch: -96 - 4 * u, hd: -98 - 6 * u, thF, shF, ftF: shF + 30, thN: thF + 20, shN: thF - 72, ftN: thF + 10 };
  const J = fk(P);
  const grab = [J.hip[0] + (J.kneeF[0] - J.hip[0]) * 0.75, J.hip[1] + (J.kneeF[1] - J.hip[1]) * 0.75 + 4];
  const [ua, fa] = ik(J.neck, grab, SEG.ua, SEG.fa, 'elbow');
  return { ...P, uaN: ua, faN: fa, uaF: ua, faF: fa };
}

/** @typedef Anim { view?, base, dur, mode?, hold?, pin?, props?, attach?, frames:[{t, p, ease?}], thumbT? } */
/** @type {Record<string, Anim>} */
export const ANIMS = {
  // ======================= shared =======================
  idle: { base: 'stand', dur: 3500, hold: true, frames: [{ t: 0, p: { uaN: 4, faN: 10, uaF: -4, faF: 4 } }] },

  walk: {
    base: 'stand', dur: 1100, mode: 'loop', pin: { joint: 'hip', x: 100 }, thumbT: 0,
    frames: [
      { t: 0, p: { sp: 178, ch: 178, thN: 24, shN: 14, ftN: 104, thF: -16, shF: -34, ftF: 60, uaN: -22, faN: -10, uaF: 22, faF: 42 }, ease: 'linear' },
      { t: 0.25, p: { sp: 178, ch: 178, thN: 2, shN: -4, ftN: 90, thF: 26, shF: -22, ftF: 70, uaN: 0, faN: 10, uaF: 0, faF: 14 }, ease: 'linear' },
      { t: 0.5, p: { sp: 178, ch: 178, thF: 24, shF: 14, ftF: 104, thN: -16, shN: -34, ftN: 60, uaF: -22, faF: -10, uaN: 22, faN: 42 }, ease: 'linear' },
      { t: 0.75, p: { sp: 178, ch: 178, thF: 2, shF: -4, ftF: 90, thN: 26, shN: -22, ftN: 70, uaF: 0, faF: 10, uaN: 0, faN: 14 }, ease: 'linear' },
    ],
  },

  run: {
    base: 'stand', dur: 760, mode: 'loop', pin: { joint: 'hip', x: 100 }, thumbT: 0,
    frames: [
      { t: 0, p: { sp: 170, ch: 172, hd: 172, thN: 38, shN: 8, ftN: 100, thF: -26, shF: -62, ftF: 36, uaN: -42, faN: 48, uaF: 48, faF: 150, lift: 5 }, ease: 'linear' },
      { t: 0.25, p: { sp: 170, ch: 172, hd: 172, thN: 6, shN: -18, ftN: 88, thF: 52, shF: -48, ftF: 50, uaN: 0, faN: 90, uaF: 0, faF: 90, lift: 0 }, ease: 'linear' },
      { t: 0.5, p: { sp: 170, ch: 172, hd: 172, thF: 38, shF: 8, ftF: 100, thN: -26, shN: -62, ftN: 36, uaF: -42, faF: 48, uaN: 48, faN: 150, lift: 5 }, ease: 'linear' },
      { t: 0.75, p: { sp: 170, ch: 172, hd: 172, thF: 6, shF: -18, ftF: 88, thN: 52, shN: -48, ftN: 50, uaF: 0, faF: 90, uaN: 0, faN: 90, lift: 0 }, ease: 'linear' },
    ],
  },

  // ======================= CORE =======================
  'plank-knee': {
    base: 'forearm', dur: 3500, hold: true, pin: { joint: 'elbowN', x: 140 },
    frames: [{ t: 0, p: { sp: 106, ch: 106, hd: 110, thN: -74, shN: -96, ftN: -150, thF: -74, shF: -96, ftF: -150 } }],
  },
  plank: { base: 'forearm', dur: 3500, hold: true, pin: { joint: 'elbowN', x: 150 }, frames: [{ t: 0, p: {} }] },
  'hollow-hold': {
    base: 'supine', dur: 3500, hold: true, pin: { joint: 'hip', x: 100 },
    frames: [{ t: 0, p: { sp: -90, ch: -112, hd: -122, uaN: -104, faN: -104, uaF: -104, faF: -104, thN: 112, shN: 112, ftN: 125, thF: 112, shF: 112, ftF: 125 } }],
  },
  'side-plank': {
    base: 'forearm', dur: 3500, hold: true, pin: { joint: 'elbowF', x: 150 },
    frames: [{ t: 0, p: { sp: 104, ch: 104, hd: 108, uaF: 0, faF: 90, uaN: 178, faN: 178, thN: -76, shN: -76, ftN: 0, thF: -76, shF: -76, ftF: 0 } }],
  },
  'dead-bug': {
    base: 'supine', dur: 3600, mode: 'loop', pin: { joint: 'hip', x: 105 }, thumbT: 0.25,
    frames: [
      { t: 0, p: { uaN: 180, faN: 180, uaF: 180, faF: 180, thN: 180, shN: 90, ftN: 130, thF: 180, shF: 90, ftF: 130 } },
      { t: 0.25, p: { uaN: 266, faN: 266, uaF: 180, faF: 180, thN: 180, shN: 90, ftN: 130, thF: 98, shF: 98, ftF: 120 } },
      { t: 0.5, p: { uaN: 180, faN: 180, uaF: 180, faF: 180, thN: 180, shN: 90, ftN: 130, thF: 180, shF: 90, ftF: 130 } },
      { t: 0.75, p: { uaN: 180, faN: 180, uaF: 266, faF: 266, thN: 98, shN: 98, ftN: 120, thF: 180, shF: 90, ftF: 130 } },
    ],
  },
  'bicycle-crunch': {
    base: 'supine', dur: 1800, mode: 'loop', pin: { joint: 'hip', x: 108 },
    frames: [
      { t: 0, p: { ch: -122, hd: -132, ...ARMS_TEMPLES, uaN: -160, thN: 158, shN: 80, ftN: 110, thF: 104, shF: 104, ftF: 120 } },
      { t: 0.5, p: { ch: -122, hd: -132, ...ARMS_TEMPLES, uaF: -160, thF: 158, shF: 80, ftF: 110, thN: 104, shN: 104, ftN: 120 } },
    ],
  },
  'russian-twist': {
    base: 'sit', dur: 1600, mode: 'loop', pin: { joint: 'hip', x: 92 },
    frames: [
      { t: 0, p: { sp: 222, ch: 214, hd: 200, thN: 130, shN: 86, ftN: 110, thF: 130, shF: 86, ftF: 110, uaN: 40, faN: 92, uaF: 58, faF: 100 } },
      { t: 0.5, p: { sp: 222, ch: 214, hd: 196, thN: 130, shN: 86, ftN: 110, thF: 130, shF: 86, ftF: 110, uaN: 14, faN: 40, uaF: 22, faF: 52 } },
    ],
  },
  'bird-dog': {
    base: 'quad', dur: 4000, mode: 'loop', pin: { joint: 'hip', x: 86 }, thumbT: 0.25,
    frames: [
      { t: 0, p: {} },
      { t: 0.25, p: { uaN: 96, faN: 96, thF: -92, shF: -92, ftF: -20, hd: 98 } },
      { t: 0.5, p: {} },
      { t: 0.75, p: { uaF: 96, faF: 96, thN: -92, shN: -92, ftN: -20, hd: 98 } },
    ],
  },
  crunch: {
    base: 'hook', dur: 2400, pin: { joint: 'hip', x: 105 },
    frames: [
      { t: 0, p: { ...ARMS_TEMPLES } },
      { t: 1, p: { ...ARMS_TEMPLES, ch: -122, hd: -132 } },
    ],
  },
  'reverse-crunch': {
    base: 'supine', dur: 2600, pin: { joint: 'neck', x: 60 },
    frames: [
      { t: 0, p: { thN: 178, shN: 92, ftN: 120, thF: 178, shF: 92, ftF: 120 } },
      { t: 1, p: { sp: -64, thN: 208, shN: 150, ftN: 175, thF: 208, shF: 150, ftF: 175 } },
    ],
  },
  'leg-raise': {
    base: 'supine', dur: 2800, pin: { joint: 'hip', x: 96 },
    frames: [
      { t: 0, p: { thN: 98, shN: 98, ftN: 112, thF: 98, shF: 98, ftF: 112 } },
      { t: 1, p: { thN: 178, shN: 178, ftN: 196, thF: 178, shF: 178, ftF: 196 } },
    ],
  },
  'v-up': {
    base: 'supine', dur: 2400, pin: { joint: 'hip', x: 100 },
    frames: [
      { t: 0, p: { uaN: -94, faN: -94, uaF: -94, faF: -94, thN: 96, shN: 96, ftN: 110, thF: 96, shF: 96, ftF: 110 } },
      { t: 1, p: { sp: -132, ch: -140, hd: -146, uaN: -220, faN: -220, uaF: -220, faF: -220, thN: 138, shN: 138, ftN: 150, thF: 138, shF: 138, ftF: 150 } },
    ],
  },
  // ======================= PUSH =======================
  'wall-pushup': {
    base: 'stand', dur: 2800, mode: 'loop', thumbT: 0.55, pin: { joint: 'toeN', x: 76 }, props: wall(148),
    frames: rep(wallPush([68, -86])),
  },
  'incline-pushup': {
    base: 'plank', dur: 2800, mode: 'loop', thumbT: 0.26, pin: { joint: 'handN', x: 146 }, props: chair(134, 36, 'right'),
    frames: rep(PU.incline),
  },
  'knee-pushup': {
    base: 'plank', dur: 2600, mode: 'loop', thumbT: 0.26, pin: { joint: 'handN', x: 146 },
    frames: rep(PU.knee),
  },
  pushup: {
    base: 'plank', dur: 2800, mode: 'loop', thumbT: 0.26, pin: { joint: 'handN', x: 142 },
    frames: rep(PU.std),
  },
  'wide-pushup': {
    base: 'plank', dur: 2800, mode: 'loop', thumbT: 0.26, pin: { joint: 'handN', x: 144 },
    frames: rep(PU.wide),
  },
  'diamond-pushup': {
    base: 'plank', dur: 2800, mode: 'loop', thumbT: 0.26, pin: { joint: 'handN', x: 138 },
    frames: rep(PU.diamond),
  },
  'decline-pushup': {
    base: 'plank', dur: 2800, mode: 'loop', thumbT: 0.26, pin: { joint: 'handN', x: 156 }, props: chair(Math.round(156 - PU.decline.D) - 16, 40, 'left', 30),
    frames: rep(PU.decline),
  },
  'pike-pushup': {
    base: 'plank', dur: 2600, pin: { joint: 'handN', x: 128 },
    frames: [
      { t: 0, p: { sp: 35, ch: 35, hd: 29, uaN: 35, faN: 35, uaF: 35, faF: 35, thN: -19, shN: -19, ftN: 39, thF: -19, shF: -19, ftF: 39 } },
      { t: 1, p: { sp: 39, ch: 43, hd: 36, uaN: -28, faN: 60, uaF: -28, faF: 60, thN: -32, shN: -32, ftN: 39, thF: -32, shF: -32, ftF: 39 } },
    ],
  },
  'chair-dip': {
    base: 'stand', dur: 2600, pin: { joint: 'handN', x: 66, y: 142 }, props: chair(38, 38, 'left'),
    frames: [
      { t: 0, p: { sp: 176, ch: 176, hd: 178, uaN: -24, faN: -12, uaF: -24, faF: -12, thN: 88, shN: 26, ftN: 90, thF: 88, shF: 26, ftF: 90 } },
      { t: 1, p: { sp: 176, ch: 176, hd: 178, uaN: -62, faN: -2, uaF: -62, faF: -2, thN: 108, shN: 15, ftN: 90, thF: 108, shF: 15, ftF: 90 } },
    ],
  },
  // ======================= PULL =======================
  superman: {
    base: 'prone', dur: 2600, pin: { joint: 'hip', x: 96 },
    frames: [
      { t: 0, p: { uaN: 92, faN: 92, uaF: 92, faF: 92 } },
      { t: 1, p: { sp: 96, ch: 106, hd: 110, uaN: 108, faN: 108, uaF: 108, faF: 108, thN: -100, shN: -102, ftN: -100, thF: -100, shF: -102, ftF: -100 } },
    ],
  },
  'prone-y-raise': {
    base: 'prone', dur: 2600, pin: { joint: 'hip', x: 92 },
    frames: [
      { t: 0, p: { ch: 94, hd: 96, uaN: 94, faN: 94, uaF: 94, faF: 94 } },
      { t: 1, p: { ch: 99, hd: 102, uaN: 114, faN: 114, uaF: 114, faF: 114 } },
    ],
  },
  'reverse-snow-angel': {
    base: 'prone', dur: 3600, mode: 'loop', thumbT: 0.25, pin: { joint: 'hip', x: 96 },
    frames: rep((u) => {
      const phi = Math.PI * u, J = fk({ ...BASES.prone, ch: 99, hd: 101 });
      const hand = add(J.neck, [-44 * Math.cos(phi), -5 - 10 * Math.sin(phi)]);
      const [ua, fa] = ik(J.neck, hand, SEG.ua, SEG.fa, 'elbow');
      return { ...BASES.prone, ch: 99, hd: 101, uaN: ua, faN: fa, uaF: ua, faF: fa };
    }, { out: 0.45, pause: 0.05, n: 8 }),
  },

  'towel-row': {
    // towel looped around the door handle; straight body leaning back from planted heels, chest pulled to the door
    base: 'stand', dur: 2800, mode: 'loop', thumbT: 0.45, pin: { joint: 'ankleN', x: 120 },
    props: [{ t: 'rect', x: 150, y: 20, w: 5, h: 160, r: 1 }, { t: 'circle', cx: 148, cy: 108, r: 3 }],
    tethers: [{ x: 148, y: 108, joint: 'handN', w: 3.5 }],
    frames: rep((u) => {
      const lean = 26 - 12 * u, sp = 180 + lean;
      const P = { sp, ch: sp - 2, hd: sp - 6, thN: lean, shN: lean, ftN: 90, thF: lean, shF: lean, ftF: 90 };
      const J = fk(P), aim = angOf(148 - 120 - (J.neck[0] - J.ankleN[0]), 108 - 176 - (J.neck[1] - J.ankleN[1]));
      const straight = [aim, aim];
      const bent = ik(J.neck, add(J.neck, [16, 10]), SEG.ua, SEG.fa, 'elbow');
      const ua = straight[0] + (bent[0] - straight[0]) * u, fa = straight[1] + (bent[1] - straight[1]) * u;
      return { ...P, uaN: ua, faN: fa, uaF: ua, faF: fa };
    }, { out: 0.4, pause: 0.12 }),
  },
  'table-row': {
    base: 'supine', dur: 2800, mode: 'loop', thumbT: 0.45, pin: { joint: 'ankleN', x: 172 },
    props: [{ t: 'rect', x: 0, y: 92, w: 86, h: 6, r: 2 }, { t: 'line', x1: 8, y1: 98, x2: 8, y2: 180, w: 4 }, { t: 'line', x1: 80, y1: 98, x2: 80, y2: 180, w: 4 }],
    frames: rep(leanRow({ hand: [-89, -79], th0: -95, th1: -150, dBot: 43, dTop: 21, hd: -4, legs: (th) => ({ thN: th + 180, shN: th + 180, ftN: th + 270, thF: th + 180, shF: th + 180, ftF: th + 270 }) }), { out: 0.4, pause: 0.12 }),
  },
  'backpack-row': {
    base: 'stand', dur: 2800, mode: 'loop', thumbT: 0.45, pin: { joint: 'ankleN', x: 88 }, props: chair(126, 36, 'right'), attach: [backpack('handN')],
    frames: rep((u) => {
      const P = { ...BASES.stand, sp: 104, ch: 104, hd: 112, thN: 12, shN: -6, ftN: 90, thF: -14, shF: -22, ftF: 70, uaF: 17, faF: 17 };
      const J = fk(P);
      const hang = add(J.neck, [2, 44]), pulled = add(J.waist, [4, 8]);
      const [ua, fa] = ik(J.neck, [hang[0] + (pulled[0] - hang[0]) * u, hang[1] + (pulled[1] - hang[1]) * u], SEG.ua, SEG.fa, 'elbow');
      return { ...P, uaN: ua, faN: fa };
    }, { out: 0.38, pause: 0.12 }),
  },

  'backpack-curl': {
    base: 'stand', dur: 2400, pin: { joint: 'ankleN', x: 96 }, attach: [backpack('handN')],
    frames: [
      { t: 0, p: { uaN: 6, faN: 6, uaF: 6, faF: 6 } },
      { t: 1, p: { uaN: 10, faN: 158, uaF: 10, faF: 158 } },
    ],
  },
  'dead-hang': { base: 'hang', dur: 3500, hold: true, pin: { joint: 'handN', x: 100, y: 20 }, props: bar(20), frames: [{ t: 0, p: { thN: 28, shN: -62, ftN: 20, thF: 34, shF: -56, ftF: 26 } }] },
  'negative-pullup': {
    base: 'hang', dur: 5000, mode: 'loop', pin: { joint: 'handN', x: 100, y: 20 }, props: bar(20), thumbT: 0,
    frames: [
      { t: 0, p: { uaN: 32, faN: 172, uaF: 32, faF: 172, sp: 176, ch: 172, hd: 182, thN: 18, shN: -30, thF: 24, shF: -26 }, ease: 'inOut' },
      { t: 0.15, p: { uaN: 32, faN: 172, uaF: 32, faF: 172, sp: 176, ch: 172, hd: 182, thN: 18, shN: -30, thF: 24, shF: -26 } },
      { t: 0.78, p: { thN: 28, shN: -62, ftN: 20, thF: 34, shF: -56, ftF: 26 }, ease: 'linear' },
      { t: 0.88, p: { thN: 28, shN: -62, ftN: 20, thF: 34, shF: -56, ftF: 26 } },
    ],
  },
  pullup: {
    base: 'hang', dur: 2600, pin: { joint: 'handN', x: 100, y: 20 }, props: bar(20),
    frames: [
      { t: 0, p: { thN: 28, shN: -62, ftN: 20, thF: 34, shF: -56, ftF: 26 } },
      { t: 1, p: { uaN: 32, faN: 172, uaF: 32, faF: 172, sp: 176, ch: 172, hd: 182, thN: 18, shN: -30, thF: 24, shF: -26 } },
    ],
  },
  // ======================= LEGS =======================
  'chair-squat': {
    base: 'stand', dur: 2800, pin: { joint: 'ankleN', x: 104 }, props: chair(52, 33, 'left'),
    frames: [
      { t: 0, p: { uaN: 6, faN: 6, uaF: 6, faF: 6 } },
      { t: 1, p: { sp: 150, ch: 150, hd: 158, thN: 82, shN: -18, thF: 82, shF: -18, uaN: 88, faN: 92, uaF: 88, faF: 92 } },
    ],
  },
  squat: {
    base: 'stand', dur: 2600, pin: { joint: 'ankleN', x: 92 },
    frames: [{ t: 0, p: {} }, { t: 1, p: { sp: 152, ch: 150, hd: 160, thN: 78, shN: -24, thF: 78, shF: -24, uaN: 80, faN: 95, uaF: 80, faF: 95 } }],
  },
  'jump-squat': {
    base: 'stand', dur: 1900, mode: 'loop', pin: { joint: 'ankleN', x: 96 }, thumbT: 0.5,
    frames: [
      { t: 0, p: { uaN: 6, faN: 10, uaF: 6, faF: 10 } },
      { t: 0.3, p: { sp: 150, ch: 148, hd: 158, thN: 76, shN: -26, thF: 76, shF: -26, uaN: -40, faN: -30, uaF: -40, faF: -30 } },
      { t: 0.44, p: { sp: 176, ch: 178, thN: 2, shN: -2, ftN: 40, thF: 2, shF: -2, ftF: 40, uaN: 136, faN: 146, uaF: 136, faF: 146 }, ease: 'out' },
      { t: 0.56, p: { sp: 178, ch: 180, thN: 4, shN: -2, ftN: 30, thF: 4, shF: -2, ftF: 30, uaN: 140, faN: 148, uaF: 140, faF: 148, lift: 14 }, ease: 'out' },
      { t: 0.7, p: { sp: 176, thN: 6, shN: -4, ftN: 50, thF: 6, shF: -4, ftF: 50, uaN: 90, faN: 100, uaF: 90, faF: 100, lift: 0 }, ease: 'in' },
      { t: 0.84, p: { sp: 160, ch: 158, hd: 166, thN: 50, shN: -22, thF: 50, shF: -22, uaN: 70, faN: 90, uaF: 70, faF: 90 } },
    ],
  },
  'split-squat': {
    base: 'stand', dur: 2800, mode: 'loop', thumbT: 0.5, pin: { joint: 'ankleN', x: 128 },
    frames: rep(splitStance({ hipX: -34, top: 122, bot: 139, back: toeBack(-74, 58, 14) }), { out: 0.5, pause: 0.06 }),
  },
  'reverse-lunge': {
    base: 'stand', dur: 3200, mode: 'loop', thumbT: 0.42, pin: { joint: 'ankleN', x: 128 },
    frames: (() => {
      const L = splitStance({ hipX: -34, top: 122, bot: 139, back: toeBack(-74, 58, 14) });
      const stand = { ...BASES.stand, uaN: 4, faN: 8, uaF: 4, faF: 8 };
      return [
        { t: 0, p: stand },
        { t: 0.16, p: { ...stand, sp: 178, ch: 178, thN: 10, shN: 0, thF: -14, shF: -48, ftF: 30 } },
        { t: 0.26, p: L(0.25) },
        { t: 0.42, p: L(1) },
        { t: 0.52, p: L(1) },
        { t: 0.66, p: L(0.3) },
        { t: 0.8, p: { ...stand, sp: 178, ch: 178, thN: 10, shN: 0, thF: -14, shF: -48, ftF: 30 } },
        { t: 0.92, p: stand },
      ];
    })(),
  },
  'bulgarian-split-squat': {
    base: 'stand', dur: 3000, mode: 'loop', thumbT: 0.5, pin: { joint: 'ankleN', x: 140 }, props: chair(30, 36, 'left'),
    frames: rep(splitStance({ hipX: -30, top: 112, bot: 140, lean: 8, back: () => ({ ankle: [-84, 136], ft: -104 }) }), { out: 0.5, pause: 0.06 }),
  },
  'side-lunge': {
    view: 'front', base: 'frontStand', dur: 3000, mode: 'loop', thumbT: 0.5, pin: { joint: 'ankleF', x: 56 },
    frames: rep(sideLunge(), { out: 0.5, pause: 0.06 }),
  },

  'wall-sit': {
    base: 'stand', dur: 3500, hold: true, pin: { joint: 'hip', x: 62 }, props: wall(54, 'left'),
    frames: [{ t: 0, p: { sp: 180, ch: 180, hd: 182, thN: 90, shN: 0, thF: 90, shF: 0, uaN: 90, faN: 92, uaF: 90, faF: 92 } }],
  },
  'glute-bridge': {
    base: 'hook', dur: 2800, mode: 'loop', thumbT: 0.42, pin: { joint: 'ankleN', x: 150 },
    frames: rep(bridge(), { out: 0.36, pause: 0.16, endPause: 0.06 }),
  },
  'single-leg-bridge': {
    base: 'hook', dur: 2800, mode: 'loop', thumbT: 0.42, pin: { joint: 'ankleN', x: 150 },
    frames: rep(bridge(true), { out: 0.36, pause: 0.16, endPause: 0.06 }),
  },
  'single-leg-rdl': {
    base: 'stand', dur: 3000, pin: { joint: 'ankleN', x: 104 },
    frames: [
      { t: 0, p: { thF: -6, shF: -34, ftF: 50, uaN: 4, faN: 4, uaF: 4, faF: 4 } },
      { t: 1, p: { sp: 98, ch: 98, hd: 104, thN: 14, shN: -6, thF: -94, shF: -96, ftF: 0, uaN: 4, faN: 2, uaF: 4, faF: 2 } },
    ],
  },
  'calf-raise': {
    base: 'stand', dur: 2000, pin: { joint: 'toeN', x: 108 },
    frames: [{ t: 0, p: {} }, { t: 1, p: { ftN: 34, ftF: 34 } }],
  },

  // ======================= CARDIO =======================
  'march-in-place': {
    base: 'stand', dur: 1600, mode: 'loop', pin: { joint: 'hip', x: 100 }, thumbT: 0.25,
    frames: [
      { t: 0, p: { uaN: 6, faN: 40, uaF: 6, faF: 40 } },
      { t: 0.25, p: { thN: 84, shN: 0, ftN: 80, uaN: -30, faN: 40, uaF: 45, faF: 130 } },
      { t: 0.5, p: { uaN: 6, faN: 40, uaF: 6, faF: 40 } },
      { t: 0.75, p: { thF: 84, shF: 0, ftF: 80, uaF: -30, faF: 40, uaN: 45, faN: 130 } },
    ],
  },
  'jumping-jack': {
    view: 'front', base: 'frontStand', dur: 900, mode: 'pingpong',
    frames: [{ t: 0, p: {} }, { t: 1, p: { uaN: 150, faN: 165, uaF: -150, faF: -165, thN: 22, shN: 22, thF: -22, shF: -22, lift: 6 } }],
  },
  'high-knees': {
    base: 'stand', dur: 720, mode: 'loop', pin: { joint: 'hip', x: 98 }, thumbT: 0.25,
    frames: [
      { t: 0, p: { sp: 178, ftN: 60, ftF: 60, uaN: 10, faN: 120, uaF: 10, faF: 120, lift: 3 } },
      { t: 0.25, p: { sp: 178, thN: 98, shN: 6, ftN: 70, ftF: 60, uaN: -40, faN: 50, uaF: 50, faF: 150 } },
      { t: 0.5, p: { sp: 178, ftN: 60, ftF: 60, uaN: 10, faN: 120, uaF: 10, faF: 120, lift: 3 } },
      { t: 0.75, p: { sp: 178, thF: 98, shF: 6, ftF: 70, ftN: 60, uaF: -40, faF: 50, uaN: 50, faN: 150 } },
    ],
  },
  'butt-kicks': {
    base: 'stand', dur: 760, mode: 'loop', pin: { joint: 'hip', x: 100 }, thumbT: 0.25,
    frames: [
      { t: 0, p: { sp: 176, ftN: 60, ftF: 60, uaN: 10, faN: 120, uaF: 10, faF: 120, lift: 3 } },
      { t: 0.25, p: { sp: 176, thN: -6, shN: -168, ftN: -120, ftF: 64, uaN: 40, faN: 140, uaF: -36, faF: 50 } },
      { t: 0.5, p: { sp: 176, ftN: 60, ftF: 60, uaN: 10, faN: 120, uaF: 10, faF: 120, lift: 3 } },
      { t: 0.75, p: { sp: 176, thF: -6, shF: -168, ftF: -120, ftN: 64, uaF: 40, faF: 140, uaN: -36, faN: 50 } },
    ],
  },
  'mountain-climber': {
    base: 'plank', dur: 1100, mode: 'loop', thumbT: 0.21, pin: { joint: 'handN', x: 142 },
    frames: climberFrames(),
  },

  'skater-jump': {
    view: 'front', base: 'frontStand', dur: 1400, mode: 'loop', thumbT: 0,
    frames: [
      { t: 0, p: { x: 122, sp: 170, ch: 174, thN: 12, shN: -4, ftN: 30, thF: 14, shF: 36, ftF: 70, uaN: -30, faN: -50, uaF: -40, faF: -60 } },
      { t: 0.25, p: { x: 100, sp: 180, thN: 8, shN: 2, ftN: 30, thF: -8, shF: -2, ftF: -30, uaN: 30, faN: 30, uaF: -30, faF: -30, lift: 14 }, ease: 'out' },
      { t: 0.5, p: { x: 78, sp: 190, ch: 186, thF: -12, shF: 4, ftF: -30, thN: -14, shN: -36, ftN: -70, uaF: 30, faF: 50, uaN: 40, faN: 60 }, ease: 'in' },
      { t: 0.75, p: { x: 100, sp: 180, thN: 8, shN: 2, ftN: 30, thF: -8, shF: -2, ftF: -30, uaN: 30, faN: 30, uaF: -30, faF: -30, lift: 14 }, ease: 'out' },
    ],
  },
  'half-burpee': {
    base: 'stand', dur: 3400, mode: 'loop', thumbT: 0.47, frames: burpeeFrames(false),
  },
  burpee: {
    base: 'stand', dur: 3800, mode: 'loop', thumbT: 0.45, frames: burpeeFrames(true),
  },

  // ======================= MOBILITY =======================
  'arm-circles': {
    view: 'front', base: 'frontStand', dur: 1200, mode: 'loop', thumbT: 0,
    frames: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * 2 * Math.PI, ua = 90 + 12 * Math.sin(a), fa = ua + 10 * Math.cos(a);
      return { t: i / 8, p: { uaN: r1(ua), faN: r1(fa), uaF: r1(-ua), faF: r1(-fa) }, ease: 'linear' };
    }),
  },
  inchworm: {
    base: 'stand', dur: 8000, mode: 'loop', pin: { joint: 'toeN', x: 48 }, thumbT: 0.36,
    frames: inchwormFrames(),
  },

  'cat-cow': {
    base: 'quad', dur: 4400, pin: { joint: 'kneeN', x: 78 },
    frames: [
      { t: 0, p: { sp: 80, ch: 98, hd: 128 } },
      { t: 1, p: { sp: 102, ch: 78, hd: 40 } },
    ],
  },
  'child-pose': {
    base: 'quad', dur: 4000, hold: true, pin: { joint: 'kneeN', x: 92 },
    frames: [{ t: 0, p: { sp: 76, ch: 95, hd: 64, thN: 61, shN: -90, ftN: -90, thF: 61, shF: -90, ftF: -90, uaN: 70, faN: 69, uaF: 70, faF: 69 } }],
  },
  cobra: {
    base: 'prone', dur: 4400, pin: { joint: 'hip', x: 84 },
    frames: [
      { t: 0, p: { sp: 98, ch: 112, hd: 120, uaN: -28, faN: 22, uaF: -28, faF: 22 } },
      { t: 1, p: { sp: 108, ch: 142, hd: 158, uaN: 6, faN: 6, uaF: 6, faF: 6 } },
    ],
  },
  'down-dog': {
    base: 'plank', dur: 4000, pin: { joint: 'handN', x: 140 },
    frames: [
      { t: 0, p: { sp: 46, ch: 46, hd: 40, uaN: 46, faN: 46, uaF: 46, faF: 46, thN: -36, shN: -36, ftN: 54, thF: -36, shF: -36, ftF: 54 } },
      { t: 1, p: { sp: 44, ch: 44, hd: 38, uaN: 44, faN: 44, uaF: 44, faF: 44, thN: -40, shN: -40, ftN: 70, thF: -40, shF: -40, ftF: 70 } },
    ],
  },
  'worlds-greatest': {
    base: 'stand', dur: 3600, pin: { joint: 'ankleN', x: 130 },
    frames: [
      { t: 0, p: { sp: 120, ch: 116, hd: 122, thN: 84, shN: -14, ftN: 90, thF: -60, shF: -70, ftF: 20, uaN: 4, faN: 2, uaF: 4, faF: 2 } },
      { t: 1, p: { sp: 124, ch: 128, hd: 150, thN: 84, shN: -14, ftN: 90, thF: -60, shF: -70, ftF: 20, uaN: 176, faN: 176, uaF: 4, faF: 2 } },
    ],
  },
  'hip-flexor-stretch': {
    base: 'stand', dur: 4400, pin: { joint: 'ankleN', x: 130 },
    frames: [
      { t: 0, p: { sp: 182, ch: 180, thN: 82, shN: 0, ftN: 90, thF: -4, shF: -90, ftF: -90, uaN: 30, faN: 60, uaF: 30, faF: 60 } },
      { t: 1, p: { sp: 186, ch: 182, thN: 96, shN: 14, ftN: 90, thF: -22, shF: -90, ftF: -90, uaN: 30, faN: 60, uaF: 30, faF: 60 } },
    ],
  },
  'hamstring-stretch': {
    base: 'sit', dur: 4400, pin: { joint: 'hip', x: 70 },
    frames: [
      { t: 0, p: { sp: 168, ch: 160, hd: 160, uaN: 70, faN: 76, uaF: 70, faF: 76, thF: 98, shF: -82, ftF: -40 } },
      { t: 1, p: { sp: 132, ch: 118, hd: 112, uaN: 98, faN: 100, uaF: 98, faF: 100, thF: 98, shF: -82, ftF: -40 } },
    ],
  },
  'figure-4': {
    base: 'hook', dur: 4400, mode: 'loop', thumbT: 0.5, pin: { joint: 'neck', x: 64 },
    frames: rep(figure4, { out: 0.45, pause: 0.1, n: 4 }),
  },

  'calf-stretch': {
    base: 'stand', dur: 4400, pin: { joint: 'ankleF', x: 62 }, props: wall(156),
    frames: [
      { t: 0, p: { sp: 160, ch: 160, hd: 164, thN: 30, shN: -10, ftN: 90, thF: -22, shF: -22, ftF: 90, uaN: 80, faN: 86, uaF: 80, faF: 86 } },
      { t: 1, p: { sp: 152, ch: 152, hd: 158, thN: 44, shN: -18, ftN: 90, thF: -30, shF: -30, ftF: 90, uaN: 66, faN: 96, uaF: 66, faF: 96 } },
    ],
  },
  'deep-squat-hold': {
    base: 'stand', dur: 4000, hold: true, pin: { joint: 'ankleN', x: 102 },
    frames: [{ t: 0, p: { sp: 154, ch: 160, hd: 170, thN: 112, shN: -34, ftN: 90, thF: 112, shF: -34, ftF: 90, uaN: 40, faN: 168, uaF: 40, faF: 168 } }],
  },

  // ======================= KEGEL =======================
  'kegel-long': { base: 'hook', dur: 4000, hold: true, pin: { joint: 'hip', x: 98 }, frames: [{ t: 0, p: {} }] },
  'kegel-quick': { base: 'hook', dur: 4000, hold: true, pin: { joint: 'hip', x: 98 }, frames: [{ t: 0, p: {} }] },
  'kegel-elevator': { base: 'hook', dur: 4000, hold: true, pin: { joint: 'hip', x: 98 }, frames: [{ t: 0, p: {} }] },
  // relaxed variant: hands resting on the belly
  'kegel-reverse': { base: 'hook', dur: 4000, hold: true, pin: { joint: 'hip', x: 98 }, frames: [{ t: 0, p: { uaN: 96, faN: 148, uaF: 96, faF: 148 } }] },
};
