/* While an app covers the whole screen the island is out of sight: what arrives is kept and told together afterwards.
   When that app is a game, it also counts how long it was played and reminds of a break. */

/* an answer is still wanted from these, so they come back whole */
const COMES_BACK_WHOLE = new Set(['powertip', 'ask', 'remind', 'remindurgent', 'tdone', 'battery', 'padlow', 'playbreak']);
const MISSED_GROUPS = { message: 'messages', downloaded: 'downloads', agentdone: 'agents', attention: 'agents', review: 'github', cifailed: 'github', mention: 'github' };
/* a game that closes uncovers the screen a moment before or after */
const GAME_ENDS_WITHIN = 1500, WORTH_TELLING_MS = 5 * 60000;
let missed = {}, comingBack = 0;
/* { name, file, since } */
let playing = null, played = null, breakTimer = 0;

/* a series or a film was on when the screen was covered, or when it was uncovered */
let wasWatching = false;
const holdsNotices = () => !!S.covered;
const countMissed = kind => { const group = MISSED_GROUPS[kind] ?? 'others'; if (!COMES_BACK_WHOLE.has(kind)) missed[group] = (missed[group] ?? 0) + 1 };
const missedText = () => Object.entries(missed).map(([group, n]) => tr('missed.' + group, { n })).join(' · ');
const missedCount = () => Object.values(missed).reduce((sum, n) => sum + n, 0);

listen('covered', on => {
  clearTimeout(comingBack);
  wasWatching = isWatching() || !on && wasWatching;
  if (on && cfg.gamemode) { S.covered = true; clearTimeout(tm) } else if (S.covered) comingBack = setTimeout(uncover, GAME_ENDS_WITHIN);
});
/* one missed thing speaks for itself; more than one, or the end of a game, become a summary */
function uncover() {
  const kept = [S.note, ...waiting].filter(Boolean), summed = missedCount() > 1 || !!played;
  S.covered = false; S.note = null;
  waiting = summed ? kept.filter(({ k }) => COMES_BACK_WHOLE.has(k)) : kept;
  if (summed) wait({ k: 'missed', ms: 12000, data: { played, playing: playing?.name, isWatched: wasWatching, text: missedText() } });
  missed = {}; played = null;
  next(); draw();
}
RANK.missed = 2; RANK.playbreak = 3;
N.missed = ({ played, playing, isWatched, text }) => {
  const title = played ? tr('game.played', { name: esc(played.name), time: playTime(played.time) }) : playing ? tr('game.while_playing', { name: esc(playing) }) : tr(isWatched ? 'game.while_watching' : 'game.while_covered');
  return [I(played || playing ? 'gamepad' : isWatched ? 'film' : 'bell'), title, text || tr('game.nothing_missed'), text ? `<button class="p fix" data-do="seemissed">${tr('common.view')}</button>` : '', 440];
};
A.seemissed = () => { S.exp = 'hub'; A.tab('now'); next() };

/* ---------- playing ---------- */
const playTime = ms => { const minutes = Math.floor(ms / 60000), hours = Math.floor(minutes / 60); return hours ? `${hours} h ${p2(minutes % 60)} min` : `${minutes} min` };
listen('game', game => {
  clearInterval(breakTimer);
  if (game) { playing = { ...game, since: Date.now() }; remindBreaks(); return draw() }
  const time = playing ? Date.now() - playing.since : 0;
  if (time >= WORTH_TELLING_MS) played = { name: playing.name, time };
  if (playing) suggestUltimate();
  playing = null;
  if (S.covered) return draw();
  // In a window, or without the notices being kept.
  if (played) flash('missed', 9000, { played, text: '' });
  played = null; draw();
});
function remindBreaks() {
  clearInterval(breakTimer);
  if (!playing || !+cfg.playbreak) return;
  breakTimer = setInterval(() => {
    // Over a full screen game only the sound gets through.
    invoke('chime');
    flash('playbreak', 15000, { name: playing.name, time: Date.now() - playing.since });
    draw();
  }, cfg.playbreak * 60000);
}
N.playbreak = ({ name, time }) => [I('gamepad'), tr('game.break'), tr('game.playing_for', { name: esc(name), time: playTime(time) }), '', 400];
values.playtime = () => playing ? playTime(Date.now() - playing.since) : '';

/* ---------- in the settings ---------- */
const BREAKS = [['0', 'game.break_never'], ['60', '1 h'], ['90', '1 h 30'], ['120', '2 h']];
SUB.games = () => back(tr('game.title')) + powerRows() + toggle(tr('game.keep_notices'), cfg.gamemode, 'gamemode') + `<div class="hint">${tr('game.keep_hint')}</div>`
  + line(tr('game.break_every'), seg('playbreak', BREAKS.map(([minutes, name]) => [minutes, name.startsWith('game.') ? tr(name) : name]))) + `<div class="hint">${tr('game.break_hint')}</div>`;
const gamesSummary = () => tr(cfg.power ? 'power.on' : cfg.gamemode ? 'game.on' : 'game.off');
A.gamemode = () => { cfg.gamemode = !cfg.gamemode; store('cfg', cfg) };
const setChoice = A.set;
A.set = choice => { setChoice(choice); if (choice.startsWith('playbreak=')) remindBreaks(); else if (choice.startsWith('poweraway=')) switchPower() };
