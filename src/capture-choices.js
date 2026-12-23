/* What the captures use, as the user left it, and the page of the settings where it is changed. */

const CAPTURE_DEFAULTS = { sound: true, mic: false, cursor: true, clicks: false, wait: '3', quality: '1080', fps: '30', copy: true, folder: '', reach: 'part' };
const captureChoice = name => cfg.capture?.[name] ?? CAPTURE_DEFAULTS[name];
function keepCaptureChoice(name, value) { cfg.capture = { ...cfg.capture, [name]: value }; store('cfg', cfg) }

/* how a capture made now is named: "Captura 2026-12-23 14.05.09" */
function captureNaming(prefix, when = new Date()) {
  const day = [when.getFullYear(), p2(when.getMonth() + 1), p2(when.getDate())].join('-'), time = [when.getHours(), when.getMinutes(), when.getSeconds()].map(p2).join('.');
  return { folder: captureChoice('folder') || null, usual: tr('capture.folder_name'), name: `${tr(prefix)} ${day} ${time}` };
}

const captureSeg = (name, options) => `<div class="seg">${options.map(([value, label]) => `<button data-do="capset:${name}=${value}" aria-pressed="${captureChoice(name) === value}">${label}</button>`).join('')}</div>`;
const captureToggle = (name, text = 'capture.' + name) => toggle(tr(text), captureChoice(name), 'capflip:' + name);
function folderRow() {
  const own = captureChoice('folder');
  return `<div class="row"><span class="g">${tr('capture.folder')}<small>${own ? esc(own) : tr('capture.usual_folder')}</small></span>${own ? bt('capusual', 'redo', tr('keys.reset'), 'n sm') : ''}<button class="p fix" data-do="capfolder">${tr('capture.change_folder')}</button></div>`;
}
const captureSummary = () => tr('capture.summary', { quality: qualityName(captureChoice('quality')), fps: captureChoice('fps') });
const qualityName = quality => quality === 'whole' ? tr('capture.whole') : quality + 'p';
SUB.capture = () => back(tr('capture.title'))
  + `<div class="group-title">${tr('capture.video')}</div><div class="card">`
  + line(tr('capture.quality'), captureSeg('quality', ['720', '1080', 'whole'].map(quality => [quality, qualityName(quality)])))
  + line(tr('capture.fps'), captureSeg('fps', [['30', '30'], ['60', '60']]))
  + line(tr('capture.wait'), captureSeg('wait', [['0', tr('capture.no_wait')], ['3', '3 s'], ['5', '5 s']]))
  + captureToggle('clicks') + '</div>'
  + `<div class="group-title">${tr('capture.files')}</div><div class="card">${captureToggle('copy', 'capture.copy_when_done')}${folderRow()}</div>`
  + intoRow('keys', 'keyboard', tr('keys.title'), captureKeysSummary());
const captureKeysSummary = () => `${tr('keys.video')}: ${keysOf('video') ? esc(keysOf('video').label) : lowerFirst(tr('keys.off'))}`;

Object.assign(A, {
  capset(change) { const [name, value] = change.split('='); keepCaptureChoice(name, value) },
  capflip(name) { keepCaptureChoice(name, !captureChoice(name)) },
  capusual() { keepCaptureChoice('folder', '') },
  async capfolder() { const folder = await invoke('pick_folder'); if (folder) { keepCaptureChoice('folder', folder); draw() } }
});
