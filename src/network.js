/* The internet, in the system tab: traffic, how long it takes to answer and, when asked, how fast it is. Nothing here
   sends anything until the user turns the answer time on or starts the test. */

const SPEED_SITE = 'https://speed.cloudflare.com';
const LANES = 6, MEASURED_MS = 7000, WARMS_UP_MS = 1200, DOWN_BYTES = 25e6, FIRST_UP_BYTES = 250e3, MOST_UP_BYTES = 10e6, PAINT_MS = 250;
let answerTime = null, answered = false;

/* ---------- answer time ---------- */
const askPing = shown => invoke('ping_watch', { wanted: cfg.ping && shown });
listen('ping', time => { answerTime = time; answered = true; draw() });
const pingText = () => !cfg.ping || !answered ? '' : answerTime == null ? tr('net.no_answer') : answerTime + ' ms';
const pingRow = () => `<div class="row">${I('pulse')}<span class="g">${tr('net.answer_time')}</span><span class="num">${pingText()}</span><button class="tog" role="switch" aria-checked="${cfg.ping}" data-do="pingswitch" aria-label="${tr('net.answer_time')}"></button></div>`;

/* ---------- speed ---------- */
/* { phase: 'down' | 'up' | 'done' | 'failed', down, up } in megabits a second */
let speedTest = null;
const isTesting = () => speedTest?.phase === 'down' || speedTest?.phase === 'up';
const megabits = value => value == null ? '–' : value >= 100 ? String(Math.round(value)) : oneDecimal(value);

/* counts what goes by after the start, when connections are still speeding up */
function speedometer(show) {
  const started = performance.now();
  let bytes = 0, from = null, shownAt = 0;
  const speed = () => from == null ? null : bytes * 8 / 1000 / Math.max(1, performance.now() - from);
  return {
    speed,
    isOver: () => performance.now() - started > WARMS_UP_MS + MEASURED_MS,
    add(count) {
      const now = performance.now();
      if (now - started < WARMS_UP_MS) return;
      if (from == null) { from = now; return }
      bytes += count;
      if (now - shownAt > PAINT_MS) { shownAt = now; show(speed()) }
    }
  };
}
async function download(meter, signal) {
  while (!meter.isOver()) {
    const answer = await fetch(`${SPEED_SITE}/__down?bytes=${DOWN_BYTES}`, { signal, cache: 'no-store' });
    if (!answer.ok) throw Error(answer.status);
    const reader = answer.body.getReader();
    for (let piece; !(piece = await reader.read()).done && !meter.isOver();) meter.add(piece.value.length);
    if (meter.isOver()) return reader.cancel();
  }
}
/* the pieces grow with the connection: only whole ones can be counted */
async function upload(meter, signal) {
  for (let size = FIRST_UP_BYTES; !meter.isOver();) {
    const started = performance.now();
    const answer = await fetch(`${SPEED_SITE}/__up`, { method: 'POST', body: new Uint8Array(size), signal });
    if (!answer.ok) throw Error(answer.status);
    meter.add(size);
    if (performance.now() - started < 400) size = Math.min(MOST_UP_BYTES, size * 2);
  }
}
/* several at once, as a browser does; one that fails does not spoil the others */
async function measure(way, show) {
  const meter = speedometer(show), stop = new AbortController(), lanes = Array.from({ length: LANES }, () => way(meter, stop.signal));
  const timeUp = setTimeout(() => stop.abort(), WARMS_UP_MS + MEASURED_MS + 500);
  await Promise.allSettled(lanes);
  clearTimeout(timeUp);
  if (!meter.speed()) throw Error('no answer');
  return meter.speed();
}
async function testSpeed() {
  if (isTesting()) return;
  const show = part => value => { speedTest[part] = value; draw() };
  speedTest = { phase: 'down', down: null, up: null };
  try {
    speedTest.down = await measure(download, show('down'));
    speedTest.phase = 'up'; draw();
    speedTest.up = await measure(upload, show('up'));
    speedTest.phase = 'done';
    if (!(S.exp === 'hub' && S.tab === 'sys')) flash('speed', 9000, { down: speedTest.down, up: speedTest.up });
  } catch (reason) { console.error('speed test', reason); speedTest.phase = 'failed' }
  draw();
}
RANK.speed = 2;
N.speed = ({ down, up }) => [I('gauge'), tr('net.speed_result', { down: megabits(down) }), tr('net.speed_up', { up: megabits(up) }), '', 380];

const speedPart = (symbol, name, value, isLive) => `<div class="speed${isLive ? ' live' : ''}"><small>${I(symbol)}${name}</small><b class="num">${megabits(value)}</b><small>Mb/s</small></div>`;
function speedRows() {
  const button = `<button class="p fix" data-do="testspeed"${isTesting() ? ' disabled' : ''}>${tr(isTesting() ? 'net.testing' : speedTest ? 'net.test_again' : 'net.test')}</button>`;
  const hint = speedTest?.phase === 'failed' ? tr('common.offline') : speedTest ? '' : tr('net.test_hint');
  const result = speedTest && speedTest.phase !== 'failed' ? `<div class="speeds">${speedPart('down', tr('net.download'), speedTest.down, speedTest.phase === 'down')}${speedPart('upload', tr('net.upload'), speedTest.up, speedTest.phase === 'up')}</div>` : '';
  return `<div class="row">${I('gauge')}<span class="g wrap">${tr('net.speed')}${hint && `<small class="wrap">${hint}</small>`}</span>${button}</div>${result}`;
}
Object.assign(P, { pulse: '<path d="M3 12.500h4l2.500-7 5 13 2.500-6h4"/>', upload: '<path d="M12 15V4M7.500 8L12 3.500 16.500 8M5 20h14"/>' });
Object.assign(A, {
  pingswitch() { cfg.ping = !cfg.ping; answered = false; store('cfg', cfg); askPing(true) },
  testspeed() { testSpeed() }
});
const trafficRow = () => `<div class="row">${I('plugs')}<span class="g">${tr('system.network')}</span><span class="num" data-t="net" style="white-space:pre"></span></div>`;
const networkCard = () => `<div class="group-title">${tr('net.title')}</div><div class="card">${trafficRow()}${pingRow()}${speedRows()}</div>`;
TAB_SHOWN.sys = askPing;
