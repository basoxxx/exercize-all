// figure.js (P2): skeleton FK + SVG renderer/animator. PHASE 0 STUB — frozen signatures, trivial bodies.
import { BASES, ANIMS } from '../data/poses.js';

/** → { [jointName]: {x,y} } after placement (pure) */
export function solve(pose, view = 'side', pin) {
  return {};
}

/** → interpolated full Pose (pure) */
export function poseAt(anim, t01) {
  const a = anim || ANIMS.idle;
  return { ...(BASES[a.base] || BASES.stand), ...((a.frames && a.frames[0] && a.frames[0].p) || {}) };
}

/** opts: {size=240, autoplay=true, speed=1, highlight=[], ground=true, controls=false}
 *  → { el, play(), pause(), toggle(), seek(t01), setAnim(animId), setSpeed(x), setHighlight(muscles), destroy(), get playing() } */
export function createFigure(container, animId, opts = {}) {
  const size = opts.size ?? 240;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('class', 'fig');
  el.setAttribute('viewBox', '0 0 200 200');
  el.setAttribute('width', size);
  el.setAttribute('height', size);
  if (container) container.appendChild(el);
  let playing = false;
  return {
    el,
    play() { playing = true; },
    pause() { playing = false; },
    toggle() { playing = !playing; },
    seek(t01) {},
    setAnim(id) {},
    setSpeed(x) {},
    setHighlight(muscles) {},
    destroy() { playing = false; el.remove(); },
    get playing() { return playing; },
  };
}

/** → SVG markup string of the static pose at thumbT */
export function figureThumb(animId, { size = 72, highlight = [] } = {}) {
  return `<svg class="fig fig-thumb" viewBox="0 0 200 200" width="${size}" height="${size}" aria-hidden="true"></svg>`;
}
