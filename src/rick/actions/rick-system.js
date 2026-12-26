/* Rick and the system tab: what it shows, for his AI, and what it does. */

const megabytes = bytes => Math.round(bytes / MEGABYTE);
const partsTold = parts => parts.map(part => ({ part: PART_NAMES[part.role](part), memory_mb: megabytes(part.memory), processor_percent: part.cpu == null ? null : +part.cpu.toFixed(1) }));
const shareTold = ({ memory, effort, parts }) => ({ memory_mb: megabytes(memory), processor_percent: effort == null ? null : +effort.toFixed(1), parts: partsTold(parts) });
const SYSTEM_PARTS = {
  async computer() {
    const { processor, memory, graphics: card, battery, isCharging } = await computerNow();
    return { processor_percent: processor, memory_percent: memory, graphics_card: card && { name: card.name, use_percent: card.usage, memory_used: sizeText(card.memory_used), memory_total: sizeText(card.memory_total), celsius: card.temperature }, battery_percent: battery, is_charging: isCharging };
  },
  async sound() {
    const { outputs: found, programs } = await soundNow();
    return { volume_percent: sys?.volume, is_muted: !!sys?.muted, outputs: found.map(({ name, isHeard }) => ({ name, in_use: isHeard })), programs: programs.map(({ name, volume, muted }) => ({ name, volume_percent: volume, is_muted: muted })) };
  },
  async internet() {
    const { network, down, up, answer, tested } = await internetNow();
    return { network, download_now: speed(down), upload_now: speed(up), answer_time_ms: answer, last_speed_test_mbps: tested };
  },
  async devices() {
    const { drives, devices } = await devicesNow();
    return { drives: drives.map(({ letter, name, place, free, total, device }) => ({ letter, name: name || tr(DRIVE_NAMES[place]), free: sizeText(free), total: sizeText(total), may_eject: !!device })), devices };
  },
  ports: async () => codes() ? (await portsNow()).map(({ port, name, project, kind, can_stop }) => ({ port, name, project, kind, may_stop: can_stop })) : isOff('the page of ports, for who writes code,'),
  async island() {
    const taken = await footprintNow();
    return taken ? { island: shareTold(taken.island), rick: shareTold(taken.rick), computer_memory_mb: megabytes(taken.total), disk: takenText(taken.disk) } : { problem: 'it could not be measured now' };
  },
  async settings() {
    const plans = await powerNow();
    return {
      power_plan: plans?.plan ?? null, power_plans: plans?.available ?? [], power_by_itself: cfg.power, quiet_hours: cfg.quiet, notices_off: cfg.off, theme: themeInUse(),
      keep_notices_in_full_screen: cfg.gamemode, break_reminder_minutes: +cfg.playbreak, playing: playing?.name ?? null, timer_sound: !!cfg.sound, reminder_sound: !!cfg.remindsound, answer_time: cfg.ping
    };
  }
};
RICK_LOOKS['system.look'] = ({ part }) => tabOn('sys') ? SYSTEM_PARTS[part]() : isOff('the system tab');

/* ---------- the sound ---------- */
/* by a piece of its name, and only when that is one of them */
const onlyOne = (found, name) => { if (found.length !== 1) throw new CannotDo(tr(found.length ? 'rick.which_one' : 'rick.none_of_that', { name })); return found[0] };
const isCalled = (name, wanted) => plainWord(name).includes(plainWord(wanted).trim());
const outputCalled = name => { const exact = outputs.filter(output => plainWord(output.name) === plainWord(name)); return onlyOne(exact.length ? exact : outputs.filter(output => isCalled(output.name, name)), name) };
async function useOutputCalled(name) {
  await readOutputs();
  const before = heardOutput()?.id, { id } = outputCalled(name);
  await A.useoutput(id);
  if (S.outputTrouble) throw new CannotDo(tr('sound.not_changed'));
  return before && before !== id ? () => A.useoutput(before) : null;
}
function setAppVolume({ name, muted }, percent) { control('app_volume', [name, percent]); if (muted && percent) control('app_mute', name) }
async function changeAppVolume({ app, percent }) {
  const { programs } = await soundNow(), found = onlyOne(programs.filter(({ name }) => isCalled(name, app)), app);
  setAppVolume(found, percent);
  return () => { control('app_volume', [found.name, found.volume]); if (found.muted) control('app_mute', found.name) };
}

/* ---------- the rest of the tab ---------- */
const letterOf = text => text.trim()[0].toUpperCase() + ':';
/* by its letter, as "E" or "E:", or by its name */
const IS_LETTER = /^[a-z]:?\\?$/i;
const driveAt = ({ name }) => { const found = hardware.drives.filter(drive => IS_LETTER.test(name.trim()) ? letterOf(drive.letter) === letterOf(name) : isCalled(drive.name, name)); return found.length === 1 ? found[0] : undefined };
const portAt = ({ port }) => ports.find(found => found.port === port);
/* the notice tells the result on the screen, and he says it to who is talking to him */
async function testSpeedAloud() {
  await testSpeed();
  if (rickEars && speedTest.phase === 'done') sayAloud(`${tr('net.speed_result', { down: megabits(speedTest.down) })}. ${tr('net.speed_up', { up: megabits(speedTest.up) })}`);
}
async function usePlan({ plan }) {
  const plans = await powerNow(), before = plans?.plan;
  if (!plans?.available.includes(plan)) throw new CannotDo(tr('rick.no_plan', { plan: planName(plan) }));
  await invoke('use_plan', { plan });
  return before && before !== plan ? () => { invoke('use_plan', { plan: before }) } : null;
}

/* ---------- the settings ---------- */
/* [whether it is on, how to change it, its name] */
const SETTING_SWITCHES = {
  keep_notices_in_full_screen: [() => cfg.gamemode, () => A.gamemode(), 'game.keep_notices'], power_by_itself: [() => cfg.power, () => A.powerswitch(), 'power.title'],
  timer_sound: [() => cfg.sound, () => A.sound(), 'timer.sound'], reminder_sound: [() => cfg.remindsound, () => A.remindsound(), 'remind.sound'],
  answer_time: [() => cfg.ping, () => { cfg.ping = !cfg.ping; answered = false; store('cfg', cfg); askPing(isSysPageSeen('net')) }, 'net.answer_time']
};
const settingNamed = name => SETTING_SWITCHES[name] ?? [() => !cfg.off.includes(name), () => A.notice(name), 'notice.' + name];
const onOrOff = on => tr(on ? 'rick.turn_on' : 'rick.turn_off');
const quietWith = ({ on, from = cfg.quiet.from, to = cfg.quiet.to }) => ({ ...cfg.quiet, on, from, to });

Object.assign(ISLAND_ACTIONS, {
  'sound.output': { level: 1, icon: 'out', says: ({ name }) => [tr('sound.output'), name], run: ({ name }) => useOutputCalled(name) },
  'app.volume': { level: 1, icon: 'vol', says: ({ app, percent }) => [app, percent + '%'], run: changeAppVolume },
  'drive.eject': {
    level: 2, icon: 'eject', blocked: input => driveAt(input)?.device ? '' : tr('rick.no_eject', { letter: input.name }), says: input => { const drive = driveAt(input); return [drive ? `${drive.name} ${letterOf(drive.letter)}`.trim() : input.name, tr('drive.eject')] },
    async run(input) { if (await ejectDrive(driveAt(input).letter) !== 'done') throw new CannotDo(tr('drive.busy_hint')); return null }
  },
  'speed.test': { level: 1, icon: 'gauge', blocked: () => isTesting() ? tr('net.testing') : '', says: () => [tr('net.speed'), tr('rick.speed_soon')], run() { testSpeedAloud(); return null } },
  'port.open': { level: 1, icon: 'plugs', blocked: input => portAt(input) ? '' : goneText(), says: input => [`${input.port} ${portAt(input)?.name ?? ''}`.trim(), tr('rick.open')], run({ port }) { invoke('open_port', { port }); return null } },
  'port.stop': {
    level: 2, icon: 'plugs', blocked: input => !portAt(input) ? goneText() : portAt(input).can_stop ? '' : tr('ports.stop_failed', { name: portAt(input).name }), says: input => [`${input.port} ${portAt(input)?.name ?? ''}`.trim(), tr('ports.stop_hint')],
    async run({ port }) { if (!await endPort(port)) throw new CannotDo(tr('rick.port_stays')); return null }
  },
  'model.free': { level: 1, icon: 'local', says: () => [tr('foot.free_model'), tr('foot.free')], async run() { if (!await invoke('footprint_free_model')) throw new CannotDo(tr('foot.free_failed')); return null } },
  'power.plan': { level: 1, icon: 'bolt', says: ({ plan }) => [tr('power.plan'), planName(plan)], run: usePlan },
  'setting.switch': { level: 1, icon: 'gear', says: ({ setting, on }) => [tr(settingNamed(setting)[2]), onOrOff(on)], run({ setting, on }) { const [isOn, change] = settingNamed(setting); return switched(!!isOn(), on, change) } },
  'quiet.set': {
    level: 1, icon: 'moon', blocked: input => { const { on, from, to } = quietWith(input); return on && from === to ? tr('rick.same_hour') : '' }, says: input => { const { on, from, to } = quietWith(input); return [tr('settings.quiet'), on ? tr('settings.quiet_summary', { from: hour(from), to: hour(to) }) : tr('rick.turn_off')] },
    run(input) { const before = cfg.quiet; cfg.quiet = quietWith(input); store('cfg', cfg); return () => { cfg.quiet = before; store('cfg', cfg) } }
  },
  'game.break': {
    level: 1, icon: 'gamepad', says: ({ minutes }) => [tr('game.break_every'), minutes === '0' ? tr('game.break_never') : `${minutes} min`],
    run({ minutes }) { const before = cfg.playbreak; A.set('playbreak=' + minutes); return () => A.set('playbreak=' + before) }
  }
});
