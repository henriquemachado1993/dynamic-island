/* The side of the memory page with the conversations of other days, and the button that starts all of it over. */

/* the day that is unfolded, and the shorter time waiting for a yes because it deletes something */
let openPastDay = '', shorterPast = null;
const pastTalk = talk => `<div class="row past-talk"><span class="g wrap">${esc(talk.user)}<small class="wrap">${esc(pastAnswer(talk))}</small></span>${bt('pastdrop:' + talk.id, 'x', tr('rick.past_drop'), 'n sm')}</div>`;
function pastDay([day, talks]) {
  const isOpen = openPastDay === day;
  if (isDeleting('day-' + day)) return deleteRow('pastdaydrop:' + day, tr('rick.past_day_ask', { day: pastDayName(day) }));
  return `<div class="row past-day"><button class="g past-fold" data-do="pastday:${day}" aria-expanded="${isOpen}">${I('more')}<span class="g">${pastDayName(day)}</span><small>${tr('rick.past_count', { n: talks.length })}</small></button>${deleteButton('day-' + day, tr('rick.past_day_drop'))}</div>${isOpen ? talks.map(pastTalk).join('') : ''}`;
}
const keptForName = days => days ? tr('rick.past_days', { n: days }) : tr('rick.past_always');
const keptForRow = () => shorterPast != null ? deleteRow('pastshorter', tr('rick.past_shorter_ask', { n: shorterPast })) : `<div class="row past-for"><span class="g">${tr('rick.past_for')}</span>${choiceOf('pastfor', KEEPS_PAST_FOR.map(days => [days, keptForName(days)]), cfg.rick.pastDays)}</div>`;
function pastList() {
  if (!pastTalks) return `<div class="row"><span class="g">${tr('rick.looking')}</span></div>`;
  return pastTalks.length ? inCard(pastDays().map(pastDay).join('')) : `<div class="row"><span class="g">${tr('rick.past_none')}</span></div>`;
}
const pastPart = () => inCard(rowSaying(tr('rick.keeps_past'), tr('rick.keeps_past_hint'), switchFor('rickpast', cfg.rick.keepsPast, tr('rick.keeps_past'))) + (cfg.rick.keepsPast ? keptForRow() : '')) + pastList();
const startOverRow = () => (isDeleting('everything') ? deleteRow('startover', tr('rick.start_over_ask'), tr('rick.start_over_hint')) : `<button class="row" data-do="confirm:delete-everything">${I('trash')}<span class="g">${tr('rick.start_over')}<small class="wrap">${tr('rick.start_over_keeps')}</small></span></button>`);

const keepPastFor = days => { saveRick({ pastDays: days }); shorterPast = null; readPast() };
Object.assign(A, {
  rickpast() { saveRick({ keepsPast: !cfg.rick.keepsPast }); invoke('rick_hear_anew'); wokenAt = 0 },
  pastfor(days) { if (pastOlderThan(+days).length) shorterPast = +days; else keepPastFor(+days) },
  pastshorter() { keepPastFor(shorterPast) },
  pastday(day) { openPastDay = openPastDay === day ? '' : day },
  pastdaydrop(day) { S.confirming = ''; forgetPast(pastTalks.filter(({ at }) => at.startsWith(day)).map(({ id }) => id)) },
  pastdrop(id) { forgetPast([+id]) },
  startover() { S.confirming = ''; rickMemories.all().forEach(({ id }) => rickMemories.remove(id)); rickTalk = null; forgetPast(null) }
});
const cancelsConfirming = A.confirm;
A.confirm = what => { shorterPast = null; cancelsConfirming(what) };
