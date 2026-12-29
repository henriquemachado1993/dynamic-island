/* What can be ordered to the island by typing, and by Rick too: a closed list. Each action says what it will do before
   doing it, and `run` returns how to take it back. Levels: 1 is easy to undo, 2 asks first, 3 deletes and always asks.
   What the user is really asked is decided in Rust (src-tauri/src/rick/gate.rs), and a test keeps both the same. */

const switched = (now, wanted, change) => { if (now === wanted) return null; change(); return change };
const setVolume = percent => { sys.volume = percent; sys.muted = false; control('volume', percent) };
function setBrightness(screen, percent) { screen.percent = percent; invoke('set_brightness', { id: screen.id, percent }) }
const screensFor = ({ screen }) => screens.filter(({ id }) => !screen || id === screen);
const needsMusic = () => sys?.media ? '' : tr('rick.no_music');
const skipSong = way => () => { control(way); return null };

/* `needs` is the tab it belongs to, `blocked` the reason it cannot be done now, `says` is [what, detail] */
const ISLAND_ACTIONS = {
  'timer.create': {
    level: 1, icon: 'timer', needs: 'focus', says: ({ seconds, name }) => [tr('rick.timer'), [name, span(seconds)].filter(Boolean).join(' · ')],
    run({ seconds, name }) { const { id } = addTimer(seconds, name); return () => A.tstop(id) }
  },
  'pomodoro.start': {
    level: 1, icon: 'timer', needs: 'focus', says: ({ work, rest }) => [tr('rick.pomodoro'), `${work} + ${rest} min`],
    run({ work, rest }) { const { id } = pomodoro(work, rest); return () => A.tstop(id) }
  },
  'stopwatch.start': {
    level: 1, icon: 'timer', needs: 'focus', blocked: () => watch?.start ? tr('rick.already_counting') : '', says: () => [tr('timer.stopwatch'), tr('timer.start')],
    run() { const before = watch; A.swtoggle(); return () => { watch = before; saveWatch() } }
  },
  'reminder.create': {
    level: 1, icon: 'bell', needs: 'remind', says: ({ title, at, repeat, lasts }) => [title, [at ? shownWhen({ at, lasts }) : tr('rick.no_time'), repeat && tr('remind.every_' + repeat)].filter(Boolean).join(' · ')],
    run(input) { const { id } = newReminder(input); lookAtReminders(); return () => { reminders.remove(id); settleNotices(); lookAtReminders() } }
  },
  'note.create': {
    level: 1, icon: 'note', needs: 'notes', says: ({ text }) => [tr('rick.note'), text],
    run({ text }) { const { id } = notes.add({ text, writtenAt: Date.now(), pinned: false }); return () => notes.remove(id) }
  },
  'volume.set': {
    level: 1, icon: 'vol', says: ({ percent }) => [tr('common.volume'), percent + '%'],
    run({ percent }) { const { volume, muted } = sys; setVolume(percent); return () => { setVolume(volume); if (muted) control('mute') } }
  },
  'sound.mute': { level: 1, icon: 'mute', says: ({ on }) => [tr('common.volume'), tr(on ? 'common.mute' : 'common.unmute')], run: ({ on }) => switched(!!sys.muted, on, () => control('mute')) },
  'brightness.set': {
    level: 1, icon: 'sun', blocked: input => screensFor(input).length ? '' : tr('rick.no_screen'), says: ({ percent, screen }) => [tr('radio.brightness'), [percent + '%', screen && screens.find(({ id }) => id === screen)?.name].filter(Boolean).join(' · ')],
    run(input) { const before = screensFor(input).map(screen => [screen, screen.percent]); before.forEach(([screen]) => setBrightness(screen, input.percent)); return () => before.forEach(([screen, percent]) => setBrightness(screen, percent)) }
  },
  'music.play': { level: 1, icon: 'music', blocked: needsMusic, says: ({ on }) => [tr('rick.music'), tr(on ? 'music.play' : 'common.pause')], run: ({ on }) => switched(sys.media.playing, on, () => control('toggle')) },
  'music.next': { level: 1, icon: 'next', blocked: needsMusic, says: () => [tr('rick.music'), tr('music.next')], run: skipSong('next') },
  'music.previous': { level: 1, icon: 'prev', blocked: needsMusic, says: () => [tr('rick.music'), tr('music.previous')], run: skipSong('prev') },
  'microphone.switch': { level: 1, icon: 'mic', says: ({ on = !!sys?.mic_muted }) => [tr('rick.microphone'), tr(on ? 'rick.turn_on' : 'rick.turn_off')], run: ({ on = !!sys.mic_muted }) => switched(!sys.mic_muted, on, () => control('mic_mute')) },
  'awake.switch': { level: 1, icon: 'eye', says: ({ on = !awake }) => [tr('now.keep_awake'), tr(on ? 'rick.turn_on' : 'rick.turn_off')], run: ({ on = !awake }) => switched(awake, on, () => A.awake()) },
  'tab.open': { level: 1, icon: 'grid', says: ({ tab }) => [tr('tab.' + tab), tr('rick.open')], run({ tab }) { S.exp = 'hub'; A.tab(tab); return null } },
  'screen.lock': { level: 1, icon: 'lock', says: () => [tr('now.lock'), ''], run() { A.run('lock'); return null } },
  'photo.take': { level: 1, icon: 'shot', says: () => [tr('now.capture'), ''], run() { A.capture('photo'); return null } }
};
const whyNot = ({ name, input }) => {
  const { needs, blocked } = ISLAND_ACTIONS[name];
  return needs && !tabOn(needs) ? tr('rick.tab_off', { tab: tr('tab.' + needs) }) : blocked?.(input) ?? '';
};
