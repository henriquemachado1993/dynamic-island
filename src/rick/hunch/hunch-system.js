/* The answers of the island about the computer and about itself, short to hear and with the rest on the screen. */

const ABOUT_THE_ISLAND = /\b(?:ilha|island|rick|voce|you)\b/, ABOUT_WHAT_IS_TAKEN = /\b(?:consum\w*|gast\w*|us(?:a|ando|es|ing|e)\b|memoria|memory|ram|recursos?|resources?|ocup\w*|pes(?:a|ada)|tak(?:es|ing|e)|heavy|processador|processor|cpu)\b/;
/* [the part, the words that ask for it], the first that fits */
const SYSTEM_WORDS = [
  ['drives', /\b(?:discos?|espaco|pendrives?|hd|ssd|unidades?|disks?|drives?|storage|space|usb)\b/], ['output', /\b(?:saida|output|alto falantes?|fones?|speakers?|headphones?|headset)\b/],
  ['devices', /\b(?:aparelhos?|dispositivos?|conectad\w*|mouse|teclado|controle|devices?|plugged|keyboard|controller)\b/], ['plan', /\b(?:plano|energia|power|plan)\b/],
  ['internet', /\b(?:internet|rede|wi ?fi|ping|network|download|upload)\b/], ['computer', /\b(?:processador|cpu|memoria|ram|placa|video|gpu|temperatura|computador|pc|processor|memory|graphics|temperature|computer)\b/]
];
const systemPartIn = words => ABOUT_THE_ISLAND.test(words) && ABOUT_WHAT_IS_TAKEN.test(words) ? 'island' : SYSTEM_WORDS.find(([, asks]) => asks.test(words))?.[0];

const shareSaid = ({ memory, effort }) => tr('hunch.takes', { memory: takenText(memory), effort: effortText(effort) });
const SYSTEM_ANSWERS = {
  async island() {
    const taken = await footprintNow();
    if (!taken) return tr('hunch.not_measured');
    const { island, rick, disk } = taken, partRow = part => rowOf(PART_NAMES[part.role](part), takenText(part.memory), effortText(part.cpu));
    return { say: tr('hunch.island_takes', { taken: shareSaid(island) }) + (rick.parts.length ? ' ' + tr('hunch.rick_takes', { taken: shareSaid(rick) }) : ''), rows: [...island.parts, ...rick.parts].map(partRow).concat(rowOf(tr('foot.disk'), takenText(disk))) };
  },
  async computer() {
    const { processor, memory, graphics: card } = await computerNow();
    return tr('hunch.computer', { processor, memory }) + (!card ? '' : ' ' + (card.temperature == null ? tr('hunch.card', { use: card.usage }) : tr('hunch.card_heat', { use: card.usage, heat: card.temperature })));
  },
  async drives() {
    const { drives } = await devicesNow();
    return drives.length ? { say: drives.slice(0, MOST_LISTED).map(({ letter, free }) => tr('hunch.drive', { letter: letter[0], free: sizeText(free) })).join('. ') + '.', rows: drives.map(({ letter, name, place, free, total }) => rowOf(`${name || tr(DRIVE_NAMES[place])} ${letter}`, tr('drive.free', { free: sizeText(free), total: sizeText(total) }))) } : tr('sys.no_devices');
  },
  async devices() {
    const { devices } = await devicesNow(), charge = battery => typeof battery === 'number' ? battery + '%' : battery ?? '';
    return devices.length ? { say: tr('hunch.devices', { n: devices.length }), rows: devices.slice(0, MOST_SHOWN).map(({ name, battery }) => rowOf(name, charge(battery) || tr('device.connected_one'))) } : tr('sys.no_devices');
  },
  async output() {
    const { outputs: found } = await soundNow(), heard = found.find(({ isHeard }) => isHeard);
    return heard ? { say: tr('hunch.output', { name: outputTitle(heard.name).title }), rows: found.length > 1 ? found.map(({ name, isHeard }) => rowOf(outputTitle(name).title, tr(isHeard ? 'hunch.output_now' : 'hunch.output_ready'))) : [] } : tr('sound.no_output');
  },
  async internet() {
    const { network, down, up, answer } = await internetNow();
    return [network && tr('hunch.network', { name: network }), tr('hunch.traffic', { down: speed(down), up: speed(up) }), answer != null && tr('hunch.ping', { ms: answer })].filter(Boolean).join(' ');
  },
  async plan() { const plans = await powerNow(); return plans?.plan ? tr('hunch.plan', { plan: planName(plans.plan) }) : tr('hunch.not_measured') }
};
/* measuring takes some seconds, so he is seen thinking meanwhile */
HUNCH_ANSWERS['system.look'] = async (words, { thinks }) => {
  const part = systemPartIn(words);
  if (!part || !tabOn('sys')) return null;
  thinks();
  return SYSTEM_ANSWERS[part]();
};
