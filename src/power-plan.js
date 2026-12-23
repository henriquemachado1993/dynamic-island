/* The power plan: picked by hand, or following what the user is doing. That one is off until turned on: it changes a
   setting of the whole computer. */

/* { plan, available, removable } from power/mod.rs, once it is asked for */
let power = null, unlocking = '';
const AWAY_CHOICES = [['0', 'power.never'], ['5', '5 min'], ['10', '10 min'], ['30', '30 min']];
const PLAN_NAMES = { ultimate: 'power.ultimate', high: 'power.high', balanced: 'power.balanced', saver: 'power.saver' };
const planName = plan => tr(PLAN_NAMES[plan] ?? 'power.other');
const hasPlan = plan => !!power?.available.includes(plan);

const switchPower = () => invoke('power_switching', { on: cfg.power, awayMinutes: +cfg.poweraway });
listen('power', reading => { power = reading; draw() });

/* ---------- unlocking the strongest one ---------- */
async function unlockUltimate() {
  if (unlocking === 'busy') return;
  unlocking = 'busy'; draw();
  unlocking = await invoke('unlock_ultimate') ? '' : 'failed';
  draw();
}
/* ---------- taking it away ---------- */
let removing = '';
async function removeUltimate() {
  if (removing === 'busy') return;
  // Who takes it away does not want it suggested.
  cfg.powertip = true; store('cfg', cfg);
  removing = 'busy'; draw();
  removing = await invoke('remove_ultimate') ? '' : 'failed';
  draw();
}

/* offered once, after the first game played without it */
Object.assign(RANK, { powertip: 1 });
N.powertip = () => [I('bolt', 1), tr('power.tip'), tr('power.tip_hint'), `<button class="p a fix" data-do="unlockultimate">${tr('power.unlock')}</button>`, 440];
function suggestUltimate() {
  if (!cfg.power || !power || hasPlan('ultimate') || cfg.powertip) return;
  cfg.powertip = true; store('cfg', cfg);
  flash('powertip', 15000);
}

/* ---------- in the settings ---------- */
const removeButton = plan => plan === 'ultimate' && power.removable ? bt('askremoveplan', 'trash', tr('power.remove'), 'n sm') : '';
const isRemoving = plan => plan === 'ultimate' && power.removable && !!removing;
/* the question takes the place of the plan it is about */
const planChoice = plan => isRemoving(plan) ? removeQuestion() : `<div class="row power-choice"><button class="g" data-do="useplan:${plan}" aria-pressed="${power.plan === plan}">${I('ok')}${planName(plan)}</button>${removeButton(plan)}</div>`;
const removeQuestion = () => `<div class="row asks"><span class="g wrap">${tr(removing === 'failed' ? 'power.remove_failed' : 'power.remove_ask')}<small class="wrap">${tr('power.remove_hint')}</small></span>${removing === 'busy' ? '' : `<button class="p fix" data-do="keepplan">${tr('check.cancel')}</button><button class="p a fix" data-do="removeplan">${tr('power.remove')}</button>`}</div>`;
const planChoices = () => !power ? '' : `<div class="group-title">${tr('power.plan')}</div><div class="card">${power.available.map(planChoice).join('')}</div>` + unlockRow();
const planLine = (text, plan) => `<div class="row"><span class="g">${tr(text)}</span><small${power?.plan === plan ? ' class="in-use"' : ''}>${planName(plan)}</small></div>`;
const unlockRow = () => hasPlan('ultimate') ? '' : `<div class="row"><span class="g wrap">${tr('power.ultimate')}<small class="wrap">${tr(unlocking === 'failed' ? 'power.unlock_failed' : 'power.unlock_hint')}</small></span><button class="p fix" data-do="unlockultimate"${unlocking === 'busy' ? ' disabled' : ''}>${tr('power.unlock')}</button></div>`;
/* a computer may have none of the strong ones, and then there is nothing to change to */
const playingPlan = () => ['ultimate', 'high'].find(hasPlan) ?? 'balanced';
const powerDetails = () => !power ? '' : `<div class="card">${planLine('power.while_playing', playingPlan())}${planLine('power.normally', 'balanced')}${+cfg.poweraway && hasPlan('saver') ? planLine('power.while_away', 'saver') : ''}</div>`
  + (hasPlan('saver') ? line(tr('power.away_after'), seg('poweraway', AWAY_CHOICES.map(([minutes, name]) => [minutes, name.startsWith('power.') ? tr(name) : name]))) + `<div class="hint">${tr('power.away_hint')}</div>` : '');
const powerRows = () => planChoices() + (power ? `<div class="group-title">${tr('settings.automatic')}</div>` : '') + toggle(tr('power.title'), cfg.power, 'powerswitch') + `<div class="hint">${tr('power.hint')}</div>` + (cfg.power ? powerDetails() : '');
const openPage = A.sub;
Object.assign(A, {
  // Another program may have changed the plan since the last time.
  sub(page) { openPage(page); if (removing !== 'busy') removing = ''; if (page === 'games') invoke('power_plans') },
  useplan(plan) { invoke('use_plan', { plan }) },
  askremoveplan() { removing = 'ask' }, keepplan() { removing = '' }, removeplan() { removeUltimate() },
  powerswitch() { cfg.power = !cfg.power; store('cfg', cfg); switchPower() },
  unlockultimate() { unlockUltimate(); if (S.note?.k === 'powertip') next() }
});
