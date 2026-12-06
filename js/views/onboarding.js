// onboarding.js (P1): PHASE 0 STUB — renders the route name plus a dev shortcut to mark the profile onboarded.
import * as ui from '../core/ui.js';
import * as store from '../core/store.js';
import * as router from '../core/router.js';

/** @param {HTMLElement} container  @param {{path:string[], query:Record<string,string>}} params */
export function render(container, params) {
  ui.setChrome({ title: '', tabs: false, header: false });
  container.append(
    ui.h('h1', { class: 't-title', style: { marginTop: '16px' } }, 'onboarding'),
    ui.h('div', { style: { marginTop: '24px' } }, ui.button('Inizia', {
      onClick: () => {
        store.update('profile', (p) => { p.onboarded = true; });
        router.navigate('#/home');
      },
    })),
  );
  return () => {};
}
