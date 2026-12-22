/* What in a reading of GitHub deserves a notice. Being absent from the reading before is not enough: lists are cut
   short, readings fail, and an old conversation moves again whenever anyone comments. So each thing is told once, and
   only while it is recent. */

const NEWS_FOR_MS = 24 * 3600000, TOLD_KEPT = 400;
/* what this computer already announced, or found there when it started */
let toldNews = new Set(load('githubtold', []));
const REASONS_TO_TELL = ['mention', 'team_mention', 'assign'];
/* asked again after an answer, a review is news once more */
const reviewKey = pull => `review ${pull.url} ${pull.asked_at}`;
/* GitHub keeps saying "mention" for every later comment, so a conversation counts once */
const mentionKey = entry => `mention ${entry.id}`;
const isRecent = (at, now) => now - Date.parse(at) < NEWS_FOR_MS;

function markTold(keys) {
  if (keys.every(key => toldNews.has(key))) return;
  toldNews = new Set([...toldNews, ...keys].slice(-TOLD_KEPT));
  store('githubtold', [...toldNews]);
}
/* the kind of notice and its data. Without a reading before, all of it was already there. */
function githubNews(before, after, now = Date.now()) {
  const mentions = after.inbox.filter(entry => REASONS_TO_TELL.includes(entry.reason));
  const isNews = (key, at) => !!before && !toldNews.has(key) && isRecent(at, now);
  const mine = new Map(before?.mine.map(pull => [pull.url, pull]));
  const news = [
    ...after.waiting.filter(pull => isNews(reviewKey(pull), pull.asked_at)).map(pull => ['review', pull]),
    ...after.mine.filter(pull => pull.checks.failed && mine.has(pull.url) && !mine.get(pull.url).checks.failed).map(pull => ['cifailed', pull]),
    ...(before?.inboxRead ? mentions.filter(entry => isNews(mentionKey(entry), entry.at)) : []).map(entry => ['mention', entry])
  ];
  markTold([...after.waiting.map(reviewKey), ...mentions.map(mentionKey)]);
  return news;
}

/* "agora", "há 5 min", "há 3 dias" */
const AGE_UNITS = [['day', 86400000], ['hour', 3600000], ['minute', 60000]];
function ageText(at, now = Date.now()) {
  const age = Math.max(0, now - at), [unit, size] = AGE_UNITS.find(([, size]) => age >= size) ?? ['second', Infinity];
  return new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' }).format(-Math.floor(age / size), unit);
}
/* nothing when GitHub did not say when */
const ageOf = at => Number.isNaN(Date.parse(at)) ? '' : ageText(Date.parse(at));
