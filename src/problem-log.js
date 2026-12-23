/* The record of problems: off until the user turns it on, kept on this computer and never sent. The file is written by
   problem_log.rs; here is what the page tells it, and its page in the settings. */

/* goes around `invoke`, which tells its own failures here */
const tellLog = (command, given) => T_.core.invoke(command, given).catch(() => {});
/* an error may quote what it was reading, such as a note, so that stays out. One word between ' ' is a name in the code. */
const withoutQuotes = text => text.replace(/"[\s\S]*"/g, '"…"').replace(/'[^']*\s[^']*'/g, "'…'");
const placesIn = stack => (stack ?? '').split('\n').filter(line => /^\s*at /.test(line)).slice(0, 6).map(line => line.trim()).join('\n');
const problemText = reason => reason instanceof Error || reason?.stack
  ? `${reason.name}: ${withoutQuotes(String(reason.message))}\n${placesIn(reason.stack)}`
  : withoutQuotes(typeof reason === 'string' ? reason : JSON.stringify(reason) ?? 'unknown');
function noteProblem(place, reason) { if (cfg.log) tellLog('note_problem', { place: String(place), what: problemText(reason) }) }

/* whatever the page already complains about in its console */
const complain = console.error.bind(console);
console.error = (...said) => { complain(...said); if (said.length > 1) noteProblem(said[0], said.at(-1)); else noteProblem('page', said[0]) };
window.addEventListener('error', e => noteProblem('page', e.error ?? e.message));
window.addEventListener('unhandledrejection', e => noteProblem('page', e.reason));
if (cfg.log) tellLog('switch_problem_log', { on: true });

/* ---------- in the settings ---------- */
let logSize = 0, logStep = '';
async function measureLog() { logSize = await invoke('problem_log_size') ?? 0; draw() }
const logButtons = () => logStep === 'asking'
  ? `<div class="row log-row"><span class="g wrap">${tr('log.delete_ask')}</span><button class="p fix" data-do="keeplog">${tr('check.cancel')}</button><button class="p a fix" data-do="deletelog">${tr('log.delete')}</button></div>`
  : `<div class="row log-row"><span class="g wrap">${tr('log.written')}<small>${logSize ? Math.ceil(logSize / 1024) + ' KB' : tr('log.empty')}</small></span>${logSize ? ['open', 'copy', 'askdelete'].map(act => `<button class="p fix" data-do="${act}log">${tr({ open: 'log.open', copy: logStep === 'copied' ? 'clip.copied' : 'log.copy', askdelete: 'log.delete' }[act])}</button>`).join('') : ''}</div>`;
SUB.log = () => back(tr('log.title'), 'general') + toggle(tr('log.switch'), cfg.log, 'switchlog') + `<div class="hint">${tr('log.how')}</div>` + logButtons() + `<div class="hint">${tr('log.hint')}</div>`;
const logRow = () => `<button class="row" data-do="logpage"><span class="g">${tr('log.title')}</span><small>${tr(cfg.log ? 'check.on' : 'check.off')}</small>${I('more')}</button>`;
Object.assign(A, {
  logpage() { A.sub('log'); logStep = ''; measureLog() },
  async switchlog() { cfg.log = !cfg.log; store('cfg', cfg); await tellLog('switch_problem_log', { on: cfg.log }); measureLog() },
  openlog() { invoke('open_problem_log') },
  async copylog() { logStep = await invoke('copy_problem_log') === undefined ? '' : 'copied'; draw() },
  askdeletelog() { logStep = 'asking' }, keeplog() { logStep = '' },
  async deletelog() { logStep = ''; await invoke('delete_problem_log'); measureLog() }
});
