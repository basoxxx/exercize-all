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
      { t: 0.25, p: { uaN: -96, faN: -96, uaF: 180, faF: 180, thN: 180, shN: 90, ftN: 130, thF: 98, shF: 98, ftF: 120 } },
      { t: 0.5, p: { uaN: 180, faN: 180, uaF: 180, faF: 180, thN: 180, shN: 90, ftN: 130, thF: 180, shF: 90, ftF: 130 } },
      { t: 0.75, p: { uaN: 180, faN: 180, uaF: -96, faF: -96, thN: 98, shN: 98, ftN: 120, thF: 180, shF: 90, ftF: 130 } },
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
      { t: 0.5, p: { sp: 222, ch: 214, hd: 200, thN: 130, shN: 86, ftN: 110, thF: 130, shF: 86, ftF: 110, uaN: 98, faN: 46, uaF: 112, faF: 40 } },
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
    base: 'stand', dur: 2600, pin: { joint: 'toeN', x: 76 }, props: wall(148),
    frames: [
      { t: 0, p: { sp: 164, ch: 164, hd: 168, thN: -22, shN: -22, ftN: 90, thF: -22, shF: -22, ftF: 90, uaN: 65, faN: 67, uaF: 65, faF: 67 } },
      { t: 1, p: { sp: 146, ch: 146, hd: 152, thN: -34, shN: -34, ftN: 90, thF: -34, shF: -34, ftF: 90, uaN: 5, faN: 141, uaF: 5, faF: 141 } },
    ],
  },
  'incline-pushup': {
    base: 'plank', dur: 2600, pin: { joint: 'handN', x: 148 }, props: chair(136, 36, 'right'),
    frames: [
      { t: 0, p: { sp: 131, ch: 131, hd: 135, thN: -52, shN: -52, ftN: 34, thF: -52, shF: -52, ftF: 34, uaN: 4, faN: 4, uaF: 4, faF: 4 } },
      { t: 1, p: { sp: 113, ch: 113, hd: 119, thN: -65, shN: -65, ftN: 24, thF: -65, shF: -65, ftF: 24, uaN: -80, faN: 40, uaF: -80, faF: 40 } },
    ],
  },
  'knee-pushup': {
    base: 'plank', dur: 2400, pin: { joint: 'handN', x: 144 },
    frames: [
      { t: 0, p: { sp: 124, ch: 124, hd: 128, thN: -60, shN: -98, ftN: -150, thF: -60, shF: -98, ftF: -150 } },
      { t: 1, p: { sp: 104, ch: 104, hd: 110, thN: -77, shN: -98, ftN: -150, thF: -77, shF: -98, ftF: -150, uaN: -80, faN: 40, uaF: -80, faF: 40 } },
    ],
  },
  pushup: {
    base: 'plank', dur: 2600, pin: { joint: 'handN', x: 138 },
    frames: [{ t: 0, p: {} }, { t: 1, p: { sp: 98, ch: 98, hd: 104, thN: -88, shN: -88, thF: -88, shF: -88, uaN: -80, faN: 40, uaF: -80, faF: 40 } }],
  },
  'wide-pushup': {
    base: 'plank', dur: 2600, pin: { joint: 'handN', x: 142 },
    frames: [
      { t: 0, p: { uaN: 8, faN: 8, uaF: 8, faF: 8 } },
      { t: 1, p: { sp: 97, ch: 97, hd: 103, thN: -87, shN: -87, thF: -87, shF: -87, uaN: -62, faN: 68, uaF: -62, faF: 68 } },
    ],
  },
  'diamond-pushup': {
    base: 'plank', dur: 2600, pin: { joint: 'handN', x: 134 },
    frames: [
      { t: 0, p: { uaN: -8, faN: -6, uaF: -8, faF: -6 } },
      { t: 1, p: { sp: 99, ch: 99, hd: 104, thN: -86, shN: -86, thF: -86, shF: -86, uaN: -98, faN: 22, uaF: -98, faF: 22 } },
    ],
  },
  'decline-pushup': {
    base: 'plank', dur: 2600, pin: { joint: 'handN', x: 150 }, props: chair(20, 40, 'left', 36),
    frames: [
      { t: 0, p: { sp: 86, ch: 86, hd: 92, thN: -94, shN: -94, ftN: 0, thF: -94, shF: -94, ftF: 0, uaN: 0, faN: 0, uaF: 0, faF: 0 } },
      { t: 1, p: { sp: 74, ch: 74, hd: 80, thN: -106, shN: -106, ftN: -10, thF: -106, shF: -106, ftF: -10, uaN: -68, faN: 56, uaF: -68, faF: 56 } },
    ],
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
    base: 'prone', dur: 3200, pin: { joint: 'hip', x: 96 }, thumbT: 0.25,
    frames: [
      { t: 0, p: { ch: 98, hd: 100, uaN: -100, faN: -100, uaF: -100, faF: -100 } },
      { t: 0.5, p: { ch: 99, hd: 101, uaN: -118, faN: -270, uaF: -118, faF: -270 } },
      { t: 1, p: { ch: 99, hd: 101, uaN: -254, faN: -254, uaF: -254, faF: -254 } },
    ],
  },
  'towel-row': {
    base: 'stand', dur: 2600, pin: { joint: 'ankleN', x: 172 },
    props: [{ t: 'rect', x: 150, y: 20, w: 5, h: 160, r: 1 }, { t: 'circle', cx: 149, cy: 108, r: 3 }],
    frames: [
      { t: 0, p: { sp: 211, ch: 211, hd: 207, thN: 31, shN: 31, ftN: 112, thF: 31, shF: 31, ftF: 112, uaN: 46, faN: 46, uaF: 46, faF: 46 } },
      { t: 1, p: { sp: 198, ch: 198, hd: 192, thN: 18, shN: 18, ftN: 102, thF: 18, shF: 18, ftF: 102, uaN: -6, faN: 34, uaF: -6, faF: 34 } },
    ],
  },
  'table-row': {
    base: 'supine', dur: 2600, pin: { joint: 'toeN', x: 168 },
    props: [{ t: 'rect', x: 0, y: 92, w: 86, h: 6, r: 2 }, { t: 'line', x1: 8, y1: 98, x2: 8, y2: 180, w: 4 }, { t: 'line', x1: 80, y1: 98, x2: 80, y2: 180, w: 4 }],
    frames: [
      { t: 0, p: { sp: -109, ch: -109, hd: -113, thN: 71, shN: 71, ftN: 160, thF: 71, shF: 71, ftF: 160, uaN: 146, faN: 146, uaF: 146, faF: 146 } },
      { t: 1, p: { sp: -124, ch: -124, hd: -128, thN: 56, shN: 56, ftN: 146, thF: 56, shF: 56, ftF: 146, uaN: 66, faN: 195, uaF: 66, faF: 195 } },
    ],
  },
  'backpack-row': {
    base: 'stand', dur: 2600, pin: { joint: 'ankleN', x: 88 }, props: chair(126, 36, 'right'), attach: [backpack('handN')],
    frames: [
      { t: 0, p: { sp: 104, ch: 104, hd: 112, thN: 12, shN: -6, thF: -14, shF: -22, ftF: 70, uaN: 2, faN: 2, uaF: 17, faF: 17 } },
      { t: 1, p: { sp: 104, ch: 106, hd: 112, thN: 12, shN: -6, thF: -14, shF: -22, ftF: 70, uaN: -128, faN: 4, uaF: 17, faF: 17 } },
    ],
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
    base: 'stand', dur: 2600, pin: { joint: 'ankleN', x: 122 },
    frames: [
      { t: 0, p: { thN: 32, shN: 10, ftN: 90, thF: -36, shF: -42, ftF: 26, uaN: 0, faN: 4, uaF: 0, faF: 4 } },
      { t: 1, p: { sp: 178, thN: 78, shN: -11, ftN: 90, thF: -3, shF: -100, ftF: 1, uaN: 4, faN: 8, uaF: 4, faF: 8 } },
    ],
  },
  'reverse-lunge': {
    base: 'stand', dur: 2800, pin: { joint: 'ankleN', x: 122 },
    frames: [
      { t: 0, p: {} },
      { t: 0.45, p: { thN: 22, shN: -6, thF: -20, shF: -56, ftF: 30, uaN: 14, faN: 30, uaF: 14, faF: 30 } },
      { t: 1, p: { sp: 178, thN: 78, shN: -11, ftN: 90, thF: -3, shF: -100, ftF: 1, uaN: 4, faN: 8, uaF: 4, faF: 8 } },
    ],
  },
  'bulgarian-split-squat': {
    base: 'stand', dur: 2800, pin: { joint: 'ankleN', x: 136 }, props: chair(26, 36, 'left'),
    frames: [
      { t: 0, p: { thN: 24, shN: 14, ftN: 90, thF: -56, shF: -80, ftF: -110, uaN: 0, faN: 6, uaF: 0, faF: 6 } },
      { t: 1, p: { sp: 174, ch: 176, thN: 77, shN: 15, ftN: 90, thF: -37, shF: -143, ftF: -110, uaN: 4, faN: 10, uaF: 4, faF: 10 } },
    ],
  },
  'side-lunge': {
    view: 'front', base: 'frontStand', dur: 2800, pin: { joint: 'ankleF', x: 64 },
    frames: [
      { t: 0, p: { thN: 22, shN: 22, ftN: 40, thF: -22, shF: -22, ftF: -40, uaN: 18, faN: -95, uaF: -18, faF: 95 } },
      { t: 1, p: { sp: 176, ch: 178, thN: 46, shN: -16, ftN: 40, thF: -36, shF: -36, ftF: -40, uaN: 22, faN: -90, uaF: -14, faF: 100 } },
    ],
  },
  'wall-sit': {
    base: 'stand', dur: 3500, hold: true, pin: { joint: 'hip', x: 66 }, props: wall(54, 'left'),
    frames: [{ t: 0, p: { sp: 180, ch: 180, hd: 182, thN: 90, shN: 0, thF: 90, shF: 0, uaN: 90, faN: 92, uaF: 90, faF: 92 } }],
  },
  'glute-bridge': {
    base: 'hook', dur: 2600, pin: { joint: 'ankleN', x: 148 },
    frames: [
      { t: 0, p: { thN: 128, shN: 38, ftN: 90, thF: 128, shF: 38, ftF: 90 } },
      { t: 1, p: { sp: -62, ch: -72, hd: -88, thN: 96, shN: 18, ftN: 90, thF: 96, shF: 18, ftF: 90, uaN: 98, faN: 98, uaF: 98, faF: 98 } },
    ],
  },
  'single-leg-bridge': {
    base: 'hook', dur: 2600, pin: { joint: 'ankleN', x: 148 },
    frames: [
      { t: 0, p: { thN: 128, shN: 38, ftN: 90, thF: 128, shF: 128, ftF: 150 } },
      { t: 1, p: { sp: -62, ch: -72, hd: -88, thN: 96, shN: 18, ftN: 90, thF: 96, shF: 96, ftF: 120, uaN: 98, faN: 98, uaF: 98, faF: 98 } },
    ],
  },
  'single-leg-rdl': {
    base: 'stand', dur: 3000, pin: { joint: 'ankleN', x: 104 },
    frames: [
      { t: 0, p: { thF: -8, shF: -18, ftF: 60, uaN: 4, faN: 4, uaF: 4, faF: 4 } },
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
    base: 'plank', dur: 900, mode: 'loop', pin: { joint: 'handN', x: 140 },
    frames: [
      { t: 0, p: { sp: 104, ch: 106, thN: 36, shN: -62, ftN: 20, thF: -74, shF: -74 } },
      { t: 0.5, p: { sp: 104, ch: 106, thF: 36, shF: -62, ftF: 20, thN: -74, shN: -74 } },
    ],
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
    base: 'stand', dur: 3200, mode: 'loop', thumbT: 0.45,
    frames: [
      { t: 0, p: { x: 92 } },
      { t: 0.22, p: { x: 92, sp: 120, ch: 112, hd: 120, thN: 98, shN: -40, ftN: 70, thF: 98, shF: -40, ftF: 70, uaN: 10, faN: 10, uaF: 10, faF: 10 } },
      { t: 0.4, p: { x: 76, sp: 107, ch: 107, hd: 112, thN: -73, shN: -73, ftN: 10, thF: -73, shF: -73, ftF: 10, uaN: 0, faN: 0, uaF: 0, faF: 0 } },
      { t: 0.55, p: { x: 76, sp: 107, ch: 107, hd: 112, thN: -73, shN: -73, ftN: 10, thF: -73, shF: -73, ftF: 10, uaN: 0, faN: 0, uaF: 0, faF: 0 } },
      { t: 0.75, p: { x: 92, sp: 120, ch: 112, hd: 120, thN: 98, shN: -40, ftN: 70, thF: 98, shF: -40, ftF: 70, uaN: 10, faN: 10, uaF: 10, faF: 10 } },
    ],
  },
  burpee: {
    base: 'stand', dur: 3600, mode: 'loop', thumbT: 0.42,
    frames: [
      { t: 0, p: { x: 92 } },
      { t: 0.16, p: { x: 92, sp: 120, ch: 112, hd: 120, thN: 98, shN: -40, ftN: 70, thF: 98, shF: -40, ftF: 70, uaN: 10, faN: 10, uaF: 10, faF: 10 } },
      { t: 0.3, p: { x: 76, sp: 107, ch: 107, hd: 112, thN: -73, shN: -73, ftN: 10, thF: -73, shF: -73, ftF: 10, uaN: 0, faN: 0, uaF: 0, faF: 0 } },
      { t: 0.42, p: { x: 76, sp: 92, ch: 92, hd: 98, thN: -88, shN: -88, ftN: 10, thF: -88, shF: -88, ftF: 10, uaN: -70, faN: 75, uaF: -70, faF: 75 } },
      { t: 0.54, p: { x: 76, sp: 107, ch: 107, hd: 112, thN: -73, shN: -73, ftN: 10, thF: -73, shF: -73, ftF: 10, uaN: 0, faN: 0, uaF: 0, faF: 0 } },
      { t: 0.68, p: { x: 92, sp: 120, ch: 112, hd: 120, thN: 98, shN: -40, ftN: 70, thF: 98, shF: -40, ftF: 70, uaN: 10, faN: 10, uaF: 10, faF: 10 } },
      { t: 0.8, p: { x: 92, sp: 178, thN: 2, shN: -2, ftN: 40, thF: 2, shF: -2, ftF: 40, uaN: 136, faN: 146, uaF: 136, faF: 146, lift: 0 }, ease: 'out' },
      { t: 0.88, p: { x: 92, sp: 180, thN: 4, shN: -2, ftN: 30, thF: 4, shF: -2, ftF: 30, uaN: 140, faN: 148, uaF: 140, faF: 148, lift: 8 }, ease: 'out' },
    ],
  },

  // ======================= MOBILITY =======================
  'arm-circles': {
    view: 'front', base: 'frontStand', dur: 1100, mode: 'loop', thumbT: 0,
    frames: [
      { t: 0, p: { uaN: 84, faN: 84, uaF: -84, faF: -84 }, ease: 'linear' },
      { t: 0.25, p: { uaN: 92, faN: 104, uaF: -92, faF: -104 }, ease: 'linear' },
      { t: 0.5, p: { uaN: 100, faN: 100, uaF: -100, faF: -100 }, ease: 'linear' },
      { t: 0.75, p: { uaN: 92, faN: 80, uaF: -92, faF: -80 }, ease: 'linear' },
    ],
  },
  inchworm: {
    base: 'stand', dur: 6000, mode: 'loop', pin: { joint: 'toeN', x: 70 }, thumbT: 0.4,
    frames: [
      { t: 0, p: {} },
      { t: 0.18, p: { sp: 24, ch: 12, hd: 8, uaN: 4, faN: 2, uaF: 4, faF: 2, thN: 4, shN: 0, thF: 4, shF: 0 } },
      { t: 0.32, p: { sp: 62, ch: 60, hd: 56, uaN: 46, faN: 46, uaF: 46, faF: 46, thN: -34, shN: -34, ftN: 40, thF: -34, shF: -34, ftF: 40 } },
      { t: 0.46, p: { sp: 107, ch: 107, hd: 112, uaN: 0, faN: 0, uaF: 0, faF: 0, thN: -73, shN: -73, ftN: 10, thF: -73, shF: -73, ftF: 10 } },
      { t: 0.56, p: { sp: 107, ch: 107, hd: 112, uaN: 0, faN: 0, uaF: 0, faF: 0, thN: -73, shN: -73, ftN: 10, thF: -73, shF: -73, ftF: 10 } },
      { t: 0.7, p: { sp: 62, ch: 60, hd: 56, uaN: 46, faN: 46, uaF: 46, faF: 46, thN: -34, shN: -34, ftN: 40, thF: -34, shF: -34, ftF: 40 } },
      { t: 0.84, p: { sp: 24, ch: 12, hd: 8, uaN: 4, faN: 2, uaF: 4, faF: 2, thN: 4, shN: 0, thF: 4, shF: 0 } },
    ],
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
    base: 'hook', dur: 4400, pin: { joint: 'neck', x: 64 },
    frames: [
      { t: 0, p: { ch: -96, hd: -98, thF: 150, shF: 70, ftF: 100, thN: 100, shN: 205, ftN: 120, uaN: 110, faN: 111, uaF: 110, faF: 111 } },
      { t: 1, p: { ch: -100, hd: -104, thF: 168, shF: 80, ftF: 110, thN: 114, shN: 220, ftN: 130, uaN: 115, faN: 115, uaF: 115, faF: 115 } },
    ],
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
  'kegel-reverse': { base: 'hook', dur: 4000, hold: true, pin: { joint: 'hip', x: 98 }, frames: [{ t: 0, p: { uaN: 70, faN: 100, uaF: 70, faF: 100 } }] },
};
