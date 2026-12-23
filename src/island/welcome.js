/* The first time the island opens: one question, so nobody sees tools they do not use. */

Object.assign(P, { code: '<path d="M8.500 7l-5 5 5 5M15.500 7l5 5-5 5"/>' });
/* Until it is answered, the question comes back each time the hub opens. */
if (!localStorage.cfg) { cfg.welcome = true; cfg.hidden = [...CODER_TABS] }

const useChoice = (use, symbol) => `<button class="choice" data-do="start:${use}">${I(symbol)}<b>${tr('use.' + use)}</b><span>${tr(`use.${use}_hint`)}</span></button>`;
const welcome = () => `<div class="x" style="--w:520px"><b>${tr('use.question')}</b><small>${tr('use.change_later')}</small><div class="choices">${useChoice('general', 'home')}${useChoice('coder', 'code')}</div>${update.possible ? updateSwitch() : ''}</div>`;
const hubView = V['x-hub'];
V['x-hub'] = () => cfg.welcome ? welcome() : hubView();
Object.assign(A, {
  start(use) { delete cfg.welcome; store('cfg', cfg); A.use(use); S.exp = 'hub'; A.tab('set'); A.checkup() }
});
const askFirstUse = () => { if (cfg.welcome) { A.hub(); draw() } };
