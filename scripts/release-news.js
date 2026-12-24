/* What is new in each version, as the island shows it (src/settings/version-news.js). It is written along with each change,
   under 'next', and here it gets the number and the day of the version. */

const vm = require('node:vm');

const NEWS_FILE = 'src/settings/version-news.js';
const WAITING = "version: 'next', date: ''";
/* older ones are in the island itself, unless it was not updated for long */
const SENT_AHEAD = 12;

const newsIn = text => JSON.parse(JSON.stringify(vm.runInNewContext(`${text}\n;VERSION_NEWS`)));
const saysSomething = ({ version, date, ...texts }) => Object.values(texts).every(({ news, fixed }) => news.length + fixed.length > 0);

/* The text of the file for this version. Run again after stopping halfway, it is already there and stays. */
function newsFor(text, version, day = new Date()) {
  const isWritten = asked => newsIn(text).some(one => one.version === asked && saysSomething(one));
  if (isWritten(version)) return text;
  if (!isWritten('next') || !text.includes(WAITING)) throw new Error(`Nothing says what is new in ${version}. Write it under 'next' in ${NEWS_FILE}.`);
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(part => String(part).padStart(2, '0')).join('-');
  return text.replace(WAITING, `version: '${version}', date: '${date}'`);
}
/* what goes in latest.json, for who wants to know before updating */
const newsToSend = text => newsIn(text).filter(({ version }) => version !== 'next').slice(0, SENT_AHEAD);
module.exports = { NEWS_FILE, newsIn, newsFor, newsToSend };
