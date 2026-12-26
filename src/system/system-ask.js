/* What the system tab knows, for whoever asks Rick with that tab closed. Nothing there is measured while nobody looks, so
   each part is looked at for as long as it takes to have a true number, and then left again. */

const LOOK_AGAIN_MS = 100;
/* the use of the processor and of the internet is the difference between two readings, two seconds apart */
const TWO_READINGS_MS = 4300, READS_SOON_MS = 800, MOST_WAIT_MS = 5000;
const restFor = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(isReady, most = MOST_WAIT_MS) { for (const end = Date.now() + most; !isReady() && Date.now() < end;) await restFor(LOOK_AGAIN_MS) }
const isSysPageSeen = page => S.exp === 'hub' && S.tab === 'sys' && sysPageInView() === page;
async function lookingAt(kind, isReady, most) {
  const isSeen = kind === 'stats' ? S.exp === 'hub' && S.tab === 'sys' : S.exp === 'mixer';
  if (isSeen) return;
  lookedFor[kind]++; tellWhatIsShown();
  try { await (isReady ? waitFor(isReady, most) : restFor(most)) } finally { lookedFor[kind]--; tellWhatIsShown() }
}
/* `isNew` tells the reading that was asked for from the one that was already there */
async function readingOnce(command, page, isReady) {
  invoke(command, { wanted: true });
  await waitFor(isReady);
  if (!isSysPageSeen(page)) invoke(command, { wanted: false });
}

/* ---------- each part ---------- */
async function computerNow() {
  if (!isSysPageSeen('summary')) graphics = null;
  await lookingAt('stats', null, TWO_READINGS_MS);
  return { processor: sys.cpu, memory: sys.ram, graphics, battery: sys.battery ?? null, isCharging: !!sys.charging };
}
async function soundNow() {
  await Promise.all([readOutputs(), lookingAt('mixer', () => sys?.apps?.length, READS_SOON_MS)]);
  return { outputs: outputs.map(output => ({ id: output.id, name: output.name, isHeard: output === heardOutput() })), programs: (sys?.apps ?? []).map(({ name, volume, muted }) => ({ name, volume, muted })) };
}
async function internetNow() {
  answered = false;
  await Promise.all([readRadios(), lookingAt('stats', null, TWO_READINGS_MS), cfg.ping && readingOnce('ping_watch', 'net', () => answered)]);
  return { network: radios?.network ?? null, down: sys.net_down, up: sys.net_up, answer: cfg.ping && answered ? answerTime : null, tested: speedTest?.phase === 'done' ? { down: speedTest.down, up: speedTest.up } : null };
}
async function devicesNow() {
  await lookingAt('stats', null, READS_SOON_MS);
  const paired = (sys?.bluetooth ?? []).map(({ name, battery }) => ({ name, battery: battery ?? null })), pads = hardware.controllers.map(({ name, battery, level }) => ({ name, battery: battery ?? (level ? tr('pad.' + level) : null) }));
  const others = hardware.devices.filter(({ kind }) => !UNLISTED.includes(kind) && !(kind === 'gamepad' && pads.length)).map(device => ({ name: device.name || tr('device.' + device.kind), battery: null }));
  return { drives: hardware.drives, devices: [...new Map([...others, ...pads, ...paired].map(device => [device.name, device])).values()] };
}
async function portsNow() {
  const before = ports;
  await readingOnce('ports_watch', 'ports', () => ports !== before);
  return ports;
}
/* what the island and Rick take, each with its parts */
async function footprintNow() {
  if (!isSysPageSeen('island')) footprint = null;
  await readingOnce('footprint_watch', 'island', () => footprint?.parts.length && footprint.parts.every(({ cpu }) => cpu != null));
  if (!footprint) return null;
  const share = roles => { const parts = footprintParts(roles); return { memory: memoryOf(parts), effort: effortOf(parts), parts } };
  return { island: share(ISLAND_ROLES), rick: share(RICK_ROLES), total: footprint.total, disk: await invoke('footprint_disk') };
}
async function powerNow() {
  const before = power;
  invoke('power_plans');
  await waitFor(() => power !== before, READS_SOON_MS * 2);
  return power;
}
