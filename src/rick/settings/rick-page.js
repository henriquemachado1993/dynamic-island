/* The page of Rick in the settings: his parts stay in sight at the side, and the open one is beside them. Each part is
   drawn by its own file, which adds { draw, opens, isMissing } to RICK_PARTS; `opens` reads what it shows. */

const RICK_PARTS = {};
const RICK_MENU = { rick: ['rick', 'rick.part_start'], rickai: ['agent', 'rick.part_ai'], rickhear: ['mic', 'rick.part_hear'], rickspeak: ['vol', 'rick.part_speak'], rickask: ['lock', 'rick.part_ask'], rickrules: ['lines', 'rick.part_rules'], rickconnect: ['plug', 'rick.part_connect'], rickmemory: ['memory', 'rick.part_memory'] };
const isRickPage = page => Object.hasOwn(RICK_MENU, page);
TAB_WIDTHS.set = () => isRickPage(S.sub) ? CARD_WIDTH : 460;

/* ---------- what the parts are made of ---------- */
const partTitle = (name, hint) => `<div class="part-title"><b>${name}</b><small>${hint}</small></div>`;
const rowSaying = (title, hint, control = '', lead = '') => `<div class="row">${lead}<span class="g wrap">${title}${hint ? `<small class="wrap">${hint}</small>` : ''}</span>${control}</div>`;
const switchFor = (act, isOn, label) => `<button class="tog" role="switch" aria-checked="${!!isOn}" data-do="${act}" aria-label="${label}"></button>`;
const inCard = rows => `<div class="card">${rows}</div>`;
/* options: [[value, name]] */
const choiceOf = (act, options, chosen) => `<div class="seg">${options.map(([value, name]) => `<button data-do="${act}:${value}" aria-pressed="${value === chosen}">${name}</button>`).join('')}</div>`;
/* one at a time, so the page stays short */
let openedFold = '';
const foldRow = (name, title, summary, inside) => `<button class="row" data-do="rickfold:${name}" aria-expanded="${openedFold === name}"><span class="g">${title}${summary ? `<small class="wrap">${summary}</small>` : ''}</span>${I('more')}</button>${openedFold === name ? inside() : ''}`;
/* what is deleted here has to be downloaded, or pasted, again */
const isDeleting = what => S.confirming === 'delete-' + what;
const deleteButton = (what, label) => bt('confirm:delete-' + what, 'trash', label, 'sm');
const deleteRow = (act, question, hint = '') => rowSaying(question, hint, fixButton(fix('confirm:', tr('check.cancel'))) + fixButton(fix(act, tr('rick.delete')), 'a'));

/* ---------- the page ---------- */
const menuItem = ([page, [symbol, name]]) => `<button class="part-link" data-do="sub:${page}"${cfg.rick.on ? S.sub === page ? ' aria-current="page"' : '' : ' disabled'}>${I(symbol)}<span class="g">${tr(name)}</span>${cfg.rick.on && RICK_PARTS[page]?.isMissing?.() ? `<span class="warned">${I('alert')}</span>` : ''}</button>`;
const rickMenu = () => `<nav class="rick-menu" aria-label="Rick"><button class="menu-back" data-do="sub:" data-tip="${tr('tab.set')}">${I('back')}Rick</button>${Object.entries(RICK_MENU).map(menuItem).join('')}<div class="rick-power"><span class="g">${tr('rick.use')}</span>${switchFor('rickon', cfg.rick.on, tr('rick.use'))}</div></nav>`;
const rickIsOff = () => `<div class="rick-is-off"><b>${tr('rick.is_off')}</b><small>${tr('rick.is_off_hint')}</small><button class="p a fix" data-do="rickon">${tr('rick.turn_on')}</button></div>`;
for (const page of Object.keys(RICK_MENU)) SUB[page] = () => `<div class="rick-settings">${rickMenu()}<section class="rick-part">${cfg.rick.on ? RICK_PARTS[page].draw() : rickIsOff()}</section></div>`;

const readRickPart = page => { if (cfg.rick.on) RICK_PARTS[page]?.opens?.() };
/* from anywhere in the island */
function openRickPart(page) { S.exp = 'hub'; A.tab('set'); A.sub(page); TAB_SHOWN.set?.(true) }
const opensSettingPage = A.sub;
Object.assign(A, {
  sub(page) { opensSettingPage(page); S.confirming = openedFold = ''; readRickPart(page) },
  rickfold(name) { openedFold = openedFold === name ? '' : name },
  rickon() { saveRick({ on: !cfg.rick.on }); readRickPart(S.sub) }
});
