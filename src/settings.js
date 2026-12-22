/* Settings: look, which notices appear, quiet hours and the order of the tabs. */

const NOTICES = [['vol', 'Volume'], ['output', 'Saída de áudio'], ['caps', 'Caps Lock'], ['charge', 'Carregador ligado ou desligado'], ['battery', 'Bateria fraca'], ['bt', 'Bluetooth conectado'],
  ['downloaded', 'Download concluído'], ['limit', 'Limite do Claude'], ['rain', 'Chuva a caminho'], ['tdone', 'Fim do timer']];
/* quiet hours hold back what arrives by itself; timers, a dying battery and your own actions still show */
const QUIETED = new Set(['output', 'charge', 'downloaded', 'limit', 'rain']);
const hour = n => p2(n) + 'h';
function quietNow(h = new Date().getHours()) {
  const { on, from, to } = cfg.quiet;
  return on && (from < to ? h >= from && h < to : h >= from || h < to);
}
function allowed(k) { return !cfg.off.includes(k) && !(QUIETED.has(k) && quietNow()) }

const orderedTabs = () => [...TABS].sort((a, b) => { const at = t => { const i = cfg.tabs.indexOf(t[0]); return i < 0 ? 99 : i }; return at(a) - at(b) });
const step = (k, l, v) => `<div class="row"><span class="g">${l}</span>${bt(`quiet:${k},-1`, 'minus', 'Uma hora antes', 'n sm')}<b class="hour">${hour(v)}</b>${bt(`quiet:${k},1`, 'plus', 'Uma hora depois', 'n sm')}</div>`;
Object.assign(P, { minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>', up: '<path d="M6 14.500l6-6 6 6"/>', dn: '<path d="M6 9.500l6 6 6-6"/>', back: '<path d="M14.500 6l-6 6 6 6"/>', more: '<path d="M9.500 6l6 6-6 6"/>' });
const back = title => `<button class="row" data-do="sub:">${I('back')}<b class="g">${title}</b></button>`;
const into = (k, title, sub) => `<button class="row" data-do="sub:${k}"><span class="g">${title}</span><small>${sub}</small>${I('more')}</button>`;

const SUB = {
  notices: () => back('Avisos') + toggle('Silenciar em um horário', cfg.quiet.on, 'quieton')
    + (cfg.quiet.on ? step('from', 'Das', cfg.quiet.from) + step('to', 'Até as', cfg.quiet.to) + '<div class="hint">Nesse horário só aparecem timer, bateria fraca, volume e Caps Lock.</div>' : '')
    + NOTICES.map(([k, l]) => toggle(l, !cfg.off.includes(k), 'notice:' + k)).join(''),
  tabs: () => back('Ordem das abas') + orderedTabs().map(([k, i, l], n, all) => `<div class="row">${I(i)}<span class="g">${l}</span>${bt(`move:${k},-1`, 'up', 'Subir', `n sm${n ? '' : ' none'}`)}${bt(`move:${k},1`, 'dn', 'Descer', `n sm${n < all.length - 1 ? '' : ' none'}`)}</div>`).join('')
};
H.set = () => SUB[S.sub]?.() ?? line('Posição', seg('pos', [['top', 'Topo'], ['bottom', 'Embaixo']])) + line('Monitor', seg('mon', [['main', 'Principal'], ['mouse', 'Onde está o mouse']])) + line('Tamanho', seg('size', [['.9', 'P'], ['1', 'M'], ['1.15', 'G']]))
  + line('Cor', seg('acc', [['#ff8a66', 'Coral'], ['#ffd166', 'Amarelo'], ['#6fd3c1', 'Turquesa'], ['#ffffff', 'Branco']]))
  + shortcutRow()
  + into('notices', 'Avisos', cfg.quiet.on ? `silêncio ${hour(cfg.quiet.from)} às ${hour(cfg.quiet.to)}` : cfg.off.length ? `${NOTICES.length - cfg.off.length} de ${NOTICES.length}` : 'todos')
  + into('tabs', 'Ordem das abas', '')
  + toggle('Usar a cor da capa na música', cfg.cover, 'cover')
  + toggle('Recolher quando não há nada ativo', cfg.hide, 'hide')
  + toggle('Iniciar com o Windows', auto, 'auto')
  + '<button class="row" data-do="quit"><span class="g">Sair da Ilha</span></button>';
Object.assign(A, {
  sub(k) { S.sub = k },
  notice(k) { cfg.off = cfg.off.includes(k) ? cfg.off.filter(x => x !== k) : [...cfg.off, k]; store('cfg', cfg) },
  quieton() { cfg.quiet.on = !cfg.quiet.on; store('cfg', cfg) },
  quiet(a) {
    const [k, n] = a.split(',');
    const jump = v => (v + +n + 24) % 24;
    cfg.quiet[k] = jump(cfg.quiet[k]);
    // The same hour twice would mean the whole day.
    if (cfg.quiet.from === cfg.quiet.to) cfg.quiet[k] = jump(cfg.quiet[k]);
    store('cfg', cfg);
  },
  move(a) {
    const [k, n] = a.split(','), order = orderedTabs().map(t => t[0]), i = order.indexOf(k), j = i + +n;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    cfg.tabs = order; store('cfg', cfg);
  },
  cover() { cfg.cover = !cfg.cover; store('cfg', cfg); paintTone() }
});
