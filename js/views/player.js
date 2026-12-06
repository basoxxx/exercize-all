// player.js (P3): PHASE 0 STUB — renders the route name.
import * as ui from '../core/ui.js';

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container, params) {
  ui.setChrome({ title: 'Allenamento', tabs: false });
  container.append(ui.h('h1', { class: 't-title', style: { marginTop: '16px' } }, 'workout'));
  if (params.path.length) container.append(ui.h('p', { class: 't-2' }, params.path.join(' / ')));
  return () => {};
}
