const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadScripts } = require('../load-scripts.js');

const tick = () => new Promise(setImmediate);
const plain = value => JSON.parse(JSON.stringify(value));
const use = (id, does, more) => ({ id, tool: id.split('/')[0], title: '', parts: id.split('/').slice(1), does, is_sure: does === 'see', about: '', needs: [], mark: 'm1', ...more });
const USES = [use('look', 'see'), use('guess', 'see', { is_sure: false }), use('manage/expense/create', 'change', { needs: ['value'] }), use('manage/expense/delete', 'delete'), use('sync_v2', 'unknown')];

function load({ look = () => ({ fail: null, words: '', name: 'Bank', is_old: true, uses: USES }), signIn = () => ({}) } = {}) {
  const heard = [], sent = []; let n = 0;
  const known = {
    P: {}, A: {}, S: {}, HOLDS_OPEN: [], RICK_PARTS: {}, COMPUTER_ACTIONS: {}, clips: [{ text: 'copied: secret-1' }, { text: 'other' }], LONGEST_INSTRUCTIONS: 2000, crypto: { randomUUID: () => 'c' + ++n }, html: '', V: { x: () => '' }, key: () => 'x', draw() {},
    tr: (key, blanks) => key + (blanks ? ' ' + Object.values(blanks).join(' ') : ''), esc: text => String(text ?? '').replace(/</g, '&lt;'), I: name => `<i ${name}>`, bt: act => `[${act}]`, fix: (act, name) => ({ act, name }), fixButton: ({ act, name }) => `[${act}]${name}`, switchFor: (act, on) => `[${act} ${!!on}]`,
    partTitle: (...texts) => texts.join(' '), rowSaying: (...texts) => texts.join(' '), inCard: String, deleteRow: act => `[${act}]`, isDeleting: () => false, choiceOf: (act, options, chosen) => options.map(([value]) => `[${act}:${value}${value === chosen ? ' chosen' : ''}]`).join(''), plainWord: text => text.toLowerCase(),
    document: { addEventListener: (event, act) => heard.push([event, act]) }, view: { querySelector: () => ({}) },
    collection() { const kept = new Map(); return { all: () => [...kept.values()], find: id => kept.get(id), put: record => { kept.set(record.id, record); return record }, remove: id => kept.delete(id) } },
    invoke: async (command, given) => { sent.push([command, plain(given ?? {})]); return command === 'rick_connection_look' ? look(given.connection) : command === 'rick_connection_sign_in' ? signIn() : command === 'rick_connection_try' ? { took: 5 } : true }
  };
  const loaded = loadScripts(['rick-connections.js', 'connection-form.js', 'connections-page.js'], known, ['connections', 'connectionsToTell', 'lookAtConnection', 'headersFor', 'variablesIn', 'connectionsIn', 'goesInTheOpen', 'useName', 'COMPUTER_ACTIONS', 'clipsLeft: () => clips']);
  const type = (text, part, value) => heard.filter(([event]) => event === 'input').forEach(([, act]) => act({ target: { dataset: { text, part }, value } }));
  const island = { ...known, ...loaded, known, sent, type, page: () => known.RICK_PARTS.rickconnect.draw(), told: () => plain(loaded.connectionsToTell()), keys: () => sent.filter(([name]) => name === 'rick_connection_key').map(([, given]) => given) };
  island.add = async (fields = {}) => { known.A.connectnew(); for (const [part, value] of Object.entries({ place: 'https://bank.com/mcp', key: 'secret-1', ...fields })) type('connection', part, value); await known.A.connectgo(); return loaded.connections.all().at(-1) };
  return island;
}
const isOn = ({ connections }, id) => connections.all()[0].uses.find(one => one.id === id).isOn;

test('a new system has only what surely reads turned on, and its key is kept only by Windows', async () => {
  const bank = load(), made = await bank.add();
  assert.deepEqual(plain(made.uses.filter(({ isOn }) => isOn).map(({ id }) => id)), ['look']);
  assert.deepEqual(bank.keys(), [{ id: 'c1', access: { headers: { Authorization: 'Bearer secret-1' }, variables: {} } }]);
  assert.doesNotMatch(JSON.stringify(bank.connections.all()) + bank.page(), /secret-1/);
  assert.deepEqual(plain(bank.clipsLeft()), [{ text: 'other' }]);
  assert.deepEqual(bank.told(), [{ id: 'c1', name: 'Bank', way: 'address', place: 'https://bank.com/mcp', is_old: true, notes: '', is_only_here: false, is_trusted: false, uses: [{ id: 'look', mark: 'm1', does: 'see', is_direct: true }] }]);
});

test('one that did not work is not kept, nor is its key, and it says why', async () => {
  const bank = load({ look: () => ({ fail: 'refused', words: 'bad <key>' }) });
  assert.equal(await bank.add(), undefined);
  assert.equal(bank.keys().at(-1).access, null);
  assert.match(bank.page(), /connect\.fail_refused bad &lt;key>/);
});

test('giving up while it connects leaves nothing behind', async () => {
  let answer; const bank = load({ look: () => new Promise(done => { answer = done }) });
  const adding = bank.add(); await tick();
  assert.match(bank.page(), /stage_look/);
  bank.A.connectno(); answer({ uses: USES }); await adding;
  assert.equal(bank.connections.all().length, 0);
  assert.equal(bank.keys().at(-1).access, null);
});

test('another key takes the place of the one in use only after it worked', async () => {
  let isDown = false; const bank = load({ look: () => isDown ? { fail: 'offline', words: '' } : { uses: USES } }); await bank.add();
  const change = async () => { bank.A.connectchange('c1'); bank.type('connection', 'place', 'https://other.com/mcp'); bank.type('connection', 'key', 'secret-2'); await bank.A.connectgo() };
  isDown = true; await change();
  assert.deepEqual(bank.keys().filter(({ id }) => id === 'c1').length, 1, 'the key in use was not touched');
  assert.deepEqual(bank.keys().at(-1), { id: 'c2', access: null });
  assert.equal(bank.connections.find('c1').place, 'https://bank.com/mcp');
  isDown = false; await change();
  assert.deepEqual(bank.sent.filter(([name]) => name === 'rick_connection_move').map(([, given]) => given), [{ from: 'c3', to: 'c1' }]);
  assert.deepEqual(plain(bank.connections.all().map(({ id, place }) => [id, place])), [['c1', 'https://other.com/mcp']]);
});

test('signing in with the browser comes before looking, and no key is sent', async () => {
  const bank = load(); bank.A.connectnew(); bank.A.connectaccess('login'); bank.type('connection', 'place', 'https://bank.com/mcp'); await bank.A.connectgo();
  assert.deepEqual(bank.sent.map(([name]) => name), ['rick_connection_sign_in', 'rick_connection_look']);
});

test('letting him do more is explained first, and only a yes does it', async () => {
  const bank = load(); await bank.add();
  const of = id => bank.connections.all()[0].uses.find(one => one.id === id), { A } = bank;
  for (const [id, act, choice, risk] of [['manage/expense/create', 'usedirect', 'yes', 'risk_direct'], ['manage/expense/delete', 'usedirect', 'yes', 'risk_gone'], ['manage/expense/delete', 'usedoes', 'change', 'risk_does'], ['sync_v2', 'usedoes', 'see', 'risk_does']]) {
    const before = plain(of(id));
    A.connection('c1'); A.usemore(id); A[act](`${id}|${choice}`);
    assert.match(bank.page(), new RegExp(risk), id);
    assert.deepEqual(plain(of(id)), before);
    A.riskno(); assert.deepEqual(plain(of(id)), before);
  }
  A.usedirect('manage/expense/delete|yes'); A.riskyes(); A.useswitch('manage/expense/delete');
  assert.deepEqual(bank.told()[0].uses[1], { id: 'manage/expense/delete', mark: 'm1', does: 'delete', is_direct: true });
});

test('what nobody can tell goes as a change that asks', async () => {
  const bank = load(); await bank.add(); bank.A.useswitch('sync_v2');
  assert.deepEqual(bank.told()[0].uses.at(-1), { id: 'sync_v2', mark: 'm1', does: 'change', is_direct: false });
});

test('what changed waits for the user, what is new comes turned off, and the choices stay', async () => {
  let uses = USES; const bank = load({ look: () => ({ uses }) }); await bank.add();
  bank.A.useswitch('manage/expense/create');
  uses = [use('look', 'see'), use('manage/expense/create', 'change', { mark: 'm2' }), use('manage/expense/delete', 'delete', { mark: 'm2' }), use('forecast', 'see')];
  await bank.lookAtConnection('c1');
  assert.deepEqual(bank.told()[0].uses.map(({ id }) => id), ['look']);
  assert.ok(bank.RICK_PARTS.rickconnect.isMissing());
  assert.match(bank.page(), /group_review[^]*news_changed[^]*news_new/);
  bank.A.useswitch('manage/expense/create');
  assert.equal(bank.told()[0].uses.length, 1, 'it has to be read first');
  bank.A.useseen('manage/expense/create');
  assert.deepEqual(bank.told()[0].uses[1], { id: 'manage/expense/create', mark: 'm2', does: 'change', is_direct: false });
  assert.ok(!bank.RICK_PARTS.rickconnect.isMissing());
  assert.equal(isOn(bank, 'forecast'), false);
});

test('what is now known to delete is confirmed, unless the user had chosen otherwise', async () => {
  let does = 'change'; const bank = load({ look: () => ({ uses: [use('tidy', does), use('clean', does)] }) }); await bank.add();
  const of = id => { const { does, isDirect } = bank.connections.all()[0].uses.find(one => one.id === id); return [does, isDirect] };
  bank.A.connection('c1'); bank.A.usedirect('tidy|yes'); bank.A.riskyes(); bank.A.usedoes('clean|see'); bank.A.riskyes();
  does = 'delete'; await bank.lookAtConnection('c1');
  assert.deepEqual([of('tidy'), of('clean')], [['delete', false], ['see', true]]);
});

test('a system out of reach keeps every choice', async () => {
  let isDown = false; const bank = load({ look: () => isDown ? { fail: 'offline', words: '' } : { uses: USES } }); await bank.add();
  const before = plain(bank.connections.all()); isDown = true;
  assert.equal(await bank.lookAtConnection('c1'), false);
  assert.deepEqual(plain(bank.connections.all()), before);
  assert.match(bank.page(), /short_offline/);
  bank.A.connectpower('c1');
  assert.deepEqual(bank.told(), []);
});

test('the settings of other apps are read, with their keys', () => {
  const { connectionsIn } = load();
  assert.deepEqual(plain(connectionsIn('{"mcpServers":{"bank":{"url":"https://a.com/mcp","headers":{"X-Key":"k"}},"files":{"command":"npx","args":["-y","a b"],"env":{"T":"1"}}}}')), [
    { name: 'bank', way: 'address', place: 'https://a.com/mcp', access: { headers: { 'X-Key': 'k' }, variables: {} } }, { name: 'files', way: 'program', place: 'npx -y "a b"', access: { headers: {}, variables: { T: '1' } } }]);
  assert.equal(connectionsIn('{"command":["node","x.js"]}')[0].place, 'node x.js');
  for (const text of ['', 'x', '[]', '{}', '{"a":1}', '{"mcpServers":{"a":{}}}']) assert.equal(connectionsIn(text), null, text);
});

test('a key goes in the way most systems want, and an open network is warned about', () => {
  const { headersFor, variablesIn, goesInTheOpen } = load(), of = (key, header = '') => plain(headersFor({ access: 'key', header, key }));
  assert.deepEqual([of(' abc '), of('Bearer abc'), of('abc', 'X-API-Key'), of('')], [{ Authorization: 'Bearer abc' }, { Authorization: 'Bearer abc' }, { 'X-API-Key': 'abc' }, {}]);
  assert.deepEqual(plain(variablesIn('A=1\n bad\nB_2 = x=y ')), { A: '1', B_2: 'x=y' });
  assert.deepEqual(['http://192.168.0.2/mcp', 'http://localhost:3000/mcp', 'https://a.com'].map(goesInTheOpen), [true, false, false]);
});

test('what he does there is shown by its names, and an id nobody knows says so', () => {
  const { COMPUTER_ACTIONS, useName } = load(), { says, rows } = COMPUTER_ACTIONS['connection.use'];
  const facts = { connection: 'Bank', tool: 'manage', title: '', parts: ['recurring_transaction', 'delete'], does: 'delete', rows: [{ name: 'id', value: 'u-1', record: [['description', 'Lunch'], ['value', '32']] }, { name: 'id', value: 'u-2', record: null }, { name: 'dueDate', value: '2026', record: null }] };
  assert.deepEqual(plain(says({}, facts)), ['connect.verb_delete: recurring transaction', 'Bank']);
  assert.deepEqual(plain(rows(facts)).map(([value, name]) => [value, name]), [['Lunch · 32', 'id'], ['u-2', 'id. connect.nameless'], ['2026', 'due date']]);
  assert.equal(useName({ tool: 'clone_month', title: '', parts: ['expenses'] }), 'Clone month: expenses');
  assert.equal(useName({ tool: 'listAllNotes', title: '', parts: [] }), 'List all notes');
});

test('what was typed is still there after closing the island to copy the rest', () => {
  const { A, S, HOLDS_OPEN, RICK_PARTS, type, page } = load(), holds = () => HOLDS_OPEN.some(isFilling => isFilling());
  Object.assign(S, { tab: 'set', sub: 'rickconnect' });
  assert.equal(holds(), false);
  A.connectnew();
  assert.equal(holds(), true);
  type('connection', 'place', 'https://bank.com/mcp');
  S.sub = 'rickai';
  assert.equal(holds(), false);
  S.sub = 'rickconnect'; RICK_PARTS.rickconnect.opens();
  assert.match(page(), /value="https:\/\/bank\.com\/mcp"/);
  // Going back gives it up, and an empty form is not worth keeping.
  A.connectno();
  assert.equal(holds(), false);
  A.connectnew(); RICK_PARTS.rickconnect.opens();
  assert.equal(holds(), false);
});
