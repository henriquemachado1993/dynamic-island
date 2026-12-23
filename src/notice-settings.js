/* Which notices appear, in groups that open one at a time, and the quiet hours. */

/* every notice of NOTICES is in one group */
const NOTICE_GROUPS = {
  devices: ['output', 'bt', 'plugged', 'unplugged', 'padlow', 'charge', 'battery'],
  computer: ['vol', 'caps', 'downloaded', 'fulldrive', 'internet', 'restart', 'update'],
  news: ['message', 'rain'],
  agents: ['ask', 'attention', 'agentdone', 'limit', 'review', 'cifailed', 'mention'],
  reminders: ['remind', 'tdone']
};
const howMany = (on, total) => on < total ? tr('settings.some_notices', { n: on, total }) : tr('settings.all_notices');
const noticeSummary = () => {
  if (cfg.quiet.on) return tr('settings.quiet_summary', { from: hour(cfg.quiet.from), to: hour(cfg.quiet.to) });
  const all = noticesInUse();
  return howMany(all.filter(notice => !cfg.off.includes(notice)).length, all.length);
};
const quietRows = () => toggle(tr('settings.quiet'), cfg.quiet.on, 'quieton')
  + (cfg.quiet.on ? step('from', tr('settings.quiet_from'), cfg.quiet.from) + step('to', tr('settings.quiet_to'), cfg.quiet.to) + `<div class="hint">${tr('settings.quiet_hint')}</div>` : '');
const groupSwitches = (group, notices) => `<div class="card">${notices.map(notice => toggle(tr('notice.' + notice), !cfg.off.includes(notice), 'notice:' + notice)).join('')}${group === 'reminders' && tabOn('remind') ? toggle(tr('remind.sound'), cfg.remindsound, 'remindsound') : ''}</div>`;
function noticeGroup([group, members]) {
  const inUse = noticesInUse(), notices = members.filter(notice => inUse.includes(notice));
  if (!notices.length) return '';
  const open = S.noticeGroup === group, on = notices.filter(notice => !cfg.off.includes(notice)).length;
  return `<button class="row" data-do="noticegroup:${group}" aria-expanded="${open}"><span class="g">${tr('notices.' + group)}</span><small>${howMany(on, notices.length)}</small>${I('more')}</button>`
    + (open ? groupSwitches(group, notices) : '');
}
SUB.notices = () => back(tr('settings.notices')) + quietRows()
  + `<div class="group-title">${tr('settings.which_notices')}</div>` + Object.entries(NOTICE_GROUPS).map(noticeGroup).join('');
A.noticegroup = group => { S.noticeGroup = S.noticeGroup === group ? '' : group };
