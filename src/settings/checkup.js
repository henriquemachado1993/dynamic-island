/* The checkup: what each part in use needs, whether it is there, and one button to get it. */

Object.assign(P, { alert: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500v5.500M12 16.300h.01"/>', redo: '<path d="M19 12a7 7 0 1 1-2-5M19 4v4h-4"/>' });
const CHECK_SYMBOLS = { ok: 'ok', missing: 'alert', optional: 'minus', wait: 'redo' };
/* what Windows and the other programs answered, or null before asking */
let findings = null;

const fix = (act, name) => ({ act, name });
const checkAutostart = () => ({ name: tr('settings.autostart'), ...auto ? { state: 'ok', text: tr('check.on') } : { state: 'optional', text: tr('check.off'), fix: fix('auto', tr('common.enable')) } });
function checkShortcut() {
  const name = tr('keys.open');
  if (!cfg.keys) return { name, state: 'optional', text: tr('keys.off'), fix: fix('pickkeys', tr('check.choose')) };
  if (!shortcutWorks('open')) return { name, state: 'missing', text: failText('open'), fix: fix('pickkeys', tr('check.choose')) };
  return { name, state: 'ok', text: cfg.keys.label };
}
function checkWeather() {
  const name = tr('tab.weather');
  if (weatherBlocked()) return { name, state: 'missing', text: tr('check.location_off'), fix: fix('tab:weather', tr('check.solve')) };
  if (!weather) return weatherError ? { name, state: 'missing', text: tr('weather.failed'), fix: fix('wrefresh', tr('common.retry')) } : { name, state: 'wait', text: tr('weather.loading') };
  return { name, state: 'ok', text: cfg.city ? cfg.city.name : tr('weather.my_location') };
}
function checkMessages() {
  const name = tr('tab.msgs');
  if (findings.notifications_denied || S.messagesBlocked) return { name, state: 'missing', text: tr('check.notifications_denied'), fix: fix('msgprivacy', tr('check.open_settings')) };
  return cfg.chats.on ? { name, state: 'ok', text: tr('check.on') } : { name, state: 'optional', text: tr('check.messages_off'), fix: fix('tab:msgs', tr('common.view')) };
}
/* the programs the island can install and sign in to; the names are the ones checkup.rs knows */
const HELPERS = { claude: { name: 'Claude Code', program: 'Claude Code', maker: 'Anthropic' }, github: { name: 'GitHub', program: 'GitHub CLI', maker: 'GitHub' }, grok: { name: 'Grok', program: 'Grok Build', maker: 'xAI' },
  codex: { name: 'Codex', program: 'Codex CLI', maker: 'OpenAI' }, copilot: { name: 'Copilot', program: 'Copilot CLI', maker: 'GitHub' }, antigravity: { name: 'Antigravity', program: 'Antigravity CLI', maker: 'Google' }, ollama: { name: 'Ollama', program: 'Ollama', maker: 'Ollama' }, visual_c: { name: 'Visual C++', program: 'Visual C++', maker: 'Microsoft' } };
/* told when a step ends, whichever page asked for it: (helper, doing, done) */
const WHEN_HELPED = [];
/* the row while the program is missing or being set up, and nothing once it is there */
function checkInstalled(helper) {
  const { name, program, maker } = HELPERS[helper];
  if (S.helperBusy?.helper === helper) return { name, state: 'wait', text: tr('check.' + S.helperBusy.doing) };
  if (findings[helper]) return null;
  const failed = S.installFailed === helper;
  if (failed || !findings.installer) return { name, state: 'missing', text: tr(failed ? 'check.install_failed' : 'check.no_installer'), fix: fix('helperpage:' + helper, tr('check.open_page')) };
  return { name, state: 'missing', text: tr('check.not_installed', { program }), fix: fix('confirm:install-' + helper, tr('check.install')), confirm: { id: 'install-' + helper, text: tr('check.install_terms', { program, maker }), fix: fix('install:' + helper, tr('check.install')) } };
}
const signedOut = helper => ({ name: HELPERS[helper].name, state: 'missing', text: tr('check.signed_out'), fix: fix('signin:' + helper, tr('check.sign_in')) });
function checkClaude() {
  const { name } = HELPERS.claude, missing = checkInstalled('claude');
  if (missing) return missing;
  if (!usage) return { name, state: 'wait', text: tr('check.checking') };
  if (usage.error === 'login') return signedOut('claude');
  if (!S.hooksOn) return { name, state: 'optional', text: S.hooksError ? tr('agent.connect_failed', { reason: S.hooksError }) : tr('check.not_connected'), fix: fix('confirm:hooks', tr('check.connect')), confirm: { id: 'hooks', text: tr('agent.connect_hint'), fix: fix('hooks:on', tr('check.connect')) } };
  return usage.error ? { name, state: 'optional', text: tr('usage.failed'), fix: fix('recheck', tr('common.retry')) } : { name, state: 'ok', text: tr('check.connected') };
}
function checkGithub() {
  const { name } = HELPERS.github;
  if (!cfg.github) return { name, state: 'optional', text: tr('check.github_off'), fix: fix('tab:github', tr('common.view')) };
  const missing = checkInstalled('github');
  if (missing) return missing;
  // Installed after the last reading: that one says nothing about it.
  if (!github || github.error === 'no_cli') return { name, state: 'wait', text: tr('check.checking') };
  if (github.error === 'login') return signedOut('github');
  return github.error ? { name, state: 'missing', text: tr('github.failed'), fix: fix('recheck', tr('common.retry')) } : { name, state: 'ok', text: tr('check.connected') };
}
/* only for who chose to follow it */
const checkGrok = () => checkInstalled('grok') ?? (findings.grok_ready ? { name: HELPERS.grok.name, state: 'ok', text: tr('check.found') } : signedOut('grok'));
const checkOther = agent => ({ name: BRAND_NAMES[agent], ...findings[agent] ? { state: 'ok', text: tr('check.found') } : { state: 'optional', text: tr('check.not_found') } });

/* only the parts in use: nobody is told to install what they chose not to see */
const toSolve = ({ state }) => state === 'missing';
/* what needs the user comes first */
const checks = () => allChecks().sort((a, b) => toSolve(b) - toSolve(a));
const allChecks = () => [checkAutostart(), checkShortcut(), ...forecastOn() ? [checkWeather()] : [], ...tabOn('msgs') ? [checkMessages()] : [], ...agentsOn() ? [checkClaude(), checkOther('codex'), checkOther('copilot'), ...EXPERIMENTAL_AGENTS.filter(agent => cfg.agents.includes(agent)).map(agent => agent === 'grok' ? checkGrok() : checkOther(agent))] : [], ...tabOn('github') ? [checkGithub()] : []];

const fixButton = ({ act, name }, look = '') => `<button class="p fix ${look}" data-do="${act}">${name}</button>`;
const checkRow = ({ name, state, text, fix, confirm }) => {
  const asking = confirm && S.confirming === confirm.id;
  return `<div class="row check ${state}${asking ? ' confirming' : ''}">${I(CHECK_SYMBOLS[state])}<span class="g wrap">${esc(name)}<small class="wrap">${esc(asking ? confirm.text : text)}</small></span>${asking ? fixButton({ act: 'confirm:', name: tr('check.cancel') }) + fixButton(confirm.fix, 'a') : fix ? fixButton(fix) : ''}</div>`;
};
function checkSummary() {
  if (!findings) return '';
  const missing = checks().filter(toSolve).length;
  return missing ? tr('check.to_solve', { n: missing }) : tr('check.all_good');
}
/* the page it was opened from, to go back to */
let checkFrom = '';
SUB.check = () => back(tr('check.title'), checkFrom) + (findings ? checks().map(checkRow).join('') + `<button class="p flat" data-do="recheck">${tr('check.again')}</button>` : `<div class="zone">${tr('check.checking')}</div>`);
const checkupRow = () => `<button class="row" data-do="checkup"><span class="g">${tr('check.title')}</span><small class="${findings && checks().some(toSolve) ? 'warned' : ''}">${checkSummary()}</small>${I('more')}</button>`;

async function lookAround() {
  const [found, starts] = await Promise.all([invoke('checkup'), invoke('autostart', {})]);
  findings = found; auto = !!starts;
  draw();
}
/* what the programs say of themselves */
function askAgain() { usage = null; github = null; askUsage(); askGithub() }
/* one long step at a time: its row says what is going on until the program ends */
async function runHelper(helper, doing, command) {
  if (S.helperBusy) return;
  S.confirming = ''; S.installFailed = ''; S.helperBusy = { helper, doing }; draw();
  const done = await invoke(command, { helper });
  S.helperBusy = null;
  if (doing === 'installing' && !done) S.installFailed = helper;
  askAgain();
  await lookAround();
  WHEN_HELPED.forEach(tell => tell(helper, doing, done));
}
Object.assign(A, {
  checkup() { S.exp = 'hub'; S.tab = 'set'; if (S.sub !== 'check') checkFrom = S.sub === 'general' ? 'general' : ''; A.sub('check'); S.confirming = ''; lookAround(); if (agentsOn() && !usage) askUsage() },
  recheck() { S.installFailed = ''; askAgain(); if (forecastOn()) loadWeather(); lookAround() },
  confirm(what) { S.confirming = what },
  pickkeys() { S.sub = 'keys'; if (S.rec !== 'open') A.record('open') },
  install(helper) { runHelper(helper, 'installing', 'install_helper') },
  signin(helper) { runHelper(helper, 'signing_in', 'sign_in_helper') },
  helperpage(helper) { invoke('helper_page', { helper }) }
});
