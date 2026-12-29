/* What is happening, for the first tab: one row for each thing, the ones that need the user first, each with what is
   most done to it. */

/* an event calls before it starts */
const dueText = reminder => tr(shownTime(reminder) > Date.now() ? 'event.begins' : 'now.was_due', { when: lowerFirst(shownWhen(reminder)) });

/* { kind, icon, title, detail, open, acts, needs }: `open` is the action of touching the row, `needs` makes it amber */
const dueRow = reminder => ({
  kind: 'remind', icon: I(reminder.level === 'urgent' ? 'alarm' : 'bell'), title: esc(reminder.title), detail: dueText(reminder), open: 'reminders', needs: true,
  acts: bt(`putoff:${esc(reminder.id)},10`, 'timer', `${tr('remind.put_off')} 10 min`, 'sm') + `<button class="p a fix" data-do="finishhere:${esc(reminder.id)}">${tr('remind.done')}</button>`
});
const askingRow = session => ({
  kind: 'agent', icon: I('hand'), title: tr('now.agent_asks', { agent: BRAND_NAMES[session.agent] }), detail: esc(agentName(session)), open: 'seeagent:' + esc(session.id), needs: true,
  acts: `<button class="p fix" data-do="seeagent:${esc(session.id)}">${tr('now.see_request')}</button>`
});
const workingRow = session => ({ kind: 'agent', icon: brandLogo(session.agent, 'inline'), title: esc(agentName(session)), detail: esc(doingNow(session)), open: 'seeagent:' + esc(session.id), acts: agentSign(session.agent) });
const pauseButton = (act, running, name = tr(running ? 'common.pause' : 'common.resume')) => bt(act, running ? 'pause' : 'play', name, 'sm', 1);
const countingRow = timer => ({
  kind: 'timer', icon: ring(timer.id), title: esc(nameOf(timer)), detail: tr(timer.end ? 'now.time_left' : 'now.stopped_at', { time: T('tl:' + timer.id) }), open: 'tshow:' + timer.id, acts: pauseButton('tpause:' + timer.id, !!timer.end)
});
const stopwatchRow = () => ({ kind: 'watch', icon: I('timer'), title: tr('timer.stopwatch'), detail: T('sw'), open: 'show:watch', acts: pauseButton('swtoggle', !!watch.start) });
function musicRow(media) {
  const { playing: isPlaying, can_seek } = media, { title, by } = mediaNames(media), isFilm = isVideo(media);
  const after = isFilm ? can_seek ? skipButton(SKIP_SECONDS, 'sm') : '' : bt('cmd:next', 'next', tr('music.next'), 'sm', 1);
  return { kind: isFilm ? 'video' : 'music', icon: cover(1), title: esc(title), detail: isPlaying ? esc(by) : tr('now.paused'), open: 'show:music', acts: pauseButton('cmd:toggle', isPlaying, tr(isPlaying ? 'common.pause' : 'music.play')) + after };
}
const downloadRow = files => ({ kind: 'down', icon: I('down'), title: files.length > 1 ? tr('download.count', { n: files.length }) : esc(files[0][0]), detail: tr('download.received', { size: T('dl') }), open: 'show:down' });
const checksRow = pull => ({ kind: 'pull', icon: brandLogo('github', 'inline'), title: esc(pull.title), detail: `PR #${pull.number} · ${pullState(pull)[2]}`, open: 'show:pull' });
const cameraRow = app => ({ kind: 'cam', icon: inUse(app, 'cam'), title: esc(app.name), detail: tr('camera.using'), open: 'show:cam' });
const microphoneRow = app => ({ kind: 'mic', icon: inUse(app, 'mic'), title: esc(app.name), detail: tr(sys.mic_muted ? 'mic.muted' : 'mic.using'), open: 'show:mic' });
const tapeRow = () => ({ kind: 'rec', icon: tapeDot(), title: tapeDoing(), detail: T('tape'), open: 'show:rec', acts: tape.isSaving ? '' : `<button class="p stop fix" data-do="tapestop">${tr('capture.stop')}</button>` });
const gameRow = game => ({ kind: 'game', icon: appIcon(game, 'gamepad'), title: esc(game.name), detail: tr('now.playing_for', { time: T('playtime') }) });

function happening() {
  const agents = busyAgents(), asking = agents.filter(({ asks }) => asks.length), pull = pullInFront();
  return [
    ...(tape ? [tapeRow()] : []), ...(remindersOn() ? dueReminders().map(dueRow) : []), ...asking.map(askingRow), ...timers.map(countingRow), ...(watch ? [stopwatchRow()] : []),
    ...(sys?.media ? [musicRow(sys.media)] : []), ...agents.filter(session => !asking.includes(session)).map(workingRow), ...(sys?.downloading?.length ? [downloadRow(sys.downloading)] : []),
    ...(pull ? [checksRow(pull)] : []), ...(playing ? [gameRow(playing)] : []), ...(sys?.cam_app ? [cameraRow(sys.cam_app)] : []), ...(sys?.mic_app ? [microphoneRow(sys.mic_app)] : [])
  ];
}

const ROWS_AT_FIRST = 3;
let showsAll = false, finishedHere = false;
function happeningRow({ icon, title, detail, open, acts = '', needs }) {
  const text = `<b>${title}</b><small>${detail}</small>`;
  return `<div class="row live${needs ? ' needs' : ''}"><span class="lead">${icon}</span>${open ? `<button class="g" data-do="${open}">${text}</button>` : `<span class="g">${text}</span>`}${acts}</div>`;
}
const KIND_NAMES = { rec: 'now.kind_rec', remind: 'now.kind_remind', agent: 'now.kind_agent', timer: 'now.kind_timer', watch: 'now.kind_watch', music: 'now.kind_music', video: 'now.kind_video', down: 'now.kind_down', pull: 'now.kind_pull', game: 'now.kind_game', cam: 'now.kind_cam', mic: 'now.kind_mic' };
function moreLine(rows) {
  if (rows.length <= ROWS_AT_FIRST) return '';
  const hidden = rows.slice(ROWS_AT_FIRST), kinds = [...new Set(hidden.map(({ kind }) => tr(KIND_NAMES[kind])))].join(', ');
  return `<button class="more-line" data-do="showall" aria-expanded="${showsAll}"><span>${showsAll ? tr('now.fewer') : tr('now.more', { n: hidden.length, kinds })}</span>${I('dn')}</button>`;
}
function happeningCard() {
  const rows = happening(), undo = finishedHere ? undoRow('remind') : '';
  return undo + (rows.length ? `<div class="card lives">${(showsAll ? rows : rows.slice(0, ROWS_AT_FIRST)).map(happeningRow).join('')}${moreLine(rows)}</div>` : '');
}

/* ---------- next ---------- */
function nextReminder(now = Date.now()) {
  if (!remindersOn()) return;
  return reminders.all().filter(reminder => isPending(reminder) && dueTime(reminder) > now && isSameDay(dueTime(reminder), now)).sort((a, b) => dueTime(a) - dueTime(b))[0];
}
const nextRow = () => { const next = nextReminder(); return next ? `<button class="row next" data-do="reminders">${I('bell')}<span class="g">${esc(next.title)}</span><small>${lowerFirst(shownWhen(next))}</small></button>` : '' };

Object.assign(A, {
  showall() { showsAll = !showsAll },
  finishhere(id) { A.finish(id); finishedHere = true },
  seeagent(id) { S.exp = 'agent'; S.agentPage = null; S.agentId = id }
});
