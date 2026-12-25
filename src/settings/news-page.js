/* What is new, in three places: after an update, in the settings, and before installing the next version. Nothing opens by
   itself: until it is seen, a dot shows the way. */

const OLDER_VERSIONS = 'https://github.com/henriquemachado1993/dynamic-island/releases';
const numbersOf = version => version.split('.').map(Number);
/* above zero when the first is the newer one */
function compareWithVersion(one, other) {
  const [first, second] = [one, other].map(numbersOf), at = first.findIndex((number, i) => number !== second[i]);
  return at < 0 ? 0 : first[at] - second[at];
}
const isPublished = ({ version }) => /^\d+\.\d+\.\d+$/.test(version);
/* those after one version, up to another */
const newsBetween = (all, after, upTo) => all.filter(one => isPublished(one) && compareWithVersion(one.version, after) > 0 && compareWithVersion(one.version, upTo) <= 0);
const publishedNews = () => VERSION_NEWS.filter(isPublished);

/* ---------- what was not seen yet ---------- */
/* the version the user had when they last saw what is new, or '' when there is nothing to see */
const newsSeenIn = () => load('newsseenin', '');
const unseenNews = () => appVersion && newsSeenIn() ? newsBetween(VERSION_NEWS, newsSeenIn(), appVersion) : [];
/* versions installed and never looked at add up */
const oweNews = before => { if (!newsSeenIn()) store('newsseenin', before) };
/* a version that waits to be installed stays there too, for who missed the notice */
TAB_BADGES.set = () => unseenNews().length > 0 || updateFound();
const newsDot = () => unseenNews().length ? '<i class="news-dot"></i>' : '';

/* ---------- how it is shown ---------- */
const newsTexts = one => one[languageInUse()] ?? one.en ?? {};
const listOf = value => Array.isArray(value) ? value : [];
/* it may also come from the internet, with the next version */
function changesOf(one) {
  const { news, fixed } = newsTexts(one);
  const added = listOf(news).map(change => listOf(change)).map(([what, how]) => `<li>${esc(what)}${how ? `<small>${esc(how)}</small>` : ''}</li>`).join('');
  const mended = listOf(fixed).map(what => `<li>${esc(what)}</li>`).join('');
  return (added && `<div class="group-title">${tr('news.new')}</div><ul>${added}</ul>`) + (mended && `<div class="group-title">${tr('news.fixed')}</div><ul class="mended">${mended}</ul>`);
}
function countChanges(versions) {
  const sum = kind => versions.reduce((all, one) => all + listOf(newsTexts(one)[kind]).length, 0);
  return [['news', 'news.count_new'], ['fixed', 'news.count_fixed']].map(([kind, text]) => [sum(kind), text]).filter(([n]) => n).map(([n, text]) => tr(text, { n })).join(' · ');
}
function newsDay(date) {
  const [year, month, day] = date.split('-').map(Number), isThisYear = year === new Date().getFullYear();
  return new Date(year, month - 1, day).toLocaleDateString(locale(), { day: 'numeric', month: 'long', ...(isThisYear ? {} : { year: 'numeric' }) });
}

/* the versions unfolded on the page */
let openNews = new Set();
function newsCard(one) {
  const { version, date } = one, isOpen = openNews.has(version), day = newsDay(date);
  return `<div class="card news-card"><button class="row" data-do="foldnews:${version}" aria-expanded="${isOpen}"><span class="g"><b>${version}</b><small>${isOpen ? day : `${day} · ${countChanges([one])}`}</small></span>${version === appVersion ? `<span class="news-mine">${tr('news.installed')}</span>` : ''}${I('more')}</button>${isOpen ? `<div class="changes">${changesOf(one)}</div>` : ''}</div>`;
}
SUB.news = () => back(tr('news.title'), 'general') + publishedNews().map(newsCard).join('')
  + `<button class="row" data-do="oldernews">${I('open')}<span class="g">${tr('news.older')}<small>${tr('news.older_hint')}</small></span></button>`;
const versionRow = () => appVersion ? `<button class="row into" data-do="opennews"><span class="g">${tr('news.title')}<small>Dynamic Island ${esc(appVersion)}</small></span>${newsDot()}${I('more')}</button>` : '';

N.updated = ({ version }) => {
  const unseen = unseenNews(), what = unseen.length > 1 ? tr('news.versions', { n: unseen.length }) : countChanges(unseen);
  return [`<span class="good">${I('ok')}</span>`, tr('update.done', { version: esc(version) }), what, unseen.length ? `<button class="p a fix" data-do="opennews">${tr('news.see')}</button>` : '', unseen.length ? 440 : 340];
};
Object.assign(A, {
  /* what is new for this person comes open, or else the version they have */
  opennews() {
    const unseen = unseenNews(), latest = publishedNews()[0];
    openNews = new Set((unseen.length ? unseen : latest ? [latest] : []).map(({ version }) => version));
    store('newsseenin', '');
    if (S.note?.k === 'updated') next();
    S.exp = 'hub'; S.tab = 'set'; A.sub('news');
  },
  foldnews(version) { if (!openNews.delete(version)) openNews.add(version) },
  oldernews() { invoke('open_link', { address: OLDER_VERSIONS }); S.exp = null }
});
