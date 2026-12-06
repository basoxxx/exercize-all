// poses.js (P2): base poses + animations. PHASE 0 STUB — BASES are final, ANIMS holds only 'idle'.

export const BASES = {
  stand:  {sp:180,ch:180,hd:180, uaN:0,faN:0,uaF:0,faF:0, thN:0,shN:0,ftN:90, thF:0,shF:0,ftF:90},
  plank:  {sp:107,ch:107,hd:112, uaN:0,faN:0,uaF:0,faF:0, thN:-73,shN:-73,ftN:10, thF:-73,shF:-73,ftF:10},
  forearm:{sp:98,ch:98,hd:102,  uaN:0,faN:90,uaF:0,faF:90, thN:-82,shN:-82,ftN:10, thF:-82,shF:-82,ftF:10},
  quad:   {sp:90,ch:90,hd:100,  uaN:0,faN:0,uaF:0,faF:0, thN:0,shN:-90,ftN:-90, thF:0,shF:-90,ftF:-90},
  prone:  {sp:90,ch:90,hd:90,   uaN:90,faN:90,uaF:90,faF:90, thN:-90,shN:-90,ftN:-90, thF:-90,shF:-90,ftF:-90},
  supine: {sp:-90,ch:-90,hd:-90, uaN:90,faN:90,uaF:90,faF:90, thN:90,shN:90,ftN:180, thF:90,shF:90,ftF:180},
  hook:   {sp:-90,ch:-90,hd:-90, uaN:90,faN:90,uaF:90,faF:90, thN:135,shN:45,ftN:90, thF:135,shF:45,ftF:90},
  sit:    {sp:180,ch:180,hd:180, uaN:20,faN:60,uaF:20,faF:60, thN:90,shN:90,ftN:180, thF:90,shF:90,ftF:180},
  hang:   {sp:180,ch:180,hd:180, uaN:180,faN:180,uaF:180,faF:180, thN:0,shN:0,ftN:60, thF:0,shF:0,ftF:60},
  frontStand: {sp:180,ch:180,hd:180, uaN:8,faN:4,uaF:-8,faF:-4, thN:3,shN:0,ftN:20, thF:-3,shF:0,ftF:-20},
};

/** @typedef Anim { view?, base, dur, mode?, hold?, pin?, props?, frames:[{t, p, ease?}], thumbT? } */
/** @type {Record<string, Anim>} */
export const ANIMS = {
  idle: { base: 'stand', dur: 3500, hold: true, frames: [{ t: 0, p: {} }] },
};
