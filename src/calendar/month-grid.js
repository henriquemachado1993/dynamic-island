/* A month, with the days around it so that it never changes height. Also where the day of a reminder is picked. */

/* how many months away from this one */
let month = 0;
const GRID_DAYS = 42, MOST_DOTS = 3;
const upperFirst = text => text[0].toUpperCase() + text.slice(1);
const firstOfMonth = (now = new Date()) => new Date(now.getFullYear(), now.getMonth() + month, 1);
const gridStart = () => { const first = firstOfMonth(); return addDays(first, -first.getDay()) };
const monthsAway = (day, now = new Date()) => (day.getFullYear() - now.getFullYear()) * 12 + day.getMonth() - now.getMonth();
const weekdayNames = () => Array.from({ length: 7 }, (_, day) => `<i>${dateText(new Date(2023, 0, 1 + day), { weekday: 'short' }).replace('.', '')}</i>`).join('');

const dayDots = levels => levels.length ? `<span class="dots">${levels.slice(0, MOST_DOTS).map(level => `<u class="${level}"></u>`).join('')}</span>` : '';
/* `dayAct` gives the action of a day; without it the days are only read */
function dayCell(day, { dayAct, chosen, marks }) {
  const levels = marks?.get(day.toDateString()) ?? [], isOut = day.getMonth() !== firstOfMonth().getMonth();
  const look = ['day', isOut && 'out', isSameDay(day, Date.now()) && 'today'].filter(Boolean).join(' '), inside = day.getDate() + dayDots(levels);
  if (!dayAct) return `<span class="${look}">${inside}</span>`;
  const name = dateText(day, { day: 'numeric', month: 'long' }) + (levels.length ? `, ${tr('remind.count', { n: levels.length })}` : '');
  return `<button class="${look}" data-do="${dayAct(day)}" aria-pressed="${!!chosen && isSameDay(day, chosen)}" aria-label="${name}">${inside}</button>`;
}
/* `todayAct` is there when there is somewhere to come back from */
function monthGrid({ todayAct, ...days }) {
  const first = firstOfMonth(), start = gridStart();
  return `<div class="month"><div class="month-head"><b class="g">${upperFirst(dateText(first, { month: 'long' }))} <span>${first.getFullYear()}</span></b>${todayAct ? `<button class="p fix" data-do="${todayAct}">${tr('remind.today')}</button>` : ''}${bt('month:-1', 'earlier', tr('now.previous_month'), 'n sm')}${bt('month:1', 'later', tr('now.next_month'), 'n sm')}</div>
    <div class="days">${weekdayNames()}${Array.from({ length: GRID_DAYS }, (_, n) => dayCell(addDays(start, n), days)).join('')}</div></div>`;
}
Object.assign(P, { earlier: '<path d="M14.500 6l-6 6 6 6"/>', later: '<path d="M9.500 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>' });
Object.assign(A, { month(n) { month += +n }, thismonth() { month = 0 } });
